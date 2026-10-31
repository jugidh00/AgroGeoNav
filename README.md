# ArcGIS Leon

Aplicacion cartografica desarrollada con Vue 3, TypeScript, Vite y ArcGIS Maps SDK for JavaScript.

## Funcionalidades actuales

- Visualizacion de mapa y mapa base de ArcGIS.
- Seleccion espacial mediante poligono o rectangulo.
- Consultas dinamicas de recintos a SIGPAC a partir de la zona seleccionada.
- Filtrado espacial de los recintos recuperados.
- Enriquecimiento de atributos mediante el servicio `recinfoparc`.
- Visualizacion tematica por uso SIGPAC, con popup y leyenda.
- Creacion temporal de obstaculos manuales poligonales, con superficie en m² y eliminacion individual o total. Bloquean las rutas OSRM y las separaciones pendientes que los cruzan o tocan.

Los obstáculos se mantienen solo durante la sesión actual del visor y se envían como una instantánea al calcular el acceso. No generan desvíos: se descartan las rutas OSRM que los cruzan o tocan y se avisa si la separación pendiente hasta el recinto está bloqueada. No afectan a la cobertura GeoZigZag. No se modelan ancho de vehículo, radio de giro ni holguras.

## Routing GeoZigZag

El flujo completo es:

1. Selecciona un recinto SIGPAC y usa «Descargar geometría» para obtener `field.geojson`.
2. Desde la raíz del repositorio, genera la cobertura:

```powershell
.\routing\.venv\Scripts\python.exe .\routing\plan_coverage.py --field "RUTA_A_FIELD.GEOJSON" --row-spacing-m 4 --point-spacing-m 2
```

El margen interior predeterminado es 1 m; puede modificarse con `--inner-margin-m`. Una ejecución correcta crea `routing/outputs/coverage/run-<uuid>/route.geojson` y `waypoints_wgs84.yaml`. Si falla la contención, crea solo `routing/outputs/diagnostics/rejected-route-<uuid>/rejected_route.geojson`.

3. En el panel «Misión», pulsa «Cargar cobertura» y selecciona el `route.geojson` o el `rejected_route.geojson` generado. El archivo se lee solo en el navegador y debe pesar como máximo 5 MiB.

Solo se conserva una cobertura cargada. Los controles permiten mostrar u ocultar el recorrido, los waypoints y, si existe, el `working_polygon`; «Quitar cobertura» limpia exclusivamente la cobertura y conserva los recintos y las capas NDVI. La leyenda refleja las capas visibles. Las estadísticas muestran el número de waypoints y la distancia total, incluidos conectores. En archivos antiguos sin estadísticas, la distancia se estima mediante haversine y se marca como aproximada.

Una cobertura `contained` declara que sus segmentos fueron validados dentro del recinto original. Un diagnóstico `outside` resalta en rojo los segmentos exteriores. Un archivo antiguo sin `containment` se muestra como legado y no se presenta como validado. `working_polygon` es opcional, por lo que los archivos anteriores siguen siendo compatibles.

GeoJSON y YAML se generan desde Python; el visor no ofrece descargas. `npm run dev` inicia solo el frontend y no ejecuta el planificador. La contención es geométrica: no comprueba obstáculos, ancho del vehículo, radio de giro, terreno ni la capacidad física de un robot para seguir la ruta. Consulta [routing/README.md](routing/README.md) para el contrato y diagnóstico detallados.

## Acceso por red

Con un inicio y un recinto destino, el panel puede solicitar una aproximación a
la red OSRM al servicio independiente de `routing/`. Inícialo antes de usarlo
desde la raíz de `arcgis-leon`:

```powershell
.\routing\.venv\Scripts\python.exe -m pip install -r .\routing\requirements.txt
.\routing\.venv\Scripts\python.exe -m routing.run_access_api
```

La ruta continua corresponde solo a la red devuelta por OSRM. Si su extremo no
coincide con el borde del recinto, el visor muestra la separación restante con
línea discontinua; no afirma que exista un paso físico ni que el recorrido sea
válido para maquinaria agrícola. La documentación de límites, selección de
candidatos y variables configurables está en [routing/README.md](routing/README.md).

El servicio usa el almacén de certificados nativo del sistema para sus
peticiones HTTPS. Esto mantiene la validación TLS cuando el equipo tiene una
CA corporativa o de antivirus instalada; no desactives la verificación TLS ni
cambies el proveedor a HTTP como alternativa.

## Idioma

Usa el selector `ES` / `EN` situado debajo de las herramientas de selección, en la esquina superior derecha del visor, para cambiar los textos de la interfaz entre español e inglés. La elección se guarda localmente y se aplica sin reiniciar el mapa ni eliminar la selección, las capas NDVI o la cobertura cargada. Las traducciones del frontend están en `src/i18n/es.ts` y `src/i18n/en.ts`; al añadir un texto, incorpora la misma clave agrupada por funcionalidad en ambos archivos.

## Comandos

```bash
npm install
npm run dev
npm run build
```
