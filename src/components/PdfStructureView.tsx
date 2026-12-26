import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Download,
  Image as ImageIcon,
  Layers,
  Play,
  ScanText,
} from 'lucide-react';
import type { PdfDocumentRecord } from '../types/factory';
import type {
  DetectedElementKind,
  ExtractionCapabilities,
  ExtractionDocument,
  ExtractionResultListItem,
  VerificationStatus,
} from '../types/extraction';

interface PdfStructureViewProps {
  uploadedFiles: PdfDocumentRecord[];
  devModeEnabled: boolean;
}

type InspectorTab = 'blocks' | 'images' | 'bookpackage';
type BpPreviewTab = 'manifest' | 'toc' | 'nodes' | 'relations';

const KIND_LABELS: Record<DetectedElementKind, string> = {
  heading: 'Заголовок (кандидат)',
  paragraph: 'Абзац',
  list_item: 'Элемент списка',
  numbered_item: 'Нумерованный пункт',
  table_row: 'Строка таблицы',
  caption: 'Подпись',
  formula: 'Формула',
  header_footer: 'Колонтитул',
  image: 'Изображение',
};

const STATUS_LABELS: Record<VerificationStatus, string> = {
  verified: 'verified',
  unverified: 'unverified',
  ambiguous: 'ambiguous',
};

const KIND_STYLES: Record<DetectedElementKind, { stroke: string; fill: string; text: string }> = {
  heading: { stroke: '#1d4ed8', fill: 'rgba(29, 78, 216, 0.12)', text: 'text-blue-800' },
  paragraph: { stroke: '#334155', fill: 'rgba(51, 65, 85, 0.06)', text: 'text-slate-700' },
  list_item: { stroke: '#0f766e', fill: 'rgba(15, 118, 110, 0.10)', text: 'text-teal-800' },
  numbered_item: { stroke: '#0369a1', fill: 'rgba(3, 105, 161, 0.10)', text: 'text-sky-800' },
  table_row: { stroke: '#b45309', fill: 'rgba(180, 83, 9, 0.10)', text: 'text-amber-800' },
  caption: { stroke: '#0f766e', fill: 'rgba(13, 148, 136, 0.12)', text: 'text-teal-800' },
  formula: { stroke: '#6d28d9', fill: 'rgba(109, 40, 217, 0.12)', text: 'text-violet-800' },
  header_footer: { stroke: '#94a3b8', fill: 'rgba(148, 163, 184, 0.08)', text: 'text-slate-500' },
  image: { stroke: '#047857', fill: 'rgba(4, 120, 87, 0.12)', text: 'text-emerald-800' },
};

function formatBBox(bbox: [number, number, number, number]): string {
  return `[${bbox.map((v) => v.toFixed(v <= 1 && bbox[2] <= 1 && bbox[3] <= 1 ? 3 : 1)).join(', ')}]`;
}

export function PdfStructureView({ uploadedFiles, devModeEnabled }: PdfStructureViewProps) {
  const [capabilities, setCapabilities] = useState<ExtractionCapabilities | null>(null);
  const [savedResults, setSavedResults] = useState<ExtractionResultListItem[]>([]);
  const [selectedFileId, setSelectedFileId] = useState<string>(uploadedFiles[0]?.id ?? '');
  const [activeDoc, setActiveDoc] = useState<ExtractionDocument | null>(null);
  const [pageIndex, setPageIndex] = useState(0);
  const [selectedObjectId, setSelectedObjectId] = useState<string | null>(null);

  const [showTextBoxes, setShowTextBoxes] = useState(true);
  const [showImageBoxes, setShowImageBoxes] = useState(true);
  const [showOrderLabels, setShowOrderLabels] = useState(true);

  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('blocks');
  const [bpTab, setBpTab] = useState<BpPreviewTab>('manifest');
  const [analyzing, setAnalyzing] = useState(false);
  const [loadingDoc, setLoadingDoc] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!selectedFileId && uploadedFiles.length > 0) {
      setSelectedFileId(uploadedFiles[0].id);
    }
  }, [uploadedFiles, selectedFileId]);

  useEffect(() => {
    let mounted = true;
    void (async () => {
      try {
        const [capRes, listRes] = await Promise.all([
          fetch('/api/extraction/capabilities'),
          fetch('/api/extraction/results'),
        ]);
        if (mounted && capRes.ok) {
          setCapabilities((await capRes.json()) as ExtractionCapabilities);
        }
        if (mounted && listRes.ok) {
          const data = (await listRes.json()) as { results?: ExtractionResultListItem[] };
          const items = data.results ?? [];
          setSavedResults(items);
          if (items.length > 0 && !activeDoc) {
            void loadResultByBookId(items[0].book_id);
          }
        }
      } catch {
        // Handled cleanly via empty state
      }
    })();
    return () => {
      mounted = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function refreshResultsList() {
    try {
      const res = await fetch('/api/extraction/results');
      if (!res.ok) return;
      const data = (await res.json()) as { results?: ExtractionResultListItem[] };
      setSavedResults(data.results ?? []);
    } catch {
      // Ignore refresh errors
    }
  }

  async function loadResultByBookId(bookId: string) {
    setError(null);
    setLoadingDoc(true);
    try {
      const res = await fetch(`/api/extraction/results/${encodeURIComponent(bookId)}`);
      if (!res.ok) {
        setError('Не удалось загрузить результат извлечения.');
        return;
      }
      const doc = (await res.json()) as ExtractionDocument;
      setActiveDoc(doc);
      setPageIndex(0);
      setSelectedObjectId(doc.pages[0]?.text_blocks[0]?.block_id ?? null);
    } catch {
      setError('Сетевая ошибка при загрузке результата анализа.');
    } finally {
      setLoadingDoc(false);
    }
  }

  async function handleAnalyzeUploaded() {
    if (!selectedFileId) return;
    setError(null);
    setAnalyzing(true);
    try {
      const res = await fetch(`/api/extraction/analyze/${encodeURIComponent(selectedFileId)}`, {
        method: 'POST',
      });
      const data = (await res.json()) as { result?: ExtractionDocument; error?: string };
      if (!res.ok || !data.result) {
        setError(data.error ?? 'Ошибка анализа PDF.');
        return;
      }
      setActiveDoc(data.result);
      setPageIndex(0);
      setSelectedObjectId(data.result.pages[0]?.text_blocks[0]?.block_id ?? null);
      await refreshResultsList();
    } catch {
      setError('Сетевая ошибка при запуске анализа PDF.');
    } finally {
      setAnalyzing(false);
    }
  }

  async function handleAnalyzeFixture() {
    setError(null);
    setAnalyzing(true);
    try {
      const res = await fetch('/api/extraction/analyze-fixture', { method: 'POST' });
      const data = (await res.json()) as { result?: ExtractionDocument; error?: string };
      if (!res.ok || !data.result) {
        setError(data.error ?? 'Ошибка анализа эталонного PDF.');
        return;
      }
      setActiveDoc(data.result);
      setPageIndex(0);
      setSelectedObjectId(data.result.pages[0]?.text_blocks[0]?.block_id ?? null);
      await refreshResultsList();
    } catch {
      setError('Сетевая ошибка при анализе эталонного PDF.');
    } finally {
      setAnalyzing(false);
    }
  }

  const currentPage = activeDoc?.pages[pageIndex] ?? null;

  const bpPreviewJson = useMemo(() => {
    if (!activeDoc) return '';
    const bp = activeDoc.bookpackage_preview;
    if (bpTab === 'manifest') return JSON.stringify(bp.manifest, null, 2);
    if (bpTab === 'toc') return JSON.stringify(bp.toc, null, 2);
    if (bpTab === 'relations') return JSON.stringify(bp.relations, null, 2);
    return JSON.stringify(bp.nodes.slice(0, 12), null, 2);
  }, [activeDoc, bpTab]);

  return (
    <div className="space-y-6">
      <div className="border-b border-slate-200 pb-5">
        <p className="text-xs font-medium text-slate-500">M1.1 · PDF Structural Extraction</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">Структура PDF</h1>
        <p className="mt-1.5 max-w-3xl text-sm text-slate-600">
          Реальное извлечение страниц, текстовых блоков, шрифтов, координат{' '}
          <span className="font-mono text-[13px] text-slate-900">bbox</span>, встроенных изображений и технически проверяемых якорей (<span className="font-mono text-[13px] text-slate-900">page_anchor</span>, <span className="font-mono text-[13px] text-slate-900">region_anchor</span>, <span className="font-mono text-[13px] text-slate-900">text_anchor</span>).
        </p>
      </div>

      {/* Engine honesty notice */}
      {capabilities && !capabilities.pymupdfAvailable && (
        <div className="flex items-start gap-3 rounded-lg border border-amber-200 bg-amber-50/70 p-4 text-xs text-amber-950">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
          <div className="space-y-1">
            <p className="font-semibold">
              Ограничение среды: PyMuPDF (fitz) недоступен в текущем контейнере
            </p>
            <p className="leading-relaxed text-amber-900">
              Активный движок: <span className="font-mono">pdfjs-dist {capabilities.pdfjsVersion}</span>
              {capabilities.ghostscriptAvailable
                ? ` + Ghostscript ${capabilities.ghostscriptVersion ?? ''} (рендеринг страниц PNG)`
                : ''}
              . Готовая реализация на PyMuPDF размещена в{' '}
              <span className="whitespace-nowrap font-mono">backend/app/pdf_extraction/</span> для локального запуска.{' '}
              Контракт <span className="font-mono">ocr_fallback</span> зарезервирован и не реализован.
            </p>
          </div>
        </div>
      )}

      {/* Control bar */}
      <section className="rounded-lg border border-slate-200 bg-white p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="grid flex-1 grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="extract-file-select" className="block text-xs font-medium text-slate-700">
                Загруженные книги (PDF Intake)
              </label>
              <div className="mt-1.5 flex gap-2">
                <select
                  id="extract-file-select"
                  value={selectedFileId}
                  onChange={(e) => setSelectedFileId(e.target.value)}
                  disabled={uploadedFiles.length === 0 || analyzing}
                  className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-slate-900 focus:outline-none disabled:bg-slate-50 disabled:text-slate-400"
                >
                  {uploadedFiles.length === 0 ? (
                    <option value="">Нет загруженных файлов</option>
                  ) : (
                    uploadedFiles.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.originalName} ({f.bookId})
                      </option>
                    ))
                  )}
                </select>
                <button
                  type="button"
                  disabled={!selectedFileId || analyzing}
                  onClick={() => void handleAnalyzeUploaded()}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
                >
                  <Play className="h-3.5 w-3.5" aria-hidden="true" />
                  {analyzing ? 'Анализ...' : 'Анализировать'}
                </button>
              </div>
            </div>

            <div>
              <label htmlFor="saved-results-select" className="block text-xs font-medium text-slate-700">
                Сохранённые результаты анализа
              </label>
              <select
                id="saved-results-select"
                value={activeDoc?.book_id ?? ''}
                onChange={(e) => {
                  if (e.target.value) void loadResultByBookId(e.target.value);
                }}
                disabled={savedResults.length === 0 || loadingDoc}
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-slate-900 focus:outline-none disabled:bg-slate-50 disabled:text-slate-400"
              >
                {savedResults.length === 0 ? (
                  <option value="">Ещё нет результатов извлечения</option>
                ) : (
                  savedResults.map((item) => (
                    <option key={item.book_id} value={item.book_id}>
                      {item.title || item.source_file_name} — {item.page_count} стр. ({item.text_block_count} бл.)
                    </option>
                  ))
                )}
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {devModeEnabled && (
              <button
                type="button"
                disabled={analyzing}
                onClick={() => void handleAnalyzeFixture()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-900 bg-white px-3.5 py-2 text-xs font-medium text-slate-900 transition-colors hover:bg-slate-900 hover:text-white disabled:opacity-50 whitespace-nowrap"
              >
                <Layers className="h-3.5 w-3.5" aria-hidden="true" />
                {analyzing ? 'Извлечение...' : 'Разобрать эталон (24 стр.)'}
              </button>
            )}
            {activeDoc && (
              <a
                href={`/api/extraction/results/${encodeURIComponent(activeDoc.book_id)}/download`}
                download={`${activeDoc.book_id}_extraction_result.json`}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                Скачать JSON
              </a>
            )}
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="mt-4 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-800"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}
      </section>

      {loadingDoc ? (
        <div className="rounded-lg border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
          Загрузка структуры документа...
        </div>
      ) : !activeDoc ? (
        <div className="rounded-lg border border-slate-200 bg-white p-10 text-center">
          <ScanText className="mx-auto h-8 w-8 text-slate-300" aria-hidden="true" />
          <h2 className="mt-3 text-sm font-semibold text-slate-900">Нет открытого результата извлечения</h2>
          <p className="mt-1 text-xs text-slate-500">
            Выберите загруженный PDF или нажмите «Разобрать эталон (24 стр.)», чтобы выполнить реальный разбор структуры и построить наложение bounding boxes.
          </p>
        </div>
      ) : (
        <>
          {/* Summary metrics */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-lg border border-slate-200 bg-white p-4">
              <p className="text-xs font-medium text-slate-500">Обработано страниц</p>
              <p className="mt-1.5 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                {activeDoc.summary.page_count}
              </p>
              <p className="mt-1 text-xs text-slate-600">
                С текстом: {activeDoc.summary.pages_with_text} · Пустых: {activeDoc.summary.empty_pages}
              </p>
            </div>
            <div className="rounded-lg border border-slate-200 bg-white p-4">
              <p className="text-xs font-medium text-slate-500">Текстовые блоки</p>
              <p className="mt-1.5 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                {activeDoc.summary.text_block_count}
              </p>
              <p className="mt-1 text-xs text-slate-600">
                Заголовки (канд.): {activeDoc.summary.kind_counts.heading} · Формулы: {activeDoc.summary.kind_counts.formula}
              </p>
            </div>
            <div className="rounded-lg border border-slate-200 bg-white p-4">
              <p className="text-xs font-medium text-slate-500">Изображения XObject</p>
              <p className="mt-1.5 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                {activeDoc.summary.image_count}
              </p>
              <p className="mt-1 text-xs text-slate-600">
                Сохранено PNG: {activeDoc.summary.extracted_image_files} · Рендер стр.: {activeDoc.summary.preview_pages_rendered}
              </p>
            </div>
            <div className="rounded-lg border border-slate-200 bg-white p-4">
              <p className="text-xs font-medium text-slate-500">Проверка якорей</p>
              <p className="mt-1.5 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                {activeDoc.summary.anchors_passed} / {activeDoc.summary.anchors_checked}
              </p>
              <p className="mt-1 text-xs text-slate-600">
                Вне границ: {activeDoc.summary.bbox_out_of_bounds_count} · Ошибки схем: {activeDoc.bookpackage_preview.schema_validation.error_count}
              </p>
            </div>
          </div>

          {/* Document passport bar */}
          <div className="flex flex-col justify-between gap-2 rounded-lg border border-slate-200 bg-white px-5 py-3 text-xs text-slate-600 md:flex-row md:items-center">
            <div className="min-w-0">
              <span className="font-semibold text-slate-900">
                {activeDoc.metadata.title || activeDoc.source_file_name}
              </span>
              <span className="mx-2 text-slate-300">·</span>
              <span className="font-mono">{activeDoc.book_id}</span>
              <span className="mx-2 text-slate-300">·</span>
              <span className="font-mono">{activeDoc.engine_version}</span>
            </div>
            <div className="truncate font-mono text-[11px] text-slate-500">
              SHA-256: {activeDoc.source_sha256}
            </div>
          </div>

          {/* Page viewer + Inspector */}
          {currentPage && (
            <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
              {/* Left: Page render + SVG bbox overlay */}
              <div className="space-y-3 xl:col-span-7">
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-4 py-3">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      aria-label="Предыдущая страница"
                      disabled={pageIndex === 0}
                      onClick={() => {
                        const next = Math.max(0, pageIndex - 1);
                        setPageIndex(next);
                        setSelectedObjectId(activeDoc.pages[next]?.text_blocks[0]?.block_id ?? null);
                      }}
                      className="rounded border border-slate-300 bg-white p-1.5 text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                    >
                      <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                    </button>
                    <select
                      aria-label="Выбрать страницу"
                      value={pageIndex}
                      onChange={(e) => {
                        const next = Number(e.target.value);
                        setPageIndex(next);
                        setSelectedObjectId(activeDoc.pages[next]?.text_blocks[0]?.block_id ?? null);
                      }}
                      className="rounded border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900"
                    >
                      {activeDoc.pages.map((p) => (
                        <option key={p.page_index} value={p.page_index}>
                          Стр. {p.page_index + 1} / {activeDoc.page_count} ({p.text_blocks.length} бл. · {p.images.length} изобр.)
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      aria-label="Следующая страница"
                      disabled={pageIndex >= activeDoc.page_count - 1}
                      onClick={() => {
                        const next = Math.min(activeDoc.page_count - 1, pageIndex + 1);
                        setPageIndex(next);
                        setSelectedObjectId(activeDoc.pages[next]?.text_blocks[0]?.block_id ?? null);
                      }}
                      className="rounded border border-slate-300 bg-white p-1.5 text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                    >
                      <ChevronRight className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 text-xs text-slate-700">
                    <label className="inline-flex cursor-pointer items-center gap-1.5">
                      <input
                        type="checkbox"
                        checked={showTextBoxes}
                        onChange={(e) => setShowTextBoxes(e.target.checked)}
                        className="accent-slate-900"
                      />
                      Текст ({currentPage.text_blocks.length})
                    </label>
                    <label className="inline-flex cursor-pointer items-center gap-1.5">
                      <input
                        type="checkbox"
                        checked={showImageBoxes}
                        onChange={(e) => setShowImageBoxes(e.target.checked)}
                        className="accent-slate-900"
                      />
                      Изображения ({currentPage.images.length})
                    </label>
                    <label className="inline-flex cursor-pointer items-center gap-1.5">
                      <input
                        type="checkbox"
                        checked={showOrderLabels}
                        onChange={(e) => setShowOrderLabels(e.target.checked)}
                        className="accent-slate-900"
                      />
                      Порядок
                    </label>
                  </div>
                </div>

                {/* Actual rendered page + SVG overlay */}
                <div className="rounded-lg border border-slate-200 bg-slate-100 p-3">
                  <div
                    className="relative mx-auto w-full overflow-hidden rounded border border-slate-300 bg-white shadow-sm"
                    style={{
                      aspectRatio: `${currentPage.page_width} / ${currentPage.page_height}`,
                    }}
                  >
                    {currentPage.preview_image_path && (
                      <img
                        src={`/api/extraction/results/${encodeURIComponent(activeDoc.book_id)}/pages/${currentPage.page_index}/preview`}
                        alt={`Страница ${currentPage.page_index + 1} исходного PDF`}
                        className="absolute inset-0 h-full w-full select-none object-contain"
                      />
                    )}
                    <svg
                      viewBox={`0 0 ${currentPage.page_width} ${currentPage.page_height}`}
                      className="absolute inset-0 h-full w-full"
                      role="img"
                      aria-label={`Слой bounding boxes для страницы ${currentPage.page_index + 1}`}
                    >
                      {showImageBoxes &&
                        currentPage.images.map((img) => {
                          const [x0, y0, x1, y1] = img.bbox;
                          const isSelected = selectedObjectId === img.image_id;
                          return (
                            <g
                              key={img.image_id}
                              onClick={() => {
                                setSelectedObjectId(img.image_id);
                                setInspectorTab('images');
                              }}
                              className="cursor-pointer"
                            >
                              <rect
                                x={x0}
                                y={y0}
                                width={Math.max(1, x1 - x0)}
                                height={Math.max(1, y1 - y0)}
                                fill={isSelected ? 'rgba(4, 120, 87, 0.25)' : KIND_STYLES.image.fill}
                                stroke={KIND_STYLES.image.stroke}
                                strokeWidth={isSelected ? 2.4 : 1.2}
                              />
                              {showOrderLabels && (
                                <text
                                  x={x0 + 4}
                                  y={Math.max(12, y0 + 12)}
                                  fontSize="9"
                                  fontWeight="700"
                                  fill="#065f46"
                                >
                                  {img.image_id}
                                </text>
                              )}
                            </g>
                          );
                        })}

                      {showTextBoxes &&
                        currentPage.text_blocks.map((block) => {
                          const [x0, y0, x1, y1] = block.bbox;
                          const style = KIND_STYLES[block.detected_kind];
                          const isSelected = selectedObjectId === block.block_id;
                          return (
                            <g
                              key={block.block_id}
                              onClick={() => {
                                setSelectedObjectId(block.block_id);
                                setInspectorTab('blocks');
                              }}
                              className="cursor-pointer"
                            >
                              <rect
                                x={x0}
                                y={y0}
                                width={Math.max(1, x1 - x0)}
                                height={Math.max(1, y1 - y0)}
                                fill={isSelected ? 'rgba(15, 23, 42, 0.16)' : style.fill}
                                stroke={isSelected ? '#0f172a' : style.stroke}
                                strokeWidth={isSelected ? 2.2 : 0.9}
                              />
                              {showOrderLabels && (
                                <text
                                  x={Math.max(2, x0)}
                                  y={Math.max(9, y0 - 2)}
                                  fontSize="7.5"
                                  fontWeight="600"
                                  fill={isSelected ? '#0f172a' : style.stroke}
                                >
                                  #{block.reading_order}
                                </text>
                              )}
                            </g>
                          );
                        })}
                    </svg>
                  </div>
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2 px-1 text-[11px] text-slate-600">
                    <span className="font-mono tabular-nums">
                      Размер: {currentPage.page_width} × {currentPage.page_height} pt · Поворот: {currentPage.rotation}°
                    </span>
                    <div className="flex flex-wrap gap-x-3 gap-y-1">
                      <span className="text-blue-800">■ Заголовок</span>
                      <span className="text-amber-800">■ Таблица</span>
                      <span className="text-violet-800">■ Формула</span>
                      <span className="text-teal-800">■ Подпись</span>
                      <span className="text-emerald-800">■ Изображение</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Right: Inspector tabs */}
              <div className="flex flex-col rounded-lg border border-slate-200 bg-white xl:col-span-5">
                <div className="flex border-b border-slate-200">
                  <button
                    type="button"
                    onClick={() => setInspectorTab('blocks')}
                    className={`flex-1 px-3 py-3 text-xs font-medium transition-colors ${
                      inspectorTab === 'blocks'
                        ? 'border-b-2 border-slate-900 text-slate-900'
                        : 'text-slate-500 hover:text-slate-900'
                    }`}
                  >
                    Блоки ({currentPage.text_blocks.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setInspectorTab('images')}
                    className={`flex-1 px-3 py-3 text-xs font-medium transition-colors ${
                      inspectorTab === 'images'
                        ? 'border-b-2 border-slate-900 text-slate-900'
                        : 'text-slate-500 hover:text-slate-900'
                    }`}
                  >
                    Изображения ({currentPage.images.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setInspectorTab('bookpackage')}
                    className={`flex-1 px-3 py-3 text-xs font-medium transition-colors ${
                      inspectorTab === 'bookpackage'
                        ? 'border-b-2 border-slate-900 text-slate-900'
                        : 'text-slate-500 hover:text-slate-900'
                    }`}
                  >
                    BookPackage
                  </button>
                </div>

                <div className="max-h-[760px] flex-1 overflow-y-auto p-4">
                  {inspectorTab === 'blocks' && (
                    <div className="space-y-3">
                      {currentPage.text_blocks.length === 0 ? (
                        <p className="py-8 text-center text-xs text-slate-500">
                          На этой странице нет текстовых блоков (пустая страница или скан без текстового слоя).
                        </p>
                      ) : (
                        currentPage.text_blocks.map((block) => {
                          const selected = selectedObjectId === block.block_id;
                          return (
                            <div
                              key={block.block_id}
                              onClick={() => setSelectedObjectId(block.block_id)}
                              className={`cursor-pointer rounded-lg border p-3 text-xs transition-colors ${
                                selected
                                  ? 'border-slate-900 bg-slate-50'
                                  : 'border-slate-200 bg-white hover:border-slate-300'
                              }`}
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className={`font-semibold ${KIND_STYLES[block.detected_kind].text}`}>
                                  #{block.reading_order} · {KIND_LABELS[block.detected_kind]}
                                </span>
                                <span className="font-mono text-[11px] text-slate-500">
                                  {STATUS_LABELS[block.verification_status]} · {block.language.code}
                                </span>
                              </div>
                              <p className="mt-2 whitespace-pre-wrap break-words text-[12px] leading-relaxed text-slate-900">
                                {block.text}
                              </p>
                              <dl className="mt-2.5 grid grid-cols-1 gap-1 border-t border-slate-100 pt-2 font-mono text-[10px] text-slate-500">
                                <div>
                                  bbox (pt): {formatBBox(block.bbox)} · norm: {formatBBox(block.normalized_bbox)}
                                </div>
                                <div>
                                  шрифт: {block.font_information.name}, {block.font_information.size} pt
                                  {block.font_information.is_bold ? ', bold' : ''} · якоря: {block.anchor_check}
                                </div>
                                <div className="font-sans text-[11px] text-slate-600">
                                  {block.classification_reason}
                                </div>
                              </dl>
                            </div>
                          );
                        })
                      )}
                    </div>
                  )}

                  {inspectorTab === 'images' && (
                    <div className="space-y-4">
                      {currentPage.images.length === 0 ? (
                        <div className="py-10 text-center text-xs text-slate-500">
                          <ImageIcon className="mx-auto h-6 w-6 text-slate-300" aria-hidden="true" />
                          <p className="mt-2">На странице {currentPage.page_index + 1} нет встроенных растровых изображений XObject.</p>
                        </div>
                      ) : (
                        currentPage.images.map((img) => {
                          const selected = selectedObjectId === img.image_id;
                          const assetName = img.extracted_asset_path?.split('/').pop();
                          return (
                            <div
                              key={img.image_id}
                              onClick={() => setSelectedObjectId(img.image_id)}
                              className={`cursor-pointer rounded-lg border p-3 text-xs ${
                                selected ? 'border-emerald-700 bg-emerald-50/40' : 'border-slate-200 bg-white'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-mono font-semibold text-emerald-900">{img.image_id}</span>
                                <span className="font-mono text-[11px] text-slate-500">
                                  {img.width}×{img.height} px · {img.format} · {img.verification_status}
                                </span>
                              </div>
                              {assetName && (
                                <div className="mt-2 overflow-hidden rounded border border-slate-200 bg-slate-50 p-1">
                                  <img
                                    src={`/api/extraction/results/${encodeURIComponent(activeDoc.book_id)}/assets/${encodeURIComponent(assetName)}`}
                                    alt={img.caption_hint || img.image_id}
                                    className="mx-auto max-h-48 w-auto object-contain"
                                  />
                                </div>
                              )}
                              <dl className="mt-2 space-y-1 font-mono text-[10px] text-slate-600">
                                <div>bbox (pt): {formatBBox(img.bbox)}</div>
                                <div>norm: {formatBBox(img.normalized_bbox)}</div>
                                <div>anchor_check: {img.anchor_check}</div>
                                {img.sha256 && <div className="truncate">sha256: {img.sha256}</div>}
                              </dl>
                              {img.caption_hint && (
                                <p className="mt-2 border-t border-slate-100 pt-2 text-[11px] text-slate-700">
                                  Подпись рядом: {img.caption_hint}
                                </p>
                              )}
                            </div>
                          );
                        })
                      )}
                    </div>
                  )}

                  {inspectorTab === 'bookpackage' && (
                    <div className="space-y-3">
                      <p className="text-xs leading-relaxed text-slate-600">
                        {activeDoc.bookpackage_preview.mapping_note}
                      </p>
                      <div className="flex flex-wrap gap-1.5 border-b border-slate-200 pb-2 text-xs">
                        {(['manifest', 'toc', 'nodes', 'relations'] as BpPreviewTab[]).map((tab) => (
                          <button
                            key={tab}
                            type="button"
                            onClick={() => setBpTab(tab)}
                            className={`rounded px-2.5 py-1 font-mono ${
                              bpTab === tab
                                ? 'bg-slate-900 text-white'
                                : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                            }`}
                          >
                            {tab}.json
                          </button>
                        ))}
                      </div>
                      <p className="text-[11px] text-slate-500">
                        Валидация M0.2: manifest={String(activeDoc.bookpackage_preview.schema_validation.manifest_valid)} · toc={String(activeDoc.bookpackage_preview.schema_validation.toc_valid)} · nodes={String(activeDoc.bookpackage_preview.schema_validation.nodes_valid)} · relations={String(activeDoc.bookpackage_preview.schema_validation.relations_valid)} (ошибок: {activeDoc.bookpackage_preview.schema_validation.error_count})
                      </p>
                      <pre className="max-h-[480px] overflow-auto rounded-lg border border-slate-200 bg-slate-50 p-3 font-mono text-[10px] leading-relaxed text-slate-800">
                        {bpPreviewJson}
                      </pre>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
