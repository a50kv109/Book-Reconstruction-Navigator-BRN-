import { Check, Minus, Plus, RotateCcw, Save } from 'lucide-react';
import type { ReaderFontFamily, ReaderPreferences, ReaderTheme } from '../types/dualRepresentation';

interface ReaderStylePanelProps {
  prefs: ReaderPreferences;
  runningMetadataCount: number;
  saveStatus: 'idle' | 'saving' | 'saved' | 'error';
  onChangePrefs: (updater: (prev: ReaderPreferences) => ReaderPreferences) => void;
  onPersistNow: () => void;
  onResetDefaults: () => void;
}

const FONT_OPTIONS: Array<{
  id: ReaderFontFamily;
  label: string;
  subtitle: string;
  sampleStyle: string;
  alsoMatches?: ReaderFontFamily[];
}> = [
  {
    id: 'literata',
    label: 'Literata',
    subtitle: 'Книжная антиква (офлайн)',
    sampleStyle: 'var(--font-literata)',
    alsoMatches: ['serif'],
  },
  {
    id: 'georgia',
    label: 'Georgia',
    subtitle: 'Классическая с засечками',
    sampleStyle: 'var(--font-georgia)',
  },
  {
    id: 'sans',
    label: 'Arial',
    subtitle: 'Системный без засечек',
    sampleStyle: 'var(--font-arial)',
  },
];

const THEME_OPTIONS: Array<{
  id: ReaderTheme;
  label: string;
  bgClass: string;
  textClass: string;
  borderClass: string;
  metaText: string;
}> = [
  {
    id: 'light',
    label: 'Светлая',
    bgClass: 'bg-white',
    textClass: 'text-[#161b22]',
    borderClass: 'border-slate-300',
    metaText: 'Высокий контраст',
  },
  {
    id: 'dark',
    label: 'Тёмная',
    bgClass: 'bg-[#0f172a]',
    textClass: 'text-[#f1f5f9]',
    borderClass: 'border-slate-700',
    metaText: 'Вечернее чтение',
  },
  {
    id: 'sepia',
    label: 'Сепия',
    bgClass: 'bg-[#f6efe2]',
    textClass: 'text-[#2c2218]',
    borderClass: 'border-[#d7c6a9]',
    metaText: 'Тёплая бумага',
  },
];

export function ReaderStylePanel({
  prefs,
  runningMetadataCount,
  saveStatus,
  onChangePrefs,
  onPersistNow,
  onResetDefaults,
}: ReaderStylePanelProps) {
  return (
    <div className="mx-auto max-w-lg space-y-5 rounded-[10px] border border-slate-200 bg-white p-5 text-[#161b22] shadow-xs">
      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-100 pb-3">
        <div>
          <h2 className="text-sm font-bold text-[#161b22]">Настройки чтения</h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Применяются только к восстановленной книге — оригинальный PDF слева остаётся неизменным.
          </p>
        </div>
        <span className="text-[11px] font-medium text-slate-500 tabular-nums whitespace-nowrap">
          {saveStatus === 'saving' && 'Сохранение…'}
          {saveStatus === 'saved' && (
            <span className="inline-flex items-center gap-1 text-[#1b6541]">
              <Check className="h-3 w-3" aria-hidden="true" />
              Сохранено в проекте
            </span>
          )}
          {saveStatus === 'error' && <span className="text-red-700">Ошибка сохранения</span>}
        </span>
      </div>

      {/* Font Selection */}
      <div>
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-[#161b22]">Шрифт</span>
          <button
            type="button"
            onClick={() => onChangePrefs((p) => ({ ...p, fontFamily: 'mono' }))}
            className={`text-[11px] font-mono underline-offset-2 transition-colors ${
              prefs.fontFamily === 'mono'
                ? 'font-semibold text-[#1e40af] underline'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            Моноширинный
          </button>
        </div>
        <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-3">
          {FONT_OPTIONS.map((f) => {
            const active =
              prefs.fontFamily === f.id ||
              (f.alsoMatches ? f.alsoMatches.includes(prefs.fontFamily) : false);
            return (
              <button
                key={f.id}
                type="button"
                aria-pressed={active}
                onClick={() => onChangePrefs((p) => ({ ...p, fontFamily: f.id }))}
                className={`rounded-[8px] border px-3 py-2.5 text-left transition-colors ${
                  active
                    ? 'border-[#1e40af] bg-[#eff4ff] text-[#161b22] ring-1 ring-[#1e40af]/25'
                    : 'border-slate-200 bg-white text-[#161b22] hover:bg-slate-50'
                }`}
              >
                <div
                  className="text-base font-semibold leading-tight"
                  style={{ fontFamily: f.sampleStyle }}
                >
                  {f.label}
                </div>
                <div className="mt-1 text-[11px] text-slate-500">{f.subtitle}</div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Text Size */}
      <div>
        <div className="flex items-center justify-between">
          <label htmlFor="reader-font-size" className="text-xs font-semibold text-[#161b22]">
            Размер текста
          </label>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              aria-label="Уменьшить размер текста"
              onClick={() =>
                onChangePrefs((p) => ({ ...p, fontSizePx: Math.max(13, p.fontSizePx - 1) }))
              }
              className="inline-flex h-7 items-center gap-0.5 rounded border border-slate-200 bg-white px-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Minus className="h-3 w-3" aria-hidden="true" />
              <span>А</span>
            </button>
            <span className="w-12 text-center font-mono text-xs font-semibold tabular-nums text-[#161b22]">
              {prefs.fontSizePx} px
            </span>
            <button
              type="button"
              aria-label="Увеличить размер текста"
              onClick={() =>
                onChangePrefs((p) => ({ ...p, fontSizePx: Math.min(28, p.fontSizePx + 1) }))
              }
              className="inline-flex h-7 items-center gap-0.5 rounded border border-slate-200 bg-white px-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Plus className="h-3 w-3" aria-hidden="true" />
              <span>А</span>
            </button>
          </div>
        </div>
        <input
          id="reader-font-size"
          type="range"
          min={13}
          max={28}
          value={prefs.fontSizePx}
          onChange={(e) =>
            onChangePrefs((p) => ({ ...p, fontSizePx: Number(e.target.value) }))
          }
          className="mt-2 w-full accent-[#1e40af]"
        />
      </div>

      {/* Line Height & Column Width */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label
            htmlFor="reader-line-height"
            className="flex justify-between text-xs font-semibold text-[#161b22]"
          >
            <span>Межстрочный интервал</span>
            <span className="font-mono tabular-nums text-slate-600">
              {prefs.lineHeight.toFixed(2)}
            </span>
          </label>
          <input
            id="reader-line-height"
            type="range"
            min={1.25}
            max={2.15}
            step={0.05}
            value={prefs.lineHeight}
            onChange={(e) =>
              onChangePrefs((p) => ({ ...p, lineHeight: Number(e.target.value) }))
            }
            className="mt-2 w-full accent-[#1e40af]"
          />
        </div>

        <div>
          <label
            htmlFor="reader-max-width"
            className="flex justify-between text-xs font-semibold text-[#161b22]"
          >
            <span>Ширина текста</span>
            <span className="font-mono tabular-nums text-slate-600">
              {prefs.contentMaxWidthPx} px
            </span>
          </label>
          <input
            id="reader-max-width"
            type="range"
            min={480}
            max={1020}
            step={20}
            value={prefs.contentMaxWidthPx}
            onChange={(e) =>
              onChangePrefs((p) => ({ ...p, contentMaxWidthPx: Number(e.target.value) }))
            }
            className="mt-2 w-full accent-[#1e40af]"
          />
        </div>
      </div>

      {/* Color Theme */}
      <div>
        <span className="text-xs font-semibold text-[#161b22]">Цветовая тема</span>
        <div className="mt-2 grid grid-cols-3 gap-2.5">
          {THEME_OPTIONS.map((t) => {
            const active = prefs.theme === t.id;
            return (
              <button
                key={t.id}
                type="button"
                aria-pressed={active}
                onClick={() => onChangePrefs((p) => ({ ...p, theme: t.id }))}
                className={`rounded-[8px] border p-2.5 text-left transition-all ${t.bgClass} ${t.textClass} ${
                  active
                    ? 'border-[#1e40af] ring-2 ring-[#1e40af]/35'
                    : `${t.borderClass} hover:opacity-90`
                }`}
              >
                <div className="text-base font-semibold tracking-tight">Аа Бб Вв</div>
                <div className="mt-1 text-xs font-bold">{t.label}</div>
                <div className="text-[10.5px] opacity-75">{t.metaText}</div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Hide Running Headers */}
      <label className="flex cursor-pointer items-center justify-between gap-3 rounded-[8px] border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs text-slate-700">
        <span>
          Скрывать колонтитулы и номера страниц
          <span className="ml-1 font-mono text-[11px] text-slate-500">
            ({runningMetadataCount} помеч.)
          </span>
        </span>
        <input
          type="checkbox"
          checked={prefs.hideRunningHeaders ?? true}
          onChange={(e) =>
            onChangePrefs((p) => ({ ...p, hideRunningHeaders: e.target.checked }))
          }
          className="h-4 w-4 accent-[#1e40af]"
        />
      </label>

      <div className="flex flex-wrap items-center gap-2 pt-1">
        <button
          type="button"
          onClick={onPersistNow}
          className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-[7px] bg-[#161b22] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#27303d] whitespace-nowrap"
        >
          <Save className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Сохранить настройки чтения</span>
        </button>
        <button
          type="button"
          onClick={onResetDefaults}
          className="inline-flex items-center gap-1.5 rounded-[7px] border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Сбросить</span>
        </button>
      </div>
    </div>
  );
}
