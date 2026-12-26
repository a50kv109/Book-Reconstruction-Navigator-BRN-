import { useState } from 'react';
import { AlertCircle, ArrowLeft, BookOpen, Cpu, Plus } from 'lucide-react';
import type { LibraryBook } from '../types/library';
import { DualReaderView } from './DualReaderView';
import { formatLibraryBytes } from '../lib/libraryCatalog';

interface BookWorkspaceViewProps {
  books: LibraryBook[];
  selectedBookId: string | null;
  onSelectBook: (bookId: string) => void;
  onBackToLibrary: () => void;
  onOpenProcessing: () => void;
  onAddBook: () => void;
  onExtractionCompleted: (bookId: string) => void;
}

export function BookWorkspaceView({
  books,
  selectedBookId,
  onSelectBook,
  onBackToLibrary,
  onOpenProcessing,
  onAddBook,
  onExtractionCompleted,
}: BookWorkspaceViewProps) {
  const [extracting, setExtracting] = useState(false);
  const [extractError, setExtractError] = useState<string | null>(null);

  const selectedBook =
    books.find((b) => b.bookId === selectedBookId) ??
    books.find((b) => b.hasExtraction) ??
    books[0] ??
    null;

  async function handleRunExtractionForBook(book: LibraryBook) {
    if (!book.intakeId) {
      onOpenProcessing();
      return;
    }
    setExtractError(null);
    setExtracting(true);
    try {
      const res = await fetch(`/api/extraction/analyze/${encodeURIComponent(book.intakeId)}`, {
        method: 'POST',
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setExtractError(data.error ?? 'Не удалось выполнить структурное извлечение PDF.');
        return;
      }
      onSelectBook(book.bookId);
      onExtractionCompleted(book.bookId);
    } catch {
      setExtractError('Сетевая ошибка при запуске извлечения структуры.');
    } finally {
      setExtracting(false);
    }
  }

  // Empty workspace when no books exist at all
  if (!selectedBook) {
    return (
      <div className="rounded-[10px] border border-[#dfe3e8] bg-white px-6 py-12 text-center">
        <BookOpen className="mx-auto h-9 w-9 text-[#748090]" aria-hidden="true" />
        <h1 className="mt-3 text-lg font-bold text-[#161b22]">Book Workspace</h1>
        <p className="mx-auto mt-1.5 max-w-md text-xs leading-relaxed text-[#525d6b]">
          Выберите книгу в разделе Library или импортируйте новый PDF, чтобы открыть двустороннее представление (Original PDF ↔ Reader Representation).
        </p>
        <div className="mt-5 flex flex-wrap justify-center gap-2.5">
          <button
            type="button"
            onClick={onBackToLibrary}
            className="inline-flex items-center gap-1.5 rounded-[7px] border border-[#dfe3e8] bg-white px-4 py-2 text-xs font-semibold text-[#161b22] hover:bg-[#f8f9fb]"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Вернуться в Library</span>
          </button>
          <button
            type="button"
            onClick={onAddBook}
            className="inline-flex items-center gap-1.5 rounded-[7px] bg-[#161b22] px-4 py-2 text-xs font-semibold text-white hover:bg-[#27303d]"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Add Book</span>
          </button>
        </div>
      </div>
    );
  }

  // Book is uploaded via PDF Intake, awaiting structural extraction before DualReaderView
  if (!selectedBook.hasExtraction) {
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-[#dfe3e8] bg-white px-4 py-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onBackToLibrary}
              className="inline-flex items-center gap-1.5 rounded-[7px] border border-[#dfe3e8] bg-white px-3 py-1.5 text-xs font-semibold text-[#161b22] hover:bg-[#f8f9fb] whitespace-nowrap"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Library</span>
            </button>
            <div className="min-w-0">
              <h1 className="truncate text-sm font-bold text-[#161b22]">{selectedBook.title}</h1>
              <p className="truncate text-xs text-[#525d6b] tabular-nums">
                {selectedBook.formatLabel} · {formatLibraryBytes(selectedBook.sizeBytes)} ·{' '}
                {selectedBook.processingLabel}
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-[10px] border border-[#dfe3e8] bg-white p-8 text-center">
          <Cpu className="mx-auto h-9 w-9 text-[#1e40af]" aria-hidden="true" />
          <h2 className="mt-3 text-base font-bold text-[#161b22]">
            Книга готова к структурному извлечению
          </h2>
          <p className="mx-auto mt-1.5 max-w-lg text-xs leading-relaxed text-[#525d6b]">
            Файл <span className="font-mono text-[#161b22]">{selectedBook.sourceFileName}</span> уже принят в хранилище, но структура страниц, якоря <span className="font-mono">bbox</span> и индекс FTS5 ещё не построены.
          </p>

          {extractError && (
            <div
              role="alert"
              className="mx-auto mt-4 flex max-w-lg items-start gap-2 rounded-[7px] border border-red-200 bg-red-50 p-3 text-left text-xs text-red-800"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{extractError}</span>
            </div>
          )}

          <div className="mt-5 flex flex-wrap justify-center gap-2.5">
            <button
              type="button"
              disabled={extracting}
              onClick={() => void handleRunExtractionForBook(selectedBook)}
              className="inline-flex items-center gap-1.5 rounded-[7px] bg-[#161b22] px-4 py-2 text-xs font-semibold text-white hover:bg-[#27303d] disabled:opacity-60"
            >
              <Cpu className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{extracting ? 'Извлечение структуры…' : 'Извлечь структуру и открыть'}</span>
            </button>
            <button
              type="button"
              onClick={onOpenProcessing}
              className="inline-flex items-center gap-1.5 rounded-[7px] border border-[#dfe3e8] bg-white px-4 py-2 text-xs font-semibold text-[#161b22] hover:bg-[#f8f9fb]"
            >
              Открыть в Processing
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Book has extraction: embed full DualReaderView without regression
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-[#dfe3e8] bg-white px-3.5 py-2">
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            onClick={onBackToLibrary}
            className="inline-flex items-center gap-1.5 rounded-[6px] border border-[#dfe3e8] bg-white px-2.5 py-1 text-xs font-semibold text-[#161b22] hover:bg-[#f8f9fb] whitespace-nowrap"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Library</span>
          </button>
          <div className="min-w-0">
            <p className="truncate text-xs font-bold text-[#161b22]">
              Book Workspace · {selectedBook.title}
            </p>
          </div>
        </div>
        <div className="text-[11.5px] text-[#525d6b] tabular-nums whitespace-nowrap">
          {selectedBook.isTestFixture ? 'Тестовый эталон · ' : ''}
          {selectedBook.processingLabel}
        </div>
      </div>

      <DualReaderView
        requestedBookId={selectedBook.bookId}
        onOpenStructure={onOpenProcessing}
      />
    </div>
  );
}
