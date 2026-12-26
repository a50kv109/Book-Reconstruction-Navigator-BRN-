import test from 'node:test';
import assert from 'node:assert/strict';
import { inspectPdfBuffer, PdfValidationError, sanitizeOriginalFilename } from './pdfInspector';

const MINIMAL_PDF = Buffer.from(
  '%PDF-1.5\n' +
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n' +
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R 4 0 R] /Count 2 >>\nendobj\n' +
    '3 0 obj\n<< /Type /Page /Parent 2 0 R >>\nendobj\n' +
    '4 0 obj\n<< /Type /Page /Parent 2 0 R >>\nendobj\n' +
    '5 0 obj\n<< /Title (Mechanics Intro) /Author (Test Author) >>\nendobj\n' +
    'xref\n0 6\n0000000000 65535 f \n' +
    'trailer\n<< /Size 6 /Root 1 0 R /Info 5 0 R >>\n' +
    'startxref\n280\n' +
    '%%EOF\n',
  'latin1',
);

function encodeUtf16BeHex(value: string): string {
  const bom = Buffer.from([0xfe, 0xff]);
  const le = Buffer.from(value, 'utf16le');
  const be = Buffer.alloc(le.length);
  for (let i = 0; i + 1 < le.length; i += 2) {
    be[i] = le[i + 1];
    be[i + 1] = le[i];
  }
  return `<${Buffer.concat([bom, be]).toString('hex').toUpperCase()}>`;
}

test('inspects valid minimal PDF deterministically', () => {
  const first = inspectPdfBuffer(MINIMAL_PDF, 'mechanics.pdf', { mimeType: 'application/pdf' });
  const second = inspectPdfBuffer(MINIMAL_PDF, 'mechanics.pdf', { mimeType: 'application/pdf' });

  assert.equal(first.originalName, 'mechanics.pdf');
  assert.equal(first.mimeType, 'application/pdf');
  assert.equal(first.pdfVersion, '1.5');
  assert.equal(first.estimatedPageCount, 2);
  assert.equal(first.pageCountSource, 'pages_tree_count');
  assert.equal(first.isEncrypted, false);
  assert.equal(first.hasEofMarker, true);
  assert.equal(first.hasXref, true);
  assert.equal(first.metadata.title, 'Mechanics Intro');
  assert.equal(first.metadata.author, 'Test Author');
  assert.equal(first.sha256, second.sha256);
  assert.equal(first.bookId, `book_${first.sha256.slice(0, 16)}`);
});

test('decodes UTF-16BE Cyrillic metadata referenced indirectly from /Info', () => {
  const title = 'Введение в основы механики: учебное пособие';
  const subject = 'Синтетический тест PDF Intake';
  const pdf = Buffer.from(
    '%PDF-1.5\n' +
      '1 0 obj\n<< /Type /Catalog /Pages 2 0 R /Outlines 6 0 R >>\nendobj\n' +
      '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n' +
      '3 0 obj\n<< /Type /Page /Parent 2 0 R >>\nendobj\n' +
      '4 0 obj\n<< /Title 7 0 R /Subject ' +
      encodeUtf16BeHex(subject) +
      ' >>\nendobj\n' +
      '6 0 obj\n<< /Title (Outline Bookmark Trap) >>\nendobj\n' +
      '7 0 obj\n' +
      encodeUtf16BeHex(title) +
      '\nendobj\n' +
      'xref\n0 8\n0000000000 65535 f \n' +
      'trailer\n<< /Size 8 /Root 1 0 R /Info 4 0 R >>\n' +
      'startxref\n320\n' +
      '%%EOF\n',
    'latin1',
  );

  const result = inspectPdfBuffer(pdf, 'cyrillic.pdf');
  assert.equal(result.metadata.title, title);
  assert.equal(result.metadata.subject, subject);
  assert.equal(result.estimatedPageCount, 1);
  assert.equal(result.pageCountSource, 'pages_tree_count');
});

test('detects encrypted PDF marker', () => {
  const encryptedPdf = Buffer.from(
    '%PDF-1.7\n1 0 obj\n<< /Type /Page >>\nendobj\n2 0 obj\n<< /Encrypt 3 0 R >>\nendobj\n' +
      'xref\n0 3\n0000000000 65535 f \n' +
      'trailer\n<< /Size 3 >>\nstartxref\n80\n%%EOF\n',
    'latin1',
  );
  const result = inspectPdfBuffer(encryptedPdf, 'locked.pdf');
  assert.equal(result.isEncrypted, true);
  assert.equal(result.pdfVersion, '1.7');
});

test('rejects invalid extension, MIME type, magic bytes, empty, oversized, and corrupted PDFs', () => {
  assert.throws(
    () => inspectPdfBuffer(MINIMAL_PDF, 'notes.txt'),
    (err: unknown) => err instanceof PdfValidationError && err.code === 'INVALID_EXTENSION',
  );

  assert.throws(
    () => inspectPdfBuffer(MINIMAL_PDF, 'wrong-mime.pdf', { mimeType: 'text/plain' }),
    (err: unknown) => err instanceof PdfValidationError && err.code === 'INVALID_MIME_TYPE',
  );

  assert.throws(
    () => inspectPdfBuffer(Buffer.from('not a pdf', 'utf8'), 'fake.pdf'),
    (err: unknown) => err instanceof PdfValidationError && err.code === 'INVALID_MAGIC_BYTES',
  );

  assert.throws(
    () => inspectPdfBuffer(Buffer.alloc(0), 'empty.pdf'),
    (err: unknown) => err instanceof PdfValidationError && err.code === 'EMPTY_FILE',
  );

  assert.throws(
    () => inspectPdfBuffer(MINIMAL_PDF, 'big.pdf', 32),
    (err: unknown) => err instanceof PdfValidationError && err.code === 'FILE_TOO_LARGE',
  );

  assert.throws(
    () => inspectPdfBuffer(Buffer.from('%PDF-1.5\n1 0 obj\n<< /Type /Catalog >>\n', 'latin1'), 'truncated.pdf'),
    (err: unknown) => err instanceof PdfValidationError && err.code === 'CORRUPTED_PDF',
  );

  assert.throws(
    () => inspectPdfBuffer(Buffer.from('%PDF-1.5\ngarbage without xref\n%%EOF\n', 'latin1'), 'broken.pdf'),
    (err: unknown) => err instanceof PdfValidationError && err.code === 'CORRUPTED_PDF',
  );
});

test('sanitizes filenames containing directories or control chars', () => {
  assert.equal(sanitizeOriginalFilename('../../evil\\book\u0000name.pdf'), 'bookname.pdf');
  assert.equal(sanitizeOriginalFilename(''), 'document.pdf');
});
