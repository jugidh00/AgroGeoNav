import { shallowRef, ref } from 'vue';
import type Map from '@arcgis/core/Map';
import type MapView from '@arcgis/core/views/MapView';

import { createMap } from '../services/arcgis/createMap';

export function useArcgisMap() {
    const mapContainer = ref<HTMLDivElement | null>(null);

    const map = shallowRef<Map | null>(null);
    const view = shallowRef<MapView | null>(null);

    const loading = ref(false);
    const error = ref<string | null>(null);
    const basemapWarning = ref<string | null>(null)

    async function initialize() {
        if(!mapContainer.value)  {
            error.value = 'No existe el contenedor del mapa.'
            return;
        }

        loading.value = true;
        error.value = null;
        basemapWarning.value = null;

        try {
            const result = await createMap(mapContainer.value);

            map.value = result.map;
            view.value = result.view;
            basemapWarning.value = result.basemapWarning;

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
        if(view.value) {
            view.value.destroy();
            view.value = null;
        }

        map.value= null;
    }

    return {
        mapContainer,
        map,
        view,
        loading,
        error,
        basemapWarning,
        initialize,
        destroy,
    };
}
