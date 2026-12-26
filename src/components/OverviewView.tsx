import { AlertTriangle, ArrowRight, CheckCircle2, RefreshCw } from 'lucide-react';
import type { HealthStatus } from '../types/factory';
import { SCHEMA_AUDIT_ISSUES, SOURCE_MATERIALS } from '../lib/projectData';

export type WorkspaceSection = 'overview' | 'intake' | 'structure' | 'reader' | 'schemas' | 'docs' | 'backlog';

interface OverviewViewProps {
  health: HealthStatus | null;
  healthError: string | null;
  healthLoading: boolean;
  onRefreshHealth: () => void;
  onNavigate: (section: WorkspaceSection) => void;
}

const ROADMAP_STAGES = [
  {
    code: 'M0',
    title: 'Контракт BookPackage',
    state: 'M0.2 на аудите',
    detail: '6 JSON Schema скопированы без правок; требуется закрыть ISS-01…ISS-12 и собрать эталон M0.3.',
  },
  {
    code: 'M1',
    title: 'Приём PDF, структура и Dual Representation',
    state: 'M1.2 реализовано',
    detail: 'PDF Intake, M1.1 Extraction (pdfjs-dist + Ghostscript), Dual-Pane Reader, SQLite FTS5 и сборка/проверка .bpkg работают локально.',
  },
  {
    code: 'M2',
    title: 'Классификация и структура',
    state: 'Запланировано',
    detail: 'Внешние вызовы Gemini отключены (FACTORY_EXTERNAL_AI_ENABLED=false).',
  },
  {
    code: 'M3',
    title: 'Universal Android Runtime',
    state: 'Каркас каталога',
    detail: 'Kotlin, Jetpack Compose, Material 3 и Room — зарезервировано в android-runtime/.',
  },
  {
    code: 'M4',
    title: 'APK Builder',
    state: 'Каркас каталога',
    detail: 'Сборка отдельного APK из Runtime и .bpkg — зарезервировано в apk-builder/.',
  },
  {
    code: 'M5',
    title: 'Полноценный Factory UI',
    state: 'Bootstrap готов',
    detail: 'Редактирование оглавления, якорей и запуск сборки будут добавлены после M1–M4.',
  },
];

export function OverviewView({
  health,
  healthError,
  healthLoading,
  onRefreshHealth,
  onNavigate,
}: OverviewViewProps) {
  const receivedCount = SOURCE_MATERIALS.filter((m) => m.status === 'Получен').length;
  const missingCount = SOURCE_MATERIALS.filter((m) => m.status === 'Отсутствует').length;
  const highIssues = SCHEMA_AUDIT_ISSUES.filter((i) => i.severity === 'Высокая').length;

  return (
    <div className="space-y-8">
      <div className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-6 md:flex-row md:items-end">
        <div className="max-w-2xl">
          <p className="text-xs font-medium text-slate-500">
            Project Bootstrap · Версия каркаса 0.1.0
          </p>
          <h1 className="mt-1.5 text-3xl font-semibold tracking-tight text-slate-900 [text-wrap:balance]">
            BOOK-TO-APP Factory
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">
            Мастерская автоматизированного производства персональных книжных Android-приложений.
            Каждая книга собирается по схеме <span className="font-mono text-[13px] text-slate-900">Universal Android Runtime + BookPackage (.bpkg)</span>.
          </p>
        </div>

        <button
          type="button"
          onClick={onRefreshHealth}
          disabled={healthLoading}
          className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-60 whitespace-nowrap"
        >
          <RefreshCw className={`h-4 w-4 ${healthLoading ? 'animate-spin' : ''}`} aria-hidden="true" />
          Проверить backend
        </button>
      </div>

      {/* Backend connectivity banner */}
      <div className="rounded-lg border border-slate-200 bg-white p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            {healthError ? (
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-700" aria-hidden="true" />
            ) : (
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700" aria-hidden="true" />
            )}
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                {healthError
                  ? 'Backend недоступен'
                  : health
                    ? 'Backend работает (Express + Vite на порту 3000)'
                    : 'Проверка доступности backend...'}
              </h2>
              <p className="mt-1 text-xs text-slate-600">
                {healthError
                  ? healthError
                  : health
                    ? `${health.runtime} · Лимит PDF: ${health.maxPdfSizeMb} МБ · Хранилище: ${health.uploadStorageDir} · Внешний AI: ${health.externalAiEnabled ? 'включён' : 'выключен'} · FastAPI: ${health.fastApiConfigured ? 'подключён' : 'не задан (не требуется для каркаса)'}`
                    : 'Выполняется запрос GET /api/health.'}
              </p>
            </div>
          </div>
          {health && (
            <div className="font-mono text-xs text-slate-500 tabular-nums whitespace-nowrap">
              {new Date(health.timestamp).toLocaleTimeString('ru-RU')}
            </div>
          )}
        </div>
      </div>

      {/* 4-column summary strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <button
          type="button"
          onClick={() => onNavigate('backlog')}
          className="rounded-lg border border-slate-200 bg-white p-5 text-left transition-colors hover:border-slate-300 hover:bg-slate-50/50"
        >
          <p className="text-xs font-medium text-slate-500">Исходные материалы</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {receivedCount} / {receivedCount + missingCount}
          </p>
          <p className="mt-1 text-xs text-slate-600">
            Отсутствуют: {missingCount} (2 док., 5 ZIP)
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('schemas')}
          className="rounded-lg border border-slate-200 bg-white p-5 text-left transition-colors hover:border-slate-300 hover:bg-slate-50/50"
        >
          <p className="text-xs font-medium text-slate-500">Схемы BookPackage M0.2</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {health?.schemaCount ?? 6}
          </p>
          <p className="mt-1 text-xs text-slate-600">
            relations.schema.json получен · открыто замечаний: {SCHEMA_AUDIT_ISSUES.length}
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('docs')}
          className="rounded-lg border border-slate-200 bg-white p-5 text-left transition-colors hover:border-slate-300 hover:bg-slate-50/50"
        >
          <p className="text-xs font-medium text-slate-500">Документация docs/</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {health?.docCount ?? 25}
          </p>
          <p className="mt-1 text-xs text-slate-600">
            Разделы 00_PROJECT … 07_HISTORY
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('intake')}
          className="rounded-lg border border-slate-200 bg-white p-5 text-left transition-colors hover:border-slate-300 hover:bg-slate-50/50"
        >
          <p className="text-xs font-medium text-slate-500">Загружено PDF</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {health?.uploadedCount ?? 0}
          </p>
          <p className="mt-1 text-xs text-slate-600">
            Неизменяемое локальное хранение
          </p>
        </button>
      </div>

      {/* Key M0.2.1 blocker */}
      <div className="rounded-lg border border-amber-200 bg-amber-50/60 p-5">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <p className="text-xs font-semibold text-amber-800">
              Следующая контрольная точка: M0.2.1
            </p>
            <p className="mt-1 text-sm text-amber-950">
              Файлы в <span className="font-mono text-[13px]">schemas/bookpackage/</span> сохранены без изменений.
              Перед переходом к эталонному пакету M0.3 нужно утвердить {SCHEMA_AUDIT_ISSUES.length} замечаний аудита (из них {highIssues} высокой критичности: пустой <span className="font-mono text-[13px]">text_anchor</span> и геометрия <span className="font-mono text-[13px]">bbox</span>).
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('schemas')}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-amber-300 bg-white px-4 py-2 text-sm font-medium text-amber-900 transition-colors hover:bg-amber-50 whitespace-nowrap"
          >
            Открыть аудит схем
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Roadmap overview table */}
      <section>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-base font-semibold text-slate-900">Этапы дорожной карты</h2>
          <button
            type="button"
            onClick={() => onNavigate('backlog')}
            className="text-xs font-medium text-slate-600 underline decoration-slate-300 underline-offset-4 hover:text-slate-900"
          >
            Весь бэклог
          </button>
        </div>
        <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
          <table className="w-full border-collapse text-left text-sm">
            <thead className="bg-slate-50 text-xs font-semibold text-slate-600">
              <tr>
                <th className="w-20 border-b border-slate-200 px-4 py-3">Этап</th>
                <th className="border-b border-slate-200 px-4 py-3">Назначение</th>
                <th className="w-44 border-b border-slate-200 px-4 py-3">Состояние</th>
                <th className="border-b border-slate-200 px-4 py-3">Фактический статус</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {ROADMAP_STAGES.map((stage) => (
                <tr key={stage.code} className="hover:bg-slate-50/70">
                  <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-900 tabular-nums">
                    {stage.code}
                  </td>
                  <td className="px-4 py-3 font-medium text-slate-900">{stage.title}</td>
                  <td className="px-4 py-3 text-xs text-slate-600 whitespace-nowrap">{stage.state}</td>
                  <td className="px-4 py-3 text-xs text-slate-600">{stage.detail}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
