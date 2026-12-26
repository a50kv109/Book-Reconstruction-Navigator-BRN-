import test from 'node:test';
import assert from 'node:assert/strict';
import { isValidSafeRelativePath, validateBookPackagePayload } from './bookPackageValidator';

test('accepts valid M0.2 manifest', () => {
  const result = validateBookPackagePayload('manifest', {
    book_id: 'book_a1b2c3d4e5f60718',
    title: 'Введение в основы механики',
    language: 'ru',
    languages: ['ru', 'en'],
    schema_version: '1.0.0',
    min_runtime_version: '1.0.0',
    package_profile: 'full',
    source_pdf_sha256: 'a1b2c3d4e5f60718293a4b5c6d7e8f90123456789abcdef0123456789abcdef0',
    created_at: '2026-12-26T08:00:00Z',
    page_count: 20,
  });

  assert.equal(result.valid, true);
  assert.equal(result.strictPassed, true);
  assert.equal(result.issues.length, 0);
});

test('flags language not in languages and invalid date-time (ISS-03, ISS-08)', () => {
  const result = validateBookPackagePayload('manifest', {
    book_id: 'book_a1b2c3d4e5f60718',
    title: 'Книга',
    language: 'uk',
    languages: ['ru', 'en'],
    schema_version: '1.0.0',
    min_runtime_version: '1.0.0',
    package_profile: 'compact',
    source_pdf_sha256: 'a1b2c3d4e5f60718293a4b5c6d7e8f90123456789abcdef0123456789abcdef0',
    created_at: 'not-a-date',
  });

  assert.equal(result.valid, true);
  assert.equal(result.strictPassed, false);
  const codes = result.issues.map((i) => i.code);
  assert.ok(codes.includes('ISS-03_LANGUAGE_NOT_IN_LIST'));
  assert.ok(codes.includes('ISS-08_INVALID_DATE_TIME'));
});

test('flags empty text_anchor and inverted bbox geometry (ISS-01, ISS-02)', () => {
  const result = validateBookPackagePayload('nodes', [
    {
      node_id: 'fig-01',
      type: 'figure',
      verification_status: 'verified',
      anchors: [{ anchor_type: 'region_anchor', page_index: 1, bbox: [0.8, 0.2, 0.2, 0.6] }],
    },
    {
      node_id: 'term-01',
      type: 'custom',
      verification_status: 'ambiguous',
      anchors: [{ anchor_type: 'text_anchor' }],
    },
  ]);

  const codes = result.issues.map((i) => i.code);
  assert.ok(codes.includes('ISS-02_INVALID_BBOX_GEOMETRY'));
  assert.ok(codes.includes('ISS-01_EMPTY_TEXT_ANCHOR'));
  assert.ok(codes.includes('ISS-05_CUSTOM_TYPE_REQUIRED'));
});

test('rejects self-hash and path traversal in package-integrity', () => {
  const result = validateBookPackagePayload('package-integrity', {
    algorithm: 'sha256',
    files: {
      'package-integrity.json': {
        sha256: '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef',
        size_bytes: 100,
      },
      '../escape.pdf': {
        sha256: '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef',
        size_bytes: 100,
      },
    },
  });

  assert.equal(result.valid, false);
  const codes = result.issues.map((i) => i.code);
  assert.ok(codes.includes('SELF_HASH_FORBIDDEN'));
  assert.ok(codes.includes('UNSAFE_ARCHIVE_PATH'));
});

test('validates safe relative archive paths including double dots inside filenames', () => {
  assert.equal(isValidSafeRelativePath('assets/figures/fig-01.webp'), true);
  assert.equal(isValidSafeRelativePath('assets/ch01..v2.webp'), true);
  assert.equal(isValidSafeRelativePath('../secret.txt'), false);
  assert.equal(isValidSafeRelativePath('/abs/path.json'), false);
  assert.equal(isValidSafeRelativePath('assets//double.webp'), false);
  assert.equal(isValidSafeRelativePath('./leading.json'), false);
  assert.equal(isValidSafeRelativePath('assets\\win.webp'), false);
});

test('detects dangling cross-file references and out-of-range page_index in bundle', () => {
  const result = validateBookPackagePayload('bundle', {
    manifest: {
      book_id: 'book_a1b2c3d4e5f60718',
      title: 'Test',
      language: 'ru',
      languages: ['ru'],
      schema_version: '1.0.0',
      min_runtime_version: '1.0.0',
      package_profile: 'full',
      source_pdf_sha256: 'a1b2c3d4e5f60718293a4b5c6d7e8f90123456789abcdef0123456789abcdef0',
      created_at: '2026-12-26T08:00:00Z',
      page_count: 10,
    },
    classification: {
      book_id: 'book_bbbbbbbbbbbbbbbb',
      categories: [{ tag: 'technical', confidence: 0.9, source: 'rule_based' }],
      ui_profile: ['toc', 'reader_pdf'],
    },
    toc: [{ node_id: 'ch-missing', title: 'Missing', children: [] }],
    nodes: [
      {
        node_id: 'ch-01',
        type: 'chapter',
        verification_status: 'verified',
        anchors: [{ anchor_type: 'page_anchor', page_index: 12 }],
      },
    ],
    relations: [
      {
        relation_id: 'rel-01',
        source_node_id: 'ch-01',
        target_node_id: 'ch-missing',
        type: 'references',
        verification_status: 'unverified',
      },
    ],
  });

  assert.equal(result.valid, false);
  const codes = result.issues.map((i) => i.code);
  assert.ok(codes.includes('BOOK_ID_MISMATCH'));
  assert.ok(codes.includes('DANGLING_TOC_NODE'));
  assert.ok(codes.includes('DANGLING_RELATION_TARGET'));
  assert.ok(codes.includes('PAGE_OUT_OF_RANGE'));
});
