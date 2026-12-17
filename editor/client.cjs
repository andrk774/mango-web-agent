'use strict';
async function request({ file, prefix = '', suffix = '', selected = '', task = 'line' }, port, signal) {
  if (!Number.isInteger(port) || port < 1024 || port > 65535) throw Error('Проверьте порт Mango.');
  const res = await fetch('http://127.0.0.1:' + port + '/agent/api/plugins/developer/complete', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Mango': '1' },
    signal,
    redirect: 'error',
    body: JSON.stringify({
      file: file.slice(-160),
      prefix: prefix.slice(-3500),
      suffix: suffix.slice(0, 1300),
      selected,
      task,
    }),
  });
  if (!res.ok) throw Error('Mango · HTTP ' + res.status);
  const { suggestion } = await res.json();
  return typeof suggestion === 'string' ? suggestion : '';
}
module.exports = { request };
