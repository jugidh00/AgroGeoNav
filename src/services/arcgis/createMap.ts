import Map from '@arcgis/core/Map';
import MapView from '@arcgis/core/views/MapView';

import '@arcgis/map-components/components/arcgis-legend';

import { initialMapViewConfig } from '../../config/mapConfig';
import { configureArcgis } from './configureArcgis';
import { createAreaSelectionLayer } from './createAreaSelectionLayer';
import { createAreaSelectionSketch } from './createAreaSelectionSketch';
import { createBaseMap } from './createBaseMap';
import { createSigpacRecintosLayer } from './createSigpacRecintosLayer';

export async function createMap(container: HTMLDivElement) {
    const arcgisConfigResult = configureArcgis();

    const basemapResult = arcgisConfigResult.ok
        ? await createBaseMap()
        : {
            basemap: null,
            warning: arcgisConfigResult.warning,
            loaded: false,
        };
    
    const recintosLayer = createSigpacRecintosLayer();
    const areaSelectionLayer = createAreaSelectionLayer();
    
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
        recintosLayer.when(),
    ]);

    const legend = document.createElement('arcgis-legend');
    legend.view = view;
    view.ui.add(legend, 'bottom-right');

    const areaSelectionSketch = createAreaSelectionSketch({
        view,
        layer: areaSelectionLayer,
    });
    view.ui.add(areaSelectionSketch, 'top-right');
    
    if (recintosLayer.fullExtent) {
        await view.goTo(
            recintosLayer.fullExtent.expand(1.1),
            {
                duration: 800,
            },
        );
    }

    return { 
        map, 
        view,
        basemapWarning: basemapResult.warning,
        basemapLoaded: basemapResult.loaded,
    };
}