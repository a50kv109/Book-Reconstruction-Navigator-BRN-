import { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Play, XCircle } from 'lucide-react';
import type {
  SchemaFileDetail,
  SchemaFileSummary,
  ValidationResult,
} from '../types/factory';
import { SCHEMA_AUDIT_ISSUES } from '../lib/projectData';
import { VALIDATOR_FIXTURES } from '../lib/schemaFixtures';
import type { ValidationTarget } from '../lib/bookPackageValidator';

type SchemaTab = 'files' | 'issues' | 'validator';

const TARGET_OPTIONS: { value: ValidationTarget; label: string }[] = [
  { value: 'manifest', label: 'manifest.json' },
  { value: 'classification', label: 'classification.json' },
  { value: 'toc', label: 'toc.json' },
  { value: 'nodes', label: 'nodes.json' },
  { value: 'relations', label: 'relations.json' },
  { value: 'package-integrity', label: 'package-integrity.json' },
  { value: 'bundle', label: 'bundle (межфайловая проверка)' },
];

export function SchemasView() {
  const [tab, setTab] = useState<SchemaTab>('files');
  const [schemas, setSchemas] = useState<SchemaFileSummary[]>([]);
  const [selectedName, setSelectedName] = useState<string>('');
  const [detail, setDetail] = useState<SchemaFileDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [issueFilter, setIssueFilter] = useState<'all' | 'Высокая' | 'Средняя' | 'Низкая'>('all');

  // Validator state
  const [target, setTarget] = useState<ValidationTarget>(VALIDATOR_FIXTURES[0].target);
  const [jsonText, setJsonText] = useState<string>(VALIDATOR_FIXTURES[0].json);
  const [validating, setValidating] = useState(false);
  const [parseError, setParseError] = useState<string | null>(null);
  const [result, setResult] = useState<ValidationResult | null>(null);

  useEffect(() => {
    let active = true;
    async function loadSchemas() {
      setLoading(true);
      try {
        const res = await fetch('/api/schemas');
        const data = (await res.json()) as { schemas: SchemaFileSummary[] };
        if (!active) return;
        setSchemas(data.schemas ?? []);
        if (data.schemas && data.schemas.length > 0) {
          setSelectedName(data.schemas[0].name);
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    void loadSchemas();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!selectedName) return;
    let active = true;
    async function loadDetail() {
      const res = await fetch(`/api/schemas/${encodeURIComponent(selectedName)}`);
      if (!res.ok) return;
      const data = (await res.json()) as { schema: SchemaFileDetail };
      if (active) {
        setDetail(data.schema);
      }
    }
    void loadDetail();
    return () => {
      active = false;
    };
  }, [selectedName]);

  async function runValidation() {
    setParseError(null);
    setResult(null);
    let parsed: unknown;
    try {
      parsed = JSON.parse(jsonText);
    } catch (err) {
      setParseError(
        err instanceof Error ? `Ошибка синтаксиса JSON: ${err.message}` : 'Некорректный JSON.',
      );
      return;
    }

    setValidating(true);
    try {
      const res = await fetch('/api/validate-bookpackage', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ target, payload: parsed }),
      });
      const data = (await res.json()) as { result?: ValidationResult; error?: string };
      if (!res.ok || !data.result) {
        setParseError(data.error ?? 'Ошибка валидации.');
        return;
      }
      setResult(data.result);
    } catch {
      setParseError('Не удалось обратиться к backend /api/validate-bookpackage.');
    } finally {
      setValidating(false);
    }
  }

  const filteredIssues =
    issueFilter === 'all'
      ? SCHEMA_AUDIT_ISSUES
      : SCHEMA_AUDIT_ISSUES.filter((i) => i.severity === issueFilter);

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-5 md:flex-row md:items-end">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Схемы BookPackage M0.2
          </h1>
          <p className="mt-1.5 text-sm text-slate-600">
            Шесть эталонных JSON Schema Draft 2020-12 сохранены без изменений. Включает проверку{' '}
            <span className="font-mono text-[13px] text-slate-900">relations.schema.json</span> и реестр замечаний M0.2.1.
          </p>
        </div>

        <div className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-slate-200/70 p-1">
          <button
            type="button"
            onClick={() => setTab('files')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              tab === 'files'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Файлы схем ({schemas.length || 6})
          </button>
          <button
            type="button"
            onClick={() => setTab('issues')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              tab === 'issues'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Замечания ({SCHEMA_AUDIT_ISSUES.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('validator')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              tab === 'validator'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Валидатор
          </button>
        </div>
      </div>

      {tab === 'files' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <div className="space-y-2">
            {loading ? (
              <div className="rounded-lg border border-slate-200 bg-white p-4 text-sm text-slate-500">
                Загрузка списка схем...
              </div>
            ) : (
              schemas.map((item) => {
                const active = item.name === selectedName;
                return (
                  <button
                    key={item.name}
                    type="button"
                    onClick={() => setSelectedName(item.name)}
                    className={`w-full rounded-lg border p-4 text-left transition-colors ${
                      active
                        ? 'border-slate-900 bg-white'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <p className="font-mono text-xs font-semibold text-slate-900">{item.name}</p>
                    <p className="mt-1 text-xs text-slate-600">{item.description || item.title}</p>
                    <p className="mt-2 font-mono text-[11px] text-slate-400 tabular-nums">
                      {item.sizeBytes} Б · Draft 2020-12
                    </p>
                  </button>
                );
              })
            )}
          </div>

          <div className="lg:col-span-2">
            {detail ? (
              <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-3">
                  <div>
                    <p className="font-mono text-xs font-semibold text-slate-900">{detail.path}</p>
                    <p className="text-xs text-slate-600">{detail.title}</p>
                  </div>
                  <span className="font-mono text-xs text-slate-500 tabular-nums">
                    {detail.sizeBytes} Б
                  </span>
                </div>
                <pre className="max-h-[620px] overflow-auto bg-slate-950 p-4 font-mono text-xs leading-relaxed text-slate-100">
                  <code>{detail.content}</code>
                </pre>
              </div>
            ) : (
              <div className="rounded-lg border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
                Выберите схему для просмотра исходного JSON.
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'issues' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            {(['all', 'Высокая', 'Средняя', 'Низкая'] as const).map((level) => (
              <button
                key={level}
                type="button"
                onClick={() => setIssueFilter(level)}
                className={`rounded-md border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  issueFilter === level
                    ? 'border-slate-900 bg-slate-900 text-white'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                {level === 'all' ? 'Все критичности' : level}
              </button>
            ))}
          </div>

          <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
            <table className="w-full border-collapse text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="w-24 border-b border-slate-200 px-4 py-3">ID</th>
                  <th className="w-48 border-b border-slate-200 px-4 py-3">Схема</th>
                  <th className="w-28 border-b border-slate-200 px-4 py-3">Критичность</th>
                  <th className="border-b border-slate-200 px-4 py-3">Обнаруженная проблема</th>
                  <th className="border-b border-slate-200 px-4 py-3">Предложение (M0.2.1)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredIssues.map((issue) => (
                  <tr key={issue.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 align-top font-mono text-xs font-semibold text-slate-900">
                      {issue.id}
                    </td>
                    <td className="px-4 py-3 align-top font-mono text-xs text-slate-600">
                      {issue.schema}
                    </td>
                    <td className="px-4 py-3 align-top text-xs font-medium">
                      <span
                        className={
                          issue.severity === 'Высокая'
                            ? 'text-red-700'
                            : issue.severity === 'Средняя'
                              ? 'text-amber-700'
                              : 'text-slate-600'
                        }
                      >
                        {issue.severity}
                      </span>
                    </td>
                    <td className="px-4 py-3 align-top text-xs leading-relaxed text-slate-700">
                      {issue.problem}
                    </td>
                    <td className="px-4 py-3 align-top text-xs leading-relaxed text-slate-600">
                      {issue.recommendation}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'validator' && (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2">
              {VALIDATOR_FIXTURES.map((fx) => (
                <button
                  key={fx.id}
                  type="button"
                  onClick={() => {
                    setTarget(fx.target);
                    setJsonText(fx.json);
                    setParseError(null);
                    setResult(null);
                  }}
                  className="rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:border-slate-400 hover:text-slate-900"
                >
                  {fx.label}
                </button>
              ))}
            </div>

            <div className="rounded-lg border border-slate-200 bg-white p-4">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-3 sm:flex-nowrap">
                <label className="flex min-w-0 flex-1 items-center gap-2 text-xs font-medium text-slate-700">
                  <span className="shrink-0">Цель:</span>
                  <select
                    value={target}
                    onChange={(e) => setTarget(e.target.value as ValidationTarget)}
                    className="min-w-0 flex-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900"
                  >
                    {TARGET_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </label>

                <button
                  type="button"
                  onClick={() => void runValidation()}
                  disabled={validating}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-60 whitespace-nowrap"
                >
                  <Play className="h-3.5 w-3.5" aria-hidden="true" />
                  {validating ? 'Проверка...' : 'Проверить JSON'}
                </button>
              </div>

              <textarea
                aria-label="JSON для проверки BookPackage"
                value={jsonText}
                onChange={(e) => setJsonText(e.target.value)}
                rows={18}
                spellCheck={false}
                className="w-full rounded-md border border-slate-200 bg-slate-950 p-3 font-mono text-xs leading-relaxed text-slate-100 focus:border-slate-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="space-y-4">
            <div className="rounded-lg border border-slate-200 bg-white p-5">
              <h2 className="text-sm font-semibold text-slate-900">Результат проверки (уровни 1–2)</h2>
              {parseError ? (
                <div
                  role="alert"
                  className="mt-4 flex items-start gap-2 rounded-md border border-red-200 bg-red-50 p-3 text-xs text-red-800"
                >
                  <XCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{parseError}</span>
                </div>
              ) : !result ? (
                <p className="mt-3 text-xs leading-relaxed text-slate-500">
                  Выберите готовый пример или вставьте JSON, затем нажмите «Проверить JSON».
                  Валидатор проверяет как обязательные правила M0.2 (ошибки), так и дополнительные замечания аудита M0.2.1 (предупреждения).
                </p>
              ) : (
                <div className="mt-4 space-y-4">
                  <div
                    className={`flex items-start gap-2.5 rounded-md border p-3.5 text-sm ${
                      !result.valid
                        ? 'border-red-200 bg-red-50 text-red-900'
                        : !result.strictPassed
                          ? 'border-amber-200 bg-amber-50 text-amber-950'
                          : 'border-emerald-200 bg-emerald-50 text-emerald-900'
                    }`}
                  >
                    {!result.valid ? (
                      <XCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                    ) : !result.strictPassed ? (
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                    ) : (
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                    )}
                    <div>
                      <p className="font-semibold">
                        {!result.valid
                          ? 'Не прошёл проверку M0.2 (найдены ошибки)'
                          : !result.strictPassed
                            ? 'Прошёл базовую схему, но есть предупреждения M0.2.1'
                            : 'Успешно: ошибок и предупреждений не найдено'}
                      </p>
                      <p className="mt-0.5 text-xs opacity-90">
                        Замечаний: {result.issues.length} · Проверок: {result.checkedRules.join(', ')}
                      </p>
                    </div>
                  </div>

                  {result.issues.length > 0 && (
                    <div className="divide-y divide-slate-200 rounded-md border border-slate-200">
                      {result.issues.map((issue, idx) => (
                        <div key={idx} className="p-3 text-xs">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`font-semibold ${
                                issue.severity === 'error' ? 'text-red-700' : 'text-amber-700'
                              }`}
                            >
                              {issue.severity === 'error' ? 'Ошибка' : 'Предупреждение M0.2.1'}
                            </span>
                            <span className="text-slate-300">·</span>
                            <span className="font-mono text-slate-600">Уровень {issue.level}</span>
                            <span className="text-slate-300">·</span>
                            <span className="font-mono text-slate-900">{issue.code}</span>
                          </div>
                          <p className="mt-1 font-mono text-[11px] text-slate-500">{issue.path}</p>
                          <p className="mt-1 text-slate-700">{issue.message}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
