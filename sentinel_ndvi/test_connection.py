import openeo

print("Conectando con Copernicus Data Space...")

connection = openeo.connect(
    "https://openeo.dataspace.copernicus.eu"
)

print("Conexión establecida.")

print("Autenticando usuario...")
connection.authenticate_oidc()

print("Autenticación correcta.")
print(connection)