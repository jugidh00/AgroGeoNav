import GeoJSONLayer from '@arcgis/core/layers/GeoJSONLayer';
import SimpleFillSymbol from '@arcgis/core/symbols/SimpleFillSymbol';
import SimpleLineSymbol from '@arcgis/core/symbols/SimpleLineSymbol';
import UniqueValueRenderer from '@arcgis/core/renderers/UniqueValueRenderer';

import { sigpacUseStyles } from '../../config/sigpacUseStyles';

const createRecintoSymbol = (color: readonly number[]) =>
    new SimpleFillSymbol({
        color: [...color],
        outline: new SimpleLineSymbol({
            color: [60, 60, 60, 0.8],
            width: 1,
        }),
    });

const recintosRenderer = new UniqueValueRenderer({
    field: 'uso_sigpac',

    defaultLabel: 'Otros usos',

    defaultSymbol: createRecintoSymbol([180, 180, 180, 0.4]),

    uniqueValueInfos: sigpacUseStyles.map((use) => ({
        value: use.value,
        label: use.label,
        symbol: createRecintoSymbol(use.color),
    })),

});

export function createSigpacRecintosLayer(): GeoJSONLayer {
    return new GeoJSONLayer({
        id: 'sigpac-recintos-tabuyo',
        title: 'Recintos SIGPAc - Tabuyo del Monte',

        url: '/data/sigpac/tabuyo-del-monte/recintos.geojson',

        objectIdField: 'objectid',
        outFields: ['*'],
        renderer: recintosRenderer,

        popupTemplate: {
            title: 'Recinto SIGPAC {poligono}/{parcela}/{recinto}',

            content: [
                {
                    type: 'fields',
                    fieldInfos: [
                        {
                            fieldName: 'referencia-sigpac',
                            label: 'Referencia SIGPAC',
                        },
                        {
                            fieldName: 'uso_descripcion',
                            label: 'Uso del terreno'
                        },
                        {
                            fieldName: 'uso_sigpac',
                            label: 'Código de uso'
                        },
                        {
                            fieldName: 'superficie_ha',
                            label: 'Superficie (ha)',
                            format: {
                                places: 4,
                                digitSeparator: true,
                            } ,
                        },
                        {
                            fieldName: 'dn_surface',
                            label: 'Superficie (m2)',
                            format: {
                                places: 2,
                                digitSeparator: true,
                            },
                        },
                        {
                            fieldName: 'poligono',
                            label: 'Polígono',
                        },
                        {
                            fieldName: 'parcela',
                            label: 'Parcela'
                        },
                        {
                            fieldName: 'recinto',
                            label: 'Recinto'
                        },
                    ],
                },
            ],
        },
    });
}