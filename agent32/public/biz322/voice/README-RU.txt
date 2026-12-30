Mango Business / автономное распознавание аудио

Для записей WAV и MP3 с речью. Максимум 20 МиБ и 3 минуты.
Выберите файл в конвертере. Перед сохранением проверьте текст, особенно
имена, суммы, числа, специальные термины и речь с фоновым шумом.
Whisper tiny автоматически выбирает язык. На коротких записях он иногда
определяет его неверно. Возможны пропуски и добавленные слова.

Модель и движок поставляются вместе с приложением. Аудио обрабатывается
на процессоре в отдельном Web Worker. При завершении задания он закрывается.
Потребуется современный браузер или Android System WebView с WebAssembly SIMD,
модулями Worker, Web Audio, Web Crypto и достаточной оперативной памятью.
Используйте приложение Mango с локальным адресом или встроенный экран Android.
Открытие index.html как отдельного файла через file:// не поддерживается.

Источники для проверки сборки (для работы подключение к ним не требуется)

tiny-q5.bin — OpenAI Whisper tiny, multilingual, GGML Q5_1.
https://huggingface.co/ggerganov/whisper.cpp/blob/main/ggml-tiny-q5_1.bin
SHA-256 818710568da3ca15689e31a743197b520007872ff9576237bda97bd1b469c3d7
MIT, LICENSE-Whisper.txt и LICENSE-WhisperCpp.txt.

index.js, wasm/whisper-node.js и wasm/whisper-node.wasm без изменений
из @fugood/node-whisper-wasm 1.2.0-rc.4, однопоточная сборка.
https://github.com/mybigday/whisper.node
https://github.com/ggml-org/whisper.cpp
MIT, LICENSE-WhisperNode.txt и LICENSE-WhisperCpp.txt.

Вызывать скрипты напрямую и загружать файлы извне не требуется.
infer.js запускается из speech.js и использует только эти локальные файлы.
