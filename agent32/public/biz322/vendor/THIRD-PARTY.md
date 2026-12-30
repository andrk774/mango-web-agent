# Локальные зависимости

Файлы извлечены без запуска установочных скриптов из пакетов npm (registry.npmjs.org). В рабочем приложении они читаются только из этого каталога.

* `pdfjs-dist@5.4.624` от Mozilla. Сборка legacy, стандартные шрифты, CMap и кодеки. Лицензия Apache-2.0 в pdfjs.LICENSE.txt, дополнительные условия в каталогах cmaps, standard_fonts, wasm.
* `fflate@0.8.4` от Arjun Barrett. Файл umd/index.js переименован в fflate.js, MIT, см. fflate.LICENSE.txt.
* `tesseract.js@6.0.1` и `tesseract.js-core@6.1.2`. Ядро LSTM с WebAssembly внутри скрипта. Лицензии Apache-2.0 в tesseract.LICENSE.txt и tesseract-core.LICENSE.txt, дополнительные уведомления в файлах .js.LICENSE.txt.
* `@tesseract.js-data/eng@1.0.0` и `@tesseract.js-data/rus@1.0.0`. Использованы компактные модели Tesseract из 4.0.0_best_int. Исходные модели Tesseract OCR распространяются по Apache-2.0, см. tesseract.LICENSE.txt. Обёртки пакетов naptha/tessdata отмечены MIT, их скрипты сюда не входят.
* `parse5@8.0.0` и `entities@6.0.1`, лицензии MIT в parse5.LICENSE.txt и entities.LICENSE.txt. Для статического разбора HTML без выполнения скриптов собран модуль parse-html.mjs из строки `export { parseFragment } from "parse5";` командой `esbuild parse-html.js --bundle --format=esm --target=es2020 --minify --outfile=parse-html.mjs` (esbuild 0.25.12).
