export const en = {
  language: { label: 'Language', spanish: 'Español', english: 'English' },
  map: {
    loading: 'Loading GIS viewer', legends: 'Map legends',
    basemapUnavailable: 'The ArcGIS basemap could not be loaded. The viewer will remain available.',
    unavailable: 'The map could not be initialized.', containerUnavailable: 'The map container is unavailable.',
  },
  mission: {
    title: 'Mission', expand: 'Expand mission', collapse: 'Collapse mission',
    selectedCount: '{count} selected areas',
    empty: 'There are no selected areas yet. Draw an area on the map, query SIGPAC, and add an enclosure to the mission.',
    waitForNdvi: 'Wait for NDVI processing to finish', download: 'Download mission',
    downloadGeometry: 'Download geometry', clear: 'Clear mission', exportFailed: 'The mission could not be exported.',
    geometryExportFailed: 'The geometry could not be exported.', removeArea: 'Remove enclosure',
    area: 'Enclosure {reference}', unavailableUse: 'Use unavailable',
  },
  coverage: {
    load: 'Load coverage', loading: 'Loading coverage...', loaded: 'Coverage loaded: {filename}',
    contained: 'Coverage contained in the field: {filename}', outside: 'Coverage with segments outside the field: {filename}',
    path: 'Coverage path', outsideSegment: 'Segment outside the field', workingPolygon: 'Inner working polygon', legend: 'Coverage legend',
    invalidExtension: 'Select a file with a .geojson or .json extension.', fileTooLarge: 'The coverage file exceeds the 5 MiB limit.',
    invalidJson: 'The file does not contain valid JSON.', mapUnavailable: 'The map is unavailable to display the coverage.',
    loadFailed: 'The coverage could not be loaded.',
  },
  ndvi: {
    data: 'NDVI data', pending: 'NDVI pending', processing: 'Processing Sentinel-2', calculating: 'Calculating NDVI...',
    failed: 'NDVI could not be calculated', unavailable: 'NDVI information unavailable', mean: 'Mean NDVI',
    minimum: 'Minimum', maximum: 'Maximum', resolution: 'Resolution', acquisition: 'Acquisition', cloudCover: 'Cloud cover',
    lower: 'Lower NDVI', higher: 'Higher NDVI', scale: 'NDVI scale from minus one to one',
    sentinelResolution: 'Sentinel-2 resolution: {resolution} m', visibility: 'Show NDVI',
    calculationFailed: 'NDVI could not be calculated.', geojsonFailed: 'The mission area GeoJSON could not be generated.',
  },
  sigpac: {
    legend: 'SIGPAC legend', layer: 'SIGPAC enclosures', otherUses: 'Other uses',
    addToMission: 'Add to mission', removeFromMission: 'Remove from mission', popupTitle: 'SIGPAC enclosure {polygon}/{parcel}/{enclosure}',
    fields: { objectId: 'Object ID', featureId: 'Feature ID', dnPk: 'DN PK', province: 'Province', municipality: 'Municipality', aggregation: 'Aggregation', zone: 'Zone', polygon: 'Polygon', parcel: 'Parcel', enclosure: 'Enclosure', averageSlope: 'Average slope', altitude: 'Altitude', useCode: 'SIGPAC use code', use: 'Use', surface: 'Area (ha)', irrigationCoefficient: 'Irrigation coefficient', admissibility: 'Admissibility', incidents: 'Incidents', region: 'Region', reference: 'SIGPAC reference' },
    uses: { PS: 'Grassland', PR: 'Shrub pasture', MT: 'Scrubland', FO: 'Forest', TA: 'Arable land', AG: 'Watercourses and water surfaces', CA: 'Roads', ZU: 'Urban area', IM: 'Unproductive land' },
  },
  layers: {
    selection: 'Selected area', mission: 'Mission area', coverage: 'Loaded coverage', waypoints: 'Coverage waypoints', outsideCoverage: 'Coverage segments outside the field',
    ndvi: 'NDVI - Enclosure {reference}', ndviMask: 'NDVI mask - Enclosure {reference}',
  },
  units: { hectares: '{value} ha', slope: '{value} % slope', meters: '{value} m', percent: '{value}%', resolution: '{width} × {height} m' },
} as const;
