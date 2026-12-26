import { ArrowRight, BookOpen, Cpu, FlaskConical, LayoutGrid, List, Plus } from 'lucide-react';
import type {
  LibraryBook,
  LibraryCollection,
  LibrarySortMode,
  LibraryViewMode,
} from '../types/library';
import {
  filterLibraryBooks,
  formatLibraryBytes,
  formatLibraryDate,
  sortLibraryBooks,
} from '../lib/libraryCatalog';
import { BookCover, BookCoverCard } from './BookCoverCard';

interface LibraryViewProps {
  books: LibraryBook[];
  loading: boolean;
  collection: LibraryCollection;
  searchQuery: string;
  viewMode: LibraryViewMode;
  sortMode: LibrarySortMode;
  showTestFixturesInAll: boolean;
  onCollectionChange: (next: LibraryCollection) => void;
  onSearchChange: (q: string) => void;
  onViewModeChange: (mode: LibraryViewMode) => void;
  onSortModeChange: (sort: LibrarySortMode) => void;
  onAddBook: () => void;
  onOpenBook: (book: LibraryBook) => void;
  onProcessBook: (book: LibraryBook) => void;
}

const SORT_OPTIONS: { id: LibrarySortMode; label: string }[] = [
  { id: 'recent', label: 'Сначала недавние' },
  { id: 'title', label: 'По названию' },
  { id: 'author', label: 'По автору' },
  { id: 'status', label: 'По состоянию' },
];

export function LibraryView({
  books,
  loading,
  collection,
  searchQuery,
  viewMode,
  sortMode,
  showTestFixturesInAll,
  onCollectionChange,
  onSearchChange,
  onViewModeChange,
  onSortModeChange,
  onAddBook,
  onOpenBook,
  onProcessBook,
}: LibraryViewProps) {
  const filtered = sortLibraryBooks(
    filterLibraryBooks(books, {
      collection,
      query: searchQuery,
      showTestFixturesInAll,
    }),
    sortMode,
  );

  const userBooks = filtered.filter((b) => !b.isTestFixture);
  const testBooks = filtered.filter((b) => b.isTestFixture);

  const allUserBooksCount = books.filter((b) => !b.isTestFixture).length;
  const allTestBooksCount = books.filter((b) => b.isTestFixture).length;
  const readyBpkgCount = books.filter((b) => b.hasBpkg).length;

  // Continue reading card: prioritize extracted user book, fallback to extracted test fixture
  const continueCandidate =
    books.find((b) => b.hasExtraction && !b.isTestFixture) ??
    (showTestFixturesInAll ? books.find((b) => b.hasExtraction) : undefined) ??
    null;

  const showSeparatedGroups =
    collection === 'all' && !searchQuery.trim() && (userBooks.length > 0 || testBooks.length > 0);

  return (
    <div className="space-y-5">
      {/* Page Title & View Mode Controls */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-[22px] font-bold tracking-tight text-[#161b22]">Library</h1>
          <p className="mt-0.5 text-[12.5px] text-[#525d6b] tabular-nums">
            {allUserBooksCount} добавленных книг
            <span aria-hidden="true"> · </span>
            {readyBpkgCount} готовых .bpkg
            {allTestBooksCount > 0 && (
              <>
                <span aria-hidden="true"> · </span>
                <span>{allTestBooksCount} тестовый эталон</span>
              </>
            )}
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <div
            className="inline-flex rounded-[7px] border border-[#ebeef2] bg-[#e9ecef] p-0.5"
            role="group"
            aria-label="Режим отображения библиотеки"
          >
            <button
              type="button"
              onClick={() => onViewModeChange('grid')}
              aria-label="Сетка"
              aria-pressed={viewMode === 'grid'}
              className={`grid h-7 w-7 place-items-center rounded-[5px] transition-colors ${
                viewMode === 'grid'
                  ? 'bg-white text-[#161b22] shadow-xs'
                  : 'text-[#525d6b] hover:text-[#161b22]'
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => onViewModeChange('list')}
              aria-label="Список"
              aria-pressed={viewMode === 'list'}
              className={`grid h-7 w-7 place-items-center rounded-[5px] transition-colors ${
                viewMode === 'list'
                  ? 'bg-white text-[#161b22] shadow-xs'
                  : 'text-[#525d6b] hover:text-[#161b22]'
              }`}
            >
              <List className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>

      {/* Continue reading strip (only when a real extracted book exists) */}
      {continueCandidate && !searchQuery.trim() && (
        <section
          aria-label="Продолжить работу с книгой"
          className="grid grid-cols-1 items-center gap-4 rounded-[10px] border border-[#dfe3e8] bg-white p-4 sm:grid-cols-[64px_1fr_auto]"
        >
          <div className="h-[88px] w-[64px] shrink-0 overflow-hidden rounded-[4px] border border-[#dfe3e8] bg-white shadow-xs">
            <BookCover book={continueCandidate} size="sm" />
          </div>

          <div className="min-w-0">
            <p className="text-[11.5px] font-semibold text-[#1e40af]">
              Продолжить работу
              {continueCandidate.isTestFixture && ' · Тестовый эталон'}
            </p>
            <h2 className="mt-0.5 truncate text-base font-bold text-[#161b22]">
              {continueCandidate.title}
            </h2>
            <p className="mt-0.5 truncate text-xs text-[#525d6b] tabular-nums">
              {continueCandidate.author ?? 'Автор не указан'}
              <span aria-hidden="true"> · </span>
              {continueCandidate.formatLabel}
              <span aria-hidden="true"> · </span>
              {formatLibraryBytes(continueCandidate.sizeBytes)}
              <span aria-hidden="true"> · </span>
              {continueCandidate.processingLabel}
            </p>
            {continueCandidate.readingProgress && (
              <div className="mt-2.5 flex max-w-md items-center gap-3">
                <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[#f3f4f6]">
                  <div
                    className="h-full rounded-full bg-[#1e40af]"
                    style={{ width: `${continueCandidate.readingProgress.percent}%` }}
                  />
                </div>
                <span className="font-mono text-[11.5px] text-[#525d6b] tabular-nums whitespace-nowrap">
                  стр. {continueCandidate.readingProgress.lastPageIndex + 1} из{' '}
                  {continueCandidate.readingProgress.pageCount} ·{' '}
                  {continueCandidate.readingProgress.percent}%
                </span>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onProcessBook(continueCandidate)}
              className="inline-flex h-8 items-center rounded-[7px] border border-[#dfe3e8] bg-white px-3 text-xs font-semibold text-[#161b22] hover:bg-[#f8f9fb] whitespace-nowrap"
            >
              Обработка
            </button>
            <button
              type="button"
              onClick={() => onOpenBook(continueCandidate)}
              className="inline-flex h-8 items-center gap-1.5 rounded-[7px] bg-[#161b22] px-3.5 text-xs font-semibold text-white hover:bg-[#27303d] whitespace-nowrap"
            >
              <span>Открыть книгу</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </section>
      )}

      {/* Sort Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#ebeef2] pb-2.5">
        <div className="text-xs font-semibold text-[#525d6b]">
          {collection === 'all' && 'Каталог библиотеки'}
          {collection === 'user_books' && 'Ваши добавленные книги'}
          {collection === 'recent' && 'Недавние книги'}
          {collection === 'needs_processing' && 'Ожидают структурной обработки'}
          {collection === 'bpkg_ready' && 'Готовые пакеты BookPackage (.bpkg)'}
          {collection === 'test_fixtures' && 'Тестовые материалы (синтетическая фикстура)'}
        </div>

        <div className="flex flex-wrap items-center gap-1" role="tablist" aria-label="Сортировка книг">
          {SORT_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              role="tab"
              aria-selected={sortMode === opt.id}
              onClick={() => onSortModeChange(opt.id)}
              className={`rounded-[6px] px-2.5 py-1 text-xs transition-colors whitespace-nowrap ${
                sortMode === opt.id
                  ? 'bg-white font-semibold text-[#161b22] shadow-xs ring-1 ring-[#dfe3e8]'
                  : 'font-medium text-[#525d6b] hover:text-[#161b22]'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Loading State */}
      {loading && books.length === 0 ? (
        <div className="rounded-[10px] border border-[#dfe3e8] bg-white p-10 text-center text-sm text-[#525d6b]">
          Загрузка каталога книг…
        </div>
      ) : showSeparatedGroups ? (
        <div className="space-y-6">
          {/* User Books Section */}
          <section aria-label="Ваши книги">
            <div className="mb-2.5 flex items-center justify-between">
              <h2 className="text-sm font-bold text-[#161b22]">
                Ваши книги ({userBooks.length})
              </h2>
            </div>

            {userBooks.length === 0 ? (
              <div className="flex flex-col justify-between gap-3 rounded-[10px] border border-dashed border-[#dfe3e8] bg-white px-5 py-4 sm:flex-row sm:items-center">
                <div className="flex items-start gap-3">
                  <div className="grid h-9 w-9 shrink-0 place-items-center rounded-[8px] bg-[#f3f4f6] text-[#525d6b]">
                    <BookOpen className="h-4.5 w-4.5" aria-hidden="true" />
                  </div>
                  <div>
                    <h3 className="text-[13px] font-semibold text-[#161b22]">
                      В вашей библиотеке пока нет собственных книг
                    </h3>
                    <p className="mt-0.5 text-xs text-[#525d6b]">
                      Импортируйте PDF-книгу или пакет <span className="font-mono">.bpkg</span> через Add Book для структурного разбора, FTS5-поиска и чтения в Book Workspace.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onAddBook}
                  className="inline-flex h-8 shrink-0 items-center gap-1.5 self-start rounded-[7px] border border-[#dfe3e8] bg-white px-3.5 text-xs font-semibold text-[#161b22] transition-colors hover:bg-[#f8f9fb] sm:self-center whitespace-nowrap"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Add Book</span>
                </button>
              </div>
            ) : viewMode === 'grid' ? (
              <div className="grid grid-cols-1 gap-x-5 gap-y-6 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
                {userBooks.map((book) => (
                  <BookCoverCard
                    key={book.bookId}
                    book={book}
                    onOpenBook={onOpenBook}
                    onProcessBook={onProcessBook}
                  />
                ))}
              </div>
            ) : (
              <BookListTable
                books={userBooks}
                onOpenBook={onOpenBook}
                onProcessBook={onProcessBook}
              />
            )}
          </section>

          {/* Separated Test Fixture Section */}
          {testBooks.length > 0 && (
            <section aria-label="Тестовые материалы" className="border-t border-[#dfe3e8] pt-6">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <FlaskConical className="h-4 w-4 text-[#1e40af]" aria-hidden="true" />
                  <h2 className="text-sm font-bold text-[#161b22]">
                    Тестовые материалы и эталон ({testBooks.length})
                  </h2>
                </div>
                <span className="text-xs text-[#525d6b]">
                  Синтетическая книга для проверки конвейера, отделена от пользовательской библиотеки
                </span>
              </div>

              {viewMode === 'grid' ? (
                <div className="grid grid-cols-1 gap-x-5 gap-y-6 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
                  {testBooks.map((book) => (
                    <BookCoverCard
                      key={book.bookId}
                      book={book}
                      onOpenBook={onOpenBook}
                      onProcessBook={onProcessBook}
                    />
                  ))}
                </div>
              ) : (
                <BookListTable
                  books={testBooks}
                  onOpenBook={onOpenBook}
                  onProcessBook={onProcessBook}
                />
              )}
            </section>
          )}
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-[10px] border border-[#dfe3e8] bg-white px-6 py-12 text-center">
          <BookOpen className="mx-auto h-9 w-9 text-[#748090]" aria-hidden="true" />
          <h2 className="mt-3 text-base font-semibold text-[#161b22]">
            {searchQuery.trim()
              ? 'По вашему запросу книги не найдены'
              : 'В этом разделе пока нет книг'}
          </h2>
          <p className="mx-auto mt-1.5 max-w-md text-xs leading-relaxed text-[#525d6b]">
            {searchQuery.trim()
              ? 'Измените поисковый запрос или выберите коллекцию «Все книги».'
              : 'Импортируйте первую PDF-книгу через Add Book, чтобы она появилась в библиотеке и стала доступна для обработки.'}
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2.5">
            {searchQuery.trim() || collection !== 'all' ? (
              <button
                type="button"
                onClick={() => {
                  onSearchChange('');
                  onCollectionChange('all');
                }}
                className="rounded-[7px] border border-[#dfe3e8] bg-white px-4 py-2 text-xs font-semibold text-[#161b22] hover:bg-[#f8f9fb]"
              >
                Сбросить фильтры
              </button>
            ) : null}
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
      ) : viewMode === 'grid' ? (
        <div className="grid grid-cols-1 gap-x-5 gap-y-6 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          {filtered.map((book) => (
            <BookCoverCard
              key={book.bookId}
              book={book}
              onOpenBook={onOpenBook}
              onProcessBook={onProcessBook}
            />
          ))}
        </div>
      ) : (
        <BookListTable books={filtered} onOpenBook={onOpenBook} onProcessBook={onProcessBook} />
      )}
    </div>
  );
}

function BookListTable({
  books,
  onOpenBook,
  onProcessBook,
}: {
  books: LibraryBook[];
  onOpenBook: (book: LibraryBook) => void;
  onProcessBook: (book: LibraryBook) => void;
}) {
  return (
    <div className="overflow-x-auto rounded-[10px] border border-[#dfe3e8] bg-white">
      <table className="w-full border-collapse text-left text-xs">
        <thead className="bg-[#f8f9fb] text-[11px] font-semibold text-[#525d6b]">
          <tr>
            <th className="border-b border-[#dfe3e8] px-4 py-2.5">Книга</th>
            <th className="border-b border-[#dfe3e8] px-4 py-2.5">Автор</th>
            <th className="border-b border-[#dfe3e8] px-4 py-2.5">Формат и размер</th>
            <th className="border-b border-[#dfe3e8] px-4 py-2.5">Добавлена</th>
            <th className="border-b border-[#dfe3e8] px-4 py-2.5">Состояние</th>
            <th className="border-b border-[#dfe3e8] px-4 py-2.5 text-right">Действие</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[#ebeef2]">
          {books.map((book) => {
            const canOpen = book.hasExtraction;
            return (
              <tr key={book.bookId} className="hover:bg-[#f8f9fb]">
                <td className="px-4 py-2.5">
                  <div className="flex items-center gap-3">
                    <div className="h-11 w-8 shrink-0 overflow-hidden rounded-[3px] border border-[#dfe3e8] bg-white">
                      <BookCover book={book} size="sm" />
                    </div>
                    <div className="min-w-0">
                      <button
                        type="button"
                        onClick={() => (canOpen ? onOpenBook(book) : onProcessBook(book))}
                        className="truncate text-left text-[13px] font-semibold text-[#161b22] hover:text-[#1e40af]"
                      >
                        {book.title}
                      </button>
                      <p className="mt-0.5 truncate font-mono text-[11px] text-[#748090]">
                        {book.sourceFileName}
                        {book.isTestFixture && ' · Тестовый эталон'}
                      </p>
                    </div>
                  </div>
                </td>
                <td className="px-4 py-2.5 text-[#525d6b]">{book.author ?? 'Не указан'}</td>
                <td className="px-4 py-2.5 font-mono text-[11.5px] text-[#161b22] tabular-nums whitespace-nowrap">
                  {book.formatLabel} · {formatLibraryBytes(book.sizeBytes)}
                  {book.pageCount !== null ? ` · ${book.pageCount} стр.` : ''}
                </td>
                <td className="px-4 py-2.5 font-mono text-[11.5px] text-[#525d6b] tabular-nums whitespace-nowrap">
                  {formatLibraryDate(book.addedAt)}
                </td>
                <td className="px-4 py-2.5 whitespace-nowrap">
                  <span
                    className={
                      book.processingState === 'bpkg_ready'
                        ? 'font-semibold text-[#1b6541]'
                        : book.processingState === 'extracted'
                          ? 'font-semibold text-[#1e40af]'
                          : 'font-semibold text-[#9a5200]'
                    }
                  >
                    {book.processingLabel}
                  </span>
                </td>
                <td className="px-4 py-2.5 text-right whitespace-nowrap">
                  {canOpen ? (
                    <button
                      type="button"
                      onClick={() => onOpenBook(book)}
                      className="inline-flex items-center gap-1 rounded-[6px] bg-[#161b22] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#27303d]"
                    >
                      <span>Открыть</span>
                      <ArrowRight className="h-3 w-3" aria-hidden="true" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onProcessBook(book)}
                      className="inline-flex items-center gap-1 rounded-[6px] border border-[#dfe3e8] bg-white px-3 py-1.5 text-xs font-semibold text-[#161b22] hover:bg-[#f3f4f6]"
                    >
                      <Cpu className="h-3 w-3" aria-hidden="true" />
                      <span>Обработать</span>
                    </button>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
