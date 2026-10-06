import openeo

print("Conectando con Copernicus...")

connection = openeo.connect(
    "https://openeo.dataspace.copernicus.eu"
)

connection.authenticate_oidc()

print("Conexión correcta.")

# -------------------------------------------------
# ZONA DE PRUEBA
# -------------------------------------------------

spatial_extent = {
    "west": -6.00,
    "south": 42.20,
    "east": -5.90,
    "north": 42.30
}

# -------------------------------------------------
# FECHAS
# -------------------------------------------------

temporal_extent = [
    "2026-08-01",
    "2026-08-31"
]

print("\nZona seleccionada:")
print(spatial_extent)

print("\nPeriodo seleccionado:")
print(temporal_extent)

# -------------------------------------------------
# CARGAMOS SENTINEL-2
# -------------------------------------------------

sentinel = connection.load_collection(
    "SENTINEL2_L2A",
    spatial_extent=spatial_extent,
    temporal_extent=temporal_extent,
    bands=["B04", "B08"],
    max_cloud_cover=20
)

print("\nCubo de datos Sentinel-2 creado correctamente.")

print(sentinel)

# -------------------------------------------------
# CALCULAR NDVI
# -------------------------------------------------

ndvi = sentinel.ndvi(
    nir="B08",
    red="B04"
)

print("\nNDVI creado correctamente.")
print(ndvi)

# -------------------------------------------------
# REDUCIR EL NDVI A UN ÚNICO MAPA
# -------------------------------------------------

ndvi_final = ndvi.reduce_temporal("median")

print("\nNDVI temporal reducido correctamente.")
print(ndvi_final)

# -------------------------------------------------
# CREAR TRABAJO EN COPERNICUS
# -------------------------------------------------

print("\nCreando trabajo de procesamiento...")

job = ndvi_final.create_job(
    title="NDVI prueba TFG",
    out_format="GTiff"
)

print("Trabajo creado.")

# -------------------------------------------------
# EJECUTAR EL TRABAJO
# -------------------------------------------------

print("\nProcesando NDVI en Copernicus...")

job.start_and_wait()

print("\nProcesamiento terminado.")

# -------------------------------------------------
# DESCARGAR RESULTADO
# -------------------------------------------------

results = job.get_results()

results.download_file("ndvi_prueba.tif")

print("\nNDVI descargado correctamente: ndvi_prueba.tif")