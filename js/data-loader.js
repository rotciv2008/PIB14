/* ============================================================================
   js/data-loader.js
   Módulo de descarga y transformación de datos desde data/:
   - Lee data/PIBGastoConstantes.xlsx vía fetch() para compatibilidad con
     GitHub Pages.
   - Usa helpers 1-based explícitos (Fila 1 = 1, Columna A = 1, Columna B = 2)
     para que cada referencia de fila coincida exactamente con Excel.
   - En la hoja "PIB_Real_Gasto_Anual":
       * Fila 1 está en blanco.
       * Fila 3 (desde Col B): Años (2005 a 2026).
       * Fila 4 (desde Col B): Presidentes.
       * Series (filas 12-20, 26-33, 38-46, 53-65, 71-82, 86-90, 95-98,
         107-111, 115-119, 125-130): Columna A contiene el nombre completo de
         la serie y Columna B inicia inmediatamente con el dato de 2005.
   - Lee data/entendiendo-el-pib.txt y data/comentarios-pib.txt.
   ============================================================================ */

/**
 * Obtiene una fila completa de la matriz utilizando numeración 1-based de Excel.
 * @param {Array<Array<*>>} matrix - Matriz bidimensional generada por SheetJS.
 * @param {number} row1Based - Número de fila en Excel (1 = primera fila).
 * @returns {Array<*>} Arreglo de celdas de esa fila o arreglo vacío.
 */
function getRow1Based(matrix, row1Based) {
  if (!Array.isArray(matrix) || row1Based < 1) return [];
  return matrix[row1Based - 1] || [];
}

/**
 * Obtiene el valor crudo de una celda usando fila y columna 1-based de Excel.
 * @param {Array<Array<*>>} matrix - Matriz bidimensional generada por SheetJS.
 * @param {number} row1Based - Número de fila en Excel (1 = primera fila).
 * @param {number} col1Based - Número de columna en Excel (1 = Columna A, 2 = Columna B).
 * @returns {*} Valor crudo de la celda o null si no existe.
 */
function getCell1Based(matrix, row1Based, col1Based) {
  if (col1Based < 1) return null;
  const row = getRow1Based(matrix, row1Based);
  return col1Based <= row.length ? row[col1Based - 1] : null;
}

/**
 * Convierte el valor bruto de una celda de Excel en número finito o null.
 * @param {*} rawValue - Contenido original de la celda.
 * @returns {number|null} Número finito válido o null si la celda está vacía o es texto.
 */
function parseNumericCell(rawValue) {
  if (rawValue === null || rawValue === undefined || rawValue === '') {
    return null;
  }
  if (typeof rawValue === 'number') {
    return Number.isFinite(rawValue) ? rawValue : null;
  }
  const normalizedText = String(rawValue).replace(/%/g, '').trim();
  if (!normalizedText) return null;
  const parsedNumber = Number(normalizedText);
  return Number.isFinite(parsedNumber) ? parsedNumber : null;
}

/**
 * Extrae una serie numérica horizontal desde una columna inicial hasta una final (1-based).
 * @param {Array<Array<*>>} sheetMatrix - Matriz de la hoja de Excel.
 * @param {number} rowNumber1Based - Fila en Excel (1-based).
 * @param {number} startCol1Based - Columna inicial de datos (ej. 2 = Col B, 3 = Col C).
 * @param {number} endCol1Based - Columna final de datos (1-based).
 * @returns {Array<number|null>} Arreglo numérico alineado con el eje temporal.
 */
function extractNumericRow(sheetMatrix, rowNumber1Based, startCol1Based, endCol1Based) {
  const extractedValues = [];
  for (let col = startCol1Based; col <= endCol1Based; col++) {
    extractedValues.push(parseNumericCell(getCell1Based(sheetMatrix, rowNumber1Based, col)));
  }
  return extractedValues;
}

/**
 * Construye las etiquetas combinadas del eje X trimestral en la hoja "Cuadro 1".
 * Regla de negocio: en las filas de años (fila 10 o fila 37), el año aparece solo
 * en la columna del primer trimestre (I) y queda vacío en II, III y IV; se arrastra
 * el año vigente y se combina con el trimestre romano (ej. "2005 - I").
 * @param {Array<Array<*>>} sheetMatrix - Matriz de Cuadro 1.
 * @param {number} yearRow1Based - Fila de años (10 o 37).
 * @param {number} quarterRow1Based - Fila de trimestres (11 o 38).
 * @param {number} startCol1Based - Columna inicial (3 = Columna C).
 * @param {number} endCol1Based - Última columna válida (1-based).
 * @returns {Array<string>} Etiquetas combinadas "AÑO - TRIMESTRE".
 */
function buildQuarterlyAxisLabels(sheetMatrix, yearRow1Based, quarterRow1Based, startCol1Based, endCol1Based) {
  let carriedYear = '';
  const combinedLabels = [];

  for (let col = startCol1Based; col <= endCol1Based; col++) {
    const rawYear = getCell1Based(sheetMatrix, yearRow1Based, col);
    const rawQuarter = getCell1Based(sheetMatrix, quarterRow1Based, col);

    if (rawYear !== null && rawYear !== undefined && String(rawYear).trim() !== '') {
      carriedYear = String(rawYear).trim();
    }

    const quarterText = rawQuarter !== null && rawQuarter !== undefined
      ? String(rawQuarter).trim()
      : '';

    if (!carriedYear && !quarterText) {
      combinedLabels.push('');
    } else {
      combinedLabels.push(quarterText ? `${carriedYear} - ${quarterText}` : carriedYear);
    }
  }
  return combinedLabels;
}

/**
 * Calcula los indicadores superiores trimestrales desde la hoja "Cuadro 1" (1-based):
 * - Último trimestre en fila 48 (Producto Interno Bruto).
 * - Promedio de los 3 trimestres iguales anteriores retrocediendo 4, 8 y 12 columnas
 *   en fila 48 (sin incluir el trimestre actual).
 * - Valores del último trimestre para las 6 tarjetas de la Sección 9 (filas 48, 42, 43, 44, 46, 47).
 * @param {Array<Array<*>>} cuadro1Matrix - Matriz de Cuadro 1.
 * @param {Array<string>} axisLabels - Etiquetas de periodos desde Columna C.
 * @param {number} lastCol1Based - Última columna con datos (1-based).
 * @returns {Object} Datos estructurados para las tarjetas superiores.
 */
function computeQuarterlyKpis(cuadro1Matrix, axisLabels, lastCol1Based) {
  const lastArrayIndex = lastCol1Based - 3;
  const lastQuarterLabel = axisLabels[lastArrayIndex] || 'Último trimestre';
  const lastQuarterValue = parseNumericCell(getCell1Based(cuadro1Matrix, 48, lastCol1Based));

  // Retroceder 4, 8 y 12 columnas equivale al mismo trimestre de 1, 2 y 3 años atrás
  const columnOffsets = [4, 8, 12];
  const prevQuarterItems = [];

  columnOffsets.forEach((offset) => {
    const targetCol = lastCol1Based - offset;
    if (targetCol >= 3) {
      const value = parseNumericCell(getCell1Based(cuadro1Matrix, 48, targetCol));
      const label = axisLabels[targetCol - 3] || `Columna ${targetCol}`;
      if (value !== null) {
        prevQuarterItems.push({ label, value });
      }
    }
  });

  const avgPrev3 = prevQuarterItems.length > 0
    ? prevQuarterItems.reduce((sum, item) => sum + item.value, 0) / prevQuarterItems.length
    : null;

  const quarterlyCardDefinitions = [
    { row: 48, label: 'Producto Interno Bruto', isPrincipal: true },
    { row: 42, label: 'Gasto de consumo final individual de los hogares', isPrincipal: false },
    { row: 43, label: 'Gasto de consumo final del gobierno general', isPrincipal: false },
    { row: 44, label: 'Formación bruta de capital', isPrincipal: false },
    { row: 46, label: 'Exportaciones', isPrincipal: false },
    { row: 47, label: 'Importaciones', isPrincipal: false }
  ];

  const stripCards = quarterlyCardDefinitions.map((def) => ({
    ...def,
    value: parseNumericCell(getCell1Based(cuadro1Matrix, def.row, lastCol1Based))
  }));

  return {
    lastQuarterLabel,
    lastQuarterValue,
    avgPrev3,
    prevQuarterItems,
    stripCards
  };
}

/**
 * Parsea el archivo data/entendiendo-el-pib.txt estructurado en 3 niveles:
 * # Nivel 1 (Tema), ## Nivel 2 (Subtema), ### Nivel 3 (Sub-subtema).
 * @param {string} rawText - Contenido del archivo de texto.
 * @returns {Array<Object>} Árbol jerárquico listo para renderizar.
 */
function parseUnderstandingText(rawText) {
  const lines = rawText.split(/\r?\n/);
  const topics = [];
  let currentTopic = null;
  let currentSubtopic = null;
  let currentSubSubtopic = null;

  lines.forEach((line) => {
    const trimmed = line.trim();
    if (!trimmed) return;

    if (trimmed.startsWith('### ')) {
      currentSubSubtopic = {
        title: trimmed.replace(/^###\s+/, ''),
        paragraphs: []
      };
      if (!currentSubtopic) {
        currentSubtopic = { title: 'General', subtopics: [] };
        if (!currentTopic) {
          currentTopic = { title: 'Entendiendo el PIB', subtopics: [] };
          topics.push(currentTopic);
        }
        currentTopic.subtopics.push(currentSubtopic);
      }
      currentSubtopic.subtopics.push(currentSubSubtopic);
    } else if (trimmed.startsWith('## ')) {
      currentSubtopic = {
        title: trimmed.replace(/^##\s+/, ''),
        subtopics: []
      };
      if (!currentTopic) {
        currentTopic = { title: 'Entendiendo el PIB', subtopics: [] };
        topics.push(currentTopic);
      }
      currentTopic.subtopics.push(currentSubtopic);
      currentSubSubtopic = null;
    } else if (trimmed.startsWith('# ')) {
      currentTopic = {
        title: trimmed.replace(/^#\s+/, ''),
        subtopics: []
      };
      topics.push(currentTopic);
      currentSubtopic = null;
      currentSubSubtopic = null;
    } else {
      if (currentSubSubtopic) {
        currentSubSubtopic.paragraphs.push(trimmed);
      } else if (currentSubtopic) {
        currentSubtopic.paragraphs = currentSubtopic.paragraphs || [];
        currentSubtopic.paragraphs.push(trimmed);
      } else if (currentTopic) {
        currentTopic.paragraphs = currentTopic.paragraphs || [];
        currentTopic.paragraphs.push(trimmed);
      }
    }
  });

  return topics;
}

/**
 * Parsea el archivo data/comentarios-pib.txt.
 * Cada sección inicia con [Nombre exacto de la gráfica] y solo almacena
 * comentarios cuyo contenido posterior no esté vacío.
 * @param {string} rawText - Texto plano del archivo de comentarios.
 * @returns {Object<string, string>} Diccionario clave -> comentario.
 */
function parseChartComments(rawText) {
  const commentsMap = {};
  const lines = rawText.split(/\r?\n/);
  let activeChartKey = null;
  const lineBuffer = [];

  const commitCurrentBlock = () => {
    if (activeChartKey) {
      const commentContent = lineBuffer.join('\n').trim();
      if (commentContent.length > 0) {
        commentsMap[activeChartKey] = commentContent;
      }
    }
    lineBuffer.length = 0;
  };

  lines.forEach((line) => {
    const trimmed = line.trim();
    const bracketMatch = trimmed.match(/^\[(.+)\]$/);
    if (bracketMatch) {
      commitCurrentBlock();
      activeChartKey = bracketMatch[1].trim();
    } else if (activeChartKey !== null) {
      lineBuffer.push(line);
    }
  });
  commitCurrentBlock();

  return commentsMap;
}

/**
 * Carga y estructura todo el conjunto de datos macroeconómicos desde data/.
 * @param {Object} dataPaths - Rutas configuradas en window.PORTAL_CONFIG.dataPaths.
 * @returns {Promise<Object>} Objeto completo con series anuales, trimestrales y textos.
 */
async function loadMacroeconomicDataset(dataPaths) {
  const fetchOptions = { cache: 'no-store' };
  const [excelResponse, understandingResponse, commentsResponse] = await Promise.all([
    fetch(dataPaths.excel, fetchOptions),
    fetch(dataPaths.understandingText, fetchOptions),
    fetch(dataPaths.commentsText, fetchOptions)
  ]);

  if (!excelResponse.ok) {
    throw new Error(`No fue posible leer ${dataPaths.excel} (HTTP ${excelResponse.status}).`);
  }

  const excelBuffer = await excelResponse.arrayBuffer();
  const workbook = XLSX.read(excelBuffer, { type: 'array' });

  const cuadro1Sheet = workbook.Sheets['Cuadro 1'];
  const anualSheet = workbook.Sheets['PIB_Real_Gasto_Anual'];
  if (!cuadro1Sheet || !anualSheet) {
    throw new Error('El libro Excel debe contener las hojas "Cuadro 1" y "PIB_Real_Gasto_Anual".');
  }

  // Lectura cruda con header: 1 para conservar exactamente los índices de fila de Excel
  const cuadro1Matrix = XLSX.utils.sheet_to_json(cuadro1Sheet, { header: 1, defval: null, raw: true });
  const anualMatrix = XLSX.utils.sheet_to_json(anualSheet, { header: 1, defval: null, raw: true });

  // 3.1. Periodo de referencia (Cuadro 1, Fila 8, Col A) y fecha actualización (Fila 28, Col A)
  const referencePeriod = String(getCell1Based(cuadro1Matrix, 8, 1) || 'Periodo no disponible').trim();
  const publicationDate = String(getCell1Based(cuadro1Matrix, 28, 1) || 'Fecha no disponible').trim();

  // Detección de la última columna con datos en Cuadro 1 (Fila 13 desde Columna C = 3)
  const row13 = getRow1Based(cuadro1Matrix, 13);
  let lastQuarterlyCol = 3;
  for (let col = row13.length; col >= 3; col--) {
    if (parseNumericCell(getCell1Based(cuadro1Matrix, 13, col)) !== null) {
      lastQuarterlyCol = col;
      break;
    }
  }

  // Ejes X trimestrales (8.1): Fila 10 (año) y Fila 11 (trimestre) desde Columna C (col = 3)
  const quarterlyCopLabels = buildQuarterlyAxisLabels(cuadro1Matrix, 10, 11, 3, lastQuarterlyCol);
  const quarterlyGrowthLabels = buildQuarterlyAxisLabels(cuadro1Matrix, 37, 38, 3, lastQuarterlyCol);
  const quarterlyKpis = computeQuarterlyKpis(cuadro1Matrix, quarterlyGrowthLabels, lastQuarterlyCol);

  /**
   * Extrae un rango de series de Cuadro 1 donde Columna A = código y Columna B = concepto,
   * iniciando los valores numéricos en Columna C (col = 3).
   */
  const extractCuadro1SeriesRange = (startRow, endRow) => {
    const result = [];
    for (let r = startRow; r <= endRow; r++) {
      const codeRaw = String(getCell1Based(cuadro1Matrix, r, 1) ?? '').trim();
      const conceptRaw = String(getCell1Based(cuadro1Matrix, r, 2) ?? '').trim();
      const label = codeRaw && conceptRaw
        ? `${codeRaw} - ${conceptRaw}`
        : (conceptRaw || codeRaw || `Fila ${r}`);

      result.push({
        id: `c1-r${r}`,
        code: codeRaw,
        label,
        values: extractNumericRow(cuadro1Matrix, r, 3, lastQuarterlyCol)
      });
    }
    return result;
  };

  // ============================================================================
  // PROCESAMIENTO DE LA HOJA "PIB_Real_Gasto_Anual" (1-based):
  // - Fila 1: en blanco.
  // - Fila 3 (desde Columna B = 2): Años (2005 .. 2026).
  // - Fila 4 (desde Columna B = 2): Presidentes.
  // - Columna A (col = 1): Etiqueta completa de cada serie.
  // - Columnas B en adelante (col >= 2): Valores numéricos anuales.
  // ============================================================================
  const yearRow3 = getRow1Based(anualMatrix, 3);
  let lastAnnualCol = 2;
  for (let col = yearRow3.length; col >= 2; col--) {
    const yearNum = parseNumericCell(getCell1Based(anualMatrix, 3, col));
    if (yearNum !== null && yearNum >= 1900 && yearNum <= 2100) {
      lastAnnualCol = col;
      break;
    }
  }

  const annualYears = [];
  const annualPresidents = [];
  for (let col = 2; col <= lastAnnualCol; col++) {
    annualYears.push(String(getCell1Based(anualMatrix, 3, col) ?? '').trim());
    annualPresidents.push(String(getCell1Based(anualMatrix, 4, col) ?? '').trim());
  }

  /**
   * Extrae un bloque de series anuales de PIB_Real_Gasto_Anual:
   * - Toma el nombre de la serie EXCLUSIVAMENTE de Columna A (col = 1).
   * - Extrae los valores numéricos desde Columna B (col = 2) hasta lastAnnualCol.
   * - Si multiplyBy100 es true, convierte decimales (0.019) a porcentaje (1.9).
   */
  const extractAnnualSeriesRange = (startRow, endRow, multiplyBy100 = false) => {
    const seriesList = [];
    for (let r = startRow; r <= endRow; r++) {
      const labelCell = getCell1Based(anualMatrix, r, 1);
      const label = labelCell !== null && labelCell !== undefined
        ? String(labelCell).replace(/\s+/g, ' ').trim()
        : `Fila ${r}`;

      const rawValues = extractNumericRow(anualMatrix, r, 2, lastAnnualCol);
      const scaledValues = multiplyBy100
        ? rawValues.map((v) => (v !== null ? Number((v * 100).toFixed(4)) : null))
        : rawValues;

      seriesList.push({
        id: `an-r${r}`,
        row: r,
        label,
        values: scaledValues
      });
    }
    return seriesList;
  };

  const understandingText = understandingResponse.ok ? await understandingResponse.text() : '';
  const commentsText = commentsResponse.ok ? await commentsResponse.text() : '';

  return {
    referencePeriod,
    publicationDate,
    quarterlyKpis,
    annual: {
      years: annualYears,
      presidents: annualPresidents,
      // 7.1: Fila 5 = PIB Real Miles de Millones COP; Fila 6 = Crecimiento YoY decimal * 100 (2 decimales)
      pibRealBars: extractNumericRow(anualMatrix, 5, 2, lastAnnualCol),
      growthLinePct: extractNumericRow(anualMatrix, 6, 2, lastAnnualCol).map((v) =>
        v !== null ? Number((v * 100).toFixed(2)) : null
      ),
      // 7.2: Clasificación Cuentas Nacionales (filas 12-20, 26-33, 38-46)
      sec72_cop: extractAnnualSeriesRange(12, 20, false),
      sec72_weightPct: extractAnnualSeriesRange(26, 33, true),
      sec72_varPct: extractAnnualSeriesRange(38, 46, true),
      // 7.3: Consumo final de los hogares por finalidad (filas 53-65, 71-82)
      sec73_cop: extractAnnualSeriesRange(53, 65, false),
      sec73_weightPct: extractAnnualSeriesRange(71, 82, true),
      // 7.4: Consumo final de los hogares por durabilidad (filas 86-90, 95-98)
      sec74_cop: extractAnnualSeriesRange(86, 90, false),
      sec74_weightPct: extractAnnualSeriesRange(95, 98, true),
      // 7.5: Formación bruta de capital fijo - Tipo de activo (filas 107-111, 115-119)
      sec75_cop: extractAnnualSeriesRange(107, 111, false),
      sec75_weightPct: extractAnnualSeriesRange(115, 119, true),
      // 7.6: Comercio exterior - Bienes y servicios (filas 125-130)
      sec76_cop: extractAnnualSeriesRange(125, 130, false)
    },
    quarterly: {
      copLabels: quarterlyCopLabels,
      growthLabels: quarterlyGrowthLabels,
      // 8.2: PIB trimestral Miles de Millones COP (filas 13-21)
      copSeries: extractCuadro1SeriesRange(13, 21),
      // 8.3: PIB trimestral tasa de crecimiento anual % (filas 40-48)
      growthSeries: extractCuadro1SeriesRange(40, 48)
    },
    understandingTopics: parseUnderstandingText(understandingText),
    chartComments: parseChartComments(commentsText)
  };
}