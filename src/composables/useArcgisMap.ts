import { computed, shallowRef, ref, watch } from 'vue';
import type Map from '@arcgis/core/Map';
import type Polyline from '@arcgis/core/geometry/Polyline';
import type Point from '@arcgis/core/geometry/Point';
import type MapView from '@arcgis/core/views/MapView';

import { createMap } from '../services/arcgis/createMap';
import { useMission } from './useMission';
import type { MissionArea } from '../types/MissionArea';
import { parseGeoZigZagRouteGeoJSON } from '../services/routes/parseGeoZigZagRouteGeoJSON';
import { t } from '../i18n';
import { createMissionAreaFromSigpacFeature } from '../services/arcgis/createMissionAreaFromSigpacFeature';

const MAX_ROUTE_FILE_SIZE_BYTES = 5 * 1024 * 1024;

function isSupportedRouteFilename(filename: string): boolean {
    return /\.geojson$|\.json$/i.test(filename);
}

export function useArcgisMap() {
    const mapContainer = ref<HTMLDivElement | null>(null);

    const map = shallowRef<Map | null>(null);
    const view = shallowRef<MapView | null>(null);

    const loading = ref(false);
    const error = ref<string | null>(null);
    const basemapWarning = ref<string | null>(null);
    const ndviVisible = ref(true);
    const routeFileName = ref<string | null>(null);
    const routeLoading = ref(false);
    const routeErrorKey = ref<string | null>(null);
    const routeError = computed(() => routeErrorKey.value ? t(routeErrorKey.value) : null);
    const routeContainmentStatus = ref<'legacy' | 'contained' | 'outside'>('legacy');
    const routeHasWorkingPolygon = ref(false);
    const routeVisible = ref(true);
    const routeWaypointsVisible = ref(true);
    const routeWorkingPolygonVisible = ref(true);
    const accessStart = shallowRef<Point | null>(null);
    const accessDestination = shallowRef<MissionArea | null>(null);
    const accessStartPlacementEnabled = ref(false);
    const loadedRoute = shallowRef<ReturnType<typeof parseGeoZigZagRouteGeoJSON> | null>(null);
    const {
        selectedMissionAreas,
        removeMissionArea,
        clearMissionAreas,
        exportMission,
        exportFieldGeoJSON,
        isSigpacFeatureSelected,
        toggleMissionArea,
    } = useMission();
    let setMissionAreasOnMap: ((missionAreas: MissionArea[]) => void) | null = null;
    let setNdviLayersVisibleOnMap: ((visible: boolean) => void) | null = null;
    let setRouteOnMap: ((route: ReturnType<typeof parseGeoZigZagRouteGeoJSON> | null) => Polyline | null) | null = null;
    let setRouteVisibleOnMap: ((visible: boolean) => void) | null = null;
    let setWaypointsVisibleOnMap: ((visible: boolean) => void) | null = null;
    let setWorkingPolygonVisibleOnMap: ((visible: boolean) => void) | null = null;
    let setAccessStartOnMap: ((start: Point | null) => void) | null = null;
    let setAccessDestinationOnMap: ((destination: MissionArea | null) => void) | null = null;
    let setAccessStartPlacementEnabledOnMap: ((enabled: boolean) => void) | null = null;
    let disposeMap: (() => void) | null = null;
    let routeLoadRequestId = 0;

    watch(selectedMissionAreas, (missionAreas) => {
        setMissionAreasOnMap?.(missionAreas);
    });

    async function initialize() {
        if(!mapContainer.value)  {
            error.value = t('map.containerUnavailable')
            return;
        }

        loading.value = true;
        error.value = null;
        basemapWarning.value = null;

        try {
            const result = await createMap(mapContainer.value, {
                onMissionAreaToggled: toggleMissionArea,
                isMissionAreaSelected: isSigpacFeatureSelected,
                onAccessDestinationSelected: (feature) => {
                    const destination = createMissionAreaFromSigpacFeature(feature);
                    accessDestination.value = destination;
                    return destination;
                },
                onAccessStartSelected: (start) => {
                    accessStart.value = start;
                    accessStartPlacementEnabled.value = false;
                },
                onSelectionDrawingChanged: (active) => {
                    if (active) {
                        accessStartPlacementEnabled.value = false;
                        setAccessStartPlacementEnabledOnMap?.(false);
                    }
                },
            });

            map.value = result.map;
            view.value = result.view;
            basemapWarning.value = result.basemapWarning;
            setMissionAreasOnMap = result.setMissionAreas;
            setNdviLayersVisibleOnMap = result.setNdviLayersVisible;
            setRouteOnMap = result.setRoute;
            setRouteVisibleOnMap = result.setRouteVisible;
            setWaypointsVisibleOnMap = result.setWaypointsVisible;
            setWorkingPolygonVisibleOnMap = result.setWorkingPolygonVisible;
            setAccessStartOnMap = result.setAccessStart;
            setAccessDestinationOnMap = result.setAccessDestination;
            setAccessStartPlacementEnabledOnMap = result.setAccessStartPlacementEnabled;
            disposeMap = result.dispose;
            setMissionAreasOnMap(selectedMissionAreas.value);
            setNdviLayersVisibleOnMap(ndviVisible.value);

            await view.value.when();

            if (result.basemapLoaded) {
                console.info('El mapa base oficial de ArcGIS se ha cargado correctamente.');
            } 
            else if (result.basemapWarning) {
                console.warn(result.basemapWarning);
            }
        } catch(err) {
            console.error('Map initialization failed:', err);
            error.value = t('map.unavailable');
        } finally {
            loading.value = false;
        }
    }

    function destroy() {
        routeLoadRequestId += 1;
        setMissionAreasOnMap?.([]);
        setRouteOnMap?.(null);
        disposeMap?.();
        setNdviLayersVisibleOnMap = null;
        setRouteOnMap = null;
        setRouteVisibleOnMap = null;
        setWaypointsVisibleOnMap = null;
        setWorkingPolygonVisibleOnMap = null;
        setAccessStartOnMap = null;
        setAccessDestinationOnMap = null;
        setAccessStartPlacementEnabledOnMap = null;
        disposeMap = null;

        if(view.value) {
            view.value.destroy();
            view.value = null;
        }

        map.value= null;
        setMissionAreasOnMap = null;
    }

    function removeMissionAreaFromMap(id: string) {
        const missionAreas = removeMissionArea(id);
        setMissionAreasOnMap?.(missionAreas);
    }

    function clearMissionSelection() {
        const missionAreas = clearMissionAreas();
        setMissionAreasOnMap?.(missionAreas);
    }

    function setNdviVisible(visible: boolean) {
        ndviVisible.value = visible;
        setNdviLayersVisibleOnMap?.(visible);
    }

    async function loadRoute(file: File) {
        const requestId = ++routeLoadRequestId;
        routeLoading.value = true;
        routeErrorKey.value = null;

        try {
            if (!isSupportedRouteFilename(file.name)) {
                throw new Error(t('coverage.invalidExtension'));
            }

            if (file.size > MAX_ROUTE_FILE_SIZE_BYTES) {
                throw new Error(t('coverage.fileTooLarge'));
            }

            let source: string;

            try {
                source = await file.text();
            } catch {
                throw new Error(t('coverage.invalidJson'));
            }

            let route: ReturnType<typeof parseGeoZigZagRouteGeoJSON>;
            try {
                route = parseGeoZigZagRouteGeoJSON(JSON.parse(source) as unknown);
            } catch {
                throw new Error(t('coverage.loadFailed'));
            }

            if (requestId !== routeLoadRequestId) {
                return;
            }

            const geometry = setRouteOnMap?.(route);

            if (!geometry || !view.value) {
                throw new Error(t('coverage.mapUnavailable'));
            }

            routeFileName.value = file.name;
            loadedRoute.value = route;
            routeContainmentStatus.value = route.containment?.status ?? 'legacy';
            routeHasWorkingPolygon.value = Boolean(route.workingPolygon);
            routeVisible.value = true;
            routeWaypointsVisible.value = true;
            routeWorkingPolygonVisible.value = Boolean(route.workingPolygon);
            setRouteVisibleOnMap?.(true);
            setWaypointsVisibleOnMap?.(true);
            setWorkingPolygonVisibleOnMap?.(Boolean(route.workingPolygon));
            await view.value.goTo(geometry, { duration: 500 }).catch(() => undefined);
        } catch (loadError) {
            if (requestId !== routeLoadRequestId) {
                return;
            }

            console.error('Coverage load failed:', loadError);
            const knownErrorKeys = [
                'coverage.invalidExtension',
                'coverage.fileTooLarge',
                'coverage.invalidJson',
                'coverage.mapUnavailable',
            ];
            routeErrorKey.value = loadError instanceof Error
                ? knownErrorKeys.find((key) => loadError.message === t(key)) ?? 'coverage.loadFailed'
                : 'coverage.loadFailed';
        } finally {
            if (requestId === routeLoadRequestId) {
                routeLoading.value = false;
            }
        }
    }

    function setRouteVisible(visible: boolean) {
        routeVisible.value = visible;
        setRouteVisibleOnMap?.(visible);
    }

    function setRouteWaypointsVisible(visible: boolean) {
        routeWaypointsVisible.value = visible;
        setWaypointsVisibleOnMap?.(visible);
    }

    function setRouteWorkingPolygonVisible(visible: boolean) {
        routeWorkingPolygonVisible.value = visible;
        setWorkingPolygonVisibleOnMap?.(visible);
    }

    function removeRoute() {
        routeLoadRequestId += 1;
        setRouteOnMap?.(null);
        loadedRoute.value = null;
        routeFileName.value = null;
        routeErrorKey.value = null;
        routeLoading.value = false;
        routeContainmentStatus.value = 'legacy';
        routeHasWorkingPolygon.value = false;
        routeVisible.value = true;
        routeWaypointsVisible.value = true;
        routeWorkingPolygonVisible.value = true;
    }

    function setAccessStartPlacementEnabled(enabled: boolean) {
        accessStartPlacementEnabled.value = enabled;
        setAccessStartPlacementEnabledOnMap?.(enabled);
    }

    function clearAccessStart() {
        accessStart.value = null;
        setAccessStartPlacementEnabled(false);
        setAccessStartOnMap?.(null);
    }

    function clearAccessDestination() {
        accessDestination.value = null;
        setAccessDestinationOnMap?.(null);
    }

    return {
        mapContainer,
        map,
        view,
        loading,
        error,
        basemapWarning,
        ndviVisible,
        routeFileName,
        routeLoading,
        routeError,
        routeContainmentStatus,
        routeHasWorkingPolygon,
        routeVisible,
        routeWaypointsVisible,
        routeWorkingPolygonVisible,
        accessStart,
        accessDestination,
        accessStartPlacementEnabled,
        routeStatistics: computed(() => loadedRoute.value?.statistics ?? null),
        selectedMissionAreas,
        initialize,
        destroy,
        removeMissionAreaFromMap,
        clearMissionSelection,
        exportMission,
        exportFieldGeoJSON,
        setNdviVisible,
        loadRoute,
        setRouteVisible,
        setRouteWaypointsVisible,
        setRouteWorkingPolygonVisible,
        removeRoute,
        setAccessStartPlacementEnabled,
        clearAccessStart,
        clearAccessDestination,
    };
}
