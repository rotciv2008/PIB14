# Portal Macroeconómico Colombia · Inteligencia Económica (IEVV)

Portal web estático desarrollado para GitHub Pages por **Víctor Vásquez** con cifras oficiales del **DANE**.

## Estructura del proyecto
- `index.html`: Metadatos SEO, enlace a `assets/favicon.png` y `assets/ícono.png` y estructura base.
- `css/main.css`: Paleta ejecutiva (`#0f2338`, `#1b7884`, `#facc15`), tarjetas con estados rojo/verde suaves y ocultamiento automático al hacer scroll.
- `js/portals.js`: Configuración de rutas y árbol desplegable escalable del panel izquierdo.
- `js/data-loader.js`: Lectura vía `fetch()` de `data/PIBGastoConstantes.xlsx` con indexación 1-based exacta.
- `js/charts.js`: Renderizado con Chart.js y `chartjs-plugin-datalabels`.
- `js/app.js`: Controlador de vistas, deslizador temporal único y persistencia de checkboxes.
- `data/`: Contiene `PIBGastoConstantes.xlsx`, `entendiendo-el-pib.txt` y `comentarios-pib.txt`.

## Actualización de datos
Reemplaza `data/PIBGastoConstantes.xlsx` manteniendo las hojas `Cuadro 1` y `PIB_Real_Gasto_Anual`. Para mostrar comentarios analíticos bajo cualquier gráfica, escribe texto debajo de su encabezado `[Nombre de la gráfica]` en `data/comentarios-pib.txt`.