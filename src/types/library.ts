export type AppSection = 'library' | 'workspace' | 'processing' | 'diagnostics' | 'settings';

export type LibraryCollection =
  | 'all'
  | 'user_books'
  | 'recent'
  | 'needs_processing'
  | 'bpkg_ready'
  | 'test_fixtures';

export type LibraryViewMode = 'grid' | 'list';
export type LibrarySortMode = 'recent' | 'title' | 'author' | 'status';

export type BookProcessingState =
  | 'bpkg_ready'
  | 'extracted'
  | 'uploaded'
  | 'imported_bpkg';

export interface BookReadingProgress {
  lastPageIndex: number;
  pageCount: number;
  percent: number;
  bookmarkCount: number;
  updatedAt: string;
}

export interface LibraryBook {
  bookId: string;
  intakeId: string | null;
  title: string;
  author: string | null;
  sourceFileName: string;
  sourceSha256: string | null;
  formatLabel: string;
  sizeBytes: number | null;
  pageCount: number | null;
  addedAt: string | null;
  coverUrl: string | null;
  processingState: BookProcessingState;
  processingLabel: string;
  hasIntake: boolean;
  hasExtraction: boolean;
  hasBpkg: boolean;
  isTestFixture: boolean;
  readingProgress: BookReadingProgress | null;
}

export interface AppUiSettings {
  defaultLibraryView: LibraryViewMode;
  defaultLibrarySort: LibrarySortMode;
  showTestFixturesInAll: boolean;
}
