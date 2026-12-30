# Сторонние компоненты Mango 6

Лицензия MIT в файле LICENSE относится к собственным исходникам Mango Web Agent и демонстрационному проекту Pets. Права на названия сервисов, сторонний код, шрифты, модели и данные остаются у их правообладателей. Условия доступа к внешним сервисам и размещению в Cloud отдельные.

## Включённые материалы

| Компонент | Происхождение и лицензия | Файлы |
| --- | --- | --- |
| Three.js | [three 0.180.0](https://www.npmjs.com/package/three/v/0.180.0), MIT | public/inspect6.mjs, assets/three-LICENSE |
| PDF.js | [pdfjs-dist 5.4.624](https://www.npmjs.com/package/pdfjs-dist/v/5.4.624), Apache-2.0 | public/pdf.min.mjs и pdf.worker.min.mjs, assets/pdf-LICENSE |
| PptxGenJS | [pptxgenjs 4.0.1](https://www.npmjs.com/package/pptxgenjs/v/4.0.1), MIT | public/pptxgen.bundle.js, assets/pptx-LICENSE |
| JSZip | [JSZip](https://stuk.github.io/jszip/), MIT в составе PptxGenJS | assets/jszip-LICENSE |
| Univer | [@univerjs/umd 0.4.2](https://www.npmjs.com/package/@univerjs/umd/v/0.4.2), Apache-2.0 | public/univer.full.umd.js, univer.css, ru-RU.js, assets/univer-LICENSE |
| Материалы Steel Warden | andrk774, MIT | assets/steel.json, assets/Steel-LICENSE |

Сборки JavaScript и стили извлечены из указанных пакетов npm без изменений. Внутренние уведомления о лицензиях сохранены. Для обновления замените файлы из каталогов build, dist и lib соответствующих пакетов и повторите тесты браузера. Univer загружается по запросу в отдельном фрейме. Список библиотек Python находится в requirements.txt, mcp-requirements.txt и video-requirements.txt.

Приложения LibreOffice, AppFlowy, Firefly III, CloudBox, Ollama, Chromium и Godot, интерпретаторы, модели и их веса в ZIP не входят. Лицензии данных и моделей проверяйте у распространителя до отдельной загрузки. Пакеты и подписки третьих сторон не входят в лицензию Mango.

Просмотр GLB и OBJ использует Three.js 0.180.0 (MIT). Уведомление об авторстве и лицензия входят в `viewer9/LICENSE`, инструкции для сборки в `viewer9/README.md`.

## Java desk 9.2

The optional installer in java92 downloads separate upstream releases with SHA-256 checks. Their own licenses apply. See [Neovim](https://github.com/neovim/neovim), [Eclipse JDT LS](https://github.com/eclipse-jdtls/eclipse.jdt.ls), [JADX](https://github.com/skylot/jadx) and [NvChad](https://github.com/NvChad/NvChad). Neovim plugin commits and upstream locations are in java92/plugins.json. The profile expects user-installed [Waybar](https://github.com/Alexays/Waybar), [Hyprland](https://github.com/hyprwm/Hyprland), foot and JDK 21. Third-party runtimes are excluded from the Mango archive.

## Studio 9.3

- Sculta 0.4.7 (GPL-3.0-or-later), https://github.com/wrong-nebula/sculta, is an independently installed command line program. The npm package and binary are excluded from the archive. The package lock in lab93 pins the CLI with its integrity value.
- fflate 0.8.2 (MIT), https://github.com/101arrowz/fflate, in public/zip93.js. License and copyright are included at the top of the file.
- Video processing calls the server's FFmpeg and FFprobe. The export uses HTML media conventions documented by https://github.com/heygen-com/hyperframes. The independent search interface is inspired by https://github.com/mvanhorn/last30days-skill. The latter two projects are not bundled.


## Academy 10.1

- CodeMirror 6, Lezer and @bjorn3/browser_wasi_shim 0.4.2 (MIT) are bundled locally. Dependency versions and notices are in academy/package-lock.json and academy/NOTICES.txt.
- @runno/sandbox 0.10.3 (MIT) supplies the WASI assets. Python 3.11.3 and standard library (PSF, academy/PYTHON-LICENSE), QuickJS (MIT, academy/QUICKJS-LICENSE) for WasmEdge (Apache 2.0, academy/WASMEDGE-LICENSE), and SQLite (public domain). The build strips custom sections, sets the WASM linear memory limit and compresses the binaries. See academy/build.py.
- [GSAP 3.13.0](https://gsap.com/standard-license/) © GreenSock. Distributed as the unmodified minified runtime for Mango interface animation. Its standard license applies.


## Mango Live

The optional client for OBS WebSocket uses the published v5 protocol. The main Web Agent distribution does not include OBS executables. The separate Portable distribution includes the original Windows x64 build from [OBS Project](https://github.com/obsproject/obs-studio/releases/tag/33.0.3) and its source archive. The bundled Forma renderer includes the MIT notices for Three.js, fflate and parts of Humanoit in live18/actor.bundle.js. The separate Go launcher is distributed with the Go license.

### Mozilla Readability 0.6.0

- [Readability.js](https://github.com/mozilla/readability/blob/0.6.0/Readability.js) · Git blob `ad32a65c6b094139204ee8af9ae0d2c3a2d72da9`
- [Upstream notice](vendor/readability/LICENSE.md) and [Apache License 2.0](vendor/readability/Apache-2.0.txt). Loaded from the local copy, with no CDN. Only plain text is displayed.

### DejaVu Sans

Шрифт для локальных отчётов PDF с кириллицей. [Лицензия](assets/DejaVuSans-LICENSE.txt).
