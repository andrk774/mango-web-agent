// Keep one tab strip so tab handlers and keyboard shortcuts are identical in both views.
export function tabShelf(relayout) {
  const byId = id => document.getElementById(id);
  const button = byId('vertical22'), shelf = byId('tabShelf22'), bar = byId('tabs');
  const filter = byId('tabSearch22'), message = byId('tabEmpty22');
  const anchor = bar.nextElementSibling;
  let current = false;
  function apply() {
    const query = current ? filter.value.trim().toLocaleLowerCase() : '';
    let found = 0;
    for (const node of bar.children) {
      node.hidden = Boolean(query && !node.dataset.tabSearch?.includes(query));
      if (!node.hidden) found++;
    }
    message.hidden = !query || found > 0;
  }
  function change(on) {
    current = on;
    document.body.classList.toggle('vertical22', on);
    shelf.hidden = !on;
    button.setAttribute('aria-pressed', String(on));
    button.title = on ? 'Вкладки сверху' : 'Вертикальные вкладки и поиск';
    if (on) shelf.append(bar);
    else {
      filter.value = '';
      anchor.before(bar);
    }
    apply();
    bar.querySelector('.selected')?.scrollIntoView({block:'nearest', inline:'nearest'});
    relayout();
  }
  filter.addEventListener('input', apply);
  filter.addEventListener('keydown', event => {
    if (event.key === 'Escape') {
      filter.value = '';
      apply();
      button.focus();
    } else if (event.key === 'Enter') {
      bar.querySelector('.tab:not([hidden]) button')?.click();
    }
  });
  button.onclick = () => {
    change(!current);
    try { localStorage.setItem('mango.verticalTabs', current ? '1' : '0'); } catch {}
  };
  let saved = false;
  try { saved = localStorage.getItem('mango.verticalTabs') === '1'; } catch {}
  change(saved);
  return apply;
}
