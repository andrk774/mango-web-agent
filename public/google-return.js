'use strict';
(async () => {
  const params = new URLSearchParams(location.search);
  history.replaceState(null, '', location.pathname);
  try {
    const tab = sessionStorage.getItem('mango.connections.tab');
    if (!tab || !params.has('state')) throw Error('Начните подключение из раздела «Интеграции» в этой вкладке.');
    const r = await fetch('api/integrations/connect/return', {
      method: 'POST', cache: 'no-store', headers: {'X-Mango': '1', 'Content-Type': 'application/json'},
      body: JSON.stringify({tab, state:params.get('state'), code:params.get('code'), error:params.has('error')})
    });
    const data = await r.json();
    if (!r.ok) throw Error(data.detail || 'Не удалось подтвердить вход.');
    sessionStorage.setItem('mango.connections.return', 'google');
    location.replace('./#integrations');
  } catch (err) {
    document.getElementById('result').textContent = err.message;
  }
})();
