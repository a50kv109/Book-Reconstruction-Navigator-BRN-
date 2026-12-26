# BRN Linux Mint 22.3 Installation Acceptance — M3

**Дата:** 26 декабря 2026 г.  
**Итоговый статус:** `BLOCKED` — системный Node.js не удовлетворяет зависимости DEB, а root operations недоступны из текущего execution environment.

## 1. Конфигурация компьютера

| Поле | Значение | Статус |
| --- | --- | --- |
| OS | Linux Mint 22.3 (Zena) | `VERIFIED` |
| Ubuntu base | Noble (24.04) | `VERIFIED` |
| Архитектура | amd64 / x86_64 | `VERIFIED` |
| Cinnamon | 6.6.9; desktop session активна на `:0` | `VERIFIED` |
| System Node.js | `/usr/bin/node` v18.19.1 | `VERIFIED`, ниже требования |
| User nvm Node.js | v22.23.2 | `VERIFIED`, dpkg dependency не удовлетворяет |
| Ghostscript | 10.02.1 | `VERIFIED` |
| Browser | Google Chrome доступен | `VERIFIED` |

## 2. Проверка пакета

Пакет, указанный в M3, существовал; его SHA-256 совпал с переданным ожидаемым значением `9a03c895...ebb53db`. Метаданные и contents были проверены через `dpkg-deb`.

Перед фактической установкой найден launcher issue: `node` выбирался из `PATH` и мог обратиться к Node 20 nvm, хотя пакет декларирует системный Node 22. Исправление внесено в исходный builder: пакетные launchers используют `/usr/bin/node`. После пересборки текущий SHA-256 изменился ожидаемым образом:

```text
de2525aa21eb8febd424e3d99e3c612208597505105dfeabfede4aabe06443ae
```

Текущий пакет: `outputs/BRN-0.1.0-m1.4-amd64.deb`, 27,604,690 bytes. `dpkg-deb -I` и полный `dpkg-deb -c` прошли; launcher, server bundle, `.desktop` и icons входят в payload. Полный PDF → Reader/FTS5 → BookPackage build/verify/import smoke также прошёл против временно распакованного payload, используя Node 22 из nvm. Установка в ОС не выполнялась.

## 3. Установка и терминальная проверка

`apt-get -s install ./outputs/BRN-0.1.0-m1.4-amd64.deb` не прошёл: пакет требует `nodejs (>= 22.14.0)`, а apt предлагает Ubuntu Node 18.19.1. Пакет `book-reconstruction-navigator` не зарегистрирован в dpkg.

Пользователь разрешил подключить официальный NodeSource Node 22 apt source, обновить системный Node.js и установить BRN. Системные действия здесь заблокированы sandbox: `sudo` возвращает `The "no new privileges" flag is set, which prevents sudo from running as root`, включая escalated execution. Поэтому статусы:

| Проверка | Статус |
| --- | --- |
| DEB integrity / metadata | `TESTED` |
| DEB установлен в системе | `BLOCKED` |
| Запуск установленной версии через terminal | `NOT VERIFIED` |
| Установленный server / local API | `NOT VERIFIED` |
| Full API smoke распакованного payload | `TESTED` |
| Установка зависимостей Node.js через apt | `BLOCKED` |

Пошаговые команды для root-enabled terminal находятся в [BRN_TERMINAL_ACCEPTANCE.md](BRN_TERMINAL_ACCEPTANCE.md). Официальная инструкция ручного NodeSource repository setup: [NodeSource Repository Manual Installation](https://github.com/nodesource/distributions/wiki/Repository-Manual-Installation).

## 4. Cinnamon GUI и пользовательские сценарии

Поскольку DEB не установлен, этап 1 не завершён; GUI этап не запускался. Активную Cinnamon session, Chrome и display обнаружили, но это не означает GUI-проверку.

| Проверка | Статус |
| --- | --- |
| App listed in Cinnamon menu | `NOT VERIFIED` |
| Запуск из меню | `NOT VERIFIED` |
| Открытие окна и управление мышью/клавиатурой | `NOT VERIFIED` |
| Resize, minimize, restore, close/reopen | `NOT VERIFIED` |
| Reader, Original PDF, TOC и поиск через GUI | `NOT VERIFIED` |
| PDF → BookPackage flow через GUI | `NOT VERIFIED` |
| Сохранение библиотеки/настроек после повторного запуска | `NOT VERIFIED` |

Не производились изменения файлов установленного приложения, пользовательских данных, apt sources или системных пакетов. Удаление приложения не выполнялось.

## 5. Оставшиеся шаги

1. В обычном root-enabled terminal добавить официальный подписанный NodeSource apt source для Node 22 и проверить candidate с `apt-cache policy nodejs`.
2. Выполнить `apt-get -s install --no-remove nodejs`; проверить, что не планируется удаление других пакетов.
3. Установить Node.js 22 и BRN DEB, затем выполнить терминальную acceptance из промежуточного отчёта.
4. После прохождения терминального этапа установить GUI automation bridge/либо провести фактическое взаимодействие в Cinnamon; отметить только реально выполненные действия.
5. Проверить persistence, затем подготовить README/INSTALL_LINUX/CHANGELOG/Release checklist. Не публиковать релиз без отдельного разрешения.

Пакет не готов к публичному Release acceptance до успешной установки и GUI-проверки на Linux Mint 22.3.
