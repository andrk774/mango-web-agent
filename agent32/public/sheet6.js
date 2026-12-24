'use strict';
let book6;
function startSheet(rows) {
  const { Univer, LocaleType, UniverInstanceType } = UniverCore;
  const lang = LocaleType.RU_RU || 'ru-RU';
  const engine = new Univer({
    locale: lang,
    locales: { [lang]: UniverUMD['ru-RU'] },
    theme: UniverDesign.defaultTheme,
  });
  const cellData = {};
  rows.forEach((r, i) => {
    cellData[i] = {};
    r.forEach((v, j) => {
      const n = /^-?(?:0|[1-9]\d{0,11})(?:\.\d{1,6})?$/.test(v);
      cellData[i][j] = { v: n ? Number(v) : String(v), t: n ? 2 : 1 };
    });
  });
  const sheet = document.getElementById('sheet');
  sheet.replaceChildren();
  engine.registerPlugin(UniverEngineRender.UniverRenderEnginePlugin);
  engine.registerPlugin(UniverEngineFormula.UniverFormulaEnginePlugin);
  engine.registerPlugin(UniverUi.UniverUIPlugin, { container: 'sheet' });
  engine.registerPlugin(UniverDocs.UniverDocsPlugin);
  engine.registerPlugin(UniverDocsUi.UniverDocsUIPlugin);
  engine.registerPlugin(UniverSheets.UniverSheetsPlugin);
  engine.registerPlugin(UniverSheetsUi.UniverSheetsUIPlugin);
  engine.registerPlugin(UniverSheetsFormula.UniverSheetsFormulaPlugin);
  engine.registerPlugin(UniverSheetsFormulaUi.UniverSheetsFormulaUIPlugin);
  book6 = engine.createUnit(UniverInstanceType.UNIVER_SHEET, {
    id: 'mango',
    name: 'Mango',
    sheetOrder: ['first'],
    sheets: { first: { id: 'first', name: 'Mango', rowCount: 1001, columnCount: 50, cellData } },
  });
}
function readSheet() {
  const snapshot = book6.getSnapshot();
  if (snapshot.sheetOrder.length !== 1) throw Error('Для переноса оставьте один лист.');
  const cells = snapshot.sheets[snapshot.sheetOrder[0]].cellData;
  const rows = [];
  for (const [i, columns] of Object.entries(cells)) {
    for (const [j, cell] of Object.entries(columns)) {
      if (cell?.v == null) continue;
      if (+i > 1000 || +j > 49) throw Error('Лимит для CSV — 1001 строка и 50 столбцов.');
      (rows[+i] ??= [])[+j] = cell.v;
    }
  }
  return Array.from(rows, (row) => Array.from(row || [], (v) => v ?? ''));
}
