import { useEffect, useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import { AlertCircle, CheckCircle2, FileArchive, Upload, X } from 'lucide-react';
import type { PdfDocumentRecord } from '../types/factory';
import { formatLibraryBytes } from '../lib/libraryCatalog';

interface AddBookModalProps {
  open: boolean;
  maxPdfSizeMb: number;
  onClose: () => void;
  onPdfUploaded: (doc: PdfDocumentRecord) => void;
  onBpkgImported: () => void;
  onOpenProcessing: () => void;
}

type ImportTab = 'pdf' | 'bpkg';

export function AddBookModal({
  open,
  maxPdfSizeMb,
  onClose,
  onPdfUploaded,
  onBpkgImported,
  onOpenProcessing,
}: AddBookModalProps) {
  const [tab, setTab] = useState<ImportTab>('pdf');
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [uploadedDoc, setUploadedDoc] = useState<PdfDocumentRecord | null>(null);
  const [importedMsg, setImportedMsg] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) {
      setError(null);
      setUploadedDoc(null);
      setImportedMsg(null);
      setDragging(false);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape' && !busy) {
        onClose();
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, busy, onClose]);

  if (!open) return null;

  async function handlePdfUpload(file: File) {
    setError(null);
    setUploadedDoc(null);
    setImportedMsg(null);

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

    setBusy(true);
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
        setError(data.error ?? 'Файл не прошёл проверку PDF Intake.');
        return;
      }
      setUploadedDoc(data.document);
      onPdfUploaded(data.document);
    } catch {
      setError('Сетевая ошибка при передаче файла на backend.');
    } finally {
      setBusy(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  }

  async function handleBpkgUpload(file: File) {
    setError(null);
    setUploadedDoc(null);
    setImportedMsg(null);

    if (!file.name.toLowerCase().endsWith('.bpkg')) {
      setError('Выберите архив книги с расширением .bpkg.');
      return;
    }

    const formData = new FormData();
    formData.append('file', file);

    setBusy(true);
    try {
      const response = await fetch('/api/bpkg/import', {
        method: 'POST',
        body: formData,
      });
      const data = (await response.json()) as {
        package?: { book_id: string; file_name: string };
        readerAvailable?: boolean;
        readerRestoration?: { status?: 'restored' | 'incomplete'; reason?: string };
        error?: string;
      };
      if (!response.ok || !data.package) {
        setError(data.error ?? 'Архив .bpkg не прошёл проверку целостности.');
        return;
      }
      if (data.readerRestoration?.status === 'incomplete' || data.readerAvailable === false) {
        setImportedMsg(
          `Пакет ${data.package.file_name} проверен и добавлен, но полный Reader не восстановлен: ${data.readerRestoration?.reason ?? 'пакет не содержит source.pdf.'}`,
        );
      } else {
        setImportedMsg(`Пакет ${data.package.file_name} проверен, Reader восстановлен и книга добавлена в библиотеку.`);
      }
      onBpkgImported();
    } catch {
      setError('Сетевая ошибка при импорте пакета .bpkg.');
    } finally {
      setBusy(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  }

  function handleFileSelected(file: File | undefined) {
    if (!file) return;
    if (tab === 'pdf') {
      void handlePdfUpload(file);
    } else {
      void handleBpkgUpload(file);
    }
  }

  function onInputChange(e: ChangeEvent<HTMLInputElement>) {
    handleFileSelected(e.target.files?.[0]);
  }

  function onDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setDragging(false);
    handleFileSelected(e.dataTransfer.files?.[0]);
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#161b22]/45 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-book-dialog-title"
    >
      <div className="w-full max-w-lg rounded-[10px] border border-[#dfe3e8] bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-[#ebeef2] px-5 py-4">
          <div>
            <h2 id="add-book-dialog-title" className="text-base font-bold text-[#161b22]">
              Add Book
            </h2>
            <p className="mt-0.5 text-xs text-[#525d6b]">
              Импорт книги через существующий конвейер BOOK-TO-APP Factory
            </p>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            aria-label="Закрыть окно добавления книги"
            className="rounded-md p-1.5 text-[#525d6b] hover:bg-[#f3f4f6] hover:text-[#161b22]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="inline-flex rounded-[7px] border border-[#ebeef2] bg-[#f3f4f6] p-0.5">
            <button
              type="button"
              onClick={() => {
                setTab('pdf');
                setError(null);
              }}
              className={`rounded-[5px] px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                tab === 'pdf'
                  ? 'bg-white text-[#161b22] shadow-xs'
                  : 'text-[#525d6b] hover:text-[#161b22]'
              }`}
            >
              Импорт PDF (/api/intake/upload)
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('bpkg');
                setError(null);
              }}
              className={`rounded-[5px] px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                tab === 'bpkg'
                  ? 'bg-white text-[#161b22] shadow-xs'
                  : 'text-[#525d6b] hover:text-[#161b22]'
              }`}
            >
              Открыть .bpkg
            </button>
          </div>

          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={onDrop}
            className={`rounded-[8px] border border-dashed p-6 text-center transition-colors ${
              dragging
                ? 'border-[#1e40af] bg-[#eff4ff]'
                : 'border-[#dfe3e8] bg-[#f8f9fb] hover:border-[#94a3b8]'
            }`}
          >
            <input
              ref={fileInputRef}
              id="library-add-book-input"
              type="file"
              accept={tab === 'pdf' ? '.pdf,application/pdf' : '.bpkg,application/zip'}
              onChange={onInputChange}
              className="sr-only"
              aria-label={tab === 'pdf' ? 'Выбрать PDF-файл для импорта' : 'Выбрать пакет .bpkg'}
            />
            {tab === 'pdf' ? (
              <Upload className="mx-auto h-7 w-7 text-[#525d6b]" aria-hidden="true" />
            ) : (
              <FileArchive className="mx-auto h-7 w-7 text-[#525d6b]" aria-hidden="true" />
            )}

            <p className="mt-3 text-sm font-semibold text-[#161b22]">
              {tab === 'pdf'
                ? 'Выберите PDF-книгу или перетащите её сюда'
                : 'Выберите готовый пакет .bpkg'}
            </p>
            <p className="mt-1 text-xs text-[#525d6b]">
              {tab === 'pdf'
                ? `PDF до ${maxPdfSizeMb} МБ · проверка сигнатуры, SHA-256 и дедупликация без отправки в облако`
                : 'Проверка SHA-256, защита от zip-bomb и схемная валидация M0.2'}
            </p>

            <div className="mt-4">
              <button
                type="button"
                disabled={busy}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-2 rounded-[7px] bg-[#161b22] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#27303d] disabled:opacity-60 whitespace-nowrap"
              >
                {busy ? 'Загрузка и проверка…' : tab === 'pdf' ? 'Выбрать PDF' : 'Выбрать .bpkg'}
              </button>
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-[7px] border border-red-200 bg-red-50 p-3 text-xs text-red-800"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          {uploadedDoc && (
            <div
              role="status"
              className="rounded-[8px] border border-emerald-200 bg-emerald-50/70 p-3.5 text-xs text-emerald-950"
            >
              <div className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">
                    {uploadedDoc.duplicateOfExisting
                      ? `Книга «${uploadedDoc.originalName}» уже была в хранилище (SHA-256 совпал)`
                      : `Книга «${uploadedDoc.originalName}» добавлена в библиотеку`}
                  </p>
                  <p className="mt-1 font-mono text-[11px] text-emerald-900 tabular-nums">
                    {uploadedDoc.bookId} · {formatLibraryBytes(uploadedDoc.sizeBytes)} ·{' '}
                    {uploadedDoc.estimatedPageCount ?? '?'} стр.
                  </p>
                  <div className="mt-2.5 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenProcessing();
                      }}
                      className="rounded-[6px] bg-[#161b22] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#27303d]"
                    >
                      Открыть в Processing
                    </button>
                    <button
                      type="button"
                      onClick={onClose}
                      className="rounded-[6px] border border-emerald-300 bg-white px-3 py-1.5 text-xs font-semibold text-emerald-900 hover:bg-emerald-50"
                    >
                      Остаться в Library
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {importedMsg && (
            <div
              role="status"
              className="flex items-start gap-2 rounded-[8px] border border-emerald-200 bg-emerald-50/70 p-3.5 text-xs text-emerald-950"
            >
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
              <span>{importedMsg}</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
