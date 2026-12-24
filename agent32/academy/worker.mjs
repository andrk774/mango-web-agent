// Compiled into a dedicated disposable worker. No Web APIs are passed to guest code.
import { WASI, File, OpenFile, ConsoleStdout, PreopenDirectory, Directory } from '@bjorn3/browser_wasi_shim';

const readOnly = (data) => new File(data, { readonly: true });
const dir = (name, file) => new Directory(new Map([[name, file]]));
const encode = (str) => new TextEncoder().encode(str);

function execute(wasm, lib, lang, source, test) {
  let stdout = '',
    stderr = '',
    size = 0;
  const capture = (append) => {
    const dec = new TextDecoder();
    return new ConsoleStdout((data) => {
      size += data.length;
      if (size > 16384) throw Error('Слишком много вывода. Ограничьте печать до 16 КБ.');
      append(dec.decode(data, { stream: true }));
    });
  };
  const files = new Map();
  const env = [];
  let args,
    input = '';
  if (lang === 'sql') {
    args = ['sqlite', '-batch', '-bail', ':memory:'];
    input = test.setup + '\n' + source.trim().replace(/;?$/, ';') + '\n';
  } else {
    args = ['/' + lang, '/solution.' + lang];
    files.set('solution.' + lang, readOnly(encode(source + '\n' + test.call)));
    if (lang === 'py') {
      files.set('usr', dir('local', dir('lib', dir('python311.zip', readOnly(lib)))));
      env.push(
        'PYTHONHOME=/usr/local',
        'PYTHONPATH=/usr/local/lib/python311.zip',
        'PYTHONDONTWRITEBYTECODE=1',
      );
    }
  }
  const wasi = new WASI(
    args,
    env,
    [
      new OpenFile(readOnly(encode(input))),
      capture((v) => (stdout += v)),
      capture((v) => (stderr += v)),
      new PreopenDirectory('/', files),
    ],
    { debug: false },
  );
  const api = wasi.wasiImport;
  // No sockets, child processes, paths on the host, or persistent file writes.
  for (const { name } of WebAssembly.Module.imports(wasm)) {
    if (
      /^(sock_|fd_(allocate|renumber|pwrite|filestat_set)|path_(create|remove|rename|link|symlink|unlink|filestat_set))/.test(
        name,
      )
    )
      api[name] = () => 76;
  }
  const open = api.path_open;
  api.path_open = (...a) => (a[4] & 13 || wasi.fds.length >= 100 ? 76 : open(...a));
  const write = api.fd_write;
  api.fd_write = (...a) => (a[0] === 1 || a[0] === 2 ? write(...a) : 76);
  const vm = new WebAssembly.Instance(wasm, { wasi_snapshot_preview1: api, wasi_unstable: api });
  const begin = performance.now();
  const status = wasi.start(vm);
  const memory = vm.exports.memory.buffer.byteLength;
  const ms = performance.now() - begin;
  const got = stdout.trim();
  const error = stderr.trim() || (status ? 'Код завершения ' + status : '');
  return { got, error, memory, ms, ok: !error && got === test.expected };
}

self.onmessage = async ({ data: { lang, source, tests, packed, lib } }) => {
  try {
    const stream = new Blob([packed]).stream().pipeThrough(new DecompressionStream('gzip'));
    const wasm = await WebAssembly.compile(await new Response(stream).arrayBuffer());
    self.postMessage({ ready: true });
    for (const test of tests) {
      const result = execute(wasm, lib, lang, source, test);
      self.postMessage({ result });
      if (result.error) break;
    }
    self.postMessage({ done: true });
  } catch (e) {
    self.postMessage({
      error:
        e instanceof WebAssembly.RuntimeError
          ? 'Программа остановлена. Проверьте объём памяти и глубину рекурсии.'
          : e.message,
    });
  }
};
