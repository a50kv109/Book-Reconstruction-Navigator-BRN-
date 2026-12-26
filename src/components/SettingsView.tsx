import type { HealthStatus } from '../types/factory';
import type { AppUiSettings, LibrarySortMode, LibraryViewMode } from '../types/library';

interface SettingsViewProps {
  settings: AppUiSettings;
  health: HealthStatus | null;
  onUpdateSettings: (patch: Partial<AppUiSettings>) => void;
}

export function SettingsView({ settings, health, onUpdateSettings }: SettingsViewProps) {
  return (
    <div className="space-y-6">
      <div className="border-b border-[#dfe3e8] pb-4">
        <h1 className="text-[22px] font-bold tracking-tight text-[#161b22]">Settings</h1>
        <p className="mt-0.5 text-xs text-[#525d6b]">
          Локальные параметры интерфейса Book Reconstruction Navigator (сохраняются в браузере) и конфигурация среды.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="rounded-[10px] border border-[#dfe3e8] bg-white p-5 space-y-5">
          <div>
            <h2 className="text-sm font-bold text-[#161b22]">Отображение библиотеки</h2>
            <p className="mt-0.5 text-xs text-[#525d6b]">
              Настройки применяются сразу и запоминаются локально.
            </p>
          </div>

          <div>
            <span className="block text-xs font-semibold text-[#161b22]">
              Вид библиотеки по умолчанию
            </span>
            <div className="mt-2 inline-flex rounded-[7px] border border-[#dfe3e8] bg-[#f3f4f6] p-0.5">
              {(
                [
                  { id: 'grid', label: 'Сетка (Grid)' },
                  { id: 'list', label: 'Список (List)' },
                ] as { id: LibraryViewMode; label: string }[]
              ).map((mode) => (
                <button
                  key={mode.id}
                  type="button"
                  onClick={() => onUpdateSettings({ defaultLibraryView: mode.id })}
                  className={`rounded-[5px] px-3 py-1.5 text-xs font-semibold transition-colors ${
                    settings.defaultLibraryView === mode.id
                      ? 'bg-white text-[#161b22] shadow-xs'
                      : 'text-[#525d6b] hover:text-[#161b22]'
                  }`}
                >
                  {mode.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label htmlFor="settings-default-sort" className="block text-xs font-semibold text-[#161b22]">
              Сортировка по умолчанию
            </label>
            <select
              id="settings-default-sort"
              value={settings.defaultLibrarySort}
              onChange={(e) =>
                onUpdateSettings({ defaultLibrarySort: e.target.value as LibrarySortMode })
              }
              className="mt-2 h-9 w-full max-w-xs rounded-[7px] border border-[#dfe3e8] bg-white px-3 text-xs font-medium text-[#161b22]"
            >
              <option value="recent">Сначала недавние</option>
              <option value="title">По названию</option>
              <option value="author">По автору</option>
              <option value="status">По состоянию обработки</option>
            </select>
          </div>

          <label className="flex items-start gap-2.5 text-xs text-[#161b22] cursor-pointer">
            <input
              type="checkbox"
              checked={settings.showTestFixturesInAll}
              onChange={(e) =>
                onUpdateSettings({ showTestFixturesInAll: e.target.checked })
              }
              className="mt-0.5 h-4 w-4 rounded border-[#dfe3e8] accent-[#1e40af]"
            />
            <span>
              <span className="font-semibold">Показывать тестовый эталон в разделе «Все книги»</span>
              <span className="mt-0.5 block text-[#525d6b]">
                Синтетическая книга механики отображается отдельным блоком и всегда доступна в коллекции «Тестовый эталон».
              </span>
            </span>
          </label>
        </section>

        <section className="rounded-[10px] border border-[#dfe3e8] bg-white p-5 space-y-4">
          <div>
            <h2 className="text-sm font-bold text-[#161b22]">Параметры конвейера (только чтение)</h2>
            <p className="mt-0.5 text-xs text-[#525d6b]">
              Задаются переменными окружения сервера BOOK-TO-APP Factory.
            </p>
          </div>

          <dl className="divide-y divide-[#ebeef2] text-xs">
            <div className="flex items-center justify-between py-2.5">
              <dt className="text-[#525d6b]">Платформа</dt>
              <dd className="font-semibold text-[#161b22]">Book Reconstruction Navigator (BRN)</dd>
            </div>
            <div className="flex items-center justify-between py-2.5">
              <dt className="text-[#525d6b]">Подсистема обработки</dt>
              <dd className="font-semibold text-[#161b22]">BOOK-TO-APP Factory</dd>
            </div>
            <div className="flex items-center justify-between py-2.5">
              <dt className="text-[#525d6b]">Максимальный размер PDF</dt>
              <dd className="font-mono text-[#161b22] tabular-nums">
                {health ? `${health.maxPdfSizeMb} МБ` : '25 МБ'}
              </dd>
            </div>
            <div className="flex items-center justify-between py-2.5">
              <dt className="text-[#525d6b]">Внешний облачный AI</dt>
              <dd className="font-mono text-[#161b22]">
                {health ? (health.externalAiEnabled ? 'enabled' : 'disabled (offline)') : 'disabled'}
              </dd>
            </div>
            <div className="flex items-center justify-between py-2.5">
              <dt className="text-[#525d6b]">Хранилище загрузок</dt>
              <dd className="font-mono text-[#161b22]">
                {health?.uploadStorageDir ?? './storage/uploads'}
              </dd>
            </div>
          </dl>
        </section>
      </div>
    </div>
  );
}
