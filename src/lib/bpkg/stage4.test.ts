import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Ajv2020 from 'ajv/dist/2020';
import addFormats from 'ajv-formats';
import { extractPdfStructure } from '../extraction/pdfExtractionEngine';
import { extractPdfBookmarks } from '../reader/pdfOutlineExtractor';
import { buildReaderDocument } from '../reader/readerBuilder';
import { buildBookPackageArchive } from './bpkgBuilder';
import { verifyBookPackageBuffer } from './bpkgReader';
import { createSafeZipBuffer, readSafeZipBuffer } from './safeZip';
import { validateProductionBookPackage } from './productionValidator';
import {
  buildBpkgBuildRequestBody,
  DEFAULT_BPKG_BUILD_OPTIONS,
  parseBpkgBuildRequestOptions,
} from './buildRequest';

function makeArchiveMap(buf: Buffer): Map<string, Buffer> {
  return new Map(readSafeZipBuffer(buf).map((e) => [e.path, e.data]));
}

test('Stage 4: passport subtitle and topics are preserved accurately without changing default export shape', async () => {
  const fixturePath = path.resolve(process.cwd(), 'examples/fixtures/intro_mechanics_test_book.pdf');
  const pdf = fs.readFileSync(fixturePath);
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'brn-stage4-'));

  try {
    const extraction = await extractPdfStructure(pdf, {
      sourceFileName: 'intro_mechanics_test_book.pdf',
      outputDir: tmpDir,
      renderPreviews: false,
      extractImages: true,
    });
    const bookmarks = await extractPdfBookmarks(pdf);
    const readerDoc = buildReaderDocument(extraction, {
      pdfBookmarks: bookmarks,
      sourceAvailable: true,
      bpkgAvailable: false,
    });
    const assetsDir = path.join(tmpDir, 'assets');

    // 1) Default build (no passportOverrides): exact legacy key set preserved (subtitle absent)
    const defaultPkg = buildBookPackageArchive({
      extraction,
      readerDoc,
      sourcePdfBuffer: pdf,
      assetsDir,
      packageProfile: 'full',
      packageKind: 'production',
      packageVariant: 'production_lite',
      completenessTier: 'minimal',
      includeSearchDb: false,
    });
    const defaultMap = makeArchiveMap(defaultPkg.archiveBuffer);
    const defaultPassport = JSON.parse(defaultMap.get('passport/metadata.json')!.toString('utf8')) as {
      bibliography: Record<string, unknown>;
      classification: { topics: string[] };
    };
    assert.deepEqual(Object.keys(defaultPassport.bibliography), [
      'title',
      'authors',
      'publisher',
      'year',
      'edition',
      'isbn',
      'language',
      'languages',
    ]);
    assert.deepEqual(defaultPassport.classification.topics, []);
    assert.equal(verifyBookPackageBuffer(defaultPkg.archiveBuffer).valid, true);

    // 2) Explicit subtitle (string) & topics preserved verbatim end-to-end
    const withSubtitlePkg = buildBookPackageArchive({
      extraction,
      readerDoc,
      sourcePdfBuffer: pdf,
      assetsDir,
      packageProfile: 'full',
      packageKind: 'production',
      packageVariant: 'production_lite',
      completenessTier: 'minimal',
      includeSearchDb: false,
      passportOverrides: {
        subtitle: 'Справочник (тестовый подзаголовок)',
        publisher: 'Тестовое издательство',
        year: 2026,
        topics: ['Кинематика', 'Динамика'],
      },
    });
    const withSubMap = makeArchiveMap(withSubtitlePkg.archiveBuffer);
    const withSubPassport = JSON.parse(withSubMap.get('passport/metadata.json')!.toString('utf8')) as {
      bibliography: { subtitle?: string | null; publisher: string | null; year: number | null };
      classification: { topics: string[] };
    };
    assert.equal(withSubPassport.bibliography.subtitle, 'Справочник (тестовый подзаголовок)');
    assert.equal(withSubPassport.bibliography.publisher, 'Тестовое издательство');
    assert.equal(withSubPassport.bibliography.year, 2026);
    assert.deepEqual(withSubPassport.classification.topics, ['Кинематика', 'Динамика']);
    assert.equal(verifyBookPackageBuffer(withSubtitlePkg.archiveBuffer).valid, true);

    // 3) Explicit subtitle: null preserved (not stripped)
    const nullSubPkg = buildBookPackageArchive({
      extraction,
      readerDoc,
      sourcePdfBuffer: pdf,
      assetsDir,
      packageProfile: 'full',
      packageKind: 'production',
      packageVariant: 'production_lite',
      completenessTier: 'minimal',
      includeSearchDb: false,
      passportOverrides: { subtitle: null },
    });
    const nullSubPassport = JSON.parse(
      makeArchiveMap(nullSubPkg.archiveBuffer).get('passport/metadata.json')!.toString('utf8'),
    ) as { bibliography: Record<string, unknown> };
    assert.equal('subtitle' in nullSubPassport.bibliography, true);
    assert.equal(nullSubPassport.bibliography.subtitle, null);

    // 4) Validator catches missing topics, non-array topics, non-string topic items, and invalid subtitle
    const mapMissingTopics = new Map(withSubMap);
    const p1 = JSON.parse(mapMissingTopics.get('passport/metadata.json')!.toString('utf8'));
    delete p1.classification.topics;
    mapMissingTopics.set('passport/metadata.json', Buffer.from(JSON.stringify(p1), 'utf8'));
    assert.ok(
      validateProductionBookPackage(mapMissingTopics).issues.some(
        (i) => i.code === 'PROD_PASSPORT_CLASS_LEVEL' && i.message.includes('topics'),
      ),
    );

    const mapBadTopicItem = new Map(withSubMap);
    const p2 = JSON.parse(mapBadTopicItem.get('passport/metadata.json')!.toString('utf8'));
    p2.classification.topics = ['Кинематика', 123];
    mapBadTopicItem.set('passport/metadata.json', Buffer.from(JSON.stringify(p2), 'utf8'));
    assert.ok(
      validateProductionBookPackage(mapBadTopicItem).issues.some(
        (i) => i.code === 'PROD_PASSPORT_CLASS_ITEM_INVALID' && i.message.includes('topics'),
      ),
    );

    const mapBadSubtitle = new Map(withSubMap);
    const p3 = JSON.parse(mapBadSubtitle.get('passport/metadata.json')!.toString('utf8'));
    p3.bibliography.subtitle = 42;
    mapBadSubtitle.set('passport/metadata.json', Buffer.from(JSON.stringify(p3), 'utf8'));
    assert.ok(
      validateProductionBookPackage(mapBadSubtitle).issues.some(
        (i) => i.code === 'PROD_PASSPORT_SUBTITLE_INVALID',
      ),
    );
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Stage 4: buildRequest helper & strict parser preserve valid flags and reject untrusted passport overrides', () => {
  assert.deepEqual(buildBpkgBuildRequestBody(), DEFAULT_BPKG_BUILD_OPTIONS);
  assert.deepEqual(buildBpkgBuildRequestBody({ includeSearchDb: false }), {
    includeSearchDb: false,
    allowWorking: false,
  });

  // Valid body and query combinations
  assert.deepEqual(parseBpkgBuildRequestOptions({ includeSearchDb: false, allowWorking: true }), {
    ok: true,
    value: { includeSearchDb: false, allowWorking: true },
  });
  assert.deepEqual(parseBpkgBuildRequestOptions(undefined, { includeSearchDb: 'false', allowWorking: 'true' }), {
    ok: true,
    value: { includeSearchDb: false, allowWorking: true },
  });
  assert.deepEqual(parseBpkgBuildRequestOptions({}), {
    ok: true,
    value: { includeSearchDb: true, allowWorking: false },
  });

  // Non-object request bodies rejected explicitly (array, null, string, number, boolean)
  for (const badBody of [[], ['includeSearchDb'], null, 'invalid', 123, true]) {
    const res = parseBpkgBuildRequestOptions(badBody);
    assert.equal(res.ok, false, `Expected rejection for non-object body: ${JSON.stringify(badBody)}`);
    if (!res.ok) assert.equal(res.code, 'INVALID_BUILD_OPTION');
  }

  // Unknown fields rejected explicitly (prevent silent typo swallowing)
  for (const unknownBody of [{ includeSearchDbTypo: false }, { includeSearchDb: false, extra: 1 }]) {
    const res = parseBpkgBuildRequestOptions(unknownBody);
    assert.equal(res.ok, false, `Expected rejection for unknown field body: ${JSON.stringify(unknownBody)}`);
    if (!res.ok) assert.equal(res.code, 'UNKNOWN_BUILD_OPTION');
  }

  // Invalid boolean types rejected explicitly
  for (const badTyped of [
    { includeSearchDb: 'no' },
    { includeSearchDb: null },
    { allowWorking: 1 },
    { allowWorking: {} },
  ]) {
    const res = parseBpkgBuildRequestOptions(badTyped);
    assert.equal(res.ok, false, `Expected rejection for bad type: ${JSON.stringify(badTyped)}`);
    if (!res.ok) assert.equal(res.code, 'INVALID_BUILD_OPTION');
  }

  const badQueryType = parseBpkgBuildRequestOptions({}, { allowWorking: 'yes' });
  assert.equal(badQueryType.ok, false);
  if (!badQueryType.ok) assert.equal(badQueryType.code, 'INVALID_BUILD_OPTION');

  const badQuerySearch = parseBpkgBuildRequestOptions({}, { includeSearchDb: '1' });
  assert.equal(badQuerySearch.ok, false);
  if (!badQuerySearch.ok) assert.equal(badQuerySearch.code, 'INVALID_BUILD_OPTION');

  // Untrusted client passport / verification overrides rejected explicitly (S3-B-06 / A2 / D-05)
  for (const key of ['passportOverrides', 'human_review', 'reviewer', 'confirmed']) {
    const res = parseBpkgBuildRequestOptions({ [key]: { status: 'confirmed' } });
    assert.equal(res.ok, false, `Expected rejection for untrusted key "${key}"`);
    if (!res.ok) assert.equal(res.code, 'UNTRUSTED_PASSPORT_OVERRIDE');
  }
});

test('Stage 4: Stage 3 corrected JSON examples pass Ajv2020 strict and unknown x_* survives BRN-local ZIP round-trip', () => {
  const AjvCtor = (
    typeof Ajv2020 === 'function' ? Ajv2020 : (Ajv2020 as unknown as { default: typeof Ajv2020 }).default
  ) as typeof Ajv2020;
  const applyFormats = (
    typeof addFormats === 'function' ? addFormats : (addFormats as unknown as { default: typeof addFormats }).default
  ) as typeof addFormats;

  const ajv = new AjvCtor({ strict: true, allErrors: true });
  applyFormats(ajv);

  const v1Dir = path.resolve(process.cwd(), 'BPKG_V1_0_0_PROPOSAL/schemas');
  for (const f of fs.readdirSync(v1Dir).filter((name) => name.endsWith('.schema.json')).sort()) {
    ajv.addSchema(JSON.parse(fs.readFileSync(path.join(v1Dir, f), 'utf8')) as Record<string, unknown>);
  }
  const validatePassport = ajv.getSchema('https://schemas.bpkg.local/v1.0.0/passport-metadata.schema.json')!;
  const validateMeta = ajv.getSchema('https://schemas.bpkg.local/v1.0.0/package-meta.schema.json')!;
  const validateReadiness = ajv.getSchema('https://schemas.bpkg.local/v1.0.0/readiness-report.schema.json')!;

  const stage3Doc = fs.readFileSync(path.resolve(process.cwd(), 'BRN_STAGE3_JSON_SCHEMA_CORRECTIONS.md'), 'utf8');
  const jsonBlocks = [...stage3Doc.matchAll(/```json\s*([\s\S]*?)```/g)].map((m) => JSON.parse(m[1]));
  assert.equal(jsonBlocks.length, 4, 'Expected 4 embedded JSON blocks in BRN_STAGE3_JSON_SCHEMA_CORRECTIONS.md');

  // POS-01, POS-02, POS-03 pass Ajv2020 strict with zero errors
  assert.equal(validatePassport(jsonBlocks[0]), true, JSON.stringify(validatePassport.errors));
  assert.equal(validatePassport(jsonBlocks[1]), true, JSON.stringify(validatePassport.errors));
  assert.equal(validateMeta(jsonBlocks[2]), true, JSON.stringify(validateMeta.errors));

  // POS-05 M0.2 classification ui_profile[] passes frozen M0.2 schema
  const m02Ajv = new AjvCtor({ strict: false, allErrors: true, allowUnionTypes: true });
  const m02ClassSchema = JSON.parse(
    fs.readFileSync(path.resolve(process.cwd(), 'schemas/bookpackage/classification.schema.json'), 'utf8'),
  ) as Record<string, unknown>;
  const validateM02Class = m02Ajv.compile(m02ClassSchema);
  assert.equal(validateM02Class(jsonBlocks[3]), true);
  assert.equal(validateM02Class({ ...jsonBlocks[3], ui_profile: 'technical_handbook' }), false);

  // Negative checks against unmodified BPKG v1.0.0 PROPOSED schemas
  assert.equal(validatePassport({ ...jsonBlocks[0], x_CamelCase: {} }), false);
  assert.equal(
    validateMeta({ ...jsonBlocks[2], capabilities: [...jsonBlocks[2].capabilities, 'dual_page_view'] }),
    false,
  );
  assert.equal(
    validateMeta({ ...jsonBlocks[2], capabilities: [...jsonBlocks[2].capabilities, 'search_db'] }),
    false,
  );
  assert.equal(
    validateReadiness({
      schema_version: '1.0.0',
      book_id: 'book_0123456789abcdef',
      source_pdf_sha256: 'a'.repeat(64),
      generated_at: '2026-12-30T09:00:00Z',
      production_readiness: 'working',
      metrics: {
        source_integrity: { source_pdf_included: true, source_sha256_verified: true, page_count: 1 },
        text_coverage: {
          pages_with_text_layer: 1,
          pages_without_text_layer: 0,
          digital_text_pages: 1,
          scanned_pages: 0,
          corrupted_text_layer_pages: 0,
          mixed_pages: 0,
          unknown_pages: 0,
        },
        structural_extraction: {
          total_nodes: 1,
          headings: 1,
          paragraphs: 0,
          tables: 0,
          formulas: 0,
          figures: 0,
          toc_entries: 0,
          toc_ambiguous_entries: 0,
        },
        anchor_geometry: { total_anchors: 1, passed: 1, failed: 0, not_checked: 0 },
        encoding_quality: { blocks_with_encoding_warning: 0, pages_with_encoding_warning: 0, dehyphenation_edits: 0 },
        human_review: { not_reviewed: 1, confirmed: 0, reconstructed: 0, uncertain: 0, confirmed_lost: 0, rejected: 0 },
        ocr_status: { ocr_engine_executed: false, ocr_candidate_pages: 0 },
      },
      warnings: [],
      errors: [],
      x_brn_debug: { nested: { overall_score: 0.98 } },
    }),
    false,
  );

  // BRN-local unknown x_* ZIP/JSON round-trip preservation (NOT a claim about ABB importer!)
  const unknownExt = { int_val: 1, null_val: null, arr: [true, 'ё', 'ї'], nested: { k: 'v' } };
  const passportWithUnknown = { ...jsonBlocks[0], x_unknown_roundtrip: unknownExt };
  assert.equal(validatePassport(passportWithUnknown), true);
  const zipBuf = createSafeZipBuffer([
    { path: 'passport/metadata.json', data: Buffer.from(JSON.stringify(passportWithUnknown, null, 2), 'utf8') },
  ]);
  const roundTripped = JSON.parse(
    readSafeZipBuffer(zipBuf)[0].data.toString('utf8'),
  ) as { x_unknown_roundtrip: unknown };
  assert.deepEqual(roundTripped.x_unknown_roundtrip, unknownExt);
});
