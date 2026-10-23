export type Wgs84Position = [longitude: number, latitude: number];

export interface GeoZigZagRoute {
  coordinates: Wgs84Position[];
  waypoints: Wgs84Position[];
}

type UnknownRecord = Record<string, unknown>;

function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parsePosition(value: unknown, context: string): Wgs84Position {
  if (!Array.isArray(value) || value.length !== 2) {
    throw new Error(`${context} debe tener exactamente dos coordenadas [longitud, latitud].`);
  }

  const [longitude, latitude] = value;

  if (
    typeof longitude !== 'number' ||
    typeof latitude !== 'number' ||
    !Number.isFinite(longitude) ||
    !Number.isFinite(latitude) ||
    longitude < -180 ||
    longitude > 180 ||
    latitude < -90 ||
    latitude > 90
  ) {
    throw new Error(`${context} contiene coordenadas WGS84 no válidas.`);
  }

  return [longitude, latitude];
}

function positionsMatch(first: Wgs84Position, second: Wgs84Position): boolean {
  return first[0] === second[0] && first[1] === second[1];
}

function parseFeatureCollection(value: unknown): UnknownRecord[] {
  if (!isRecord(value) || value.type !== 'FeatureCollection' || !Array.isArray(value.features)) {
    throw new Error('El archivo debe ser un FeatureCollection GeoJSON de ruta GeoZigZag.');
  }

  if (value.features.length === 0 || !value.features.every((feature) => isRecord(feature) && feature.type === 'Feature')) {
    throw new Error('La colección GeoJSON no contiene features válidas.');
  }

  return value.features;
}

export function parseGeoZigZagRouteGeoJSON(value: unknown): GeoZigZagRoute {
  const features = parseFeatureCollection(value);
  const lineFeatures = features.filter((feature) =>
    isRecord(feature.geometry) && feature.geometry.type === 'LineString',
  );

  if (lineFeatures.length !== 1) {
    throw new Error('La ruta debe contener exactamente un LineString.');
  }

  if (features.some((feature) => !isRecord(feature.geometry) || !['LineString', 'Point'].includes(String(feature.geometry.type)))) {
    throw new Error('La ruta solo puede contener una línea y sus waypoints Point.');
  }

  const lineFeature = lineFeatures[0];
  const geometry = lineFeature.geometry as UnknownRecord;
  const properties = lineFeature.properties;

  if (!isRecord(properties) || properties.name !== 'route' || !Number.isInteger(properties.waypoint_count)) {
    throw new Error('El LineString no tiene las propiedades de ruta esperadas de GeoZigZag.');
  }

  if (!Array.isArray(geometry.coordinates)) {
    throw new Error('El LineString no contiene coordenadas válidas.');
  }

  const coordinates = geometry.coordinates.map((position, index) =>
    parsePosition(position, `La posición ${index} del recorrido`),
  );

  if (coordinates.length < 2 || !coordinates.some((position) => !positionsMatch(position, coordinates[0]))) {
    throw new Error('El recorrido debe tener al menos dos posiciones distintas.');
  }

  if (properties.waypoint_count !== coordinates.length) {
    throw new Error('El número de waypoints declarado no coincide con el recorrido.');
  }

  const pointFeatures = features.filter((feature) =>
    isRecord(feature.geometry) && feature.geometry.type === 'Point',
  );

  if (pointFeatures.length !== coordinates.length) {
    throw new Error('Los waypoints no coinciden en número con el recorrido.');
  }

  const waypoints = new Array<Wgs84Position>(coordinates.length);
  const seenIndices = new Set<number>();

  for (const pointFeature of pointFeatures) {
    if (!isRecord(pointFeature.properties) || typeof pointFeature.properties.index !== 'number' || !Number.isInteger(pointFeature.properties.index)) {
      throw new Error('Cada waypoint debe incluir un índice entero de GeoZigZag.');
    }

    const index = pointFeature.properties.index;

    if (index < 0 || index >= coordinates.length || seenIndices.has(index)) {
      throw new Error('Los índices de waypoint están duplicados o fuera de rango.');
    }

    const pointGeometry = pointFeature.geometry as UnknownRecord;
    const waypoint = parsePosition(pointGeometry.coordinates, `El waypoint ${index}`);

    if (!positionsMatch(waypoint, coordinates[index])) {
      throw new Error(`El waypoint ${index} no coincide con el recorrido.`);
    }

    seenIndices.add(index);
    waypoints[index] = waypoint;
  }

  if (seenIndices.size !== coordinates.length) {
    throw new Error('Faltan índices de waypoint en la ruta.');
  }

  return { coordinates, waypoints };
}
