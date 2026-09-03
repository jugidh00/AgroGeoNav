import { SIGPAC_ENRICHMENT_MAX_CONCURRENCY } from '../../config/sigpacConfig';
import { getSigpacUseDescription } from '../../config/sigpacUseStyles';

import { fetchSigpacParcelRecintos } from './sigpacApi';
import { createSigpacParcelKey, createSigpacRecintoKey } from './sigpacKeys';
import type {
  EnrichedSigpacRecintoFeature,
  SigpacParcelReference,
  SigpacRecintoDetails,
  SigpacRecintoFeature,
} from './types';

interface EnrichSigpacRecintosOptions {
  signal?: AbortSignal;
}

const sigpacParcelRecintosCache = new Map<string, SigpacRecintoDetails[]>();

function isAbortError(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'AbortError';
}

async function mapWithConcurrencyLimit<TInput, TOutput>(
  items: TInput[],
  concurrency: number,
  mapper: (item: TInput, index: number) => Promise<TOutput>,
): Promise<TOutput[]> {
  const results: TOutput[] = new Array(items.length);
  let currentIndex = 0;

  async function worker() {
    while (currentIndex < items.length) {
      const index = currentIndex;
      currentIndex += 1;
      results[index] = await mapper(items[index], index);
    }
  }

  const workerCount = Math.min(concurrency, items.length);
  await Promise.all(Array.from({ length: workerCount }, () => worker()));

  return results;
}

function getUniqueParcelReferences(features: SigpacRecintoFeature[]): SigpacParcelReference[] {
  const referencesByKey = new Map<string, SigpacParcelReference>();

  for (const feature of features) {
    const properties = feature.properties;
    const parcelKey = createSigpacParcelKey(properties);

    if (!parcelKey) {
      continue;
    }

    if (!referencesByKey.has(parcelKey)) {
      referencesByKey.set(parcelKey, {
        provincia: properties.provincia,
        municipio: properties.municipio,
        agregado: properties.agregado,
        zona: properties.zona,
        poligono: properties.poligono,
        parcela: properties.parcela,
      } as SigpacParcelReference);
    }
  }

  return Array.from(referencesByKey.values());
}

async function getParcelRecintosDetails(
  parcelReference: SigpacParcelReference,
  signal?: AbortSignal,
): Promise<SigpacRecintoDetails[]> {
  const parcelKey = createSigpacParcelKey(parcelReference);

  if (!parcelKey) {
    return [];
  }

  const cachedRecintos = sigpacParcelRecintosCache.get(parcelKey);

  if (cachedRecintos) {
    return cachedRecintos;
  }

  const recintos = await fetchSigpacParcelRecintos(parcelReference, { signal });
  sigpacParcelRecintosCache.set(parcelKey, recintos);

  return recintos;
}

export async function enrichSigpacRecintos(
  features: SigpacRecintoFeature[],
  options: EnrichSigpacRecintosOptions = {},
): Promise<EnrichedSigpacRecintoFeature[]> {
  const uniqueParcels = getUniqueParcelReferences(features);
  const recintoDetailsByKey = new Map<string, SigpacRecintoDetails>();
  let enrichedParcelsCount = 0;

  console.info(`Parcelas SIGPAC unicas a consultar: ${uniqueParcels.length}`);

  await mapWithConcurrencyLimit(
    uniqueParcels,
    SIGPAC_ENRICHMENT_MAX_CONCURRENCY,
    async (parcelReference) => {
      const parcelKey = createSigpacParcelKey(parcelReference) ?? 'parcela-desconocida';

      try {
        const recintos = await getParcelRecintosDetails(parcelReference, options.signal);
        enrichedParcelsCount += 1;

        for (const recinto of recintos) {
          const recintoKey = createSigpacRecintoKey(recinto);

          if (recintoKey) {
            recintoDetailsByKey.set(recintoKey, recinto);
          }
        }
      } catch (error) {
        if (isAbortError(error)) {
          throw error;
        }

        console.warn(
          'No se han podido obtener las propiedades SIGPAC de la parcela',
          parcelKey,
          error,
        );
      }
    },
  );

  console.info(`Parcelas enriquecidas correctamente: ${enrichedParcelsCount}`);

  const enrichedFeatures = features.map((feature) => {
    const recintoKey = createSigpacRecintoKey(feature.properties);
    const details = recintoKey ? recintoDetailsByKey.get(recintoKey) : null;

    return {
      ...feature,
      properties: {
        ...details,
        ...feature.properties,
        superficie: details?.superficie ?? null,
        coef_regadio: details?.coef_regadio ?? null,
        admisibilidad: details?.admisibilidad ?? null,
        incidencias: details?.incidencias ?? null,
        uso_sigpac: details?.uso_sigpac ?? null,
        uso_descripcion: getSigpacUseDescription(details?.uso_sigpac),
        region: details?.region ?? null,
        referencia_sigpac: recintoKey,
      },
    };
  });

  console.info(`Recintos enriquecidos: ${enrichedFeatures.length}`);

  if (enrichedFeatures[0]) {
    console.info('Ejemplo recinto SIGPAC enriquecido:', enrichedFeatures[0]);
  }

  return enrichedFeatures;
}
