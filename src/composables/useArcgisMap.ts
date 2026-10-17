import { shallowRef, ref, watch } from 'vue';
import type Map from '@arcgis/core/Map';
import type MapView from '@arcgis/core/views/MapView';

import { createMap } from '../services/arcgis/createMap';
import { useMission } from './useMission';
import type { MissionArea } from '../types/MissionArea';

export function useArcgisMap() {
    const mapContainer = ref<HTMLDivElement | null>(null);

    const map = shallowRef<Map | null>(null);
    const view = shallowRef<MapView | null>(null);

    const loading = ref(false);
    const error = ref<string | null>(null);
    const basemapWarning = ref<string | null>(null);
    const ndviVisible = ref(true);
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
        setMissionAreasOnMap?.([]);
        setNdviLayersVisibleOnMap = null;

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

    return {
        mapContainer,
        map,
        view,
        loading,
        error,
        basemapWarning,
        ndviVisible,
        selectedMissionAreas,
        initialize,
        destroy,
        removeMissionAreaFromMap,
        clearMissionSelection,
        exportMission,
        exportFieldGeoJSON,
        setNdviVisible,
    };
}
