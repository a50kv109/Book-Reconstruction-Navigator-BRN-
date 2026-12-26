import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildLibraryCatalog,
  filterLibraryBooks,
  formatLibraryBytes,
  KNOWN_TEST_FIXTURE_BOOK_ID,
  KNOWN_TEST_FIXTURE_SHA256,
  sortLibraryBooks,
} from './libraryCatalog';
import type { PdfDocumentRecord } from '../types/factory';
import type { ExtractionResultListItem } from '../types/extraction';
import type { BpkgBuildSummary } from '../types/dualRepresentation';

const sampleIntake: PdfDocumentRecord = {
  id: 'intake-1',
  originalName: 'mechanics_notes.pdf',
  mimeType: 'application/pdf',
  sizeBytes: 2_500_000,
  sha256: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
  bookId: 'book_aaaaaaaaaaaaaaaa',
  pdfVersion: '1.7',
  estimatedPageCount: 42,
  pageCountSource: 'pages_tree_count',
  isEncrypted: false,
  hasEofMarker: true,
  hasXref: true,
  metadata: {
    title: 'Конспект по механике',
    author: 'И. И. Петров',
  },
  uploadedAt: '2026-12-26T10:00:00.000Z',
  duplicateOfExisting: false,
};

const fixtureExtraction: ExtractionResultListItem = {
  book_id: KNOWN_TEST_FIXTURE_BOOK_ID,
  document_id: 'doc_fixture',
  source_file_name: 'intro_mechanics_test_book.pdf',
  source_sha256: KNOWN_TEST_FIXTURE_SHA256,
  title: 'Введение в основы механики: учебное пособие',
  page_count: 24,
  text_block_count: 349,
  image_count: 7,
  engine: 'pdfjs_dist_node',
  extracted_at: '2026-12-26T09:00:00.000Z',
};

const fixtureBpkg: BpkgBuildSummary = {
  book_id: KNOWN_TEST_FIXTURE_BOOK_ID,
  package_profile: 'full',
  file_name: `${KNOWN_TEST_FIXTURE_BOOK_ID}.bpkg`,
  size_bytes: 9_511_257,
  package_sha256: 'bbbb',
  source_pdf_sha256: KNOWN_TEST_FIXTURE_SHA256,
  entry_count: 15,
  has_source_pdf: true,
  has_search_db: true,
  search_docs_indexed: 237,
  assets_count: 7,
  nodes_count: 283,
  toc_count: 11,
  relations_count: 0,
  created_at: '2026-12-26T09:41:00.000Z',
  download_url: `/api/bpkg/download/${KNOWN_TEST_FIXTURE_BOOK_ID}`,
  integrity_verified: true,
  schema_valid: true,
  strict_schema_passed: true,
  warning_count: 0,
  error_count: 0,
};

test('buildLibraryCatalog merges real sources and clearly separates test fixture', () => {
  const catalog = buildLibraryCatalog({
    intakeFiles: [sampleIntake],
    extractions: [fixtureExtraction],
    packages: [fixtureBpkg],
  });

  assert.equal(catalog.length, 2);

  const userBook = catalog.find((b) => b.bookId === 'book_aaaaaaaaaaaaaaaa');
  assert.ok(userBook);
  assert.equal(userBook.isTestFixture, false);
  assert.equal(userBook.title, 'Конспект по механике');
  assert.equal(userBook.author, 'И. И. Петров');
  assert.equal(userBook.processingState, 'uploaded');
  assert.equal(userBook.coverUrl, null);
  assert.equal(userBook.formatLabel, 'PDF');

  const testBook = catalog.find((b) => b.bookId === KNOWN_TEST_FIXTURE_BOOK_ID);
  assert.ok(testBook);
  assert.equal(testBook.isTestFixture, true);
  assert.equal(testBook.processingState, 'bpkg_ready');
  assert.equal(testBook.formatLabel, 'PDF + .bpkg');
  assert.ok(testBook.coverUrl?.includes('/pages/0/preview'));
});

test('filterLibraryBooks separates user books, test fixtures, status, and search query', () => {
  const catalog = buildLibraryCatalog({
    intakeFiles: [sampleIntake],
    extractions: [fixtureExtraction],
    packages: [fixtureBpkg],
  });

  assert.equal(
    filterLibraryBooks(catalog, { collection: 'user_books', query: '' }).length,
    1,
  );
  assert.equal(
    filterLibraryBooks(catalog, { collection: 'test_fixtures', query: '' }).length,
    1,
  );
  assert.equal(
    filterLibraryBooks(catalog, { collection: 'all', query: '', showTestFixturesInAll: false }).length,
    1,
  );
  assert.equal(
    filterLibraryBooks(catalog, { collection: 'needs_processing', query: '' })[0]?.bookId,
    'book_aaaaaaaaaaaaaaaa',
  );
  assert.equal(
    filterLibraryBooks(catalog, { collection: 'bpkg_ready', query: '' })[0]?.bookId,
    KNOWN_TEST_FIXTURE_BOOK_ID,
  );
  assert.equal(
    filterLibraryBooks(catalog, { collection: 'all', query: 'петров' })[0]?.bookId,
    'book_aaaaaaaaaaaaaaaa',
  );
});

test('sortLibraryBooks and formatLibraryBytes behave deterministically', () => {
  const catalog = buildLibraryCatalog({
    intakeFiles: [sampleIntake],
    extractions: [fixtureExtraction],
    packages: [fixtureBpkg],
  });

  const byTitle = sortLibraryBooks(catalog, 'title');
  assert.equal(byTitle[0].title, 'Введение в основы механики: учебное пособие');

  const byStatus = sortLibraryBooks(catalog, 'status');
  assert.equal(byStatus[0].processingState, 'bpkg_ready');

  assert.equal(formatLibraryBytes(null), '—');
  assert.equal(formatLibraryBytes(512), '512 Б');
  assert.equal(formatLibraryBytes(2_500_000), '2.38 МБ');
});
