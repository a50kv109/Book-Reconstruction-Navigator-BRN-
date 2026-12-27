import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import PDFDocument from 'pdfkit';
import { extractPdfStructure } from '../extraction/pdfExtractionEngine';
import { extractPdfBookmarks } from '../reader/pdfOutlineExtractor';
import { computeFullQuoteHash } from '../extraction/anchorService';
import { buildReaderDocument } from '../reader/readerBuilder';
import { buildBookPackageArchive } from './bpkgBuilder';
import { verifyBookPackageBuffer } from './bpkgReader';
import { readSafeZipBuffer } from './safeZip';
import { PRODUCTION_REQUIRED_FILES } from './productionExporter';
import { validateProductionBookPackage } from './productionValidator';
import { SHA256_HEX_RE } from './productionTypes';

function sha256Hex(buf: Buffer): string {
  return createHash('sha256').update(buf).digest('hex');
}

async function createRotatedPdfBuffer(): Promise<Buffer> {
  return new Promise<Buffer>((resolve, reject) => {
    const doc = new PDFDocument({ autoFirstPage: false });
    const chunks: Buffer[] = [];
    doc.on('data', (c: Buffer) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    for (const rot of [0, 90, 180, 270]) {
      doc.addPage({ size: [595, 842], margin: 50 });
      (doc.page.dictionary.data as Record<string, unknown>).Rotate = rot;
      doc.fontSize(14).text(`Rotated page ${rot} degrees with test content.`, 60, 80);
    }
    doc.end();
  });
}

function makeArchiveFileMap(archiveBuffer: Buffer): Map<string, Buffer> {
  const entries = readSafeZipBuffer(archiveBuffer);
  return new Map(entries.map((e) => [e.path, e.data]));
}

test('Stage 1: builds and verifies real production_lite + minimal .bpkg from intro_mechanics_test_book.pdf (with & without search.db)', async () => {
  const fixturePath = path.resolve(process.cwd(), 'examples/fixtures/intro_mechanics_test_book.pdf');
  const sourcePdfBuffer = fs.readFileSync(fixturePath);
  const sourceSha256 = sha256Hex(sourcePdfBuffer);

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'brn-stage1-'));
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

    // 1) With search.db (default)
    const builtWithSearch = buildBookPackageArchive({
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

    assert.equal(builtWithSearch.summary.package_kind, 'production');
    assert.equal(builtWithSearch.summary.package_variant, 'production_lite');
    assert.equal(builtWithSearch.summary.completeness_tier, 'minimal');
    assert.equal(builtWithSearch.summary.production_valid, true);
    assert.equal(builtWithSearch.summary.integrity_verified, true);
    assert.equal(builtWithSearch.summary.schema_valid, true);
    assert.equal(builtWithSearch.summary.has_source_pdf, true);
    assert.equal(builtWithSearch.summary.has_search_db, true);
    assert.equal(builtWithSearch.summary.error_count, 0);

    const verified = verifyBookPackageBuffer(builtWithSearch.archiveBuffer);
    assert.equal(verified.valid, true);
    assert.equal(verified.production_valid, true);
    assert.equal(verified.source_pdf_hash_matched, true);
    assert.equal(verified.integrity_passed, true);

    const entries = readSafeZipBuffer(builtWithSearch.archiveBuffer);
    const byPath = new Map(entries.map((e) => [e.path, e.data]));

    // Every required Stage 1 file exists
    for (const reqFile of PRODUCTION_REQUIRED_FILES) {
      assert.ok(byPath.has(reqFile), `Missing required Stage 1 file: ${reqFile}`);
    }

    // source.pdf is stored uncompressed (STORE = method 0) and exact byte-for-byte
    const srcEntry = entries.find((e) => e.path === 'source.pdf');
    assert.ok(srcEntry);
    assert.equal(srcEntry.method, 0, 'source.pdf must use STORE');
    assert.equal(sha256Hex(srcEntry.data), sourceSha256);

    // package-integrity.json covers EVERY entry except itself
    const integrity = JSON.parse(byPath.get('package-integrity.json')!.toString('utf8')) as {
      algorithm: string;
      files: Record<string, { sha256: string; size_bytes: number }>;
    };
    assert.equal(integrity.algorithm, 'sha256');
    assert.equal('package-integrity.json' in integrity.files, false);
    for (const entry of entries) {
      if (entry.path === 'package-integrity.json') continue;
      assert.ok(entry.path in integrity.files, `Unregistered file in integrity: ${entry.path}`);
      assert.equal(integrity.files[entry.path].sha256, sha256Hex(entry.data));
      assert.equal(integrity.files[entry.path].size_bytes, entry.data.length);
    }

    // D-06: relations.json remains M0.2 root array
    const relations = JSON.parse(byPath.get('relations.json')!.toString('utf8'));
    assert.equal(Array.isArray(relations), true);

    // D-01 & D-04 & D-05: full text (NO 320-char truncation), 64-hex exact quote_hash, 0 human 'confirmed'
    const bookSource = JSON.parse(byPath.get('content/book-source.json')!.toString('utf8')) as {
      text_truncation_policy: string;
      quote_hash_policy: string;
      blocks: Array<{
        node_id: string;
        kind: string;
        raw_text: string;
        anchors: Array<Record<string, unknown>>;
        status: { human_verification: { status: string } };
      }>;
    };
    assert.equal(bookSource.text_truncation_policy, 'never_truncate');
    assert.equal(bookSource.quote_hash_policy, 'sha256_exact_utf8_64hex');

    let foundLongBlockOver320 = false;
    let checkedTextAnchors = 0;
    for (const blk of bookSource.blocks) {
      const orig = readerDoc.blocks.find((b) => b.node_id === blk.node_id);
      if (orig && orig.kind !== 'figure') {
        const expectedRaw = orig.kind === 'table' || orig.kind === 'formula' ? orig.raw_text : orig.text;
        assert.equal(blk.raw_text, expectedRaw, `Text truncated or altered for ${blk.node_id}`);
        if (expectedRaw.length > 320) foundLongBlockOver320 = true;
      }
      assert.equal(blk.status.human_verification.status, 'not_reviewed');

      for (const anchor of blk.anchors) {
        if (anchor.kind === 'text') {
          const qh = String(anchor.quote_hash);
          assert.match(qh, SHA256_HEX_RE);
          assert.equal(qh, computeFullQuoteHash(blk.raw_text.slice(Number(anchor.char_start), Number(anchor.char_end))));
          checkedTextAnchors++;
        }
      }
    }
    assert.ok(checkedTextAnchors > 0, 'Expected text anchors with 64-hex quote_hash');
    assert.ok(foundLongBlockOver320, 'Fixture should contain at least one block > 320 chars preserved untruncated');

    // D-12: page-map covers all 24 pages
    const pageMap = JSON.parse(byPath.get('navigation/page-map.json')!.toString('utf8')) as {
      page_count: number;
      pages: Array<{ page_index: number; crop_box: number[] | null; media_box: number[] | null; rotation_deg: number }>;
    };
    assert.equal(pageMap.page_count, extraction.page_count);
    assert.equal(pageMap.pages.length, extraction.page_count);
    assert.equal(pageMap.pages[0].page_index, 0);
    assert.ok(Array.isArray(pageMap.pages[0].crop_box) && pageMap.pages[0].crop_box.length === 4);
    assert.equal(pageMap.pages[0].media_box, null);

    // D-11: passport uses null-policy and 3 independent classification arrays
    const passport = JSON.parse(byPath.get('passport/metadata.json')!.toString('utf8')) as {
      bibliography: { isbn: string | null; publisher: string | null };
      classification: {
        publication_types: string[];
        subject_domains: string[];
        bibliographic_classifications: unknown[];
      };
      reconstruction_disclaimer: string;
    };
    assert.equal(passport.bibliography.isbn, null);
    assert.equal(passport.bibliography.publisher, null);
    assert.deepEqual(passport.classification.bibliographic_classifications, []);
    assert.ok(passport.reconstruction_disclaimer.length > 20);

    // A6: readiness report has 7 independent metric groups and NO single overall percent
    const readiness = JSON.parse(byPath.get('reports/readiness-report.json')!.toString('utf8')) as {
      metrics: Record<string, unknown>;
    };
    for (const group of [
      'source_integrity',
      'text_coverage',
      'structural_extraction',
      'anchor_geometry',
      'encoding_quality',
      'human_review',
      'ocr_status',
    ]) {
      assert.ok(readiness.metrics[group], `Missing readiness metric group: ${group}`);
    }
    assert.equal('overall_percent' in readiness, false);
    assert.equal('overall_score' in readiness.metrics, false);

    // 2) OD-03: Without search.db -> still strictly valid with ZERO errors and NO MISSING_SEARCH_DB warning
    const builtWithoutSearch = buildBookPackageArchive({
      extraction,
      readerDoc,
      sourcePdfBuffer,
      assetsDir,
      packageProfile: 'full',
      packageKind: 'production',
      packageVariant: 'production_lite',
      completenessTier: 'minimal',
      includeSearchDb: false,
    });
    assert.equal(builtWithoutSearch.summary.has_search_db, false);
    assert.equal(builtWithoutSearch.summary.production_valid, true);
    assert.equal(builtWithoutSearch.summary.error_count, 0);

    const verifyNoSearch = verifyBookPackageBuffer(builtWithoutSearch.archiveBuffer);
    assert.equal(verifyNoSearch.valid, true);
    assert.equal(verifyNoSearch.production_valid, true);
    assert.equal(
      verifyNoSearch.issues.some((i) => i.code === 'MISSING_SEARCH_DB'),
      false,
      'OD-03: optional search.db omission must not emit MISSING_SEARCH_DB warning for production package',
    );
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Stage 1: enforces A1, Q2, OD-06, and rejects tampered production packages', async () => {
  const pdfBuf = await createRotatedPdfBuffer();
  const extraction = await extractPdfStructure(pdfBuf, {
    sourceFileName: 'rotated_test.pdf',
    renderPreviews: false,
    extractImages: false,
  });
  const readerDoc = buildReaderDocument(extraction);

  // Verify D-12 rotated page metadata in real extraction
  assert.deepEqual(
    extraction.pages.map((p) => p.rotation),
    [0, 90, 180, 270],
  );
  for (const p of extraction.pages) {
    assert.ok(Array.isArray(p.crop_box) && p.crop_box.length === 4);
    assert.equal(p.media_box, null);
  }

  // A1: reject compact profile for production
  assert.throws(
    () =>
      buildBookPackageArchive({
        extraction,
        readerDoc,
        sourcePdfBuffer: pdfBuf,
        packageProfile: 'compact',
        packageKind: 'production',
        packageVariant: 'production_lite',
        completenessTier: 'minimal',
      }),
    /source\.pdf|compact/i,
  );

  // Q2: reject unsupported combination
  assert.throws(
    () =>
      buildBookPackageArchive({
        extraction,
        readerDoc,
        sourcePdfBuffer: pdfBuf,
        packageProfile: 'full',
        packageKind: 'production',
        packageVariant: 'production_lite',
        completenessTier: 'full',
      }),
    /SD-01|Неподдерживаемое/i,
  );

  // Stage 1 boundary: production_full is reserved for Stage 2
  assert.throws(
    () =>
      buildBookPackageArchive({
        extraction,
        readerDoc,
        sourcePdfBuffer: pdfBuf,
        packageProfile: 'full',
        packageKind: 'production',
        packageVariant: 'production_full',
        completenessTier: 'full',
      }),
    /Этапе 2/i,
  );

  // OD-06: working readiness rejected by default, accepted only with allowWorking=true
  assert.throws(
    () =>
      buildBookPackageArchive({
        extraction,
        readerDoc,
        sourcePdfBuffer: pdfBuf,
        packageProfile: 'full',
        packageKind: 'production',
        packageVariant: 'production_lite',
        completenessTier: 'minimal',
        productionReadinessOverride: 'working',
      }),
    /PROD_WORKING_NOT_ALLOWED|working/i,
  );

  const workingPkg = buildBookPackageArchive({
    extraction,
    readerDoc,
    sourcePdfBuffer: pdfBuf,
    packageProfile: 'full',
    packageKind: 'production',
    packageVariant: 'production_lite',
    completenessTier: 'minimal',
    productionReadinessOverride: 'working',
    allowWorking: true,
    includeSearchDb: false,
  });
  assert.equal(verifyBookPackageBuffer(workingPkg.archiveBuffer).valid, false);
  assert.equal(verifyBookPackageBuffer(workingPkg.archiveBuffer, undefined, { allowWorking: true }).valid, true);

  // Build clean baseline and mutate copies to test validator strictly
  const cleanPkg = buildBookPackageArchive({
    extraction,
    readerDoc,
    sourcePdfBuffer: pdfBuf,
    packageProfile: 'full',
    packageKind: 'production',
    packageVariant: 'production_lite',
    completenessTier: 'minimal',
    includeSearchDb: false,
  });
  const baseMap = makeArchiveFileMap(cleanPkg.archiveBuffer);

  // Tamper: 32-hex quote_hash rejected
  const mapBadHash = new Map(baseMap);
  const bs1 = JSON.parse(mapBadHash.get('content/book-source.json')!.toString('utf8'));
  const tAnchor1 = bs1.blocks[0].anchors.find((a: Record<string, unknown>) => a.kind === 'text');
  tAnchor1.quote_hash = String(tAnchor1.quote_hash).slice(0, 32);
  mapBadHash.set('content/book-source.json', Buffer.from(JSON.stringify(bs1), 'utf8'));
  assert.ok(validateProductionBookPackage(mapBadHash).issues.some((i) => i.code === 'PROD_QUOTE_HASH_LENGTH'));

  // Tamper: raw_text modified with trailing space (including it in char_end) -> exact SHA-256 mismatch
  const mapBadText = new Map(baseMap);
  const bs2 = JSON.parse(mapBadText.get('content/book-source.json')!.toString('utf8'));
  bs2.blocks[0].raw_text = `${bs2.blocks[0].raw_text} `;
  const tAnchor2 = bs2.blocks[0].anchors.find((a: Record<string, unknown>) => a.kind === 'text');
  tAnchor2.char_end = bs2.blocks[0].raw_text.length;
  mapBadText.set('content/book-source.json', Buffer.from(JSON.stringify(bs2), 'utf8'));
  assert.ok(validateProductionBookPackage(mapBadText).issues.some((i) => i.code === 'PROD_QUOTE_HASH_MISMATCH'));

  // Tamper: forged 'confirmed' without attribution
  const mapBadStatus = new Map(baseMap);
  const bs3 = JSON.parse(mapBadStatus.get('content/book-source.json')!.toString('utf8'));
  bs3.blocks[0].status.human_verification.status = 'confirmed';
  mapBadStatus.set('content/book-source.json', Buffer.from(JSON.stringify(bs3), 'utf8'));
  assert.ok(validateProductionBookPackage(mapBadStatus).issues.some((i) => i.code === 'PROD_CONFIRMED_REQUIRES_ATTRIBUTION'));

  // Tamper: relations.json changed to object wrapper
  const mapBadRel = new Map(baseMap);
  mapBadRel.set('relations.json', Buffer.from(JSON.stringify({ relations: [] }), 'utf8'));
  assert.ok(validateProductionBookPackage(mapBadRel).issues.some((i) => i.code === 'PROD_RELATIONS_NOT_ARRAY'));

  // Tamper: missing source.pdf
  const mapNoPdf = new Map(baseMap);
  mapNoPdf.delete('source.pdf');
  assert.ok(validateProductionBookPackage(mapNoPdf).issues.some((i) => i.code === 'PROD_SOURCE_PDF_REQUIRED'));

  // Tamper: single overall_percent injected into readiness-report.json
  const mapBadReport = new Map(baseMap);
  const rr = JSON.parse(mapBadReport.get('reports/readiness-report.json')!.toString('utf8'));
  rr.overall_percent = 95;
  mapBadReport.set('reports/readiness-report.json', Buffer.from(JSON.stringify(rr), 'utf8'));
  assert.ok(validateProductionBookPackage(mapBadReport).issues.some((i) => i.code === 'PROD_READINESS_SINGLE_PERCENT'));

  // Legacy M0.2 package (without packageKind='production') stays 100% compatible
  const legacyPkg = buildBookPackageArchive({
    extraction,
    readerDoc,
    sourcePdfBuffer: pdfBuf,
    packageProfile: 'full',
  });
  const legacyVerify = verifyBookPackageBuffer(legacyPkg.archiveBuffer);
  assert.equal(legacyVerify.valid, true);
  assert.equal(legacyVerify.package_kind, undefined);
});
