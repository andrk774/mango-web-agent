# Windows, WinRust и Razer для Mango

## О каком WinRust речь

По заголовку и теме публикации вероятнее всего имеется в виду [The-Rustceeans/WinRust](https://github.com/The-Rustceeans/WinRust). В более ранних публикациях встречается имя Lemxy/WinRust. Ссылка пользователя ведёт на вкладку Shorts канала [@pixel_prod_it](https://www.youtube.com/@pixel_prod_it/shorts). Точный ролик по этой ссылке подтвердить не удалось. Выводы ниже сделаны по документации самого проекта.

Авторы указывают [winrust.dev](https://winrust.dev/) как официальный сайт и [страницу Releases](https://github.com/The-Rustceeans/WinRust/releases) как источник сборок. В README прямо сказано, что домен winrust.com им не принадлежит.

| Часть WinRust | Возможности по README | Что доступно в этой сборке Mango |
|---|---|---|
| rtaskmgr-win32 | Собственный диспетчер задач | Сводные показатели процессора, ОЗУ и диска в Artex, подбор GGUF по доступной памяти |
| rust-settings | Дисплей, звук, питание и настройки Windows | Системные параметры мыши и клавиатуры, поддерживаемые функции Razer |
| topbar | Панель задач, окна и индикаторы | Индикатор записи Mango Live через цвет подсветки |
| rust-explorer, rust-explorer-app | Файловый менеджер с вкладками, возможен отдельный режим | Проводник Windows не заменяется |
| rust-search | Индексный поиск NTFS, поиск по документам | Индексация дисков не добавлена |
| wiztree, photoview | Карта использования диска и просмотр фотографий | Показывается свободное место на томе Mango |
| rust-shortcuts | Комбинации клавиш и быстрые команды | Настройка поддерживаемых боковых кнопок, команды Artex |

Авторы предупреждают о возможном отключении Windows Search, скрытии панели задач, замене системной оболочки и отсутствии цифровой подписи. Создание точки восстановления зависит от настроек Windows. Для знакомства с WinRust сами разработчики советуют отдельную виртуальную машину. Результаты ускорения, в том числе заявленное ускорение поиска в 185 раз, получены авторами на одной конфигурации. На компьютере пользователя они не измерялись. В Mango нет установщика WinRust, изменения проводника, отключения служб или удаления приложений Windows.

## Какие источники пригодились

| Источник | Применение |
|---|---|
| [Microsoft Windows classic samples](https://github.com/microsoft/Windows-classic-samples) и [Device Enumeration](https://github.com/microsoft/Windows-universal-samples/tree/main/Samples/DeviceEnumerationAndPairing) | Отделение списка устройств от доступных команд. Реализация Mango читает PnP через системный PowerShell |
| [SystemParametersInfoW](https://learn.microsoft.com/windows/win32/api/winuser/nf-winuser-systemparametersinfow) | Получение и изменение скорости указателя, повтора и задержки клавиатуры в текущей сессии |
| [GetSystemTimes](https://learn.microsoft.com/windows/win32/api/processthreadsapi/nf-processthreadsapi-getsystemtimes) | Расчёт загрузки процессора по двум отсчётам |
| [PowerToys](https://github.com/microsoft/PowerToys) | Пример отдельных инструментов с независимыми настройками |
| [LibreHardwareMonitor](https://github.com/LibreHardwareMonitor/LibreHardwareMonitor) | Сравнение подходов к мониторингу. Датчики температур и вентиляторов в сборку не включены |
| [Windows App SDK](https://github.com/microsoft/WindowsAppSDK), [Terminal](https://github.com/microsoft/terminal), [WDK samples](https://github.com/microsoft/Windows-driver-samples) | Изучены как отдельные варианты для Windows. Установка SDK, терминала и драйверов не требуется |
| [OpenRazer Win](https://github.com/Ar4ikov/openrazer-win) | HID на Windows. Встроена версия 1.8.0 |
| [OpenRGB Python](https://github.com/jath03/openrgb-python) | Встроен клиент 0.3.8 для локального OpenRGB SDK |

В базе OpenRazer Win 1.8.0 прочитано 295 описаний. У 119 есть признак чтения DPI, у 128 — частоты опроса, у 90 — заряда, у 70 — игрового режима. Для назначений в памяти мыши подтверждены библиотекой три идентификатора двух моделей. Числа относятся к записям базы, включая разные способы подключения одной модели. Физические устройства в этой проверке не участвовали.
