# ArcGIS Leon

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

En el panel «Misión», pulsa «Cargar ruta» y selecciona el `route.geojson` o `.json` exportado por GeoZigZag, por ejemplo desde `routing/outputs/coverage/run-<uuid>/route.geojson`; el archivo se lee solo en el navegador y debe pesar como máximo 5 MiB. «Ruta cargada» confirma la estructura y coherencia del exportador, pero no certifica la contención en una parcela ni la viabilidad de un robot; los controles para ocultar, centrar o retirar la ruta se añadirán en una fase posterior.

## Comandos

```bash
npm install
npm run dev
npm run build
```
