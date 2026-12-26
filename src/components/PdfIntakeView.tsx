import { useEffect, useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import {
  AlertCircle,
  BookOpen,
  Check,
  Copy,
  Download,
  FileText,
  Lock,
  Send,
  Trash2,
  Upload,
} from 'lucide-react';
import type { PdfDocumentRecord, TestBookSummary } from '../types/factory';

interface PdfIntakeViewProps {
  files: PdfDocumentRecord[];
  loading: boolean;
  maxPdfSizeMb: number;
  testBookGeneratorEnabled: boolean;
  onUploaded: (doc: PdfDocumentRecord) => void;
  onDeleted: (id: string) => void;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} Б`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} КБ`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} МБ`;
}

function formatPageCountSource(source: PdfDocumentRecord['pageCountSource']): string {
  if (source === 'pages_tree_count') return 'Дерево страниц (/Pages /Count)';
  if (source === 'regex_estimate') return 'Оценка по объектам /Type /Page';
  return 'Не определено';
}

export function PdfIntakeView({
  files,
  loading,
  maxPdfSizeMb,
  testBookGeneratorEnabled,
  onUploaded,
  onDeleted,
}: PdfIntakeViewProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(files[0]?.id ?? null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const [testBook, setTestBook] = useState<TestBookSummary | null>(null);
  const [generatingTestBook, setGeneratingTestBook] = useState(false);
  const [sendingTestBook, setSendingTestBook] = useState(false);
  const [testBookError, setTestBookError] = useState<string | null>(null);

  const selectedDoc = files.find((f) => f.id === selectedId) ?? files[0] ?? null;

  useEffect(() => {
    if (!testBookGeneratorEnabled) return;
    let active = true;
    void (async () => {
      try {
        const res = await fetch('/api/dev/test-book');
        if (!res.ok) return;
        const data = (await res.json()) as { enabled?: boolean; book?: TestBookSummary | null };
        if (active && data.book) {
          setTestBook(data.book);
        }
      } catch {
        // Silent initial probe failure; user can click generate directly
      }
    })();
    return () => {
      active = false;
    };
  }, [testBookGeneratorEnabled]);

  async function handleGenerateTestBook() {
    setTestBookError(null);
    setError(null);
    setSuccessMsg(null);
    setGeneratingTestBook(true);
    try {
      const response = await fetch('/api/dev/test-book/generate', {
        method: 'POST',
      });
      const data = (await response.json()) as { book?: TestBookSummary; error?: string };
      if (!response.ok || !data.book) {
        setTestBookError(data.error ?? 'Не удалось создать тестовую PDF-книгу.');
        return;
      }
      setTestBook(data.book);
    } catch {
      setTestBookError('Сетевая ошибка при генерации тестовой PDF-книги.');
    } finally {
      setGeneratingTestBook(false);
    }
  }

  async function handleSendTestBookToIntake() {
    if (!testBook) return;
    setTestBookError(null);
    setSendingTestBook(true);
    try {
      // Download actual PDF bytes and send through the exact same user upload API
      const response = await fetch(testBook.downloadUrl, { cache: 'no-store' });
      if (!response.ok) {
        setTestBookError('Не удалось получить сгенерированный PDF для отправки.');
        return;
      }
      const blob = await response.blob();
      const file = new File([blob], testBook.fileName, { type: 'application/pdf' });
      await handleUploadFile(file);
    } catch {
      setTestBookError('Сетевая ошибка при передаче тестовой книги в PDF Intake.');
    } finally {
      setSendingTestBook(false);
    }
  }

  async function handleUploadFile(file: File) {
    setError(null);
    setSuccessMsg(null);

    if (!file.name.toLowerCase().endsWith('.pdf')) {
      setError('Допускаются только файлы с расширением .pdf.');
      return;
    }
    if (file.size === 0) {
      setError('Выбранный файл пуст.');
      return;
    }
    if (file.size > maxPdfSizeMb * 1024 * 1024) {
      setError(`Размер файла превышает лимит (${maxPdfSizeMb} МБ).`);
      return;
    }

    const formData = new FormData();
    formData.append('file', file);

    setUploading(true);
    try {
      const response = await fetch('/api/intake/upload', {
        method: 'POST',
        body: formData,
      });
      const data = (await response.json()) as {
        accepted?: boolean;
        document?: PdfDocumentRecord;
        error?: string;
      };
      if (!response.ok || !data.document) {
        setError(data.error ?? 'Файл не прошёл базовую проверку PDF.');
        return;
      }
      onUploaded(data.document);
      setSelectedId(data.document.id);
      setSuccessMsg(
        data.document.duplicateOfExisting
          ? `Файл "${data.document.originalName}" принят (совпадает по SHA-256 с уже загруженной книгой ${data.document.bookId}).`
          : `Файл "${data.document.originalName}" проверен и сохранён (${data.document.bookId}).`,
      );
    } catch {
      setError('Сетевая ошибка при отправке файла на backend.');
    } finally {
      setUploading(false);
      if (inputRef.current) {
        inputRef.current.value = '';
      }
    }
  }

  function handleInputChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (file) {
      void handleUploadFile(file);
    }
  }

  function handleDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void handleUploadFile(file);
    }
  }

  async function handleDelete(id: string) {
    setError(null);
    setSuccessMsg(null);
    try {
      const response = await fetch(`/api/intake/files/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      if (!response.ok) {
        setError('Не удалось удалить запись о файле.');
        return;
      }
      onDeleted(id);
      setConfirmDeleteId(null);
      if (selectedId === id) {
        setSelectedId(null);
      }
    } catch {
      setError('Сетевая ошибка при удалении файла.');
    }
  }

  async function copyText(key: string, value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1500);
    } catch {
      // Clipboard API unavailable
    }
  }

  return (
    <div className="space-y-6">
      <div className="border-b border-slate-200 pb-5">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Приём PDF</h1>
        <p className="mt-1.5 max-w-2xl text-sm text-slate-600">
          Базовая проверка входного файла: расширение, MIME-тип, лимит размера ({maxPdfSizeMb} МБ), сигнатура{' '}
          <span className="whitespace-nowrap font-mono text-[13px] text-slate-900">%PDF-</span>, структура{' '}
          <span className="whitespace-nowrap font-mono text-[13px] text-slate-900">xref/%%EOF</span>, расчёт SHA-256 и{' '}
          <span className="whitespace-nowrap font-mono text-[13px] text-slate-900">book_id</span>. Оригинал сохраняется локально без отправки внешним AI-сервисам.
        </p>
      </div>

      {/* Dev-mode synthetic test book generator */}
      {testBookGeneratorEnabled && (
        <section
          aria-label="Генератор тестовой PDF-книги"
          className="rounded-lg border border-slate-200 bg-white p-5"
        >
          <div className="flex flex-col justify-between gap-4 md:flex-row md:items-start">
            <div className="flex items-start gap-3">
              <BookOpen className="mt-0.5 h-5 w-5 shrink-0 text-slate-700" aria-hidden="true" />
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  Локальная тестовая книга (режим разработки)
                </h2>
                <p className="mt-1 max-w-2xl text-xs leading-relaxed text-slate-600">
                  Синтетическое учебное пособие «Введение в основы механики: учебное пособие» (24 стр., 4–5 МБ, извлекаемый кириллический текст, векторные схемы и встроенные научные иллюстрации). Сохраняется в <span className="whitespace-nowrap font-mono text-slate-800">storage/test-books/</span>.
                </p>
              </div>
            </div>

            <button
              type="button"
              disabled={generatingTestBook || uploading || sendingTestBook}
              onClick={() => void handleGenerateTestBook()}
              className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg border border-slate-900 bg-white px-4 py-2 text-xs font-medium text-slate-900 transition-colors hover:bg-slate-900 hover:text-white disabled:opacity-60 whitespace-nowrap"
            >
              {generatingTestBook ? 'Генерация PDF...' : 'Создать тестовую книгу PDF (4–5 МБ)'}
            </button>
          </div>

          {testBookError && (
            <div
              role="alert"
              className="mt-4 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-800"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{testBookError}</span>
            </div>
          )}

          {testBook && (
            <div className="mt-4 border-t border-slate-200 pt-4">
              <div className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <p className="text-slate-500">Название</p>
                  <p className="mt-0.5 font-medium text-slate-900">{testBook.title}</p>
                </div>
                <div>
                  <p className="text-slate-500">Размер</p>
                  <p className="mt-0.5 font-mono text-slate-900 tabular-nums">
                    {formatBytes(testBook.sizeBytes)} ({testBook.sizeBytes.toLocaleString('ru-RU')} Б)
                  </p>
                </div>
                <div>
                  <p className="text-slate-500">Страниц</p>
                  <p className="mt-0.5 font-mono text-slate-900 tabular-nums">{testBook.pageCount}</p>
                </div>
                <div>
                  <p className="text-slate-500">book_id</p>
                  <p className="mt-0.5 font-mono text-slate-900">{testBook.bookId}</p>
                </div>
              </div>

              <div className="mt-3 flex flex-col justify-between gap-3 border-t border-slate-100 pt-3 sm:flex-row sm:items-center">
                <div className="flex min-w-0 items-center gap-2 text-xs">
                  <span className="shrink-0 text-slate-500">SHA-256:</span>
                  <span className="truncate font-mono text-[11px] text-slate-800">{testBook.sha256}</span>
                  <button
                    type="button"
                    aria-label="Скопировать SHA-256 тестовой книги"
                    onClick={() => void copyText('testBookSha', testBook.sha256)}
                    className="shrink-0 rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                  >
                    {copiedKey === 'testBookSha' ? (
                      <Check className="h-3.5 w-3.5 text-emerald-700" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <a
                    href={testBook.downloadUrl}
                    download={testBook.fileName}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    Скачать PDF
                  </a>
                  <button
                    type="button"
                    disabled={sendingTestBook || uploading}
                    onClick={() => void handleSendTestBookToIntake()}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-slate-800 disabled:opacity-60 whitespace-nowrap"
                  >
                    <Send className="h-3.5 w-3.5" aria-hidden="true" />
                    {sendingTestBook ? 'Отправка...' : 'Отправить в PDF Intake'}
                  </button>
                </div>
              </div>
            </div>
          )}
        </section>
      )}

      {/* Upload dropzone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={handleDrop}
        className={`rounded-lg border border-dashed p-8 text-center transition-colors ${
          dragging
            ? 'border-slate-900 bg-slate-100'
            : 'border-slate-300 bg-white hover:border-slate-400'
        }`}
      >
        <input
          ref={inputRef}
          id="pdf-upload-input"
          type="file"
          accept=".pdf,application/pdf"
          className="sr-only"
          onChange={handleInputChange}
          aria-label="Выбрать PDF-файл"
        />
        <Upload className="mx-auto h-7 w-7 text-slate-400" aria-hidden="true" />
        <p className="mt-3 text-sm font-medium text-slate-900">
          Перетащите PDF-книгу сюда или выберите файл на компьютере
        </p>
        <p className="mt-1 text-xs text-slate-500">
          Только формат PDF · до {maxPdfSizeMb} МБ · анализ содержания и сборка APK на этом этапе не выполняются
        </p>
        <div className="mt-4">
          <button
            type="button"
            disabled={uploading}
            onClick={() => inputRef.current?.click()}
            className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-slate-800 disabled:opacity-60"
          >
            {uploading ? 'Проверка файла...' : 'Выбрать PDF'}
          </button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {successMsg && (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900"
        >
          <Check className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* List and Inspector */}
      {loading ? (
        <div className="rounded-lg border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          Загрузка списка принятых документов...
        </div>
      ) : files.length === 0 ? (
        <div className="rounded-lg border border-slate-200 bg-white p-10 text-center">
          <FileText className="mx-auto h-8 w-8 text-slate-300" aria-hidden="true" />
          <h2 className="mt-3 text-sm font-semibold text-slate-900">Нет загруженных PDF-файлов</h2>
          <p className="mt-1 text-xs text-slate-500">
            Загрузите PDF-файл или сгенерируйте тестовую книгу выше, чтобы проверить валидацию, получить SHA-256, book_id и паспорт документа.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
          <div className="xl:col-span-2">
            <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
              <table className="w-full border-collapse text-left text-sm">
                <thead className="bg-slate-50 text-xs font-semibold text-slate-600">
                  <tr>
                    <th className="border-b border-slate-200 px-4 py-3">Документ</th>
                    <th className="border-b border-slate-200 px-4 py-3">book_id</th>
                    <th className="border-b border-slate-200 px-4 py-3">PDF</th>
                    <th className="border-b border-slate-200 px-4 py-3 text-right">Стр.*</th>
                    <th className="border-b border-slate-200 px-4 py-3 text-right">Размер</th>
                    <th className="border-b border-slate-200 px-4 py-3 text-right">Действие</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {files.map((doc) => {
                    const active = selectedDoc?.id === doc.id;
                    return (
                      <tr
                        key={doc.id}
                        className={active ? 'bg-slate-100/80' : 'hover:bg-slate-50/70'}
                      >
                        <td className="px-4 py-3">
                          <button
                            type="button"
                            onClick={() => setSelectedId(doc.id)}
                            className="text-left font-medium text-slate-900 hover:underline"
                          >
                            {doc.originalName}
                          </button>
                          {doc.isEncrypted && (
                            <span className="ml-2 inline-flex items-center gap-1 text-xs text-amber-700">
                              <Lock className="h-3 w-3" aria-hidden="true" />
                              Шифрование
                            </span>
                          )}
                          {doc.duplicateOfExisting && (
                            <span className="ml-2 text-xs text-slate-500">(повтор по SHA-256)</span>
                          )}
                        </td>
                        <td className="px-4 py-3 font-mono text-xs text-slate-600 whitespace-nowrap">
                          {doc.bookId}
                        </td>
                        <td className="px-4 py-3 font-mono text-xs text-slate-600 tabular-nums">
                          {doc.pdfVersion}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-xs text-slate-700 tabular-nums">
                          {doc.estimatedPageCount ?? '—'}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap">
                          {formatBytes(doc.sizeBytes)}
                        </td>
                        <td className="px-4 py-3 text-right">
                          {confirmDeleteId === doc.id ? (
                            <div className="inline-flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => void handleDelete(doc.id)}
                                className="rounded bg-red-700 px-2 py-1 text-xs font-medium text-white hover:bg-red-800"
                              >
                                Удалить
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="rounded border border-slate-300 bg-white px-2 py-1 text-xs text-slate-700 hover:bg-slate-50"
                              >
                                Отмена
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              aria-label={`Удалить ${doc.originalName}`}
                              onClick={() => setConfirmDeleteId(doc.id)}
                              className="inline-flex items-center justify-center rounded p-1.5 text-slate-500 transition-colors hover:bg-red-50 hover:text-red-700"
                            >
                              <Trash2 className="h-4 w-4" aria-hidden="true" />
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <p className="mt-2 text-xs text-slate-500">
              * Подсчёт страниц выполняется встроенным парсером Node.js по дереву <span className="font-mono">/Pages /Count</span> (либо по <span className="font-mono">/Type /Page</span>). PyMuPDF в текущем контейнере не установлен и будет подключён на этапе M1.
            </p>
          </div>

          {selectedDoc && (
            <aside className="rounded-lg border border-slate-200 bg-white p-5">
              <p className="text-xs font-medium text-slate-500">Паспорт принятого файла</p>
              <h2 className="mt-1 break-words text-base font-semibold text-slate-900">
                {selectedDoc.originalName}
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                Принят: {new Date(selectedDoc.uploadedAt).toLocaleString('ru-RU')}
              </p>

              <dl className="mt-5 space-y-3 border-t border-slate-200 pt-4 text-xs">
                <div>
                  <dt className="text-slate-500">book_id</dt>
                  <dd className="mt-1 flex items-center justify-between gap-2 font-mono text-slate-900">
                    <span className="break-all">{selectedDoc.bookId}</span>
                    <button
                      type="button"
                      aria-label="Скопировать book_id"
                      onClick={() => void copyText('bookId', selectedDoc.bookId)}
                      className="shrink-0 rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                    >
                      {copiedKey === 'bookId' ? (
                        <Check className="h-3.5 w-3.5 text-emerald-700" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </dd>
                </div>

                <div>
                  <dt className="text-slate-500">source_pdf_sha256</dt>
                  <dd className="mt-1 flex items-start justify-between gap-2 font-mono text-[11px] leading-relaxed text-slate-800">
                    <span className="break-all">{selectedDoc.sha256}</span>
                    <button
                      type="button"
                      aria-label="Скопировать SHA-256"
                      onClick={() => void copyText('sha', selectedDoc.sha256)}
                      className="shrink-0 rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                    >
                      {copiedKey === 'sha' ? (
                        <Check className="h-3.5 w-3.5 text-emerald-700" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </dd>
                </div>

                <div className="grid grid-cols-2 gap-3 border-t border-slate-100 pt-3">
                  <div>
                    <dt className="text-slate-500">Версия PDF</dt>
                    <dd className="mt-0.5 font-mono text-slate-900 tabular-nums">
                      {selectedDoc.pdfVersion}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Страниц</dt>
                    <dd className="mt-0.5 font-mono text-slate-900 tabular-nums">
                      {selectedDoc.estimatedPageCount ?? 'не определено'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Размер</dt>
                    <dd className="mt-0.5 font-mono text-slate-900 tabular-nums">
                      {formatBytes(selectedDoc.sizeBytes)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Шифрование</dt>
                    <dd className="mt-0.5 text-slate-900">
                      {selectedDoc.isEncrypted ? 'Обнаружено' : 'Нет'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">MIME-тип</dt>
                    <dd className="mt-0.5 break-all font-mono text-slate-900">
                      {selectedDoc.mimeType}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Структура</dt>
                    <dd className="mt-0.5 font-mono text-slate-900">
                      {selectedDoc.hasXref && selectedDoc.hasEofMarker ? 'xref + %%EOF' : 'Частичная'}
                    </dd>
                  </div>
                </div>

                <div className="border-t border-slate-100 pt-3">
                  <dt className="text-slate-500">Метод подсчёта страниц</dt>
                  <dd className="mt-0.5 text-slate-900">
                    {formatPageCountSource(selectedDoc.pageCountSource)}
                  </dd>
                </div>

                {(selectedDoc.metadata.title ||
                  selectedDoc.metadata.author ||
                  selectedDoc.metadata.subject ||
                  selectedDoc.metadata.creator ||
                  selectedDoc.metadata.producer) && (
                  <div className="space-y-2 border-t border-slate-100 pt-3">
                    <p className="font-medium text-slate-700">Базовые метаданные PDF</p>
                    {selectedDoc.metadata.title && (
                      <div>
                        <dt className="text-slate-500">Title</dt>
                        <dd className="text-slate-900">{selectedDoc.metadata.title}</dd>
                      </div>
                    )}
                    {selectedDoc.metadata.author && (
                      <div>
                        <dt className="text-slate-500">Author</dt>
                        <dd className="text-slate-900">{selectedDoc.metadata.author}</dd>
                      </div>
                    )}
                    {selectedDoc.metadata.subject && (
                      <div>
                        <dt className="text-slate-500">Subject</dt>
                        <dd className="text-slate-900">{selectedDoc.metadata.subject}</dd>
                      </div>
                    )}
                    {selectedDoc.metadata.creator && (
                      <div>
                        <dt className="text-slate-500">Creator</dt>
                        <dd className="text-slate-900">{selectedDoc.metadata.creator}</dd>
                      </div>
                    )}
                    {selectedDoc.metadata.producer && (
                      <div>
                        <dt className="text-slate-500">Producer</dt>
                        <dd className="text-slate-900">{selectedDoc.metadata.producer}</dd>
                      </div>
                    )}
                  </div>
                )}
              </dl>
            </aside>
          )}
        </div>
      )}
    </div>
  );
}
