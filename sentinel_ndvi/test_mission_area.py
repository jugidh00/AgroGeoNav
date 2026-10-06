import json
import openeo

# -------------------------------------------------
# LEER LA PARCELA REAL
# -------------------------------------------------

with open("mission_area.geojson", "r", encoding="utf-8") as file:
    mission_area = json.load(file)

print("MissionArea cargada correctamente.")
print("Tipo:", mission_area["type"])
print("Número de rings:", len(mission_area["coordinates"]))


# -------------------------------------------------
# CONECTAR CON COPERNICUS
# -------------------------------------------------

print("\nConectando con Copernicus...")

connection = openeo.connect(
    "https://openeo.dataspace.copernicus.eu"
)

connection.authenticate_oidc()

print("Conexión correcta.")


# -------------------------------------------------
# CARGAR SENTINEL-2 PARA LA PARCELA
# -------------------------------------------------

print("\nCargando Sentinel-2 para la MissionArea...")

sentinel = connection.load_collection(
    "SENTINEL2_L2A",
    spatial_extent=mission_area,
    temporal_extent=[
        "2026-08-01",
        "2026-08-31"
    ],
    bands=["B04", "B08"],
    max_cloud_cover=20
)

print("Cubo Sentinel-2 creado.")


# -------------------------------------------------
# CALCULAR NDVI
# -------------------------------------------------

ndvi = sentinel.ndvi(
    nir="B08",
    red="B04"
)

# -------------------------------------------------
# ENMASCARAR CON LA FORMA EXACTA DE LA PARCELA
# -------------------------------------------------

ndvi_masked = ndvi.mask_polygon(
    mask=mission_area
)

print("NDVI recortado a la geometría exacta de la MissionArea.")


# -------------------------------------------------
# MEDIANA TEMPORAL
# -------------------------------------------------

ndvi_final = ndvi_masked.reduce_temporal("median")

print("Mediana temporal calculada.")


# -------------------------------------------------
# PROCESAR EN COPERNICUS
# -------------------------------------------------

print("\nCreando trabajo...")

job = ndvi_final.create_job(
    title="NDVI MissionArea TFG",
    out_format="GTiff"
)

print("Procesando...")

job.start_and_wait()

print("\nProcesamiento terminado.")


# -------------------------------------------------
# DESCARGAR
# -------------------------------------------------

results = job.get_results()

results.download_file(
    "ndvi_mission_area_masked.tif"
)

print("\nNDVI de la MissionArea descargado.")
print("Archivo: ndvi_mission_area_masked.tif")