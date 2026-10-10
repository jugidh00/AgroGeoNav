export const SIGPAC_FILL_OPACITY = 0.55;

export const sigpacOutlineStyle = {
  color: '#111827',
  width: 1.3,
} as const;

export const sigpacUseStyles = [
  {
    value: 'PS',
    label: 'Pastizal',
    color: '#648FFF',
  },
  {
    value: 'PR',
    label: 'Pasto arbustivo',
    color: '#785EF0',
  },
  {
    value: 'MT',
    label: 'Matorral',
    color: '#DC267F',
  },
  {
    value: 'FO',
    label: 'Forestal',
    color: '#001A72',
  },
  {
    value: 'TA',
    label: 'Tierras arables',
    color: '#FFB000',
  },
  {
    value: 'AG',
    label: 'Corrientes y superficies de agua',
    color: '#00A6D6',
  },
  {
    value: 'CA',
    label: 'Viales',
    color: '#6F6F6F',
  },
  {
    value: 'ZU',
    label: 'Zona urbana',
    color: '#FE6100',
  },
  {
    value: 'IM',
    label: 'Improductivos',
    color: '#252525',
  },
] as const;

export const sigpacDefaultUseStyle = {
  label: 'Otros usos',
  color: '#B8B8B8',
} as const;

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
