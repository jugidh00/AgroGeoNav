# AgroGeoNav

Visor cartográfico para preparar misiones agrícolas a partir de recintos
SIGPAC. Permite localizar y seleccionar parcelas, consultar su información,
analizar su vigor vegetal con NDVI y preparar datos para la planificación de
acceso y cobertura.

Está desarrollado con **Vue 3**, **TypeScript**, **Vite** y **ArcGIS Maps SDK
for JavaScript**.

## Funcionalidades principales

- **Consulta de recintos SIGPAC:** selección por rectángulo o polígono,
  consulta espacial, filtrado y visualización temática por uso SIGPAC.
- **Información de parcela:** popup con los atributos del recinto y datos
  enriquecidos mediante el servicio `recinfoparc`.
- **Misión agrícola:** añade uno o varios recintos a una misión, que se
  conserva localmente en el navegador y se puede exportar como `mission.json`
  o como geometría `field.geojson`.
- **Análisis NDVI:** calcula y muestra estadísticas y rásteres NDVI de
  Sentinel-2 para los recintos seleccionados.
- **Acceso al recinto:** propone una aproximación por la red viaria mediante
  OSRM y, cuando es necesario, una red local de OpenStreetMap.
- **Obstáculos manuales:** permite dibujar polígonos temporales y descarta las
  rutas de acceso que los cruzan o tocan.
- **Cobertura GeoZigZag:** carga recorridos de cobertura generados
  externamente, mostrando trazado, waypoints, polígono de trabajo y
  estadísticas.
- **Interfaz bilingüe:** disponible en español e inglés; la preferencia de
  idioma se guarda en el navegador.

## Puesta en marcha

### 1. Configurar el mapa

Crea un archivo `.env` en la raíz del proyecto:

```env
VITE_ARCGIS_API_KEY=tu_clave_de_arcgis
```

Sin esta clave, el visor se inicia, pero no carga el mapa base de ArcGIS.

### 2. Iniciar el frontend

```powershell
npm install
npm run dev
```

La aplicación se abrirá en la dirección indicada por Vite.

## Servicios opcionales

El frontend funciona de forma independiente, pero el cálculo NDVI y el acceso
por carretera requieren sus respectivos servicios Python.

### Servicio NDVI

Desde la carpeta `sentinel_ndvi`, crea el entorno, instala las dependencias e
inicia la API:

```powershell
py -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m uvicorn api:app --reload --port 8000
```

Por defecto, el frontend busca este servicio en `http://127.0.0.1:8000`. Se
puede cambiar mediante `VITE_NDVI_API_BASE_URL`.

### Servicio de acceso por carretera

Desde la raíz del repositorio:

```powershell
py -m venv .\routing\.venv
.\routing\.venv\Scripts\python.exe -m pip install -r .\routing\requirements.txt
.\routing\.venv\Scripts\python.exe -m routing.run_access_api
```

Por defecto se publica en `http://127.0.0.1:8001`. Para otra dirección, define
`VITE_ACCESS_ROUTING_BASE_URL` antes de iniciar Vite.

## Flujo de uso

1. Selecciona una zona del mapa con la herramienta de rectángulo o polígono.
2. Consulta los recintos SIGPAC resultantes y añade los que necesites a la
   misión.
3. Espera al cálculo NDVI si está habilitado y revisa la información de cada
   recinto.
4. Descarga `mission.json` para la misión completa o `field.geojson` para su
   geometría.
5. Si necesitas una ruta de acceso, selecciona el recinto destino, marca un
   punto de inicio y calcula el acceso.
6. Para inspeccionar una cobertura, carga en el panel **Misión** un
   `route.geojson` generado con GeoZigZag.

## Generar una cobertura GeoZigZag

La planificación se ejecuta fuera del visor. Tras descargar `field.geojson`,
genera la cobertura desde la raíz del repositorio:

```powershell
.\routing\.venv\Scripts\python.exe .\routing\plan_coverage.py --field "RUTA_A_FIELD.GEOJSON" --row-spacing-m 4 --point-spacing-m 2
```

Una ejecución correcta crea `route.geojson` y `waypoints_wgs84.yaml` en
`routing/outputs/coverage/`. El visor puede cargar el GeoJSON resultante, pero
no genera ni descarga recorridos por sí mismo.

El planificador requiere una copia compatible de
[GeoZigZag](https://github.com/luispri2001/GeoZigZag) como repositorio hermano
de `arcgis-leon`.

## Limitaciones importantes

- Una ruta de acceso representa la red devuelta por OSRM u OpenStreetMap. La
  separación discontinua hasta el recinto no valida un paso físico.
- Los obstáculos solo viven durante la sesión actual y sirven para rechazar
  recorridos; no se calculan desvíos a su alrededor.
- La validación de cobertura es geométrica. No modela anchura del vehículo,
  radio de giro, holguras, terreno, derechos de paso ni viabilidad para
  maquinaria.
- Los datos SIGPAC proceden de FEGA y se usan bajo **CC BY 4.0**.

## Comandos disponibles

```powershell
npm run dev      # Desarrollo
npm run build    # Comprobación de tipos y compilación de producción
npm run test     # Pruebas unitarias
npm run preview  # Vista previa de la compilación
```
