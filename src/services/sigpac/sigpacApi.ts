import {
  SIGPAC_BBOX_CRS,
  SIGPAC_CONSULTATION_SERVICE_URL,
  SIGPAC_DEFAULT_LIMIT,
  SIGPAC_RECINFO_PARC_ENDPOINT,
  SIGPAC_MAX_LIMIT,
  SIGPAC_OGC_API_BASE_URL,
  SIGPAC_RECINTOS_COLLECTION,
} from '../../config/sigpacConfig';
import type {
  BoundingBox,
  FetchSigpacRecintosResult,
  SigpacFeatureCollection,
  SigpacParcelReference,
  SigpacRecintoDetails,
} from './types';

interface FetchSigpacRecintosByBboxOptions {
  signal?: AbortSignal;
}

interface FetchSigpacParcelRecintosOptions {
  signal?: AbortSignal;
}

function buildBboxParam(bbox: BoundingBox): string {
  return [
    bbox.minLongitude,
    bbox.minLatitude,
    bbox.maxLongitude,
    bbox.maxLatitude,
  ].join(',');
}

function isSigpacFeatureCollection(value: unknown): value is SigpacFeatureCollection {
  if (!value || typeof value !== 'object') {
    return false;
  }

  const candidate = value as Partial<SigpacFeatureCollection>;

  return candidate.type === 'FeatureCollection' && Array.isArray(candidate.features);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object';
}

function isSigpacRecintoDetailsArray(value: unknown): value is Record<string, unknown>[] {
  return Array.isArray(value) && value.every(isRecord);
}

function toNullableNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function toRequiredNumber(value: unknown, fieldName: string): number {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }

  throw new Error(`La respuesta de recinfoparc no contiene un ${fieldName} valido.`);
}

function toNullableString(value: unknown): string | null {
  return typeof value === 'string' ? value : null;
}

function parseSigpacRecintoDetails(value: Record<string, unknown>): SigpacRecintoDetails {
  return {
    provincia: toRequiredNumber(value.provincia, 'provincia'),
    municipio: toRequiredNumber(value.municipio, 'municipio'),
    agregado: toRequiredNumber(value.agregado, 'agregado'),
    zona: toRequiredNumber(value.zona, 'zona'),
    poligono: toRequiredNumber(value.poligono, 'poligono'),
    parcela: toRequiredNumber(value.parcela, 'parcela'),
    recinto: toRequiredNumber(value.recinto, 'recinto'),
    superficie: toNullableNumber(value.superficie),
    pendiente_media: toNullableNumber(value.pendiente_media),
    coef_regadio: toNullableNumber(value.coef_regadio),
    admisibilidad: toNullableNumber(value.admisibilidad),
    incidencias: toNullableString(value.incidencias),
    uso_sigpac: toNullableString(value.uso_sigpac),
    region:
      typeof value.region === 'number' || typeof value.region === 'string'
        ? value.region
        : null,
    altitud: toNullableNumber(value.altitud),
    srid: toNullableNumber(value.srid),
    wkt: toNullableString(value.wkt),
  };
}

export async function fetchSigpacRecintosByBbox(
  bbox: BoundingBox,
  options: FetchSigpacRecintosByBboxOptions = {},
): Promise<FetchSigpacRecintosResult> {
  if (SIGPAC_DEFAULT_LIMIT > SIGPAC_MAX_LIMIT) {
    throw new Error('La configuracion de limite SIGPAC no es valida.');
  }

  const url = new URL(
    `${SIGPAC_OGC_API_BASE_URL}/collections/${SIGPAC_RECINTOS_COLLECTION}/items`,
  );

  url.searchParams.set('f', 'json');
  url.searchParams.set('limit', String(SIGPAC_DEFAULT_LIMIT));
  url.searchParams.set('bbox', buildBboxParam(bbox));
  url.searchParams.set('bbox-crs', SIGPAC_BBOX_CRS);

  const response = await fetch(url.toString(), {
    method: 'GET',
    signal: options.signal,
  });

  if (!response.ok) {
    throw new Error(`SIGPAC ha respondido con HTTP ${response.status}.`);
  }

  const json: unknown = await response.json();

  if (!isSigpacFeatureCollection(json)) {
    throw new Error('La respuesta de SIGPAC no tiene una estructura GeoJSON valida.');
  }

  const numberMatched = typeof json.numberMatched === 'number' ? json.numberMatched : null;
  const numberReturned = typeof json.numberReturned === 'number' ? json.numberReturned : null;
  const hasMore =
    (numberMatched !== null && numberReturned !== null && numberMatched > numberReturned) ||
    (json.links?.some((link) => link.rel === 'next') ?? false);

  return {
    features: json.features,
    numberMatched,
    numberReturned,
    hasMore,
  };
}

export async function fetchSigpacParcelRecintos(
  parcelReference: SigpacParcelReference,
  options: FetchSigpacParcelRecintosOptions = {},
): Promise<SigpacRecintoDetails[]> {
  const url = new URL(
    [
      SIGPAC_CONSULTATION_SERVICE_URL,
      SIGPAC_RECINFO_PARC_ENDPOINT,
      String(parcelReference.provincia),
      String(parcelReference.municipio),
      String(parcelReference.agregado),
      String(parcelReference.zona),
      String(parcelReference.poligono),
      `${parcelReference.parcela}.json`,
    ].join('/'),
  );

  const response = await fetch(url.toString(), {
    method: 'GET',
    signal: options.signal,
  });

  if (!response.ok) {
    throw new Error(`SIGPAC recinfoparc ha respondido con HTTP ${response.status}.`);
  }

  const json: unknown = await response.json();

  if (!isSigpacRecintoDetailsArray(json)) {
    throw new Error('La respuesta de recinfoparc no tiene un array JSON valido.');
  }

  return json.map((item) => parseSigpacRecintoDetails(item as Record<string, unknown>));
}
