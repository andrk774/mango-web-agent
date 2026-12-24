'use strict';
const filter92 = document.querySelector('#search92'),
  group92 = document.querySelector('#group92'),
  records92 = [...document.querySelectorAll('#entries92 li')];
function apply92() {
  const words = filter92.value.trim().toLowerCase().split(/\s+/);
  let shown = 0;
  for (const row of records92) {
    const match =
      (!group92.value || row.dataset.group === group92.value) &&
      words.every((word) => row.textContent.toLowerCase().includes(word));
    row.hidden = !match;
    if (match) shown++;
  }
  document.querySelector('#found92').textContent = shown
    ? 'Показано ' + shown + ' из ' + records92.length
    : 'Совпадений нет. Попробуйте другое слово или выберите все темы.';
}
filter92.addEventListener('input', apply92);
group92.addEventListener('change', apply92);
document.querySelector('#reset92').onclick = () => {
  filter92.value = '';
  group92.value = '';
  apply92();
  filter92.focus();
};
apply92();
