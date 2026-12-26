import { useEffect, useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import type { DocFileDetail, DocFileSummary } from '../types/factory';
import { MarkdownViewer } from './MarkdownViewer';

export function DocsView() {
  const [docs, setDocs] = useState<DocFileSummary[]>([]);
  const [query, setQuery] = useState('');
  const [selectedSlug, setSelectedSlug] = useState<string>('00_PROJECT/PROJECT_OVERVIEW.md');
  const [detail, setDetail] = useState<DocFileDetail | null>(null);
  const [loadingList, setLoadingList] = useState(true);
  const [loadingDoc, setLoadingDoc] = useState(false);

  useEffect(() => {
    let active = true;
    async function loadList() {
      setLoadingList(true);
      try {
        const res = await fetch('/api/docs');
        const data = (await res.json()) as { docs: DocFileSummary[] };
        if (!active) return;
        const list = data.docs ?? [];
        setDocs(list);
        if (list.length > 0 && !list.some((d) => d.slug === selectedSlug)) {
          setSelectedSlug(list[0].slug);
        }
      } finally {
        if (active) setLoadingList(false);
      }
    }
    void loadList();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!selectedSlug) return;
    let active = true;
    async function loadContent() {
      setLoadingDoc(true);
      try {
        const res = await fetch(`/api/docs/content?slug=${encodeURIComponent(selectedSlug)}`);
        if (!res.ok) return;
        const data = (await res.json()) as { doc: DocFileDetail };
        if (active) {
          setDetail(data.doc);
        }
      } finally {
        if (active) setLoadingDoc(false);
      }
    }
    void loadContent();
    return () => {
      active = false;
    };
  }, [selectedSlug]);

  const grouped = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = q
      ? docs.filter(
          (d) =>
            d.title.toLowerCase().includes(q) ||
            d.fileName.toLowerCase().includes(q) ||
            d.section.toLowerCase().includes(q),
        )
      : docs;

    const groups = new Map<string, DocFileSummary[]>();
    for (const item of filtered) {
      const existing = groups.get(item.section) ?? [];
      existing.push(item);
      groups.set(item.section, existing);
    }
    return Array.from(groups.entries());
  }, [docs, query]);

  return (
    <div className="space-y-6">
      <div className="border-b border-slate-200 pb-5">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Документация docs/</h1>
        <p className="mt-1.5 text-sm text-slate-600">
          Единый комплект проектных документов на русском языке ({docs.length} файлов), загружаемых напрямую с диска.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <aside className="space-y-4 lg:col-span-4 xl:col-span-3">
          <div className="relative">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Поиск документа..."
              aria-label="Поиск документа"
              className="w-full rounded-lg border border-slate-200 bg-white py-2 pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-400 focus:outline-none"
            />
          </div>

          <div className="max-h-[640px] space-y-5 overflow-y-auto rounded-lg border border-slate-200 bg-white p-4">
            {loadingList ? (
              <p className="text-xs text-slate-500">Загрузка списка документов...</p>
            ) : grouped.length === 0 ? (
              <p className="text-xs text-slate-500">Документы не найдены.</p>
            ) : (
              grouped.map(([section, items]) => (
                <div key={section}>
                  <p className="mb-1.5 font-mono text-[11px] font-semibold text-slate-500">
                    {section}
                  </p>
                  <ul className="space-y-0.5">
                    {items.map((item) => {
                      const active = item.slug === selectedSlug;
                      return (
                        <li key={item.slug}>
                          <button
                            type="button"
                            onClick={() => setSelectedSlug(item.slug)}
                            className={`w-full rounded-md px-2.5 py-1.5 text-left text-xs transition-colors ${
                              active
                                ? 'bg-slate-900 font-medium text-white'
                                : 'text-slate-700 hover:bg-slate-100'
                            }`}
                          >
                            <span className="block truncate">{item.title}</span>
                            <span
                              className={`block truncate font-mono text-[10px] ${
                                active ? 'text-slate-300' : 'text-slate-400'
                              }`}
                            >
                              {item.fileName}
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))
            )}
          </div>
        </aside>

        <article className="min-w-0 rounded-lg border border-slate-200 bg-white p-6 lg:col-span-8 xl:col-span-9">
          {loadingDoc ? (
            <p className="text-sm text-slate-500">Загрузка документа...</p>
          ) : detail ? (
            <>
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3 text-xs text-slate-500">
                <span className="font-mono">{detail.path}</span>
                <span className="font-mono tabular-nums">{detail.sizeBytes} Б</span>
              </div>
              <MarkdownViewer content={detail.content} />
            </>
          ) : (
            <p className="text-sm text-slate-500">Выберите документ из списка слева.</p>
          )}
        </article>
      </div>
    </div>
  );
}
