import { shallowRef, ref, watch } from 'vue';
import type Map from '@arcgis/core/Map';
import type Polyline from '@arcgis/core/geometry/Polyline';
import type MapView from '@arcgis/core/views/MapView';

import { createMap } from '../services/arcgis/createMap';
import { useMission } from './useMission';
import type { MissionArea } from '../types/MissionArea';
import { parseGeoZigZagRouteGeoJSON } from '../services/routes/parseGeoZigZagRouteGeoJSON';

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
    const routeError = ref<string | null>(null);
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
            error.value = 'No existe el contenedor del mapa.'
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
            error.value = err instanceof Error ? err.message : 'No se puedo inicializar el mapa.';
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
        routeError.value = null;

        try {
            if (!isSupportedRouteFilename(file.name)) {
                throw new Error('Selecciona un archivo con extensión .geojson o .json.');
            }

            if (file.size > MAX_ROUTE_FILE_SIZE_BYTES) {
                throw new Error('El archivo de ruta supera el límite de 5 MiB.');
            }

            let value: unknown;

            try {
                value = JSON.parse(await file.text()) as unknown;
            } catch {
                throw new Error('El archivo no contiene JSON válido.');
            }

            const route = parseGeoZigZagRouteGeoJSON(value);

            if (requestId !== routeLoadRequestId) {
                return;
            }

            const geometry = setRouteOnMap?.(route);

            if (!geometry || !view.value) {
                throw new Error('El mapa no está disponible para mostrar la ruta.');
            }

            routeFileName.value = file.name;
            await view.value.goTo(geometry, { duration: 500 }).catch(() => undefined);
        } catch (loadError) {
            if (requestId !== routeLoadRequestId) {
                return;
            }

            routeError.value = loadError instanceof Error
                ? loadError.message
                : 'No se ha podido cargar la ruta.';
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
