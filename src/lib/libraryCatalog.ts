import type { PdfDocumentRecord } from '../types/factory';
import type { ExtractionResultListItem } from '../types/extraction';
import type { BookProjectState, BpkgBuildSummary } from '../types/dualRepresentation';
import type {
  BookProcessingState,
  LibraryBook,
  LibraryCollection,
  LibrarySortMode,
} from '../types/library';

export const KNOWN_TEST_FIXTURE_SHA256 =
  '15d6c47d88431813b568e2c05af3230c6e6a0b23ae2058041157082e514102b6';

export const KNOWN_TEST_FIXTURE_BOOK_ID = 'book_15d6c47d88431813';

function cleanFilenameToTitle(fileName: string): string {
  return fileName
    .replace(/\.pdf$/i, '')
    .replace(/\.bpkg$/i, '')
    .replace(/[_]+/g, ' ')
    .trim();
}

export function isKnownTestFixtureBook(params: {
  bookId: string;
  sourceSha256?: string | null;
  sourceFileName?: string | null;
}): boolean {
  if (params.sourceSha256 && params.sourceSha256 === KNOWN_TEST_FIXTURE_SHA256) {
    return true;
  }
  if (params.bookId === KNOWN_TEST_FIXTURE_BOOK_ID) {
    return true;
  }
  const lowerName = (params.sourceFileName ?? '').toLowerCase();
  return lowerName === 'intro_mechanics_test_book.pdf';
}

function getProcessingLabel(state: BookProcessingState): string {
  switch (state) {
    case 'bpkg_ready':
      return 'Готов .bpkg';
    case 'extracted':
      return 'Извлечена структура';
    case 'imported_bpkg':
      return 'Импортирован .bpkg';
    case 'uploaded':
      return 'Ожидает обработки';
  }
}

export function buildLibraryCatalog(input: {
  intakeFiles: PdfDocumentRecord[];
  extractions: ExtractionResultListItem[];
  packages: BpkgBuildSummary[];
  projectsByBookId?: Record<string, BookProjectState>;
}): LibraryBook[] {
  const intakeByBookId = new Map<string, PdfDocumentRecord>();
  for (const doc of input.intakeFiles) {
    const existing = intakeByBookId.get(doc.bookId);
    if (!existing || doc.uploadedAt.localeCompare(existing.uploadedAt) > 0) {
      intakeByBookId.set(doc.bookId, doc);
    }
  }

  const extractionByBookId = new Map<string, ExtractionResultListItem>();
  for (const ext of input.extractions) {
    extractionByBookId.set(ext.book_id, ext);
  }

  const packageByBookId = new Map<string, BpkgBuildSummary>();
  for (const pkg of input.packages) {
    packageByBookId.set(pkg.book_id, pkg);
  }

  const allBookIds = new Set<string>([
    ...intakeByBookId.keys(),
    ...extractionByBookId.keys(),
    ...packageByBookId.keys(),
  ]);

  const books: LibraryBook[] = [];

  for (const bookId of allBookIds) {
    const intake = intakeByBookId.get(bookId);
    const extraction = extractionByBookId.get(bookId);
    const pkg = packageByBookId.get(bookId);
    const project = input.projectsByBookId?.[bookId];

    const hasIntake = Boolean(intake);
    const hasExtraction = Boolean(extraction);
    const hasBpkg = Boolean(pkg);

    let processingState: BookProcessingState = 'uploaded';
    if (hasBpkg && hasExtraction) {
      processingState = 'bpkg_ready';
    } else if (hasBpkg && !hasExtraction) {
      processingState = 'imported_bpkg';
    } else if (hasExtraction) {
      processingState = 'extracted';
    }

    const sourceFileName =
      extraction?.source_file_name ||
      intake?.originalName ||
      pkg?.file_name ||
      `${bookId}.pdf`;

    const sourceSha256 =
      extraction?.source_sha256 ||
      intake?.sha256 ||
      pkg?.source_pdf_sha256 ||
      null;

    const rawTitle =
      extraction?.title?.trim() ||
      intake?.metadata?.title?.trim() ||
      cleanFilenameToTitle(sourceFileName);

    const author = intake?.metadata?.author?.trim() || null;

    const formatLabel = hasBpkg
      ? hasIntake || pkg?.has_source_pdf
        ? 'PDF + .bpkg'
        : '.bpkg'
      : 'PDF';

    const sizeBytes = intake?.sizeBytes ?? pkg?.size_bytes ?? null;
    const pageCount = extraction?.page_count ?? intake?.estimatedPageCount ?? null;

    const timestamps = [
      intake?.uploadedAt,
      extraction?.extracted_at,
      pkg?.created_at,
      project?.updated_at,
    ].filter((t): t is string => Boolean(t));
    timestamps.sort((a, b) => b.localeCompare(a));
    const addedAt = timestamps[0] ?? null;

    const coverUrl = hasExtraction
      ? `/api/extraction/results/${encodeURIComponent(bookId)}/pages/0/preview`
      : null;

    const isTestFixture = isKnownTestFixtureBook({
      bookId,
      sourceSha256,
      sourceFileName,
    });

    let readingProgress: LibraryBook['readingProgress'] = null;
    if (project && pageCount && pageCount > 0) {
      const clampedPage = Math.max(0, Math.min(pageCount - 1, project.user_data.last_page_index ?? 0));
      const percent = Math.round(((clampedPage + 1) / pageCount) * 100);
      readingProgress = {
        lastPageIndex: clampedPage,
        pageCount,
        percent,
        bookmarkCount: project.user_data.bookmarks?.length ?? 0,
        updatedAt: project.updated_at,
      };
    } else if (hasExtraction && pageCount && pageCount > 0) {
      readingProgress = {
        lastPageIndex: 0,
        pageCount,
        percent: Math.round((1 / pageCount) * 100),
        bookmarkCount: 0,
        updatedAt: extraction?.extracted_at ?? '',
      };
    }

    books.push({
      bookId,
      intakeId: intake?.id ?? null,
      title: rawTitle || bookId,
      author,
      sourceFileName,
      sourceSha256,
      formatLabel,
      sizeBytes,
      pageCount,
      addedAt,
      coverUrl,
      processingState,
      processingLabel: getProcessingLabel(processingState),
      hasIntake,
      hasExtraction,
      hasBpkg,
      isTestFixture,
      readingProgress,
    });
  }

  return sortLibraryBooks(books, 'recent');
}

export function filterLibraryBooks(
  books: LibraryBook[],
  options: {
    collection: LibraryCollection;
    query: string;
    showTestFixturesInAll?: boolean;
  },
): LibraryBook[] {
  const showTests = options.showTestFixturesInAll ?? true;
  const q = options.query.trim().toLowerCase();

  return books.filter((book) => {
    if (options.collection === 'all') {
      if (!showTests && book.isTestFixture) return false;
    } else if (options.collection === 'user_books') {
      if (book.isTestFixture) return false;
    } else if (options.collection === 'test_fixtures') {
      if (!book.isTestFixture) return false;
    } else if (options.collection === 'needs_processing') {
      if (book.processingState !== 'uploaded') return false;
    } else if (options.collection === 'bpkg_ready') {
      if (!book.hasBpkg) return false;
    } else if (options.collection === 'recent') {
      if (!showTests && book.isTestFixture) return false;
    }

    if (!q) return true;
    const haystack = [
      book.title,
      book.author ?? '',
      book.sourceFileName,
      book.bookId,
      book.formatLabel,
      book.processingLabel,
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(q);
  });
}

const STATUS_SORT_ORDER: Record<BookProcessingState, number> = {
  bpkg_ready: 0,
  extracted: 1,
  imported_bpkg: 2,
  uploaded: 3,
};

export function sortLibraryBooks(books: LibraryBook[], sortBy: LibrarySortMode): LibraryBook[] {
  const copy = [...books];
  copy.sort((a, b) => {
    if (sortBy === 'title') {
      return a.title.localeCompare(b.title, 'ru');
    }
    if (sortBy === 'author') {
      const aAuth = a.author ?? '\uffff';
      const bAuth = b.author ?? '\uffff';
      const cmp = aAuth.localeCompare(bAuth, 'ru');
      return cmp !== 0 ? cmp : a.title.localeCompare(b.title, 'ru');
    }
    if (sortBy === 'status') {
      const diff = STATUS_SORT_ORDER[a.processingState] - STATUS_SORT_ORDER[b.processingState];
      return diff !== 0 ? diff : a.title.localeCompare(b.title, 'ru');
    }
    // 'recent' — user books before test fixture if timestamps are absent, otherwise newest first
    const aTime = a.addedAt ?? '';
    const bTime = b.addedAt ?? '';
    if (aTime !== bTime) return bTime.localeCompare(aTime);
    return a.title.localeCompare(b.title, 'ru');
  });
  return copy;
}

export function formatLibraryBytes(bytes: number | null): string {
  if (bytes === null || !Number.isFinite(bytes)) return '—';
  if (bytes < 1024) return `${bytes} Б`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} КБ`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} МБ`;
}

export function formatLibraryDate(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('ru-RU', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}
