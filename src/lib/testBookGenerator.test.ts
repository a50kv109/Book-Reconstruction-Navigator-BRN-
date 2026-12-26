import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { generateMechanicsTestBookPdf, TEST_BOOK_FILE_NAME, TEST_BOOK_TITLE } from './testBookGenerator';
import { inspectPdfBuffer } from './pdfInspector';

test('generates a valid 4-5 MB 24-page Russian mechanics test PDF', async () => {
  const generated = await generateMechanicsTestBookPdf();
  const fourMb = 4 * 1024 * 1024;
  const fiveMb = 5 * 1024 * 1024;

  assert.equal(generated.fileName, TEST_BOOK_FILE_NAME);
  assert.equal(generated.title, TEST_BOOK_TITLE);
  assert.ok(
    generated.sizeBytes >= fourMb && generated.sizeBytes <= fiveMb,
    `Expected size between 4 MB and 5 MB, got ${generated.sizeBytes} bytes`,
  );
  assert.equal(generated.buffer.length, generated.sizeBytes);
  assert.equal(generated.pageCount, 24);
  assert.equal(generated.buffer.subarray(0, 5).toString('ascii'), '%PDF-');

  const expectedSha = createHash('sha256').update(generated.buffer).digest('hex');
  assert.equal(generated.sha256, expectedSha);
  assert.equal(generated.bookId, `book_${expectedSha.slice(0, 16)}`);

  const inspected = inspectPdfBuffer(generated.buffer, generated.fileName, {
    mimeType: 'application/pdf',
  });
  assert.equal(inspected.sha256, generated.sha256);
  assert.equal(inspected.bookId, generated.bookId);
  assert.equal(inspected.estimatedPageCount, 24);
  assert.equal(inspected.pageCountSource, 'pages_tree_count');
  assert.equal(inspected.isEncrypted, false);
  assert.equal(inspected.hasEofMarker, true);
  assert.equal(inspected.hasXref, true);
  assert.equal(inspected.metadata.title, TEST_BOOK_TITLE);
});
