import { useMemo, useState } from 'react';
import { BACKLOG_ITEMS, SOURCE_MATERIALS } from '../lib/projectData';
import type { BacklogItem } from '../types/factory';

type BacklogTab = 'backlog' | 'inventory';

export function BacklogView() {
  const [tab, setTab] = useState<BacklogTab>('backlog');
  const [stageFilter, setStageFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | BacklogItem['status']>('all');
  const [materialFilter, setMaterialFilter] = useState<'all' | 'Получен' | 'Отсутствует'>('all');

  const stages = useMemo(
    () => Array.from(new Set(BACKLOG_ITEMS.map((item) => item.stage))),
    [],
  );

  const filteredBacklog = useMemo(
    () =>
      BACKLOG_ITEMS.filter((item) => {
        if (stageFilter !== 'all' && item.stage !== stageFilter) return false;
        if (statusFilter !== 'all' && item.status !== statusFilter) return false;
        return true;
      }),
    [stageFilter, statusFilter],
  );

  const filteredMaterials = useMemo(
    () =>
      materialFilter === 'all'
        ? SOURCE_MATERIALS
        : SOURCE_MATERIALS.filter((m) => m.status === materialFilter),
    [materialFilter],
  );

  const doneCount = BACKLOG_ITEMS.filter((b) => b.status === 'Реализовано').length;
  const receivedCount = SOURCE_MATERIALS.filter((m) => m.status === 'Получен').length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-5 md:flex-row md:items-end">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Бэклог и инвентаризация
          </h1>
          <p className="mt-1.5 text-sm text-slate-600">
            Разделение реализованных, запланированных и предложенных задач · Реализовано {doneCount} из {BACKLOG_ITEMS.length} · Получено материалов {receivedCount} из {SOURCE_MATERIALS.length}.
          </p>
        </div>

        <div className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-slate-200/70 p-1">
          <button
            type="button"
            onClick={() => setTab('backlog')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              tab === 'backlog'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Бэклог ({BACKLOG_ITEMS.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('inventory')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              tab === 'inventory'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Исходные материалы ({SOURCE_MATERIALS.length})
          </button>
        </div>
      </div>

      {tab === 'backlog' ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
              <span>Этап:</span>
              <select
                value={stageFilter}
                onChange={(e) => setStageFilter(e.target.value)}
                className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900"
              >
                <option value="all">Все этапы</option>
                {stages.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </label>

            <div className="flex flex-wrap items-center gap-1.5">
              {(['all', 'Реализовано', 'Запланировано', 'Предложено'] as const).map((status) => (
                <button
                  key={status}
                  type="button"
                  onClick={() => setStatusFilter(status)}
                  className={`rounded-md border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    statusFilter === status
                      ? 'border-slate-900 bg-slate-900 text-white'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {status === 'all' ? 'Все статусы' : status}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
            <table className="w-full border-collapse text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="w-24 border-b border-slate-200 px-4 py-3">ID</th>
                  <th className="w-28 border-b border-slate-200 px-4 py-3">Этап</th>
                  <th className="border-b border-slate-200 px-4 py-3">Задача</th>
                  <th className="border-b border-slate-200 px-4 py-3">Ожидаемый результат</th>
                  <th className="w-36 border-b border-slate-200 px-4 py-3">Статус</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredBacklog.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-xs text-slate-500">
                      Нет задач по выбранному фильтру.
                    </td>
                  </tr>
                ) : (
                  filteredBacklog.map((item) => (
                    <tr key={item.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 align-top font-mono text-xs font-semibold text-slate-900 whitespace-nowrap">
                        {item.id}
                      </td>
                      <td className="px-4 py-3 align-top font-mono text-xs text-slate-600 whitespace-nowrap">
                        {item.stage}
                      </td>
                      <td className="px-4 py-3 align-top">
                        <p className="text-xs font-medium text-slate-900">{item.title}</p>
                        <p className="mt-1 text-[11px] text-slate-500">
                          Зависимости: {item.dependencies} · Приёмка: {item.acceptanceCriteria}
                        </p>
                      </td>
                      <td className="px-4 py-3 align-top text-xs text-slate-600">
                        {item.expectedResult}
                      </td>
                      <td className="px-4 py-3 align-top text-xs font-medium whitespace-nowrap">
                        <span
                          className={
                            item.status === 'Реализовано'
                              ? 'text-emerald-700'
                              : item.status === 'Предложено'
                                ? 'text-amber-700'
                                : 'text-slate-600'
                          }
                        >
                          {item.status}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-1.5">
            {(['all', 'Получен', 'Отсутствует'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setMaterialFilter(st)}
                className={`rounded-md border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  materialFilter === st
                    ? 'border-slate-900 bg-slate-900 text-white'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                {st === 'all' ? 'Все материалы' : st}
              </button>
            ))}
          </div>

          <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
            <table className="w-full border-collapse text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="border-b border-slate-200 px-4 py-3">Материал</th>
                  <th className="w-40 border-b border-slate-200 px-4 py-3">Категория</th>
                  <th className="w-28 border-b border-slate-200 px-4 py-3">Статус</th>
                  <th className="border-b border-slate-200 px-4 py-3">Примечание</th>
                  <th className="border-b border-slate-200 px-4 py-3">Роль / место</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredMaterials.map((item, idx) => (
                  <tr key={idx} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 align-top">
                      <p className="font-mono text-xs font-medium text-slate-900">
                        {item.logicalName}
                      </p>
                      {item.name !== '—' && (
                        <p className="mt-0.5 font-mono text-[11px] text-slate-400">{item.name}</p>
                      )}
                    </td>
                    <td className="px-4 py-3 align-top text-xs text-slate-600">{item.category}</td>
                    <td className="px-4 py-3 align-top text-xs font-medium whitespace-nowrap">
                      <span
                        className={
                          item.status === 'Получен' ? 'text-emerald-700' : 'text-red-700'
                        }
                      >
                        {item.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 align-top text-xs text-slate-600">
                      {item.versionOrNote}
                    </td>
                    <td className="px-4 py-3 align-top font-mono text-[11px] text-slate-600">
                      {item.applicability}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
