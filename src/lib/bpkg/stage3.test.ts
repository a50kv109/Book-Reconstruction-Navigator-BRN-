import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { extractPdfStructure } from '../extraction/pdfExtractionEngine';
import { OcrFallbackProvider } from '../extraction/pageTextProvider';
import { extractPdfBookmarks } from '../reader/pdfOutlineExtractor';
import { buildReaderDocument } from '../reader/readerBuilder';
import { buildBookPackageArchive } from './bpkgBuilder';
import { verifyBookPackageBuffer } from './bpkgReader';
import { readSafeZipBuffer } from './safeZip';
import { validateProductionBookPackage } from './productionValidator';
import { M02_SCHEMA_NAMES, validateM02BundleWithAjv2020, validateM02WithAjv2020 } from './schemaAjvValidator';

const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function sha256Hex(buf: Buffer): string {
  return createHash('sha256').update(buf).digest('hex');
}

test('Stage 3: Ajv2020 validates real production .bpkg across all 6 frozen M0.2 schemas plus PNG, STORE, search.db, and null/[] rules', async () => {
  const fixturePath = path.resolve(process.cwd(), 'examples/fixtures/intro_mechanics_test_book.pdf');
  const sourcePdfBuffer = fs.readFileSync(fixturePath);
  const sourceSha = sha256Hex(sourcePdfBuffer);
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'brn-stage3-'));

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

    const built = buildBookPackageArchive({
      extraction,
      readerDoc,
      sourcePdfBuffer,
      assetsDir: path.join(tmpDir, 'assets'),
      packageProfile: 'full',
      packageKind: 'production',
      packageVariant: 'production_lite',
      completenessTier: 'minimal',
      includeSearchDb: true,
    });

    const verified = verifyBookPackageBuffer(built.archiveBuffer);
    assert.equal(verified.valid, true);
    assert.equal(verified.schemas_valid, true);
    assert.equal(verified.ajv_schemas_valid, true);
    assert.equal(verified.production_valid, true);
    assert.equal(verified.source_pdf_hash_matched, true);
    assert.equal(verified.search_db_valid, true);
    assert.equal(verified.issues.filter((i) => i.severity === 'error').length, 0);

    const entries = readSafeZipBuffer(built.archiveBuffer);
    const byPath = new Map(entries.map((e) => [e.path, e.data]));
    const getJson = (p: string) => JSON.parse(byPath.get(p)!.toString('utf8'));

    // 1) Independent Ajv2020 bundle check covers all 6 frozen M0.2 schemas
    const bundle = {
      manifest: getJson('manifest.json'),
      classification: getJson('classification.json'),
      toc: getJson('toc.json'),
      nodes: getJson('nodes.json'),
      relations: getJson('relations.json'),
      'package-integrity': getJson('package-integrity.json'),
    };
    const ajvRes = validateM02BundleWithAjv2020(bundle);
    assert.equal(ajvRes.engine, 'ajv-2020');
    assert.deepEqual(ajvRes.schemasChecked, [...M02_SCHEMA_NAMES]);
    assert.equal(ajvRes.valid, true);
    assert.equal(ajvRes.issues.length, 0);

    // 2) source.pdf STORE (method=0) & exact byte equality
    const sourceEntry = entries.find((e) => e.path === 'source.pdf');
    assert.ok(sourceEntry);
    assert.equal(sourceEntry.method, 0);
    assert.equal(sourceEntry.data.length, sourcePdfBuffer.length);
    assert.equal(sha256Hex(sourceEntry.data), sourceSha);

    // 3) All referenced PNG assets exist and carry valid PNG magic header
    const nodes = bundle.nodes as Array<Record<string, unknown>>;
    const bookSource = getJson('content/book-source.json') as { blocks: Array<Record<string, unknown>> };
    const blockIds = new Set(bookSource.blocks.map((b) => String(b.node_id)));

    const referencedAssets = new Set<string>();
    for (const node of nodes) {
      if (typeof node.asset_path === 'string' && node.asset_path.length > 0) {
        referencedAssets.add(node.asset_path);
      }
    }
    for (const blk of bookSource.blocks) {
      const fig = blk.figure_summary as { asset_path?: string | null; caption_node_id?: string | null } | undefined;
      if (fig?.asset_path) referencedAssets.add(fig.asset_path);
      if (fig?.caption_node_id) {
        assert.ok(blockIds.has(fig.caption_node_id), `Dangling caption_node_id: ${fig.caption_node_id}`);
      }
    }
    assert.ok(referencedAssets.size > 0);
    for (const assetPath of referencedAssets) {
      const buf = byPath.get(assetPath);
      assert.ok(buf, `Missing asset in ZIP: ${assetPath}`);
      assert.deepEqual(buf.subarray(0, 8), PNG_MAGIC, `Invalid PNG header for ${assetPath}`);
    }

    // 4) Real null / empty array semantics verified
    const pageMap = getJson('navigation/page-map.json') as { pages: Array<Record<string, unknown>> };
    assert.ok(pageMap.pages.length > 0);
    assert.ok(pageMap.pages.every((p) => p.media_box === null || Array.isArray(p.media_box)));
    const passport = getJson('passport/metadata.json') as { classification: { publication_types: unknown[] } };
    assert.ok(Array.isArray(passport.classification.publication_types));
    assert.ok(Array.isArray(bundle.relations));

    // 5) search.db operability, metadata match & Cyrillic FTS5 match
    const dbFile = path.join(tmpDir, 'verify_search.db');
    fs.writeFileSync(dbFile, byPath.get('search.db')!);
    const db = new DatabaseSync(dbFile, { readOnly: true });
    try {
      const quickCheck = db.prepare('PRAGMA quick_check;').get() as Record<string, string>;
      assert.equal(Object.values(quickCheck)[0], 'ok');
      const metaRows = db.prepare('SELECT key, value FROM metadata;').all() as Array<{ key: string; value: string }>;
      const meta = Object.fromEntries(metaRows.map((r) => [r.key, r.value]));
      assert.equal(meta.schema_version, '1.2.0');
      assert.equal(meta.book_id, (bundle.manifest as Record<string, unknown>).book_id);
      assert.equal(meta.source_sha256, sourceSha);
      const hits = db.prepare('SELECT COUNT(*) AS cnt FROM search_fts WHERE search_fts MATCH ?;').get('"сила"*') as { cnt: number };
      assert.ok(hits.cnt > 0, 'Expected Cyrillic FTS5 matches for "сила"*');
    } finally {
      db.close();
    }

    // 6) Stage 3 cross-ref validator catches dangling caption_node_id & missing nodes.json asset_path
    const badCaption = new Map(byPath);
    const bsCap = JSON.parse(badCaption.get('content/book-source.json')!.toString('utf8'));
    const figBlk = bsCap.blocks.find((b: Record<string, unknown>) => b.kind === 'figure');
    figBlk.figure_summary.caption_node_id = 'missing_caption_node';
    badCaption.set('content/book-source.json', Buffer.from(JSON.stringify(bsCap), 'utf8'));
    assert.ok(validateProductionBookPackage(badCaption).issues.some((i) => i.code === 'PROD_DANGLING_CAPTION_NODE_ID'));

    const badNodeAsset = new Map(byPath);
    const nodesBad = JSON.parse(badNodeAsset.get('nodes.json')!.toString('utf8'));
    const figNode = nodesBad.find((n: Record<string, unknown>) => typeof n.asset_path === 'string');
    figNode.asset_path = 'assets/ghost_node_asset.png';
    badNodeAsset.set('nodes.json', Buffer.from(JSON.stringify(nodesBad), 'utf8'));
    assert.ok(validateProductionBookPackage(badNodeAsset).issues.some((i) => i.code === 'PROD_NODE_ASSET_MISSING'));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Stage 3: Ajv2020 independently catches invalid M0.2 JSON payloads', () => {
  const badDateManifest = {
    book_id: 'book_1234567890abcdef',
    title: 'Test',
    language: 'ru',
    languages: ['ru'],
    schema_version: '1.0.0',
    min_runtime_version: '1.0.0',
    package_profile: 'full',
    source_pdf_sha256: 'a'.repeat(64),
    created_at: 'not-an-iso-datetime',
  };
  assert.equal(validateM02WithAjv2020('manifest', badDateManifest).valid, false);

  const badShaManifest = { ...badDateManifest, created_at: '2026-12-29T00:00:00.000Z', source_pdf_sha256: 'XYZ' };
  assert.equal(validateM02WithAjv2020('manifest', badShaManifest).valid, false);

  const badIntegrityExtraKey = {
    algorithm: 'sha256',
    files: {},
    unexpected_extra: true,
  };
  assert.equal(validateM02WithAjv2020('package-integrity', badIntegrityExtraKey).valid, false);

  assert.equal(validateM02WithAjv2020('relations', { items: [] }).valid, false);
  assert.equal(validateM02WithAjv2020('toc', [{ only_title: 'x' }]).valid, false);
});

test('Stage 3: OcrFallbackProvider honestly reports unavailable when no OCR engine is wired', () => {
  const ocr = new OcrFallbackProvider();
  assert.equal(ocr.method, 'ocr_fallback');
  assert.equal(ocr.isAvailable(), false);
  assert.throws(() => ocr.extractPageText(0, ''), /ocr_fallback/);
});
