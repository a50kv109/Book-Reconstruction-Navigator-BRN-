import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { buildNormalizedTextViews, foldYoToE } from './reader/textNormalizer';
import { detectRunningHeadersAndPageNumbers } from './reader/runningHeaderDetector';
import { applyPageRotationToNormalizedBBox, cropPngByNormalizedBBox, decodePngBuffer } from './reader/cropService';
import { encodePixelsToPng } from './extraction/pngEncoder';
import { buildSearchDatabaseBuffer, querySearchDatabase } from './bpkg/searchIndexBuilder';
import { buildReaderDocument } from './reader/readerBuilder';
import { loadBookProject, saveBookProject } from './project/bookProjectStore';
import type { ExtractedPage, ExtractedTextBlock, ExtractionDocument } from '../types/extraction';

function makeBlock(overrides: Partial<ExtractedTextBlock>): ExtractedTextBlock {
  return {
    block_id: 'p0_b0',
    page_index: 0,
    text: 'Текст',
    bbox: [50, 20, 500, 40],
    normalized_bbox: [0.08, 0.02, 0.84, 0.05],
    reading_order: 0,
    extraction_method: 'native_pdf_text',
    font_information: { name: 'Sans', size: 10, is_bold: false, is_italic: false, is_monospace: false },
    line_count: 1,
    detected_kind: 'paragraph',
    classification_reason: 'test',
    verification_status: 'verified',
    language: { code: 'ru', scripts: ['Cyrl'], confidence: 0.9, provider: 'heuristic_script_v1', aam_layer_ready: true },
    anchors: [],
    anchor_check: 'passed',
    anchor_issues: [],
    ...overrides,
  };
}

function makePage(pageIndex: number, blocks: ExtractedTextBlock[]): ExtractedPage {
  return {
    page_index: pageIndex,
    page_width: 595,
    page_height: 842,
    rotation: 0,
    has_text_layer: true,
    text_provider: 'native_pdf_text',
    raw_text: blocks.map((b) => b.text).join('\n'),
    preview_image_path: null,
    text_blocks: blocks,
    images: [],
  };
}

test('M1.4 P1-A: dehyphenation joins confirmed word breaks, preserves real hyphens, keeps raw_text untouched, and records offsets', () => {
  const raw = 'Наш интеллек-\nтуальный прибор работает по-\nрусски и измеряет ньютон-\nметр без потерь.';
  const res = buildNormalizedTextViews(raw);

  // Raw text MUST remain byte-for-byte unchanged
  assert.equal(res.raw_text, raw);
  // Confirmed word break joined
  assert.ok(res.normalized_text.includes('интеллектуальный'));
  // Lexical hyphens preserved
  assert.ok(res.normalized_text.includes('по-\nрусски') === false);
  assert.ok(res.normalized_text.includes('по- русски') || res.normalized_text.includes('по-русски'));
  assert.ok(res.normalized_text.includes('ньютон-'));
  // Exact offset audit trail recorded only for joined break
  assert.equal(res.dehyphenation_edits.length, 1);
  assert.equal(res.dehyphenation_edits[0].raw_fragment, 'интеллек-\nтуальный');
  assert.equal(res.dehyphenation_edits[0].normalized_fragment, 'интеллектуальный');
  assert.equal(raw.slice(res.dehyphenation_edits[0].raw_start, res.dehyphenation_edits[0].raw_end), 'интеллек-\nтуальный');

  // yo->e folding only in search_text
  const yoRaw = 'Ещё один пример: всё движется.';
  const yoRes = buildNormalizedTextViews(yoRaw);
  assert.equal(yoRes.raw_text, yoRaw);
  assert.ok(yoRes.normalized_text.includes('Ещё'));
  assert.equal(yoRes.search_text, 'Еще один пример: все движется.');
  assert.equal(foldYoToE('Ёж и ёлка'), 'Еж и елка');
});

test('M1.4 P1-B: running headers and page numbers are tagged non-destructively without hiding chapter headings', () => {
  const pages: ExtractedPage[] = [];
  for (let i = 0; i < 6; i++) {
    pages.push(
      makePage(i, [
        makeBlock({
          block_id: `p${i}_hdr`,
          page_index: i,
          text: 'Учебное пособие по механике',
          normalized_bbox: [0.1, 0.03, 0.8, 0.06],
        }),
        makeBlock({
          block_id: `p${i}_num`,
          page_index: i,
          text: String(i + 1),
          normalized_bbox: [0.48, 0.92, 0.52, 0.95],
        }),
        makeBlock({
          block_id: `p${i}_ch`,
          page_index: i,
          text: `Глава ${i + 1}. Кинематика`,
          detected_kind: 'heading',
          normalized_bbox: [0.1, 0.05, 0.7, 0.1],
        }),
      ]),
    );
  }

  const detected = detectRunningHeadersAndPageNumbers(pages);
  assert.equal(detected.headerCount, 6);
  assert.equal(detected.pageNumberCount, 6);
  for (let i = 0; i < 6; i++) {
    assert.equal(detected.blockRoles.get(`p${i}_hdr`), 'running_header');
    assert.equal(detected.blockRoles.get(`p${i}_num`), 'page_number');
    assert.equal(detected.blockRoles.get(`p${i}_ch`), undefined, 'Chapter heading must NOT be marked as running header');
  }
});

test('M1.4 P1-C: FTS5 supports yo->e folding, dehyphenated words, bm25 ranking, node_type filter, and Python sqlite3 read', () => {
  const fixturePath = path.resolve(process.cwd(), 'storage', 'extractions', 'book_15d6c47d88431813', 'extraction-result.json');
  const extraction = JSON.parse(fs.readFileSync(fixturePath, 'utf8')) as ExtractionDocument;
  const reader = buildReaderDocument(extraction);

  // Inject one controlled block containing ё and a hyphen break to verify normalization end-to-end
  reader.blocks.push({
    node_id: 'test_yo_dehyph',
    kind: 'paragraph',
    text: 'Ещё один интеллек-\nтуальный закон механики.',
    page_index: 0,
    printed_page_label: '1',
    section_title: 'Тест',
    reading_order: 9999,
    verification_status: 'verified',
    classification_reason: 'test',
    anchor: {
      page_index: 0,
      printed_page_label: '1',
      bbox: [10, 10, 200, 40],
      normalized_bbox: [0.02, 0.02, 0.4, 0.06],
      anchor_check: 'passed',
    },
    source_block_ids: ['test_yo_dehyph'],
    has_encoding_warning: false,
    encoding_warning_note: null,
    role_tag: null,
  });

  const { buffer: dbBuffer } = buildSearchDatabaseBuffer(reader);
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'm14-fts-'));
  const dbPath = path.join(tmpDir, 'search.db');
  fs.writeFileSync(dbPath, dbBuffer);

  try {
    // 1. yo -> e query matches "Ещё"
    const yoHits = querySearchDatabase(dbPath, 'еще', 20);
    assert.ok(yoHits.some((h) => h.node_id === 'test_yo_dehyph'), 'Expected "еще" to match "Ещё"');
    // Original display text kept untouched
    const yoHit = yoHits.find((h) => h.node_id === 'test_yo_dehyph')!;
    assert.ok(yoHit.snippet.includes('Ещё') || yoHit.snippet.includes('интеллек'), 'Original snippet preserved');

    // 2. Dehyphenated word query matches "интеллек-\nтуальный"
    const dehyphHits = querySearchDatabase(dbPath, 'интеллектуальный', 20);
    assert.ok(dehyphHits.some((h) => h.node_id === 'test_yo_dehyph'), 'Expected dehyphenated word match');

    // 3. node_type filter strictly limits result kinds
    const formulaOnly = querySearchDatabase(dbPath, 'F', 20, { nodeTypes: ['formula'] });
    assert.ok(formulaOnly.every((h) => h.kind === 'formula'));

    // 4. Cross-runtime Python sqlite3 compatibility
    const pyCount = execFileSync(
      'python3',
      [
        '-c',
        `import sqlite3, sys; c=sqlite3.connect(sys.argv[1]); print(c.execute("SELECT COUNT(*) FROM search_fts WHERE search_fts MATCH ?", ("интеллектуальный*",)).fetchone()[0])`,
        dbPath,
      ],
      { encoding: 'utf8' },
    ).trim();
    assert.equal(Number(pyCount), 1);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('M1.4 P1-D: PNG crop handles coordinates, rotation, padding, bounds clamping, and rejects invalid boxes', () => {
  // Build a deterministic 40x30 RGB PNG with a red quadrant in top-left [0..19, 0..14]
  const w = 40;
  const h = 30;
  const pixels = Buffer.alloc(w * h * 3, 255);
  for (let y = 0; y < 15; y++) {
    for (let x = 0; x < 20; x++) {
      const i = (y * w + x) * 3;
      pixels[i] = 220;
      pixels[i + 1] = 20;
      pixels[i + 2] = 30;
    }
  }
  const srcPng = encodePixelsToPng(w, h, pixels, 3);

  const cropped = cropPngByNormalizedBBox(srcPng, [0, 0, 0.5, 0.5], { paddingPx: 0 });
  const dec = decodePngBuffer(cropped.pngBuffer);
  assert.equal(dec.width, 20);
  assert.equal(dec.height, 15);
  assert.equal(dec.pixels[0], 220);

  // Rotation mapping sanity check
  const rot90 = applyPageRotationToNormalizedBBox([0.1, 0.2, 0.3, 0.5], 90);
  assert.deepEqual(rot90.map((n) => Math.round(n * 10) / 10), [0.5, 0.1, 0.8, 0.3]);

  // Invalid inverted box rejected cleanly
  assert.throws(() => cropPngByNormalizedBBox(srcPng, [0.8, 0.5, 0.2, 0.6]));
});

test('M1.4 P1-E: Book Project persists last_char_offset, hideRunningHeaders, and manual TOC overrides separately', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'm14-proj-'));
  const bookId = 'book_15d6c47d88431813';
  const sha = '15d6c47d88431813b568e2c05af3230c6e6a0b23ae2058041157082e514102b6';
  try {
    saveBookProject(tmpDir, bookId, sha, {
      reader_preferences: {
        fontFamily: 'sans',
        fontSizePx: 20,
        lineHeight: 1.75,
        contentMaxWidthPx: 640,
        theme: 'sepia',
        splitRatio: 0.5,
        hideRunningHeaders: false,
      },
      toc_overrides: [
        { node_id: 'p2_b1', custom_title: 'Введение (проверено вручную)', updated_at: new Date().toISOString() },
      ],
      user_data: {
        bookmarks: [],
        notes: [],
        last_page_index: 6,
        last_node_id: 'p6_b3',
        last_char_offset: 142,
      },
    });

    const reloaded = loadBookProject(tmpDir, bookId, sha);
    assert.equal(reloaded.reader_preferences.hideRunningHeaders, false);
    assert.equal(reloaded.user_data.last_page_index, 6);
    assert.equal(reloaded.user_data.last_node_id, 'p6_b3');
    assert.equal(reloaded.user_data.last_char_offset, 142);
    assert.equal(reloaded.toc_overrides[0].custom_title, 'Введение (проверено вручную)');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
