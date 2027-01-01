"""Reproduce the vendored Vosk worker and model from two local, pinned upstream archives."""
import argparse
import base64
import gzip
import hashlib
from pathlib import Path
import re
from tarfile import DIRTYPE, TarInfo, USTAR_FORMAT, open as open_tar
from zipfile import ZipFile


def verify(path, expected):
    with path.open('rb') as source:
        if hashlib.file_digest(source, 'sha256').hexdigest() != expected:
            raise ValueError('Unexpected archive: ' + str(path))


def build_worker(path, destination):
    verify(path, 'fd16fc7e64c935d7a79cf07c8f67d84232b6485376a59144af8a234979a9a4b4')
    with open_tar(path) as archive:
        main = archive.extractfile('package/dist/vosk.js').read()
    code = re.search(rb"var WorkerFactory = createBase64WorkerFactory\('([^']+)'", main)[1]
    worker = base64.b64decode(code, validate=True).decode()
    # Embind only uses this dynamic function for naming a forwarding wrapper.
    # Keep strict CSP and forward the very same this and arguments statically.
    start = worker.index('return new Function("body"')
    end = worker.index('}var emval_free_list', start)
    worker = worker[:start] + 'return function(){return body.apply(this,arguments)}' + worker[end:]
    # Embind also emits native argument conversion and callback wrappers
    # at runtime. Use closures over the same registered argument types.
    start = worker.index('function new_(constructor,argumentList)')
    end = worker.index('function runDestructors', start)
    worker = worker[:start] + worker[end:]
    start = worker.index('var argsList=', worker.index('function craftInvokerFunction('))
    end = worker.index('function heap32VectorToArray', start)
    worker = worker[:start] + '''
    return function(...args) {
      if(args.length!==argCount-2)throwBindingError(humanName+' argument count');
      const stack=needsDestructorStack ? [] : null;
      const first=isClassMethodFunc ? 1 : 2;
      const wired=[];
      for(let i=first;i<argCount;i++) {
        wired.push(argTypes[i].toWireType(stack,i===1?this:args[i-2]));
      }
      const result=cppInvokerFunc(cppTargetFunc,...wired);
      if(stack)runDestructors(stack);
      else for(let i=first;i<argCount;i++) {
        const cleanup=argTypes[i].destructorFunction;
        if(cleanup)cleanup(wired[i-first]);
      }
      if(returns)return argTypes[0].fromWireType(result);
    };
}
''' + worker[end:]
    start = worker.index('var signatureName=', worker.index('function __emval_get_method_caller('))
    end = worker.index('function __emval_incref', start)
    worker = worker[:start] + '''
    return __emval_addMethodCaller(function(handle,name,destructors,ptr) {
      const args=[];
      for(let i=1;i<argCount;i++) {
        args.push(types[i].readValueFromPointer(ptr));
        ptr+=types[i].argPackAdvance;
      }
      const result=handle[name](...args);
      for(let i=1;i<argCount;i++) {
        if(types[i].deleteObject)types[i].deleteObject(args[i-1]);
      }
      if(!retType.isVoid)return retType.toWireType(destructors,result);
    });
}
''' + worker[end:]
    # One short-lived job per worker. MEMFS avoids retaining ~90 MB per
    # invocation / profile in IndexedDB and sharing files between runs.
    start = worker.index('                    this.logger.verbose("Setting up persistent')
    end = worker.index('                    this.model = new this.Vosk.Model', start)
    worker = worker[:start] + '''                    this.Vosk.FS.mkdir(storagePath);
                    if (new URL(modelUrl).protocol !== 'blob:') throw Error('Local model required');
                    return this.Vosk.downloadAndExtract(modelUrl, modelPath);
                })
                    .then(() => {
''' + worker[end:]
    worker = worker.replace(r'modelUrl.replace(/[\W]/g, "_")', '"ru"')
    # Avoid serializing large PCM arrays for disabled debug logging.
    worker = worker.replace('this.logger.debug(JSON.stringify(message));', '')
    assert 'new Function(' not in worker and 'new_(Function' not in worker and 'this.Vosk.FS.mount(' not in worker
    notice = '/* Vosk Browser 0.0.8 worker. Modified for Mango 38.2: static wrapper, local MEMFS only, no PCM logs. See licenses/Video-Speech-382.txt and tools/speech382.py. */'
    destination.write_bytes(('\n'.join([notice] + [s.rstrip().expandtabs(4) for s in worker.splitlines()]).rstrip() + '\n').encode())


def build_model(path, destination):
    verify(path, '961d5ff98a17f4aa6de69864d0aa71fa5bac682301d2b5d17a3f24c5c99a46d4')
    # Vosk Browser's extractor strips one path component.
    with ZipFile(path) as model, destination.open('wb') as out:
        with gzip.GzipFile(filename='', fileobj=out, mode='wb', compresslevel=4, mtime=0) as zipped:
            with open_tar(mode='w', fileobj=zipped, format=USTAR_FORMAT) as tar:
                for name in sorted(model.namelist()):
                    entry = TarInfo(name)
                    if name.endswith('/'):
                        entry.type = DIRTYPE
                        entry.mode = 0o755
                        tar.addfile(entry)
                        continue
                    entry.size = model.getinfo(name).file_size
                    with model.open(name) as source:
                        tar.addfile(entry, source)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('bundle', type=Path, help='vosk-browser-0.0.8.tgz')
    parser.add_argument('model', type=Path, help='vosk-model-small-ru-0.22.zip')
    parser.add_argument('output', type=Path, help='New output directory')
    args = parser.parse_args()
    args.output.mkdir()
    build_worker(args.bundle, args.output / 'video-vosk382.js')
    build_model(args.model, args.output / 'video-ru382.tar.gz')
    for file in sorted(args.output.iterdir()):
        with file.open('rb') as f:
            print(hashlib.file_digest(f, 'sha256').hexdigest(), file.name)
