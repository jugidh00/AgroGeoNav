# GeoZigZag routing checks

## Access routing service

`run_access_api.py` is a separate local service for proposing a road-network
approach to a selected SIGPAC enclosure. It is independent from Sentinel NDVI
and from coverage planning. From the `arcgis-leon` repository root, install its
explicit dependencies in the routing environment, then start it on port 8001
(or set `ACCESS_ROUTING_PORT`):

```powershell
.\routing\.venv\Scripts\python.exe -m pip install -r .\routing\requirements.txt
.\routing\.venv\Scripts\python.exe -m routing.run_access_api
```

The frontend reads `VITE_ACCESS_ROUTING_BASE_URL`, defaulting to
`http://127.0.0.1:8001`; `npm run dev` still starts only Vite.

The service uses `truststore` at startup so Python HTTPS requests use the
native operating-system trust store. This preserves TLS verification and lets
managed Windows certificate authorities, including antivirus or corporate TLS
inspection roots, be validated by the routing client. Do not disable TLS
verification or replace the OSRM URL with HTTP to work around certificate
errors.

The service sends bounded, equally spaced exterior-boundary candidates to OSRM
with the configurable `driving` profile. It uses a Shapely representative point
only as an interior reference, never as an OSRM destination. Each accepted
result distinguishes the interior reference, the requested boundary entry, and
the endpoint returned by OSRM. The line between the network endpoint and the
parcel boundary is a remaining separation, not a planned or validated crossing.

`POST /access-route` accepts an optional `obstacles` array of WGS84 GeoJSON
`Polygon` or `MultiPolygon` geometries. Obstacles are validated before OSRM is
called and evaluated in the same local UTM projection as the parcel. A route or
candidate entry that crosses or touches an obstacle is rejected; the response
also reports when the remaining network-endpoint-to-entry separation crosses or
touches one. The service does not route around obstacles, add margins, or model
vehicle width, turning radius, or clearance. If every evaluated route is
blocked, it returns a `422` explaining that this does not prove no route exists.

Defaults are 12 candidates (hard range 3--24), three concurrent requests, 8 s
per OSRM request, 30 s total evaluation, 100 m maximum start snap, 50 m maximum
network-to-boundary separation, and a 10 m separation competition tolerance.
For each entry, OSRM is also asked for up to two alternatives by default
(`ACCESS_OSRM_ALTERNATIVES`, range 0--4). Every returned route is checked against
the obstacles before ranking. OSRM may return fewer alternatives or none, so this
is a bounded exploration and not a complete road-graph search.
All are configurable with the `ACCESS_*` environment variables declared in
`access_config.py`. Candidates snapping within 5 m of the same network endpoint
are deduplicated. The shortest route is chosen only among candidates within the
configured tolerance of the smallest remaining separation, deterministically.

OSRM snapping does not prove a physical, legal, or machine-passable entrance.
The service does not create a straight-line or terrain-A* fallback.

## Local road graph foundation

`local_road_graph.py` provides the offline, directed graph primitive for a future
local OSM road source. It accepts an already loaded `networkx.MultiDiGraph` whose
edge geometries and obstacle polygons use the same metric CRS. Dijkstra removes
every edge that crosses or touches an obstacle, preserves one-way direction, and
never turns a geometric crossing into a junction. A negative result is limited to
the supplied graph and reports the number of excluded edges; it does not claim
that no route exists outside its loaded extent.

This foundation does not download OSM, cache road data, snap arbitrary points to
edges, model vehicle dimensions, or apply OSM turn-restriction relations. Those
steps must be added before it becomes an access-routing provider. The initial
tests use a complete synthetic graph and require no network access.

## Obstacle detours on a local OSM graph

When every OSRM route returned for an access candidate crosses or touches an
obstacle, the service loads a bounded local OpenStreetMap graph and retries the
same entry candidates with Dijkstra. It never treats terrain without a road edge
as passable. OSRM remains the first provider, so OSM is not downloaded when an
already validated OSRM route is available.

The local source is OpenStreetMap via Overpass and OSMnx. Graphs are directed
`networkx.MultiDiGraph` objects, obtained without topology simplification and
stored as GraphML with JSON metadata below `routing/cache/osm` by default. Cache
metadata includes the WGS84 bbox, download timestamp, policy version and OSM
attribution. The cache is reused only when it fully covers the requested extent,
uses the same policy and has not expired. OSM data is copyright OpenStreetMap
contributors and available under the Open Database License (ODbL); see
https://www.openstreetmap.org/copyright.

The default local bounds are a 1 km UTM buffer between the start and parcel
entries, 10 km maximum direct start-to-entry distance, 36 km2 maximum extent,
45 s OSM request timeout, 50,000 directed edges, 30-day cache lifetime and
500 MiB cache size. They are configurable through `ACCESS_LOCAL_OSM_*` in
`access_config.py`. A failed request, an exceeded bound, and an OSM graph with no
free connection return distinct API error codes. A "no route" result means only
that no route was found in the loaded bounded graph after exclusion; it does not
prove a route does not exist elsewhere.

The service logs every OSM download failure with a request ID, traceback,
provider URL, requested bbox, query filter, timeout and any HTTP status/response
that the provider returned. The browser receives the request ID with a 503 but
not the provider response body. `ACCESS_LOCAL_OSM_OVERPASS_URL` can select a
different HTTPS Overpass endpoint. The OSMnx `/status` preflight is disabled
because it can time out independently of the query on some networks; downloads
remain serialized by the local lock and cached. TLS verification remains enabled
through `truststore` and the native Windows certificate store.

Transient Overpass `429`, `502`, `503`, `504` and read-timeout failures retry
with bounded exponential backoff (`ACCESS_LOCAL_OSM_MAX_RETRIES`, default 2).
Provider saturation is still reported as a 503 with the diagnostic request ID
after retries are exhausted; it is never treated as an empty road graph.

The initial road policy admits `primary`, `secondary`, `tertiary`,
`unclassified`, `residential`, `service` and `track`, while excluding roads
tagged `access=no`, `access=private`, `vehicle=no` or `motor_vehicle=no`.
`destination`, `permissive`, `agricultural` and `forestry` are not treated as a
guaranteed right of access. The graph preserves OSM direction and joins roads
only at actual OSM nodes: a crossing line, bridge, tunnel or different layer is
not made into a junction. Turn-restriction relations, vehicle width, height,
weight, surface suitability and legal access verification are not yet modelled.

Each obstacle is projected into the same local UTM CRS as the graph. Any edge
whose complete geometry crosses or touches an obstacle is removed before the
search. The start and parcel entry snap only onto eligible free road edges within
the existing 100 m and 50 m limits. A snap divides an existing edge at its
projection; it never adds a straight connector. The route starts at the snapped
road point, while the endpoint-to-parcel-boundary line remains the separate,
unvalidated pending separation shown dashed in the map. The full reconstructed
route geometry is validated against every obstacle again before publication.

The real-data smoke check on 2026-10-31 loaded the WGS84 bbox
`(-5.580, 42.592, -5.574, 42.598)` in Leon from Overpass: 399 nodes and 506
directed edges were returned, then the same request was served from GraphML cache.
This checks acquisition, GraphML persistence and cache reuse only. It does not
replace visual review of road classification, bridge/tunnel topology, private
access, obstacles or machine passability for a mission.

This directory validates the external GeoZigZag dependency, adapts exported `field.geojson` geometries, and can generate, validate and export coverage for one selected parcel; it does not read `mission.json` or connect to the ArcGIS interface, Sentinel, DEM, ROS 2, or Gazebo.

## Validated dependency

The external repository is `https://github.com/luispri2001/GeoZigZag.git`, validated at commit `cea4ece6fe41413b77cfe81362d67ce69c4cf9b2` (`chore: remove unrelated ODrive artifacts`).

The validation environment uses Python 3.14.6 with `PyYAML>=6,<7`, `Shapely>=2.2,<3` and `matplotlib>=3.7,<4`; the installed validation versions are PyYAML 6.0.3, Shapely 2.2.0, Matplotlib 3.11.2 and their dependencies.

The expected sibling layout is:

```text
TFG/
  arcgis-leon/
    routing/
  GeoZigZag/
    geozigzag/
```

GeoZigZag has no Python package installation metadata in the validated commit, so this integration does not use `pip install -e`; the script temporarily adds the chosen external repository to its own process import path and verifies the imported module location.

## Preparation

On another computer, clone both repositories as siblings under the same parent directory, then create the isolated routing environment without activating PowerShell scripts.

```powershell
git clone https://github.com/jugidh00/arcgis-leon.git
git clone https://github.com/luispri2001/GeoZigZag.git
cd .\arcgis-leon
py -3.14 -m venv .\routing\.venv
.\routing\.venv\Scripts\python.exe -m pip install --upgrade pip
.\routing\.venv\Scripts\python.exe -m pip install -r .\routing\requirements.txt
```

If the local Python launcher has another compatible version, replace `py -3.14` with that explicit interpreter while retaining the isolated `routing/.venv` environment.

## Complete workflow

1. In the web application, select one parcel as a mission area.
2. Download the application's `field.geojson` export for the selected parcel or parcels.
3. Validate and adapt the file with `check_field.py` before attempting coverage generation.
4. Generate and validate coverage with `plan_coverage.py`, selecting `--mission-area-id` when the download contains multiple Features.
5. Treat a successful command as a geometrically contained route ready for the two exported interchange files, or treat a segment-containment failure as a rejected route with one GeoJSON diagnostic and a non-zero exit status.
6. For a successful run, locate `route.geojson` and `waypoints_wgs84.yaml` under the new `routing/outputs/coverage/run-<uuid>/` directory printed by the command; for a rejected run, load the printed absolute path to `rejected_route.geojson` under `routing/outputs/diagnostics/rejected-route-<uuid>/` and do not expect a YAML file.

From `arcgis-leon`, the validation command is ".\routing\.venv\Scripts\python.exe .\routing\check_field.py --field \"RUTA_A_FIELD.GEOJSON\"" and the automatic-direction coverage command is ".\routing\.venv\Scripts\python.exe .\routing\plan_coverage.py --field \"RUTA_A_FIELD.GEOJSON\" --row-spacing-m 4 --point-spacing-m 2".

```powershell
.\routing\.venv\Scripts\python.exe .\routing\check_field.py --field "C:\Users\Jairo\Downloads\field.geojson"
.\routing\.venv\Scripts\python.exe .\routing\plan_coverage.py --field "C:\Users\Jairo\Downloads\field.geojson" --row-spacing-m 4 --point-spacing-m 2
```

## Observed results

The accepted automatic-direction run used missionAreaId `24:93:0:0:118:270:1`, 4 m row spacing and 2 m point spacing. It produced 2885 waypoints, 5963.80 m of route length and 36 clipped coverage sweep intervals; all 2884 complete segments passed containment validation, and GeoJSON and YAML files were exported.

The earlier rejected automatic-direction run used the download `field (1).geojson` and missionAreaId `24:93:0:0:118:385:1`. Its selected geometry was a Polygon with one ring and 23 vertices without the closing coordinate; with 4 m row spacing and 2 m point spacing, segments 781, 852 and 2104 were exterior. This historical result must not be forced for future executions.

The earlier 90-degree trial for missionAreaId `24:93:0:0:118:270:1` is separate from the accepted automatic-direction run. Its rejected segment 2926 had about 2.85 m of length outside the original parcel; this is not the maximum distance from the parcel boundary, which has not been determined.

## Run

From `arcgis-leon`, run the main command ".\routing\.venv\Scripts\python.exe .\routing\check_geozigzag.py".

```powershell
.\routing\.venv\Scripts\python.exe .\routing\check_geozigzag.py
```

The default output directory is `routing/outputs/smoke-test`, resolved relative to `check_geozigzag.py`, and contains `route.geojson` and `waypoints_wgs84.yaml`.

To use another checkout, run ".\routing\.venv\Scripts\python.exe .\routing\check_geozigzag.py --geozigzag-path \"RUTA_AL_REPOSITORIO\"".

```powershell
.\routing\.venv\Scripts\python.exe .\routing\check_geozigzag.py --geozigzag-path "RUTA_AL_REPOSITORIO"
```

Use `--out` to choose another output directory, for example ".\routing\.venv\Scripts\python.exe .\routing\check_geozigzag.py --out .\temporary-output".

The test checks finite WGS84 coordinates, ENU yaw values, exported YAML quaternion values, a GeoJSON `LineString`, and equal GeoJSON/YAML waypoint counts. GeoZigZag may create straight exterior connectors between sweep intervals in concave parcels, so this convex synthetic test does not prove that every real route remains inside its parcel.

## Validate field.geojson

The reusable `field_adapter.py` module reads the FeatureCollection exported by this application and adapts a single valid exterior ring from GeoJSON `[longitude, latitude]` coordinates to GeoZigZag `(latitude, longitude)` vertices without importing GeoZigZag.

The adapter accepts only `Polygon` geometries with one closed exterior ring, rejects `MultiPolygon` geometries and holes, validates finite two-dimensional WGS84 coordinates, rejects repeated vertices, zero-area rings, degeneracies and self-intersections, and removes only the final coordinate that closes the ring.

From `arcgis-leon`, validate a field using the environment interpreter with ".\routing\.venv\Scripts\python.exe .\routing\check_field.py --field \"RUTA_A_FIELD.GEOJSON\"".

```powershell
.\routing\.venv\Scripts\python.exe .\routing\check_field.py --field "C:\Users\Jairo\Downloads\field.geojson"
```

To activate the isolated environment first, run ".\routing\.venv\Scripts\Activate.ps1" and then "python .\routing\check_field.py --field \"RUTA_A_FIELD.GEOJSON\"".

```powershell
.\routing\.venv\Scripts\Activate.ps1
python .\routing\check_field.py --field "C:\Users\Jairo\Downloads\field.geojson"
```

When a FeatureCollection contains more than one parcel, select exactly one with ".\routing\.venv\Scripts\python.exe .\routing\check_field.py --field \"RUTA_A_FIELD.GEOJSON\" --mission-area-id \"IDENTIFICADOR\"".

```powershell
.\routing\.venv\Scripts\python.exe .\routing\check_field.py --field "C:\Users\Jairo\Downloads\field.geojson" --mission-area-id "24:93:0:0:118:270:1"
```

If multiple Features are present and no identifier is provided, the command lists the available `properties.missionAreaId` values instead of choosing a parcel. Duplicate or inconsistent IDs are rejected. A valid concave field can pass this validation, but it does not guarantee that a future GeoZigZag coverage route stays inside the parcel because the upstream planner can create exterior connectors between sweep intervals.

## Generate coverage

From `arcgis-leon`, generate and validate coverage with automatic direction using ".\routing\.venv\Scripts\python.exe .\routing\plan_coverage.py --field \"RUTA_A_FIELD.GEOJSON\" --row-spacing-m 4 --point-spacing-m 2". This uses the default 1 m inner margin.

```powershell
.\routing\.venv\Scripts\python.exe .\routing\plan_coverage.py --field "C:\Users\Jairo\Downloads\field.geojson" --row-spacing-m 4 --point-spacing-m 2
```

Run the command directly with `./routing/.venv/Scripts/python.exe` from the repository root; activating the environment is not required.

When the input has multiple parcels, add "--mission-area-id \"IDENTIFICADOR\"" to select one explicitly.

```powershell
.\routing\.venv\Scripts\python.exe .\routing\plan_coverage.py --field "RUTA_A_FIELD.GEOJSON" --mission-area-id "IDENTIFICADOR" --row-spacing-m 4 --point-spacing-m 2 --row-direction-deg 90
```

`--row-spacing-m` is the distance in metres between coverage sweeps and `--point-spacing-m` is the sampling distance within each sweep; both must be finite and greater than zero, and point spacing does not bound distances across connectors between sweeps.

`--row-direction-deg` is optional; GeoZigZag interprets it as an azimuth where 0 is north-south and 90 is east-west, accepts any finite value and normalizes it modulo 180 to the effective range `[0, 180)`. When omitted, GeoZigZag chooses from the longest field edge but does not return the selected direction through its API.

`--inner-margin-m` is a finite, non-negative metre value and defaults to `1`. The original parcel is never changed. The planner projects it into GeoZigZag's local metric ENU plane, creates the working polygon with a negative Shapely buffer, and generates the coverage passes in that inner polygon. Specify another value explicitly to change the inset. The command rejects a margin that empties the working polygon, splits it into multiple parts, or creates holes; select a smaller margin instead of silently discarding geometry.

GeoZigZag does not identify its flattened route segments as passes or connections. The local adapter recreates its clipped sweep intervals with the same ENU sweep mathematics, so working passes and interval transitions are explicit. A transition is kept straight only when its complete segment is contained by the original parcel. Otherwise, the planner builds a visibility graph from its endpoints and original-parcel vertices, accepts only fully contained edges, applies shortest-path search, and samples every selected edge separately at waypoint spacing. This preserves graph vertices and does not create remeshing shortcuts. If no contained connection exists, planning fails without publishing a valid route.

The command projects the field and every full route segment with GeoZigZag's local equirectangular ENU transform, then requires Shapely containment of every `LineString` segment. Contact with the boundary is allowed and the explicit numerical tolerance is 0.000001 m.

If a segment leaves the parcel, the command reports its count and zero-based indices, exits with an error and publishes only `rejected_route.geojson` in a new diagnostics directory; it does not publish YAML for that execution. The GeoJSON keeps the complete LineString and all indexed Point waypoints, and its LineString properties contain `containment` with status, the unchanged `0.000001 m` tolerance, total segment count, exterior segment count and indices; segment `i` joins waypoint `i` to waypoint `i + 1`. GeoZigZag can create exterior connectors between clipped coverage intervals, but this is only a possible cause and does not demonstrate the concrete cause of every rejection; the command does not clip, repair or reconnect the route.

Successful exports use GeoZigZag's `route.geojson` and `waypoints_wgs84.yaml` functions, validate equal ordered waypoint sequences and normalized YAML quaternions, add contained-route metadata including `inner_margin_m` and explicit `segment_roles`, then publish them in a new `run-<uuid>` directory below `routing/outputs/coverage` by default. The route LineString also carries optional `coverage_statistics` with the already calculated `distance_m` (including connectors) and `coverage_rows`. The latter is the number of clipped sweep intervals, not waypoint segments or connectors. The GeoJSON also includes an optional `working_polygon` feature for the web viewer; older readers can ignore it and the current viewer renders it as a discreet green reference. Load this `route.geojson` manually through the web viewer's «Cargar cobertura» action; the viewer does not execute planning or download route files. The default diagnostics base is `routing/outputs/diagnostics`; load `rejected_route.geojson` from a `rejected-route-<uuid>` directory to inspect an exterior diagnostic. An explicit relative `--field`, `--out`, `--diagnostics-out` or `--geozigzag-path` path is resolved from the current PowerShell directory.

The final validation still checks every segment after connection sampling and WGS84 conversion against the original parcel, with the unchanged `0.000001 m` numerical tolerance. This establishes geometric containment only: connections may use the band between the working polygon and original boundary, do not maintain a constant margin, and do not prove vehicle width, turning radius, headlands, obstacles, terrain or robot executability. `npm run dev` does not execute routing, which is currently run from the terminal. Exporting the YAML file is only an interchange artifact and does not integrate NavMap, ROS 2 or Gazebo.

## Diagnose a rejected segment

To reproduce and inspect the rejected segment 2926, run ".\routing\.venv\Scripts\python.exe .\routing\diagnose_coverage.py --field \"RUTA_A_FIELD.GEOJSON\" --row-spacing-m 4 --point-spacing-m 2 --row-direction-deg 90 --segment-index 2926".

```powershell
.\routing\.venv\Scripts\python.exe .\routing\diagnose_coverage.py --field "C:\Users\Jairo\Downloads\field.geojson" --row-spacing-m 4 --point-spacing-m 2 --row-direction-deg 90 --segment-index 2926
```

The segment index is zero-based, so segment 2926 joins waypoints 2926 and 2927. The command reproduces the route without changing the parcel, parameters or containment tolerance, reports both WGS84 endpoints, identifies whether it crosses between sweeps, and measures the part outside the original unbuffered parcel in GeoZigZag's same local ENU plane.

The containment tolerance remains 0.000001 m, while the reported exterior length is measured against the original parcel boundary without that buffer. The command saves a clearly labelled `REJECTED ROUTE` PNG with the parcel, complete route, highlighted exterior part and a zoomed detail in a new directory below `routing/outputs/diagnostics` by default.

The diagnostic PNG is separate from valid exports and does not create `route.geojson` or `waypoints_wgs84.yaml`; the coverage route remains rejected until a future, explicit connector-planning solution is implemented.

## Update procedure

1. Check that `GeoZigZag` has no local pending changes with `git -C ..\GeoZigZag status --short`.
2. Consult remote changes deliberately with `git -C ..\GeoZigZag fetch --dry-run` and `git -C ..\GeoZigZag log --oneline HEAD..origin/main`.
3. Choose explicitly the commit or branch to validate; do not let the application run `git pull` or otherwise update GeoZigZag automatically.
4. Run the external tests and the smoke test again with the routing environment interpreter.
5. Update the validated commit recorded in this README only after successful validation.

The relevant external tests are ".\routing\.venv\Scripts\python.exe -m unittest tests.test_coverage tests.test_export" when executed from the `GeoZigZag` repository.
