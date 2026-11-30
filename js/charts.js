/* ============================================================================
   js/charts.js
   Módulo de visualización con Chart.js y chartjs-plugin-datalabels.
   - Eje X con etiquetas verticales (90 grados) sin superposición.
   - Gráfica combinada 7.1: barras azules (eje izquierdo Miles de Millones COP)
     y línea roja (eje derecho % con nomenclatura roja y 2 decimales).
   - Gráficas anuales 7.2 a 7.6: líneas múltiples sin etiquetas de valor visibles.
   - Gráficas trimestrales 8.2 y 8.3: cuadrícula limpia (líneas X bien
     definidas y en Y solo una guía por año / referencia) con etiqueta visible
     únicamente en el último trimestre.
   ============================================================================ */

if (typeof Chart !== 'undefined' && typeof ChartDataLabels !== 'undefined') {
  Chart.register(ChartDataLabels);
}

/* Definición de los colores de las líneas */
const CHART_LINE_COLORS = [
  '#0f2338',
  '#1b7884',
  '#d97706',
  '#2563eb',
  '#059669',
  '#dc2626',
  '#7c3aed',
  '#db2777',
  '#4d7c0f',
  '#0284c7',
  '#9333ea',
  '#475569',
  '#0d9488'
];

/**
 * Formatea un número con separadores locales de Colombia (es-CO).
 * @param {number|null} numericValue - Valor numérico a formatear.
 * @param {number} decimals - Cantidad de decimales requeridos.
 * @returns {string} Número formateado o cadena vacía si es nulo.
 */
function formatNumberEs(numericValue, decimals = 2) {
  if (numericValue === null || numericValue === undefined || Number.isNaN(numericValue)) {
    return '';
  }
  return Number(numericValue).toLocaleString('es-CO', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals
  });
}

/**
 * Construye la caja de comentario debajo de la gráfica únicamente si existe
 * texto no vacío para su clave en data/comentarios-pib.txt.
 * @param {string} chartTitleKey - Clave de la gráfica.
 * @param {Object<string, string>} commentsMap - Diccionario de comentarios.
 * @returns {HTMLElement|null} Elemento DOM o null si no hay comentario.
 */
function buildConditionalCommentElement(chartTitleKey, commentsMap) {
  const cleanKey = chartTitleKey.replace(/^\[|\]$/g, '').trim();
  const commentText = commentsMap[cleanKey];
  if (!commentText || commentText.trim().length === 0) {
    return null;
  }

  const commentBox = document.createElement('div');
  commentBox.className = 'chart-comment-box';

  const heading = document.createElement('strong');
  heading.textContent = 'Comentario analítico';

  const body = document.createElement('div');
  body.textContent = commentText;

  commentBox.appendChild(heading);
  commentBox.appendChild(body);
  return commentBox;
}

/**
 * Crea la tarjeta contenedora para una gráfica (título, canvas y comentario condicional).
 * @param {Object} params - Parámetros de configuración de la tarjeta.
 * @returns {{ container: HTMLElement, canvas: HTMLCanvasElement }}
 */
function createChartCardShell({ id = '', title, commentKey, commentsMap }) {
  const card = document.createElement('article');
  card.className = 'chart-card';
  if (id) card.id = id;

  const header = document.createElement('div');
  header.className = 'chart-card-header';

  const heading = document.createElement('h3');
  heading.textContent = title;
  header.appendChild(heading);

  const canvasWrapper = document.createElement('div');
  canvasWrapper.className = 'chart-canvas-wrap';

  const canvas = document.createElement('canvas');
  canvasWrapper.appendChild(canvas);

  card.appendChild(header);
  card.appendChild(canvasWrapper);

  const commentElement = buildConditionalCommentElement(commentKey || title, commentsMap);
  if (commentElement) {
    card.appendChild(commentElement);
  }

  return { container: card, canvas };
}

/**
 * Renderiza la gráfica combinada de la Sección General 7.1 ("PIB Real Anual - Gasto"):
 * - Barras azules: PIB real en Miles de Millones COP (eje izquierdo).
 * - Línea roja: Crecimiento % del PIB real (eje derecho en rojo con 2 decimales).
 * - Eje horizontal: Año (fila 3) y Presidente (fila 4) en orientación vertical.
 * @param {HTMLCanvasElement} canvas - Elemento canvas destino.
 * @param {Object} config - Datos y visibilidad de cada serie.
 * @returns {Chart} Instancia creada de Chart.js.
 */
function renderCombinedAnnualGdpChart(canvas, { labels, barsData, lineData, showBars, showLine }) {
  const blueSeriesColor = '#1d4ed8';
  const redSeriesColor = '#dc2626';
  const datasets = [];

  if (showBars) {
    datasets.push({
      type: 'bar',
      label: 'PIB Real (Miles de Millones COP)',
      data: barsData,
      yAxisID: 'yLeft',
      backgroundColor: 'rgba(29, 78, 216, 0.78)',
      borderColor: blueSeriesColor,
      borderWidth: 1,
      datalabels: {
        display: true,
        anchor: 'end',
        align: 'top',
        color: blueSeriesColor,
        font: { size: 9.5, weight: '700' },
        formatter: (val) => (val !== null && val !== undefined ? formatNumberEs(val, 0) : '')
      }
    });
  }

  if (showLine) {
    datasets.push({
      type: 'line',
      label: 'Crecimiento PIB Real (%)',
      data: lineData,
      yAxisID: 'yRight',
      borderColor: redSeriesColor,
      backgroundColor: redSeriesColor,
      borderWidth: 2.5,
      pointRadius: 3.5,
      tension: 0.2,
      datalabels: {
        display: true,
        anchor: 'end',
        align: 'top',
        color: redSeriesColor,
        font: { size: 10, weight: '700' },
        formatter: (val) => (val !== null && val !== undefined ? `${formatNumberEs(val, 2)}%` : '')
      }
    });
  }

  return new Chart(canvas.getContext('2d'), {
    data: { labels, datasets },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      scales: {
        x: {
          ticks: {
            maxRotation: 90,
            minRotation: 90,
            autoSkip: false,
            font: { size: 10 }
          }
        },
        yLeft: {
          type: 'linear',
          position: 'left',
          title: {
            display: true,
            text: 'Miles de Millones COP',
            color: blueSeriesColor,
            font: { weight: '700' }
          },
          ticks: {
            color: blueSeriesColor,
            callback: (v) => formatNumberEs(v, 0)
          }
        },
        yRight: {
          type: 'linear',
          position: 'right',
          grid: { drawOnChartArea: false },
          title: {
            display: true,
            text: 'Crecimiento (%)',
            color: redSeriesColor,
            font: { weight: '700' }
          },
          ticks: {
            color: redSeriesColor,
            callback: (v) => `${formatNumberEs(v, 2)}%`
          }
        }
      }
    }
  });
}

/**
 * Renderiza gráficas de líneas múltiples para series anuales (7.2 a 7.6) y
 * series trimestrales (8.2 y 8.3).
 * @param {HTMLCanvasElement} canvas - Elemento canvas destino.
 * @param {Object} config - Parámetros de ejes, unidades, etiquetas y cuadrícula.
 * @returns {Chart} Instancia creada de Chart.js.
 */
function renderMultiLineChart(canvas, {
  labels,
  seriesList,
  yAxisTitle,
  isPercentage = false,
  showAllLabels = false,
  showLastQuarterLabelOnly = false,
  isQuarterlyCleanGrid = false
}) {
  /* Estilo tipo line de las charts de las líneas */
  const datasets = seriesList.map((serie, idx) => {
    const lineColor = CHART_LINE_COLORS[idx % CHART_LINE_COLORS.length];
    return {
      label: serie.label,
      data: serie.values,
      borderColor: lineColor,
      backgroundColor: lineColor,
      borderWidth: 2.1,
      pointRadius: isQuarterlyCleanGrid ? 1.8 : 2.3,
      tension: 0.2,
      spanGaps: false,
      datalabels: {
        color: lineColor,
        font: { size: 9.5, weight: '700' },
        align: 'top',
        anchor: 'end',
        display: (ctx) => {
          const val = ctx.dataset.data[ctx.dataIndex];
          if (val === null || val === undefined) return false;
          if (showAllLabels) return true;
          if (showLastQuarterLabelOnly) {
            return ctx.dataIndex === ctx.dataset.data.length - 1;
          }
          return false;
        },
        formatter: (val) => {
          if (val === null || val === undefined) return '';
          return isPercentage ? `${formatNumberEs(val, 2)}%` : formatNumberEs(val, 0);
        }
      }
    };
  });

  return new Chart(canvas.getContext('2d'), {
    type: 'line',
    data: { labels, datasets },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      scales: {
        x: {
          grid: isQuarterlyCleanGrid
            ? {
                display: true,
                /* En trimestral: guías verticales en el inicio de cada año (trimestre I) */
                color: (ctx) => {
                  const lbl = labels[ctx.index] || '';
                  return lbl.endsWith('- I') ? 'rgba(15, 35, 56, 0.14)' : 'transparent';
                }
              }
            : { display: true },
          ticks: {
            maxRotation: 90,
            minRotation: 90,
            autoSkip: false,
            font: { size: 10 }
          }
        },
        y: {
          grid: isQuarterlyCleanGrid
            ? {
                display: true,
                /* En trimestral: evitar exceso de cuadrícula dejando solo la línea base en 0 */
                color: (ctx) => (ctx.tick && ctx.tick.value === 0 ? 'rgba(15, 35, 56, 0.22)' : 'transparent')
              }
            : { display: true },
          title: {
            display: true,
            text: yAxisTitle,
            font: { weight: '700' }
          },
          ticks: {
            maxTicksLimit: isQuarterlyCleanGrid ? 4 : 8,
            callback: (v) => (isPercentage ? `${formatNumberEs(v, 1)}%` : formatNumberEs(v, 0))
          }
        }
      }
    }
  });
}