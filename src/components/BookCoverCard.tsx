import { useState } from 'react';
import { ArrowUpRight, Cpu, FileText } from 'lucide-react';
import type { LibraryBook } from '../types/library';
import { formatLibraryBytes, formatLibraryDate } from '../lib/libraryCatalog';

interface BookCoverProps {
  book: LibraryBook;
  size?: 'sm' | 'md';
}

const COVER_PALETTES = [
  'from-[#253447] to-[#15202e] text-white',
  'from-[#26463b] to-[#162b24] text-white',
  'from-[#42334f] to-[#261c2f] text-white',
  'from-[#2b3a4a] to-[#1b2430] text-white',
];

function getCoverPalette(bookId: string): string {
  let hash = 0;
  for (let i = 0; i < bookId.length; i++) {
    hash = (hash * 31 + bookId.charCodeAt(i)) >>> 0;
  }
  return COVER_PALETTES[hash % COVER_PALETTES.length];
}

export function BookCover({ book, size = 'md' }: BookCoverProps) {
  const [imgFailed, setImgFailed] = useState(false);

  if (book.coverUrl && !imgFailed) {
    return (
      <img
        src={book.coverUrl}
        alt={`Обложка: ${book.title}`}
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className="h-full w-full object-cover object-top"
      />
    );
  }

  const palette = getCoverPalette(book.bookId);
  const compact = size === 'sm';

  return (
    <div
      className={`flex h-full w-full flex-col justify-between bg-gradient-to-br ${palette} ${
        compact ? 'p-2' : 'p-4'
      }`}
    >
      <div className={`truncate text-white/75 ${compact ? 'text-[8px]' : 'text-[11px]'}`}>
        {book.author ?? book.formatLabel}
      </div>
      <div>
        <div
          className={`font-serif font-semibold leading-snug text-white ${
            compact ? 'line-clamp-2 text-[9px]' : 'line-clamp-4 text-[15px]'
          }`}
        >
          {book.title}
        </div>
        {!compact && <div className="mt-3 h-0.5 w-7 bg-white/50" aria-hidden="true" />}
      </div>
      <div
        className={`flex items-center justify-between font-mono text-white/70 tabular-nums ${
          compact ? 'text-[7px]' : 'text-[10px]'
        }`}
      >
        <span>{book.formatLabel}</span>
        <span>{book.pageCount ? `${book.pageCount} стр.` : formatLibraryBytes(book.sizeBytes)}</span>
      </div>
    </div>
  );
}

interface BookCoverCardProps {
  book: LibraryBook;
  onOpenBook: (book: LibraryBook) => void;
  onProcessBook: (book: LibraryBook) => void;
}

export function BookCoverCard({ book, onOpenBook, onProcessBook }: BookCoverCardProps) {
  const canOpenWorkspace = book.hasExtraction;

  const statusTone =
    book.processingState === 'bpkg_ready'
      ? 'text-[#1b6541] font-semibold'
      : book.processingState === 'extracted'
        ? 'text-[#1e40af] font-semibold'
        : book.processingState === 'uploaded'
          ? 'text-[#9a5200] font-semibold'
          : 'text-[#525d6b] font-medium';

  return (
    <article className="group flex flex-col">
      <button
        type="button"
        onClick={() => (canOpenWorkspace ? onOpenBook(book) : onProcessBook(book))}
        className="relative mb-2.5 aspect-[3/4] w-full overflow-hidden rounded-[5px] border border-slate-900/15 bg-white text-left shadow-[0_4px_12px_rgba(15,23,42,0.08)] transition-transform duration-150 group-hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1e40af]"
        aria-label={
          canOpenWorkspace
            ? `Открыть книгу «${book.title}» в Book Workspace`
            : `Перейти к обработке «${book.title}»`
        }
      >
        <BookCover book={book} />
      </button>

      <button
        type="button"
        onClick={() => (canOpenWorkspace ? onOpenBook(book) : onProcessBook(book))}
        className="line-clamp-2 min-h-[2.25rem] text-left text-[13.5px] font-semibold leading-snug text-[#161b22] transition-colors group-hover:text-[#1e40af]"
      >
        {book.title}
      </button>

      <p className="mt-1 truncate text-xs text-[#525d6b]">
        {book.author ?? 'Автор не указан'}
        {book.isTestFixture && (
          <>
            <span aria-hidden="true"> · </span>
            <span className="font-medium text-[#1e40af]">Тестовый эталон</span>
          </>
        )}
      </p>

      <p className="mt-1 truncate text-[11.5px] text-[#748090] tabular-nums">
        <span>{book.formatLabel}</span>
        <span aria-hidden="true"> · </span>
        <span>{formatLibraryBytes(book.sizeBytes)}</span>
        {book.pageCount !== null && (
          <>
            <span aria-hidden="true"> · </span>
            <span>{book.pageCount} стр.</span>
          </>
        )}
      </p>

      <div className="mt-1 flex items-center justify-between gap-2 text-[11.5px] text-[#748090] tabular-nums">
        <span className={statusTone}>{book.processingLabel}</span>
        <span>{formatLibraryDate(book.addedAt)}</span>
      </div>

      <div className="mt-2.5 flex items-center gap-2">
        {canOpenWorkspace ? (
          <button
            type="button"
            onClick={() => onOpenBook(book)}
            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-[7px] border border-[#dfe3e8] bg-white px-3 py-1.5 text-xs font-semibold text-[#161b22] transition-colors hover:bg-[#f8f9fb] whitespace-nowrap"
          >
            <span>Открыть</span>
            <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => onProcessBook(book)}
            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-[7px] border border-[#dfe3e8] bg-[#f8f9fb] px-3 py-1.5 text-xs font-semibold text-[#161b22] transition-colors hover:bg-[#eef1f5] whitespace-nowrap"
          >
            <Cpu className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Обработать</span>
          </button>
        )}
        {book.hasExtraction && (
          <button
            type="button"
            onClick={() => onProcessBook(book)}
            aria-label={`Обработка книги «${book.title}»`}
            title="Перейти к обработке"
            className="inline-flex items-center justify-center rounded-[7px] border border-[#dfe3e8] bg-white p-1.5 text-[#525d6b] transition-colors hover:bg-[#f8f9fb] hover:text-[#161b22]"
          >
            <FileText className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        )}
      </div>
    </article>
  );
}
