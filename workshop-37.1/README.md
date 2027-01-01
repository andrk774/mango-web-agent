# Mango

## Mango 38.3 Video Studio · предварительная версия

[Скачать комплект восстановления для Windows и Android · 812 КиБ](dist-383/Mango-38.3-Rebuild.zip?raw=1) · [Проверить SHA-256](dist-383/ARCHIVES-SHA256.txt)

Чтобы получить полный ZIP или подписанный APK, распакуйте комплект целиком. Понадобится исходный установочный файл Full для вашей платформы из [выпуска 38.2.1](https://github.com/andrk774/mango-web-agent/releases/tag/mango-v38.2.1), Python 3.11+ и zstd. [Команды восстановления](dist-383/README.md) работают без интернета.

Windows x64 и Mango Почта 2.3 для Android получили раздел «Связь и команды». Здесь можно открыть видеоредактор, выбрать голосовую запись и сверить обновления с каталогом NAS или USB. Студия сохраняет и принимает субтитры SRT. Обмен текстом в локальной сети требует отдельного Mango Messenger на Android, а перевод в «Фразе» — приложения Atlas-One с локальными моделями.

**Перед установкой сохраните монтаж в файл и отдельно скопируйте данные профиля.** Windows требует установленную 38.2.1 и создаёт соседнюю папку. На Android установите 2.3 поверх 2.2.1 с той же подписью, без удаления приложения и очистки данных.

[Как обновить и что проверено](docs/UPDATE-383-RU.md) · [Восстановить установщики из репозитория](dist-383/README.md) · [SHA-256](dist-383/SHA256SUMS.txt) · [Проверки на тестовых устройствах](docs/DEVICE-383-RU.md) · [Связь по Wi-Fi](docs/MESH-383-RU.md) · [Перевод субтитров](docs/SRT-383-RU.md) · [Независимая проверка проекта](docs/REVIEW-383-RU.md)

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

[Выпуск r3](https://github.com/andrk774/mango-web-agent/releases/tag/mango-v38.1.1-r3) · [Инструкция и результаты](docs/UPDATE-3811-R3-RU.md) · [SHA-256](dist-3811-r3/SHA256SUMS.txt) · [Проверка на оборудовании](docs/DEVICE-3811-R3-RU.md)

## Архив · Mango 38.1.1 и r2

Для Windows с Mango 38.1 и Android с «Mango Почтой» 2.1. Обновлена база ClamAV daily до 28227 от 31.12.2026. Исправлены потеря вложения при смене способа доставки, выбор профиля на телефоне и сдвиг столбцов при извлечении текста Excel. Проверка файлов выполняется на устройстве без облака, внешних API и оплаты.

Обе полные сборки содержат ClamAV 1.5.5 и базы main 63, daily 28227, bytecode 339. В исправленной сборке Windows r2 слово ERROR в пути к папке больше не мешает проверке файлов и переносу баз.

| Платформа | Загрузка | Установка |
| --- | --- | --- |
| Windows x64 | [Обновление с 38.1 · полный ZIP r2](https://github.com/andrk774/mango-web-agent/releases/download/mango-v38.1.1/Mango-38.1.1-Update-Full-r2.zip) | Распакуйте в отдельный каталог. Перетащите папку 38.1 на `Update-Mango-38.1.1.cmd`. В новой папке запустите `Start-Mango-38.1.1-Offline.cmd`. |
| Android 10+ | [Mango Почта 2.1.1 · полный APK](https://github.com/andrk774/mango-web-agent/releases/download/mango-v38.1.1/Mango-Mail-2.1.1-Full.apk) | Откройте APK поверх версии 2.1 и выберите «Обновить». При конфликте подписи остановитесь. |

Перед обновлением сохраните резервную копию. Оставьте старые папки Windows на месте. Не удаляйте приложение Android и не очищайте его данные. В **Защита → Базы** проверьте наличие main, daily и bytecode, затем запустите самопроверку. Базы обновляются вручную.

[Выпуск](https://github.com/andrk774/mango-web-agent/releases/tag/mango-v38.1.1) · [Инструкция](docs/UPDATE-3811-RU.md) · [Проверки](docs/CHECKS-3811-RU.md) · [Проверка на отдельном устройстве](docs/DEVICE-3811-RU.md) · [SHA-256 Windows r2](https://github.com/andrk774/mango-web-agent/releases/download/mango-v38.1.1/SHA256SUMS-r2.txt) · [SHA-256 исходных пакетов](https://github.com/andrk774/mango-web-agent/releases/download/mango-v38.1.1/SHA256SUMS.txt)

## Mango 38.1 Document Security · предыдущая версия

Откройте **Защита → Проверка → Выбрать файлы**. Mango ищет признаки макросов, встроенных объектов и внешних связей в документах Word, Excel и PowerPoint. Если доступен текст, его можно прочитать без запуска Office и сохранить в новом DOCX или TXT. Оформление и формулы в копию не переносятся. Проверка работает на устройстве без облака, внешних API и оплаты.

| Платформа | Скачать | Как установить |
| --- | --- | --- |
| Windows x64 с 38.0 | [Обновление · 23,0 МиБ](https://raw.githubusercontent.com/andrk774/mango-web-agent/mango-v38.1/workshop-37.1/dist-381/Mango-38.1-Update.zip) | Закройте Mango, распакуйте ZIP отдельно и перетащите папку 38.0 на `Update-Mango-38.1.cmd`. В новой папке запустите `Start-Mango-38.1-Offline.cmd`. |
| Android 10+ | [Mango Почта 2.1 · 43,0 МиБ](https://raw.githubusercontent.com/andrk774/mango-web-agent/mango-v38.1/workshop-37.1/dist-381/Mango-Mail-2.1.apk) | Установите APK поверх 2.0, сохранив приложение и его данные. В «Почте» нажмите **Проверить вложение** и выберите файл на телефоне. |

Перед обновлением сделайте резервную копию. Сохраните прежние папки Windows с проектом и моделями. При несовпадении подписи Android остановите установку. Комплектная база ClamAV daily от 13.12.2026 устарела. Проверьте базы перед работой с важными документами.

[Инструкция](MANGO-38.1-RU.md) · [Проверки и снимки экрана](docs/CHECKS-381-RU.md) · [SHA-256](dist-381/SHA256SUMS.txt)

## Mango 38.0 Security · предварительный выпуск

Откройте **Защита → Безопасность**, чтобы запустить самопроверку, посмотреть структуру документа или восстановить файлы из подборки Mango. В Windows можно ограничить доступ к локальным моделям и веб-агенту. В Android можно сверить подпись приложения и проверить разрешения. Для этих функций не нужны интернет, внешние API и подписка.

| Платформа | Скачать | Как установить |
| --- | --- | --- |
| Windows x64 с 37.9 | [Обновление · 23,1 МиБ](https://raw.githubusercontent.com/andrk774/mango-web-agent/mango-v38.0/workshop-37.1/dist-380/Mango-38.0-Update.zip) | Закройте Mango. Распакуйте обновление отдельно. Перетащите папку 37.9 на `Update-Mango-38.0.cmd`. В новой папке запустите `Start-Mango-38.0-Offline.cmd`. |
| Android 10+ | [Mango Почта 2.0 · тестовый APK · 42,9 МиБ](https://raw.githubusercontent.com/andrk774/mango-web-agent/mango-v38.0/workshop-37.1/dist-380/Mango-Mail-2.0.apk) | Откройте APK поверх 1.9 и выберите «Обновить». При конфликте подписи остановитесь. Не удаляйте приложение и не очищайте его данные. |

**Перед обновлением сделайте резервную копию проекта, профиля и важных файлов.** Сохраните прежние папки Windows с проектом и моделями. Если у вас установлены более свежие базы ClamAV, перенесите их по инструкции. В комплекте устаревшая `daily.cvd` от 13 декабря 2026 года.

[Инструкция](MANGO-38.0-RU.md) · [Проверки и снимки экрана](docs/CHECKS-380-RU.md) · [SHA-256](dist-380/SHA256SUMS.txt)

## Mango 37.9 · Рабочий стол Pro · предварительный выпуск

В **Рабочем столе** появились монитор нагрузки, карта занятого места и панель управления плеером. Откройте **Монитор → Процессы**, чтобы найти приложение по имени или PID. В **Место → Дубликаты** можно сравнить содержимое файлов, а в **Очистке** выбрать старые временные файлы Mango для удаления. Все эти действия работают на устройстве без стороннего аккаунта, подписки и внешних API.

| Платформа | Скачать | Как установить |
| --- | --- | --- |
| Windows x64 с 37.8 | [Обновление · 70,4 МиБ](https://raw.githubusercontent.com/andrk774/mango-web-agent/mango-v37.9/workshop-37.1/dist-379/Mango-37.9-Update.zip) | Закройте Mango, распакуйте обновление отдельно и перетащите папку 37.8 на `Update-Mango-37.9.cmd`. Для автономного запуска выберите `Start-Mango-37.9-Offline.cmd`. |
| Android 10+ | [Mango Почта 1.9 · тестовый APK · 42,9 МиБ](https://raw.githubusercontent.com/andrk774/mango-web-agent/mango-v37.9/workshop-37.1/dist-379/Mango-Mail-1.9.apk) | Установите поверх «Mango Почты» 1.8 через «Обновить». Пакет `app.mango.post`. При несовместимой подписи не удаляйте приложение и не очищайте его данные. |

**Перед обновлением сделайте резервную копию проекта, профиля и важных файлов.** Сохраните старую папку Windows, поскольку она может содержать проект и модели. База ClamAV daily в комплекте от 13 декабря 2026 года устарела. Проверьте и обновите базы перед использованием защиты.

[Инструкция](MANGO-37.9-RU.md) · [Проверки и снимки экрана](docs/CHECKS-379-RU.md) · [SHA-256](dist-379/SHA256SUMS.txt)

## Mango 37.8 · Рабочий стол

[Обновление для Windows x64](dist-378/Mango-37.8-Update.zip) · [Mango Почта 1.8 для Android 10+](dist-378/Mango-Mail-1.8.apk) · [SHA-256](dist-378/SHA256SUMS.txt)

Откройте **Рабочий стол**, выберите папку и посмотрите, как Mango предлагает распределить ярлыки по группам. Оригиналы останутся на месте. Из результатов поиска можно запустить ClamAV. В этом же разделе есть сейф с паролем, виджеты, темы и снимки раскладки. Для работы не нужны внешние сервисы или оплата.

Перед установкой сохраните резервные копии. В Windows распакуйте обновление отдельно и перетащите прежнюю папку на `Update-Mango-37.8.cmd`. Сохраните предыдущую установку. На Android установите APK поверх 1.7. Сейф привязан к ключу устройства. Встроенная база daily от 13 декабря 2026 года устарела, обновите её вручную.

[Инструкция и ограничения](MANGO-37.8-RU.md) · [Снимки и тесты](docs/CHECKS-378-RU.md) · [Сравнение с iTop](docs/ITOP-EASY-DESKTOP-RU.md) · [Исходники движка](dist-377/Mango-37.7-Android-ClamAV-Source.zip)

[![Рабочий стол Mango 37.8 на ПК](docs/screenshots/mango378/pc-desk.png)](docs/CHECKS-378-RU.md)

<details>
<summary>Телефон, раскладка, оформление, сейф и проверка файла</summary>

| Android | Порядок групп | Тёмная тема |
| --- | --- | --- |
| ![Стол Android](docs/screenshots/mango378/android-desk.png) | ![Настройка групп](docs/screenshots/mango378/android-layout.png) | ![Тема Сумерки](docs/screenshots/mango378/android-style.png) |

![Группы и снимки раскладки на ПК](docs/screenshots/mango378/pc-layout.png)
![Выбор темы](docs/screenshots/mango378/pc-style.png)
![Создание защищённой папки](docs/screenshots/mango378/pc-vault.png)
![Результат проверки файла в ClamAV](docs/screenshots/mango378/pc-scan.png)

</details>

## Mango 37.7 · Защита с ClamAV

[Обновление Windows x64](dist-377/Mango-37.7-Update.zip) · [Android 10+ ARM64 и x86-64](dist-377/Mango-Mail-1.7.apk) · [Дополнительная база main](dist-377/Mango-37.7-ClamAV-main63.zip) · [База bytecode для Android](ClamAV/database/bytecode.cvd)

Откройте **Защита → Базы → Самопроверка**, затем выберите файлы. ClamAV 1.5.5 работает по запросу без облака, внешних API и подписок. Доступна проверка до 32 файлов по 32 МиБ, включая поддерживаемые архивы. **База daily от 13.12.2026 старше недели.** Перенесите обновлённые подписанные базы с доверенного компьютера. Оставьте системную защиту включённой.

На Windows обновление создаёт новую папку рядом с предыдущей установкой. На Android установите APK поверх «Mango Почты» 1.6. Перед обновлением сохраните копии важных данных. Компактный APK содержит daily. Для дополнения извлеките main.cvd из ZIP, затем выберите в «Базах» main.cvd и bytecode.cvd по отдельности.

[Установка и ограничения](MANGO-37.7-RU.md) · [Проверки и снимки экрана](docs/CHECKS-377-RU.md) · [SHA-256](dist-377/SHA256SUMS.txt) · [Исходники ClamAV и libiconv](dist-377/Mango-37.7-Android-ClamAV-Source.zip) · [Лицензия](ClamAV/COPYING.txt)

[![Проверка ZIP и обычного файла в Mango 37.7](docs/screenshots/mango377/Scan.png)](docs/CHECKS-377-RU.md)

## Mango 37.6 · Защита

[Обновление Windows x64](dist-376/Mango-37.6-Update.zip) · [Mango Почта 1.6 для Android](dist-376/Mango-Mail-1.6.apk) · [Инструкция](MANGO-37.6-RU.md) · [Результаты проверок](docs/CHECKS-376-RU.md) · [SHA-256](dist-376/SHA256SUMS.txt)

Откройте **Защита** на ПК или в Mango Почте. Выберите файлы, проверьте текст сообщения и домены, сравните проект с резервной копией. В разделе **Базы** можно загрузить свой список SHA-256 и доменов из файла. Проверки выполняются на устройстве без облачной учётной записи, внешних API и подписок.

[![На тестовых данных обнаружены запрос кода и совпадение с локальным списком](docs/screenshots/mango376/Check.png)](MANGO-37.6-RU.md)

[Android](docs/screenshots/mango376/GuardMobile.png) · [Разрешения приложения](docs/screenshots/mango376/Permissions.png) · [Карантин](docs/screenshots/mango376/Vault.png) · [Сравнение проекта](docs/screenshots/mango376/Projects.png)

**Важно.** Правила срабатывают по запросу и при просмотре вложений на ПК. Карантин изолирует копию и блокирует совпадающие вложения в почте этого профиля. Исходный файл остаётся на устройстве. Сохраняйте системную антивирусную защиту включённой.

**Переход с предыдущей версии.** Сделайте копию проекта и профиля. В Windows распакуйте ZIP и перетащите папку 37.2 Automation R2, 37.3, 37.4, 37.5 или 37.5.1 на `Update-Mango-37.6.cmd`. Сохраните папки старых версий. На Android установите APK поверх Mango Почты 1.5.1 без очистки данных.

## Mango 37.5.1 · Сохранение проектов и проверка размеров

[Обновление для Windows x64](dist-3751/Mango-37.5.1-Update.zip) · [Mango Почта 1.5.1 для Android](dist-3751/Mango-Mail-1.5.1.apk) · [Инструкция](MANGO-37.5.1-RU.md) · [Проверки](docs/CHECKS-3751-RU.md) · [SHA-256](dist-3751/SHA256SUMS.txt)

В Forma 3D при правке размеров появляется предупреждение. Нажмите **Применить**, чтобы перестроить деталь и включить экспорт, или **Отменить ввод**, чтобы оставить прежнюю геометрию. В студии анимации можно сохранить сценарий ещё до создания сцен.

[![Новый диаметр 96 мм ожидает применения. Экспорт старого фланца на 90 мм заблокирован.](docs/screenshots/mango3751/pending.png)](MANGO-37.5.1-RU.md)

[Доставка на ПК](docs/screenshots/mango3751/FinalDelivery.png) · [Письмо на телефоне](docs/screenshots/mango3751/Phone.png) · [Мобильный редактор](docs/screenshots/mango3751/forma375.png) · [Сцена с вращением детали](docs/screenshots/mango3751/scene375.png)

**Перед обновлением** сделайте резервную копию проекта и профиля. В Windows распакуйте ZIP отдельно и перетащите папку 37.5, 37.4, 37.3 или 37.2 Automation R2 на `Update-Mango-37.5.1.cmd`. Сохраните старые папки с моделями и проектами. На Android установите APK поверх Mango Почты 1.5 без удаления приложения.

## Mango 37.5 · Forma 3D Pro

[Обновление Windows](dist-375/Mango-37.5-Update.zip) · [Mango Почта 1.5 для Android](dist-375/Mango-Mail-1.5.apk) · [Инструкция](MANGO-37.5-RU.md) · [Проверки](docs/CHECKS-375-RU.md) · [SHA-256](dist-375/SHA256SUMS.txt)

Введите «Шестерня 20 зубьев, модуль 2, толщина 8, отверстие 8» и нажмите **Построить**. Выберите один из 11 видов деталей, уточните размеры, проверьте сетку и откройте чертёж. В **GPU Center Pro** можно сравнить CPU и WebGL 2. Кнопка **В анимацию** передаёт ракурсы в студию. Для этого не нужны подписка, внешний сервис или подключение к интернету.

[![Форма шестерни с размерами и инструментами экспорта](docs/screenshots/mango375/gear.png)](MANGO-37.5-RU.md)

[Фланец](docs/screenshots/mango375/forma.png) · [GPU Center Pro](docs/screenshots/mango375/power.png) · [Интерфейс Android](docs/screenshots/mango375/android.png) · [Чертёж](docs/screenshots/mango375/drawing.png) · [Студия анимации](docs/screenshots/mango375/animation.png)

**Пример шестерни** · [Редактируемая деталь](docs/screenshots/mango375/Mango-Gear.forma.json) · [STL](docs/screenshots/mango375/Mango-Gear.stl) · [GLB](docs/screenshots/mango375/Mango-Gear.glb) · [SVG](docs/screenshots/mango375/Mango-Gear.svg) · [Ролик MP4](docs/screenshots/mango375/Mango-Gear.mp4) · [Проект ролика](docs/screenshots/mango375/Mango-Gear.motion.json)

**Обновление** подходит для Windows 37.4, 37.3 и 37.2 Automation R2. Сделайте резервную копию. Распакуйте ZIP отдельно и перетащите прежнюю папку на Update-Mango-37.5.cmd. Сохраните предыдущие папки. Запустите Start-Mango-37.5-Offline.cmd из новой папки. Android APK можно установить поверх Mango Почты 1.4 с тем же сертификатом. Проверки проводились в Linux и Chromium с имитацией функций Android.

[Исходный код и лицензия Sculta](Source/SCULTA-RU.md) · [Сборка Android](Source/mango-mail/README.md) · [Сборка Windows](tools/update375/portable.py)

## Mango 37.4 · Студия анимации

[Обновление Windows с 37.3 или 37.2 Automation R2](dist-374/Mango-37.4-Update.zip) · [Mango Почта 1.4 для Android](dist-374/Mango-Mail-1.4.apk) · [Установка и работа](MANGO-37.4-RU.md) · [Проверки](docs/CHECKS-374-RU.md) · [SHA-256](dist-374/SHA256SUMS.txt)

Вставьте текст в «Сценарий», нажмите «Создать сцены» и выберите оформление. Студия рисует на устройстве. В ней 83 пресета для восьми сюжетов, графики из ваших чисел, субтитры, ключевые кадры и три вида перехода. Для озвучки используйте установленный офлайн-голос или свою запись. Можно передать текст из фабрики агентов и перенести проект с компьютера на телефон файлом .motion.json.

[![Студия анимации на компьютере](docs/screenshots/mango374/studio.png)](MANGO-37.4-RU.md)

[Пример ролика «Первые лучи» без звука](docs/screenshots/mango374/Sunrise.mp4) · [Открыть его проект в студии](docs/screenshots/mango374/Sunrise.motion.json) · [Вид на Android](docs/screenshots/mango374/android.png) · [Пример графика](docs/screenshots/mango374/chart.png)

**Обновление.** Сохраните резервную копию. На Windows распакуйте ZIP отдельно, перетащите старую папку на Update-Mango-37.4.cmd и оставьте её на месте. Запустите Start-Mango-37.4-Offline.cmd из новой папки. На Android установите APK поверх версии 1.3 с тем же сертификатом. Проверки проводились в Linux и Chromium. Кодеки и голос зависят от системы.

## Mango 37.3 · Windows x64 и Android

[Обновление Windows с 37.2](dist-373/Mango-37.3-Update.zip) · [Mango Почта 1.3 для Android](dist-373/Mango-Mail-1.3.apk) · [Инструкция](MANGO-37.3-RU.md) · [Проверки](docs/CHECKS-373-RU.md) · [SHA-256](dist-373/SHA256SUMS.txt)

**Обновление Windows.** Закройте приложение и сохраните резервную копию проекта и профиля. Распакуйте малый ZIP отдельно. Перетащите прежнюю полную папку Mango 37.2 на Update-Mango-37.3.cmd. Сохраните старую папку, к ней привязан проект. Подробности приведены в [руководстве по обновлению](tools/update373/README-RU.md).

**Первая установка.** В копии репозитория откройте workshop-37.1 и запустите Start-Mango-37.3-Offline.cmd. Поддерживается Windows x64. Для связи с телефоном используйте Start-Mango-37.3.cmd и раздел «ID и устройства». Подключите оба устройства к одной доверенной сети, отсканируйте QR и разрешите почту.

**Android 10 и новее.** Установите APK поверх версии 1.2. Сверьте подпись в [инструкции](MANGO-37.3-RU.md). При ошибке совместимости сохраните установленное приложение и его данные.

В разделе «Инструменты» можно проанализировать локальную копию сайта, вести журнал цитирований, сверить прайсы, обработать фото, послушать свою музыку и сопоставить запись трафика с очередью доставки. В «Бизнесе» доступны клиенты, расписание, отчёты и сценарии. Снимки ниже сделаны с учебными данными.

[![Диагностика доставки и локальная сводка](docs/screenshots/mango-37.3/Delivery.png)](docs/screenshots/mango-37.3/Delivery.png)

| Сценарии на телефоне | Плеер с соседними обложками | Синхронный текст |
|---|---|---|
| ![Сценарии](docs/screenshots/mango-37.3/mobile-flows.png) | ![Обложки](docs/screenshots/mango-37.3/player-mobile.png) | ![Текст](docs/screenshots/mango-37.3/player-lyrics.png) |

[GeoRank](docs/screenshots/mango-37.3/GeoRank.png) · [Каталог](docs/screenshots/mango-37.3/Catalog.png) · [Все снимки 37.3](docs/screenshots/mango-37.3) · [Расширение Chrome и Edge](tools/site-data373/README-RU.md)

## Версия 37.2 и прежние выпуски

**Автономный центр** открывает книги ZIM, карты GeoJSON и PMTiles, находит точные копии, сравнивает материалы с запросом через локальную GGUF и создаёт переносные пакеты. Для знакомства запустите **Start-Library.cmd** и выберите «Автономный центр». Для своих данных перетащите папку проекта на **Start-Mango-37.2.cmd**. Для работы без связи с телефоном используйте **Start-Mango-37.2-Offline.cmd**.

[Обновление с R2, Physics и Compute](dist-372/Mango-37.2.zip) · [Mango Почта 1.2](dist-372/Mango-Mail-1.2.apk) · [Руководство](OFFLINE-RU.md) · [Снимок интерфейса](dist-372/Preview.png) · [Контрольные суммы](dist-372/SHA256SUMS.txt) · [Проверки и ограничения](dist-372/CHECKS-RU.md)

Обновление включает предыдущие функции GPU Center и стенд физики. Папка workshop-37.1 сохранена для существующих установок и ссылок. Старые пакеты ниже предназначены для предыдущих версий.

## Галерея Mango 37.2

[![Обзор рабочего центра Mango 37.2 с показателями компьютера и меню разделов](docs/screenshots/mango-37.2/01-overview.jpg)](docs/screenshots/mango-37.2/01-overview.jpg)

В галерее **41 снимок** с учебными данными. Разверните нужную группу и нажмите на изображение, чтобы открыть его в полном размере.

<details>
<summary><strong>Рабочий центр</strong> · Заметки, курсы, документы, ИИ-агенты и Git</summary>

<table>
  <tr>
    <td width="50%" align="center">
      <a href="docs/screenshots/mango-37.2/02-offline-center.jpg"><img src="docs/screenshots/mango-37.2/02-offline-center.jpg" alt="Файлы, книги, карты и отчёты по выбранной папке."></a><br>
      <strong>Автономный центр</strong>
    </td>
    <td width="50%" align="center">
      <a href="docs/screenshots/mango-37.2/03-knowledge-base.jpg"><img src="docs/screenshots/mango-37.2/03-knowledge-base.jpg" alt="Редактор Markdown, связи между заметками и журнал проекта."></a><br>
      <strong>База знаний</strong>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <a href="docs/screenshots/mango-37.2/04-inbox.jpg"><img src="docs/screenshots/mango-37.2/04-inbox.jpg" alt="Папки, черновик письма и выбор способа доставки."></a><br>
      <strong>Входящие</strong>
    </td>
    <td width="50%" align="center">
      <a href="docs/screenshots/mango-37.2/05-courses.jpg"><img src="docs/screenshots/mango-37.2/05-courses.jpg" alt="Локальный PDF в окне урока с отметкой прохождения."></a><br>
      <strong>Курсы</strong>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <a href="docs/screenshots/mango-37.2/06-documents.jpg"><img src="docs/screenshots/mango-37.2/06-documents.jpg" alt="Открытие файла, редактор и передача текста команде."></a><br>
      <strong>Документы</strong>
    </td>
    <td width="50%" align="center">
      <a href="docs/screenshots/mango-37.2/07-ai-team.jpg"><img src="docs/screenshots/mango-37.2/07-ai-team.jpg" alt="Выбор навыка, задание и материалы для работы."></a><br>
      <strong>Команда ИИ</strong>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <a href="docs/screenshots/mango-37.2/08-agent-factory.jpg"><img src="docs/screenshots/mango-37.2/08-agent-factory.jpg" alt="Редактор команды и последовательности ролей."></a><br>
      <strong>Фабрика агентов</strong>
    </td>
    <td width="50%" align="center">
      <a href="docs/screenshots/mango-37.2/09-project-memory.jpg"><img src="docs/screenshots/mango-37.2/09-project-memory.jpg" alt="Заметки профиля и локальные проверки проекта."></a><br>
      <strong>Память и проверка</strong>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <a href="docs/screenshots/mango-37.2/10-worktrees.jpg"><img src="docs/screenshots/mango-37.2/10-worktrees.jpg" alt="Отдельная рабочая папка и редактор файла в тестовой ветке Git."></a><br>
      <strong>Рабочие ветки</strong>
    </td>
    <td width="50%" align="center">
      <a href="docs/screenshots/mango-37.2/11-speed-test.jpg"><img src="docs/screenshots/mango-37.2/11-speed-test.jpg" alt="Подготовка к измерению между ПК и телефоном в одной сети."></a><br>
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
      <a href="docs/screenshots/mango-37.2/12-duplicates.jpg"><img src="docs/screenshots/mango-37.2/12-duplicates.jpg" alt="Два одинаковых учебных файла. Видно, какой останется на месте и какой можно отправить в карантин."></a><br>
      <strong>Копии</strong>
    </td>
    <td width="50%" align="center">
      <a href="docs/screenshots/mango-37.2/13-versions.jpg"><img src="docs/screenshots/mango-37.2/13-versions.jpg" alt="Одно имя и разное содержимое. Такие файлы требуют ручного сравнения."></a><br>
      <strong>Версии</strong>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <a href="docs/screenshots/mango-37.2/14-library.jpg"><img src="docs/screenshots/mango-37.2/14-library.jpg" alt="Локальные документы и справочник для чтения без интернета."></a><br>
      <strong>Библиотека</strong>
    </td>
    <td width="50%" align="center">
      <a href="docs/screenshots/mango-37.2/15-zim-reader.jpg"><img src="docs/screenshots/mango-37.2/15-zim-reader.jpg" alt="Статья из учебного справочника, поставляемого с обновлением."></a><br>
      <strong>Справочник ZIM</strong>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <a href="docs/screenshots/mango-37.2/16-maps.jpg"><img src="docs/screenshots/mango-37.2/16-maps.jpg" alt="Условный учебный маршрут из файла Trail.geojson."></a><br>
      <strong>Карты</strong>
    </td>
    <td width="50%" align="center">
      <a href="docs/screenshots/mango-37.2/17-search.jpg"><img src="docs/screenshots/mango-37.2/17-search.jpg" alt="Поиск по материалам подключённой папки."></a><br>
      <strong>Поиск</strong>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <a href="docs/screenshots/mango-37.2/18-packages.jpg"><img src="docs/screenshots/mango-37.2/18-packages.jpg" alt="Сборка и установка переносимых подборок материалов."></a><br>
      <strong>Пакеты</strong>
    </td>
    <td width="50%" align="center">
      <a href="docs/screenshots/mango-37.2/19-activity-log.jpg"><img src="docs/screenshots/mango-37.2/19-activity-log.jpg" alt="Записи о локальных действиях с файлами."></a><br>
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
      <a href="docs/screenshots/mango-37.2/20-torrent.jpg"><img src="docs/screenshots/mango-37.2/20-torrent.jpg" alt="Очередь загрузок в режиме «Только на устройстве»."></a><br>
      <strong>Mango Torrent</strong>
    </td>
    <td width="50%" align="center">
      <a href="docs/screenshots/mango-37.2/21-gguf-models.jpg"><img src="docs/screenshots/mango-37.2/21-gguf-models.jpg" alt="Интерфейс выбора локальных моделей и управления памятью."></a><br>
      <strong>Модели GGUF</strong>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <a href="docs/screenshots/mango-37.2/22-artex.jpg"><img src="docs/screenshots/mango-37.2/22-artex.jpg" alt="Подсказки, примеры голосовых команд и помощь на экране."></a><br>
      <strong>Artex · Голос и экран</strong>
    </td>
    <td width="50%" align="center">
      <a href="docs/screenshots/mango-37.2/23-devices.jpg"><img src="docs/screenshots/mango-37.2/23-devices.jpg" alt="Начальный экран привязки компьютера к локальному профилю."></a><br>
      <strong>ID и устройства</strong>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <a href="docs/screenshots/mango-37.2/24-mango-id.jpg"><img src="docs/screenshots/mango-37.2/24-mango-id.jpg" alt="Вид после входа в отдельный учебный профиль без подключения телефона."></a><br>
      <strong>Локальный Mango ID</strong>
    </td>
    <td width="50%" align="center">
      <a href="docs/screenshots/mango-37.2/25-mobile-service.jpg"><img src="docs/screenshots/mango-37.2/25-mobile-service.jpg" alt="Проверка драйверов и диагностика Android. Телефон не подключён."></a><br>
      <strong>Mobile Service</strong>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <a href="docs/screenshots/mango-37.2/26-gpu-center.jpg"><img src="docs/screenshots/mango-37.2/26-gpu-center.jpg" alt="Показания рабочей среды. Здесь доступен процессор, физическая видеокарта не обнаружена."></a><br>
      <strong>GPU Center</strong>
    </td>
    <td width="50%" align="center">
      <a href="docs/screenshots/mango-37.2/27-compute.jpg"><img src="docs/screenshots/mango-37.2/27-compute.jpg" alt="Параметры ускорения и выбор режима для локальных задач."></a><br>
      <strong>Вычисления</strong>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <a href="docs/screenshots/mango-37.2/28-cloth.jpg"><img src="docs/screenshots/mango-37.2/28-cloth.jpg" alt="Стенд Forma 3D с моделью ткани и настройками симуляции."></a><br>
      <strong>Физика · Ткань</strong>
    </td>
    <td width="50%" align="center">
      <a href="docs/screenshots/mango-37.2/29-particles.jpg"><img src="docs/screenshots/mango-37.2/29-particles.jpg" alt="Второй режим стенда с движущимися частицами."></a><br>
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
      <a href="docs/screenshots/mango-37.2/30-workshop.jpg"><img src="docs/screenshots/mango-37.2/30-workshop.jpg" alt="Задачи, критерии и проверка изменений в демонстрационном проекте."></a><br>
      <strong>Мастерская</strong>
    </td>
    <td width="50%" align="center">
      <a href="docs/screenshots/mango-37.2/31-studio.jpg"><img src="docs/screenshots/mango-37.2/31-studio.jpg" alt="Настройки проекта сайта и предпросмотр."></a><br>
      <strong>Studio</strong>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <a href="docs/screenshots/mango-37.2/32-artex-ui.jpg"><img src="docs/screenshots/mango-37.2/32-artex-ui.jpg" alt="Примеры форм, жестов и взаимодействия с интерфейсом."></a><br>
      <strong>Artex UI</strong>
    </td>
    <td width="50%" align="center">
      <a href="docs/screenshots/mango-37.2/33-academy.jpg"><img src="docs/screenshots/mango-37.2/33-academy.jpg" alt="Создание учебных колод и повторение материала."></a><br>
      <strong>Академия</strong>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <a href="docs/screenshots/mango-37.2/34-forma-3d.jpg"><img src="docs/screenshots/mango-37.2/34-forma-3d.jpg" alt="Редактор 3D-объектов из базового комплекта Mango 37."></a><br>
      <strong>Forma 3D</strong>
    </td>
    <td width="50%" align="center">
      <a href="docs/screenshots/mango-37.2/35-review.jpg"><img src="docs/screenshots/mango-37.2/35-review.jpg" alt="Замечания к макету и сравнение версий из базового комплекта Mango 37."></a><br>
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
      <a href="docs/screenshots/mango-37.2/36-mobile-overview.jpg"><img src="docs/screenshots/mango-37.2/36-mobile-overview.jpg" alt="Рабочий центр в узком окне браузера шириной 412 пикселей."></a><br>
      <strong>Обзор на телефоне</strong>
    </td>
    <td width="50%" align="center">
      <a href="docs/screenshots/mango-37.2/37-mobile-offline.jpg"><img src="docs/screenshots/mango-37.2/37-mobile-offline.jpg" alt="Файлы и навигация на узком экране."></a><br>
      <strong>Автономный центр на телефоне</strong>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <a href="docs/screenshots/mango-37.2/38-mail-inbox.jpg"><img src="docs/screenshots/mango-37.2/38-mail-inbox.jpg" alt="Предпросмотр интерфейса APK 1.2 с учебным письмом."></a><br>
      <strong>Почта · Входящие</strong>
    </td>
    <td width="50%" align="center">
      <a href="docs/screenshots/mango-37.2/39-mail-outbox.jpg"><img src="docs/screenshots/mango-37.2/39-mail-outbox.jpg" alt="Локальная очередь отправки до появления связи."></a><br>
      <strong>Почта · Исходящие</strong>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <a href="docs/screenshots/mango-37.2/40-mail-drafts.jpg"><img src="docs/screenshots/mango-37.2/40-mail-drafts.jpg" alt="Сохранённое на устройстве письмо."></a><br>
      <strong>Почта · Черновики</strong>
    </td>
    <td width="50%" align="center">
      <a href="docs/screenshots/mango-37.2/41-mail-books.jpg"><img src="docs/screenshots/mango-37.2/41-mail-books.jpg" alt="Материалы для чтения и отметка о прохождении."></a><br>
      <strong>Почта · Книги</strong>
    </td>
  </tr>
</table>

</details>

## Базовая версия Mango 37.1 R2

Рабочий центр для Windows x64 и «Mango Почта» для Android 10 и новее. Заметки, письма, календарь, курсы и локальный Mango ID работают без внешнего сервера и подписки. Для обмена с телефоном достаточно общей домашней сети.

## Автонастройка GPU Center

Откройте **Start-GPU.cmd → Автонастройка**. Можно сравнить скорость своей модели GGUF до и после настройки, применить профиль для Qwen и Forma 3D или сохранить схему для локального ComfyUI. Сравнение доступно и на CPU. Для тестов FP16, BF16 и TF32 нужны совместимая NVIDIA, драйвер и cuBLAS. Обновление включает стенд физики и устанавливается рядом с прежней версией.

[Инструкция](COMPUTE-RU.md) · [ZIP для 37.1 R2 и Physics](dist-compute/Mango-37.1-Compute.zip) · [SHA-256](dist-compute/SHA256SUMS.txt) · [Панель](dist-compute/Preview.png) · [Результаты проверки](dist-compute/CHECKS-RU.md)

## Физика в GPU Center и Forma 3D

В этой папке уже есть стенд физики. Откройте **Start-GPU.cmd → Открыть стенд** или **Физика** в окне Forma из Мастерской. Для старой версии сначала установите 37.1 R2, затем обновление автонастройки. Оно также включает стенд физики.

[Инструкция](PHYSICS-RU.md) · [ZIP для 37.1 R2](dist-physics/Mango-37.1-Physics.zip) · [SHA-256](dist-physics/SHA256SUMS.txt) · [Снимок экрана](dist-physics/Preview.png)

## Установка на ПК

**Первая установка.** В этой папке уже есть среда выполнения Windows. Чтобы скачать только рабочий центр и файлы корня репозитория, выполните в Git для Windows

~~~bat
git clone --depth=1 --filter=blob:none --sparse https://github.com/andrk774/mango-web-agent.git Mango-R2
cd Mango-R2
git sparse-checkout set workshop-37.1
cd workshop-37.1
Check-Mango.cmd
~~~

**Обновление с 37 или 37.1.** Закройте Mango. Распакуйте [архив обновления](dist-r2/Mango-37.1-R2.zip) рядом с прежней установкой. Перетащите папку установленной версии на **Mango-37.1-R2-Update\\Install-Local.cmd**. Установщик создаст новую папку и сохранит старую. Подробности и порядок возврата описаны в [инструкции](LOCAL-RU.md).

## Запуск и проверка связи

| Задача | Команда |
|---|---|
| Проверить вход, разрешения, очередь и повторную доставку на одном ПК | **Check-Mango.cmd** |
| Работать только на ПК с отключённым подключением телефона | **Start-Mango-37.1-Offline.cmd** |
| Подключить телефон к рабочему центру | **Start-Mango-37.1.cmd** |

Двойной щелчок по файлу запуска открывает пример. Чтобы вернуться к своим данным, перетащите прежнюю папку проекта на файл запуска и выберите прежний Mango ID. Открывайте один проект только в одном экземпляре Mango.

1. Установите [Mango Почта 1.1](dist-r2/Mango-Mail-1.1.apk) на Android 10+. Это сборка с тестовой подписью, сертификат тот же, что у версии 1.0. Сверьте [контрольные суммы](dist-r2/SHA256SUMS.txt) и [отпечаток сертификата](dist-r2/CHECKS-RU.md).
2. Подключите оба устройства к одной доверенной сети Wi-Fi. На ПК откройте «ID и устройства», войдите в локальный профиль, выберите адрес ПК в этой сети и запустите связь.
3. Создайте одноразовый QR-код, отсканируйте его в «Mango Почте», подтвердите адрес и выдайте разрешение на ПК. Отправьте тестовое письмо и ответьте с телефона.

Держите приложение открытым для доставки. При потере Wi-Fi исходящие остаются в очереди. После закрытия приложения или выхода из профиля выполните сопряжение заново в том же проекте. Для переноса без сети между ПК используйте файлы **.mpost** и квитанции.

[Скачать руководство с иллюстрациями](dist-r2/Mango-37.1-R2-RU.html) · [Отчёт и ограничения](dist-r2/CHECKS-RU.md) · [Примеры](examples/) · [Исходники Android](Source/mango-mail/) · [Лицензии](licenses/)

## Повторная проверка для разработчиков

Выполняйте из этой папки. На стенде Linux использовались Python 3.12, JDK 21, Playwright для Python и Chromium. Для последней команды задайте **ZXING** и **ANDROID_ALL_JAR** полными путями к локальным файлам ZXing Core 3.5.3 и Robolectric android-all 14-robolectric-10818077. При необходимости укажите **CHROMIUM** для другого пути к браузеру.

~~~sh
python -I -B qa/test_local371.py
python -I -B qa/check_devices.py
bash qa/run-post.sh
~~~

Последняя команда проверяет интерфейс из APK в Chromium с имитацией Android-моста и Java-клиентом по локальному TLS. Камера, фоновый режим Android и правила брандмауэра Windows требуют отдельной проверки на устройствах.
