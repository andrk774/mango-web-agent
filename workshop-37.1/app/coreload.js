'use strict';
function showCores(root, cores) {
  if (!cores?.length) {
    root.textContent = 'Система не предоставила показания по ядрам.';
    return;
  }
  const cells = cores.map(({index, load}) => {
    const row = document.createElement('div'), bar = document.createElement('meter');
    const value = load == null ? '—' : Math.round(load) + '%';
    bar.min = 0; bar.max = 100; bar.value = load ?? 0;
    bar.setAttribute('aria-label', 'CPU ' + index + ' · ' + value);
    bar.hidden = load == null;
    const label = document.createElement('b');
    label.textContent = value;
    row.append('CPU ' + index, label, bar);
    return row;
  });
  root.replaceChildren(...cells);
}
