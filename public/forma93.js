'use strict';
window.addEventListener('load', () => {
  if (location.hash !== '#sculta93') return;
  const data = sessionStorage.getItem('mango.forma93');
  if (!data || data.length > 3000000) return;
  const field = document.getElementById('load');
  if (!field || !field.onchange) return;
  const transfer = new DataTransfer();
  transfer.items.add(new File([data], 'Sculta.forma.json', { type: 'application/json' }));
  field.files = transfer.files;
  field.dispatchEvent(new Event('change', { bubbles: true }));
  sessionStorage.removeItem('mango.forma93');
  history.replaceState(null, '', location.pathname);
});
