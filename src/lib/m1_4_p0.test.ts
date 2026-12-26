import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { parseHttpRangeHeader } from './http/rangeStreaming';
import { classifyPageTextCoverage, summarizeDocumentTextCoverage } from './extraction/textCoverageRouter';
import {
  clampChunkSize,
  initOrResumeJobProgress,
  resolveJobProgressPath,
  runChunkedJobWithCheckpoint,
} from './jobs/jobProgressStore';
import type { ExtractedPage } from '../types/extraction';

function makePage(overrides: Partial<ExtractedPage>): ExtractedPage {
  return {
    page_index: 0,
    page_width: 595,
    page_height: 842,
    rotation: 0,
    has_text_layer: true,
    text_provider: 'native_pdf_text',
    raw_text: '',
    preview_image_path: null,
    text_blocks: [],
    images: [],
    ...overrides,
  };
}

test('M1.4 P0-A: parseHttpRangeHeader handles valid, suffix, open-ended, and unsatisfiable ranges', () => {
  assert.deepEqual(parseHttpRangeHeader(undefined, 1000), { kind: 'full' });
  assert.deepEqual(parseHttpRangeHeader('bytes=0-99', 1000), {
    kind: 'partial',
    start: 0,
    end: 99,
    length: 100,
  });
  assert.deepEqual(parseHttpRangeHeader('bytes=900-', 1000), {
    kind: 'partial',
    start: 900,
    end: 999,
    length: 100,
  });
  assert.deepEqual(parseHttpRangeHeader('bytes=900-5000', 1000), {
    kind: 'partial',
    start: 900,
    end: 999,
    length: 100,
  });
  assert.deepEqual(parseHttpRangeHeader('bytes=-200', 1000), {
    kind: 'partial',
    start: 800,
    end: 999,
    length: 200,
  });
  // Unsatisfiable cases
  assert.deepEqual(parseHttpRangeHeader('bytes=1000-1200', 1000), { kind: 'unsatisfiable' });
  assert.deepEqual(parseHttpRangeHeader('bytes=500-200', 1000), { kind: 'unsatisfiable' });
  assert.deepEqual(parseHttpRangeHeader('bytes=-0', 1000), { kind: 'unsatisfiable' });
  assert.deepEqual(parseHttpRangeHeader('bytes=0-10,20-30', 1000), { kind: 'unsatisfiable' });
  assert.deepEqual(parseHttpRangeHeader('items=0-10', 1000), { kind: 'unsatisfiable' });
});

test('M1.4 P0-B: Text Coverage Router classifies digital, scanned, corrupted, mixed, and unknown pages accurately', () => {
  const digital = classifyPageTextCoverage(
    makePage({
      page_index: 0,
      raw_text: 'Механика — раздел физики, изучающий движение тел и взаимодействия между ними. Законы Ньютона.',
    }),
  );
  assert.equal(digital.classification, 'digital_text');
  assert.equal(digital.recommended_action, 'use_native');

  const scanned = classifyPageTextCoverage(
    makePage({
      page_index: 1,
      has_text_layer: false,
      raw_text: '',
      images: [
        {
          image_id: 'p1_img0',
          page_index: 1,
          bbox: [20, 20, 575, 820],
          normalized_bbox: [0.03, 0.02, 0.97, 0.97],
          width: 1600,
          height: 2200,
          format: 'png',
          extracted_asset_path: null,
          sha256: null,
          extraction_method: 'pdf_xobject',
          caption_hint: null,
          verification_status: 'verified',
          classification_reason: 'scan',
          anchors: [],
          anchor_check: 'passed',
          anchor_issues: [],
        },
      ],
    }),
  );
  assert.equal(scanned.classification, 'scanned_page');
  assert.equal(scanned.recommended_action, 'run_ocr');

  const corrupted = classifyPageTextCoverage(
    makePage({
      page_index: 2,
      raw_text: 'Заголовок \u0000\u0000\u0000\u0000 и ещё \uFFFD\uFFFD\uFFFD повреждённый слой',
    }),
  );
  assert.equal(corrupted.classification, 'corrupted_text_layer');
  assert.equal(corrupted.recommended_action, 'redo_ocr');

  const mixed = classifyPageTextCoverage(
    makePage({
      page_index: 3,
      raw_text: 'Подпись к схеме: векторное сложение перемещений тела при криволинейном движении по траектории.',
      images: [
        {
          image_id: 'p3_img0',
          page_index: 3,
          bbox: [50, 200, 500, 550],
          normalized_bbox: [0.08, 0.24, 0.84, 0.65],
          width: 900,
          height: 700,
          format: 'png',
          extracted_asset_path: null,
          sha256: null,
          extraction_method: 'pdf_xobject',
          caption_hint: null,
          verification_status: 'verified',
          classification_reason: 'diagram',
          anchors: [],
          anchor_check: 'passed',
          anchor_issues: [],
        },
      ],
    }),
  );
  assert.equal(mixed.classification, 'mixed_page');
  assert.equal(mixed.recommended_action, 'use_native');

  const blank = classifyPageTextCoverage(makePage({ page_index: 4, raw_text: '', has_text_layer: false }));
  assert.equal(blank.classification, 'unknown');

  const summary = summarizeDocumentTextCoverage([
    makePage({ page_index: 0, raw_text: digital.metrics.char_count > 0 ? 'Обычный чистый цифровой текст страницы книги.' : '' }),
    makePage({ page_index: 1, raw_text: '', images: scanned.metrics.image_count > 0 ? [{ image_id: 'i', page_index: 1, bbox: [0, 0, 595, 842], normalized_bbox: [0, 0, 1, 1], width: 1000, height: 1400, format: 'png', extracted_asset_path: null, sha256: null, extraction_method: 'pdf_xobject', caption_hint: null, verification_status: 'verified', classification_reason: '', anchors: [], anchor_check: 'passed', anchor_issues: [] }] : [] }),
  ]);
  assert.deepEqual(summary.digital_pages, [0]);
  assert.deepEqual(summary.ocr_candidate_pages, [1]);
});

test('M1.4 P0-C: Checkpoint/resume processes in chunks, pauses, retries only failed/pending, and resets on SHA mismatch', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bpkg-job-'));
  const bookId = 'book_15d6c47d88431813';
  const shaV1 = '15d6c47d88431813b568e2c05af3230c6e6a0b23ae2058041157082e514102b6';
  const shaV2 = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';

  try {
    assert.equal(clampChunkSize(2), 10);
    assert.equal(clampChunkSize(99), 25);
    assert.equal(clampChunkSize(12), 12);
    assert.throws(() => resolveJobProgressPath(tmpDir, '../evil'));

    // First run: 24 pages, chunk size 10, stop after 1 chunk (10 pages), fail page 4
    const run1 = await runChunkedJobWithCheckpoint({
      jobsBaseDir: tmpDir,
      bookId,
      sourceSha256: shaV1,
      processorVersion: '1.4.0',
      pageCount: 24,
      chunkSize: 10,
      stopAfterChunks: 1,
      processPage: async (pageIndex) => {
        if (pageIndex === 4) throw new Error('Simulated timeout on page 4');
        return { coverageClass: 'digital_text' };
      },
    });
    assert.equal(run1.interrupted, true);
    assert.equal(run1.state.status, 'paused');
    assert.equal(run1.state.completed_count, 9);
    assert.equal(run1.state.failed_count, 1);
    assert.equal(run1.state.pending_count, 14);

    // Resume: must process ONLY page 4 (failed) + pages 10..23 (pending)
    const retried: number[] = [];
    const run2 = await runChunkedJobWithCheckpoint({
      jobsBaseDir: tmpDir,
      bookId,
      sourceSha256: shaV1,
      processorVersion: '1.4.0',
      pageCount: 24,
      chunkSize: 10,
      processPage: async (pageIndex) => {
        retried.push(pageIndex);
        return { coverageClass: 'digital_text' };
      },
    });
    assert.equal(run2.resumed, true);
    assert.equal(run2.interrupted, false);
    assert.equal(run2.state.status, 'completed');
    assert.equal(run2.state.completed_count, 24);
    assert.equal(run2.state.failed_count, 0);
    assert.equal(retried.includes(0), false, 'completed page 0 must not be reprocessed');
    assert.equal(retried.includes(4), true, 'failed page 4 must be retried');
    assert.equal(retried.length, 15);

    // Stale checkpoint protection when source SHA-256 changes
    const staleCheck = initOrResumeJobProgress({
      jobsBaseDir: tmpDir,
      bookId,
      sourceSha256: shaV2,
      processorVersion: '1.4.0',
      pageCount: 24,
      chunkSize: 10,
    });
    assert.equal(staleCheck.resumed, false);
    assert.ok(staleCheck.reset_reason?.includes('SHA-256'));
    assert.equal(staleCheck.state.pending_count, 24);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
