# Модели Unity

Откройте «Плагины → Модели Unity». В примере Mango-Crystal доступны два клипа. Выберите клип и нажмите «Играть». Чтобы рассмотреть кадр, переместите ползунок. Поворачивайте модель мышью или пальцем, меняйте масштаб колесом или жестом двумя пальцами.

«Открыть модель» читает локальный файл в браузере. Для GLB 2.0 нужны треугольные сетки со встроенными данными и текстурами PNG или JPEG. Ограничения включают 24 МиБ, 600 тысяч треугольников, 2000 узлов, 24 изображения и 16 Мп суммарно. Сжатие Draco, Meshopt и GPU-инстансинг не поддерживаются. Для OBJ пределы составляют 6 МиБ и 200 тысяч треугольников. Ссылки на MTL игнорируются. Тяжёлые файлы могут замедлить браузер.

Изменения цвета, света и каркаса видны на снимке PNG с прозрачным фоном. STL содержит геометрию в масштабе модели без единиц измерения, материалов и клипов. Изменения формы через morph targets в STL не переносятся. При отсутствии WebGL 2 доступны сводка и экспорт STL. Просмотрщик не изменяет исходный файл.

## Сборка

Готовый скрипт `public/modelview9.js` загружается при открытии плагина. Установка Node.js для просмотра не нужна. В комплект входит Three.js 0.180.0 под лицензией MIT, см. `viewer9/LICENSE`.

Для пересборки из корня проекта с Node.js 22 и локальными зависимостями выполните

```sh
NODE_PATH=../mango-kit/studio/node_modules ../mango-kit/studio/node_modules/.bin/esbuild viewer9/source.js --bundle --format=iife --target=es2020 --supported:template-literal=false --minify --outfile=public/modelview9.js
```

Если соседнего проекта нет, установите зависимости сборки в отдельный каталог и запустите из корня проекта

```sh
npm install --prefix work/viewer9 --no-save three@0.180.0 esbuild@0.25.10
NODE_PATH=work/viewer9/node_modules work/viewer9/node_modules/.bin/esbuild viewer9/source.js --bundle --format=iife --target=es2020 --supported:template-literal=false --minify --outfile=public/modelview9.js
```

Для проверки на отдельном тестовом экземпляре Mango на порту 3051 выполните `python tests/viewer9_ui.py` с Playwright и Chromium. Путь к Chromium задаётся переменной `CHROME_PATH`.
