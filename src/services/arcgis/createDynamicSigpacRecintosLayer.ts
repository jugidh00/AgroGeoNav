import FeatureLayer from '@arcgis/core/layers/FeatureLayer';
import SpatialReference from '@arcgis/core/geometry/SpatialReference';

import { createSigpacRecintosPopupTemplate } from './createSigpacRecintosPopupTemplate';
import { createSigpacRecintosRenderer } from './createSigpacRecintosRenderer';

export function createDynamicSigpacRecintosLayer(): FeatureLayer {
  return new FeatureLayer({
    id: 'sigpac-recintos-dinamicos',
    title: 'Recintos SIGPAC',
    source: [],
    geometryType: 'polygon',
    spatialReference: SpatialReference.WGS84,
    objectIdField: 'objectId',
    outFields: ['*'],
    fields: [
      { name: 'objectId', alias: 'Object ID', type: 'oid' },
      { name: 'featureId', alias: 'Feature ID', type: 'string' },
      { name: 'dn_pk', alias: 'DN PK', type: 'integer' },
      { name: 'provincia', alias: 'Provincia', type: 'integer' },
      { name: 'municipio', alias: 'Municipio', type: 'integer' },
      { name: 'agregado', alias: 'Agregado', type: 'integer' },
      { name: 'zona', alias: 'Zona', type: 'integer' },
      { name: 'poligono', alias: 'Poligono', type: 'integer' },
      { name: 'parcela', alias: 'Parcela', type: 'integer' },
      { name: 'recinto', alias: 'Recinto', type: 'integer' },
      { name: 'pendiente_media', alias: 'Pendiente media', type: 'double' },
      { name: 'altitud', alias: 'Altitud', type: 'integer' },
      { name: 'uso_sigpac', alias: 'Codigo de uso SIGPAC', type: 'string' },
      { name: 'uso_descripcion', alias: 'Uso', type: 'string' },
      { name: 'superficie', alias: 'Superficie (ha)', type: 'double' },
      { name: 'coef_regadio', alias: 'Coeficiente de regadio', type: 'double' },
      { name: 'admisibilidad', alias: 'Admisibilidad', type: 'double' },
      { name: 'incidencias', alias: 'Incidencias', type: 'string' },
      { name: 'region', alias: 'Region', type: 'string' },
      { name: 'referencia_sigpac', alias: 'Referencia SIGPAC', type: 'string' },
    ],
    renderer: createSigpacRecintosRenderer(),
    popupTemplate: createSigpacRecintosPopupTemplate(),
  });
}
