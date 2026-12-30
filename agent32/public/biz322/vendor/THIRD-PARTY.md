# Локальные зависимости

Файлы извлечены без запуска установочных скриптов из пакетов npm (registry.npmjs.org). В рабочем приложении они читаются только из этого каталога.

* `pdfjs-dist@5.4.624` от Mozilla. Сборка legacy, стандартные шрифты, CMap и кодеки. Лицензия Apache-2.0 в pdfjs.LICENSE.txt, дополнительные условия в каталогах cmaps, standard_fonts, wasm.
* `fflate@0.8.4` от Arjun Barrett. Файл umd/index.js переименован в fflate.js, MIT, см. fflate.LICENSE.txt.
* `tesseract.js@6.0.1` и `tesseract.js-core@6.1.2`. Ядро LSTM с WebAssembly внутри скрипта. Лицензии Apache-2.0 в tesseract.LICENSE.txt и tesseract-core.LICENSE.txt, дополнительные уведомления в файлах .js.LICENSE.txt.
* `@tesseract.js-data/eng@1.0.0` и `@tesseract.js-data/rus@1.0.0`. Использованы компактные модели Tesseract из 4.0.0_best_int. Исходные модели Tesseract OCR распространяются по Apache-2.0, см. tesseract.LICENSE.txt. Обёртки пакетов naptha/tessdata отмечены MIT, их скрипты сюда не входят.
* `parse5@8.0.0` и `entities@6.0.1`, лицензии MIT в parse5.LICENSE.txt и entities.LICENSE.txt. Для статического разбора HTML без выполнения скриптов собран модуль parse-html.mjs из строки `export { parseFragment } from "parse5";` командой `esbuild parse-html.js --bundle --format=esm --target=es2020 --minify --outfile=parse-html.mjs` (esbuild 0.25.12).

## Mango 32.4

* [@tesseract.js-data/uzb@1.0.0](https://www.npmjs.com/package/@tesseract.js-data/uzb/v/1.0.0) и [@tesseract.js-data/uzb_cyrl@1.0.0](https://www.npmjs.com/package/@tesseract.js-data/uzb_cyrl/v/1.0.0). Добавлены только сжатые словари из `4.0.0_best_int` для узбекской латиницы и кириллицы. [Лицензия словарей Tesseract](https://github.com/tesseract-ocr/tessdata_fast/blob/main/LICENSE) Apache-2.0 приведена в `tesseract.LICENSE.txt`. JS-обёртки не поставляются.
* [zxing-wasm@3.1.9](https://www.npmjs.com/package/zxing-wasm/v/3.1.9), лицензия MIT в `zxing-wasm.LICENSE.txt`. Использован `dist/iife/reader/index.js` под именем `zxing-reader.js`. В локальной редакции Mango из объекта `F` удалена подстановка адреса внешнего CDN. Вместо неё используется `F={locateFile:e=>e}`. Модуль запускается с локальными данными `wasmBinary`. Файл `dist/reader/zxing_reader.wasm` поставляется без изменений. Функции создания кодов исключены в [сборке reader](https://github.com/Sec-ant/zxing-wasm/blob/v3.1.9/src/cpp/CMakeLists.txt).
* Указанный WASM включает [ZXing-C++](https://github.com/zxing-cpp/zxing-cpp/tree/16f1d281f280700abb73ea14b16f6af197a98a09) и [интерфейс ZXingWasm.cpp](https://github.com/Sec-ant/zxing-wasm/tree/v3.1.9/src/cpp). Лицензии Apache-2.0 в `zxing-cpp.LICENSE.txt` и `zxing-bindings.LICENSE.txt`.

Контрольные суммы SHA-256 после извлечения и локальных изменений

```text
16d7f4a0af8722227ea447c99a2159f1a186af137c392ff8caeb69f2d4ceee20  uzb.traineddata.gz
800d22c59b525b715015e1bf3aba49e98a0d6309305e245490f67698685f8842  uzb_cyrl.traineddata.gz
77eb721b21d7efda7ce8dd1df75d3992172a29a3df3bec31dadcb015d302a3ec  zxing-reader.js
98354cd653ca45dd875673c34ab4b0e995672f3eda758d6ab79a1ed8b77811f1  zxing_reader.wasm
```

## QR для обмена закупками

Для локального формирования изображения используется [qrcode-generator 1.4.4](https://github.com/kazuhikoarase/qrcode-generator) Кадзухико Арасэ. [Лицензия MIT и контрольная сумма](qrcode.LICENSE.txt). Данные одного заказа кодируются на устройстве, в коде нет пароля или шифрования.
