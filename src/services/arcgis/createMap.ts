import Map from '@arcgis/core/Map';
import MapView from '@arcgis/core/views/MapView';

import { initialMapViewConfig } from '../../config/mapConfig';

export function createMap(container: HTMLDivElement) {
    const map = new Map({
        basemap: initialMapViewConfig.basemap,
    });

    const view = new MapView({
        container,
        map,
        center: initialMapViewConfig.center,
        zoom: initialMapViewConfig.zoom,
    });

    return { map, view };
}