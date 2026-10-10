import UniqueValueRenderer from '@arcgis/core/renderers/UniqueValueRenderer';
import SimpleFillSymbol from '@arcgis/core/symbols/SimpleFillSymbol';
import SimpleLineSymbol from '@arcgis/core/symbols/SimpleLineSymbol';

import {
  SIGPAC_FILL_OPACITY,
  sigpacDefaultUseStyle,
  sigpacOutlineStyle,
  sigpacUseStyles,
} from '../../config/sigpacUseStyles';

function colorWithOpacity(color: string): [number, number, number, number] {
  const hex = color.slice(1);

  return [
    Number.parseInt(hex.slice(0, 2), 16),
    Number.parseInt(hex.slice(2, 4), 16),
    Number.parseInt(hex.slice(4, 6), 16),
    SIGPAC_FILL_OPACITY,
  ];
}

function createRecintoSymbol(color: string) {
  return new SimpleFillSymbol({
    color: colorWithOpacity(color),
    outline: new SimpleLineSymbol({
      color: sigpacOutlineStyle.color,
      width: sigpacOutlineStyle.width,
    }),
  });
}

export function createSigpacRecintosRenderer(): UniqueValueRenderer {
  return new UniqueValueRenderer({
    field: 'uso_sigpac',
    defaultLabel: sigpacDefaultUseStyle.label,
    defaultSymbol: createRecintoSymbol(sigpacDefaultUseStyle.color),
    uniqueValueInfos: sigpacUseStyles.map((use) => ({
      value: use.value,
      label: use.label,
      symbol: createRecintoSymbol(use.color),
    })),
  });
}
