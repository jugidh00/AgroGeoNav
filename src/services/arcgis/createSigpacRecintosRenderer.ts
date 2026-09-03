import UniqueValueRenderer from '@arcgis/core/renderers/UniqueValueRenderer';
import SimpleFillSymbol from '@arcgis/core/symbols/SimpleFillSymbol';
import SimpleLineSymbol from '@arcgis/core/symbols/SimpleLineSymbol';

import { sigpacUseStyles } from '../../config/sigpacUseStyles';

function createRecintoSymbol(color: readonly number[]) {
  return new SimpleFillSymbol({
    color: [...color],
    outline: new SimpleLineSymbol({
      color: [60, 60, 60, 0.8],
      width: 1,
    }),
  });
}

export function createSigpacRecintosRenderer(): UniqueValueRenderer {
  return new UniqueValueRenderer({
    field: 'uso_sigpac',
    defaultLabel: 'Otros usos',
    defaultSymbol: createRecintoSymbol([180, 180, 180, 0.4]),
    uniqueValueInfos: sigpacUseStyles.map((use) => ({
      value: use.value,
      label: use.label,
      symbol: createRecintoSymbol(use.color),
    })),
  });
}
