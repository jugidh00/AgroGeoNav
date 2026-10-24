import { computed, shallowRef, ref, watch } from 'vue';
import type Map from '@arcgis/core/Map';
import type Polyline from '@arcgis/core/geometry/Polyline';
import type MapView from '@arcgis/core/views/MapView';

import { createMap } from '../services/arcgis/createMap';
import { useMission } from './useMission';
import type { MissionArea } from '../types/MissionArea';
import { parseGeoZigZagRouteGeoJSON } from '../services/routes/parseGeoZigZagRouteGeoJSON';
import { t } from '../i18n';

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
            });

            map.value = result.map;
            view.value = result.view;
            basemapWarning.value = result.basemapWarning;
            setMissionAreasOnMap = result.setMissionAreas;
            setNdviLayersVisibleOnMap = result.setNdviLayersVisible;
            setRouteOnMap = result.setRoute;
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

            let value: unknown;

            try {
                value = JSON.parse(await file.text()) as unknown;
            } catch {
                throw new Error(t('coverage.invalidJson'));
            }

            const route = parseGeoZigZagRouteGeoJSON(value);

            if (requestId !== routeLoadRequestId) {
                return;
            }

            const geometry = setRouteOnMap?.(route);

            if (!geometry || !view.value) {
                throw new Error(t('coverage.mapUnavailable'));
            }

            routeFileName.value = file.name;
            routeContainmentStatus.value = route.containment?.status ?? 'legacy';
            routeHasWorkingPolygon.value = Boolean(route.workingPolygon);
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
        selectedMissionAreas,
        initialize,
        destroy,
        removeMissionAreaFromMap,
        clearMissionSelection,
        exportMission,
        exportFieldGeoJSON,
        setNdviVisible,
        loadRoute,
    };
}
