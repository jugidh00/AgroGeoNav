import rasterio
import matplotlib.pyplot as plt

archivo = "ndvi_prueba.tif"

print("Abriendo NDVI...")

with rasterio.open(archivo) as src:

    ndvi = src.read(1, masked=True)

    print("\nInformación del GeoTIFF:")
    print("CRS:", src.crs)
    print("Resolución:", src.res)
    print("Dimensiones:", src.width, "x", src.height)
    print("Número de bandas:", src.count)
    print("Límites geográficos:", src.bounds)

    print("\nValores NDVI:")
    print("Mínimo:", ndvi.min())
    print("Máximo:", ndvi.max())
    print("Media:", ndvi.mean())

    plt.figure(figsize=(10, 8))

    imagen = plt.imshow(
        ndvi,
        cmap="RdYlGn",
        vmin=-1,
        vmax=1
    )

    plt.colorbar(
        imagen,
        label="NDVI"
    )

    plt.title("NDVI Sentinel-2 - Zona de prueba")

    plt.xlabel("Píxeles")
    plt.ylabel("Píxeles")

    plt.tight_layout()

    plt.savefig(
        "ndvi_prueba.png",
        dpi=200
    )

    plt.show()

print("\nImagen guardada como ndvi_prueba.png")