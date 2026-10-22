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

## Comandos

```bash
npm install
npm run dev
npm run build
```
