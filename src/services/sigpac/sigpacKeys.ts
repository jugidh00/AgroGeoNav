import type {
  SigpacParcelReference,
  SigpacRecintoProperties,
  SigpacRecintoReference,
} from './types';

type NullableReferenceValue = string | number | null | undefined;

type SigpacParcelKeySource =
  | SigpacParcelReference
  | Pick<
      SigpacRecintoProperties,
      'provincia' | 'municipio' | 'agregado' | 'zona' | 'poligono' | 'parcela'
    >;

type SigpacRecintoKeySource =
  | SigpacRecintoReference
  | Pick<
      SigpacRecintoProperties,
      'provincia' | 'municipio' | 'agregado' | 'zona' | 'poligono' | 'parcela' | 'recinto'
    >;

function isMissingKeyValue(value: NullableReferenceValue): boolean {
  return value === null || value === undefined || value === '';
}

function createKeyFromValues(values: NullableReferenceValue[]): string | null {
  if (values.some(isMissingKeyValue)) {
    return null;
  }

  return values.map((value) => String(value).trim()).join(':');
}

function getSigpacParcelKeyValues(reference: SigpacParcelKeySource): NullableReferenceValue[] {
  return [
    reference.provincia,
    reference.municipio,
    reference.agregado,
    reference.zona,
    reference.poligono,
    reference.parcela,
  ];
}

function getSigpacRecintoKeyValues(reference: SigpacRecintoKeySource): NullableReferenceValue[] {
  return [
    reference.provincia,
    reference.municipio,
    reference.agregado,
    reference.zona,
    reference.poligono,
    reference.parcela,
    reference.recinto,
  ];
}

export function createSigpacParcelKey(reference: SigpacParcelKeySource): string | null {
  return createKeyFromValues(getSigpacParcelKeyValues(reference));
}

export function createSigpacRecintoKey(reference: SigpacRecintoKeySource): string | null {
  return createKeyFromValues(getSigpacRecintoKeyValues(reference));
}

export function createSigpacReference(reference: SigpacRecintoKeySource): string | null {
  return createSigpacRecintoKey(reference);
}
