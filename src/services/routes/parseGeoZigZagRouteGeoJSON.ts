export type Wgs84Position = [longitude: number, latitude: number];

export interface GeoZigZagRoute {
  coordinates: Wgs84Position[];
  waypoints: Wgs84Position[];
  waypointOrientations?: RouteWaypointOrientation[];
  statistics: RouteStatistics;
  containment?: RouteContainment;
  workingPolygon?: Wgs84Position[];
  coverageSource?: { missionAreaId?: string; geometry: GeoJSONPolygon };
}

export interface GeoJSONPolygon { type: 'Polygon'; coordinates: Wgs84Position[][]; }

export interface RouteWaypointOrientation {
  index: number;
  latitude: number;
  longitude: number;
  yaw: number;
  qx: number;
  qy: number;
  qz: number;
  qw: number;
}

export interface RouteStatistics {
  waypointCount: number;
  distanceM: number;
  distanceApproximate: boolean;
  coverageRows?: number;
  innerMarginM?: number;
}

export interface RouteContainment {
  status: 'contained' | 'outside';
  toleranceM: number;
  outsideSegmentIndices: number[];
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

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function haversineDistanceM(coordinates: Wgs84Position[]): number {
  const radians = Math.PI / 180;
  const earthRadiusM = 6_371_008.8;
  return coordinates.slice(1).reduce((total, current, index) => {
    const previous = coordinates[index];
    const latitudeDelta = (current[1] - previous[1]) * radians;
    const longitudeDelta = (current[0] - previous[0]) * radians;
    const a = Math.sin(latitudeDelta / 2) ** 2
      + Math.cos(previous[1] * radians) * Math.cos(current[1] * radians) * Math.sin(longitudeDelta / 2) ** 2;
    return total + 2 * earthRadiusM * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }, 0);
}

function parseOptionalWaypointOrientation(properties: UnknownRecord, index: number, position: Wgs84Position): RouteWaypointOrientation | undefined {
  const fields = ['yaw', 'qx', 'qy', 'qz', 'qw'] as const;
  const present = fields.filter((field) => Object.prototype.hasOwnProperty.call(properties, field));
  if (present.length === 0) return undefined;
  if (present.length !== fields.length || !fields.every((field) => isFiniteNumber(properties[field]))) return undefined;
  const [yaw, qx, qy, qz, qw] = fields.map((field) => properties[field] as number);
  const norm = Math.hypot(qx, qy, qz, qw);
  const expectedQz = Math.sin(yaw / 2);
  const expectedQw = Math.cos(yaw / 2);
  if (Math.abs(norm - 1) > 1e-9 || Math.abs(qx) > 1e-9 || Math.abs(qy) > 1e-9 || Math.abs(qz - expectedQz) > 1e-9 || Math.abs(qw - expectedQw) > 1e-9) return undefined;
  return { index, latitude: position[1], longitude: position[0], yaw, qx, qy, qz, qw };
}

function parseWorkingPolygon(features: UnknownRecord[]): Wgs84Position[] | undefined {
  const polygons = features.filter((feature) => isRecord(feature.geometry) && feature.geometry.type === 'Polygon');
  if (polygons.length === 0) return undefined;
  if (polygons.length !== 1 || !isRecord(polygons[0].properties) || polygons[0].properties.name !== 'working_polygon') {
    throw new Error('El polígono interior de trabajo no es válido.');
  }
  const coordinates = (polygons[0].geometry as UnknownRecord).coordinates;
  if (!Array.isArray(coordinates) || coordinates.length !== 1 || !Array.isArray(coordinates[0])) {
    throw new Error('El polígono interior de trabajo debe tener un único anillo.');
  }
  const ring = coordinates[0].map((position, index) => parsePosition(position, `La posición ${index} del polígono interior`));
  if (ring.length < 4 || !positionsMatch(ring[0], ring[ring.length - 1])) {
    throw new Error('El polígono interior de trabajo debe estar cerrado.');
  }
  return ring;
}

function parseCoverageSource(properties: UnknownRecord): GeoZigZagRoute['coverageSource'] {
  const value = properties.coverage_source;
  if (value === undefined) return undefined;
  if (!isRecord(value) || !isRecord(value.geometry) || value.geometry.type !== 'Polygon' || !Array.isArray(value.geometry.coordinates)) {
    throw new Error('Los metadatos de origen de la cobertura no son válidos.');
  }
  const coordinates = value.geometry.coordinates.map((ring, ringIndex) => {
    if (!Array.isArray(ring)) throw new Error('Los anillos de origen de la cobertura no son válidos.');
    const parsed = ring.map((position, index) => parsePosition(position, `La posición ${index} del anillo ${ringIndex} de origen`));
    if (parsed.length < 4 || !positionsMatch(parsed[0], parsed[parsed.length - 1])) throw new Error('Los anillos de origen de la cobertura deben estar cerrados.');
    return parsed;
  });
  if (coordinates.length === 0) throw new Error('La geometría de origen de la cobertura está vacía.');
  if (value.mission_area_id !== undefined && typeof value.mission_area_id !== 'string') throw new Error('El identificador de origen de la cobertura no es válido.');
  return { geometry: { type: 'Polygon', coordinates }, ...(typeof value.mission_area_id === 'string' ? { missionAreaId: value.mission_area_id } : {}) };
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

function parseContainment(properties: UnknownRecord, totalSegments: number): RouteContainment | undefined {
  if (!Object.prototype.hasOwnProperty.call(properties, 'containment')) {
    return undefined;
  }

  const containment = properties.containment;

  if (!isRecord(containment)) {
    throw new Error('Los metadatos de contención de la ruta no son válidos.');
  }

  const {
    status,
    segment_tolerance_m: toleranceM,
    total_segments: declaredTotalSegments,
    outside_segment_count: outsideSegmentCount,
    outside_segment_indices: outsideSegmentIndices,
    segment_index_description: segmentIndexDescription,
  } = containment;

  if (
    (status !== 'contained' && status !== 'outside') ||
    typeof toleranceM !== 'number' ||
    !Number.isFinite(toleranceM) ||
    toleranceM < 0 ||
    !Number.isInteger(declaredTotalSegments) ||
    declaredTotalSegments !== totalSegments ||
    !Number.isInteger(outsideSegmentCount) ||
    (outsideSegmentCount as number) < 0 ||
    !Array.isArray(outsideSegmentIndices) ||
    outsideSegmentIndices.length !== (outsideSegmentCount as number) ||
    typeof segmentIndexDescription !== 'string'
  ) {
    throw new Error('Los metadatos de contención de la ruta son incoherentes.');
  }

  const parsedOutsideSegmentIndices = outsideSegmentIndices as number[];

  let previousIndex = -1;

  for (const index of parsedOutsideSegmentIndices) {
    if (!Number.isInteger(index) || index < 0 || index >= totalSegments || index <= previousIndex) {
      throw new Error('Los índices de segmentos exteriores no son válidos.');
    }

    previousIndex = index;
  }

  if (
    (status === 'contained' && parsedOutsideSegmentIndices.length !== 0) ||
    (status === 'outside' && parsedOutsideSegmentIndices.length === 0)
  ) {
    throw new Error('El estado de contención no coincide con los segmentos exteriores.');
  }

  return {
    status,
    toleranceM,
    outsideSegmentIndices: [...parsedOutsideSegmentIndices] as number[],
  };
}

function parseStatistics(properties: UnknownRecord, coordinates: Wgs84Position[]): RouteStatistics {
  const innerMargin = isRecord(properties.containment) ? properties.containment.inner_margin_m : undefined;
  if (innerMargin !== undefined && (!isFiniteNumber(innerMargin) || innerMargin < 0)) {
    throw new Error('El margen interior de la ruta no es válido.');
  }
  const metadata = properties.coverage_statistics;
  if (metadata === undefined) {
    return { waypointCount: coordinates.length, distanceM: haversineDistanceM(coordinates), distanceApproximate: true, ...(isFiniteNumber(innerMargin) ? { innerMarginM: innerMargin } : {}) };
  }
  if (!isRecord(metadata) || !isFiniteNumber(metadata.distance_m) || metadata.distance_m <= 0 || !Number.isInteger(metadata.coverage_rows) || (metadata.coverage_rows as number) < 0) {
    throw new Error('Las estadísticas de cobertura no son válidas.');
  }
  return { waypointCount: coordinates.length, distanceM: metadata.distance_m, distanceApproximate: false, coverageRows: metadata.coverage_rows as number, ...(isFiniteNumber(innerMargin) ? { innerMarginM: innerMargin } : {}) };
}

export function parseGeoZigZagRouteGeoJSON(value: unknown): GeoZigZagRoute {
  const features = parseFeatureCollection(value);
  const lineFeatures = features.filter((feature) =>
    isRecord(feature.geometry) && feature.geometry.type === 'LineString',
  );

  if (lineFeatures.length !== 1) {
    throw new Error('La ruta debe contener exactamente un LineString.');
  }

  if (features.some((feature) => !isRecord(feature.geometry) || !['LineString', 'Point', 'Polygon'].includes(String(feature.geometry.type)))) {
    throw new Error('La ruta solo puede contener una línea, sus waypoints Point y un polígono interior opcional.');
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
  const orientations = new Array<RouteWaypointOrientation | undefined>(coordinates.length);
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
    orientations[index] = parseOptionalWaypointOrientation(pointFeature.properties, index, waypoint);
  }

  if (seenIndices.size !== coordinates.length) {
    throw new Error('Faltan índices de waypoint en la ruta.');
  }

  const containment = parseContainment(properties, coordinates.length - 1);
  const workingPolygon = parseWorkingPolygon(features);
  const statistics = parseStatistics(properties, coordinates);
  const coverageSource = parseCoverageSource(properties);
  const waypointOrientations = orientations.every((orientation) => orientation !== undefined)
    ? orientations as RouteWaypointOrientation[]
    : undefined;

  return { coordinates, waypoints, statistics, ...(waypointOrientations ? { waypointOrientations } : {}), ...(containment ? { containment } : {}), ...(workingPolygon ? { workingPolygon } : {}), ...(coverageSource ? { coverageSource } : {}) };
}
