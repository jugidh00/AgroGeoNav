import openeo

print("Conectando con Copernicus...")

connection = openeo.connect(
    "https://openeo.dataspace.copernicus.eu"
)

connection.authenticate_oidc()

print("\nConexión y autenticación correctas.")

# Comprobamos las colecciones disponibles
collections = connection.list_collection_ids()

if "SENTINEL2_L2A" in collections:
    print("\nSENTINEL2_L2A está disponible.")
else:
    print("\nNo se ha encontrado SENTINEL2_L2A.")

# Obtenemos información de Sentinel-2
metadata = connection.describe_collection("SENTINEL2_L2A")

print("\nNombre:")
print(metadata.get("title"))

print("\nDescripción:")
print(metadata.get("description"))

print("\nBandas disponibles:")

bands = (
    metadata
    .get("cube:dimensions", {})
    .get("bands", {})
    .get("values", [])
)

for band in bands:
    print("-", band)