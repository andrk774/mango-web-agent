# Файлы Mango 36.4

[Проверить SHA-256](https://github.com/andrk774/mango-web-agent/raw/refs/heads/downloads-36.4/downloads/36.4/SHA256SUMS.txt)

- [Mango-Control-Deck-1.0-Source.zip](https://github.com/andrk774/mango-web-agent/raw/refs/heads/downloads-36.4/downloads/36.4/Mango-Control-Deck-1.0-Source.zip)
- [Mango-Control-Deck.apk](https://github.com/andrk774/mango-web-agent/raw/refs/heads/downloads-36.4/downloads/36.4/Mango-Control-Deck.apk)
- [Mango-Forma-1.3.1-Offline.zip](https://github.com/andrk774/mango-web-agent/raw/refs/heads/downloads-36.4/downloads/36.4/Mango-Forma-1.3.1-Offline.zip)
- [Mango-Mobile-Bridge-0.12.3.apk](https://github.com/andrk774/mango-web-agent/raw/refs/heads/downloads-36.4/downloads/36.4/Mango-Mobile-Bridge-0.12.3.apk)
- [Mango-Web-Agent-32-Source.zip](https://github.com/andrk774/mango-web-agent/raw/refs/heads/downloads-36.4/downloads/36.4/Mango-Web-Agent-32-Source.zip)
- [Mango-Workshop-36.4.vsix](https://github.com/andrk774/mango-web-agent/raw/refs/heads/downloads-36.4/downloads/36.4/Mango-Workshop-36.4.vsix)
- [Mango-Workshop-36.4.zip](https://github.com/andrk774/mango-web-agent/raw/refs/heads/downloads-36.4/downloads/36.4/Mango-Workshop-36.4.zip)

## Mango Workshop 36.4

Предварительная сборка для проверки на своём оборудовании. Запускайте в отдельной папке. Сохраните резервную копию рабочего проекта и скрытых файлов. Ссылку владельца из терминала держите в тайне.

- **Mango-Workshop-36.4.zip** содержит Мастерскую с GPU Center, WinRust, Review и Forma. Распакуйте целиком. Для демопроекта запустите `Start-GPU.cmd` в Windows x64 или `sh Start-GPU.sh` в Linux x64 с Python 3.10+.
- **Mango-Mobile-Bridge-0.12.3.apk** предназначен для Android. Подключайте только свой компьютер, сверяйте отпечаток при сопряжении. Следуйте предупреждениям Android.
- **Mango-Workshop-36.4.vsix** — расширение для совместимого редактора.
- **Mango-Forma-1.3.1-Offline.zip** — отдельная поставка Forma 3D и Robotics Lab с OCR.
- **Mango-Control-Deck.apk** и **Mango-Control-Deck-1.0-Source.zip** — Android-клиент и исходники пульта. Для компьютера потребуется сборка агента.
- **Mango-Web-Agent-32-Source.zip** — исходники версии 32. Перед запуском прочитайте MANGO32_RU.md.

Четыре ZIP собраны из каталогов коммита [13e9129](https://github.com/andrk774/mango-web-agent/tree/13e912977c11d52bf23296a4d5d655a0ca9868cd). Они не содержат локальных патчей из других репозиториев. APK и VSIX взяты из соответствующих локальных поставок, их контрольные суммы сверены с манифестами. Суммы опубликованных файлов приведены в SHA256SUMS.txt. Для APK проверены подписи. В Linux прошли 32 теста Мастерской. Проверка на реальном смартфоне и ПК с Windows остаётся открытой.

[Состав и инструкции](https://github.com/andrk774/mango-web-agent/blob/13e912977c11d52bf23296a4d5d655a0ca9868cd/MANGO-36.4.md)

[Отдельные приложения, расширения, инструкции и примеры Unity](../extras/README.md)
