import Basemap from '@arcgis/core/Basemap';
import BasemapStyle from '@arcgis/core/support/BasemapStyle';

import { initialBasemapStyleConfig } from '../../config/mapBasemap';

interface CreateBaseMapResult {
  basemap: Basemap | null;
  warning: string | null;
  loaded: boolean;
}

export async function createBaseMap(): Promise<CreateBaseMapResult> {
  try {
    const basemap = new Basemap({
      style: new BasemapStyle({
        id: initialBasemapStyleConfig.id,
        language: initialBasemapStyleConfig.language,
      }),
    });

    await basemap.load();

    return {
      basemap,
      warning: null,
      loaded: true,
    };
  } catch (error) {
    console.error('Error al cargar el mapa base de ArcGIS:', error);

    return {
      basemap: null,
      warning: 'No se pudo cargar el mapa base de ArcGIS. El visor seguirá disponible.',
      loaded: false,
    };
  }
}
