export const sigpacUseStyles = [
  {
    value: 'PS',
    label: 'Pastizal',
    color: [128, 200, 90, 0.45],
  },
  {
    value: 'PR',
    label: 'Pasto arbustivo',
    color: [170, 190, 80, 0.45],
  },
  {
    value: 'MT',
    label: 'Matorral',
    color: [180, 150, 80, 0.45],
  },
  {
    value: 'FO',
    label: 'Forestal',
    color: [50, 120, 70, 0.45],
  },
  {
    value: 'TA',
    label: 'Tierras arables',
    color: [220, 190, 100, 0.45],
  },
  {
    value: 'AG',
    label: 'Corrientes y superficies de agua',
    color: [80, 160, 220, 0.55],
  },
  {
    value: 'CA',
    label: 'Viales',
    color: [130, 130, 130, 0.55],
  },
  {
    value: 'ZU',
    label: 'Zona urbana',
    color: [200, 100, 100, 0.5],
  },
  {
    value: 'IM',
    label: 'Improductivos',
    color: [100, 100, 100, 0.45],
  },
] as const;

export type SigpacUseStyle = (typeof sigpacUseStyles)[number];

export function getSigpacUseStyle(useCode: string | null | undefined) {
  if (!useCode) {
    return null;
  }

  return sigpacUseStyles.find((style) => style.value === useCode) ?? null;
}

export function getSigpacUseDescription(useCode: string | null | undefined): string | null {
  return getSigpacUseStyle(useCode)?.label ?? null;
}
