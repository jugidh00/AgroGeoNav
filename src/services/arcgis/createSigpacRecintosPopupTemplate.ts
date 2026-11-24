export function createSigpacRecintosPopupTemplate() {
  return {
    title: 'Recinto SIGPAC {poligono}/{parcela}/{recinto}',
    actions: [
      {
        type: 'button' as const,
        id: 'select-mission-area',
        title: 'Añadir a misión',
        icon: 'plus' as const,
      },
      {
        type: 'button' as const,
        id: 'select-access-destination',
        title: 'Elegir como destino de acceso',
        icon: 'flag' as const,
      },
    ],
    content: [
      {
        type: 'fields',
        fieldInfos: [
          {
            fieldName: 'referencia_sigpac',
            label: 'Referencia SIGPAC',
          },
          {
            fieldName: 'uso_descripcion',
            label: 'Uso',
          },
          {
            fieldName: 'uso_sigpac',
            label: 'Codigo de uso SIGPAC',
          },
          {
            fieldName: 'superficie',
            label: 'Superficie (ha)',
            format: {
              places: 4,
              digitSeparator: true,
            },
          },
          {
            fieldName: 'altitud',
            label: 'Altitud',
            format: {
              places: 0,
              digitSeparator: true,
            },
          },
          {
            fieldName: 'pendiente_media',
            label: 'Pendiente media',
            format: {
              places: 2,
              digitSeparator: true,
            },
          },
          {
            fieldName: 'poligono',
            label: 'Poligono',
          },
          {
            fieldName: 'parcela',
            label: 'Parcela',
          },
          {
            fieldName: 'recinto',
            label: 'Recinto',
          },
          {
            fieldName: 'coef_regadio',
            label: 'Coeficiente de regadio',
            format: {
              places: 2,
              digitSeparator: true,
            },
          },
          {
            fieldName: 'admisibilidad',
            label: 'Admisibilidad',
            format: {
              places: 2,
              digitSeparator: true,
            },
          },
          {
            fieldName: 'incidencias',
            label: 'Incidencias',
          },
          {
            fieldName: 'region',
            label: 'Region',
          },
        ],
      },
    ],
  };
}
