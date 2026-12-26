import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import PDFDocument from 'pdfkit';
import { CoordinateNormalizer } from './coordinateNormalizer';
import { buildPageAnchor, buildRegionAnchor, buildTextAnchor, validateAnchor } from './anchorService';
import { detectTextLanguageHint } from './languageDetector';
import { OcrFallbackProvider } from './pageTextProvider';
import { extractPdfStructure } from './pdfExtractionEngine';
import { encodePixelsToPng } from './pngEncoder';

const FIXTURE_PATH = path.resolve(
  process.cwd(),
  'examples',
  'fixtures',
  'intro_mechanics_test_book.pdf',
);
const EXPECTED_FIXTURE_SHA = '15d6c47d88431813b568e2c05af3230c6e6a0b23ae2058041157082e514102b6';

function createPdfBuffer(draw: (doc: InstanceType<typeof PDFDocument>) => void): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', autoFirstPage: true });
    const chunks: Buffer[] = [];
    doc.on('data', (c: Buffer) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
    draw(doc);
    doc.end();
  });
}

test('CoordinateNormalizer maps PDF bottom-left to top-left and normalizes [0..1]', () => {
  const norm = new CoordinateNormalizer();
  const topLeft = norm.pdfRectToTopLeft(50, 700, 250, 750, 841.89);
  assert.deepEqual(topLeft, [50, 91.89, 250, 141.89]);
  assert.deepEqual(norm.normalize([0, 0, 500, 1000], 500, 1000), [0, 0, 1, 1]);
  assert.equal(norm.isWithinBounds([10, 20, 200, 300], 595.28, 841.89), true);
  assert.equal(norm.isWithinBounds([-5, 0, 200, 300], 595.28, 841.89), false);
  assert.equal(norm.isWithinBounds([200, 0, 100, 300], 595.28, 841.89), false);
});

test('validates page_anchor, region_anchor, text_anchor and defers semantic_anchor', () => {
  const pa = buildPageAnchor(2, '3');
  assert.equal(validateAnchor(pa, { pageCount: 24 }).valid, true);
  assert.equal(validateAnchor(buildPageAnchor(24), { pageCount: 24 }).valid, false);

  const ra = buildRegionAnchor(0, [0.1, 0.2, 0.8, 0.5]);
  assert.equal(
    validateAnchor(ra, { pageCount: 24, pageWidth: 595, pageHeight: 842, rawBBox: [59.5, 168.4, 476, 421] }).valid,
    true,
  );
  assert.equal(validateAnchor(buildRegionAnchor(0, [0.8, 0.2, 0.1, 0.5]), { pageCount: 24 }).valid, false);
  assert.equal(validateAnchor(buildRegionAnchor(0, [0, 0, 1.2, 0.5]), { pageCount: 24 }).valid, false);

  const blockText = 'Закон сохранения энергии';
  const ta = buildTextAnchor(0, 'p0_b1', blockText, 0, blockText.length);
  assert.equal(validateAnchor(ta, { pageCount: 24, sourceBlockId: 'p0_b1', sourceBlockText: blockText }).valid, true);
  assert.equal(
    validateAnchor(ta, { pageCount: 24, sourceBlockId: 'p0_b1', sourceBlockText: 'Другой текст' }).valid,
    false,
  );
  assert.equal(
    validateAnchor(ta, { pageCount: 24, sourceBlockId: 'p0_b99', sourceBlockText: blockText }).valid,
    false,
  );

  const semCheck = validateAnchor(
    { anchor_type: 'semantic_anchor', target_node_id: 'n1' },
    { pageCount: 24 },
  );
  assert.equal(semCheck.status, 'not_checked');
});

test('detects language hint without modifying original text and reserves ocr_fallback', () => {
  const ruHint = detectTextLanguageHint('Второй закон Ньютона: F = m · a');
  assert.equal(ruHint.code, 'ru');
  assert.equal(ruHint.aam_layer_ready, true);
  assert.equal(detectTextLanguageHint('Newton second law F = m * a').code, 'en');

  const ocr = new OcrFallbackProvider();
  assert.equal(ocr.isAvailable(), false);
  assert.throws(() => ocr.extractPageText(0, ''), /ocr_fallback/);
});

test('extracts metadata, all 24 pages, Cyrillic text, formulas, images, and M0.2 preview from fixture', async () => {
  assert.ok(fs.existsSync(FIXTURE_PATH), 'Permanent regression fixture must exist');
  const buf = fs.readFileSync(FIXTURE_PATH);
  const sha = createHash('sha256').update(buf).digest('hex');
  assert.equal(sha, EXPECTED_FIXTURE_SHA);

  const tmpOut = fs.mkdtempSync(path.join(os.tmpdir(), 'bta-m11-test-'));
  try {
    const result = await extractPdfStructure(buf, {
      sourceFileName: 'intro_mechanics_test_book.pdf',
      sourcePdfPath: FIXTURE_PATH,
      outputDir: tmpOut,
      renderPreviews: false,
      extractImages: true,
    });

    // Original SHA-256 preserved
    assert.equal(result.source_sha256, EXPECTED_FIXTURE_SHA);
    assert.equal(result.book_id, `book_${EXPECTED_FIXTURE_SHA.slice(0, 16)}`);

    // Metadata
    assert.equal(result.metadata.title, 'Введение в основы механики: учебное пособие');
    assert.equal(result.metadata.is_encrypted, false);

    // All 24 pages extracted
    assert.equal(result.page_count, 24);
    assert.equal(result.pages.length, 24);
    assert.equal(result.summary.pages_with_text, 24);
    assert.equal(result.summary.empty_pages, 0);

    // Text blocks, reading order, Cyrillic & symbols preserved, anchors valid
    assert.ok(result.summary.text_block_count >= 100);
    assert.equal(result.summary.bbox_out_of_bounds_count, 0);
    assert.equal(result.summary.anchors_failed, 0);
    assert.ok(result.summary.anchors_passed > 0);

    const allText = result.pages.map((p) => p.raw_text).join('\n');
    assert.ok(allText.includes('Законы Ньютона'));
    assert.ok(allText.includes('Работа и энергия'));
    assert.ok(allText.includes('='));
    assert.ok(!allText.includes('  |  '), 'Original text must not contain synthetic pipe separators');

    for (const page of result.pages) {
      page.text_blocks.forEach((b, idx) => {
        assert.equal(b.page_index, page.page_index);
        assert.equal(b.reading_order, idx);
        assert.equal(b.anchor_check, 'passed');
        assert.ok(b.normalized_bbox[0] >= 0 && b.normalized_bbox[2] <= 1);
        assert.ok(b.normalized_bbox[1] >= 0 && b.normalized_bbox[3] <= 1);
        assert.ok(b.anchors.every((a) => (a.anchor_type as string) !== 'semantic_anchor'));
      });
    }

    // Images extracted cleanly as real PNGs
    assert.equal(result.summary.image_count, 7);
    assert.equal(result.summary.extracted_image_files, 7);
    for (const img of result.pages.flatMap((p) => p.images)) {
      assert.equal(img.format, 'png');
      assert.ok(img.extracted_asset_path);
      assert.ok(img.sha256 && img.sha256.length === 64);
      assert.equal(img.anchor_check, 'passed');
      const assetFull = path.resolve(tmpOut, img.extracted_asset_path);
      assert.ok(fs.existsSync(assetFull));
      const assetBuf = fs.readFileSync(assetFull);
      assert.equal(createHash('sha256').update(assetBuf).digest('hex'), img.sha256);
    }

    // BookPackage M0.2 mapping preview valid & zero fabricated semantic relations
    assert.equal(result.bookpackage_preview.schema_validation.manifest_valid, true);
    assert.equal(result.bookpackage_preview.schema_validation.toc_valid, true);
    assert.equal(result.bookpackage_preview.schema_validation.nodes_valid, true);
    assert.equal(result.bookpackage_preview.schema_validation.relations_valid, true);
    assert.equal(result.bookpackage_preview.schema_validation.error_count, 0);
    assert.equal(result.bookpackage_preview.relations.length, 0);

    // Output JSON saved on disk
    assert.ok(fs.existsSync(path.resolve(tmpOut, 'extraction-result.json')));
  } finally {
    fs.rmSync(tmpOut, { recursive: true, force: true });
  }
});

test('handles empty page and image-only PDF without text layer', async () => {
  const emptyPdf = await createPdfBuffer(() => {
    // intentionally blank page
  });
  const emptyRes = await extractPdfStructure(emptyPdf, { sourceFileName: 'blank.pdf' });
  assert.equal(emptyRes.page_count, 1);
  assert.equal(emptyRes.pages[0].has_text_layer, false);
  assert.equal(emptyRes.pages[0].text_blocks.length, 0);
  assert.equal(emptyRes.summary.empty_pages, 1);

  // Image-only PDF (no text layer)
  const tinyPng = encodePixelsToPng(16, 16, Buffer.alloc(16 * 16 * 3, 120), 3);
  const imgOnlyPdf = await createPdfBuffer((doc) => {
    doc.image(tinyPng, 100, 100, { width: 120, height: 120 });
  });
  const imgRes = await extractPdfStructure(imgOnlyPdf, { sourceFileName: 'scan_only.pdf' });
  assert.equal(imgRes.page_count, 1);
  assert.equal(imgRes.pages[0].has_text_layer, false);
  assert.equal(imgRes.pages[0].text_blocks.length, 0);
  assert.equal(imgRes.pages[0].images.length, 1);
});

test('rejects corrupted PDF buffers cleanly', async () => {
  await assert.rejects(
    () => extractPdfStructure(Buffer.from('not a pdf', 'utf8'), { sourceFileName: 'bad.pdf' }),
    /Некорректный PDF/,
  );
  await assert.rejects(
    () => extractPdfStructure(Buffer.from('%PDF-1.5\n1 0 obj\n<<>>', 'latin1'), { sourceFileName: 'trunc.pdf' }),
  );
});

test('extracts rotated PDF pages (90, 180, 270) with in-bounds display-space bboxes and passing anchors', async () => {
  const buildRotatedPdf = (rotateDeg: number): Buffer => {
    const content = 'BT /F1 18 Tf 50 750 Td (TOPLEFT) Tj ET\n';
    const objects = [
      '1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n',
      '2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n',
      `3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 600 800] /Rotate ${rotateDeg} /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >> endobj\n`,
      '4 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj\n',
      `5 0 obj << /Length ${Buffer.byteLength(content)} >> stream\n${content}endstream endobj\n`,
    ];
    let pdf = '%PDF-1.4\n';
    const offsets: number[] = [0];
    for (const obj of objects) {
      offsets.push(Buffer.byteLength(pdf));
      pdf += obj;
    }
    const xrefPos = Buffer.byteLength(pdf);
    pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
    for (let i = 1; i <= objects.length; i++) {
      pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
    }
    pdf += `trailer << /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`;
    return Buffer.from(pdf, 'latin1');
  };

  for (const rot of [90, 180, 270]) {
    const res = await extractPdfStructure(buildRotatedPdf(rot), {
      sourceFileName: `rot_${rot}.pdf`,
      renderPreviews: false,
      extractImages: false,
    });
    assert.equal(res.pages.length, 1);
    assert.equal(res.pages[0].rotation, rot);
    assert.equal(res.pages[0].text_blocks.length, 1);
    const blk = res.pages[0].text_blocks[0];
    assert.equal(blk.text, 'TOPLEFT');
    assert.equal(blk.anchor_check, 'passed', `Expected passing anchor for /Rotate ${rot}, got ${JSON.stringify(blk.anchor_issues)}`);
    assert.ok(blk.bbox[0] >= 0 && blk.bbox[1] >= 0);
    assert.ok(blk.bbox[2] <= res.pages[0].page_width && blk.bbox[3] <= res.pages[0].page_height);
    assert.ok(blk.normalized_bbox[2] > blk.normalized_bbox[0] && blk.normalized_bbox[3] > blk.normalized_bbox[1]);
  }
});
