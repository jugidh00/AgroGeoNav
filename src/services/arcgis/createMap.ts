import Map from '@arcgis/core/Map';
import type Graphic from '@arcgis/core/Graphic';
import FeatureLayer from '@arcgis/core/layers/FeatureLayer';
import MapView from '@arcgis/core/views/MapView';

import '@arcgis/map-components/components/arcgis-legend';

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
import { createAreaSelectionSketch } from './createAreaSelectionSketch';
import { createBaseMap } from './createBaseMap';
import { filterSigpacFeaturesBySelection } from './filterSigpacFeaturesBySelection';
import { projectSelectionGeometry } from './projectSelectionGeometry';

async function clearFeatureLayer(layer: FeatureLayer) {
    const existingFeatures = (await layer.queryFeatures()).features;

    if (existingFeatures.length === 0) {
        return;
    }

    await layer.applyEdits({
        deleteFeatures: existingFeatures,
    });
}

export async function createMap(container: HTMLDivElement) {
    const arcgisConfigResult = configureArcgis();

    const basemapResult = arcgisConfigResult.ok
        ? await createBaseMap()
        : {
            basemap: null,
            warning: arcgisConfigResult.warning,
            loaded: false,
        };
    
    const recintosLayer = createDynamicSigpacRecintosLayer();
    const areaSelectionLayer = createAreaSelectionLayer();
    let currentSigpacRequestController: AbortController | null = null;

    async function handleSelectionComplete({
        graphic,
        tool,
    }: {
        graphic: Graphic;
        tool: string;
    }) {
        currentSigpacRequestController?.abort();

        const abortController = new AbortController();
        currentSigpacRequestController = abortController;

        const selectionGeometry = graphic.geometry;

        if (!selectionGeometry) {
            return;
        }

        const {
            geometry: projectedSelectionGeometry,
            bbox,
        } = await projectSelectionGeometry(selectionGeometry);

        console.info('Consultando SIGPAC...', bbox);

        const bboxWidth = bbox.maxLongitude - bbox.minLongitude;
        const bboxHeight = bbox.maxLatitude - bbox.minLatitude;

        if (
            bboxWidth > SIGPAC_MAX_BBOX_WIDTH_DEGREES ||
            bboxHeight > SIGPAC_MAX_BBOX_HEIGHT_DEGREES
        ) {
            console.warn('La seleccion es demasiado grande para una consulta segura en esta fase.');
            await clearFeatureLayer(recintosLayer);
            return;
        }

        const result = await fetchSigpacRecintosByBbox(bbox, {
            signal: abortController.signal,
        });

        if (abortController.signal.aborted) {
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

        if (tool === 'polygon') {
            console.info(
                `${visibleFeatures.length} recintos intersectan con la seleccion`,
            );
        }

        console.info(`Recintos espaciales seleccionados: ${visibleFeatures.length}`);

        const enrichedFeatures = await enrichSigpacRecintos(visibleFeatures, {
            signal: abortController.signal,
        });

        if (abortController.signal.aborted) {
            return;
        }

        const graphics = createSigpacGraphics(
            enrichedFeatures,
        );

        console.info('Graphics ArcGIS creados:', graphics.length);

        if (graphics[0]) {
            console.info('Primer graphic ArcGIS:', {
                spatialReference: graphics[0].geometry?.spatialReference?.toJSON(),
                extent: graphics[0].geometry?.extent?.toJSON(),
                attributes: graphics[0].attributes,
            });
        }

        await clearFeatureLayer(recintosLayer);

        if (graphics.length > 0) {
            await recintosLayer.applyEdits({
                addFeatures: graphics,
            });
        }

        if (result.features.length === 0) {
            console.info('SIGPAC no ha devuelto recintos para esta seleccion.');
        }

        if (result.hasMore) {
            console.warn(
                'SIGPAC ha indicado que existen mas resultados que los devueltos por el limite actual.',
            );
        }
    }
    
    const map = new Map({
        basemap: basemapResult.basemap ?? undefined,
        layers: [recintosLayer, areaSelectionLayer],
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

    const legend = document.createElement('arcgis-legend');
    legend.view = view;
    view.ui.add(legend, 'bottom-right');

    const areaSelectionSketch = createAreaSelectionSketch({
        view,
        layer: areaSelectionLayer,
        onSelectionComplete: handleSelectionComplete,
    });
    view.ui.add(areaSelectionSketch, 'top-right');

    return { 
        map, 
        view,
        basemapWarning: basemapResult.warning,
        basemapLoaded: basemapResult.loaded,
    };
}
