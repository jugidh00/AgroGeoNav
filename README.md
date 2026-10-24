# ArcGIS Leon

## Loaded coverage

The map accepts one manually selected GeoZigZag route GeoJSON at a time. Its panel can toggle the route, waypoints and optional working polygon without regenerating map graphics, and remove it. Generated routes expose waypoint count and total distance. Older route files remain supported; their distance is displayed as an approximate WGS84 haversine calculation.

Aplicacion cartografica desarrollada con Vue 3, TypeScript, Vite y ArcGIS Maps SDK for JavaScript.

## Funcionalidades actuales

- Visualizacion de mapa y mapa base de ArcGIS.
- Seleccion espacial mediante poligono o rectangulo.
- Consultas dinamicas de recintos a SIGPAC a partir de la zona seleccionada.
- Filtrado espacial de los recintos recuperados.
- Enriquecimiento de atributos mediante el servicio `recinfoparc`.
- Visualizacion tematica por uso SIGPAC, con popup y leyenda.

## Routing GeoZigZag

El flujo de terminal para validar `field.geojson`, generar cobertura y diagnosticar rechazos se documenta en [routing/README.md](routing/README.md). `npm run dev` no ejecuta estos comandos.

En el panel «Misión», pulsa «Cargar cobertura» y selecciona el `route.geojson`, `rejected_route.geojson` o `.json` exportado por GeoZigZag; el archivo se lee solo en el navegador y debe pesar como máximo 5 MiB. Las coberturas con metadatos de diagnóstico muestran los tramos fuera de la parcela en rojo, mientras que los archivos antiguos sin metadatos siguen cargándose sin afirmar contención; el indicador no certifica viabilidad de un robot y los controles para ocultar, centrar o retirar la cobertura se añadirán en una fase posterior.

## Idioma

Usa el selector `ES` / `EN` situado debajo de las herramientas de selección, en la esquina superior derecha del visor, para cambiar los textos de la interfaz entre español e inglés. La elección se guarda localmente y se aplica sin reiniciar el mapa ni eliminar la selección, las capas NDVI o la cobertura cargada. Las traducciones del frontend están en `src/i18n/es.ts` y `src/i18n/en.ts`; al añadir un texto, incorpora la misma clave agrupada por funcionalidad en ambos archivos.

## Comandos

```bash
npm install
npm run dev
npm run build
```
