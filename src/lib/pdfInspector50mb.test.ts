import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_MAX_PDF_SIZE_BYTES,
  inspectPdfBuffer,
  PdfValidationError,
} from './pdfInspector';

const MINIMAL_PDF_BODY =
  '%PDF-1.4\n' +
  '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n' +
  '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n' +
  '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] >>\nendobj\n' +
  'xref\n0 4\n' +
  '0000000000 65535 f \n' +
  '0000000009 00000 n \n' +
  '0000000058 00000 n \n' +
  '0000000115 00000 n \n' +
  'trailer\n<< /Size 4 /Root 1 0 R >>\nstartxref\n185\n%%EOF\n';

function createPaddedPdfBuffer(targetSizeBytes: number): Buffer {
  const header = '%PDF-1.4\n';
  const trailerAndObjects =
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n' +
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n' +
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] >>\nendobj\n' +
    'xref\n0 4\n' +
    '0000000000 65535 f \n' +
    '0000000009 00000 n \n' +
    '0000000058 00000 n \n' +
    '0000000115 00000 n \n' +
    'trailer\n<< /Size 4 /Root 1 0 R >>\nstartxref\n185\n%%EOF\n';

  const fixedLength = Buffer.byteLength(header, 'latin1') + Buffer.byteLength(trailerAndObjects, 'latin1');
  if (targetSizeBytes <= fixedLength) {
    return Buffer.from(MINIMAL_PDF_BODY, 'latin1');
  }

  const commentLength = targetSizeBytes - fixedLength;
  const commentLine = '%' + 'A'.repeat(Math.max(0, commentLength - 2)) + '\n';
  return Buffer.concat([
    Buffer.from(header, 'latin1'),
    Buffer.from(commentLine, 'latin1'),
    Buffer.from(trailerAndObjects, 'latin1'),
  ]);
}

test('DEFAULT_MAX_PDF_SIZE_BYTES is configured to exactly 50 MB', () => {
  assert.equal(DEFAULT_MAX_PDF_SIZE_BYTES, 50 * 1024 * 1024);
  assert.equal(DEFAULT_MAX_PDF_SIZE_BYTES, 52428800);
});

test('inspectPdfBuffer accepts PDFs up to 50 MB under default configuration', () => {
  const buf50Mb = createPaddedPdfBuffer(50 * 1024 * 1024);
  assert.equal(buf50Mb.length, 52428800);

  const result = inspectPdfBuffer(buf50Mb, 'technical_manual_50mb.pdf');
  assert.equal(result.sizeBytes, 52428800);
  assert.equal(result.hasEofMarker, true);
  assert.equal(result.hasXref, true);
  assert.equal(result.isEncrypted, false);
  assert.match(result.bookId, /^book_[a-f0-9]{16}$/);
});

test('inspectPdfBuffer rejects PDFs strictly exceeding 50 MB with descriptive error', () => {
  const buf50MbPlus1 = createPaddedPdfBuffer(50 * 1024 * 1024 + 1);
  assert.equal(buf50MbPlus1.length, 52428801);

  assert.throws(
    () => inspectPdfBuffer(buf50MbPlus1, 'oversized_50mb.pdf'),
    (err: unknown) => {
      assert(err instanceof PdfValidationError);
      assert.equal(err.code, 'FILE_TOO_LARGE');
      assert.match(err.message, /50 МБ/);
      return true;
    },
  );
});

test('configurable size limit supports dynamic env overrides (e.g. 10 MB or 100 MB)', () => {
  const buf15Mb = createPaddedPdfBuffer(15 * 1024 * 1024);

  // Rejected when limit is lowered to 10 MB
  assert.throws(
    () => inspectPdfBuffer(buf15Mb, 'book_15mb.pdf', 10 * 1024 * 1024),
    (err: unknown) => err instanceof PdfValidationError && err.code === 'FILE_TOO_LARGE',
  );

  // Accepted under default 50 MB
  const resultDefault = inspectPdfBuffer(buf15Mb, 'book_15mb.pdf');
  assert.equal(resultDefault.sizeBytes, 15 * 1024 * 1024);

  // High override: 60 MB accepted when explicitly configured with 100 MB limit
  const buf60Mb = createPaddedPdfBuffer(60 * 1024 * 1024);
  const resultHigh = inspectPdfBuffer(buf60Mb, 'book_60mb.pdf', 100 * 1024 * 1024);
  assert.equal(resultHigh.sizeBytes, 60 * 1024 * 1024);
});

test('PDF size scale matrix (10 MB, 25 MB, 40 MB, 50 MB) processes deterministically', () => {
  const testMatrix = [
    { label: '10 MB', size: 10 * 1024 * 1024, shouldPass: true },
    { label: '25 MB', size: 25 * 1024 * 1024, shouldPass: true },
    { label: '40 MB', size: 40 * 1024 * 1024, shouldPass: true },
    { label: '50 MB', size: 50 * 1024 * 1024, shouldPass: true },
    { label: '50.1 MB', size: Math.floor(50.1 * 1024 * 1024), shouldPass: false },
  ];

  for (const item of testMatrix) {
    const buf = createPaddedPdfBuffer(item.size);
    if (item.shouldPass) {
      const res = inspectPdfBuffer(buf, `scale_${item.label.replace(/\s+/g, '_')}.pdf`);
      assert.equal(res.sizeBytes, item.size);
      assert.ok(res.sha256.length === 64);
    } else {
      assert.throws(
        () => inspectPdfBuffer(buf, `scale_${item.label.replace(/\s+/g, '_')}.pdf`),
        (err: unknown) => err instanceof PdfValidationError && err.code === 'FILE_TOO_LARGE',
      );
    }
  }
});
