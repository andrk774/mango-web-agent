# Исходники Sculta для Mango 37.5

В составе поставки есть [исходный код движка](sculta-0.5.1.tar.gz), [GPL v3](../licenses/Sculta-GPL-3.0.txt), код интерфейса в [app](../app), [сборщик загрузчика](../tools/sculta375.py), [исходники и сборка Android](mango-mail/README.md). Код Mango распространяется по [лицензии репозитория](../licenses/Mango-MIT.txt), сторонние компоненты сохраняют свои лицензии. Для интеграции с Sculta и её распространения в составе совмещённой программы применяются условия GNU GPL версии 3 или более поздней. Закрытых ключей подписи в поставке нет.

Движок [wrong-nebula/sculta 0.5.1](https://github.com/wrong-nebula/sculta/tree/6b63c235f32a2a57ebeb0b914f04cd6b4e669208) используется в двух вариантах. В архиве исходников из этой ревизии находятся Cargo.toml, Cargo.lock, crates, grammar, LICENSE, lib, package.json, scripts, .github/workflows, README.md и tests. Путь к ним при распаковке начинается с sculta-0.5.1/. Веб-модуль Sculta собирается из исходников Rust. В upstream включён также скомпилированный файл, для поставки использован модуль из npm, собранный при публикации выпуска.

## Сверка выпуска

- [sculta-3d-0.5.1.tgz](https://registry.npmjs.org/sculta-3d/-/sculta-3d-0.5.1.tgz) имеет SHA-256 `07fe23af72bcc8f5af3820520cb3b142917b3b7a678d0deaf8663b57b9b193f1`. Проверена целостность по SHA-512 из npm.
- [sculta-windows-x86_64.zip](https://github.com/wrong-nebula/sculta/releases/download/v0.5.1/sculta-windows-x86_64.zip) имеет SHA-256 `34cb428eb7bfc8f0e9391e2efd12511395beeaa3183711d9cf2ead05947faf47`. Проверено по [файлу разработчика](https://github.com/wrong-nebula/sculta/releases/download/v0.5.1/sculta-windows-x86_64.sha256). В Mango используется только sculta.exe.
- Из workshop-37.1 распакуйте tgz и запустите `python tools/sculta375.py package sculta-windows-x86_64.zip`. Загрузчик адаптирует lib/edge.mjs для изолированного Worker, помещает в него WASM и добавляет уведомление о лицензии. Движок не обращается за пакетами во время работы.

## Самостоятельная сборка изменённого движка

Распакуйте исходники. В каталоге с Cargo.toml используйте Rust stable с указанными в командах целевыми платформами, Cargo, для сборки Windows также MSVC и Windows SDK, для WASM — POSIX shell и npm. Для оптимизации WASM upstream использует Binaryen. Зависимости фиксируются в Cargo.lock.

```sh
rustup target add wasm32-unknown-unknown
npm run build:wasm
# Сборка CLI на Windows из Git Bash
RUSTFLAGS="-C target-feature=+crt-static" cargo build --locked --profile static-release --target x86_64-pc-windows-msvc -p sculta-cli
```

Скрипты сборки upstream включены в архив в .github/workflows. В качестве аргументов для tools/sculta375.py подходят каталог с lib/edge.mjs и wasm/sculta.wasm и ZIP с файлом sculta.exe в корне. Для собственной сборки пересчитайте и обновите закреплённые SHA-256 в tools/sculta375.py и app/solid375.py. Исходный JS до адаптации находится в lib/edge.mjs. Модифицированный Android-клиент можно собрать и подписать собственным ключом для отдельной установки.
