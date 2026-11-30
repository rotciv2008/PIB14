/* ============================================================================
   js/app.js
   Controlador principal del Portal Macroeconómico Colombia:
   - Inicializa el menú lateral jerárquico escalable.
   - Renderiza el panel superior compacto (1 col x 2 filas a la izquierda y
     3 cols x 2 filas a la derecha) y lo oculta automáticamente al deslizar
     hacia abajo para dar máxima amplitud a las gráficas.
   - Gestiona "Entendiendo el PIB", secciones anuales (7.1 a 7.6) y la
     sección trimestral consolidada (8.2 y 8.3).
   - Preserva siempre los checkboxes seleccionados al mover el deslizador.
   ============================================================================ */

document.addEventListener('DOMContentLoaded', async () => {
  const appState = {
    dataset: null,
    activeSectionId: window.PORTAL_CONFIG.defaultSectionId,
    activeCharts: [],
    rangeStartIdx: 0,
    selectedSeriesBySection: {},
    kpiManuallyPinned: null
  };

  const navContainer = document.getElementById('moduleNavigation');
  const workspaceEl = document.getElementById('workspaceContent');
  const kpiPanelEl = document.getElementById('kpiSummaryPanel');
  const toggleKpiBtn = document.getElementById('toggleKpiPanelBtn');

  /**
   * Destruye todas las instancias activas de Chart.js antes de redibujar.
   */
  function destroyRenderedCharts() {
    appState.activeCharts.forEach((chart) => chart.destroy());
    appState.activeCharts = [];
  }

  /**
   * Configura el ocultamiento automático del panel superior de tarjetas al
   * desplazarse hacia abajo, además del botón manual de alternancia.
   */
  function setupKpiAutoHideOnScroll() {
    const setPanelVisibility = (visible) => {
      kpiPanelEl.classList.toggle('is-hidden-on-scroll', !visible);
      toggleKpiBtn.setAttribute('aria-expanded', String(visible));
      toggleKpiBtn.textContent = visible ? 'Ocultar tarjetas ▲' : 'Mostrar tarjetas ▼';
    };

    toggleKpiBtn.addEventListener('click', () => {
      const currentlyVisible = !kpiPanelEl.classList.contains('is-hidden-on-scroll');
      appState.kpiManuallyPinned = !currentlyVisible;
      setPanelVisibility(!currentlyVisible);
    });

    window.addEventListener(
      'scroll',
      () => {
        if (appState.kpiManuallyPinned !== null) return;
        const shouldShow = window.scrollY < 45;
        setPanelVisibility(shouldShow);
      },
      { passive: true }
    );
  }

  /**
   * Inicializa o recupera el conjunto de series seleccionadas de una sección.
   * Al mover el deslizador temporal se lee este mismo Set guardado en memoria,
   * garantizando que nunca se deseleccione ningún checkbox marcado por el usuario.
   * @param {Array<Object>} seriesList - Lista de series disponibles.
   * @param {string} sectionKey - Identificador único de sección.
   * @param {'all'|'annual-defaults'|'quarterly-b1b'} defaultMode - Regla inicial.
   * @returns {Set<string>} Conjunto de IDs seleccionados.
   */
  function getOrInitSelectedSeries(seriesList, sectionKey, defaultMode = 'all') {
    if (!appState.selectedSeriesBySection[sectionKey]) {
      const selected = new Set();

      seriesList.forEach((serie) => {
        const normalizedText = (serie.code || serie.label || '').toUpperCase().replace(/\./g, '');
        if (defaultMode === 'all') {
          selected.add(serie.id);
        } else if (defaultMode === 'annual-defaults') {
          const defaultCodes = ['P3', 'P5', 'P7', 'P8', 'B1B'];
          const matches = defaultCodes.some((code) =>
            new RegExp(`(^|[^A-Z0-9])${code}([^A-Z0-9]|$)`).test(normalizedText)
          );
          if (matches) selected.add(serie.id);
        } else if (defaultMode === 'quarterly-b1b') {
          if (
            normalizedText.includes('B1B') ||
            normalizedText.includes('PRODUCTO INTERNO BRUTO')
          ) {
            selected.add(serie.id);
          }
        }
      });

      if (selected.size === 0 && seriesList.length > 0) {
        selected.add(seriesList[0].id);
      }
      appState.selectedSeriesBySection[sectionKey] = selected;
    }
    return appState.selectedSeriesBySection[sectionKey];
  }

  /**
   * Renderiza las fechas de referencia de Cuadro 1 (filas 8 y 28) y el bloque
   * superior compacto de tarjetas trimestrales (Secciones 3 y 9).
   * @param {Object} dataset - Dataset cargado por data-loader.js.
   */
  function renderFixedHeaderAndKpis(dataset) {
    document.getElementById('referencePeriodBadge').textContent =
      `Periodo: ${dataset.referencePeriod}`;
    document.getElementById('publicationDateBadge').textContent =
      dataset.publicationDate;

    const { lastQuarterLabel, lastQuarterValue, avgPrev3, prevQuarterItems, stripCards } =
      dataset.quarterlyKpis;

    // Caja superior izquierda: PIB Tasas de crecimiento anual serie original (último trimestre)
    const leftBox = document.getElementById('lastQuarterKpiBox');
    const leftTitle = document.getElementById('lastQuarterKpiTitle');
    const leftVal = document.getElementById('lastQuarterKpiValue');
    const leftSub = document.getElementById('lastQuarterKpiSub');

    leftTitle.textContent = `PIB Tasas de crecimiento anual serie original (${lastQuarterLabel})`;
    leftVal.textContent = lastQuarterValue !== null ? `${formatNumberEs(lastQuarterValue, 2)}%` : 'N/D';

    leftBox.classList.remove('positive', 'negative', 'neutral');
    if (lastQuarterValue !== null && avgPrev3 !== null) {
      if (lastQuarterValue < avgPrev3) {
        leftBox.classList.add('negative');
        leftSub.textContent = `Menor al promedio 3 trimestres iguales (${formatNumberEs(avgPrev3, 2)}%)`;
      } else {
        leftBox.classList.add('positive');
        leftSub.textContent = `Mayor o igual al promedio 3 trimestres iguales (${formatNumberEs(avgPrev3, 2)}%)`;
      }
    } else {
      leftBox.classList.add('neutral');
      leftSub.textContent = 'Sin datos suficientes para comparar';
    }

    // Caja inferior izquierda: Promedio últimos 3 trimestres iguales
    const rightVal = document.getElementById('avgPrev3QuartersKpiValue');
    const rightSub = document.getElementById('avgPrev3QuartersKpiSub');
    rightVal.textContent = avgPrev3 !== null ? `${formatNumberEs(avgPrev3, 2)}%` : 'N/D';
    rightSub.textContent =
      prevQuarterItems.length > 0
        ? `Promediados: ${prevQuarterItems.map((item) => item.label).join(', ')}`
        : 'Sin trimestres previos';

    // Grilla derecha (3 columnas x 2 filas): 6 tarjetas trimestrales compactas
    const stripContainer = document.getElementById('quarterlyStrip');
    stripContainer.innerHTML = '';

    stripCards.forEach((card) => {
      const cardEl = document.createElement('div');
      const val = card.value;
      const colorStateClass = val !== null && val < 0 ? 'is-negative' : 'is-positive';
      cardEl.className = `q-mini-card ${colorStateClass} ${card.isPrincipal ? 'principal' : ''}`;

      const labelDiv = document.createElement('div');
      labelDiv.className = 'q-mini-label';
      labelDiv.title = `${card.label} — Tasa de crecimiento anual %`;
      labelDiv.textContent = card.label;

      const valueDiv = document.createElement('div');
      valueDiv.className = 'q-mini-val';
      valueDiv.textContent = val !== null ? `${formatNumberEs(val, 2)}%` : 'N/D';

      cardEl.appendChild(labelDiv);
      cardEl.appendChild(valueDiv);
      stripContainer.appendChild(cardEl);
    });
  }

  /**
   * Construye el menú lateral izquierdo con la jerarquía solicitada:
   * PIB (desplegable) -> Entendiendo el PIB, PIB Real Gasto (7.1 + 7.2..7.6) y PIB REAL Trimestral.
   */
  function renderSidebarNavigation() {
    navContainer.innerHTML = '';

    window.PORTAL_SIDEBAR_MODULES.forEach((modGroup) => {
      const groupHeading = document.createElement('div');
      groupHeading.className = 'module-group-title';
      groupHeading.textContent = modGroup.groupLabel;
      navContainer.appendChild(groupHeading);

      const toggleBtn = document.createElement('button');
      toggleBtn.type = 'button';
      toggleBtn.className = 'group-toggle-btn';
      toggleBtn.setAttribute('aria-expanded', String(modGroup.defaultExpanded));
      toggleBtn.innerHTML = `<span>${modGroup.title}</span><span>${modGroup.defaultExpanded ? '▾' : '▸'}</span>`;

      const subList = document.createElement('div');
      subList.className = `subnav-list ${modGroup.defaultExpanded ? '' : 'collapsed'}`;

      toggleBtn.addEventListener('click', () => {
        const isCollapsed = subList.classList.toggle('collapsed');
        toggleBtn.setAttribute('aria-expanded', String(!isCollapsed));
        toggleBtn.lastElementChild.textContent = isCollapsed ? '▸' : '▾';
      });

      modGroup.items.forEach((item) => {
        const itemBtn = document.createElement('button');
        itemBtn.type = 'button';
        itemBtn.className = `nav-item-btn ${item.isParentLink ? 'nav-item-parent' : ''} ${
          item.id === appState.activeSectionId ? 'active' : ''
        }`;
        itemBtn.dataset.sectionId = item.id;
        itemBtn.textContent = item.label;
        itemBtn.addEventListener('click', () => {
          appState.activeSectionId = item.id;
          appState.rangeStartIdx = 0;
          syncActiveNavButtons(item.id);
          renderActiveSection();
        });
        subList.appendChild(itemBtn);

        if (Array.isArray(item.children) && item.children.length > 0) {
          const childrenWrapper = document.createElement('div');
          childrenWrapper.className = 'nested-subgroup-items';

          item.children.forEach((child) => {
            const childBtn = document.createElement('button');
            childBtn.type = 'button';
            childBtn.className = `nav-item-btn ${child.id === appState.activeSectionId ? 'active' : ''}`;
            childBtn.dataset.sectionId = child.id;
            childBtn.textContent = child.label;
            childBtn.addEventListener('click', () => {
              const nextSection = child.targetSectionId || child.id;
              const changedSection = appState.activeSectionId !== nextSection;
              appState.activeSectionId = nextSection;
              if (changedSection) {
                appState.rangeStartIdx = 0;
                renderActiveSection();
              }
              syncActiveNavButtons(child.id);
              if (child.scrollTargetId) {
                const targetEl = document.getElementById(child.scrollTargetId);
                if (targetEl) targetEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
              }
            });
            childrenWrapper.appendChild(childBtn);
          });

          subList.appendChild(childrenWrapper);
        }
      });

      navContainer.appendChild(toggleBtn);
      navContainer.appendChild(subList);
    });
  }

  function syncActiveNavButtons(clickedId) {
    document.querySelectorAll('.nav-item-btn').forEach((btn) => {
      btn.classList.toggle(
        'active',
        btn.dataset.sectionId === (clickedId || appState.activeSectionId)
      );
    });
  }

  /**
   * Renderiza la pestaña conceptual "Entendiendo el PIB" con los 3 niveles
   * jerárquicos leídos desde data/entendiendo-el-pib.txt.
   */
  function renderUnderstandingView() {
    const container = document.createElement('div');
    container.className = 'understanding-container';

    const mainTitle = document.createElement('h2');
    mainTitle.className = 'level-1-heading';
    mainTitle.textContent = 'Entendiendo el PIB';
    container.appendChild(mainTitle);

    if (!appState.dataset.understandingTopics.length) {
      const fallback = document.createElement('p');
      fallback.className = 'level-body-text';
      fallback.textContent = 'No se encontró contenido en data/entendiendo-el-pib.txt.';
      container.appendChild(fallback);
      return container;
    }

    appState.dataset.understandingTopics.forEach((topic) => {
      const level1Block = document.createElement('section');
      level1Block.className = 'level-1-block';

      const h1 = document.createElement('h2');
      h1.className = 'level-1-heading';
      h1.textContent = topic.title;
      level1Block.appendChild(h1);

      (topic.paragraphs || []).forEach((text) => {
        const p = document.createElement('p');
        p.className = 'level-body-text';
        p.textContent = text;
        level1Block.appendChild(p);
      });

      topic.subtopics.forEach((sub) => {
        const h2 = document.createElement('h3');
        h2.className = 'level-2-heading';
        h2.textContent = sub.title;
        level1Block.appendChild(h2);

        (sub.paragraphs || []).forEach((text) => {
          const p = document.createElement('p');
          p.className = 'level-body-text';
          p.textContent = text;
          level1Block.appendChild(p);
        });

        sub.subtopics.forEach((subSub) => {
          const h3 = document.createElement('h4');
          h3.className = 'level-3-heading';
          h3.textContent = subSub.title;
          level1Block.appendChild(h3);

          subSub.paragraphs.forEach((text) => {
            const p = document.createElement('p');
            p.className = 'level-body-text';
            p.textContent = text;
            level1Block.appendChild(p);
          });
        });
      });

      container.appendChild(level1Block);
    });

    return container;
  }

  /**
   * Crea el panel de controles de una sección con un único deslizador temporal
   * y los checkboxes de selección de series (preservando siempre su estado).
   */
  function createTimeAndSeriesControls({
    axisLabels,
    selectableItems,
    selectedSet,
    onRangeChange,
    onSelectionChange
  }) {
    const panel = document.createElement('div');
    panel.className = 'controls-panel';

    const maxStartIdx = Math.max(0, axisLabels.length - 2);
    if (appState.rangeStartIdx > maxStartIdx) {
      appState.rangeStartIdx = 0;
    }

    const sliderRow = document.createElement('div');
    sliderRow.className = 'slider-row';

    const sliderLabel = document.createElement('label');
    sliderLabel.htmlFor = 'singleTimeSlider';
    sliderLabel.textContent = 'Rango temporal (desde):';

    const slider = document.createElement('input');
    slider.type = 'range';
    slider.id = 'singleTimeSlider';
    slider.min = '0';
    slider.max = String(maxStartIdx);
    slider.value = String(appState.rangeStartIdx);

    const readout = document.createElement('span');
    readout.className = 'slider-range-readout';
    const updateReadout = (idx) => {
      const startLabel = axisLabels[idx] || '';
      const endLabel = axisLabels[axisLabels.length - 1] || '';
      readout.textContent = `${startLabel} → ${endLabel}`;
    };
    updateReadout(appState.rangeStartIdx);

    slider.addEventListener('input', () => {
      appState.rangeStartIdx = Number(slider.value);
      updateReadout(appState.rangeStartIdx);
      onRangeChange(appState.rangeStartIdx);
    });

    sliderRow.appendChild(sliderLabel);
    sliderRow.appendChild(slider);
    sliderRow.appendChild(readout);
    panel.appendChild(sliderRow);

    if (selectableItems && selectableItems.length > 0) {
      const checkboxGrid = document.createElement('div');
      checkboxGrid.className = 'checkbox-grid';

      selectableItems.forEach((item) => {
        const label = document.createElement('label');
        label.className = 'series-checkbox-item';

        const checkbox = document.createElement('input');
        checkbox.type = 'checkbox';
        checkbox.checked = selectedSet.has(item.id);

        checkbox.addEventListener('change', () => {
          if (checkbox.checked) {
            selectedSet.add(item.id);
          } else {
            selectedSet.delete(item.id);
          }
          onSelectionChange(selectedSet);
        });

        const textSpan = document.createElement('span');
        textSpan.textContent = item.label;

        label.appendChild(checkbox);
        label.appendChild(textSpan);
        checkboxGrid.appendChild(label);
      });

      panel.appendChild(checkboxGrid);
    }

    return panel;
  }

  function sliceFromStart(list, startIdx) {
    return list.slice(startIdx);
  }

  /**
   * Renderiza la página activa correspondiente a la sección seleccionada.
   */
  function renderActiveSection() {
    destroyRenderedCharts();
    workspaceEl.innerHTML = '';

    const sectionId = appState.activeSectionId;
    const { annual, quarterly, chartComments } = appState.dataset;

    if (sectionId === 'entendiendo-pib') {
      workspaceEl.appendChild(renderUnderstandingView());
      return;
    }

    // 7.1 Sección General — PIB Real Anual (enfoque Gasto)
    if (sectionId === 'sec-7-1') {
      const headerCard = document.createElement('div');
      headerCard.className = 'section-header-card';
      headerCard.innerHTML = `
        <h2>PIB Real Anual - Gasto</h2>
        <p class="level-body-text">Sección General · Eje X con año (fila 3) y presidente (fila 4)</p>
      `;
      workspaceEl.appendChild(headerCard);

      const selectedSet = getOrInitSelectedSeries(
        [
          { id: 'pib-bars', label: 'PIB Real (Barras azules · Miles de Millones COP)' },
          { id: 'pib-line', label: 'Crecimiento PIB Real (Línea roja · %)' }
        ],
        '7.1',
        'all'
      );

      const combinedAxisLabels = annual.years.map((year, idx) =>
        annual.presidents[idx] ? `${year} - ${annual.presidents[idx]}` : year
      );

      const chartsStack = document.createElement('div');
      chartsStack.className = 'charts-stack';

      const { container, canvas } = createChartCardShell({
        title: 'PIB Real Anual - Gasto',
        commentKey: 'PIB Real Anual - Gasto',
        commentsMap: chartComments
      });
      chartsStack.appendChild(container);

      const redraw71 = (startIdx) => {
        destroyRenderedCharts();
        appState.activeCharts[0] = renderCombinedAnnualGdpChart(canvas, {
          labels: sliceFromStart(combinedAxisLabels, startIdx),
          barsData: sliceFromStart(annual.pibRealBars, startIdx),
          lineData: sliceFromStart(annual.growthLinePct, startIdx),
          showBars: selectedSet.has('pib-bars'),
          showLine: selectedSet.has('pib-line')
        });
      };

      const controls = createTimeAndSeriesControls({
        axisLabels: combinedAxisLabels,
        selectableItems: [
          { id: 'pib-bars', label: 'PIB Real (Barras azules)' },
          { id: 'pib-line', label: 'Crecimiento % (Línea roja)' }
        ],
        selectedSet,
        onRangeChange: (idx) => redraw71(idx),
        onSelectionChange: () => redraw71(appState.rangeStartIdx)
      });

      workspaceEl.appendChild(controls);
      workspaceEl.appendChild(chartsStack);
      redraw71(appState.rangeStartIdx);
      return;
    }

    // 7.2 a 7.6 Secciones anuales (gráficas apiladas una debajo de otra, sin etiquetas)
    const annualSectionDefinitions = {
      'sec-7-2': {
        key: '7.2',
        title: 'PIB REAL enfoque GASTO - Clasificación Cuentas Nacionales',
        subtitle: '',
        defaultMode: 'annual-defaults',
        masterSeriesList: annual.sec72_cop,
        charts: [
          {
            title: 'PIB Real - Gasto - COP$ Clasificación Cuentas Nacionales',
            commentKey: 'PIB Real - Gasto - Peso Valor COP$ Clasificación Cuentas Nacionales',
            yAxisTitle: 'Miles de Millones COP',
            isPercentage: false,
            seriesSource: annual.sec72_cop
          },
          {
            title: 'PIB Real - Gasto - Peso % Clasificación Cuentas Nacionales',
            commentKey: 'PIB Real - Gasto - Peso % Clasificación Cuentas Nacionales',
            yAxisTitle: 'Peso (%)',
            isPercentage: true,
            seriesSource: annual.sec72_weightPct
          },
          {
            title: 'PIB Real - Gasto - Variación Anual Clasificación Cuentas Nacionales',
            commentKey: 'PIB Real - Gasto - Variación Anual Clasificación Cuentas Nacionales',
            yAxisTitle: 'Variación anual (%)',
            isPercentage: true,
            seriesSource: annual.sec72_varPct
          }
        ]
      },
      'sec-7-3': {
        key: '7.3',
        title: 'PIB Gasto Anual de consumo final de los hogares por finalidad',
        subtitle: '12 divisiones',
        defaultMode: 'all',
        masterSeriesList: annual.sec73_cop,
        charts: [
          {
            title: 'PIB Real -Gasto -COP$ consumo final de los hogares por finalidad. Miles de Millones. Datos originales',
            commentKey: 'Gasto ANUAL de consumo final de los hogares por finalidad - Miles de Millones COP',
            yAxisTitle: 'Miles de Millones COP',
            isPercentage: false,
            seriesSource: annual.sec73_cop
          },
          {
            title: 'PIB Real -Gasto -Peso% consumo final de los hogares por Finalidad. Peso % (Datos originales)',
            commentKey: 'Gasto ANUAL de consumo final de los hogares por finalidad - Peso %',
            yAxisTitle: 'Peso (%)',
            isPercentage: true,
            seriesSource: annual.sec73_weightPct
          }
        ]
      },
      'sec-7-4': {
        key: '7.4',
        title: 'PIB Gasto Anual de consumo final de los hogares por Durabilidad',
        subtitle: '',
        defaultMode: 'all',
        masterSeriesList: annual.sec74_cop,
        charts: [
          {
            title: 'PIB Gasto Anual de consumo final de los hogares por Durabilidad COP$ — Datos originales',
            commentKey: 'Gasto de consumo final de los hogares por durabilidad - Miles de Millones COP',
            yAxisTitle: 'Miles de Millones COP',
            isPercentage: false,
            seriesSource: annual.sec74_cop
          },
          {
            title: 'PIB Gasto Anual de consumo final de los hogares por Durabilidad Peso %',
            commentKey: 'Gasto de consumo final de los hogares por durabilidad - Peso %',
            yAxisTitle: 'Peso (%)',
            isPercentage: true,
            seriesSource: annual.sec74_weightPct
          }
        ]
      },
      'sec-7-5': {
        key: '7.5',
        title: 'PIB Anual Formación bruta de capital fijo - Tipo de activo (Datos originales)',
        subtitle: '',
        defaultMode: 'all',
        masterSeriesList: annual.sec75_cop,
        charts: [
          {
            title: '7.5.1. Subsección 5.1 — Miles de Millones COP',
            commentKey: 'Formación bruta de capital fijo - Tipo de activo - Miles de Millones COP',
            yAxisTitle: 'Miles de Millones COP',
            isPercentage: false,
            seriesSource: annual.sec75_cop
          },
          {
            title: '7.5.2. Subsección 5.2 — Peso %',
            commentKey: 'Formación bruta de capital fijo - Tipo de activo - Peso %',
            yAxisTitle: 'Peso (%)',
            isPercentage: true,
            seriesSource: annual.sec75_weightPct
          }
        ]
      },
      'sec-7-6': {
        key: '7.6',
        title: 'PIB REAL Anual - Gasto - Comercio exterior - Bienes y servicios (Datos originales)',
        subtitle: '',
        defaultMode: 'all',
        masterSeriesList: annual.sec76_cop,
        charts: [
          {
            title: 'PIB REAL Anual - Gasto - Comercio exterior - Bienes y servicios COP$',
            commentKey: 'Comercio exterior - Bienes y servicios - Miles de Millones COP',
            yAxisTitle: 'Miles de Millones COP',
            isPercentage: false,
            seriesSource: annual.sec76_cop
          }
        ]
      }
    };

    if (annualSectionDefinitions[sectionId]) {
      const cfg = annualSectionDefinitions[sectionId];
      const headerCard = document.createElement('div');
      headerCard.className = 'section-header-card';
      headerCard.innerHTML = `
        <h2>${cfg.title}</h2>
        ${cfg.subtitle ? `<span class="section-subtitle-badge">${cfg.subtitle}</span>` : ''}
      `;
      workspaceEl.appendChild(headerCard);

      const selectedSet = getOrInitSelectedSeries(
        cfg.masterSeriesList,
        cfg.key,
        cfg.defaultMode
      );

      const chartsStack = document.createElement('div');
      chartsStack.className = 'charts-stack';
      const chartContainers = [];

      cfg.charts.forEach((cCfg) => {
        const { container, canvas } = createChartCardShell({
          title: cCfg.title,
          commentKey: cCfg.commentKey,
          commentsMap: chartComments
        });
        chartsStack.appendChild(container);
        chartContainers.push({ canvas, cCfg });
      });

      const redrawAnnualSection = (startIdx) => {
        destroyRenderedCharts();
        const slicedYears = sliceFromStart(annual.years, startIdx);

        chartContainers.forEach(({ canvas, cCfg }, index) => {
          const filteredSeries = cCfg.seriesSource
            .filter((s, sIdx) => {
              const masterId = cfg.masterSeriesList[sIdx] ? cfg.masterSeriesList[sIdx].id : s.id;
              return selectedSet.has(masterId);
            })
            .map((s) => ({
              label: s.label,
              values: sliceFromStart(s.values, startIdx)
            }));

          appState.activeCharts[index] = renderMultiLineChart(canvas, {
            labels: slicedYears,
            seriesList: filteredSeries,
            yAxisTitle: cCfg.yAxisTitle,
            isPercentage: cCfg.isPercentage,
            showAllLabels: false,
            showLastQuarterLabelOnly: false,
            isQuarterlyCleanGrid: false
          });
        });
      };

      const controls = createTimeAndSeriesControls({
        axisLabels: annual.years,
        selectableItems: cfg.masterSeriesList,
        selectedSet,
        onRangeChange: (idx) => redrawAnnualSection(idx),
        onSelectionChange: () => redrawAnnualSection(appState.rangeStartIdx)
      });

      workspaceEl.appendChild(controls);
      workspaceEl.appendChild(chartsStack);
      redrawAnnualSection(appState.rangeStartIdx);
      return;
    }

    // 8. Bloque 2: PIB Real enfoque GASTO Serie Trimestral (Cuadro 1)
    if (sectionId === 'sec-8-trimestral') {
      const selectedSet = getOrInitSelectedSeries(
        quarterly.copSeries,
        'sec-8-trimestral',
        'quarterly-b1b'
      );

      const headerCard = document.createElement('div');
      headerCard.className = 'section-header-card';
      headerCard.innerHTML = `
        <h2>PIB Real enfoque GASTO Serie Trimestral</h2>
        <p class="level-body-text">Cuadro 1 · PIB REAL trimestral en miles de millones de pesos y tasa de crecimiento anual %</p>
      `;
      workspaceEl.appendChild(headerCard);

      const chartsStack = document.createElement('div');
      chartsStack.className = 'charts-stack';

      const shell82 = createChartCardShell({
        id: 'card-8-2',
        title: 'PIB trimestral en miles de millones de pesos (datos originales)',
        commentKey: 'PIB trimestral - Miles de Millones COP',
        commentsMap: chartComments
      });

      const shell83 = createChartCardShell({
        id: 'card-8-3',
        title: 'PIB trimestral en % (datos originales)',
        commentKey: 'Tasa de crecimiento anual del PIB trimestral (%)',
        commentsMap: chartComments
      });

      chartsStack.appendChild(shell82.container);
      chartsStack.appendChild(shell83.container);

      const redrawQuarterlySection = (startIdx) => {
        destroyRenderedCharts();

        const slicedCopLabels = sliceFromStart(quarterly.copLabels, startIdx);
        const filteredCopSeries = quarterly.copSeries
          .filter((s) => selectedSet.has(s.id))
          .map((s) => ({
            label: s.label,
            values: sliceFromStart(s.values, startIdx)
          }));

        appState.activeCharts[0] = renderMultiLineChart(shell82.canvas, {
          labels: slicedCopLabels,
          seriesList: filteredCopSeries,
          yAxisTitle: 'Miles de Millones COP',
          isPercentage: false,
          showAllLabels: false,
          showLastQuarterLabelOnly: true,
          isQuarterlyCleanGrid: true
        });

        const slicedGrowthLabels = sliceFromStart(quarterly.growthLabels, startIdx);
        const filteredGrowthSeries = quarterly.growthSeries
          .filter((_, idx) => {
            const matchingCopSerie = quarterly.copSeries[idx];
            return matchingCopSerie ? selectedSet.has(matchingCopSerie.id) : false;
          })
          .map((s) => ({
            label: s.label,
            values: sliceFromStart(s.values, startIdx)
          }));

        appState.activeCharts[1] = renderMultiLineChart(shell83.canvas, {
          labels: slicedGrowthLabels,
          seriesList: filteredGrowthSeries,
          yAxisTitle: 'Tasa de crecimiento anual (%)',
          isPercentage: true,
          showAllLabels: false,
          showLastQuarterLabelOnly: true,
          isQuarterlyCleanGrid: true
        });
      };

      const controls = createTimeAndSeriesControls({
        axisLabels: quarterly.copLabels,
        selectableItems: quarterly.copSeries,
        selectedSet,
        onRangeChange: (idx) => redrawQuarterlySection(idx),
        onSelectionChange: () => redrawQuarterlySection(appState.rangeStartIdx)
      });

      workspaceEl.appendChild(controls);
      workspaceEl.appendChild(chartsStack);
      redrawQuarterlySection(appState.rangeStartIdx);
    }
  }

  try {
    setupKpiAutoHideOnScroll();
    renderSidebarNavigation();
    appState.dataset = await loadMacroeconomicDataset(window.PORTAL_CONFIG.dataPaths);
    renderFixedHeaderAndKpis(appState.dataset);
    renderActiveSection();
  } catch (error) {
    workspaceEl.innerHTML = `
      <div class="section-header-card">
        <h2>Error al cargar los datos</h2>
        <p class="level-body-text">${error.message}</p>
      </div>
    `;
  }
});