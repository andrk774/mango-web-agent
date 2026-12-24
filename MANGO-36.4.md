# Mango 36.4 и связанные приложения

[Запуск Мастерской](workshop/README-RU.md) · [Ограничения](workshop/CHECKS-RU.md) · [Проверки](workshop/qa/README-RU.md)

В корне сохранён Web Agent 12. Для работы с более поздней версией выберите отдельную папку. Не копируйте одну версию поверх другой. Перед первым запуском с рабочим проектом сделайте копию проекта вместе с его скрытыми файлами.

| Компонент | Где начать |
| --- | --- |
| Мастерская 36.4, GPU Center, WinRust 0.8.7 | В папке [workshop](workshop) запустите `Start-GPU.cmd` в Windows x64 или `sh Start-GPU.sh` в Linux x64 с Python 3.10+. Без аргументов используется демопроект. |
| Mango ID, Review, работа без сети | В той же папке есть сценарии `Start-ID`, `Start-Review` и `Start-Offline`. Адрес владельца из терминала содержит ключ доступа. Сохраните его в тайне. |
| Mango Mobile Bridge 0.12.3 | [Исходники Android](workshop/Source/mobile-bridge). Для запуска на телефоне потребуется отдельная сборка APK. |
| Расширение Workshop | [Исходники](workshop/vs) и [VSIX](workshop/Mango-Workshop-36.4.vsix). Профиль для редактора создаётся отдельно. |
| Web Agent 32 | [Инструкция](agent32/MANGO32_RU.md). Установите зависимости в отдельное окружение. Проверка из папки `agent32` выполняется командой `python local32.py --check`. |
| Forma 3D 1.3.1 и Robotics Lab | [Руководство](forma-3d/Forma-1.3.1/README-RU.md) и [автономная страница](forma-3d/Forma-1.3.1/Forma.html). Для локального OCR сохранён пакет RU/EN. |
| Control Deck 1.0 | [Инструкция](control-deck/README-RU.txt). Исходники для компьютера и Android размещены вместе с лицензиями. |
| Mango Browser 13 | [Инструкция](browser13/desktop/README.md). Сохранён отдельный вариант исходников настольного приложения. |
| Другие инструменты | [Router, Skills, OBS, Memory, Live и Desktop](extras) |

Отдельно развиваются [Mango IDE](https://github.com/andrk774/mango-ide), [Mango Code](https://github.com/andrk774/mango-code) и [Ecosystem](https://github.com/andrk774/mango-ecosystem). Файлы старых патчей к этим проектам и установщики прежних версий в эту поставку не включены. Для проверки файлов из Git используйте соответствующий коммит. Манифесты исходных ZIP относятся к тем архивам.

## Проверка Мастерской

Запустите из папки `workshop` в Linux с Python 3.10+ или замените `python3` на `runtime-win64\python.exe` в Windows.

```sh
python3 -B qa/offline.py
python3 -B qa/gpucheck.py
python3 -B qa/new36.py
python3 -B qa/buildtest.py
```

Успех этих тестов в Linux подтверждает логику приложения и проверку целостности компонентов. Запуск Windows-программ и работа с физическим телефоном требуют отдельной проверки. Условия лицензий компонентов указаны в исходных каталогах, включая [WinRust](workshop/winrust/LICENSE-WinRust.txt), [библиотеки](workshop/licenses) и [Python](workshop/runtime-win64/LICENSE.txt).
