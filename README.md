# Mango

## Mango 38.3 Video Studio · предварительная версия

[Скачать комплект восстановления для Windows и Android · 812 КиБ](workshop-37.1/dist-383/Mango-38.3-Rebuild.zip?raw=1) · [Проверить SHA-256](workshop-37.1/dist-383/ARCHIVES-SHA256.txt)

Чтобы получить полный ZIP или подписанный APK, распакуйте комплект целиком. Понадобится исходный установочный файл Full для вашей платформы из [выпуска 38.2.1](https://github.com/andrk774/mango-web-agent/releases/tag/mango-v38.2.1), Python 3.11+ и zstd. [Команды восстановления](workshop-37.1/dist-383/README.md) работают без интернета.

Windows x64 и Mango Почта 2.3 для Android получили раздел «Связь и команды». Здесь можно открыть видеоредактор, выбрать голосовую запись и сверить обновления с каталогом NAS или USB. Студия сохраняет и принимает субтитры SRT. Обмен текстом в локальной сети требует отдельного Mango Messenger на Android, а перевод в «Фразе» — приложения Atlas-One с локальными моделями.

**Перед установкой сохраните монтаж в файл и отдельно скопируйте данные профиля.** Windows требует установленную 38.2.1 и создаёт соседнюю папку. На Android установите 2.3 поверх 2.2.1 с той же подписью, без удаления приложения и очистки данных.

[Как обновить и что проверено](workshop-37.1/docs/UPDATE-383-RU.md) · [Восстановить установщики из репозитория](workshop-37.1/dist-383/README.md) · [SHA-256](workshop-37.1/dist-383/SHA256SUMS.txt) · [Проверки на тестовых устройствах](workshop-37.1/docs/DEVICE-383-RU.md) · [Связь по Wi-Fi](workshop-37.1/docs/MESH-383-RU.md) · [Перевод субтитров](workshop-37.1/docs/SRT-383-RU.md) · [Независимая проверка проекта](workshop-37.1/docs/REVIEW-383-RU.md)

## Mango 38.2.1 Video Studio · предварительный выпуск

Исправлены задержка второго видеослоя, пропуски кадров при перемотке и провал звука после разрезания. При распознавании одного клипа сохраняются субтитры за его пределами. После замены непустого проекта можно выбрать **Проект → Вернуть предыдущий монтаж**.

| Платформа | Файл | Как обновить |
| --- | --- | --- |
| Windows x64 | [Полное обновление 38.2.1](https://github.com/andrk774/mango-web-agent/releases/download/mango-v38.2.1/Mango-38.2.1-Update-Full.zip) | Требуется установленная **38.2**. Распакуйте архив отдельно, перетащите папку 38.2 на `Update-Mango-38.2.1.cmd` и запустите `Start-Mango-38.2.1-Offline.cmd` в новой папке. Сохраните прежние каталоги. |
| Android 10+ | [Mango Почта 2.2.1 Full](https://github.com/andrk774/mango-web-agent/releases/download/mango-v38.2.1/Mango-Mail-2.2.1-Full.apk) | Установите поверх **2.2** с той же подписью. Не удаляйте приложение и не очищайте данные. |

Сначала сохраните проект с исходниками в отдельный файл и сделайте резервную копию профиля. [Инструкция и результаты проверки](https://github.com/andrk774/mango-web-agent/blob/mango-v38.2.1/workshop-37.1/docs/UPDATE-3821-RU.md) · [SHA-256](https://github.com/andrk774/mango-web-agent/releases/download/mango-v38.2.1/SHA256SUMS.txt) · [Выпуск](https://github.com/andrk774/mango-web-agent/releases/tag/mango-v38.2.1)

## Mango 38.2 Video Studio · предварительный выпуск

Откройте **Видеомонтаж**, чтобы собрать ролик из видео, фото и звука, добавить титры и распознать русскую речь. Студия работает на устройстве без регистрации, платной подписки и внешних API. Для проекта доступны шесть дорожек, до трёх минут и 120 МиБ исходников. Экспорт MP4 и WebM зависит от кодеков устройства.

| Платформа | Файл | Переход с прежней версии |
| --- | --- | --- |
| Windows x64 | [Полное обновление 38.2](https://github.com/andrk774/mango-web-agent/releases/download/mango-v38.2/Mango-38.2-Update-Full.zip) | Требуется **38.1.1 r3**. Распакуйте отдельно и перетащите папку r3 на `Update-Mango-38.2.cmd`. Сохраните старую папку. |
| Android 10+ | [Mango Почта 2.2 Full](https://github.com/andrk774/mango-web-agent/releases/download/mango-v38.2/Mango-Mail-2.2-Full.apk) | Установите поверх **2.1.2** с той же подписью. Не удаляйте приложение и не очищайте данные. |

Перед установкой сделайте резервную копию. [Инструкция, ограничения и проверка](https://github.com/andrk774/mango-web-agent/blob/mango-v38.2/workshop-37.1/docs/UPDATE-382-RU.md) · [SHA-256](https://github.com/andrk774/mango-web-agent/releases/download/mango-v38.2/SHA256SUMS.txt) · [Выпуск 38.2](https://github.com/andrk774/mango-web-agent/releases/tag/mango-v38.2)

## Mango 38.1.1 r3 · предварительный выпуск

Установщик Windows поддерживает переход с 38.1, 38.1.1 и r2. На Android исправлены сохранение черновиков, работа со старыми записями и импорт CRM при смене профиля. В «Защите» убран предпросмотр старого документа при превышении лимита файлов.

| Платформа | Скачать | Как обновить |
| --- | --- | --- |
| Windows x64 | [Полный ZIP r3](https://github.com/andrk774/mango-web-agent/releases/download/mango-v38.1.1-r3/Mango-38.1.1-Update-Full-r3.zip) | Закройте Mango. Распакуйте ZIP отдельно. Перетащите текущую папку Mango на `Update-Mango-38.1.1.cmd`. После перехода с r2 запускайте `Start-Mango-38.1.1-Offline.cmd` в новой папке `Mango-38.1.1-r3`. |
| Android 10+ | [Mango Почта 2.1.2 · полный APK](https://github.com/andrk774/mango-web-agent/releases/download/mango-v38.1.1-r3/Mango-Mail-2.1.2-Full.apk) | Откройте APK поверх версии 2.1.1 и выберите «Обновить». При конфликте подписи остановитесь. |

Сделайте резервную копию. Сохраните прежние каталоги Windows с проектом и моделями. На Android не удаляйте приложение и не очищайте его данные. В оба пакета включены ClamAV 1.5.5 и три базы. Проверка файлов работает автономно. Обновление испытано на виртуальных машинах Windows и эмуляторе Android 14. Проверки на физических устройствах пока нет.

[Выпуск r3](https://github.com/andrk774/mango-web-agent/releases/tag/mango-v38.1.1-r3) · [Инструкция и результаты](workshop-37.1/docs/UPDATE-3811-R3-RU.md) · [SHA-256](workshop-37.1/dist-3811-r3/SHA256SUMS.txt) · [Проверка на оборудовании](workshop-37.1/docs/DEVICE-3811-R3-RU.md)

## Архив · Mango 38.1.1 и r2

Для Windows с Mango 38.1 и Android с «Mango Почтой» 2.1. Обновлена база ClamAV daily до 28227 от 31.12.2026. Исправлены потеря вложения при смене способа доставки, выбор профиля на телефоне и сдвиг столбцов при извлечении текста Excel. Проверка файлов выполняется на устройстве без облака, внешних API и оплаты.

Обе полные сборки содержат ClamAV 1.5.5 и базы main 63, daily 28227, bytecode 339. В исправленной сборке Windows r2 слово ERROR в пути к папке больше не мешает проверке файлов и переносу баз.

| Платформа | Загрузка | Установка |
| --- | --- | --- |
| Windows x64 | [Обновление с 38.1 · полный ZIP r2](https://github.com/andrk774/mango-web-agent/releases/download/mango-v38.1.1/Mango-38.1.1-Update-Full-r2.zip) | Распакуйте в отдельный каталог. Перетащите папку 38.1 на `Update-Mango-38.1.1.cmd`. В новой папке запустите `Start-Mango-38.1.1-Offline.cmd`. |
| Android 10+ | [Mango Почта 2.1.1 · полный APK](https://github.com/andrk774/mango-web-agent/releases/download/mango-v38.1.1/Mango-Mail-2.1.1-Full.apk) | Откройте APK поверх версии 2.1 и выберите «Обновить». При конфликте подписи остановитесь. |

Перед обновлением сохраните резервную копию. Оставьте старые папки Windows на месте. Не удаляйте приложение Android и не очищайте его данные. В **Защита → Базы** проверьте наличие main, daily и bytecode, затем запустите самопроверку. Базы обновляются вручную.

[Выпуск](https://github.com/andrk774/mango-web-agent/releases/tag/mango-v38.1.1) · [Инструкция](workshop-37.1/docs/UPDATE-3811-RU.md) · [Проверки](workshop-37.1/docs/CHECKS-3811-RU.md) · [Проверка на отдельном устройстве](workshop-37.1/docs/DEVICE-3811-RU.md) · [SHA-256 Windows r2](https://github.com/andrk774/mango-web-agent/releases/download/mango-v38.1.1/SHA256SUMS-r2.txt) · [SHA-256 исходных пакетов](https://github.com/andrk774/mango-web-agent/releases/download/mango-v38.1.1/SHA256SUMS.txt)

## Mango 38.1 Document Security · предыдущая версия

Откройте **Защита → Проверка → Выбрать файлы**. Mango ищет признаки макросов, встроенных объектов и внешних связей в документах Word, Excel и PowerPoint. Если доступен текст, его можно прочитать без запуска Office и сохранить в новом DOCX или TXT. Оформление и формулы в копию не переносятся. Проверка работает на устройстве без облака, внешних API и оплаты.

| Платформа | Скачать | Как установить |
| --- | --- | --- |
| Windows x64 с 38.0 | [Обновление · 23,0 МиБ](https://raw.githubusercontent.com/andrk774/mango-web-agent/mango-v38.1/workshop-37.1/dist-381/Mango-38.1-Update.zip) | Закройте Mango, распакуйте ZIP отдельно и перетащите папку 38.0 на `Update-Mango-38.1.cmd`. В новой папке запустите `Start-Mango-38.1-Offline.cmd`. |
| Android 10+ | [Mango Почта 2.1 · 43,0 МиБ](https://raw.githubusercontent.com/andrk774/mango-web-agent/mango-v38.1/workshop-37.1/dist-381/Mango-Mail-2.1.apk) | Установите APK поверх 2.0, сохранив приложение и его данные. В «Почте» нажмите **Проверить вложение** и выберите файл на телефоне. |

Перед обновлением сделайте резервную копию. Сохраните прежние папки Windows с проектом и моделями. При несовпадении подписи Android остановите установку. Комплектная база ClamAV daily от 13.12.2026 устарела. Проверьте базы перед работой с важными документами.

[Инструкция](workshop-37.1/MANGO-38.1-RU.md) · [Проверки и снимки экрана](workshop-37.1/docs/CHECKS-381-RU.md) · [SHA-256](workshop-37.1/dist-381/SHA256SUMS.txt)

## Mango 38.0 Security · предварительный выпуск

Откройте **Защита → Безопасность**, чтобы запустить самопроверку, посмотреть структуру документа или восстановить файлы из подборки Mango. В Windows можно ограничить доступ к локальным моделям и веб-агенту. В Android можно сверить подпись приложения и проверить разрешения. Для этих функций не нужны интернет, внешние API и подписка.

| Платформа | Скачать | Как установить |
| --- | --- | --- |
| Windows x64 с 37.9 | [Обновление · 23,1 МиБ](https://raw.githubusercontent.com/andrk774/mango-web-agent/mango-v38.0/workshop-37.1/dist-380/Mango-38.0-Update.zip) | Закройте Mango. Распакуйте обновление отдельно. Перетащите папку 37.9 на `Update-Mango-38.0.cmd`. В новой папке запустите `Start-Mango-38.0-Offline.cmd`. |
| Android 10+ | [Mango Почта 2.0 · тестовый APK · 42,9 МиБ](https://raw.githubusercontent.com/andrk774/mango-web-agent/mango-v38.0/workshop-37.1/dist-380/Mango-Mail-2.0.apk) | Откройте APK поверх 1.9 и выберите «Обновить». При конфликте подписи остановитесь. Не удаляйте приложение и не очищайте его данные. |

**Перед обновлением сделайте резервную копию проекта, профиля и важных файлов.** Сохраните прежние папки Windows с проектом и моделями. Если у вас установлены более свежие базы ClamAV, перенесите их по инструкции. В комплекте устаревшая `daily.cvd` от 13 декабря 2026 года.

[Инструкция](workshop-37.1/MANGO-38.0-RU.md) · [Проверки и снимки экрана](workshop-37.1/docs/CHECKS-380-RU.md) · [SHA-256](workshop-37.1/dist-380/SHA256SUMS.txt)

## Mango 37.9 · Рабочий стол Pro · предварительный выпуск

В **Рабочем столе** появились монитор нагрузки, карта занятого места и панель управления плеером. Откройте **Монитор → Процессы**, чтобы найти приложение по имени или PID. В **Место → Дубликаты** можно сравнить содержимое файлов, а в **Очистке** выбрать старые временные файлы Mango для удаления. Все эти действия работают на устройстве без стороннего аккаунта, подписки и внешних API.

| Платформа | Скачать | Как установить |
| --- | --- | --- |
| Windows x64 с 37.8 | [Обновление · 70,4 МиБ](https://raw.githubusercontent.com/andrk774/mango-web-agent/mango-v37.9/workshop-37.1/dist-379/Mango-37.9-Update.zip) | Закройте Mango, распакуйте обновление отдельно и перетащите папку 37.8 на `Update-Mango-37.9.cmd`. Для автономного запуска выберите `Start-Mango-37.9-Offline.cmd`. |
| Android 10+ | [Mango Почта 1.9 · тестовый APK · 42,9 МиБ](https://raw.githubusercontent.com/andrk774/mango-web-agent/mango-v37.9/workshop-37.1/dist-379/Mango-Mail-1.9.apk) | Установите поверх «Mango Почты» 1.8 через «Обновить». Пакет `app.mango.post`. При несовместимой подписи не удаляйте приложение и не очищайте его данные. |

**Перед обновлением сделайте резервную копию проекта, профиля и важных файлов.** Сохраните старую папку Windows, поскольку она может содержать проект и модели. База ClamAV daily в комплекте от 13 декабря 2026 года устарела. Проверьте и обновите базы перед использованием защиты.

[Инструкция](workshop-37.1/MANGO-37.9-RU.md) · [Проверки и снимки экрана](workshop-37.1/docs/CHECKS-379-RU.md) · [SHA-256](workshop-37.1/dist-379/SHA256SUMS.txt)

## Mango Web Agent 32.4 Business · предварительный выпуск

**Бизнес → Закупки и склад** сравнивает цены поставщиков с учётом упаковки и доставки, ведёт остатки по партиям и сверяет заказ, приёмку и счёт. В документах и закупках суммы в UZS, RUB, USD и EUR считаются отдельно. Распознавание узбекского текста, сканирование штрихкодов и перенос заказов через QR или JSON работают без облака, внешних API и подписки.

| Устройство | Скачать |
| --- | --- |
| Windows с 32.3 | [Обновление · 4,6 МиБ](https://raw.githubusercontent.com/andrk774/mango-web-agent/web-agent-v32.4/dist-web324/Mango-Web-Agent-32.4-Update.zip) |
| Android 10+ | [Mobile Bridge 0.12.12 · тестовый APK · 69,9 МиБ](https://raw.githubusercontent.com/andrk774/mango-web-agent/web-agent-v32.4/dist-web324/Mango-Mobile-Bridge-0.12.12.apk) |
| Новая установка Windows x64 | [Программа · 77,1 МиБ](https://raw.githubusercontent.com/andrk774/mango-web-agent/web-agent-v32.4/dist-web324/Mango-Web-Agent-32.4.zip) и [среда Windows · 87,0 МиБ](https://raw.githubusercontent.com/andrk774/mango-web-agent/web-agent-v32.1.1/dist-web3211/Mango-Web-Agent-32.1.1-Windows-x64.zip) |

Перед обновлением в разделе **«Обмен»** выполните **«Сохранить JSON»** и **«Сохранить инструменты»**. Вынесите оба файла за пределы приложения. В Windows также остановите сервер и скопируйте программу и весь профиль с базой. На Android установите APK поверх 0.12.11 через «Обновить». При конфликте подписи или более новой установленной версии остановитесь. Сохраните прежнее приложение и его данные.

[Установка, проверки и снимки экранов](dist-web324/README.md) · [Контрольные суммы](dist-web324/SHA256SUMS.txt) · [Пример закупки](agent32/MANGO32.4_RU.md) · [Huawei и восемь других производителей](agent32/VENDORS324_RU.md)

## Mango Web Agent 32.3 Business

В **Бизнес · документы и продажи → Ещё** появились Авитолог, фотостудия, справочник, таблицы, чтение и веб-проекты. Они обрабатывают локальные файлы без облака, ключей внешних сервисов и подписки. Для публикации на Авито нужен сам сайт. На ПК можно открыть выбранные материалы для локального клиента MCP в режиме чтения.

| Устройство | Файлы |
| --- | --- |
| Windows с 32.2 | [Обновление · 383 КиБ](https://raw.githubusercontent.com/andrk774/mango-web-agent/web-agent-v32.3/dist-web323/Mango-Web-Agent-32.3-Update.zip) |
| Android 10+ | [Mobile Bridge 0.12.11 · тестовый APK · 65,2 МиБ](https://raw.githubusercontent.com/andrk774/mango-web-agent/web-agent-v32.3/dist-web323/Mango-Mobile-Bridge-0.12.11.apk) |
| Новая установка Windows x64 | [Программа · 72,9 МиБ](https://raw.githubusercontent.com/andrk774/mango-web-agent/web-agent-v32.3/dist-web323/Mango-Web-Agent-32.3.zip) и [среда Windows x64 · 87,0 МиБ](https://raw.githubusercontent.com/andrk774/mango-web-agent/web-agent-v32.1.1/dist-web3211/Mango-Web-Agent-32.1.1-Windows-x64.zip) |

**Сохраните копию данных до установки.** Остановите Mango. В Windows перетащите штатную папку 32.2 с `app.py` на распакованный `Update.cmd`. На Android выберите «Обновить» поверх 0.12.10. При конфликте подписи остановитесь. Не удаляйте приложение и не очищайте данные.

[Установка, проверки и снимки экрана](dist-web323/README.md) · [Функции и локальный MCP](agent32/MANGO32.3_RU.md) · [SHA-256](dist-web323/SHA256SUMS.txt) · [История выпусков](https://github.com/andrk774/mango-web-agent/releases)

![Инструменты Mango Business 32.3](dist-web323/screens/suite-hub.png)

## Mango Web Agent 32.2 Business

Предварительный выпуск для документов и учёта. Откройте **Бизнес · документы и счета**, загрузите PDF, фотографию или таблицу, проверьте распознанные позиции и подтвердите запись. Тексты, расчёты и отчёты остаются на устройстве. Для этого раздела не нужны подписка, облако и ключи внешних сервисов.

| Устройство или задача | Загрузка |
| --- | --- |
| Windows с версии 32.1.1 | [Обновление · 39,6 МиБ](https://raw.githubusercontent.com/andrk774/mango-web-agent/web-agent-v32.2/dist-web322/Mango-Web-Agent-32.2-Update.zip) |
| Windows x64 с нуля | [Программа · 72,8 МиБ](https://raw.githubusercontent.com/andrk774/mango-web-agent/web-agent-v32.2/dist-web322/Mango-Web-Agent-32.2.zip) и [среда Windows x64 · 87,0 МиБ](https://raw.githubusercontent.com/andrk774/mango-web-agent/web-agent-v32.1.1/dist-web3211/Mango-Web-Agent-32.1.1-Windows-x64.zip) |
| Microsoft MarkItDown 0.1.10 для Windows x64 | [Дополнительный конвертер · 41,3 МиБ](https://raw.githubusercontent.com/andrk774/mango-web-agent/web-agent-v32.2/dist-web322/Mango-MarkItDown-32.2-Windows-x64.zip) |
| Android 10+ | [Mobile Bridge 0.12.10 · тестовый APK · 65,1 МиБ](https://raw.githubusercontent.com/andrk774/mango-web-agent/web-agent-v32.2/dist-web322/Mango-Mobile-Bridge-0.12.10.apk) |

**Перед обновлением сделайте резервную копию.** Пакет Windows рассчитан на исходную 32.1.1. На Android выбирайте «Обновить». При конфликте подписи не удаляйте действующее приложение.

[Инструкция и снимки экранов](dist-web322/README.md) · [Скачать учебный счёт](https://raw.githubusercontent.com/andrk774/mango-web-agent/web-agent-v32.2/dist-web322/Example-T901.pdf) · [SHA-256](dist-web322/SHA256SUMS.txt) · [Установка и откат](agent32/tools/webupdate322/README-RU.md)

![Сводка по учебному счёту](dist-web322/screens/business-desktop.png)

<details>
<summary>Загрузка PDF, проверка НДС и реестр в мобильном интерфейсе</summary>

| Текст из PDF | Сверка итогов | Запись в реестре |
| --- | --- | --- |
| ![Текст](dist-web322/screens/business-apk-preview.png) | ![Проверка](dist-web322/screens/business-apk-review.png) | ![Реестр](dist-web322/screens/business-apk-register.png) |

Мобильный вид в Chromium с ресурсами APK и учебными данными.

</details>

---

## Mango Web Agent 32.1.1 · Анализ без сети

Сравнивайте цены с доставкой, читайте сохранённые страницы и находите изменения между версиями. Все 17 инструментов в разделе **Анализ без сети** работают локально без регистрации, платных ключей и внешних сервисов.

| Задача | Скачать |
| --- | --- |
| Обновить исходную версию 32.1 | [Обновление с 32.1 · 741 КиБ](https://raw.githubusercontent.com/andrk774/mango-web-agent/web-agent-v32.1.1/dist-web3211/Mango-Web-Agent-32.1.1-Update.zip) |
| Windows x64 · первый запуск | [Программа · 33,3 МиБ](https://raw.githubusercontent.com/andrk774/mango-web-agent/web-agent-v32.1.1/dist-web3211/Mango-Web-Agent-32.1.1.zip) и [Windows x64 · Python и библиотеки · 87,0 МиБ](https://raw.githubusercontent.com/andrk774/mango-web-agent/web-agent-v32.1.1/dist-web3211/Mango-Web-Agent-32.1.1-Windows-x64.zip) |
| Работать без сервера и установки | [Автономный HTML · 31 КиБ](https://raw.githubusercontent.com/andrk774/mango-web-agent/web-agent-v32.1.1/dist-web3211/Mango-Web-Agent-32.1.1.html) |
| Android 10+ · Mobile Bridge 0.12.9 | [Тестовый APK · 19,9 МиБ](https://raw.githubusercontent.com/andrk774/mango-web-agent/web-agent-v32.1.1/dist-web3211/Mango-Mobile-Bridge-0.12.9.apk) |

[Установка, проверка и снимки экранов](dist-web3211/README.md) · [SHA-256](dist-web3211/SHA256SUMS.txt) · [Отчёт со скриншотами](https://raw.githubusercontent.com/andrk774/mango-web-agent/web-agent-v32.1.1/dist-web3211/Mango-32.1.1-Report-RU.html)

Перед обновлением сделайте отдельную копию программы и данных. APK подписан тестовым сертификатом Mobile Bridge 0.12.8. Обновление на устройстве пока не подтверждено. При отказе Android сохраните прежнюю установку и её данные.

![Сравнение цен с учётом доставки в Mango Web Agent](dist-web3211/screens/offline-pc.png)

## Mango Web Agent 32.1 · Анализ сайтов

[Обновление с Web Agent 32, 431 КиБ](dist-web321/Mango-Web-Agent-32.1-Update.zip) · [Полные исходники, 32,9 МиБ](dist-web321/Mango-Web-Agent-32.1.zip) · [SHA-256](dist-web321/SHA256SUMS.txt) · [Как установить](agent32/MANGO32.1_RU.md) · [Снимки и проверки](dist-web321/README.md)

В **Браузер → Открыть демо** можно прочитать статью, скачать автономную копию, проверить страницу или начать наблюдение за ценой. Выберите **Следить → Цены с валютой**, введите `.price` и нажмите **Предпросмотр**. В примере появится цена 980 ₽.

В **ИИ-центр → Навыки → Анализ сайтов** появились [восемь новых инструкций](agent32/SKILLS_HUB_RU.md). Выберите **С примером**, добавьте материалы и проверьте выбранную модель. В отдельной подборке можно найти 24 внешние инструкции GitHub.

[![Mango Web Agent 32.1. Браузер и четыре инструмента страницы](dist-web321/screens/tools.png)](dist-web321/README.md)

<details>
<summary>Новые навыки и мобильный интерфейс</summary>

![Восемь навыков анализа сайтов](dist-web321/screens/site-skills.png)

| Инструменты страницы | Наблюдение за ценой | Проверка страницы |
| --- | --- | --- |
| ![Браузер](dist-web321/screens/mobile-tools.png) | ![Предпросмотр](dist-web321/screens/mobile-watch.png) | ![Проверки](dist-web321/screens/mobile-audit.png) |

</details>

Обновление подходит для оригинального архива исходников **Mango-Web-Agent-32.zip**. Сохраните резервную копию, закройте сервер и распакуйте обновление отдельно от него. Для полной версии понадобятся Python, зависимости и Chromium. Локальную модель можно подключить отдельно. Для получения страниц с внешних сайтов нужен интернет.


## Mango 37.8 · Рабочий стол

[Обновление для Windows x64](workshop-37.1/dist-378/Mango-37.8-Update.zip) · [Mango Почта 1.8 для Android 10+](workshop-37.1/dist-378/Mango-Mail-1.8.apk) · [SHA-256](workshop-37.1/dist-378/SHA256SUMS.txt)

Откройте **Рабочий стол**, выберите папку и посмотрите, как Mango предлагает распределить ярлыки по группам. Оригиналы останутся на месте. Из результатов поиска можно запустить ClamAV. В этом же разделе есть сейф с паролем, виджеты, темы и снимки раскладки. Для работы не нужны внешние сервисы или оплата.

Перед установкой сохраните резервные копии. В Windows распакуйте обновление отдельно и перетащите прежнюю папку на `Update-Mango-37.8.cmd`. Сохраните предыдущую установку. На Android установите APK поверх 1.7. Сейф привязан к ключу устройства. Встроенная база daily от 13 декабря 2026 года устарела, обновите её вручную.

[Инструкция и ограничения](workshop-37.1/MANGO-37.8-RU.md) · [Снимки и тесты](workshop-37.1/docs/CHECKS-378-RU.md) · [Сравнение с iTop](workshop-37.1/docs/ITOP-EASY-DESKTOP-RU.md) · [Исходники движка](workshop-37.1/dist-377/Mango-37.7-Android-ClamAV-Source.zip)

[![Рабочий стол Mango 37.8 на ПК](workshop-37.1/docs/screenshots/mango378/pc-desk.png)](workshop-37.1/docs/CHECKS-378-RU.md)

<details>
<summary>Телефон, раскладка, оформление, сейф и проверка файла</summary>

| Android | Порядок групп | Тёмная тема |
| --- | --- | --- |
| ![Стол Android](workshop-37.1/docs/screenshots/mango378/android-desk.png) | ![Настройка групп](workshop-37.1/docs/screenshots/mango378/android-layout.png) | ![Тема Сумерки](workshop-37.1/docs/screenshots/mango378/android-style.png) |

![Группы и снимки раскладки на ПК](workshop-37.1/docs/screenshots/mango378/pc-layout.png)
![Выбор темы](workshop-37.1/docs/screenshots/mango378/pc-style.png)
![Создание защищённой папки](workshop-37.1/docs/screenshots/mango378/pc-vault.png)
![Результат проверки файла в ClamAV](workshop-37.1/docs/screenshots/mango378/pc-scan.png)

</details>

## Mango 37.7 · Защита с ClamAV

[Обновление Windows x64](workshop-37.1/dist-377/Mango-37.7-Update.zip) · [Android 10+ ARM64 и x86-64](workshop-37.1/dist-377/Mango-Mail-1.7.apk) · [Дополнительная база main](workshop-37.1/dist-377/Mango-37.7-ClamAV-main63.zip) · [База bytecode для Android](workshop-37.1/ClamAV/database/bytecode.cvd)

Откройте **Защита → Базы → Самопроверка**, затем выберите файлы. ClamAV 1.5.5 работает по запросу без облака, внешних API и подписок. Доступна проверка до 32 файлов по 32 МиБ, включая поддерживаемые архивы. **База daily от 13.12.2026 старше недели.** Перенесите обновлённые подписанные базы с доверенного компьютера. Оставьте системную защиту включённой.

На Windows обновление создаёт новую папку рядом с предыдущей установкой. На Android установите APK поверх «Mango Почты» 1.6. Перед обновлением сохраните копии важных данных. Компактный APK содержит daily. Для дополнения извлеките main.cvd из ZIP, затем выберите в «Базах» main.cvd и bytecode.cvd по отдельности.

[Установка и ограничения](workshop-37.1/MANGO-37.7-RU.md) · [Проверки и снимки экрана](workshop-37.1/docs/CHECKS-377-RU.md) · [SHA-256](workshop-37.1/dist-377/SHA256SUMS.txt) · [Исходники ClamAV и libiconv](workshop-37.1/dist-377/Mango-37.7-Android-ClamAV-Source.zip) · [Лицензия](workshop-37.1/ClamAV/COPYING.txt)

[![Проверка ZIP и обычного файла в Mango 37.7](workshop-37.1/docs/screenshots/mango377/Scan.png)](workshop-37.1/docs/CHECKS-377-RU.md)

## Mango 37.6 · Защита

[Обновление Windows x64](workshop-37.1/dist-376/Mango-37.6-Update.zip) · [Mango Почта 1.6 для Android](workshop-37.1/dist-376/Mango-Mail-1.6.apk) · [Инструкция](workshop-37.1/MANGO-37.6-RU.md) · [Результаты проверок](workshop-37.1/docs/CHECKS-376-RU.md) · [SHA-256](workshop-37.1/dist-376/SHA256SUMS.txt)

Откройте **Защита** на ПК или в Mango Почте. Выберите файлы, проверьте текст сообщения и домены, сравните проект с резервной копией. В разделе **Базы** можно загрузить свой список SHA-256 и доменов из файла. Проверки выполняются на устройстве без облачной учётной записи, внешних API и подписок.

[![На тестовых данных обнаружены запрос кода и совпадение с локальным списком](workshop-37.1/docs/screenshots/mango376/Check.png)](workshop-37.1/MANGO-37.6-RU.md)

[Android](workshop-37.1/docs/screenshots/mango376/GuardMobile.png) · [Разрешения приложения](workshop-37.1/docs/screenshots/mango376/Permissions.png) · [Карантин](workshop-37.1/docs/screenshots/mango376/Vault.png) · [Сравнение проекта](workshop-37.1/docs/screenshots/mango376/Projects.png)

**Важно.** Правила срабатывают по запросу и при просмотре вложений на ПК. Карантин изолирует копию и блокирует совпадающие вложения в почте этого профиля. Исходный файл остаётся на устройстве. Сохраняйте системную антивирусную защиту включённой.

**Переход с предыдущей версии.** Сделайте копию проекта и профиля. В Windows распакуйте ZIP и перетащите папку 37.2 Automation R2, 37.3, 37.4, 37.5 или 37.5.1 на `Update-Mango-37.6.cmd`. Сохраните папки старых версий. На Android установите APK поверх Mango Почты 1.5.1 без очистки данных.

## Mango 37.5.1 · Сохранение проектов и проверка размеров

[Обновление для Windows x64](workshop-37.1/dist-3751/Mango-37.5.1-Update.zip) · [Mango Почта 1.5.1 для Android](workshop-37.1/dist-3751/Mango-Mail-1.5.1.apk) · [Инструкция](workshop-37.1/MANGO-37.5.1-RU.md) · [Проверки](workshop-37.1/docs/CHECKS-3751-RU.md) · [SHA-256](workshop-37.1/dist-3751/SHA256SUMS.txt)

В Forma 3D при правке размеров появляется предупреждение. Нажмите **Применить**, чтобы перестроить деталь и включить экспорт, или **Отменить ввод**, чтобы оставить прежнюю геометрию. В студии анимации можно сохранить сценарий ещё до создания сцен.

[![Новый диаметр 96 мм ожидает применения. Экспорт старого фланца на 90 мм заблокирован.](workshop-37.1/docs/screenshots/mango3751/pending.png)](workshop-37.1/MANGO-37.5.1-RU.md)

[Доставка на ПК](workshop-37.1/docs/screenshots/mango3751/FinalDelivery.png) · [Письмо на телефоне](workshop-37.1/docs/screenshots/mango3751/Phone.png) · [Мобильный редактор](workshop-37.1/docs/screenshots/mango3751/forma375.png) · [Сцена с вращением детали](workshop-37.1/docs/screenshots/mango3751/scene375.png)

**Перед обновлением** сделайте резервную копию проекта и профиля. В Windows распакуйте ZIP отдельно и перетащите папку 37.5, 37.4, 37.3 или 37.2 Automation R2 на `Update-Mango-37.5.1.cmd`. Сохраните старые папки с моделями и проектами. На Android установите APK поверх Mango Почты 1.5 без удаления приложения.

## Mango 37.5 · Forma 3D Pro

[Обновление Windows](workshop-37.1/dist-375/Mango-37.5-Update.zip) · [Mango Почта 1.5 для Android](workshop-37.1/dist-375/Mango-Mail-1.5.apk) · [Инструкция](workshop-37.1/MANGO-37.5-RU.md) · [Проверки](workshop-37.1/docs/CHECKS-375-RU.md) · [SHA-256](workshop-37.1/dist-375/SHA256SUMS.txt)

Введите «Шестерня 20 зубьев, модуль 2, толщина 8, отверстие 8» и нажмите **Построить**. Выберите один из 11 видов деталей, уточните размеры, проверьте сетку и откройте чертёж. В **GPU Center Pro** можно сравнить CPU и WebGL 2. Кнопка **В анимацию** передаёт ракурсы в студию. Для этого не нужны подписка, внешний сервис или подключение к интернету.

[![Форма шестерни с размерами и инструментами экспорта](workshop-37.1/docs/screenshots/mango375/gear.png)](workshop-37.1/MANGO-37.5-RU.md)

[Фланец](workshop-37.1/docs/screenshots/mango375/forma.png) · [GPU Center Pro](workshop-37.1/docs/screenshots/mango375/power.png) · [Интерфейс Android](workshop-37.1/docs/screenshots/mango375/android.png) · [Чертёж](workshop-37.1/docs/screenshots/mango375/drawing.png) · [Студия анимации](workshop-37.1/docs/screenshots/mango375/animation.png)

**Пример шестерни** · [Редактируемая деталь](workshop-37.1/docs/screenshots/mango375/Mango-Gear.forma.json) · [STL](workshop-37.1/docs/screenshots/mango375/Mango-Gear.stl) · [GLB](workshop-37.1/docs/screenshots/mango375/Mango-Gear.glb) · [SVG](workshop-37.1/docs/screenshots/mango375/Mango-Gear.svg) · [Ролик MP4](workshop-37.1/docs/screenshots/mango375/Mango-Gear.mp4) · [Проект ролика](workshop-37.1/docs/screenshots/mango375/Mango-Gear.motion.json)

**Обновление** подходит для Windows 37.4, 37.3 и 37.2 Automation R2. Сделайте резервную копию. Распакуйте ZIP отдельно и перетащите прежнюю папку на Update-Mango-37.5.cmd. Сохраните предыдущие папки. Запустите Start-Mango-37.5-Offline.cmd из новой папки. Android APK можно установить поверх Mango Почты 1.4 с тем же сертификатом. Проверки проводились в Linux и Chromium с имитацией функций Android.

[Исходный код и лицензия Sculta](workshop-37.1/Source/SCULTA-RU.md) · [Сборка Android](workshop-37.1/Source/mango-mail/README.md) · [Сборка Windows](workshop-37.1/tools/update375/portable.py)

## Mango 37.4 · Студия анимации

[Обновление Windows с 37.3 или 37.2 Automation R2](workshop-37.1/dist-374/Mango-37.4-Update.zip) · [Mango Почта 1.4 для Android](workshop-37.1/dist-374/Mango-Mail-1.4.apk) · [Установка и работа](workshop-37.1/MANGO-37.4-RU.md) · [Проверки](workshop-37.1/docs/CHECKS-374-RU.md) · [SHA-256](workshop-37.1/dist-374/SHA256SUMS.txt)

Вставьте текст в «Сценарий», нажмите «Создать сцены» и выберите оформление. Студия рисует на устройстве. В ней 83 пресета для восьми сюжетов, графики из ваших чисел, субтитры, ключевые кадры и три вида перехода. Для озвучки используйте установленный офлайн-голос или свою запись. Можно передать текст из фабрики агентов и перенести проект с компьютера на телефон файлом .motion.json.

[![Студия анимации на компьютере](workshop-37.1/docs/screenshots/mango374/studio.png)](workshop-37.1/MANGO-37.4-RU.md)

[Пример ролика «Первые лучи» без звука](workshop-37.1/docs/screenshots/mango374/Sunrise.mp4) · [Открыть его проект в студии](workshop-37.1/docs/screenshots/mango374/Sunrise.motion.json) · [Вид на Android](workshop-37.1/docs/screenshots/mango374/android.png) · [Пример графика](workshop-37.1/docs/screenshots/mango374/chart.png)

**Обновление.** Сохраните резервную копию. На Windows распакуйте ZIP отдельно, перетащите старую папку на Update-Mango-37.4.cmd и оставьте её на месте. Запустите Start-Mango-37.4-Offline.cmd из новой папки. На Android установите APK поверх версии 1.3 с тем же сертификатом. Проверки проводились в Linux и Chromium. Кодеки и голос зависят от системы.

## Mango 37.3 · Windows x64 и Android

[Обновление Windows с 37.2](workshop-37.1/dist-373/Mango-37.3-Update.zip) · [Mango Почта 1.3 для Android](workshop-37.1/dist-373/Mango-Mail-1.3.apk) · [Инструкция](workshop-37.1/MANGO-37.3-RU.md) · [Проверки](workshop-37.1/docs/CHECKS-373-RU.md) · [SHA-256](workshop-37.1/dist-373/SHA256SUMS.txt)

**Обновление Windows.** Закройте приложение и сохраните резервную копию проекта и профиля. Распакуйте малый ZIP отдельно. Перетащите прежнюю полную папку Mango 37.2 на Update-Mango-37.3.cmd. Сохраните старую папку, к ней привязан проект. Подробности приведены в [руководстве по обновлению](workshop-37.1/tools/update373/README-RU.md).

**Первая установка.** В копии репозитория откройте workshop-37.1 и запустите Start-Mango-37.3-Offline.cmd. Поддерживается Windows x64. Для связи с телефоном используйте Start-Mango-37.3.cmd и раздел «ID и устройства». Подключите оба устройства к одной доверенной сети, отсканируйте QR и разрешите почту.

**Android 10 и новее.** Установите APK поверх версии 1.2. Сверьте подпись в [инструкции](workshop-37.1/MANGO-37.3-RU.md). При ошибке совместимости сохраните установленное приложение и его данные.

В разделе «Инструменты» можно проанализировать локальную копию сайта, вести журнал цитирований, сверить прайсы, обработать фото, послушать свою музыку и сопоставить запись трафика с очередью доставки. В «Бизнесе» доступны клиенты, расписание, отчёты и сценарии. Снимки ниже сделаны с учебными данными.

[![Диагностика доставки и локальная сводка](workshop-37.1/docs/screenshots/mango-37.3/Delivery.png)](workshop-37.1/docs/screenshots/mango-37.3/Delivery.png)

| Сценарии на телефоне | Плеер с соседними обложками | Синхронный текст |
|---|---|---|
| ![Сценарии](workshop-37.1/docs/screenshots/mango-37.3/mobile-flows.png) | ![Обложки](workshop-37.1/docs/screenshots/mango-37.3/player-mobile.png) | ![Текст](workshop-37.1/docs/screenshots/mango-37.3/player-lyrics.png) |

[GeoRank](workshop-37.1/docs/screenshots/mango-37.3/GeoRank.png) · [Каталог](workshop-37.1/docs/screenshots/mango-37.3/Catalog.png) · [Все снимки 37.3](workshop-37.1/docs/screenshots/mango-37.3) · [Расширение Chrome и Edge](workshop-37.1/tools/site-data373/README-RU.md)

## Версия 37.2 и прежние выпуски

[Mango 37.2 · Автономный центр](workshop-37.1/OFFLINE-RU.md) · [Обновление Windows](workshop-37.1/dist-372/Mango-37.2.zip) · [Mango Почта 1.2 для Android](workshop-37.1/dist-372/Mango-Mail-1.2.apk) · [Проверки](workshop-37.1/dist-372/CHECKS-RU.md)

## Галерея Mango 37.2

[![Обзор рабочего центра Mango 37.2 с показателями компьютера и меню разделов](workshop-37.1/docs/screenshots/mango-37.2/01-overview.jpg)](workshop-37.1/docs/screenshots/mango-37.2/01-overview.jpg)

В галерее **41 снимок** с учебными данными. Разверните нужную группу и нажмите на изображение, чтобы открыть его в полном размере.

<details>
<summary><strong>Рабочий центр</strong> · Заметки, курсы, документы, ИИ-агенты и Git</summary>

<table>
  <tr>
    <td width="50%" align="center">
      <a href="workshop-37.1/docs/screenshots/mango-37.2/02-offline-center.jpg"><img src="workshop-37.1/docs/screenshots/mango-37.2/02-offline-center.jpg" alt="Файлы, книги, карты и отчёты по выбранной папке."></a><br>
      <strong>Автономный центр</strong>
    </td>
    <td width="50%" align="center">
      <a href="workshop-37.1/docs/screenshots/mango-37.2/03-knowledge-base.jpg"><img src="workshop-37.1/docs/screenshots/mango-37.2/03-knowledge-base.jpg" alt="Редактор Markdown, связи между заметками и журнал проекта."></a><br>
      <strong>База знаний</strong>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <a href="workshop-37.1/docs/screenshots/mango-37.2/04-inbox.jpg"><img src="workshop-37.1/docs/screenshots/mango-37.2/04-inbox.jpg" alt="Папки, черновик письма и выбор способа доставки."></a><br>
      <strong>Входящие</strong>
    </td>
    <td width="50%" align="center">
      <a href="workshop-37.1/docs/screenshots/mango-37.2/05-courses.jpg"><img src="workshop-37.1/docs/screenshots/mango-37.2/05-courses.jpg" alt="Локальный PDF в окне урока с отметкой прохождения."></a><br>
      <strong>Курсы</strong>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <a href="workshop-37.1/docs/screenshots/mango-37.2/06-documents.jpg"><img src="workshop-37.1/docs/screenshots/mango-37.2/06-documents.jpg" alt="Открытие файла, редактор и передача текста команде."></a><br>
      <strong>Документы</strong>
    </td>
    <td width="50%" align="center">
      <a href="workshop-37.1/docs/screenshots/mango-37.2/07-ai-team.jpg"><img src="workshop-37.1/docs/screenshots/mango-37.2/07-ai-team.jpg" alt="Выбор навыка, задание и материалы для работы."></a><br>
      <strong>Команда ИИ</strong>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <a href="workshop-37.1/docs/screenshots/mango-37.2/08-agent-factory.jpg"><img src="workshop-37.1/docs/screenshots/mango-37.2/08-agent-factory.jpg" alt="Редактор команды и последовательности ролей."></a><br>
      <strong>Фабрика агентов</strong>
    </td>
    <td width="50%" align="center">
      <a href="workshop-37.1/docs/screenshots/mango-37.2/09-project-memory.jpg"><img src="workshop-37.1/docs/screenshots/mango-37.2/09-project-memory.jpg" alt="Заметки профиля и локальные проверки проекта."></a><br>
      <strong>Память и проверка</strong>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <a href="workshop-37.1/docs/screenshots/mango-37.2/10-worktrees.jpg"><img src="workshop-37.1/docs/screenshots/mango-37.2/10-worktrees.jpg" alt="Отдельная рабочая папка и редактор файла в тестовой ветке Git."></a><br>
      <strong>Рабочие ветки</strong>
    </td>
    <td width="50%" align="center">
      <a href="workshop-37.1/docs/screenshots/mango-37.2/11-speed-test.jpg"><img src="workshop-37.1/docs/screenshots/mango-37.2/11-speed-test.jpg" alt="Подготовка к измерению между ПК и телефоном в одной сети."></a><br>
      <strong>Тест сети</strong>
    </td>
  </tr>
</table>

</details>

<details>
<summary><strong>Автономный центр</strong> · Копии, версии, книги, карты и пакеты</summary>

<table>
  <tr>
    <td width="50%" align="center">
      <a href="workshop-37.1/docs/screenshots/mango-37.2/12-duplicates.jpg"><img src="workshop-37.1/docs/screenshots/mango-37.2/12-duplicates.jpg" alt="Два одинаковых учебных файла. Видно, какой останется на месте и какой можно отправить в карантин."></a><br>
      <strong>Копии</strong>
    </td>
    <td width="50%" align="center">
      <a href="workshop-37.1/docs/screenshots/mango-37.2/13-versions.jpg"><img src="workshop-37.1/docs/screenshots/mango-37.2/13-versions.jpg" alt="Одно имя и разное содержимое. Такие файлы требуют ручного сравнения."></a><br>
      <strong>Версии</strong>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <a href="workshop-37.1/docs/screenshots/mango-37.2/14-library.jpg"><img src="workshop-37.1/docs/screenshots/mango-37.2/14-library.jpg" alt="Локальные документы и справочник для чтения без интернета."></a><br>
      <strong>Библиотека</strong>
    </td>
    <td width="50%" align="center">
      <a href="workshop-37.1/docs/screenshots/mango-37.2/15-zim-reader.jpg"><img src="workshop-37.1/docs/screenshots/mango-37.2/15-zim-reader.jpg" alt="Статья из учебного справочника, поставляемого с обновлением."></a><br>
      <strong>Справочник ZIM</strong>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <a href="workshop-37.1/docs/screenshots/mango-37.2/16-maps.jpg"><img src="workshop-37.1/docs/screenshots/mango-37.2/16-maps.jpg" alt="Условный учебный маршрут из файла Trail.geojson."></a><br>
      <strong>Карты</strong>
    </td>
    <td width="50%" align="center">
      <a href="workshop-37.1/docs/screenshots/mango-37.2/17-search.jpg"><img src="workshop-37.1/docs/screenshots/mango-37.2/17-search.jpg" alt="Поиск по материалам подключённой папки."></a><br>
      <strong>Поиск</strong>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <a href="workshop-37.1/docs/screenshots/mango-37.2/18-packages.jpg"><img src="workshop-37.1/docs/screenshots/mango-37.2/18-packages.jpg" alt="Сборка и установка переносимых подборок материалов."></a><br>
      <strong>Пакеты</strong>
    </td>
    <td width="50%" align="center">
      <a href="workshop-37.1/docs/screenshots/mango-37.2/19-activity-log.jpg"><img src="workshop-37.1/docs/screenshots/mango-37.2/19-activity-log.jpg" alt="Записи о локальных действиях с файлами."></a><br>
      <strong>Журнал</strong>
    </td>
  </tr>
</table>

</details>

<details>
<summary><strong>Инструменты</strong> · Torrent, модели, устройства, GPU Center и физика</summary>

<table>
  <tr>
    <td width="50%" align="center">
      <a href="workshop-37.1/docs/screenshots/mango-37.2/20-torrent.jpg"><img src="workshop-37.1/docs/screenshots/mango-37.2/20-torrent.jpg" alt="Очередь загрузок в режиме «Только на устройстве»."></a><br>
      <strong>Mango Torrent</strong>
    </td>
    <td width="50%" align="center">
      <a href="workshop-37.1/docs/screenshots/mango-37.2/21-gguf-models.jpg"><img src="workshop-37.1/docs/screenshots/mango-37.2/21-gguf-models.jpg" alt="Интерфейс выбора локальных моделей и управления памятью."></a><br>
      <strong>Модели GGUF</strong>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <a href="workshop-37.1/docs/screenshots/mango-37.2/22-artex.jpg"><img src="workshop-37.1/docs/screenshots/mango-37.2/22-artex.jpg" alt="Подсказки, примеры голосовых команд и помощь на экране."></a><br>
      <strong>Artex · Голос и экран</strong>
    </td>
    <td width="50%" align="center">
      <a href="workshop-37.1/docs/screenshots/mango-37.2/23-devices.jpg"><img src="workshop-37.1/docs/screenshots/mango-37.2/23-devices.jpg" alt="Начальный экран привязки компьютера к локальному профилю."></a><br>
      <strong>ID и устройства</strong>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <a href="workshop-37.1/docs/screenshots/mango-37.2/24-mango-id.jpg"><img src="workshop-37.1/docs/screenshots/mango-37.2/24-mango-id.jpg" alt="Вид после входа в отдельный учебный профиль без подключения телефона."></a><br>
      <strong>Локальный Mango ID</strong>
    </td>
    <td width="50%" align="center">
      <a href="workshop-37.1/docs/screenshots/mango-37.2/25-mobile-service.jpg"><img src="workshop-37.1/docs/screenshots/mango-37.2/25-mobile-service.jpg" alt="Проверка драйверов и диагностика Android. Телефон не подключён."></a><br>
      <strong>Mobile Service</strong>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <a href="workshop-37.1/docs/screenshots/mango-37.2/26-gpu-center.jpg"><img src="workshop-37.1/docs/screenshots/mango-37.2/26-gpu-center.jpg" alt="Показания рабочей среды. Здесь доступен процессор, физическая видеокарта не обнаружена."></a><br>
      <strong>GPU Center</strong>
    </td>
    <td width="50%" align="center">
      <a href="workshop-37.1/docs/screenshots/mango-37.2/27-compute.jpg"><img src="workshop-37.1/docs/screenshots/mango-37.2/27-compute.jpg" alt="Параметры ускорения и выбор режима для локальных задач."></a><br>
      <strong>Вычисления</strong>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <a href="workshop-37.1/docs/screenshots/mango-37.2/28-cloth.jpg"><img src="workshop-37.1/docs/screenshots/mango-37.2/28-cloth.jpg" alt="Стенд Forma 3D с моделью ткани и настройками симуляции."></a><br>
      <strong>Физика · Ткань</strong>
    </td>
    <td width="50%" align="center">
      <a href="workshop-37.1/docs/screenshots/mango-37.2/29-particles.jpg"><img src="workshop-37.1/docs/screenshots/mango-37.2/29-particles.jpg" alt="Второй режим стенда с движущимися частицами."></a><br>
      <strong>Физика · Частицы</strong>
    </td>
  </tr>
</table>

</details>

<details>
<summary><strong>Мастерская</strong> · Studio, Artex UI, Академия, Forma 3D и Review</summary>

<table>
  <tr>
    <td width="50%" align="center">
      <a href="workshop-37.1/docs/screenshots/mango-37.2/30-workshop.jpg"><img src="workshop-37.1/docs/screenshots/mango-37.2/30-workshop.jpg" alt="Задачи, критерии и проверка изменений в демонстрационном проекте."></a><br>
      <strong>Мастерская</strong>
    </td>
    <td width="50%" align="center">
      <a href="workshop-37.1/docs/screenshots/mango-37.2/31-studio.jpg"><img src="workshop-37.1/docs/screenshots/mango-37.2/31-studio.jpg" alt="Настройки проекта сайта и предпросмотр."></a><br>
      <strong>Studio</strong>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <a href="workshop-37.1/docs/screenshots/mango-37.2/32-artex-ui.jpg"><img src="workshop-37.1/docs/screenshots/mango-37.2/32-artex-ui.jpg" alt="Примеры форм, жестов и взаимодействия с интерфейсом."></a><br>
      <strong>Artex UI</strong>
    </td>
    <td width="50%" align="center">
      <a href="workshop-37.1/docs/screenshots/mango-37.2/33-academy.jpg"><img src="workshop-37.1/docs/screenshots/mango-37.2/33-academy.jpg" alt="Создание учебных колод и повторение материала."></a><br>
      <strong>Академия</strong>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <a href="workshop-37.1/docs/screenshots/mango-37.2/34-forma-3d.jpg"><img src="workshop-37.1/docs/screenshots/mango-37.2/34-forma-3d.jpg" alt="Редактор 3D-объектов из базового комплекта Mango 37."></a><br>
      <strong>Forma 3D</strong>
    </td>
    <td width="50%" align="center">
      <a href="workshop-37.1/docs/screenshots/mango-37.2/35-review.jpg"><img src="workshop-37.1/docs/screenshots/mango-37.2/35-review.jpg" alt="Замечания к макету и сравнение версий из базового комплекта Mango 37."></a><br>
      <strong>Mango Review</strong>
    </td>
  </tr>
</table>

</details>

<details>
<summary><strong>На телефоне</strong> · Рабочий центр и Mango Почта 1.2</summary>

Первые два снимка показывают рабочий центр в браузере при ширине окна 412 пикселей. Ещё четыре показывают веб-интерфейс Android-приложения «Mango Почта» с учебными письмами.

<table>
  <tr>
    <td width="50%" align="center">
      <a href="workshop-37.1/docs/screenshots/mango-37.2/36-mobile-overview.jpg"><img src="workshop-37.1/docs/screenshots/mango-37.2/36-mobile-overview.jpg" alt="Рабочий центр в узком окне браузера шириной 412 пикселей."></a><br>
      <strong>Обзор на телефоне</strong>
    </td>
    <td width="50%" align="center">
      <a href="workshop-37.1/docs/screenshots/mango-37.2/37-mobile-offline.jpg"><img src="workshop-37.1/docs/screenshots/mango-37.2/37-mobile-offline.jpg" alt="Файлы и навигация на узком экране."></a><br>
      <strong>Автономный центр на телефоне</strong>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <a href="workshop-37.1/docs/screenshots/mango-37.2/38-mail-inbox.jpg"><img src="workshop-37.1/docs/screenshots/mango-37.2/38-mail-inbox.jpg" alt="Предпросмотр интерфейса APK 1.2 с учебным письмом."></a><br>
      <strong>Почта · Входящие</strong>
    </td>
    <td width="50%" align="center">
      <a href="workshop-37.1/docs/screenshots/mango-37.2/39-mail-outbox.jpg"><img src="workshop-37.1/docs/screenshots/mango-37.2/39-mail-outbox.jpg" alt="Локальная очередь отправки до появления связи."></a><br>
      <strong>Почта · Исходящие</strong>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <a href="workshop-37.1/docs/screenshots/mango-37.2/40-mail-drafts.jpg"><img src="workshop-37.1/docs/screenshots/mango-37.2/40-mail-drafts.jpg" alt="Сохранённое на устройстве письмо."></a><br>
      <strong>Почта · Черновики</strong>
    </td>
    <td width="50%" align="center">
      <a href="workshop-37.1/docs/screenshots/mango-37.2/41-mail-books.jpg"><img src="workshop-37.1/docs/screenshots/mango-37.2/41-mail-books.jpg" alt="Материалы для чтения и отметка о прохождении."></a><br>
      <strong>Почта · Книги</strong>
    </td>
  </tr>
</table>

</details>

## Версии и документация

[Mango 37.1 R2 для Windows и Android](workshop-37.1/README.md) · [Обновление Windows](workshop-37.1/dist-r2/Mango-37.1-R2.zip) · [Mango Почта 1.1 для Android](workshop-37.1/dist-r2/Mango-Mail-1.1.apk)

[Автонастройка GPU Center для Qwen, Forma 3D и ComfyUI](workshop-37.1/COMPUTE-RU.md) · [Обновление для R2 и Physics](workshop-37.1/dist-compute/Mango-37.1-Compute.zip)

[Стенд физики для GPU Center и Forma 3D](workshop-37.1/PHYSICS-RU.md) · [Обновление физики для 37.1 R2](workshop-37.1/dist-physics/Mango-37.1-Physics.zip)

[Мастерская 36.4, Web Agent 32, Mobile Bridge, Forma 3D и Control Deck](MANGO-36.4.md)

Предварительная версия `12.0.0-preview.2` объединяет браузер, ИИ-помощника и личную базу знаний. Веб-интерфейс доступен по пути `/agent/` после запуска приложения.

- [Руководство и запуск на компьютере](README_RU.md)
- [Возможности версии 12 и установка на Linux](MANGO12_RU.md)
- [Браузер, рабочие пространства и модели ИИ](MANGO11_RU.md)
- [Работа агента в открытой вкладке](TAB_AGENT_RU.md)
- [Настройка интеграций](INTEGRATIONS_RU.md)
- [Сторонние компоненты и лицензии](THIRD_PARTY.md)

## Проверка перед установкой

На Linux выполните в каталоге проекта следующую команду.

```sh
python3 install12.py --check
```

Команда проверяет целостность поставки и наличие системных программ. Она не устанавливает службу.

Модели, ключи внешних сервисов, профили браузера и пользовательские данные в репозиторий не входят. Порядок настройки описан в [руководстве](MANGO12_RU.md).
## Проверяемые улучшения интерфейса и жизненного цикла

В `workshop-37.1/server.py` добавлен явный CLI-импорт GGUF: `--model-url HTTPS_URL --model-sha256 SHA256 --model-bytes SIZE --model-name NAME.gguf`. Разрешены HTTPS Hugging Face и перечисленные CDN, включая redirects. Частичная загрузка продолжается через Range; ожидаемые размер, SHA-256 и заголовок GGUF проверяются перед атомарным включением в каталог GPU-Models. Отмена сохраняет `.part`, неверная сумма изолирует файл. Эксклюзивная блокировка ОС предотвращает параллельную запись и освобождается при завершении процесса; небольшой файл `.download.lock` остаётся для безопасных повторных запусков. Если сохранилась блокировка старого формата, команда попросит сначала завершить другие загрузки и переименовать именно этот файл, сохранив `.part`. Существующий benchmark уже сообщает фактический backend/контекст/пиковую память и не заменён. Проверки `qa/test_model_download.py` и `qa/compute_tests.py` используют fixtures; реальные модели не скачивались.
