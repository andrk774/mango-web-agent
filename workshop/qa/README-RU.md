# Проверки Мастерской

Запускайте из распакованной папки, тесты используют временные копии.

| Файл | Что требуется дополнительно |
|---|---|
| offline.py и new36.py | Python 3.10+. Для дополнительной сверки SKILL.md переменные W и I могут указывать на исходники Web Agent и каталог встроенного расширения IDE |
| ui.py, full.py, tab.py, actions.py | Python Playwright и Chromium по пути /usr/bin/chromium. Для actions.py также Tesseract с eng. UI создаёт desktop.jpg и mobile.jpg в qa. Для full.py переменная D может указать другой каталог с Mango-Review.html |
| link.py | W указывает на исходники Web Agent с его зависимостями и tests/control28_test.py. MANGO_VOICE_DIR подключает Vosk с образцом из work/artex31 |
| model.py | W с desktop/models/qwen.gguf, llama-cpp-python, Pillow, шрифт DejaVu Sans и Tesseract eng |
| handoff.py | Переменные B и I указывают на Mango Code и встроенное расширение IDE. Нужны Git, Node.js и окружение Python backend |
| extension.cjs | Node.js, unzip, PY с путём к Python, F с путём к папке с VSIX. Запуск через node qa/extension.cjs |
| buildtest.py, sync.py | Python 3.10+ и x64. Для sync нужен доступ к локальным портам 127.0.0.1. |
| peer.py | Playwright и Chromium. Для декодирования QR укажите J с путём к bin JDK 21 и QR_CP с путями к ZXing core 3.5.3, скомпилированным классам Bridge и android.jar. Картинка читается в памяти. |
| phone.py и media.py | Те же зависимости, что у link.py, а также Playwright и Chromium. Для media.py укажите MANGO_VOICE_DIR с моделью Vosk. |
| oidc.py | Только отдельный временный стенд. KC36 указывает на чистый распакованный Keycloak 26.8.2 внутри отдельной временной папки. Тест записывает данные в эту папку и её родительский каталог. E указывает на каталог экосистемы с mango-id, J на bin JDK 21. Нужны Node.js, OpenSSL, Playwright, Chromium и свободный порт 38611. |
| editor.py | OVS36 указывает на распакованный OpenVSCode 1.109.5. F содержит VSIX, W содержит desktop/models/qwen.gguf. Требуются Playwright, Chromium и llama-cpp-python. |
| compare.py | Укажите GGUF_ONE и GGUF_TWO с путями к двум разным моделям. Требуется llama-cpp-python. |
| Verify.java | Запуск через java --class-path apksig.jar qa/Verify.java old.apk new.apk. |

Тесты не загружают модели или дистрибутивы. Для повторения приготовьте зависимости заранее. Клиент телефона в phone.py и link.py имитируется. В tab.py используется имитация API браузера. В editor.py выполняется настоящий редактор.

Исходник модуля сверки расположен в Source/direct. При наличии зависимостей из package-lock.json его собирает команда из этой папки

    node_modules/.bin/esbuild merge.js --bundle --platform=browser --format=iife --global-name=MangoDirect --minify --outfile=../../app/merge.js

## Дополнительно в 36.2

- ecosystem.py и background.py используют стандартную библиотеку Python и одноразовые подключения на 127.0.0.1. Проверяют область разрешений, перенос документов и работу фонового потока.
- connected.py использует Playwright и Chromium. Переменные J и QR_CP включают дополнительную проверку QR через Java, ZXing и LocalLink. Без них проверяется ввод кода. Для QRSeries.java требуется ZXing core 3.5.3. Генератор qrseries.cjs передаёт изображения и ожидаемые строки по стандартному потоку.
- ideprofile.py использует Start-IDE.py и VSIX в корне комплекта. localagent.py использует W с исходниками Web Agent и его окружение Python. Нужен свободный локальный порт 3092.
- oidc.py требует свежую тестовую установку Keycloak 26.8.2 в отдельном временном каталоге KC36, Node, OpenSSL, Chromium и JDK 21. J указывает на каталог bin, E на исходники mango-ecosystem. Используйте только одноразовое окружение с отдельным пользователем. После проверки удалите временную тестовую область вместе с её тестовым сертификатом.

## Дополнительные проверки 36.3

Выполняйте тесты из корня распакованного комплекта на тестовой машине. Для проверок сети откройте локальные порты в пределах 127.0.0.1. Для Android проверяется код транспорта в JDK, работа системного интерфейса требует реального смартфона.

- python3 -I -B qa/pair363.py запускает два процесса с отдельными временными профилями и таблицами. Нужен Python 3.10+.
- python3 -I -B qa/journal.py проверяет журнал и Java-клиент. J указывает на каталог bin JDK 21.
- python3 -I -B qa/https363.py проверяет TLS на временном сервере. Нужен openssl.
- qa/drafts.py, qa/connected.py и qa/reading.py используют Python Playwright с Chromium. Для дополнительной проверки распознавания QR нужен QR_CP как в peer.py.
- qa/pg363.py требует psycopg 3, PGBIN с PostgreSQL 17 и R с исходными деревьями socialnet, mango-messenger, mango-ecosystem и cloudbox в структуре стенда разработки. Запускается отдельный временный кластер. MANGO_PG_TMP позволяет выбрать каталог для него.
- node qa/extension.cjs работает с упакованным VSIX и имитацией интерфейса редактора. Проверяет сохранение и открытие черновиков, подтверждение с телефона и отказ при изменении документа.
