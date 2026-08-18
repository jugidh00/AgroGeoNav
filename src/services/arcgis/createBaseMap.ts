import Basemap from '@arcgis/core/Basemap';
import BasemapStyle from '@arcgis/core/support/BasemapStyle';

import { initialBasemapStyleConfig } from '../../config/mapBasemap';

interface CreateBaseMapResult {
  basemap: Basemap | null;
  warning: string | null;
  loaded: boolean;
}

function getBasemapErrorMessage(error: unknown) {
  const rawMessage = error instanceof Error ? error.message : String(error);

  if (/api key|authentication|token|unauthorized|forbidden/i.test(rawMessage)) {
    return 'No se pudo autenticar el mapa base de ArcGIS. El visor seguirá disponible.';
  }

  if (/network|fetch|failed|load/i.test(rawMessage)) {
    return 'No se pudo cargar el mapa base de ArcGIS por un problema de red. El visor seguirá disponible.';
  }

  return 'No se pudo cargar el mapa base de ArcGIS. El visor seguirá disponible.';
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
      warning: getBasemapErrorMessage(error),
      loaded: false,
    };
  }
}