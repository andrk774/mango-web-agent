'use strict';
(()=>{
const $=id=>document.getElementById(id), mode=document.body.dataset.mode, desktop=mode==='workshop', mobile=mode==='mobile', agent=mode==='agent';
const rules=[{"i":1,"en":"Disable File Explorer Ads","ru":"Скрыть рекламу в Проводнике","category":"Реклама","extra":false,"os":"","reset":"","auto":true,"note":"","group":""},{"i":2,"en":"Disable Finish Setup Ads","ru":"Скрыть предложения завершить настройку Windows","category":"Реклама","extra":false,"os":"","reset":"","auto":true,"note":"","group":""},{"i":3,"en":"Disable Lock Screen Ads","ru":"Скрыть рекламу на экране блокировки","category":"Реклама","extra":false,"os":"","reset":"","auto":true,"note":"","group":""},{"i":4,"en":"Disable Personalized Ads","ru":"Отключить персонализацию рекламы","category":"Реклама","extra":false,"os":"","reset":"","auto":true,"note":"","group":""},{"i":5,"en":"Disable Settings App Ads","ru":"Скрыть рекламу в «Параметрах»","category":"Реклама","extra":false,"os":"","reset":"","auto":true,"note":"","group":""},{"i":6,"en":"Disable Start Menu Ads","ru":"Скрыть рекомендации приложений в «Пуске»","category":"Реклама","extra":false,"os":"","reset":"","auto":true,"note":"","group":""},{"i":7,"en":"Disable Tailored Experiences","ru":"Отключить индивидуальные рекомендации","category":"Реклама","extra":false,"os":"","reset":"","auto":true,"note":"","group":""},{"i":8,"en":"Disable Tips and Suggestions","ru":"Скрыть советы и предложения Windows","category":"Реклама","extra":false,"os":"","reset":"","auto":true,"note":"","group":""},{"i":9,"en":"Disable Welcome Experience Ads","ru":"Скрыть приветственные предложения после обновлений","category":"Реклама","extra":false,"os":"","reset":"","auto":true,"note":"","group":""},{"i":10,"en":"Disable AI Service Autostart","ru":"Отключить автозапуск службы ИИ","category":"Функции ИИ","extra":false,"os":"11","reset":"system","auto":false,"note":"","group":""},{"i":11,"en":"Disable Chrome AI Features","ru":"Отключить функции ИИ в Chrome","category":"Функции ИИ","extra":false,"os":"","reset":"","auto":false,"note":"","group":""},{"i":12,"en":"Disable Click To Do","ru":"Отключить Click to Do","category":"Функции ИИ","extra":false,"os":"11","reset":"","auto":true,"note":"","group":""},{"i":13,"en":"Disable Copilot on Taskbar","ru":"Убрать Copilot с панели задач","category":"Функции ИИ","extra":false,"os":"","reset":"system","auto":false,"note":"","group":""},{"i":14,"en":"Disable Edge AI Features","ru":"Отключить функции ИИ в Edge","category":"Функции ИИ","extra":false,"os":"","reset":"","auto":true,"note":"","group":""},{"i":15,"en":"Disable Notepad AI Features","ru":"Отключить функции ИИ в Блокноте","category":"Функции ИИ","extra":false,"os":"11","reset":"","auto":false,"note":"","group":""},{"i":16,"en":"Disable Paint AI Features","ru":"Отключить функции ИИ в Paint","category":"Функции ИИ","extra":false,"os":"11","reset":"","auto":false,"note":"","group":""},{"i":17,"en":"Disable Recall","ru":"Отключить Recall","category":"Функции ИИ","extra":false,"os":"11","reset":"system","auto":false,"note":"На совместимых ПК проверьте настройки Recall отдельно. Одно правило не описывает все функции ИИ.","group":""},{"i":18,"en":"Disable Search Box Suggestions","ru":"Убрать подсказки в поисковой строке","category":"Функции ИИ","extra":false,"os":"","reset":"","auto":true,"note":"","group":""},{"i":19,"en":"Disable Edge Browser Sign-in","ru":"Отключить вход в профиль Edge","category":"Браузер Edge","extra":false,"os":"","reset":"","auto":true,"note":"","group":""},{"i":20,"en":"Disable Edge Default Top Sites","ru":"Убрать предустановленные сайты Edge","category":"Браузер Edge","extra":false,"os":"","reset":"","auto":true,"note":"","group":""},{"i":21,"en":"Disable Edge Default Browser Prompt","ru":"Скрыть предложение назначить Edge основным","category":"Браузер Edge","extra":false,"os":"","reset":"","auto":true,"note":"","group":""},{"i":22,"en":"Disable Edge Collections","ru":"Отключить коллекции Edge","category":"Браузер Edge","extra":false,"os":"","reset":"","auto":true,"note":"","group":""},{"i":23,"en":"Disable Edge Shopping Assistant","ru":"Отключить помощника покупок Edge","category":"Браузер Edge","extra":false,"os":"","reset":"","auto":true,"note":"","group":""},{"i":24,"en":"Disable Edge First Run Experience","ru":"Пропустить мастер первого запуска Edge","category":"Браузер Edge","extra":false,"os":"","reset":"","auto":true,"note":"","group":""},{"i":25,"en":"Disable Edge Gamer Mode","ru":"Отключить игровой режим Edge","category":"Браузер Edge","extra":false,"os":"","reset":"","auto":true,"note":"","group":""},{"i":26,"en":"Disable Edge Hubs Sidebar","ru":"Скрыть боковую панель Edge","category":"Браузер Edge","extra":false,"os":"","reset":"","auto":true,"note":"","group":""},{"i":27,"en":"Disable Edge Import on Launch","ru":"Отключить импорт данных при запуске Edge","category":"Браузер Edge","extra":false,"os":"","reset":"","auto":true,"note":"","group":""},{"i":28,"en":"Disable Edge Startup Boost","ru":"Отключить ускорение запуска Edge","category":"Браузер Edge","extra":false,"os":"","reset":"","auto":true,"note":"","group":""},{"i":29,"en":"Disable Edge New Tab Quick Links","ru":"Скрыть быстрые ссылки на новой вкладке Edge","category":"Браузер Edge","extra":false,"os":"","reset":"","auto":true,"note":"","group":""},{"i":30,"en":"Disable Edge User Feedback","ru":"Отключить обратную связь Edge","category":"Браузер Edge","extra":false,"os":"","reset":"","auto":true,"note":"","group":""},{"i":31,"en":"Hide Drive Letters","ru":"Скрыть буквы дисков","category":"Проводник","extra":false,"os":"","reset":"explorer","auto":false,"note":"","group":""},{"i":32,"en":"Hide Duplicate Removable Drives","ru":"Скрыть повторяющиеся съёмные диски","category":"Проводник","extra":false,"os":"","reset":"explorer","auto":false,"note":"","group":""},{"i":33,"en":"Hide Gallery from Navigation Pane","ru":"Убрать «Галерею» из области навигации","category":"Проводник","extra":false,"os":"11","reset":"explorer","auto":false,"note":"","group":""},{"i":34,"en":"Hide Home from Navigation Pane","ru":"Убрать «Главную» из области навигации","category":"Проводник","extra":false,"os":"11","reset":"explorer","auto":false,"note":"","group":""},{"i":35,"en":"Hide OneDrive from Navigation Pane","ru":"Скрыть OneDrive в области навигации","category":"Проводник","extra":false,"os":"","reset":"explorer","auto":false,"note":"","group":""},{"i":36,"en":"Open File Explorer in This PC","ru":"Открывать Проводник на «Этом компьютере»","category":"Проводник","extra":false,"os":"","reset":"explorer","auto":false,"note":"","group":""},{"i":37,"en":"Remove Give Access To from Context Menu","ru":"Убрать пункт «Предоставить доступ»","category":"Проводник","extra":false,"os":"","reset":"explorer","auto":false,"note":"","group":""},{"i":38,"en":"Remove Include in Library from Context Menu","ru":"Убрать пункт «Добавить в библиотеку»","category":"Проводник","extra":false,"os":"","reset":"explorer","auto":false,"note":"","group":""},{"i":39,"en":"Show File Extensions","ru":"Показывать расширения файлов","category":"Проводник","extra":false,"os":"","reset":"explorer","auto":true,"note":"Помогает увидеть настоящее расширение вложения перед открытием.","group":""},{"i":40,"en":"Show Hidden Files and Folders","ru":"Показывать скрытые файлы и папки","category":"Проводник","extra":false,"os":"","reset":"explorer","auto":false,"note":"","group":""},{"i":41,"en":"Disable Game Bar","ru":"Отключить игровую панель Game Bar","category":"Игры и графика","extra":false,"os":"","reset":"","auto":false,"note":"","group":""},{"i":42,"en":"Disable Game DVR","ru":"Отключить фоновую запись Game DVR","category":"Игры и графика","extra":false,"os":"","reset":"","auto":true,"note":"Можно потерять возможность сохранять недавние игровые моменты.","group":""},{"i":43,"en":"Disable Power Throttling","ru":"Отключить ограничение энергопотребления процессов","category":"Игры и графика","extra":false,"os":"","reset":"","auto":false,"note":"На ноутбуке возможен повышенный расход энергии.","group":""},{"i":44,"en":"Optimize Visual Effects for Performance","ru":"Настроить визуальные эффекты на быстродействие","category":"Игры и графика","extra":false,"os":"","reset":"system","auto":false,"note":"","group":""},{"i":45,"en":"Disable Activity History","ru":"Отключить журнал активности","category":"Приватность","extra":false,"os":"","reset":"","auto":true,"note":"","group":""},{"i":46,"en":"Disable App Launch Tracking","ru":"Отключить учёт запуска приложений","category":"Приватность","extra":false,"os":"","reset":"","auto":true,"note":"","group":""},{"i":47,"en":"Reduce Diagnostic Data","ru":"Сократить объём диагностических данных","category":"Приватность","extra":false,"os":"","reset":"","auto":true,"note":"","group":""},{"i":48,"en":"Disable Find My Device","ru":"Отключить поиск потерянного устройства","category":"Приватность","extra":false,"os":"","reset":"","auto":false,"note":"Владелец может лишиться возможности найти потерянный компьютер.","group":""},{"i":49,"en":"Disable Location Tracking","ru":"Отключить определение местоположения","category":"Приватность","extra":false,"os":"","reset":"","auto":true,"note":"Может затронуть карты, часовой пояс и поиск устройства.","group":""},{"i":50,"en":"Disable Lock Screen Slideshow","ru":"Отключить слайд-шоу на экране блокировки","category":"Приватность","extra":false,"os":"","reset":"","auto":true,"note":"","group":""},{"i":51,"en":"Disable Narrator Online Services","ru":"Отключить сетевые сервисы экранного диктора","category":"Приватность","extra":false,"os":"","reset":"","auto":true,"note":"Уточните потребности пользователей экранного диктора.","group":""},{"i":52,"en":"Disable Notification Banners","ru":"Скрыть всплывающие уведомления","category":"Приватность","extra":false,"os":"","reset":"","auto":false,"note":"Риск пропустить важные оповещения.","group":""},{"i":53,"en":"Disable Online Speech Recognition","ru":"Отключить сетевое распознавание речи","category":"Приватность","extra":false,"os":"","reset":"","auto":true,"note":"","group":""},{"i":54,"en":"Disable Silent App Installation","ru":"Отказаться от скрытой установки предложенных приложений","category":"Приватность","extra":false,"os":"","reset":"","auto":true,"note":"","group":""},{"i":55,"en":"Disable Windows Spotlight Lock Screen","ru":"Отключить «Windows в центре внимания» на экране блокировки","category":"Приватность","extra":false,"os":"","reset":"","auto":true,"note":"","group":""},{"i":56,"en":"Show BSOD Details","ru":"Показывать подробности при системном сбое","category":"Система","extra":false,"os":"","reset":"","auto":true,"note":"","group":""},{"i":57,"en":"Enable Long Paths","ru":"Разрешить длинные пути к файлам","category":"Система","extra":false,"os":"","reset":"system","auto":false,"note":"","group":""},{"i":58,"en":"Disable Hibernation","ru":"Отключить гибернацию","category":"Система","extra":false,"os":"","reset":"system","auto":false,"note":"Может повлиять на быстрый запуск и сохранение состояния при разряде.","group":""},{"i":59,"en":"Reduce Menu Show Delay","ru":"Сократить задержку появления меню","category":"Система","extra":false,"os":"","reset":"","auto":true,"note":"","group":""},{"i":60,"en":"Disable Network Throttling","ru":"Снять ограничение сетевого трафика для мультимедиа","category":"Система","extra":false,"os":"","reset":"","auto":true,"note":"Универсальный выигрыш в скорости не доказан. Нужны замеры.","group":""},{"i":61,"en":"Speed Up Shutdown","ru":"Ускорить завершение работы","category":"Система","extra":false,"os":"","reset":"","auto":true,"note":"Слишком короткое ожидание при выключении может помешать приложению завершить работу.","group":""},{"i":62,"en":"Optimize Multimedia CPU Priority","ru":"Изменить приоритет процессора для мультимедиа","category":"Система","extra":false,"os":"","reset":"","auto":true,"note":"","group":""},{"i":63,"en":"Show Verbose Status Messages","ru":"Подробно показывать этапы запуска и завершения работы","category":"Система","extra":false,"os":"","reset":"system","auto":false,"note":"","group":""},{"i":64,"en":"Disable Automatic Device Encryption","ru":"Отключить автоматическое шифрование устройства","category":"Система","extra":false,"os":"","reset":"","auto":false,"note":"Затрагивает автоматическую защиту данных. Исключить из массовых профилей Mango.","group":""},{"i":65,"en":"Disable Enhance Pointer Precision","ru":"Отключить ускорение указателя мыши","category":"Система","extra":false,"os":"","reset":"system","auto":false,"note":"","group":""},{"i":66,"en":"Disable Sticky Keys Shortcut","ru":"Отключить сочетание клавиш для залипания","category":"Система","extra":false,"os":"","reset":"system","auto":false,"note":"Затрагивает специальные возможности.","group":""},{"i":67,"en":"Disable Storage Sense","ru":"Отключить автоматическую очистку хранилища","category":"Система","extra":false,"os":"","reset":"","auto":false,"note":"Станет необходима ручная проверка свободного места.","group":""},{"i":68,"en":"Align Taskbar Left","ru":"Сместить значки панели задач влево","category":"Панель задач","extra":false,"os":"11","reset":"explorer","auto":false,"note":"","group":""},{"i":69,"en":"Always Show All Tray Icons","ru":"Всегда показывать все значки в области уведомлений","category":"Панель задач","extra":false,"os":"10","reset":"","auto":true,"note":"","group":""},{"i":70,"en":"Disable News and Interests","ru":"Отключить «Новости и интересы»","category":"Панель задач","extra":false,"os":"10","reset":"","auto":true,"note":"","group":""},{"i":71,"en":"Remove Meet Now Button","ru":"Убрать кнопку «Провести собрание»","category":"Панель задач","extra":false,"os":"10","reset":"","auto":true,"note":"","group":""},{"i":72,"en":"Hide Search from Taskbar","ru":"Скрыть поиск с панели задач","category":"Панель задач","extra":false,"os":"","reset":"","auto":true,"note":"","group":"Taskbar search"},{"i":73,"en":"Show Search Icon Only","ru":"Оставить только значок поиска","category":"Панель задач","extra":false,"os":"","reset":"","auto":false,"note":"","group":"Taskbar search"},{"i":74,"en":"Hide Task View Button","ru":"Скрыть кнопку представления задач","category":"Панель задач","extra":false,"os":"","reset":"","auto":true,"note":"","group":""},{"i":75,"en":"Enable End Task on Taskbar","ru":"Добавить завершение задачи с панели","category":"Панель задач","extra":false,"os":"11","reset":"","auto":true,"note":"","group":""},{"i":76,"en":"Use Small Taskbar Icons","ru":"Уменьшить значки панели задач","category":"Панель задач","extra":false,"os":"10","reset":"","auto":true,"note":"","group":""},{"i":77,"en":"Return to Last Active Window on Click","ru":"По щелчку переходить к последнему активному окну","category":"Панель задач","extra":false,"os":"","reset":"explorer","auto":false,"note":"","group":""},{"i":78,"en":"Disable Bing Search in Start Menu","ru":"Отключить поиск Bing в меню «Пуск»","category":"Оформление","extra":false,"os":"","reset":"","auto":true,"note":"","group":""},{"i":79,"en":"Enable Dark Mode","ru":"Включить тёмное оформление","category":"Оформление","extra":false,"os":"","reset":"","auto":false,"note":"","group":""},{"i":80,"en":"Enable Classic Context Menus","ru":"Вернуть классические контекстные меню","category":"Оформление","extra":false,"os":"11","reset":"explorer","auto":false,"note":"","group":""},{"i":81,"en":"Disable Lock Screen","ru":"Отключить экран блокировки","category":"Оформление","extra":false,"os":"","reset":"","auto":false,"note":"Уточните требования организации и параметры входа.","group":""},{"i":82,"en":"Show Most Used Apps in Start Menu","ru":"Показывать часто используемые приложения в «Пуске»","category":"Оформление","extra":false,"os":"","reset":"","auto":false,"note":"","group":""},{"i":83,"en":"Disable Snap Layouts When Dragging","ru":"Скрыть макеты при перетаскивании окна","category":"Оформление","extra":false,"os":"","reset":"","auto":false,"note":"","group":""},{"i":84,"en":"Disable Snap Suggestions","ru":"Отключить подсказки по размещению окон","category":"Оформление","extra":false,"os":"","reset":"","auto":false,"note":"","group":""},{"i":85,"en":"Disable Snap Assist Flyout","ru":"Скрыть всплывающую панель привязки окон","category":"Оформление","extra":false,"os":"","reset":"","auto":true,"note":"","group":""},{"i":86,"en":"Hide Edge Tabs in Alt Tab","ru":"Не показывать вкладки Edge в Alt+Tab","category":"Оформление","extra":false,"os":"11","reset":"","auto":false,"note":"","group":""},{"i":87,"en":"Disable Transparency Effects","ru":"Отключить прозрачность","category":"Оформление","extra":false,"os":"","reset":"","auto":false,"note":"","group":""},{"i":88,"en":"Hide Settings Home Page","ru":"Скрыть стартовую страницу «Параметров»","category":"Оформление","extra":false,"os":"11","reset":"","auto":false,"note":"","group":""},{"i":89,"en":"Set Start Menu to More Pins Layout","ru":"Оставить больше места для закреплённых значков «Пуска»","category":"Оформление","extra":false,"os":"11","reset":"","auto":true,"note":"","group":""},{"i":90,"en":"Disable Start Menu Phone Companion","ru":"Убрать панель телефона в меню «Пуск»","category":"Оформление","extra":false,"os":"11","reset":"explorer","auto":true,"note":"","group":""},{"i":91,"en":"Keep Update Pause Available","ru":"Сохранить возможность приостанавливать обновления","category":"Обновления","extra":false,"os":"","reset":"","auto":true,"note":"","group":""},{"i":92,"en":"Never Restart While Signed In","ru":"Запретить перезагрузку при активном сеансе","category":"Обновления","extra":false,"os":"","reset":"","auto":true,"note":"","group":""},{"i":93,"en":"Download Updates But Ask Before Installing","ru":"Спрашивать перед установкой загруженных обновлений","category":"Обновления","extra":false,"os":"","reset":"","auto":false,"note":"","group":""},{"i":94,"en":"Do Not Include Drivers in Updates","ru":"Исключить драйверы из обновлений Windows","category":"Обновления","extra":false,"os":"","reset":"","auto":false,"note":"Потребуется другой путь получения обновлений драйверов.","group":""},{"i":95,"en":"Do Not Restart Devices Automatically","ru":"Отключить автоматическую перезагрузку устройств","category":"Обновления","extra":false,"os":"","reset":"","auto":false,"note":"","group":""},{"i":96,"en":"Do Not Install Updates Early","ru":"Не устанавливать обновления досрочно","category":"Обновления","extra":false,"os":"","reset":"","auto":true,"note":"","group":""},{"i":97,"en":"Download Updates Only From Microsoft","ru":"Получать обновления только от Microsoft","category":"Обновления","extra":false,"os":"","reset":"","auto":false,"note":"","group":""},{"i":98,"en":"Do Not Download Device Icons and Info","ru":"Не загружать значки и сведения об устройствах","category":"Обновления","extra":false,"os":"","reset":"","auto":false,"note":"","group":""},{"i":99,"en":"Enable Hardware Accelerated GPU Scheduling","ru":"Включить аппаратное планирование GPU","category":"Игры и графика","extra":true,"os":"11","reset":"system","auto":false,"note":"Проверьте модель GPU, драйвер и версию Windows. Сравните время кадров до и после.","group":""},{"i":100,"en":"Prioritize Games in the Scheduler","ru":"Повысить приоритет игр в планировщике","category":"Игры и графика","extra":true,"os":"","reset":"system","auto":false,"note":"Приоритет игр может повлиять на параллельные задачи.","group":""},{"i":101,"en":"Honour Fullscreen Exclusive Mode","ru":"Сохранить эксклюзивный полноэкранный режим","category":"Игры и графика","extra":true,"os":"","reset":"","auto":false,"note":"","group":""},{"i":102,"en":"Enable Game Mode","ru":"Включить игровой режим Windows","category":"Игры и графика","extra":true,"os":"","reset":"","auto":true,"note":"","group":""},{"i":103,"en":"Disable Dynamic Lighting","ru":"Отключить динамическое освещение","category":"Игры и графика","extra":true,"os":"11","reset":"","auto":false,"note":"","group":""},{"i":104,"en":"Block the Advertising ID for Everyone","ru":"Блокировать рекламный идентификатор для всех","category":"Приватность","extra":true,"os":"","reset":"","auto":true,"note":"","group":""},{"i":105,"en":"Disable Cloud Clipboard Sync","ru":"Отключить облачную синхронизацию буфера обмена","category":"Приватность","extra":true,"os":"","reset":"","auto":false,"note":"","group":""},{"i":106,"en":"Disable Inking and Typing Personalization","ru":"Отключить персонализацию ввода и рукописного текста","category":"Приватность","extra":true,"os":"","reset":"","auto":true,"note":"","group":""},{"i":107,"en":"Disable Handwriting Data Sharing","ru":"Не отправлять данные рукописного ввода","category":"Приватность","extra":true,"os":"","reset":"","auto":false,"note":"","group":""},{"i":108,"en":"Disable Feedback Requests","ru":"Отключить запросы отзывов","category":"Приватность","extra":true,"os":"","reset":"","auto":true,"note":"","group":""},{"i":109,"en":"Disable Windows Error Reporting","ru":"Отключить отправку отчётов об ошибках Windows","category":"Приватность","extra":true,"os":"","reset":"","auto":false,"note":"При разборе сбоев может быть меньше диагностической информации.","group":""}], deck={"decks":[{"name":"Подготовка к собеседованию · SQL, Git, QA и данные","id":"77461752b96cb30eb494b902b22b98f8","parent":"","root":"77461752b96cb30eb494b902b22b98f8","cards":[{"id":"a84d919e578e47ea0dbd4814b515ce43","prompt":"В журнале откликов у одной вакансии три события. Как получить число вакансий, если идентификатор vacancy_id всегда заполнен?","options":[{"id":"3122f51cad6f479e55397d9c00e863ae","label":"COUNT(*)"},{"id":"2cd91ca9a4cafd1edac1dd64467e19ce","label":"COUNT(DISTINCT vacancy_id)"},{"id":"ea8ee33980746351b89dc719bd85d049","label":"SUM(vacancy_id)"}],"correct":["2cd91ca9a4cafd1edac1dd64467e19ce"],"note":"COUNT(DISTINCT ...) считает каждый уникальный идентификатор один раз."},{"id":"d55276d284cf070173cd2827ceccbb2e","prompt":"В таблице есть вакансии без зарплаты. Как выбрать только строки с неизвестной нижней границей?","options":[{"id":"3505631ce299bf392f64abae75de9ef2","label":"WHERE salary_from = NULL"},{"id":"10818d452e4dd3f8721b743fe8add98f","label":"WHERE salary_from = 0"},{"id":"2bfbe0f36fe11663c6f3913d5b4d62af","label":"WHERE salary_from IS NULL"}],"correct":["2bfbe0f36fe11663c6f3913d5b4d62af"],"note":"NULL означает отсутствие известного значения. Приравнивать его к нулю нельзя."},{"id":"17a8ea27ba794811432d6284ab72f7bd","prompt":"В отчёте нужны все вакансии, даже если по ним пока нет отклика. Таблица вакансий стоит слева. Какое соединение подойдёт?","options":[{"id":"78a3fda2580a2274b8ee9b562f133577","label":"LEFT JOIN"},{"id":"108c76041ec0a1c213df5b6da610da01","label":"INNER JOIN"},{"id":"b523caa2f30320b2e6e82d930c1577c2","label":"CROSS JOIN"}],"correct":["78a3fda2580a2274b8ee9b562f133577"],"note":"LEFT JOIN сохраняет строки левой таблицы. Не отбрасывайте строки без отклика последующим фильтром WHERE по правой таблице."},{"id":"ce1153d359cc17e1f99f3b6666171854","prompt":"В общей ветке уже опубликован ошибочный обычный коммит. Какая команда добавит новый коммит с обратными изменениями?","options":[{"id":"1bfa3dcc25d2634349aec3c6275e5253","label":"git restore ."},{"id":"304599e570a532ead76f9ef862c0931d","label":"git fetch"},{"id":"e338bcc67f36fe1a24fed1651348156f","label":"git revert \u003chash>"}],"correct":["e338bcc67f36fe1a24fed1651348156f"],"note":"git revert сохраняет историю. При конфликте потребуется согласовать изменения."},{"id":"dc64ceb8e2ba72507568d3e56c34ee09","prompt":"Перед коммитом часть правок уже добавлена в индекс. Как увидеть только подготовленные изменения по сравнению с HEAD?","options":[{"id":"735f96d9aef1063437bbf09242e1cae6","label":"git diff"},{"id":"661397148d2757c35afc4d8b46e1b2b1","label":"git diff --cached"},{"id":"f384642c6801718fbb38022ba45f5792","label":"git log -1"}],"correct":["661397148d2757c35afc4d8b46e1b2b1"],"note":"По умолчанию git diff показывает различия рабочего дерева и индекса. Флаг --cached сравнивает индекс с HEAD."},{"id":"04f8a875aa62ce7eabdc2faf4608c2bb","prompt":"Приложение разрешает загрузить файл размером до 1024 КиБ включительно. Какие целые размеры в КиБ проверят границу с обеих сторон и саму границу?","options":[{"id":"292156378b714d8efd92350cf47bc59e","label":"1023, 1024, 1025"},{"id":"6999ce0b1fd294e9cc66200e54cc323e","label":"1, 512, 1024"},{"id":"5f16cbadd8d05e23b7252ec5501537ba","label":"1024, 2048, 4096"}],"correct":["292156378b714d8efd92350cf47bc59e"],"note":"Проверьте последнее разрешённое значение и его ближайших соседей. Отдельно полезен тест с размером на один байт больше предела."},{"id":"2993f279be880fd114303af4984458bd","prompt":"Импорт одного и того же списка вакансий запускают дважды. Как проверить идемпотентность операции по отношению к карточкам вакансий?","options":[{"id":"df030bb679aeb552fc75129c2be80fe0","label":"Сравнить время выполнения двух запусков"},{"id":"460cda312ccad363bdddd41ebfbfe0f8","label":"Убедиться, что оба запуска завершились"},{"id":"947e8c29bea3b4f4ddb2eaab9540d195","label":"Сравнить состав карточек, их идентификаторы и значения полей после каждого запуска"}],"correct":["947e8c29bea3b4f4ddb2eaab9540d195"],"note":"Два успешных запуска могут породить дубли. Сравнивать нужно итоговое состояние карточек."},{"id":"bb48d2fb1e1d8b1e83055b690ea64a57","prompt":"После отправки заявки клиент дождался тайм-аута. Что можно утверждать о результате на сервере?","options":[{"id":"30ec459c44e95b23a575fdf50565aca8","label":"Сервер точно не получил заявку"},{"id":"7c3101db240ed951a53dcf7ed61a6121","label":"Результат неизвестен, перед повтором стоит проверить состояние заявки"},{"id":"d2bc073cfcdb5b83e1ab94212a5e9921","label":"Заявка обязательно принята"}],"correct":["7c3101db240ed951a53dcf7ed61a6121"],"note":"Ответ мог потеряться после успешной записи. Без проверки повтор запроса способен создать дубль."},{"id":"f9c855d8f97441cf577461f620c8fd41","prompt":"Функция Python принимает список как аргумент по умолчанию и добавляет в него элементы. Почему между вызовами могут сохраняться данные?","options":[{"id":"eeb489fb10b0903a88a8bba62bdec758","label":"Значение по умолчанию вычисляется один раз при определении функции"},{"id":"d8e79b34e25f4c0a8964d60e377539aa","label":"Python всегда копирует список"},{"id":"ac058c576eede0387af5838053eb6249","label":"Каждый вызов восстанавливает список из файла"}],"correct":["eeb489fb10b0903a88a8bba62bdec758"],"note":"Для нового списка на каждом вызове часто используют параметр со значением None и создают список внутри функции."},{"id":"e86d53dac1472dd8a1c213d2434aed33","prompt":"Какой тип данных JavaScript удобно использовать для хранения уникальных строк с названиями навыков?","options":[{"id":"59ed7020abd53f4738a54f9741866f0e","label":"Array без дополнительной обработки"},{"id":"08a966f02b8ee02a9c6e3ad2bc3b6234","label":"Date"},{"id":"7e7c98bf03cf203db0f32dfeb7c259eb","label":"Set"}],"correct":["7e7c98bf03cf203db0f32dfeb7c259eb"],"note":"Сначала приведите одинаковые написания к общему виду. Set различает регистр и пробелы."},{"id":"1eeac2bc11cf5b9e79bee66debbc31a8","prompt":"В выборке указаны зарплаты 70, 75, 80, 85 и 600 тысяч рублей. Чему равна медиана?","options":[{"id":"abb3e80cd98663a845f5e8184e0aba66","label":"182"},{"id":"5579540931a4c26ed8cf18d40a4d00b0","label":"80"},{"id":"c3dd944638dc8090a6b203787f7aed9f","label":"85"}],"correct":["5579540931a4c26ed8cf18d40a4d00b0"],"note":"В упорядоченном ряду из пяти чисел медиана стоит на третьем месте. 182 — среднее арифметическое."},{"id":"05febde191b290495698779649acf34f","prompt":"Система ищет отдельный навык Java в тексте вакансии. Какая проверка выявит ошибку простого поиска подстроки?","options":[{"id":"80e1692595794738b4d88c62befb3850","label":"Дать текст только с JavaScript и убедиться, что Java не отмечена"},{"id":"fc5073aae7676cb45de57ea09bf83c31","label":"Дать пустую строку"},{"id":"52b101323ce892fcef48dd1cf4d6b4b5","label":"Дважды добавить Java в список"}],"correct":["80e1692595794738b4d88c62befb3850"],"note":"Необходимо учитывать границы названий и отдельно проверять технологии со знаками, например C++ и C#."}]}],"tries":[]};
const key='mango.studio366.'+mode, enc=new TextEncoder(), pending=new Map();
const node=(tag,t='')=>{const n=document.createElement(tag);n.textContent=t;return n};
const val=id=>$(id).value.trim(), norm=s=>s.trim().toLowerCase().normalize('NFKC').replace(/\s+/g,' ');
const ok=(v,t='Проверьте данные')=>{if(!v)throw Error(t)};
const uid=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),x=>x.toString(16).padStart(2,'0')).join('');
let noticeTimer;const notice=(text,bad=false)=>{clearTimeout(noticeTimer);$('notice').textContent=text;$('notice').className=bad?'bad':'';if(!bad&&text)noticeTimer=setTimeout(()=>notice(''),5000)};
const run=fn=>async e=>{try{await fn(e)}catch(err){notice(err.message,true)}};
const click=(id,fn)=>$(id).onclick=run(fn);
const tick=(t,checked=false)=>{const l=node('label'),c=node('input');l.className='tick';c.type='checkbox';c.checked=checked;l.append(c,t);return l};
let seq=Date.now()%1000000, profile='', version=0, root='', role='', current='', ticket='', busy=false, ready=false, dirty=false, cards=[];
let data={rows:[],jobs:[],baseline:[]};
function native(action,p={}){
 return new Promise((resolve,reject)=>{
  const i=++seq;pending.set(i,{resolve,reject});
  MangoNative.request(i,JSON.stringify({action,...p}));
 });
}
window.nativeResult=(id,r)=>{const p=pending.get(id);if(!p)return;pending.delete(id);if(r.error)p.reject(Error(r.error));else p.resolve(r)};
async function api(op,params={}){
 const r=await fetch('/api/'+(op==='create'?'create':'studio'),{method:'POST',headers:{'X-Workshop':ticket,'Content-Type':'application/json'},body:JSON.stringify({profile,op,...params})});
 const o=await r.json();ok(r.ok&&!o.error,o.error||'Откройте Студию из Мастерской');return o;
}
async function change(fn){
 ok(ready&&!busy,'Дождитесь завершения обмена');busy=true;
 try{
  const next=JSON.parse(JSON.stringify(data));
  await fn(next);
  if(JSON.stringify(next)===JSON.stringify(data))return;
  ok(next.rows.length<=500&&next.jobs.length<=400&&enc.encode(JSON.stringify(next)).length<=2097152,'Превышен лимит локального хранилища');
  let saved;
  if(desktop)saved=await api('save',{version,data:next});
  else if(mobile)saved=await native('studioSave',{profile,version,data:next});
  else{
   const save=()=>{
    ok((JSON.parse(localStorage.getItem(key)||'null')?.version||0)===version,'Данные в другой вкладке изменились. Экспортируйте вариант и обновите страницу.');
    saved={version:version+1};localStorage.setItem(key,JSON.stringify({...saved,data:next}));
   };
   if(navigator.locks)await navigator.locks.request(key,save);else save();
  }
  version=saved.version;data=next;
 }finally{busy=false}
}
async function download(name,obj){
 const s=typeof obj==='string'?obj:JSON.stringify(obj,null,2);
 if(mobile){
  const bytes=enc.encode(s);let str='';
  for(let i=0;i<bytes.length;i+=16384)str+=String.fromCharCode(...bytes.subarray(i,i+16384));
  return native('export',{name,body:btoa(str)});
 }
 const a=node('a');a.href=URL.createObjectURL(new Blob([s],{type:name.endsWith('json')?'application/json':'text/plain;charset=utf-8'}));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),20000);
}
function file(fn,glb=false){
 const input=$('file');input.value='';input.accept=glb?'.glb':'.json,application/json';
 input.onchange=run(async()=>{const f=input.files[0];if(!f)return;if(glb)return fn(f);ok(f.size<=65536,'Максимум 64 КиБ');await fn(JSON.parse((await f.text()).replace(/^\uFEFF/,'')))});input.click();
}
const formats=[
 ['Услуги · Работы · Контакты','Связаться',5000,150],
 ['Предложение · Варианты · Примеры · Вопросы · Заявка','Оставить заявку',7000,200],
 ['Главная · Услуги · Команда · Кейсы · Контакты','Выбрать услугу',10000,300],
 ['Каталог · Фильтры · Товар · Корзина · Оформление','В корзину',17000,500]
];
const features=['Портфолио','Форма заявки','Поиск','Отзывы','Два языка','Каталог'];
const checks=['Первый экран объясняет предложение и содержит действие','На ширине 360 пикселей нет обрезанных элементов','Кнопки доступны с клавиатуры и имеют понятные названия','Каждый пример открывается с описанием','Форма показывает ошибки и подтверждение','Поиск обрабатывает пустой результат','Источник отзыва виден','Переключение языка сохраняет раздел','Карточка товара показывает цену'];
const readChecks=id=>Array.from($(id).querySelectorAll('input:checked'),x=>Number(x.value));
function drawChecks(id,list,selected,allowed){
 $(id).replaceChildren();list.forEach((t,i)=>{if(!allowed||allowed.includes(i)){const l=tick(t,selected.includes(i));l.firstChild.value=i;$(id).append(l)}});
}
function spec(){
 return {name:val('name'),goal:val('goal'),notes:val('notes'),kind:$('kind').selectedIndex,unit:val('unit'),cost:Number(val('cost')),features:readChecks('features'),done:readChecks('tasks')};
}
function valid(b){
 ok(b&&['name','goal','notes'].every((k,i)=>typeof b[k]==='string'&&b[k].length<=[120,500,3000][i]&&!b[k].includes('\0'))&&b.name.trim(),'Задайте название и проверьте длину полей');
 ok(Number.isInteger(b.cost)&&b.cost>=0&&b.cost<=1e9&&['RUB','BYN','USD','EUR'].includes(b.unit)&&Number.isInteger(b.kind)&&!!formats[b.kind],'Проверьте формат и бюджет');
 for(const [k,n] of [['features',6],['done',9]])ok(Array.isArray(b[k])&&b[k].length<=n&&new Set(b[k]).size===b[k].length&&b[k].every(x=>Number.isInteger(x)&&x>=0&&x<n),'Некорректные отметки');
 return b;
}
const get=id=>data.rows.find(x=>x.id===id);
function preview(){
 const b=spec(),f=formats[b.kind];
 $('mockTop').textContent=$('kind').selectedOptions[0].textContent;
 $('mockTitle').textContent=b.name||'Ваш проект';
 $('mockGoal').textContent=b.goal||'Что посетитель сможет сделать на сайте?';
 $('cta').textContent=f[1];
 $('blocks').replaceChildren(...[...new Set([...f[0].split(' · '),...b.features.map(i=>features[i])])].map(s=>node('span',s)));
 $('price').textContent='От '+b.cost.toLocaleString('ru')+' '+b.unit;
 const base=get(current),prev=dirty?base:get(base?.parent);
 const names={name:'название',goal:'цель',notes:'уточнения',kind:'формат',unit:'валюта',cost:'сумма',features:'разделы',done:'приёмка'};
 const diff=prev?Object.keys(names).filter(k=>JSON.stringify(b[k])!==JSON.stringify(prev[k])).map(k=>names[k]):[];
 const branches=base?data.rows.filter(r=>r.root===base.root&&!data.rows.some(n=>n.parent===r.id)).length:0;
 $('diff').textContent=(branches>1?'Ветвей '+branches+' · ':'')+(diff.length?'Изменено — '+diff.join(', '):base?'Версия '+base.id.slice(0,6):'Новый бриф')+(dirty?' · есть несохранённые изменения':'');
 $('share').textContent=base&&base.root===root?(role==='edit'?'Сохранённые версии передаются на ПК':'Только чтение. Сохранение создаст отдельный проект.'):'Локальная история';
}
function historyList(){
 $('history').replaceChildren(new Option('Новый проект',''));
 for(const b of [...data.rows].reverse())$('history').add(new Option(b.name+' · '+new Date(b.at).toLocaleString('ru')+' · '+b.id.slice(0,6)+(b.parent?' ← '+b.parent.slice(0,6):''),b.id));
 $('history').value=current;
}
function load(id='',b=get(id)||{name:'',notes:'',goal:'',kind:1,cost:7000,unit:'RUB',features:[],done:[]}){
 current=id;dirty=false;historyList();
 for(const k of ['name','notes','goal','cost','unit'])$(k).value=b[k];
 $('kind').selectedIndex=b.kind;drawChecks('features',features,b.features);drawChecks('tasks',checks,b.done,[0,1,2,...b.features.map(i=>3+i)]);preview();
}
$('design').oninput=e=>{
 if(e.target.id==='history')return;dirty=true;
 if(e.target.id==='kind'||e.target.id==='unit'){
  const b=spec();$('cost').value=formats[b.kind][{RUB:2,BYN:3}[b.unit]]??0;
 }
 if($('features').contains(e.target))drawChecks('tasks',checks,readChecks('tasks'),[0,1,2,...readChecks('features').map(i=>3+i)]);
 preview();
};
function leave(){return !dirty||confirm('Отменить несохранённые изменения брифа?')}
$('history').onchange=()=>{if(leave())load(val('history'));else $('history').value=current};
click('new',()=>{if(leave())load()});
click('size',()=>$('size').setAttribute('aria-pressed',String($('mock').classList.toggle('mobile'))));
click('import',()=>file(o=>{ok(o.schema==='mango.brief/1');const b=valid(o.brief);if(leave()){load('',b);dirty=true;preview()}}));
click('json',()=>download('Mango-Brief.json',{schema:'mango.brief/1',brief:valid(spec())}));
function brief(){
 const b=valid(spec()),f=formats[b.kind];
 return [b.name,$('mockTop').textContent,b.goal,$('price').textContent,f[0],f[1],...b.features.map(i=>features[i]),b.notes,'Приёмка',...[0,1,2,...b.features.map(i=>3+i)].map(i=>(b.done.includes(i)?'[x] ':'[ ] ')+checks[i])].join('\n');
}
click('txt',()=>download('Mango-Brief.txt',brief()));
click('task',async()=>{const title=brief();ok(title.length<=4000,'Сократите текст для задачи');if(confirm('Добавить бриф в задачи Мастерской? Участники проекта увидят его текст.')){await api('create',{title});notice('Задача создана')}});
click('save',async()=>{
 const b=valid(spec()),id=uid(),old=get(current),parent=old&&(!root||old.root!==root||role==='edit')?old:null;
 await change(next=>next.rows.push({...b,id,parent:parent?.id||'',root:parent?.root||id,at:Date.now()}));
 if(JSON.stringify(spec())===JSON.stringify(b))load(id);else historyList();
 notice('Версия сохранена на устройстве');if(root)await sync();
});
async function sync(){
 if(!root||busy)return;
 const old=data.rows.filter(r=>r.root===root).at(-1)?.id;
 const rows=role==='edit'?data.rows.filter(r=>r.root===root):[];
 await change(async next=>{
  const reply=await native('send',{profile,request:{op:'studio',rows}});
  for(const b of reply.rows){
   ok(b.root===root&&/^[a-f0-9]{32}$/.test(b.id));
   if(!get(b.id))next.rows.push(valid(b));
  }
 });
 const latest=data.rows.filter(r=>r.root===root).at(-1);
 if(!dirty&&(!current||current===old)&&latest&&latest.id!==current)load(latest.id);else{historyList();preview()}
 $('sync').textContent='Обновлено · '+new Date().toLocaleTimeString('ru');
}
click('sync',sync);

async function refresh(){
 if(busy||document.hidden||!ready)return;
 const v=version,state=await api('read');
 if(busy||version!==v)return;
 if(state.profile!==profile){ready=false;location.reload();return}
 if(state.version===version)return;
 const was=get(current),atTip=was&&!data.rows.some(r=>r.parent===current);
 data=state.data;version=state.version;
 const latest=atTip&&data.rows.filter(r=>r.root===was.root).at(-1);
 if(!dirty&&latest&&latest.parent===current)load(latest.id);
 else{historyList();preview()}
 jobs();notice(dirty?'На ПК есть новая версия. Ваш вариант остаётся в редакторе.':'Локальная история обновлена');
}

const edge=c=>!!c&&/[\p{L}\p{N}_+#]/u.test(c);
function seen(s,k){
 for(let i=s.indexOf(k);i>=0;i=s.indexOf(k,i+1))if(!edge(s[i-1])&&!edge(s[i+k.length]))return true;
 return false;
}
function compare(){
 const cv=norm(val('cv')),all=new Map(val('skills').split(/[,;\n]/).map(x=>[norm(x),x.trim()]).filter(([x])=>x));
 ok(cv&&all.size&&all.size<=200,'Введите резюме и от 1 до 200 требований');
 const yes=[],no=[];for(const [k,t] of all)(seen(cv,k)?yes:no).push(t);
 $('report').replaceChildren(node('h3','Найдено '+yes.length+' из '+all.size),node('p',yes.join(' · ')),node('p','Проверить — '+(no.join(' · ')||'все слова есть')));
 return no.join(', ');
}
click('compare',compare);
for(const key of ['cv','skills'])$(key).oninput=()=>$('report').replaceChildren();
click('clear',()=>{$('cv').value='';$('report').replaceChildren()});
click('academy',()=>mobile?MangoNative.academy():desktop||agent?location.assign('academy365.html'):download('Mango-Academy-HH-12.json',deck));
if(!desktop&&!mobile&&!agent)$('academy').textContent='12 карточек HH · JSON';
const states=['Сохранено','Отклик','Собеседование','Предложение','Закрыто'];
function jobs(){
 $('jobs').replaceChildren();
 for(const j of [...data.jobs].sort((a,b)=>(a.due||'z').localeCompare(b.due||'z'))){
  const box=node('article'),s=node('select'),i=data.jobs.indexOf(j);
  states.forEach(x=>s.add(new Option(x)));s.selectedIndex=j.status;s.setAttribute('aria-label','Статус '+j.title);
  s.onchange=run(async()=>{const n=s.selectedIndex;try{await change(d=>{d.jobs[i].status=n})}finally{jobs()}});
  box.append(node('strong',j.title),s,node('small',j.due?'Следующий шаг · '+j.due:'Срок не назначен'),node('p',j.missing?'Повторить — '+j.missing:''));
  $('jobs').append(box);
 }
}
click('track',async()=>{
 const title=val('job');ok(title,'Укажите компанию и должность');
 ok(!data.jobs.some(j=>norm(j.title)===norm(title)),'Такая вакансия уже есть');
 const missing=val('cv')||val('skills')?compare():'';
 ok(missing.length<=4000&&$('due').validity.valid,'Проверьте список требований и дату');
 await change(d=>d.jobs.push({title,missing,due:val('due'),status:0}));jobs();notice('Вакансия сохранена');
});
click('joblist',()=>download('Mango-Jobs.json',{schema:'mango.jobs/1',jobs:data.jobs}));
const picked=new Set(),allowed=[36,39,68];
const compatible=(r,v)=>!r.os||Number(r.os)===v;
const plan=(v=+val('os'),a=Array.from(picked))=>({schema:'mango.win/1',os:v,rules:a,apply:a.filter(i=>allowed.includes(i)&&compatible(rules.find(x=>x.i===i),v)&&(i!==68||v===11))});
for(const c of [...new Set(rules.map(x=>x.category))])$('cat').add(new Option(c));
function renderRules(){
 const visible=rules.filter(r=>(!val('cat')||val('cat')===r.category)&&(!$('chosen').checked||picked.has(r.i))&&norm([r.ru,r.en,r.i].join(' ')).includes(norm(val('find'))));
 $('rules').replaceChildren();
 for(const r of visible){
  const el=node('article'),l=tick(r.ru,picked.has(r.i)),show=compatible(r,+val('os'));
  l.firstChild.disabled=!show;
  const badge=node('div','№ '+r.i+' · '+r.category+' · '+(r.os?'Windows '+r.os:'Версия не указана'));badge.className='badge';
  l.firstChild.onchange=()=>{if(l.firstChild.checked)picked.add(r.i);else picked.delete(r.i);if($('chosen').checked)renderRules();else counts()};
  el.append(badge,l,node('small',r.en),node('small',!show?'Другая версия Windows':plan(+val('os'),[r.i]).apply.length?'Доступно через WinPlan · повторный вход':'Только справочно'));
  if(r.note)el.append(node('small',r.note));
  $('rules').append(el);
 }
 function counts(){$('counts').textContent='Показано '+visible.length+' из '+rules.length+' · выбрано '+picked.size+' · WinPlan '+plan().apply.length}
 counts();
}
for(const id of ['cat','find','chosen'])$(id).oninput=renderRules;
$('os').onchange=()=>{for(const r of rules)if(!compatible(r,+val('os')))picked.delete(r.i);renderRules()};
click('profileOut',()=>download('Mango-Win.json',plan()));
click('profileIn',()=>file(p=>{
 ok(p.schema==='mango.win/1'&&[10,11].includes(p.os)&&Array.isArray(p.rules)&&new Set(p.rules).size===p.rules.length&&p.rules.every(i=>rules.some(x=>x.i===i&&compatible(x,p.os)))&&JSON.stringify(plan(p.os,p.rules).apply)===JSON.stringify(p.apply)&&Object.keys(p).length===4,'Несовместимый профиль Windows');
 $('os').value=p.os;picked.clear();p.rules.forEach(i=>picked.add(i));$('find').value='';$('cat').value='';$('chosen').checked=true;renderRules();
}));
$('license').textContent="MIT License\n\nCopyright (c) 2024 A Belim app creation (Builtbybel)\n\nPermission is hereby granted, free of charge, to any person obtaining a copy\nof this software and associated documentation files (the \"Software\"), to deal\nin the Software without restriction, including without limitation the rights\nto use, copy, modify, merge, publish, distribute, sublicense, and/or sell\ncopies of the Software, and to permit persons to whom the Software is\nfurnished to do so, subject to the following conditions:\n\nThe above copyright notice and this permission notice shall be included in all\ncopies or substantial portions of the Software.\n\nTHE SOFTWARE IS PROVIDED \"AS IS\", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR\nIMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,\nFITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE\nAUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER\nLIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,\nOUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE\nSOFTWARE.";
function estimate(){
 const v=Number(val('vram'));
 $('est').replaceChildren(...[['Геометрия',10],['Текстуры',21],['Вместе',29]].map(([t,g])=>node('p',t+' · '+g+' ГБ'+(val('vram')&&$('vram').validity.valid?(v>=g*1024?' · в пределах оценки':' · не хватает '+(g*1024-v)+' МиБ'):''))));
}
$('vram').oninput=estimate;
async function gpu(){
 const snap=await api('gpu');cards=snap.cards;
 $('cards').replaceChildren(node('small',snap.note||'Показания GPU Center'));
 for(const c of cards){
  const before=data.baseline.find(b=>b.name===c.name);
  $('cards').append(node('p',c.name+' · '+(before&&before.driver!==c.driver?before.driver+' → ':'')+(c.driver||'версия неизвестна')+(c.free!=null?' · '+c.free+' МиБ свободно':'')));
 }
 const values=cards.filter(c=>c.source==='nvidia-smi'&&Number.isFinite(c.free)).map(c=>c.free);
 $('vram').value=values.length?Math.max(...values):'';estimate();$('baseline').hidden=!cards.length;
}
click('gpu',gpu);
click('baseline',async()=>{await change(d=>{d.baseline=cards.map(c=>({name:c.name,driver:c.driver||''}))});notice('Снимок драйверов сохранён');await gpu()});
click('editor',async()=>{if(leave()){const uri=(await api('forma')).path;sessionStorage.setItem('mango.studio.entry','forma');location.assign(uri)}});
click('inspect',()=>file(async f=>{
 const a=new DataView(await f.slice(0,20).arrayBuffer());
 ok(a.byteLength===20&&a.getUint32(0,true)===0x46546c67&&a.getUint32(4,true)===2&&a.getUint32(8,true)===f.size&&a.getUint32(16,true)===0x4e4f534a,'Неверный заголовок GLB 2');
 const n=a.getUint32(12,true);ok(n<=8388608&&20+n<=f.size&&n%4===0,'Проверьте размер JSON');
 const j=JSON.parse(await f.slice(20,20+n).text());
 ok(j.asset?.version==='2.0'&&Array.isArray(j.meshes)&&j.meshes.length,'Нет геометрии GLB 2');
 ok(![...(j.buffers||[]),...(j.images||[])].some(b=>b.uri&&!/^data:/i.test(b.uri)),'Есть ссылки на внешние файлы');
 $('mesh').textContent=f.name+' · заголовок и JSON проверены · объектов '+j.meshes.length+' · материалов '+(j.materials?.length||0);
},true));
function tab(id){
 for(const s of document.querySelectorAll('section'))s.hidden=s.id!==id;
 for(const b of document.querySelectorAll('[data-tab]'))b.setAttribute('aria-current',String(b.dataset.tab===id));
 if(id==='win')renderRules();
 if(id==='forma'&&desktop&&ready)run(gpu)();
}
for(const b of document.querySelectorAll('[data-tab]'))b.onclick=()=>{notice('');tab(b.dataset.tab)};
async function start(){
 let state,first='design';
 $('task').hidden=$('gpu').hidden=$('editor').hidden=!desktop;
 $('back').hidden=!(desktop||mobile||agent);
 click('back',()=>{if(leave())mobile?MangoNative.projects():location.assign(agent?'/agent/':'/')});
 if(desktop){
  const part=location.hash.slice(1);
  if(['design','career','win','forma'].includes(part))first=part;
  else if(part)sessionStorage.workshop=part;
  ticket=sessionStorage.workshop||'';if(part)history.replaceState(null,'',location.pathname);
  state=await api('read');
 }else if(mobile)state=await native('studioRead');
 else{
  try{state=JSON.parse(localStorage.getItem(key)||'null')}catch{notice('Хранилище браузера недоступно. Используйте экспорт.',true)}
 }
 if(state){({profile='',version,data,root='',role=''}=state)}
 $('who').textContent=state?.name||(root?'Mango ID · QR':mobile?'На телефоне':'В этом браузере');
 if(profile==='guest'&&desktop)$('who').textContent='Гость · общий профиль проекта';
 ready=true;load(data.rows.at(-1)?.id||'');jobs();estimate();tab(first);
 if(desktop){setInterval(run(refresh),6500);document.addEventListener('visibilitychange',run(refresh))}
 if(root){
  $('sync').hidden=false;
  const refresh=()=>{if(!document.hidden)sync().catch(()=>{$('sync').textContent='Повторить обмен'})};
  refresh();setInterval(refresh,15000);
 }
}
const download366=run(t=>download('Forma-Local.txt',t));
(()=>{
 const e=k=>document.getElementById(k+'366'),el=e('models');
 const items={
  blender:['Подготовка статичной модели в Blender 4.3+. Результат — GLB и отчёт. Существующая UV сохраняется. Упрощение приблизительное.','','model.glb'],
  shape20:['Базовый генератор Hunyuan3D 2.0 → GLB. Нужен отдельный снимок с весами FP16 в формате safetensors.','Hunyuan3D-2','image.png'],
  shape:['Техника и предметы. Изображение на прозрачном фоне → сетка GLB. Сверяется снимок Tencent.','Hunyuan3D-2.1','image.png'],
  paint:['Изображение и GLB → текстурированный OBJ с материалами. Сохраните файлы рядом. Смотрите текстуры в Blender.','Hunyuan3D-2.1','image.png shape.glb',' --dino DINOv2-giant --esrgan RealESRGAN_x4plus.pth'],
  trellis:['TRELLIS-image-large. Объект по центру кадра → детальная модель GLB. Нужны CUDA и локальный DINOv2.','TRELLIS','image.png',' --dino dinov2 --dino-weight dinov2_vitl14_pretrain.pth'],
  triposr:['Один предмет в центре на нейтральном фоне → GLB с цветами вершин. Если CUDA недоступна, используется CPU.','TripoSR','image.png'],
  sf3d:['Вырезанный объект в RGBA → GLB с UV и текстурой 1024. Проверьте условия Stability AI.','stable-fast-3d','image.png'],
  instantmesh:['Шесть квадратных видов на белом фоне → OBJ. Азимуты 30°, 90°, 150°, 210°, 270°, 330°. Наклоны чередуются +20° и −10°. Угол обзора 30°.','InstantMesh','view1.png view2.png view3.png view4.png view5.png view6.png',' --dino dino-vitb16']
 };
 function show(){
  const engine=e('engine').value,[help,repo,input,extra='']=items[engine],blend=engine==='blender';
  e('blend').hidden=!blend;e('help').textContent=help;
  const base=engine+(blend?'':' --repo '+repo+' --weights weights/'+engine+extra);
  const opts=blend?(e('uv').checked?' --uv':'')+(e('views').checked?' --views':'')+' --limit '+Number(e('limit').value):'';
  e('cmd').textContent='python FormaLocal.py check '+base+'\n\npython FormaLocal.py run '+base+' --input '+input+' --out result-'+engine+opts;
 }
 show();el.addEventListener('change',show);
 e('open').hidden=!document.getElementById('load');
 if(e('launcher')){
  try{
   if(sessionStorage.getItem('mango.studio.entry')==='forma'){
    sessionStorage.removeItem('mango.studio.entry');
    history.replaceState(null,'',location.pathname+'#studio');
   }
  }catch{}
  e('launcher').onclick=()=>e('window').showModal();
  e('close').onclick=()=>e('window').close();
 }
 e('open').onclick=()=>{e('window')?.close();document.getElementById('load').click()};
 e('save').onclick=()=>{
  const t=e('cmd').textContent;
  if(typeof download366==='function'){download366(t);return}
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([t],{type:'text/plain;charset=utf-8'}));a.download='Forma-Local.txt';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),10000);
 };
})();

run(start)();
})();
