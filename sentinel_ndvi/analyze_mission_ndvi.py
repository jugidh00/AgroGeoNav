import rasterio
import matplotlib.pyplot as plt
import numpy as np

archivo = "ndvi_mission_area_masked.tif"

print("Abriendo NDVI de la MissionArea...")

with rasterio.open(archivo) as src:

    ndvi = src.read(1, masked=True)

    print("\nInformación del raster:")
    print("CRS:", src.crs)
    print("Resolución:", src.res)
    print("Dimensiones:", src.width, "x", src.height)
    print("Número de bandas:", src.count)
    print("NoData:", src.nodata)
    print("Límites:", src.bounds)

    # Píxeles válidos
    validos = ndvi.compressed()

    print("\nPíxeles:")
    print("Píxeles totales:", ndvi.size)
    print("Píxeles válidos:", validos.size)
    print("Píxeles sin datos:", ndvi.size - validos.size)

    if validos.size > 0:

        print("\nValores NDVI:")
        print("Mínimo:", validos.min())
        print("Máximo:", validos.max())
        print("Media:", validos.mean())
        print("Mediana:", np.median(validos))

        print("\nValores de cada píxel válido:")
        print(validos)

    else:
        print("\n⚠ No hay píxeles NDVI válidos.")

    # Visualización
    plt.figure(figsize=(7, 6))

    imagen = plt.imshow(
        ndvi,
        cmap="RdYlGn",
        vmin=-1,
        vmax=1,
        interpolation="nearest"
    )

    plt.colorbar(imagen, label="NDVI")

    plt.title("NDVI - MissionArea SIGPAC")
    plt.xlabel("Píxeles")
    plt.ylabel("Píxeles")

    plt.tight_layout()
    plt.savefig("ndvi_mission_area.png", dpi=200)

    plt.show()

print("\nImagen guardada como ndvi_mission_area.png")