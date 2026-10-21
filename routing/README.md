# GeoZigZag routing checks

This directory validates the external GeoZigZag dependency with a synthetic convex WGS84 polygon and validates/adapts exported `field.geojson` geometries; it does not yet generate a route from a field, read `mission.json`, or connect to ArcGIS, Sentinel, DEM, ROS 2, or Gazebo.

## Validated dependency

The external repository is `https://github.com/luispri2001/GeoZigZag.git`, validated at commit `cea4ece6fe41413b77cfe81362d67ce69c4cf9b2` (`chore: remove unrelated ODrive artifacts`).

The validation environment uses Python 3.14.6 and the dependency declared in `requirements.txt`: `PyYAML>=6,<7`.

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

## Update procedure

1. Check that `GeoZigZag` has no local pending changes with `git -C ..\GeoZigZag status --short`.
2. Consult remote changes deliberately with `git -C ..\GeoZigZag fetch --dry-run` and `git -C ..\GeoZigZag log --oneline HEAD..origin/main`.
3. Choose explicitly the commit or branch to validate; do not let the application run `git pull` or otherwise update GeoZigZag automatically.
4. Run the external tests and the smoke test again with the routing environment interpreter.
5. Update the validated commit recorded in this README only after successful validation.

The relevant external tests are ".\routing\.venv\Scripts\python.exe -m unittest tests.test_coverage tests.test_export" when executed from the `GeoZigZag` repository.
