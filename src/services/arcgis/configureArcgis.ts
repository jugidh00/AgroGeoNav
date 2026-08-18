import esriConfig from '@arcgis/core/config';

interface ConfigureArcgisResult {
  ok: boolean;
  warning: string | null;
}

export function configureArcgis(): ConfigureArcgisResult {
  const apiKey = import.meta.env.VITE_ARCGIS_API_KEY?.trim();

  if (!apiKey) {
    return {
      ok: false,
      warning:
        'Falta la variable de entorno VITE_ARCGIS_API_KEY. El visor se abrirá sin mapa base.',
    };
  }

  esriConfig.apiKey = apiKey;

  return {
    ok: true,
    warning: null,
  };
}