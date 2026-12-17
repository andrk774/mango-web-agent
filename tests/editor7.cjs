'use strict';
const { spawn } = require('node:child_process'),
  assert = require('node:assert/strict');
const { request } = require('../editor/client.cjs');
const port = 3051;
const uri = 'file:///main.py',
  text = 'def add(a, b):\n    return a + ';
async function test() {
  const result = await request({ file: 'main.py', prefix: text }, port, AbortSignal.timeout(90000));
  assert.equal(result.trim(), 'b');
  console.log('Local VS Code client received completion');
  const child = spawn(process.execPath, ['editor/lsp.cjs'], {
    env: { ...process.env, MANGO_PORT: String(port) },
  });
  function send(body) {
    const data = Buffer.from(JSON.stringify({ jsonrpc: '2.0', ...body }));
    child.stdin.write('Content-Length: ' + data.length + '\r\n\r\n');
    child.stdin.write(data);
  }
  let buffer = Buffer.alloc(0),
    answers = 0;
  const timeout = setTimeout(() => child.kill(), 90000);
  child.stderr.pipe(process.stderr);
  child.stdout.on('data', (chunk) => {
    buffer = Buffer.concat([buffer, chunk]);
    while (true) {
      const start = buffer.indexOf('\r\n\r\n');
      if (start < 0) return;
      const n = Number(buffer.subarray(0, start).toString().split(':')[1]);
      if (buffer.length < start + 4 + n) return;
      const msg = JSON.parse(buffer.subarray(start + 4, start + 4 + n));
      buffer = buffer.subarray(start + 4 + n);
      answers++;
      if (msg.id === 1) {
        assert.equal(msg.result.capabilities.textDocumentSync, 1);
        send({
          method: 'textDocument/didOpen',
          params: { textDocument: { uri, version: 1, languageId: 'python', text } },
        });
        send({
          method: 'textDocument/completion',
          id: 2,
          params: { textDocument: { uri }, position: { line: 1, character: 15 } },
        });
      } else if (msg.id === 2) {
        assert.equal(msg.result[0].textEdit.newText.trim(), 'b');
        send({ method: 'shutdown', id: 3 });
      } else send({ method: 'exit' });
    }
  });
  child.on('exit', (code) => {
    clearTimeout(timeout);
    assert.equal(code, 0);
    assert.equal(answers, 3);
    console.log('LSP handshake, full sync, UTF-16 insert and shutdown passed');
  });
  send({ method: 'initialize', id: 1, params: {} });
}
test().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
