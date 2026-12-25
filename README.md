# Mango Web Agent 12

[Mango 37.2 · Автономный центр](workshop-37.1/OFFLINE-RU.md) · [Обновление Windows](workshop-37.1/dist-372/Mango-37.2.zip) · [Mango Почта 1.2 для Android](workshop-37.1/dist-372/Mango-Mail-1.2.apk) · [Проверки](workshop-37.1/dist-372/CHECKS-RU.md)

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
