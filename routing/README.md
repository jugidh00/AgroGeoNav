# GeoZigZag routing checks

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

From `arcgis-leon`, generate and validate coverage with ".\routing\.venv\Scripts\python.exe .\routing\plan_coverage.py --field \"RUTA_A_FIELD.GEOJSON\" --row-spacing-m 4 --point-spacing-m 2 --row-direction-deg 90".

```powershell
.\routing\.venv\Scripts\python.exe .\routing\plan_coverage.py --field "C:\Users\Jairo\Downloads\field.geojson" --row-spacing-m 4 --point-spacing-m 2 --row-direction-deg 90
```

To activate the isolated environment first, run ".\routing\.venv\Scripts\Activate.ps1" and then "python .\routing\plan_coverage.py --field \"RUTA_A_FIELD.GEOJSON\" --row-spacing-m 4 --point-spacing-m 2".

```powershell
.\routing\.venv\Scripts\Activate.ps1
python .\routing\plan_coverage.py --field "C:\Users\Jairo\Downloads\field.geojson" --row-spacing-m 4 --point-spacing-m 2
```

When the input has multiple parcels, add "--mission-area-id \"IDENTIFICADOR\"" to select one explicitly.

```powershell
.\routing\.venv\Scripts\python.exe .\routing\plan_coverage.py --field "RUTA_A_FIELD.GEOJSON" --mission-area-id "IDENTIFICADOR" --row-spacing-m 4 --point-spacing-m 2 --row-direction-deg 90
```

`--row-spacing-m` is the distance in metres between coverage sweeps and `--point-spacing-m` is the sampling distance within each sweep; both must be finite and greater than zero, and point spacing does not bound distances across connectors between sweeps.

`--row-direction-deg` is optional; GeoZigZag interprets it as an azimuth where 0 is north-south and 90 is east-west, accepts any finite value and normalizes it modulo 180 to the effective range `[0, 180)`. When omitted, GeoZigZag chooses from the longest field edge but does not return the selected direction through its API.

The command projects the field and every full route segment with GeoZigZag's local equirectangular ENU transform, then requires Shapely containment of every `LineString` segment. Contact with the boundary is allowed and the explicit numerical tolerance is 0.000001 m.

If a segment leaves a concave parcel, the command reports its count and indices, exits with an error and publishes no files. It does not clip, repair or reconnect the route, because GeoZigZag can create exterior connectors between clipped coverage intervals.

Successful exports use GeoZigZag's `route.geojson` and `waypoints_wgs84.yaml` functions, validate equal ordered waypoint sequences and normalized YAML quaternions, then publish them in a new `run-<uuid>` directory below `routing/outputs/coverage` by default. The default base path is resolved from the script location; an explicit relative `--field`, `--out` or `--geozigzag-path` path is resolved from the current PowerShell directory.

The segment-containment check does not establish robot viability: vehicle width, turning radius, headlands, obstacles, terrain and NDVI costs are not considered. Exporting the YAML file is only an interchange artifact and does not integrate ROS 2.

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
