'use strict';
const brain10 = (() => {
  modes.brain = ['ИИ-центр', 'ИИ-центр'];
  paths.brain = 'M3 13l7-3 3-7 3 7 6 3-6 3-3 6-3-6zM4 3v5M1.5 5.5h5';
  // The top-level router drops the query string before mounting the panel.
  let initialSkills = location.hash==='#brain' && new URLSearchParams(location.search).get('panel')==='skills';
  const examples = [
    {"repo": "serejaris/telegram-skills", "id": "tg-rich-digest", "url": "https://github.com/serejaris/telegram-skills/blob/HEAD/skills/tg-rich-digest/SKILL.md", "category": "Telegram", "name": "Дайджест канала", "text": "По предоставленным текстам подготовь обзор канала. Объедини повторы, отдели рекламу и приведи номера записей рядом с выводами. Начни с трёх главных тем, затем перечисли полезные материалы и ограничения охвата. Не утверждай, что изучена вся история, без подтверждения обеих границ ленты.", "tools": "Для публикации нужен Telegram Bot API"},
    {"repo": "anthropics/skills", "id": "webapp-testing", "url": "https://github.com/anthropics/skills/blob/HEAD/skills/webapp-testing/SKILL.md", "category": "Браузер", "name": "Проверка веб-приложения", "text": "Составь проверки для описанного пользовательского сценария. Для каждой укажи исходные условия, действия, ожидаемый результат и признак сбоя. Обязательно проверь повторное нажатие, медленную сеть и телефон. Отдели выполненные проверки от предложенных.", "tools": "Playwright и Chromium"},
    {"repo": "Yesterday-AI/skills", "id": "agentic-news-digest", "url": "https://github.com/Yesterday-AI/skills/blob/HEAD/plugins/personal-agent/skills/agentic-news-digest/SKILL.md", "category": "Обзоры", "name": "Дайджест новостей", "text": "Сгруппируй новости по событиям, убери повторы и раздели факт и мнение автора. Для каждого события укажи дату, первоисточник при наличии и значение для читателя. В конце перечисли расхождения между источниками.", "tools": "Материалы или поиск с источниками"},
    {"repo": "anthropics/skills", "id": "pdf", "url": "https://github.com/anthropics/skills/blob/HEAD/skills/pdf/SKILL.md", "category": "Документы", "name": "Разбор PDF", "text": "По предоставленным страницам составь резюме, таблицу фактов и список неясностей. Сохрани единицы измерения. Ссылайся на номера страниц, если они видны. Отметь сомнительные места распознавания и пропущенные страницы.", "tools": "Средства чтения PDF, для сканов нужен OCR"},
    {"repo": "obra/superpowers", "id": "systematic-debugging", "url": "https://github.com/obra/superpowers/blob/HEAD/skills/systematic-debugging/SKILL.md", "category": "Код", "name": "Поиск причины ошибки", "text": "Зафиксируй симптом и минимальный сценарий. Раздели наблюдения и гипотезы, подбери проверку для каждой. Перед исправлением укажи, какие данные подтвердят причину. Дай тест от повторного появления ошибки.", "tools": "Журналы и тестовая среда"},
    {"repo": "anthropics/skills", "id": "frontend-design", "url": "https://github.com/anthropics/skills/blob/HEAD/skills/frontend-design/SKILL.md", "category": "Дизайн", "name": "Дизайн страницы", "text": "Определи главное действие на странице. Предложи структуру экрана, визуальную иерархию, палитру и типографику. Покажи компактный пример HTML и CSS. Учти клавиатуру, узкий экран и длинные подписи на русском.", "tools": "Редактор проекта и браузер"},
    {"repo": "serejaris/telegram-skills", "id": "tg-rich-messages", "url": "https://github.com/serejaris/telegram-skills/blob/HEAD/skills/tg-rich-messages/SKILL.md", "category": "Telegram", "name": "Оформление поста", "text": "Составь черновик поста на русском языке. Используй короткий заголовок, вводную строку, список основных фактов и ссылки из материала. Раздели длинное сообщение на самостоятельные части. Перед публикацией покажи черновик пользователю.", "tools": "Для публикации нужен Telegram Bot API"},
    {"repo": "moonlight-lupin/agent-skills", "id": "news-monitoring", "url": "https://github.com/moonlight-lupin/agent-skills/blob/HEAD/research/news-monitoring/SKILL.md", "category": "Обзоры", "name": "Что изменилось за неделю", "text": "Сравни две подборки за разные периоды. Покажи новые события, уточнения и опровергнутые сведения. Укажи даты, источники и вопросы, за которыми стоит следить. Если второй подборки нет, обозначь границы сравнения.", "tools": "Два набора материалов или планировщик"},
    {"repo": "github/awesome-copilot", "id": "playwright-generate-test", "url": "https://github.com/github/awesome-copilot/blob/HEAD/skills/playwright-generate-test/SKILL.md", "category": "Браузер", "name": "Тест пользовательского сценария", "text": "Напиши тест Playwright по сценарию. Используй понятные роли и названия элементов, дождись фактического результата. Для скачивания проверь событие, имя и содержимое файла. Отдельно проверь отказ сети и ограниченный предпросмотр.", "tools": "Playwright MCP и тестовый браузер"},
    {"repo": "addyosmani/agent-skills", "id": "browser-testing-with-devtools", "url": "https://github.com/addyosmani/agent-skills/blob/HEAD/skills/browser-testing-with-devtools/SKILL.md", "category": "Браузер", "name": "Диагностика в DevTools", "text": "По разрешённым журналам и наблюдениям сопоставь действия пользователя с ошибками интерфейса и сетевыми ответами. Приведи время, шаг, ожидаемый и фактический результат. Исключи из отчёта личные данные и значения полей.", "tools": "Chrome DevTools MCP"},
    {"repo": "anthropics/skills", "id": "skill-creator", "url": "https://github.com/anthropics/skills/blob/HEAD/skills/skill-creator/SKILL.md", "category": "Планирование", "name": "Создать свой навык", "text": "Преврати повторяющуюся задачу в инструкцию до 600 символов для Mango. Укажи входные данные, границы действий, формат ответа и проверку качества. Отдельно дай три примера для проверки, включая случай с недостатком данных.", "tools": "Редактор навыков и примеры задач"},
    {"repo": "anthropics/skills", "id": "xlsx", "url": "https://github.com/anthropics/skills/blob/HEAD/skills/xlsx/SKILL.md", "category": "Документы", "name": "Проверка таблицы Excel", "text": "Проверь присланные строки и формулы на пропуски, дубли, разные типы данных и ошибочные итоги. Для каждого замечания укажи ячейку или столбец, объяснение и вариант формулы. Сверь контрольную сумму на примере.", "tools": "Редактор XLSX и пересчёт формул"},
    {"repo": "anthropics/skills", "id": "pptx", "url": "https://github.com/anthropics/skills/blob/HEAD/skills/pptx/SKILL.md", "category": "Документы", "name": "Структура презентации", "text": "Собери из материала план презентации для указанной аудитории. На каждом слайде оставь один тезис, доказательство и подходящую иллюстрацию. Добавь заметки докладчика, закончи конкретным решением. Сохрани источники.", "tools": "Редактор PPTX и просмотр слайдов"},
    {"repo": "anthropics/skills", "id": "docx", "url": "https://github.com/anthropics/skills/blob/HEAD/skills/docx/SKILL.md", "category": "Документы", "name": "Оформление документа Word", "text": "Подготовь документ с заголовками двух уровней, коротким резюме и выводами. Приведи даты, списки и единицы измерения к единому виду. Отметь места для таблиц, нерешённые вопросы и данные, требующие подтверждения.", "tools": "Редактор DOCX"},
    {"repo": "anthropics/skills", "id": "doc-coauthoring", "url": "https://github.com/anthropics/skills/blob/HEAD/skills/doc-coauthoring/SKILL.md", "category": "Документы", "name": "Совместное написание текста", "text": "Определи читателя и решение, которое ему нужно принять. Предложи краткое оглавление, затем черновик. Проверь, на какие вопросы читателя он ещё не отвечает. Укажи, где нужен источник.", "tools": "Инструкция для чата"},
    {"repo": "anthropics/skills", "id": "mcp-builder", "url": "https://github.com/anthropics/skills/blob/HEAD/skills/mcp-builder/SKILL.md", "category": "Код", "name": "Проектирование MCP-сервера", "text": "Опиши интерфейс интеграции с MCP. Для каждого действия укажи входные поля, пример результата и понятную ошибку. Раздели чтение и изменение данных, укажи минимальные разрешения. Составь проверки на тестовых данных.", "tools": "MCP SDK и тестовый клиент"},
    {"repo": "anthropics/skills", "id": "web-artifacts-builder", "url": "https://github.com/anthropics/skills/blob/HEAD/skills/web-artifacts-builder/SKILL.md", "category": "Дизайн", "name": "Прототип веб-интерфейса", "text": "Составь автономный прототип на HTML, CSS и JavaScript по описанию. Реализуй основное действие и состояния загрузки, пустого списка и ошибки. Объясни, что хранится локально и какие функции требуют подключения сервера.", "tools": "Среда сборки и браузер"},
    {"repo": "vercel-labs/agent-skills", "id": "vercel-react-best-practices", "url": "https://github.com/vercel-labs/agent-skills/blob/HEAD/skills/react-best-practices/SKILL.md", "category": "Код", "name": "Ускорение React и Next.js", "text": "По коду проверь последовательные запросы, размер клиентского пакета и лишние рендеры. Предложи небольшие исправления по приоритету и способ измерить каждое. Цифры ускорения приводи только при наличии замеров.", "tools": "Исходники и профилировщик"},
    {"repo": "vercel-labs/agent-skills", "id": "web-design-guidelines", "url": "https://github.com/vercel-labs/agent-skills/blob/HEAD/skills/web-design-guidelines/SKILL.md", "category": "Дизайн", "name": "Проверка удобства сайта", "text": "Проверь форму, кнопки, подписи, контраст, фокус с клавиатуры и мобильную раскладку. Для каждого замечания укажи, что помешает пользователю, как воспроизвести проблему и как проверить исправление.", "tools": "Код интерфейса и браузер"},
    {"repo": "vercel-labs/agent-skills", "id": "vercel-composition-patterns", "url": "https://github.com/vercel-labs/agent-skills/blob/HEAD/skills/composition-patterns/SKILL.md", "category": "Код", "name": "Композиция React-компонентов", "text": "Найди компоненты с лишними переключателями и дублирующимся состоянием. Предложи разбиение по ответственности и небольшой пример использования с сохранением существующих сценариев.", "tools": "Исходники React"},
    {"repo": "vercel-labs/agent-skills", "id": "writing-guidelines", "url": "https://github.com/vercel-labs/agent-skills/blob/HEAD/skills/writing-guidelines/SKILL.md", "category": "Документы", "name": "Редактура инструкции", "text": "Перепиши инструкцию простым русским языком. Вынеси результат в начало, дай действия по порядку и способ проверить каждый важный шаг. Сохрани точные имена кнопок, предупреждения и ограничения.", "tools": "Инструкция для чата"},
    {"repo": "obra/superpowers", "id": "test-driven-development", "url": "https://github.com/obra/superpowers/blob/HEAD/skills/test-driven-development/SKILL.md", "category": "Код", "name": "Разработка через тесты", "text": "Сформулируй ожидаемое поведение и минимальный тест, который выявляет проблему. Предложи минимальную правку, повторную проверку и безопасное упрощение. Покажи, какие результаты получены фактически.", "tools": "Среда запуска тестов"},
    {"repo": "obra/superpowers", "id": "writing-plans", "url": "https://github.com/obra/superpowers/blob/HEAD/skills/writing-plans/SKILL.md", "category": "Планирование", "name": "План реализации", "text": "Разбей цель на небольшие проверяемые шаги. Для каждого укажи зависимости, ожидаемый результат и способ проверки. Выдели действия, где требуется решение владельца. Заверши списком критериев готовности.", "tools": "Инструкция для чата"},
    {"repo": "obra/superpowers", "id": "verification-before-completion", "url": "https://github.com/obra/superpowers/blob/HEAD/skills/verification-before-completion/SKILL.md", "category": "Планирование", "name": "Проверка готовности", "text": "Сопоставь каждое обещание с доказательством. Выдай таблицу из требования, проверки, наблюдаемого результата и статуса. Для непроверенных пунктов дай самый короткий способ проверки. Сбой теста указывай явно.", "tools": "Логи проверок или инструкция для чата"},
    {"repo": "obra/superpowers", "id": "requesting-code-review", "url": "https://github.com/obra/superpowers/blob/HEAD/skills/requesting-code-review/SKILL.md", "category": "Код", "name": "Ревью изменений", "text": "Проверь изменения на потери данных, сломанные сценарии, необработанные ошибки и недостающие тесты. Представь замечания по важности с указанием файла, условия возникновения, последствий и теста. Отдельно отметь допущения.", "tools": "Код или diff"},
    {"repo": "vercel-labs/agent-browser", "id": "agent-browser", "url": "https://github.com/vercel-labs/agent-browser/blob/HEAD/skills/agent-browser/SKILL.md", "category": "Браузер", "name": "План работы в браузере", "text": "По цели и видимым элементам страницы составь последовательность действий с проверкой результата после каждого перехода. При неоднозначности остановись. Не повторяй отправку формы вслепую. Перед изменением данных запроси подтверждение.", "tools": "Agent Browser CLI и Chromium"},
    {"repo": "googleworkspace/cli", "id": "gws-sheets", "url": "https://github.com/googleworkspace/cli/blob/HEAD/skills/gws-sheets/SKILL.md", "category": "Google", "name": "Таблицы через Google Workspace", "text": "Определи лист, диапазон и типы столбцов. По присланным строкам предложи формулы и проверку итогов. Перед записью покажи точный диапазон и какие значения будут изменены.", "tools": "Google Workspace CLI и доступ к Sheets"},
    {"repo": "googleworkspace/cli", "id": "gws-drive", "url": "https://github.com/googleworkspace/cli/blob/HEAD/skills/gws-drive/SKILL.md", "category": "Google", "name": "Порядок на Google Диске", "text": "По списку файлов сгруппируй материалы по проекту и типу. Отдельно укажи возможные дубликаты и критерии проверки. Предложи план перемещений с исходным и новым путём. Ничего не удаляй.", "tools": "Google Workspace CLI и доступ к Drive"},
    {"repo": "googleworkspace/cli", "id": "gws-gmail-triage", "url": "https://github.com/googleworkspace/cli/blob/HEAD/skills/gws-gmail-triage/SKILL.md", "category": "Google", "name": "Разбор входящей почты", "text": "Сгруппируй переданные письма по срочности. Для каждого важного письма укажи отправителя, задачу, срок и короткий черновик ответа. Не отправляй письма и не меняй их статус.", "tools": "Google Workspace CLI и доступ к Gmail"},
    {"repo": "googleworkspace/cli", "id": "gws-calendar-agenda", "url": "https://github.com/googleworkspace/cli/blob/HEAD/skills/gws-calendar-agenda/SKILL.md", "category": "Google", "name": "Повестка дня", "text": "Разложи встречи по времени, укажи часовой пояс и пересечения. Найди свободные окна для приоритетных дел, добавь время на подготовку. Отмечай недостающие даты и не меняй календарь.", "tools": "Google Workspace CLI и доступ к Calendar"},
    {"repo": "googleworkspace/cli", "id": "gws-docs", "url": "https://github.com/googleworkspace/cli/blob/HEAD/skills/gws-docs/SKILL.md", "category": "Google", "name": "Черновик Google Docs", "text": "По присланному материалу подготовь структурированный текст для Google Docs. Выдели заголовки, таблицы, ссылки и места для комментариев. Чтобы не потерять исходные формулировки, отдельно перечисли существенные изменения.", "tools": "Google Workspace CLI и доступ к Docs"},
    {"repo": "supabase/agent-skills", "id": "supabase-postgres-best-practices", "url": "https://github.com/supabase/agent-skills/blob/HEAD/skills/supabase-postgres-best-practices/SKILL.md", "category": "Код", "name": "Запросы PostgreSQL", "text": "Разбери SQL и доступный план выполнения. Выдели самые дорогие операции, предложи эквивалентный запрос и объясни компромиссы индексов. Дай способ сравнить число строк, время и результат на тестовой базе.", "tools": "Схема таблиц и план выполнения"},
    {"repo": "mattpocock/skills", "id": "diagnosing-bugs", "url": "https://github.com/mattpocock/skills/blob/HEAD/skills/engineering/diagnosing-bugs/SKILL.md", "category": "Код", "name": "Диагностика нестабильного сбоя", "text": "Сравни успешные и неудачные попытки по времени, входным данным и версии. Составь минимальный эксперимент с одной меняющейся переменной. Укажи, как отличить сетевую ошибку от ошибки приложения.", "tools": "Тестовая среда и метрики"},
    {"repo": "mattpocock/skills", "id": "to-spec", "url": "https://github.com/mattpocock/skills/blob/HEAD/skills/engineering/to-spec/SKILL.md", "category": "Планирование", "name": "Техническое задание из чата", "text": "Собери из переписки цели, пользовательские сценарии, обязательные функции, ограничения и критерии приёмки. Вынеси противоречия и вопросы в отдельный раздел. Не добавляй требования без основания в переписке.", "tools": "Инструкция для чата"},
    {"repo": "mattpocock/skills", "id": "grill-me", "url": "https://github.com/mattpocock/skills/blob/HEAD/skills/productivity/grill-me/SKILL.md", "category": "Планирование", "name": "Уточнение идеи", "text": "Выдели главное допущение в плане и задай один вопрос, ответ на который сильнее всего повлияет на решение. После ответа предложи следующий шаг. Когда существенные вопросы закрыты, кратко изложи согласованный план.", "tools": "Инструкция для чата"},
    {"repo": "addyosmani/agent-skills", "id": "idea-refine", "url": "https://github.com/addyosmani/agent-skills/blob/HEAD/skills/idea-refine/SKILL.md", "category": "Планирование", "name": "Отбор идей", "text": "Предложи три подхода к цели. Сравни их по пользе, стоимости, времени и риску. Выбери вариант для первой проверки и опиши недорогой эксперимент с измеримым критерием успеха.", "tools": "Инструкция для чата"},
    {"repo": "addyosmani/agent-skills", "id": "spec-driven-development", "url": "https://github.com/addyosmani/agent-skills/blob/HEAD/skills/spec-driven-development/SKILL.md", "category": "Планирование", "name": "Спецификация функции", "text": "Опиши поведение функции на примерах входа и результата. Добавь пустой ввод, потерю связи, повторный запуск и восстановление. Укажи, что нужно сохранить при обновлении и как это проверить.", "tools": "Инструкция для чата"},
    {"repo": "vercel-labs/skills", "id": "find-skills", "url": "https://github.com/vercel-labs/skills/blob/HEAD/skills/find-skills/SKILL.md", "category": "Планирование", "name": "Выбор навыка для ИИ", "text": "По задаче выбери до трёх подходящих навыков из данного списка. Укажи назначение, необходимые инструменты, права и ограничения. Если нужного навыка нет, предложи короткую инструкцию для ручной работы. Ничего не устанавливай.", "tools": "Каталог навыков или список ссылок"},
    {"repo": "google-labs-code/stitch-skills", "id": "stitch::generate-design", "url": "https://github.com/google-labs-code/stitch-skills/blob/HEAD/plugins/stitch-design/skills/generate-design/SKILL.md", "category": "Дизайн", "name": "Экран по описанию", "text": "Преврати описание экрана в подробное задание дизайнеру. Укажи назначение, главный сценарий, блоки, тексты кнопок и состояния ошибок. Опиши адаптацию для узкого экрана и настольного браузера.", "tools": "Google Stitch"},
    {"repo": "google-labs-code/stitch-skills", "id": "stitch::code-to-design", "url": "https://github.com/google-labs-code/stitch-skills/blob/HEAD/plugins/stitch-design/skills/code-to-design/SKILL.md", "category": "Дизайн", "name": "Из вёрстки в макет", "text": "Из предоставленной разметки составь карту интерфейса. Выдели повторяющиеся блоки, шрифты, отступы, цвета и точки перестроения. Укажи, какие свойства можно проверить только по снимку или в браузере.", "tools": "Google Stitch и исходный код"},
    {"repo": "github/awesome-copilot", "id": "markdown-to-html", "url": "https://github.com/github/awesome-copilot/blob/HEAD/skills/markdown-to-html/SKILL.md", "category": "Документы", "name": "Markdown в HTML", "text": "Преобразуй переданный Markdown в семантический HTML с явными заголовками, списками и таблицами. Сохрани ссылки и код как текст. Не добавляй скрипты или скрытые запросы. Проверь структуру по исходному документу.", "tools": "Конвертер Markdown или редактор"},
    {"repo": "openai/plugins", "id": "google-docs", "url": "https://github.com/openai/plugins/blob/HEAD/plugins/google-drive/skills/google-docs/SKILL.md", "category": "Google", "name": "Редактура Google Docs", "text": "Сравни черновик с предоставленным шаблоном. Верни точечные правки по разделам с сохранением стиля, таблиц и ссылок. Неизвестные данные обозначь как пробелы. Сформулируй вопросы автору.", "tools": "Подключение Google Docs в Codex"},
    {"repo": "openai/plugins", "id": "google-sheets", "url": "https://github.com/openai/plugins/blob/HEAD/plugins/google-drive/skills/google-sheets/SKILL.md", "category": "Google", "name": "Анализ Google Sheets", "text": "Проверь заголовки, формулы и диапазоны в переданной таблице. Укажи, какие строки повлияли на итог, где возможны ошибки и как сверить вычисления. Предложи подходящий график для ответа на вопрос пользователя.", "tools": "Подключение Google Sheets в Codex"},
    {"repo": "openai/plugins", "id": "google-slides", "url": "https://github.com/openai/plugins/blob/HEAD/plugins/google-drive/skills/google-slides/SKILL.md", "category": "Google", "name": "Слайды по материалам", "text": "По исходным материалам и образцу стиля составь план слайдов. Для каждого укажи тезис, факты, источник, тип визуализации и заметки докладчика. Проверь читаемость заголовков и отсутствие перегрузки.", "tools": "Подключение Google Slides в Codex"},
    {"repo": "microsoft/skills", "id": "azure-search-documents-py", "url": "https://github.com/microsoft/skills/blob/HEAD/.github/plugins/azure-sdk-python/skills/azure-search-documents-py/SKILL.md", "category": "Документы", "name": "Поиск в документах", "text": "Разбей вопрос на поисковые запросы. По предоставленным результатам собери ответ со ссылками на документы и разделы. Отметь недостающие сведения и расхождения. Не создавай несуществующие цитаты.", "tools": "Azure AI Search и Python SDK"},
    {"repo": "microsoft/skills", "id": "azure-ai-translation-document-py", "url": "https://github.com/microsoft/skills/blob/HEAD/.github/plugins/azure-sdk-python/skills/azure-ai-translation-document-py/SKILL.md", "category": "Документы", "name": "Перевод с сохранением структуры", "text": "Переведи предоставленный текст на указанный язык. Сохрани иерархию заголовков, таблицы, обозначения, имена, единицы измерения и ссылки. Отдельно отметь неоднозначные термины и предложи глоссарий.", "tools": "Azure AI Document Translation"},
    {"repo": "microsoft/skills", "id": "azure-ai-contentunderstanding-py", "url": "https://github.com/microsoft/skills/blob/HEAD/.github/plugins/azure-sdk-python/skills/azure-ai-contentunderstanding-py/SKILL.md", "category": "Документы", "name": "Извлечение полей", "text": "Из присланного текста или распознанного документа извлеки даты, организации, суммы, валюты, позиции и итог. Покажи рядом исходный фрагмент. Пропуски пометь явно, сверь суммы и укажи спорные строки.", "tools": "Azure AI Content Understanding"},
    {"repo": "google-labs-code/stitch-skills", "id": "stitch::extract-static-html", "url": "https://github.com/google-labs-code/stitch-skills/blob/HEAD/plugins/stitch-design/skills/extract-static-html/SKILL.md", "category": "Дизайн", "name": "Макет в автономный HTML", "text": "Подготовь самодостаточный HTML по описанию макета. Встрой стили и минимальную логику. Не подключай внешние сервисы. Проверь перенос длинных текстов, навигацию и мобильную ширину. Перечисли необходимые материалы.", "tools": "Google Stitch и экспорт HTML"},
    {"repo": "google-labs-code/stitch-skills", "id": "stitch::react-components", "url": "https://github.com/google-labs-code/stitch-skills/blob/HEAD/plugins/stitch-build/skills/react-components/SKILL.md", "category": "Дизайн", "name": "Макет в компоненты React", "text": "Раздели интерфейс на независимые компоненты React. Опиши входные свойства, состояния и события. Покажи пример основной страницы с передачей данных и назови элементы, которые стоит переиспользовать.", "tools": "Google Stitch, Vite и React"},
    {"repo": "addyosmani/agent-skills", "id": "accessibility-engineering", "url": "https://github.com/addyosmani/agent-skills/blob/HEAD/skills/accessibility-engineering/SKILL.md", "category": "Дизайн", "name": "Доступность интерфейса", "text": "По коду или снимкам проверь читаемость, размер целей, подписи полей и понятность ошибок. Для фокуса, клавиатуры и экранного диктора предложи ручную проверку. Отметь непроверяемые по снимку свойства.", "tools": "Браузер и проверка WCAG"}
  ];
  const labels = {
    chat: 'Чат',
    skills: 'Навыки',
    notes: 'Память',
    jobs: 'Задачи',
    modules: 'Инструменты',
    access: 'Доступ',
  };
  const rights = {
    model: 'Создание ответов',
    notes: 'Поиск в заметках',
    shelf: 'Чтение моей полки',
    web: 'Поиск в интернете',
    vision: 'Разбор изображений',
    schedule: 'Отложенный запуск',
    modules: 'Переход к инструментам',
  };
  const domains = {
    general: 'Общие задачи',
    code: 'Код',
    documents: 'Документы',
    mail: 'Почта',
    video: 'Видео',
  };
  const formats = {
    text: 'Обычный ответ',
    json: 'Данные JSON',
    python: 'Python',
    JavaScript: 'JavaScript',
    TypeScript: 'TypeScript',
    Java: 'Java',
    'C++': 'C++',
    'C#': 'C#',
    PHP:'PHP',
    Go: 'Go',
    Kotlin: 'Kotlin',
    SQL: 'SQL',
  };
  const active = (j) => ['running', 'waiting'].includes(j.state);
  const dt = (t) => new Date(t * 1000).toLocaleString('ru-RU', { dateStyle: 'short', timeStyle: 'short' });
  const btn = (action, text, id = '', cls = 'small', ico = '') =>
    '<button type="button" class="' +
    cls +
    '" data-b="' +
    action +
    '" data-item="' +
    esc(id) +
    '">' +
    (ico ? icon(ico) : '') +
    esc(text) +
    '</button>';
  const field = (k) => $('b10-' + k);
  const rpc = (key = '', ...args) =>
    api('brain' + (key.startsWith('?') ? key : key ? '/' + key : ''), ...args);
  let view, timeout;
  function leave() {
    clearTimeout(timeout);
    view = null;
  }
  function error(e) {
    notify(e.message || 'Проверьте подключение к Mango');
  }
  const select = (id, label, options, def) =>
    '<label>' + label + '<select id="b10-' + id + '">' + opts(options, def) + '</select></label>';
  const info = (text) => '<p class="b-hint">' + esc(text) + '</p>';
  const empty = (text) => '<div class="b-empty">' + icon('brain') + esc(text) + '</div>';
  const actionCard = (a, k, t, s, i) =>
    '<button class="b-action" data-b="' +
    a +
    '" data-item="' +
    esc(k) +
    '"><span>' +
    icon(i) +
    '</span><div><strong>' +
    esc(t) +
    '</strong><small>' +
    esc(s) +
    '</small></div></button>';
  const tab = (a) => btn('tab', labels[a], a, 'b-tab');
  const getLocal = () => {
    try {
      return (
        JSON.parse(localStorage.getItem('mango.mosaic.1'))
          ?.skills?.filter((s) => typeof s?.text === 'string' && typeof s.name === 'string')
          .slice(0, 30) || []
      );
    } catch {
      return [];
    }
  };
  function newNonce() {
    return Array.from(crypto.getRandomValues(new Uint8Array(16)), (v) =>
      v.toString(16).padStart(2, '0'),
    ).join('');
  }
  async function picture(file) {
    if (!file || !/^image\/(png|jpeg|webp)$/.test(file.type) || file.size > 12 * 1024 ** 2)
      throw Error('Выберите PNG, JPEG или WebP до 12 МБ.');
    const image = await createImageBitmap(file);
    const c = document.createElement('canvas'),
      ctx = c.getContext('2d');
    let scale = Math.min(1, 1750 / Math.max(image.width, image.height));
    try {
      for (const q of [0.93, 0.81, 0.7, 0.58]) {
        c.width = Math.ceil(image.width * scale);
        c.height = Math.ceil(image.height * scale);
        ctx.fillStyle = 'white';
        ctx.fillRect(0, 0, c.width, c.height);
        ctx.drawImage(image, 0, 0, c.width, c.height);
        const blob = await new Promise((resolve) => c.toBlob(resolve, 'image/jpeg', q));
        if (blob && blob.size < 490000) {
          const f = new FormData();
          f.append('file', blob, 'image.jpg');
          const r = await fetch('api/plugins/brain/vision', {
            method: 'POST',
            headers: { 'X-Mango': '1' },
            body: f,
          });
          if (!r.ok) throw Error('Не удалось разобрать снимок. Проверьте разрешение и размер файла.');
          return r.json();
        }
        scale *= 0.82;
      }
      throw Error('Выберите меньший снимок.');
    } finally {
      image.close();
    }
  }
  async function mount(c = {}) {
    leave();
    const root = (view = document.createElement('section'));
    root.id = 'brain10';
    main.replaceChildren(root);
    const alive = () => root === view && root.isConnected;
    root.innerHTML =
      '<div class="b-row"><div class="b-logo">' +
      icon('brain') +
      '</div><h1>ИИ-центр</h1><div class="grow"></div>' +
      btn('new', 'Новый чат', '', 'small', 'plus') +
      '</div><div class="b-tabs">' +
      Object.keys(labels).map(tab).join('') +
      '</div><div id="b10-body" aria-live="polite">Загрузка…</div>';
    let current = '',
      data,
      plugins = [],
      version = 0,
      job = null,
      offset = 0,
      notes = [],
      nonce = newNonce(),
      draft = {},
      editing = null,
      loading = false,
      hub,
      imports = [];
    const body = field('body');
    function collect() {
      if (current !== 'chat' || !field('q')) return;
      for (const k of [
        'q',
        'skill',
        'strategy',
        'format',
        'due',
        'web',
        'text',
        'image',
        'expected',
        'sample',
      ])
        draft[k] = field(k)?.value || '';
      for (const k of ['notes', 'shelf']) draft[k] = !!field(k)?.checked;
    }
    function catalog() {
      const list = [
        'browser',
        'search',
        'mosaic',
        'research',
        'shelf',
        'layout',
        'fetch',
        'deep',
        'table',
        'monitor',
        'library',
        'video',
        'flow',
        'auto',
        'agent',
        'dataset',
        'settings',
        'history',
        'profiles',
        'studio',
        'integrations',
        'plugins',
        'today',
        'creator',
        'vidiq',
      ];
      return [
        ...list.map((key) => ({
          key,
          title: key === 'mosaic' ? 'Мозаика' : modes[key]?.[0] || key,
          tip: modes[key]?.[1] || 'Раздел Mango',
          glyph: paths[key] ? key : 'box',
        })),
        ...plugins
          .filter((p) => p.enabled)
          .map((p) => ({ key: 'p-' + p.id, title: p.name, tip: p.summary || p.group, glyph: 'box' })),
      ];
    }
    function shortlist(q) {
      const s = q
        .trim()
        .toLowerCase()
        .replace(/^(открой|покажи|перейди в|запусти)\s+/, '');
      const words = s.split(/\s+/).filter((x) => x.length > 2);
      return catalog()
        .map((item) => {
          const t = item.title.toLowerCase(),
            key = item.key.replace(/^p-/, '');
          let score = !s
            ? 1
            : t === s || s === key
              ? 100
              : s.includes(t) || t.includes(s)
                ? 40
                : words.reduce(
                    (n, w) => n + (t.includes(w) ? 5 : item.tip.toLowerCase().includes(w) ? 1 : 0),
                    0,
                  );
          return { ...item, score };
        })
        .filter((x) => x.score)
        .sort((a, b) => b.score - a.score);
    }
    function suggest() {
      const q = field('q').value.trim(),
        el = field('suggest');
      el.innerHTML = '';
      const chosen=field('skill').value;
      const matchSkill=hub.lookup(q,chosen.replace(/^hub:/,''));
      if(matchSkill){
        el.textContent=matchSkill.name+(matchSkill.tool?' · на устройстве':matchSkill.external?' · инструкция будет отправлена в Mango':' · инструкция для модели');
        return;
      }
      if (!data.rules.modules) return;
      const match = /^(найди в интернете|найди|исследуй|открой сайт)\s+(.+)/i.exec(q);
      if (match) {
        const key = /исследуй/i.test(match[1]) ? 'research' : /сайт/i.test(match[1]) ? 'browser' : 'search';
        el.innerHTML = btn('module', 'Открыть «' + modes[key][0] + '» с запросом', key, 'small', 'right');
      } else if (/^(открой|покажи|перейди в|запусти)\s+\S/i.test(q)) {
        el.innerHTML = shortlist(q)
          .slice(0, 3)
          .map((x) => btn('module', 'Открыть ' + x.title, x.key, 'small', 'right'))
          .join('');
      }
    }
    const jobList = (list) =>
      list
        .map(
          (j) =>
            '<button class="b-task" data-b="job" data-item="' +
            esc(j.id) +
            '"><strong>' +
            esc(j.title) +
            '</strong><small class="b-state ' +
            j.state +
            '">' +
            esc(j.stage) +
            ' · ' +
            esc(dt(j.due)) +
            '</small></button>',
        )
        .join('') || empty('Пока нет задач.');
    async function show(next = current) {
      collect();
      clearTimeout(timeout);
      if (next !== current) offset = 0;
      current = next;
      const v = ++version;
      root
        .querySelectorAll('.b-tab')
        .forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.item === next)));
      try {
        const state = await rpc('?offset=' + offset);
        if (!alive() || v !== version) return;
        data = state;
        hub=MangoSkills.create(data.hub,'web',localStorage,notify);
        if (current === 'chat') chat();
        if (current === 'skills') skillPane();
        if (current === 'notes') await memory(v);
        if (current === 'jobs') tasks();
        if (current === 'modules') tools();
        if (current === 'access') await access(v);
      } catch (e) {
        if (alive() && v === version) body.innerHTML = info(e.message) + btn('tab', 'Повторить', current);
      }
    }
    function chat() {
      const r = data.rules;
      body.innerHTML =
        '<div class="b-grid"><div class="b-main"><div id="b10-thread"></div><pre role="status" id="b10-local" hidden></pre>' +
        '<form id="b10-form" class="b-card b-composer"><textarea id="b10-q" aria-label="Задание" maxlength="1200" rows="4" placeholder="Что сделать? Например, сравни варианты или открой таблицы"></textarea><div id="b10-suggest" class="b-row"></div>' +
        '<div class="b-picks">' +
        select('strategy', 'Режим', {
          fast: 'Быстрый ответ',
          review: 'Ответ и проверка',
          team: 'Команда · 5 ролей',
        }) +
        select('skill', 'Навык', {
          auto: 'Автоподбор',
          off: 'Без навыка',
          ...Object.fromEntries(hub.enabled().map(s=>['hub:'+s.id,s.name])),
          ...Object.fromEntries(data.skills.map((s) => [s.id, s.name])),
        }) +
        select('format', 'Формат', formats) +
        '</div><div id="b10-code" hidden>' +
        info(
          'Опишите учебную задачу или приложите свой снимок. На официальных тестах hh.ru нельзя передавать задания и пользоваться подсказками ИИ.',
        ) +
        '<div class="b-row" id="b10-tests"><label>Пример ввода<textarea id="b10-sample" rows="2" maxlength="400" placeholder="3 5 4"></textarea></label><label>Ожидаемый вывод<textarea id="b10-expected" rows="2" maxlength="400" placeholder="4"></textarea></label></div>' +
        btn('academy', 'Открыть Mango Academy', '', 'small', 'academy') + '</div>' +
        '<details id="b10-more"><summary>Материалы и источники</summary><label>Текст для анализа<textarea id="b10-text" rows="3" maxlength="8000" placeholder="Вставьте фрагмент документа или кода"></textarea></label>' +
        '<div class="b-row">' +
        ['notes', 'shelf']
          .map(
            (k) =>
              '<label><input id="b10-' +
              k +
              '" type="checkbox" ' +
              (!r[k] ? 'disabled' : '') +
              '>' +
              rights[k] +
              '</label>',
          )
          .join('') +
        btn('tab', 'Доступ', 'access', 'ghost small', 'tune') +
        '</div>' +
        '<label>Отдельный запрос в интернет<input type="text" id="b10-web" maxlength="200" ' +
        (!r.web ? 'disabled' : '') +
        ' placeholder="' +
        (r.web ? 'Только эта строка уйдёт в поиск' : 'Включите веб-поиск в разделе «Доступ»') +
        '"></label></details>' +
        '<div id="b10-photo" hidden><label>Признаки изображения · проверьте текст<textarea rows="4" id="b10-image" maxlength="3000"></textarea></label>' +
        btn('unpic', 'Убрать снимок') +
        '</div>' +
        '<div id="b10-time" hidden><label>Когда запустить по местному времени<input type="datetime-local" id="b10-due"></label>' +
        info('Для выполнения по расписанию оставьте сервер Mango запущенным.') +
        '</div>' +
        '<div class="b-row b-send">' +
        btn('picture', 'Снимок', '', 'ghost small', 'layout') +
        '<input type="file" hidden id="b10-file" accept="image/jpeg,image/png,image/webp">' +
        btn('when', 'Отложить', '', 'ghost small', 'history') +
        '<div class="grow"></div><button id="b10-send" class="primary">Отправить ' +
        icon('right') +
        '</button></div></form>' +
        info(
          'Запрос и ответ сохраняются на этом сервере. Длинные материалы могут быть сокращены. Проверяйте важные выводы.',
        ) +
        '<div class="b-tiles">' +
        actionCard('practice', '', 'Практика кода', 'Выбрать язык и условие', 'layout') +
        actionCard('team', '', 'Работа в команде', 'Пять этапов с проверкой', 'profiles') +
        actionCard('tab', 'skills', 'Центр навыков', 'Добавить инструкцию', 'brain') +
        actionCard('tab', 'modules', 'Все инструменты', 'Открыть модуль', 'box') +
        '</div></div>' +
        '<div class="b-side"><div class="b-row"><h2>Недавние</h2>' +
        btn('tab', 'Все', 'jobs', 'ghost small') +
        '</div><div id="b10-recent">' +
        jobList(data.jobs.slice(0, 5)) +
        '</div><div class="b-model">' +
        icon('brain') +
        '<strong>Автовыбор модели</strong>' +
        info('По теме запроса · ' + data.models.general.model) +
        btn('tab', 'Маршруты и доступ', 'access', 'ghost small', 'tune') +
        '</div></div></div>';
      for (const k of [
        'q',
        'skill',
        'strategy',
        'format',
        'text',
        'due',
        'web',
        'image',
        'sample',
        'expected',
      ])
        if (draft[k] && !field(k).disabled) field(k).value = draft[k];
      for (const k of ['shelf', 'notes']) field(k).checked = !!(r[k] && draft[k]);
      field('more').open = !!(draft.text || draft.web || draft.shelf || draft.notes || (draft.skill?.startsWith('hub:') && hub.lookup('',draft.skill.slice(4))?.example));
      field('time').hidden = !draft.due;
      field('photo').hidden = !draft.image;
      if(!field('skill').value)field('skill').value='auto';
      field('skill').onchange=suggest;
      field('q').oninput = suggest;
      suggest();
      field('format').onchange = language;
      language();
      field('q').onkeydown = (e) => {
        if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && !e.isComposing) {
          e.preventDefault();
          field('form').requestSubmit();
        }
      };
      field('file').onchange = (e) => upload(e.target.files[0]);
      field('form').onpaste = (e) => {
        const f = e.clipboardData?.files[0];
        if (f?.type.startsWith('image/')) {
          e.preventDefault();
          upload(f);
        }
      };
      field('form').onsubmit = (e) => {
        e.preventDefault();
        send().catch(error);
      };
      field('form').oninput = () => {
        nonce = newNonce();
      };
      if (job) renderJob(job);
    }
    function language() {
      const fmt = field('format').value;
      field('code').hidden = ['json', 'text'].includes(fmt);
      field('tests').hidden = fmt !== 'python';
    }
    async function upload(f) {
      if (!f || loading) return;
      if (!data.rules.vision) return notify('Включите разбор изображений в разделе «Доступ».');
      const v = version;
      loading = true;
      field('send').disabled = true;
      try {
        notify('Распознаю изображение…');
        const p = await picture(f);
        if (!alive() || v !== version) return;
        field('image').value = p.text;
        field('photo').hidden = false;
        nonce = newNonce();
        notify(p.warning || 'Строк текста — ' + p.lines + (p.labels.length ? ' · CLIP' : ' · без CLIP'));
      } catch (e) {
        error(e);
      } finally {
        loading = false;
        if (alive() && field('send')) {
          field('send').disabled = false;
          field('file').value = '';
        }
      }
    }

    async function send() {
      if (loading) return;
      collect();
      const v = version;
      const question =
        draft.q.trim() ||
        (draft.image ? (field('code').hidden ? 'Опиши снимок.' : 'Реши задачу со снимка.') : '');
      if (!question) return field('q').focus();
      field('local').hidden=true;
      const selected=hub.lookup(question,draft.skill.replace(/^hub:/,''));
      if(selected?.tool){
        if(draft.due||draft.image||draft.web||draft.notes||draft.shelf)
          return notify('Для локального инструмента оставьте только вопрос и текст материала.');
        const out=field('local');
        out.textContent=selected.name+' · на устройстве\n'+MangoSkills.run(selected.tool,MangoSkills.material(question,draft.text));
        out.hidden=false;out.scrollIntoView({block:'nearest'});return;
      }
      if (!data.rules.model) return notify('Разрешите создание ответов в разделе «Доступ».');
      const due = draft.due ? new Date(draft.due).getTime() / 1000 : 0;
      if (draft.due && !(due > Date.now() / 1000)) return notify('Выберите будущее время.');
      if (draft.web.trim() && !confirm('Отправить в поисковик только эту строку?\n' + draft.web)) return;
      const req = {
        question,
        nonce,
        format: draft.format,
        skill: selected ? (selected.external?'':'hub:'+selected.id) : (data.skills.some(s=>s.id===draft.skill)?draft.skill:''),
        ...(selected?.external?{inlineSkill:{name:selected.name,text:selected.text}}:{}),
        strategy: draft.strategy,
        due,
        text: draft.text,
        image: draft.image,
        web: draft.web,
        sources: ['notes', 'shelf'].filter((k) => draft[k]),
        parent: job?.state === 'done' ? job.id : '',
      };
      if (req.format === 'python') Object.assign(req, { sample: draft.sample, expected: draft.expected });
      loading = true;
      field('send').disabled = true;
      try {
        const row = await rpc('jobs', req);
        if (!alive() || v !== version) return;
        if (nonce === req.nonce) {
          draft = {};
          nonce = newNonce();
          field('form').reset();
          field('photo').hidden = field('time').hidden = true;
          field('more').open = false;
          language();
          suggest();
        }
        await openJob(row.id);
      } finally {
        loading = false;
        if (alive() && field('send')) field('send').disabled = false;
      }
    }
    async function openJob(key) {
      const v = version,
        next = await rpc('jobs/' + key);
      if (!alive() || v !== version) return;
      job = next;
      await show('chat');
      if (alive() && field('thread')) field('thread').scrollIntoView({ block: 'nearest' });
    }
    function renderJob(j) {
      const isCode = !['json', 'text'].includes(j.format);
      const pending = active(j);
      const appStatus = pending ? ' · ' + j.progress + '/' + j.total : '';
      const refs = j.refs
        .map(
          (r, i) =>
            '<div class="b-ref"><strong>[' +
            (i + 1) +
            '] ' +
            esc(r.origin) +
            ' · ' +
            esc(r.title) +
            '</strong><p>' +
            esc(r.excerpt) +
            '</p>' +
            (/^https?:\/\//i.test(r.url || '')
              ? '<a href="' + esc(r.url) + '" rel="noopener noreferrer" target="_blank">Открыть источник</a>'
              : '') +
            '</div>',
        )
        .join('');
      const steps = j.steps
        .map(
          (s) =>
            '<details><summary>' +
            esc(s.name) +
            ' · ' +
            esc(s.model) +
            (s.fallback ? ' · резервная модель' : '') +
            '</summary><pre>' +
            esc(s.text) +
            '</pre></details>',
        )
        .join('');
      field('thread').innerHTML =
        (j.follow
          ? '<details><summary>Предыдущий обмен</summary><pre>' + esc(j.follow) + '</pre></details>'
          : '') +
        '<div class="b-question">' +
        esc(j.question) +
        '</div><div class="b-answer"><div class="b-row">' +
        icon('brain') +
        '<strong>' +
        esc(domains[j.domain]+(j.skillName?' · '+j.skillName:'')) +
        '</strong><span class="b-state ' +
        j.state +
        '">' +
        esc(j.stage + appStatus) +
        '</span></div>' +
        (j.state === 'waiting' ? info('Запуск · ' + dt(j.due)) : '') +
        (pending ? '<progress max="' + j.total + '" value="' + j.progress + '"></progress>' : '') +
        (j.answer
          ? '<pre id="b10-result" data-code="' + (isCode && !j.warning) + '">' + esc(j.answer) + '</pre>'
          : '') +
        (j.check ? '<p class="' + (j.warning ? 'b-warn' : 'b-hint') + '">' + esc(j.check) + '</p>' : '') +
        (j.image || j.text || j.instruction
          ? '<details><summary>Материалы запроса</summary><pre>' +
            esc([j.instruction, j.text, j.image].filter(Boolean).join('\n\n')) +
            '</pre></details>'
          : '') +
        (refs ? '<details><summary>Источники · ' + j.refs.length + '</summary>' + refs + '</details>' : '') +
        (steps
          ? '<details><summary>Этапы и модели · ' + j.progress + '</summary>' + steps + '</details>'
          : '') +
        '<div class="b-row">' +
        (pending
          ? btn('stop', 'Остановить', j.id)
          : (j.answer
              ? btn('copy', 'Копировать') +
                btn('save-note', 'В память') +
                (isCode && !j.warning ? btn('academy', 'Академия', '', 'small', 'academy') : '')
              : '') +
            btn('retry', 'Изменить запрос') +
            btn('remove-job', 'Удалить', j.id, 'ghost small')) +
        '</div></div>';
      field('q').placeholder =
        j.state === 'done' ? 'Уточните этот ответ или откройте новый чат' : 'Новая задача';
      clearTimeout(timeout);
      if (pending) {
        const v = version;
        const poll = async () => {
          if (!alive() || version !== v) return;
          try {
            const row = await rpc('jobs/' + j.id);
            if (!alive() || version !== v) return;
            if (row.state !== j.state || row.progress !== j.progress || row.stage !== j.stage) {
              job = row;
              renderJob(row);
              const latest = await rpc();
              if (alive() && v === version) field('recent').innerHTML = jobList(latest.jobs.slice(0, 5));
              return;
            }
          } catch (e) {
            if (!alive() || v !== version) return;
            notify('Восстанавливаю связь…');
          }
          if (alive() && version === v)
            timeout = setTimeout(poll, Math.min(15000, Math.max(1800, j.due * 1000 - Date.now())));
        };
        timeout = setTimeout(poll, 1150);
      }
    }
    function editor(kind) {
      const o = editing?.kind === kind ? editing.row : {};
      return (
        '<details id="b10-entry" class="b-card" ' +
        (editing?.kind === kind ? 'open' : '') +
        '><summary>' +
        esc(o.id ? 'Редактировать' : kind === 'skill' ? 'Создать навык' : 'Добавить заметку') +
        '</summary><label>Название<input type="text" maxlength="64" id="b10-name" value="' +
        esc(o.name) +
        '"></label><label>' +
        (kind === 'skill' ? 'Инструкция' : 'Содержание') +
        '<textarea rows="4" id="b10-entrytext" maxlength="' +
        (kind === 'skill' ? 600 : 2400) +
        '">' +
        esc(o.text) +
        '</textarea></label><div class="b-row">' +
        btn('write', 'Сохранить', kind, 'small primary') +
        btn('discard', 'Отмена') +
        '</div></details>'
      );
    }
    function entry(kind, row) {
      return (
        '<article class="b-card"><div class="b-row"><strong>' +
        esc(row.name) +
        '</strong><small>v' +
        row.version +
        '</small></div><p>' +
        esc(row.text) +
        '</p><div class="b-row">' +
        (kind === 'skill' ? btn('use', 'В чат', row.id, 'small', 'right') : '') +
        (!row.builtin ? btn('edit', 'Изменить', row.id) : '') +
        btn('remove', 'Удалить', row.id, 'ghost small') +
        '</div></article>'
      );
    }
    // This is a local catalogue of independently written short prompts. No remote
    // scripts, plugin installs or permission grants are triggered when browsing it.
    const collection={query:'',topic:'',limit:6};
    function sourceLibrary(){
      const query=field('skillquery'),group=field('topic'),more=field('more');
      const topics=[...new Set(examples.map(s=>s.category))].sort((a,b)=>a.localeCompare(b,'ru'));
      for(const topic of topics)group.add(new Option(topic,topic));
      query.value=collection.query;
      group.value=collection.topic;
      function render(reset){
        if(reset)collection.limit=6;
        collection.query=query.value;
        collection.topic=group.value;
        const q=query.value.trim().toLowerCase();
        const list=examples.filter(s=>(!group.value||group.value===s.category)&&
          [s.name,s.category,s.id,s.repo,s.text,s.tools].join(' ').toLowerCase().includes(q));
        field('total').textContent='Найдено '+list.length+' из '+examples.length;
        more.hidden=collection.limit>=list.length;
        field('library').innerHTML=list.slice(0,collection.limit).map(s=>{
          const saved=data.skills.find(i=>i.name===s.name&&i.text===s.text);
          return '<article class="b-card" style="overflow-wrap:anywhere"><small>'+esc(s.category)+'</small><strong>'+
            esc(s.name)+'</strong><p>'+esc(s.text)+'</p><small>Оригинал · '+esc(s.tools)+'</small>'+
            '<a href="'+esc(s.url)+'" target="_blank" rel="noopener noreferrer">'+esc(s.repo)+' ↗</a>'+
            (saved?btn('use','В чат',saved.id,'small','right'):btn('template','Взять за основу',s.id,'small','plus'))+'</article>';
        }).join('')||'<p>Попробуйте другое слово или выберите все разделы.</p>';
      }
      group.onchange=query.oninput=()=>render(true);
      more.onclick=()=>{collection.limit+=6;render(false)};
      render(false);
    }
    function skillPane() {
      imports = getLocal();
      const local = imports
        .map(
          (s, i) =>
            '<div class="b-line"><b>' + esc(s.name) + '</b>' + btn('import', 'На сервер', i) + '</div>',
        )
        .join('');
      body.innerHTML =
        '<div id="b10-hub"></div><h2>Мои навыки на сервере</h2>' +
        info(
          'Инструкции хранятся на сервере, входят в резервные копии и доступны в «Мозаике». Они не запускают программы.',
        ) +
        editor('skill') +
        (local
          ? '<details class="b-card"><summary>Перенести из «Мозаики» · ' +
            imports.length +
            '</summary>' +
            local +
            '</details>'
          : '') +
        '<div class="b-tiles">' +
        data.skills.map((s) => entry('skill', s)).join('') +
        '</div><h2>Библиотека навыков</h2>'+
        '<p>50 русских инструкций для Mango по материалам 16 репозиториев. «Взять за основу» открывает редактор. Сохраните инструкцию, чтобы выбрать её в чате. Внешние инструменты подключаются отдельно.</p>'+
        '<div class="b-row" style="margin-top:14px"><input type="search" id="b10-skillquery" placeholder="Найти навык или автора" aria-label="Поиск навыков" style="min-width:0;flex:2 1 210px">'+
        '<select id="b10-topic" aria-label="Раздел навыков" style="flex:1 1 150px;min-width:0"><option value="">Все разделы</option></select><small id="b10-total"></small></div>'+
        '<div id="b10-library" class="b-tiles"></div><button class="small" type="button" id="b10-more">Показать ещё</button>'+
        '<h2 style="margin-top:24px">Встроенный каталог Mango</h2><div class="b-tiles">' +
        data.catalog
          .map((s) => {
            const installed = data.skills.find((i) => i.builtin === s.id);
            return (
              '<article class="b-card"><strong>' +
              esc(s.name) +
              '</strong><p>' +
              esc(s.text) +
              '</p>' +
              (installed?.version >= s.version
                ? btn('use', 'В чат', installed.id, 'small', 'right')
                : btn('install', installed ? 'Обновить' : 'Установить', s.id, 'small', 'plus')) +
              '</article>'
            );
          })
          .join('') +
        '</div>';
      mountMangoSkills(field('hub'),MangoSkills,hub,{
        choose(id,example){
          if(example&&draft.q?.trim()&&!confirm('Заменить текст задания примером? Материалы сохранятся.'))return;
          if(example)draft.q=example;
          draft.skill=id==='auto'?id:'hub:'+id;show('chat');
        },
        changed(){if(draft.skill?.startsWith('hub:')&&!hub.lookup('',draft.skill.slice(4)))draft.skill='auto';},
        download:async url=>(await rpc('github-skill',{url})).source,
      });
      sourceLibrary();
    }
    async function memory(v) {
      const rows = await rpc('notes');
      if (!alive() || v !== version) return;
      notes = rows;
      body.innerHTML =
        '<h2>Долговременная память</h2><p><a href="#vault">Открыть общую память Obsidian</a></p>' +
        info(
          'Здесь только сохранённые вами заметки. Чтобы ИИ нашёл подходящие фрагменты, разрешите поиск в памяти и выберите его в материалах чата.',
        ) +
        editor('note') +
        '<input type="search" id="b10-filter" placeholder="Поиск по названию и тексту" aria-label="Поиск по заметкам"><div class="b-tiles" id="b10-list"></div>';
      filter(
        notes,
        (r) => entry('note', r),
        (r) => r.name + ' ' + r.text,
        'Сохраните заметку или ответ из чата.',
      );
    }
    function filter(rows, html, text, tip) {
      const input = field('filter');
      input.oninput = () => {
        const words = input.value.toLowerCase().trim().split(/\s+/);
        field('list').innerHTML =
          rows
            .filter((r) => words.every((w) => text(r).toLowerCase().includes(w)))
            .map(html)
            .join('') || empty(rows.length ? 'Ничего не найдено.' : tip);
      };
      input.oninput();
    }
    function tasks() {
      body.innerHTML =
        '<div class="b-row"><h2>Задачи и ответы · ' +
        data.count +
        '</h2><div class="grow"></div>' +
        btn('schedule', 'Запланировать', '', 'small primary', 'plus') +
        '</div>' +
        info(
          'В работе и в очереди — ' +
            data.pending +
            '. Незаконченные этапы продолжатся после запуска Mango.',
        ) +
        '<div id="b10-queue">' +
        jobList(data.jobs) +
        '</div><div class="b-row">' +
        (offset ? btn('page', 'Новее', offset - 25) : '') +
        (offset + 25 < data.count ? btn('page', 'Старше', offset + 25) : '') +
        '</div>';
      const v = version;
      if (data.pending)
        timeout = setTimeout(() => {
          if (alive() && v === version) show();
        }, 4500);
    }
    function tools() {
      body.innerHTML =
        '<h2>Инструменты Mango</h2>' +
        info(
          'Выберите раздел или напишите «Открой …» в чате. Действия внутри инструмента подтверждаются отдельно.',
        ) +
        '<input type="search" aria-label="Поиск инструмента" placeholder="Название или назначение" id="b10-filter"><div id="b10-list" class="b-tiles"></div>';
      filter(
        catalog(),
        (r) => actionCard('module', r.key, r.title, r.tip, r.glyph),
        (r) => r.title + ' ' + r.tip + ' ' + r.key,
        'Нет инструментов.',
      );
    }
    async function access(v) {
      const log = await rpc('log');
      if (!alive() || v !== version) return;
      body.innerHTML =
        '<h2>Разрешения ИИ-центра</h2>' +
        info(
          'Действуют для этого сервера и задач ИИ-центра. Отключение прерывает связанные задачи. Сохранённые ответы остаются в истории, пока вы их не удалите.',
        ) +
        '<section class="b-card">' +
        Object.entries(rights)
          .map(
            ([k, t]) =>
              '<label class="b-line">' +
              esc(t) +
              '<input type="checkbox" role="switch" data-scope="' +
              k +
              '" ' +
              (data.rules[k] ? 'checked' : '') +
              '></label>',
          )
          .join('') +
        '</section>' +
        '<h2>Автовыбор модели</h2>' +
        info(
          'Mango определяет тему запроса. Если выбранная модель недоступна, он попытается использовать базовую Qwen. ' +
            (data.visual
              ? 'Для изображений доступны CLIP и распознавание текста.'
              : 'CLIP недоступна. Будет использовано распознавание текста.'),
        ) +
        '<section class="b-card">' +
        Object.entries(data.models)
          .map(
            ([k, m]) =>
              '<div class="b-line">' +
              esc(domains[k]) +
              '<small>' +
              esc(m.engine + ' · ' + m.model + (m.available ? '' : ' · нет файла')) +
              '</small></div>',
          )
          .join('') +
        btn('module', 'Настройки моделей', 'p-dashboard') +
        '</section>' +
        '<h2>Журнал действий</h2>' +
        info('Последние 250 событий. Тексты заданий и ответов в журнал не записываются.') +
        log
          .map(
            (r) =>
              '<div class="b-line"><span>' +
              esc(r.event) +
              ' · ' +
              esc(rights[r.ref] || r.ref?.slice(0, 18)) +
              '</span><small>' +
              esc(dt(r.when)) +
              '</small></div>',
          )
          .join('');
    }

    async function launch(id) {
      if (!data.rules.modules) return notify('Включите переходы в разделе «Доступ».');
      const text = (field('q')?.value || '')
        .replace(/^(найди в интернете|найди|исследуй|открой сайт)\s+/i, '')
        .trim()
        .slice(0, 600);
      const res = await rpc('module/' + encodeURIComponent(id), {});
      if (!alive()) return;
      if (res.mode === 'mosaic') return go('browser', { mosaic: true });
      return go(res.mode, {
        id: res.id,
        q: ['search', 'research', 'deep', 'table', 'monitor'].includes(res.mode) ? text : '',
        urls: res.mode === 'browser' && /^https?:\/\//i.test(text) ? [text] : [],
      });
    }
    async function click(action, id) {
      const isSkill = current === 'skills',
        type = isSkill ? 'skill' : 'note';
      if (action === 'tab') {
        editing = null;
        return show(id);
      }
      if (action === 'module') return launch(id);
      if (action === 'new' || action === 'schedule') {
        job = null;
        draft = {};
        current = '';
        nonce = newNonce();
        await show('chat');
        if (action === 'schedule') field('time').hidden = false;
        return field('q').focus();
      }
      if (action === 'picture') {
        if (!data.rules.vision) return notify('Разрешите разбор снимков в разделе «Доступ».');
        field('file').value = '';
        return field('file').click();
      }
      if (action === 'unpic') {
        field('image').value = '';
        field('photo').hidden = true;
        nonce = newNonce();
        return;
      }
      if (action === 'when') {
        if (!data.rules.schedule) return notify('Включите отложенный запуск в разделе «Доступ».');
        field('time').hidden = !field('time').hidden;
        if (field('time').hidden) field('due').value = '';
        else field('due').focus();
        nonce = newNonce();
        return;
      }
      if (action === 'practice' || action === 'team') {
        if (action === 'practice') {
          field('format').value = 'python';
          language();
          field('q').placeholder = 'Введите условие, формат ввода и вывода или прикрепите снимок.';
        } else {
          field('strategy').value = 'team';
          notify('Исследователь → аналитик → программист → тестировщик → редактор');
        }
        nonce = newNonce();
        return field('q').focus();
      }
      if (action === 'retry') {
        const old = job;
        job = null;
        current = '';
        nonce = newNonce();
        draft = {
          ...old,
          q: old.question,
          due: '',
          skill: data.skills.some(s=>s.id===old.skill)||hub.enabled().some(s=>'hub:'+s.id===old.skill)?old.skill:'off',
          notes: old.sources.includes('notes'),
          shelf: old.sources.includes('shelf'),
        };
        return show('chat');
      }
      if (action === 'copy') {
        await navigator.clipboard.writeText(job.answer);
        return notify('Ответ скопирован');
      }
      if (action === 'academy') return go('academy');
      if (action === 'save-note') {
        editing = { kind: 'note', row: { name: job.title.slice(0, 64), text: job.answer.slice(0, 2400) } };
        return show('notes');
      }
      if (action === 'page') {
        offset = Number(id);
        return show();
      }
      if (action === 'job') return openJob(id);
      if (action === 'stop') {
        await rpc('jobs/' + id + '/stop', {});
        return openJob(id);
      }
      if (action === 'remove-job') {
        if (confirm('Удалить этот запрос и все его этапы из истории?')) {
          await rpc('entry/job/' + id, null, 'DELETE');
          job = null;
          await show();
        }
        return;
      }
      if (action === 'edit') {
        editing = { kind: type, row: (isSkill ? data.skills : notes).find((s) => s.id === id) };
        await show();
        return field('name').focus();
      }
      if (action === 'discard') {
        editing = null;
        return show();
      }
      if (action === 'write' || action === 'import') {
        const row =
          action === 'import'
            ? imports[+id]
            : {
                name: field('name').value.trim(),
                text: field('entrytext').value.trim(),
                id: editing?.row?.id || '',
              };
        if (!row.name || !row.text) return notify('Заполните оба поля');
        if (action === 'import' && data.skills.some((r) => r.name === row.name && r.text === row.text))
          return notify('Этот навык уже есть на сервере');
        await rpc('entry/' + type, { id: row.id || '', name: row.name, text: row.text });
        editing = null;
        notify('Сохранено на сервере');
        return show();
      }
      if (action === 'use') {
        draft.skill = id;
        nonce = newNonce();
        await show('chat');
        return field('q').focus();
      }
      if (action === 'template' && isSkill) {
        const choice=examples.find(s=>s.id===id);
        if(!choice)return;
        if((field('name').value||field('entrytext').value)&&!confirm('Заменить черновик выбранной инструкцией? Сохранённые навыки останутся без изменений.'))return;
        editing=null;
        field('entry').outerHTML=editor('skill');
        field('entry').open=true;
        field('name').value=choice.name;
        field('entrytext').value=choice.text;
        field('name').focus();
        return;
      }
      if (action === 'install') {
        await rpc('install/' + id, {});
        notify('Навык доступен в чате и мозаике');
        return show();
      }
      if (
        action === 'remove' &&
        confirm('Удалить запись с сервера? Сохранённые ответы останутся в истории.')
      ) {
        await rpc('entry/' + type + '/' + id, null, 'DELETE');
        editing = null;
        if (draft.skill === id) draft.skill = '';
        return show();
      }
    }
    root.onclick = async (e) => {
      const btn = e.target.closest('[data-b]');
      if (!btn || btn.disabled || !alive()) return;
      btn.disabled = true;
      try {
        await click(btn.dataset.b, btn.dataset.item);
      } catch (e) {
        error(e);
      } finally {
        btn.disabled = false;
      }
    };
    root.onchange = async (e) => {
      const k = e.target.dataset.scope;
      if (!k) return;
      const toggle = e.target;
      toggle.disabled = true;
      try {
        await rpc('access', { name: k, enabled: toggle.checked });
        if (alive()) await show();
      } catch (err) {
        toggle.checked = !toggle.checked;
        error(err);
      } finally {
        toggle.disabled = false;
      }
    };
    const article = typeof c.article==='string' ? c.article : '';
    draft = article
      ? { q: 'Кратко перескажи статью', text: article.slice(0,8000).replace(/[\uD800-\uDBFF]$/,'') }
      : { q: c.draft?.slice(0, 1200) || '', text: c.draft?.slice(1200, 9200) || '' };
    if(article.length>8000)notify('В материалы помещено начало статьи до 8 000 символов.');
    try {
      plugins = (await api('plugins')).items;
    } catch {
      notify('Каталог плагинов пока недоступен');
    }
    const library = initialSkills && !c.job && !c.draft && !article;
    initialSkills = false;
    if (alive() && !current) await show(library?'skills':'chat');
    if (alive() && /^[a-f0-9]{20}$/.test(c.job)) await openJob(c.job);
  }
  return { mount, leave };
})();
