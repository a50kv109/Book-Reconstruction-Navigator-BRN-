import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { extractPdfStructure } from '../extraction/pdfExtractionEngine';
import { extractPdfBookmarks } from '../reader/pdfOutlineExtractor';
import { buildReaderDocument } from '../reader/readerBuilder';
import { computeFullQuoteHash } from '../extraction/anchorService';
import { buildBookPackageArchive } from './bpkgBuilder';
import { verifyBookPackageBuffer } from './bpkgReader';
import { createSafeZipBuffer, readSafeZipBuffer } from './safeZip';
import { validateProductionBookPackage } from './productionValidator';
import { SHA256_HEX_RE } from './productionTypes';

test('ABB-aware refinements: cover provenance, captions, raw_text_hash, toc_navigation, diagnostics, search.db v1.2.0', async () => {
  const fixturePath = path.resolve(process.cwd(), 'examples/fixtures/intro_mechanics_test_book.pdf');
  const sourcePdfBuffer = fs.readFileSync(fixturePath);
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'brn-abb-aware-'));

  try {
    const extraction = await extractPdfStructure(sourcePdfBuffer, {
      sourceFileName: 'intro_mechanics_test_book.pdf',
      outputDir: tmpDir,
      renderPreviews: false,
      extractImages: true,
    });
    const bookmarks = await extractPdfBookmarks(sourcePdfBuffer);
    const readerDoc = buildReaderDocument(extraction, {
      pdfBookmarks: bookmarks,
      sourceAvailable: true,
      bpkgAvailable: false,
    });
    const assetsDir = path.join(tmpDir, 'assets');

    const built = buildBookPackageArchive({
      extraction,
      readerDoc,
      sourcePdfBuffer,
      assetsDir,
      packageProfile: 'full',
      packageKind: 'production',
      packageVariant: 'production_lite',
      completenessTier: 'minimal',
      includeSearchDb: true,
    });

    const verified = verifyBookPackageBuffer(built.archiveBuffer);
    assert.equal(verified.valid, true);
    assert.equal(verified.production_valid, true);
    assert.equal(verified.issues.filter((i) => i.severity === 'error').length, 0);

    const entries = readSafeZipBuffer(built.archiveBuffer);
    const byPath = new Map(entries.map((e) => [e.path, e.data]));
    const getJson = (p: string) => JSON.parse(byPath.get(p)!.toString('utf8'));

    // 1) Original cover detected honestly on page 0 and separated from ordinary illustrations
    const passport = getJson('passport/metadata.json');
    assert.equal(passport.cover.origin, 'ORIGINAL_COVER');
    assert.equal(passport.cover.has_original_pdf_cover, true);
    assert.equal(passport.cover.source_pdf_page, 0);
    assert.equal(passport.cover.asset_path, 'assets/page_001_img_0.png');
    assert.equal(passport.cover.affects_book_completeness, false);
    assert.ok(byPath.has(passport.cover.asset_path));

    // 2) book-source blocks carry raw_text_hash, text_diff_kind, section_title, and honest object hints
    const bookSource = getJson('content/book-source.json');
    const coverFig = bookSource.blocks.find((b: Record<string, unknown>) => b.node_id === 'p0_img0');
    assert.equal(coverFig.figure_summary.is_cover, true);
    assert.equal(coverFig.figure_summary.caption_node_id, 'p0_b3');

    const ordinaryFigs = bookSource.blocks.filter(
      (b: Record<string, unknown>) => b.kind === 'figure' && b.node_id !== 'p0_img0',
    );
    assert.ok(ordinaryFigs.length === 6);
    for (const fig of ordinaryFigs) {
      assert.equal(fig.figure_summary.is_cover, false);
      assert.ok(byPath.has(fig.figure_summary.asset_path));
    }

    let whitespaceDiffBlocks = 0;
    for (const blk of bookSource.blocks) {
      assert.match(blk.raw_text_hash, SHA256_HEX_RE);
      assert.equal(blk.raw_text_hash, computeFullQuoteHash(blk.raw_text));
      assert.ok(['identical', 'whitespace_or_dehyphenation', 'none'].includes(blk.text_diff_kind));
      if (blk.text_diff_kind === 'whitespace_or_dehyphenation') whitespaceDiffBlocks++;
      if (blk.kind === 'table') {
        assert.equal(typeof blk.table_summary.header_detected, 'boolean');
        assert.ok(['delimited', 'unparsed_lines'].includes(blk.table_summary.column_split_confidence));
      }
      if (blk.kind === 'formula') {
        assert.equal(blk.formula_summary.is_verified, false);
        if (blk.formula_summary.latex_hint) {
          assert.equal(/\s{2,}/.test(blk.formula_summary.latex_hint), false, 'latex_hint must not contain double spaces');
        }
      }
    }
    assert.ok(whitespaceDiffBlocks > 0);

    // 3) toc_navigation in page-map.json gives direct PDF page_index without modifying frozen toc.json
    const pageMap = getJson('navigation/page-map.json');
    assert.ok(Array.isArray(pageMap.toc_navigation));
    assert.ok(pageMap.toc_navigation.length > 0);
    assert.ok(pageMap.toc_navigation.some((t: Record<string, unknown>) => typeof t.page_index === 'number'));

    // 4) readiness-report diagnostics list exact affected pages/nodes while keeping A6 (no single %)
    const readiness = getJson('reports/readiness-report.json');
    assert.equal('overall_percent' in readiness, false);
    assert.ok(Array.isArray(readiness.diagnostics.ocr_candidate_page_indices));
    assert.deepEqual(readiness.diagnostics.ocr_candidate_page_indices, [5]);
    assert.deepEqual(readiness.diagnostics.encoding_warning_page_indices, [5]);
    assert.equal(readiness.diagnostics.encoding_warning_node_ids.length, 3);
    assert.deepEqual(readiness.diagnostics.missing_page_gaps, []);
    assert.equal(readiness.diagnostics.missing_page_detection_supported, false);

    // 5) search.db v1.2.0 exposes processing_state and human_status per document
    const tmpDb = path.join(tmpDir, 'check_search.db');
    fs.writeFileSync(tmpDb, byPath.get('search.db')!);
    const db = new DatabaseSync(tmpDb, { readOnly: true });
    try {
      const schemaVer = db.prepare("SELECT value FROM metadata WHERE key = 'schema_version'").get() as { value: string };
      assert.equal(schemaVer.value, '1.2.0');
      const ocrDocs = db
        .prepare("SELECT COUNT(*) AS cnt FROM documents WHERE processing_state = 'ocr_required'")
        .get() as { cnt: number };
      assert.ok(ocrDocs.cnt > 0);
      const confirmedDocs = db
        .prepare("SELECT COUNT(*) AS cnt FROM documents WHERE human_status = 'confirmed'")
        .get() as { cnt: number };
      assert.equal(confirmedDocs.cnt, 0);
    } finally {
      db.close();
    }

    // 6) Validator rejects tampered raw_text_hash, missing figure/cover asset, dangling parent_node_id, compressed source.pdf
    const badRawHash = new Map(byPath);
    const bsHash = JSON.parse(badRawHash.get('content/book-source.json')!.toString('utf8'));
    bsHash.blocks[0].raw_text_hash = '0'.repeat(64);
    badRawHash.set('content/book-source.json', Buffer.from(JSON.stringify(bsHash), 'utf8'));
    assert.ok(validateProductionBookPackage(badRawHash).issues.some((i) => i.code === 'PROD_RAW_TEXT_HASH_MISMATCH'));

    const badParent = new Map(byPath);
    const bsParent = JSON.parse(badParent.get('content/book-source.json')!.toString('utf8'));
    bsParent.blocks[0].parent_node_id = 'nonexistent_parent_node';
    badParent.set('content/book-source.json', Buffer.from(JSON.stringify(bsParent), 'utf8'));
    assert.ok(validateProductionBookPackage(badParent).issues.some((i) => i.code === 'PROD_DANGLING_PARENT_NODE_ID'));

    const badAsset = new Map(byPath);
    const bsAsset = JSON.parse(badAsset.get('content/book-source.json')!.toString('utf8'));
    const fBlk = bsAsset.blocks.find((b: Record<string, unknown>) => b.kind === 'figure');
    fBlk.figure_summary.asset_path = 'assets/missing_file.png';
    badAsset.set('content/book-source.json', Buffer.from(JSON.stringify(bsAsset), 'utf8'));
    assert.ok(validateProductionBookPackage(badAsset).issues.some((i) => i.code === 'PROD_FIGURE_ASSET_MISSING'));

    const badCover = new Map(byPath);
    const passBad = JSON.parse(badCover.get('passport/metadata.json')!.toString('utf8'));
    passBad.cover.asset_path = 'assets/missing_cover.png';
    badCover.set('passport/metadata.json', Buffer.from(JSON.stringify(passBad), 'utf8'));
    assert.ok(validateProductionBookPackage(badCover).issues.some((i) => i.code === 'PROD_COVER_ASSET_MISSING'));

    const badBookId = new Map(byPath);
    const pmBad = JSON.parse(badBookId.get('navigation/page-map.json')!.toString('utf8'));
    pmBad.book_id = 'wrong_book_id';
    badBookId.set('navigation/page-map.json', Buffer.from(JSON.stringify(pmBad), 'utf8'));
    assert.ok(validateProductionBookPackage(badBookId).issues.some((i) => i.code === 'PROD_BOOK_ID_MISMATCH'));

    const badOrder = new Map(byPath);
    const bsOrder = JSON.parse(badOrder.get('content/book-source.json')!.toString('utf8'));
    bsOrder.blocks[1].reading_order = bsOrder.blocks[0].reading_order;
    badOrder.set('content/book-source.json', Buffer.from(JSON.stringify(bsOrder), 'utf8'));
    assert.ok(validateProductionBookPackage(badOrder).issues.some((i) => i.code === 'PROD_READING_ORDER_NOT_MONOTONIC'));

    // Compressed (DEFLATE) source.pdf rejected by verifyBookPackageBuffer
    const deflatedEntries = entries.map((e) => ({
      path: e.path,
      data: e.data,
      store: e.path === 'source.pdf' ? false : e.method === 0,
    }));
    const deflatedArchive = createSafeZipBuffer(deflatedEntries);
    const deflatedVerify = verifyBookPackageBuffer(deflatedArchive);
    assert.ok(deflatedVerify.issues.some((i) => i.code === 'PROD_SOURCE_PDF_NOT_STORE'));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Backward compatibility: historical Stage 1 .bpkg fixtures remain valid', () => {
  for (const name of [
    'book_15d6c47d88431813.production_lite_minimal.bpkg',
    'book_15d6c47d88431813.production_lite_minimal.no_search.bpkg',
  ]) {
    const filePath = path.resolve(process.cwd(), 'BRN_ABB_SYNC_SANDBOX/BPKG_FIXTURES', name);
    if (!fs.existsSync(filePath)) continue;
    const buf = fs.readFileSync(filePath);
    const res = verifyBookPackageBuffer(buf);
    assert.equal(res.valid, true, `Historical fixture ${name} must remain valid`);
    assert.equal(res.production_valid, true);
    assert.equal(res.issues.filter((i) => i.severity === 'error').length, 0);
  }
});
