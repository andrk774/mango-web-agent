'use strict';
// Minimal LSP 3.x completion server, UTF-16 offsets, full text sync over stdio.
const { request } = require('./client.cjs');
const docs = new Map(),
  pending = new Map();
const port = Number(process.env.MANGO_PORT || 3092);
let buffer = Buffer.alloc(0),
  shutdown = false;
function reply(id, result, error) {
  const bytes = Buffer.from(JSON.stringify({ jsonrpc: '2.0', id, ...(error ? { error } : { result }) }));
  process.stdout.write(Buffer.concat([Buffer.from('Content-Length: ' + bytes.length + '\r\n\r\n'), bytes]));
}
async function handle({ id, method, params }) {
  const doc = params?.textDocument,
    uri = doc?.uri;
  if (method === 'initialize')
    return reply(id, {
      capabilities: { textDocumentSync: 1, completionProvider: { triggerCharacters: ['.', '('] } },
    });
  if (method === 'shutdown') {
    shutdown = true;
    return reply(id, null);
  }
  if (method === 'exit') process.exit(shutdown ? 0 : 1);
  if (method === '$/cancelRequest') return pending.get(params.id)?.abort();
  if (method === 'textDocument/didClose') return docs.delete(uri);
  if (method === 'textDocument/didOpen' || method === 'textDocument/didChange') {
    const text = doc.text ?? params.contentChanges?.at(-1)?.text;
    if (typeof text === 'string' && text.length <= 2000000) docs.set(uri, text);
    else docs.delete(uri);
    return;
  }
  if (id == null) return;
  if (method !== 'textDocument/completion')
    return reply(id, null, { code: -32601, message: 'Unsupported method' });
  const text = docs.get(uri);
  if (!text || !/\.(py|cs|js|jsx|ts|tsx|java|kt|cpp|c|rs|go|lua|swift|php|rb|html|css|sql)$/i.test(uri))
    return reply(id, []);
  const job = new AbortController();
  pending.set(id, job);
  const timer = setTimeout(() => job.abort(), 60000);
  try {
    const { line, character } = params.position,
      lines = text.split('\n');
    const offset = lines.slice(0, line).reduce((n, x) => n + x.length + 1, 0) + character;
    const value = await request(
      { file: uri.split('/').pop(), prefix: text.slice(0, offset), suffix: text.slice(offset) },
      port,
      job.signal,
    );
    const edit = { range: { start: params.position, end: params.position }, newText: value };
    reply(
      id,
      value && text === docs.get(uri)
        ? [{ label: value, detail: 'Mango Code', kind: 1, textEdit: edit }]
        : [],
    );
  } catch {
    reply(id, []);
  } finally {
    pending.delete(id);
    clearTimeout(timer);
  }
}
process.stdin.on('data', (chunk) => {
  buffer = Buffer.concat([buffer, chunk]);
  while (true) {
    const end = buffer.indexOf('\r\n\r\n');
    if (end < 0) break;
    const size = Number(/Content-Length:\s*(\d+)/i.exec(buffer.subarray(0, end).toString())?.[1]);
    if (!Number.isSafeInteger(size) || size > 16000000) process.exit(1);
    if (buffer.length < end + 4 + size) break;
    const body = buffer.subarray(end + 4, end + 4 + size);
    buffer = buffer.subarray(end + 4 + size);
    try {
      handle(JSON.parse(body)).catch(() =>
        reply(null, null, { code: -32603, message: 'LSP request failed' }),
      );
    } catch {
      reply(null, null, { code: -32700, message: 'Parse error' });
    }
  }
});
