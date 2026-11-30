/* ============================================================================
   js/portals.js
   Configuración centralizada de rutas de datos, portales relacionados y árbol
   jerárquico escalable del menú lateral izquierdo.
   - Permite añadir nuevos indicadores macroeconómicos (Inflación, Empleo,
     Tasa de Cambio, Balanza de Pagos) agregando objetos al arreglo
     PORTAL_SIDEBAR_MODULES sin modificar el motor de renderizado.
   ============================================================================ */

/**
 * Configuración global de rutas de archivos de datos y sección inicial.
 */
window.PORTAL_CONFIG = {
  portalName: 'Portal Macroeconómico Colombia',
  ecosystemName: 'Inteligencia Económica (IEVV)',
  parentPortalUrl: 'https://rotciv2008.github.io/IEconomics/',
  defaultSectionId: 'entendiendo-pib',
  dataPaths: {
    excel: 'data/PIBGastoConstantes.xlsx',
    understandingText: 'data/entendiendo-el-pib.txt',
    commentsText: 'data/comentarios-pib.txt'
  }
};

/**
 * Definición jerárquica escalable del menú lateral izquierdo:
 * - Grupo desplegable "PIB" que agrupa:
 *     1. Entendiendo el PIB
 *     2. PIB Real Gasto (abre Sección General 7.1 y agrupa 7.2 a 7.6)
 *     3. PIB REAL Trimestral (agrupa 8.2 y 8.3 en la vista trimestral)
 */
window.PORTAL_SIDEBAR_MODULES = [
  {
    groupLabel: 'Módulos Macroeconómicos',
    moduleId: 'mod-pib',
    title: 'PIB',
    defaultExpanded: true,
    items: [
      {
        id: 'entendiendo-pib',
        label: 'Entendiendo el PIB'
      },
      {
        id: 'sec-7-1',
        label: 'PIB Real Gasto',
        isParentLink: true,
        children: [
          {
            id: 'sec-7-2',
            label: 'PIB REAL Anual - Gasto - Clasificación Cuentas Nacionales'
          },
          {
            id: 'sec-7-3',
            label: 'PIB REAL Anual - Gasto - consumo final de los hogares por finalidad'
          },
          {
            id: 'sec-7-4',
            label: 'PIB REAL Anual - Gasto - consumo final de los hogares por Durabilidad'
          },
          {
            id: 'sec-7-5',
            label: 'PIB REAL Anual - Gasto - Formación bruta de capital fijo - Tipo de activo'
          },
          {
            id: 'sec-7-6',
            label: 'PIB REAL Anual - Gasto - Comercio exterior - Bienes y servicios'
          }
        ]
      },
      {
        id: 'sec-8-trimestral',
        label: 'PIB REAL Trimestral',
        isParentLink: true,
        children: [
          {
            id: 'sec-8-2-anchor',
            targetSectionId: 'sec-8-trimestral',
            scrollTargetId: 'card-8-2',
            label: 'PIB REAL Trimestral COP$'
          },
          {
            id: 'sec-8-3-anchor',
            targetSectionId: 'sec-8-trimestral',
            scrollTargetId: 'card-8-3',
            label: 'PIB REAL Trimestral tasa de crecimiento inter-anual %'
          }
        ]
      }
    ]
  }
];