import Map from '@arcgis/core/Map';
import type Graphic from '@arcgis/core/Graphic';
import * as reactiveUtils from '@arcgis/core/core/reactiveUtils';
import FeatureLayer from '@arcgis/core/layers/FeatureLayer';
import GroupLayer from '@arcgis/core/layers/GroupLayer';
import MapView from '@arcgis/core/views/MapView';
import Point from '@arcgis/core/geometry/Point';
import type { ActionEvent } from '@arcgis/core/widgets/Popup/types';
import type { ClickEvent } from '@arcgis/core/views/input/types';

import {
    SIGPAC_MAX_BBOX_HEIGHT_DEGREES,
    SIGPAC_MAX_BBOX_WIDTH_DEGREES,
} from '../../config/sigpacConfig';
import { initialMapViewConfig } from '../../config/mapConfig';
import { fetchSigpacRecintosByBbox } from '../sigpac/sigpacApi';
import { enrichSigpacRecintos } from '../sigpac/sigpacEnrichment';
import { createSigpacGraphics } from '../sigpac/sigpacMapper';
import { configureArcgis } from './configureArcgis';
import { createAreaSelectionLayer } from './createAreaSelectionLayer';
import { createDynamicSigpacRecintosLayer } from './createDynamicSigpacRecintosLayer';
import { createNdviLayer, getNdviRasterUrl } from './createNdviLayer';
import {
    createMissionAreaLayer,
    updateMissionAreaGraphics,
} from './createMissionAreaLayer';
import { createManualObstacleLayer, updateManualObstacleGraphics } from './createManualObstacleLayer';
import { createDrawingSketch } from './createDrawingSketch';
import { removeCompletedSelectionGraphic } from './removeCompletedSelectionGraphic';
import { createSigpacRequestGate } from './sigpacRequestGate';
import { createBaseMap } from './createBaseMap';
import {
    createRouteLayer,
    createWorkingPolygonLayer,
    createOutsideRouteSegmentsLayer,
    createWaypointLayer,
    updateRouteGraphics,
} from './createRouteLayers';
import {
    createAccessDestinationLayer,
    createAccessGapLayer,
    createCoverageLinkLayer,
    createAccessMarkersLayer,
    createAccessRequestedEntryLayer,
    createAccessRouteLayer,
    createAccessStartLayer,
    updateAccessDestinationGraphic,
    updateAccessRequestedEntryGraphic,
    updateAccessRouteGraphics,
    updateAccessStartGraphic,
    updateCoverageLinkGraphic,
} from './createAccessLayers';
import { filterSigpacFeaturesBySelection } from './filterSigpacFeaturesBySelection';
import { projectSelectionGeometry } from './projectSelectionGeometry';
import type { MissionArea } from '../../types/MissionArea';
import type { GeoZigZagRoute } from '../routes/parseGeoZigZagRouteGeoJSON';
import { t } from '../../i18n';
import type { AccessRoute } from '../routes/accessRouteApi';
import type { ManualObstacle } from '../../types/ManualObstacle';

interface CreateMapOptions {
    onMissionAreaToggled?: (feature: Graphic) => MissionArea[];
    isMissionAreaSelected?: (feature: Graphic) => boolean;
    onAccessDestinationSelected?: (feature: Graphic) => MissionArea | null;
    onAccessStartSelected?: (point: Point) => void;
    onAccessRequestedEntrySelected?: (point: Point) => void;
    onSelectionDrawingChanged?: (active: boolean) => void;
    onManualObstacleDrawingChanged?: (active: boolean) => void;
    onManualObstacleCompleted?: (graphic: Graphic) => void | Promise<void>;
}

interface NdviLayerEntry {
  groupLayer: GroupLayer;
  rasterUrl: string;
}

async function clearFeatureLayer(layer: FeatureLayer) {
    const existingFeatures = (await layer.queryFeatures()).features;

    if (existingFeatures.length === 0) {
        return;
    }

    await layer.applyEdits({
        deleteFeatures: existingFeatures,
    });
}

export async function createMap(
    container: HTMLDivElement,
    options: CreateMapOptions = {},
) {
    configureArcgis();
    const basemapResult = await createBaseMap();
    
    const recintosLayer = createDynamicSigpacRecintosLayer();
    const areaSelectionLayer = createAreaSelectionLayer();
    const missionAreaLayer = createMissionAreaLayer();
    const manualObstacleLayer = createManualObstacleLayer();
    const routeLayer = createRouteLayer();
    const workingPolygonLayer = createWorkingPolygonLayer();
    const outsideRouteSegmentsLayer = createOutsideRouteSegmentsLayer();
    const waypointLayer = createWaypointLayer();
    const accessStartLayer = createAccessStartLayer();
    const accessDestinationLayer = createAccessDestinationLayer();
    const accessRouteLayer = createAccessRouteLayer();
    const accessGapLayer = createAccessGapLayer();
    const coverageLinkLayer = createCoverageLinkLayer();
    const accessMarkersLayer = createAccessMarkersLayer();
    const accessRequestedEntryLayer = createAccessRequestedEntryLayer();
    const ndviLayersByMissionAreaId = new globalThis.Map<string, NdviLayerEntry>();
    const sigpacRequestGate = createSigpacRequestGate();
    let ndviLayersVisible = true;
    let accessStartPlacementEnabled = false;
    let selectionDrawingActive = false;
    let accessEntryPlacementEnabled = false;
    let manualObstacleDrawingActive = false;

    function setMissionAreas(missionAreas: MissionArea[]) {
        updateMissionAreaGraphics(missionAreaLayer, missionAreas);
        syncNdviLayers(missionAreas);
    }

    function setRoute(route: GeoZigZagRoute | null) {
        return updateRouteGraphics(routeLayer, workingPolygonLayer, outsideRouteSegmentsLayer, waypointLayer, route);
    }

    function setManualObstacles(obstacles: ManualObstacle[]) {
        updateManualObstacleGraphics(manualObstacleLayer, obstacles);
    }

    function setAccessStart(start: Point | null) {
        updateAccessStartGraphic(accessStartLayer, start);
    }

    function setAccessDestination(destination: MissionArea | null) {
        updateAccessDestinationGraphic(accessDestinationLayer, destination);
    }

    function setAccessStartPlacementEnabled(enabled: boolean) {
        accessStartPlacementEnabled = enabled;
        if (enabled) drawingSketch.cancel();
    }

    function setAccessRequestedEntry(entry: Point | null) {
        updateAccessRequestedEntryGraphic(accessRequestedEntryLayer, entry);
    }

    function setAccessEntryPlacementEnabled(enabled: boolean) {
        accessEntryPlacementEnabled = enabled;
        if (enabled) drawingSketch.cancel();
    }

    function setAccessRoute(route: AccessRoute | null) {
        updateAccessRouteGraphics(accessRouteLayer, accessGapLayer, accessMarkersLayer, route);
    }

    function setCoverageLink(coordinates: [number, number][] | null) {
        updateCoverageLinkGraphic(coverageLinkLayer, coordinates);
    }

    function setRouteVisible(visible: boolean) {
        routeLayer.visible = visible;
        outsideRouteSegmentsLayer.visible = visible;
    }

    function setWaypointsVisible(visible: boolean) {
        waypointLayer.visible = visible;
    }

    function setWorkingPolygonVisible(visible: boolean) {
        workingPolygonLayer.visible = visible;
    }

    function removeNdviLayer(missionAreaId: string) {
        const entry = ndviLayersByMissionAreaId.get(missionAreaId);

        if (!entry) {
            return;
        }

        map.remove(entry.groupLayer);
        ndviLayersByMissionAreaId.delete(missionAreaId);
        console.log('Grupo NDVI recortado eliminado:', missionAreaId);
    }

    function setNdviLayersVisible(visible: boolean) {
        ndviLayersVisible = visible;

        for (const { groupLayer } of ndviLayersByMissionAreaId.values()) {
            groupLayer.visible = visible;
        }
    }

    function syncNdviLayers(missionAreas: MissionArea[]) {
        const missionAreasWithNdvi = missionAreas.filter((missionArea) =>
            missionArea.ndvi.status === 'success' && Boolean(missionArea.ndvi.raster?.filename),
        );
        const missionAreasById = new globalThis.Map(
            missionAreasWithNdvi.map((missionArea) => [missionArea.id, missionArea]),
        );

        for (const [missionAreaId, entry] of ndviLayersByMissionAreaId) {
            const missionArea = missionAreasById.get(missionAreaId);

            if (!missionArea || entry.rasterUrl !== getNdviRasterUrl(missionArea.ndvi.raster!.filename)) {
                removeNdviLayer(missionAreaId);
            }
        }

        for (const missionArea of missionAreasWithNdvi) {
            const filename = missionArea.ndvi.raster!.filename;

            if (ndviLayersByMissionAreaId.has(missionArea.id)) {
                continue;
            }

            try {
                const groupLayer = createNdviLayer({
                    filename,
                    missionAreaId: missionArea.id,
                    recinto: missionArea.recinto,
                    geometry: missionArea.geometry,
                });
                groupLayer.visible = ndviLayersVisible;

                ndviLayersByMissionAreaId.set(missionArea.id, {
                  groupLayer,
                  rasterUrl: getNdviRasterUrl(filename),
                });
                map.add(groupLayer, map.layers.indexOf(missionAreaLayer));
                console.log('Grupo NDVI recortado añadido:', groupLayer);

                void groupLayer.loadAll().catch((error: unknown) => {
                    console.error('Error al cargar capa NDVI:', error);

                    if (ndviLayersByMissionAreaId.get(missionArea.id)?.groupLayer === groupLayer) {
                        removeNdviLayer(missionArea.id);
                    }
                });
            } catch (error) {
                console.error('Error al cargar capa NDVI:', error);
            }
        }
    }

    function updateMissionPopupAction(feature: Graphic | null | undefined) {
        const action = view.popup?.actions.find(
            (popupAction) => popupAction.id === 'select-mission-area',
        );

        if (!action || !feature) {
            return;
        }

        const isSelected = options.isMissionAreaSelected?.(feature) ?? false;
        action.title = isSelected ? 'Quitar de misión' : 'Añadir a misión';
        action.icon = isSelected ? 'minus' : 'plus';
    }

    function updateAccessDestinationPopupAction(feature: Graphic | null | undefined) {
        const action = view.popup?.actions.find(
            (popupAction) => popupAction.id === 'select-access-destination',
        );

        if (!action || !feature) {
            return;
        }

        action.title = t('access.chooseDestination');
        action.icon = 'flag';
    }

    async function handleSelectionComplete({
        graphic,
        tool,
    }: {
        graphic: Graphic;
        tool: string;
    }) {
        const request = sigpacRequestGate.begin();
        const isCurrent = () => sigpacRequestGate.isCurrent(request.id) && !request.signal.aborted;

        const selectionGeometry = graphic.geometry;

        if (!selectionGeometry || !isCurrent()) {
            return;
        }

        const {
            geometry: projectedSelectionGeometry,
            bbox,
        } = await projectSelectionGeometry(selectionGeometry);
        if (!isCurrent()) return;

        console.info('Consultando SIGPAC...', bbox);

        const bboxWidth = bbox.maxLongitude - bbox.minLongitude;
        const bboxHeight = bbox.maxLatitude - bbox.minLatitude;

        if (
            bboxWidth > SIGPAC_MAX_BBOX_WIDTH_DEGREES ||
            bboxHeight > SIGPAC_MAX_BBOX_HEIGHT_DEGREES
        ) {
            console.warn('La seleccion es demasiado grande para una consulta segura en esta fase.');
            if (!isCurrent()) return;
            await clearFeatureLayer(recintosLayer);
            return;
        }

        const result = await fetchSigpacRecintosByBbox(bbox, {
            signal: request.signal,
        });

        if (!isCurrent()) {
            return;
        }

        console.info(`SIGPAC ha devuelto ${result.features.length} recintos`);

        if (result.features.length > 0) {
            console.info('Ejemplo recinto SIGPAC:', result.features[0]);
        }

        const visibleFeatures = tool === 'polygon'
            ? await filterSigpacFeaturesBySelection(
                result.features,
                projectedSelectionGeometry,
            )
            : result.features;
        if (!isCurrent()) return;

        if (tool === 'polygon') {
            console.info(
                `${visibleFeatures.length} recintos intersectan con la seleccion`,
            );
        }

        console.info(`Recintos espaciales seleccionados: ${visibleFeatures.length}`);

        const enrichedFeatures = await enrichSigpacRecintos(visibleFeatures, {
            signal: request.signal,
        });

        if (!isCurrent()) {
            return;
        }

        const graphics = createSigpacGraphics(
            enrichedFeatures,
        );
        if (!isCurrent()) return;

        console.info('Graphics ArcGIS creados:', graphics.length);

        if (graphics[0]) {
            console.info('Primer graphic ArcGIS:', {
                spatialReference: graphics[0].geometry?.spatialReference?.toJSON(),
                extent: graphics[0].geometry?.extent?.toJSON(),
                attributes: graphics[0].attributes,
            });
        }

        await clearFeatureLayer(recintosLayer);
        if (!isCurrent()) return;

        if (graphics.length > 0) {
            await recintosLayer.applyEdits({
                addFeatures: graphics,
            });
        }
        if (!isCurrent()) return;

        removeCompletedSelectionGraphic(areaSelectionLayer, graphic, isCurrent());

        if (result.features.length === 0) {
            console.info('SIGPAC no ha devuelto recintos para esta seleccion.');
        }

        if (result.hasMore) {
            console.warn(
                'SIGPAC ha indicado que existen mas resultados que los devueltos por el limite actual.',
            );
        }

        sigpacRequestGate.complete(request.id);
    }
    
    const map = new Map({
        basemap: basemapResult.basemap ?? undefined,
        layers: [recintosLayer, missionAreaLayer, manualObstacleLayer, accessDestinationLayer, accessGapLayer, accessRouteLayer, accessMarkersLayer, accessRequestedEntryLayer, coverageLinkLayer, workingPolygonLayer, routeLayer, outsideRouteSegmentsLayer, waypointLayer, accessStartLayer, areaSelectionLayer],
    });

    const view = new MapView({
        container,
        map,
        center: initialMapViewConfig.center,
        zoom: initialMapViewConfig.zoom,
    });

    await Promise.all([
        view.when(),
        recintosLayer.load(),
    ]);

    const popupActionHandle = reactiveUtils.on(
        () => view.popup?.viewModel,
        'trigger-action',
        (event: ActionEvent) => {
            const feature = view.popup?.selectedFeature;

            if (!feature) {
                return;
            }

            if (event.action.id === 'select-access-destination') {
                const destination = options.onAccessDestinationSelected?.(feature);

                if (destination) {
                    setAccessDestination(destination);
                }
                return;
            }

            if (event.action.id !== 'select-mission-area') {
                return;
            }

            const missionAreas = options.onMissionAreaToggled?.(feature);

            if (missionAreas) {
                setMissionAreas(missionAreas);
                updateMissionPopupAction(feature);
            }
        },
    );
    const popupFeatureHandle = reactiveUtils.watch(
        () => view.popup?.selectedFeature,
        (feature) => {
            updateMissionPopupAction(feature);
            updateAccessDestinationPopupAction(feature);
        },
    );
    view.addHandles([popupActionHandle, popupFeatureHandle]);

    const accessStartHandle = view.on('click', (event: ClickEvent) => {
        if ((!accessStartPlacementEnabled && !accessEntryPlacementEnabled) || selectionDrawingActive || manualObstacleDrawingActive || !event.mapPoint) {
            return;
        }

        const start = event.mapPoint.clone();
        if (accessStartPlacementEnabled) {
            setAccessStart(start);
            options.onAccessStartSelected?.(start);
            accessStartPlacementEnabled = false;
        } else {
            setAccessRequestedEntry(start);
            options.onAccessRequestedEntrySelected?.(start);
            accessEntryPlacementEnabled = false;
        }
    });

    const drawingSketch = createDrawingSketch({
        view,
        selectionLayer: areaSelectionLayer,
        obstacleLayer: manualObstacleLayer,
        onSelectionDrawingChanged: (active) => {
            selectionDrawingActive = active;
            if (active) {
                accessStartPlacementEnabled = false;
                accessEntryPlacementEnabled = false;
            }
            options.onSelectionDrawingChanged?.(active);
        },
        onSelectionComplete: handleSelectionComplete,
        onObstacleDrawingChanged: (active) => {
            manualObstacleDrawingActive = active;
            if (active) {
                accessStartPlacementEnabled = false;
                accessEntryPlacementEnabled = false;
            }
            options.onManualObstacleDrawingChanged?.(active);
        },
        onObstacleComplete: options.onManualObstacleCompleted,
    });
    view.ui.add(drawingSketch.element, 'top-right');

    function setManualObstacleDrawingEnabled(enabled: boolean) {
        if (enabled) {
            drawingSketch.startObstacle();
            return;
        }
        drawingSketch.cancel();
    }

    function dispose() {
        sigpacRequestGate.invalidate();
        updateRouteGraphics(routeLayer, workingPolygonLayer, outsideRouteSegmentsLayer, waypointLayer, null);
        updateAccessRouteGraphics(accessRouteLayer, accessGapLayer, accessMarkersLayer, null);
        updateCoverageLinkGraphic(coverageLinkLayer, null);
        view.ui.remove(drawingSketch.element);
        drawingSketch.dispose();
        accessStartHandle.remove();

        for (const { groupLayer } of ndviLayersByMissionAreaId.values()) {
            map.remove(groupLayer);
        }

        ndviLayersByMissionAreaId.clear();
    }

    return { 
        map, 
        view,
        basemapWarning: basemapResult.warning,
        basemapLoaded: basemapResult.loaded,
        setMissionAreas,
        setManualObstacles,
        setNdviLayersVisible,
        setRoute,
        setRouteVisible,
        setWaypointsVisible,
        setWorkingPolygonVisible,
        setAccessStart,
        setAccessDestination,
        setAccessStartPlacementEnabled,
        setAccessRequestedEntry,
        setAccessEntryPlacementEnabled,
        setAccessRoute,
        setCoverageLink,
        setManualObstacleDrawingEnabled,
        dispose,
    };
}
