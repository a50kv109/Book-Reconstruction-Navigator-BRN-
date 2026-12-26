# BRN Terminal Acceptance — M3

**Система:** Linux Mint 22.3 (Zena), Ubuntu Noble base, amd64, Cinnamon 6.6.9.  
**Дата:** 26 декабря 2026 г.  
**Статус этапа 1:** `BLOCKED` — DEB пока не установлен.

## Проверки пакета

- Проверенный M2 DEB первоначально совпал с ожидаемым SHA-256 `9a03c8956d87100f1443978cf312ba31bbc3ff09d9d7f19a8a0b78d27ebb53db`.
- Во время подготовки терминального запуска обнаружено, что wrapper вызывал `node` через пользовательский `PATH`; это могло выбрать Node 20 из nvm вместо системного Node 22, требуемого dpkg.
- Исправлен исходный package builder: DEB wrapper и AppDir теперь вызывают `/usr/bin/node` явно. Пакет пересобран из исходников и повторно проверен.
- Текущий DEB: `outputs/BRN-0.1.0-m1.4-amd64.deb`, `27,604,690` bytes, SHA-256 `de2525aa21eb8febd424e3d99e3c612208597505105dfeabfede4aabe06443ae`.
- `dpkg-deb -I` и полный `dpkg-deb -c` прошли. В payload 1,977 записей; launcher executable; присутствуют server bundle, `.desktop` и hicolor icons.
- Временная распаковка payload и полный loopback integration smoke прошли с пользовательским Node 22. Это **не** установка DEB.

## Системные зависимости и блокировка установки

| Проверка | Наблюдаемое состояние | Статус |
| --- | --- | --- |
| Ubuntu base / architecture | Noble / amd64 | `VERIFIED` |
| Cinnamon / desktop session | Cinnamon 6.6.9, `DISPLAY=:0`, `X-Cinnamon` | `VERIFIED` |
| System Node.js | `/usr/bin/node` `v18.19.1`; apt candidate `18.19.1+dfsg-6ubuntu5` | `BLOCKED` |
| User Node.js | nvm `v22.23.2`, но dpkg его не учитывает | `TESTED`, dependency unmet |
| Ghostscript | `10.02.1` | `VERIFIED` |
| Google Chrome / window tools | `/usr/bin/google-chrome`, `wmctrl`, `xrandr`, `gnome-screenshot` доступны | `VERIFIED` |
| Package installed | `dpkg-query`: package not found | `BLOCKED` |

`apt-get -s install ./outputs/BRN-0.1.0-m1.4-amd64.deb` завершился с code `100`: `nodejs (>= 22.14.0)` не удовлетворён системным Node 18.19.1.

Пользователь разрешил добавить NodeSource Node 22 apt source, обновить системный Node.js и установить BRN. Выполнить это из данного execution environment не удалось: `sudo` сообщает `The "no new privileges" flag is set, which prevents sudo from running as root`, в том числе при запросе escalated execution. Apt source, system packages и установленное приложение не изменялись.

## Продолжение в обычном root-enabled terminal

Ниже ручная конфигурация подписанного NodeSource apt source из [официальной инструкции NodeSource](https://github.com/nodesource/distributions/wiki/Repository-Manual-Installation). Она не запускает удалённый shell setup script.

```bash
sudo install -d -m 0755 /etc/apt/keyrings
curl -fsSL https://deb.nodesource.com/gpgkey/nodesource-repo.gpg.key \
  | sudo gpg --dearmor --yes -o /etc/apt/keyrings/nodesource.gpg
sudo chmod 0644 /etc/apt/keyrings/nodesource.gpg
sudo tee /etc/apt/sources.list.d/nodesource.sources >/dev/null <<'EOF'
Types: deb
URIs: https://deb.nodesource.com/node_22.x/
Suites: nodistro
Components: main
Signed-By: /etc/apt/keyrings/nodesource.gpg
EOF
sudo apt-get update
apt-cache policy nodejs
sudo apt-get -s install --no-remove nodejs
```

Перед реальной установкой убедиться, что candidate Node.js не ниже `22.14.0` и симуляция не удаляет пакеты. После этого:

```bash
sudo apt-get install --no-remove nodejs
/usr/bin/node --version
dpkg-query -W -f='${Status} ${Version}\n' nodejs ghostscript
sudo apt-get install --no-remove \
  ./outputs/BRN-0.1.0-m1.4-amd64.deb
dpkg-query -W -f='${Status} ${Version}\n' book-reconstruction-navigator
```

После завершения этих команд нужно повторить терминальную проверку, запуск health API и штатное закрытие. До установки терминальный acceptance, GUI acceptance и data persistence acceptance не подтверждены.
