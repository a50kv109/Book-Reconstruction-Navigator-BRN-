import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { inspectPdfBuffer, DEFAULT_MAX_PDF_SIZE_BYTES } from '../../src/lib/pdfInspector.ts';
import { extractPdfStructure } from '../../src/lib/extraction/pdfExtractionEngine.ts';
import { extractPdfBookmarks } from '../../src/lib/reader/pdfOutlineExtractor.ts';
import { buildReaderDocument } from '../../src/lib/reader/readerBuilder.ts';
import { buildBookPackageArchive } from '../../src/lib/bpkg/bpkgBuilder.ts';
import { verifyBookPackageBuffer } from '../../src/lib/bpkg/bpkgReader.ts';
import { readSafeZipBuffer, DEFAULT_ZIP_LIMITS } from '../../src/lib/bpkg/safeZip.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..', '..');
const SANDBOX_ROOT = path.resolve(__dirname, '..');
const FIXTURES_DIR = path.join(SANDBOX_ROOT, 'BPKG_FIXTURES');
const ABB_SCHEMAS_DIR = path.join(
  SANDBOX_ROOT,
  'ABB_SNAPSHOT',
  'schemas',
  'production-bpkg-v1.0.0-draft',
);
const RESULTS_JSON_PATH = path.join(__dirname, 'EMPIRICAL_CHECK_RESULTS.json');
const require = createRequire(import.meta.url);

function sha256Hex(buf) {
  return createHash('sha256').update(buf).digest('hex');
}

function getMemMb() {
  const m = process.memoryUsage();
  return {
    rssMb: Math.round((m.rss / (1024 * 1024)) * 10) / 10,
    heapUsedMb: Math.round((m.heapUsed / (1024 * 1024)) * 10) / 10,
    externalMb: Math.round((m.external / (1024 * 1024)) * 10) / 10,
  };
}

function tryLoadOptionalAjvValidators() {
  const ajvPath = path.join(ROOT_DIR, 'ABB_SANDBOX', 'node_modules', 'ajv', 'dist', '2020.js');
  const fmtPath = path.join(ROOT_DIR, 'ABB_SANDBOX', 'node_modules', 'ajv-formats', 'dist', 'index.js');
  if (!fs.existsSync(ajvPath) || !fs.existsSync(fmtPath)) {
    return null;
  }
  const Ajv2020Mod = require(ajvPath);
  const Ajv2020 = Ajv2020Mod.default ?? Ajv2020Mod;
  const addFormatsMod = require(fmtPath);
  const addFormats = addFormatsMod.default ?? addFormatsMod;
  const ajv = new Ajv2020({ allErrors: true, strict: false });
  addFormats(ajv);
  for (const f of [
    'common.defs.schema.json',
    'package-meta.schema.json',
    'book-source.schema.json',
    'page-map.schema.json',
    'passport-metadata.schema.json',
    'sources.schema.json',
    'readiness-report.schema.json',
  ]) {
    ajv.addSchema(JSON.parse(fs.readFileSync(path.join(ABB_SCHEMAS_DIR, f), 'utf8')), f);
  }
  return {
    'package-meta.json': ajv.getSchema('package-meta.schema.json'),
    'content/book-source.json': ajv.getSchema('book-source.schema.json'),
    'navigation/page-map.json': ajv.getSchema('page-map.schema.json'),
    'passport/metadata.json': ajv.getSchema('passport-metadata.schema.json'),
    'provenance/sources.json': ajv.getSchema('sources.schema.json'),
    'reports/readiness-report.json': ajv.getSchema('readiness-report.schema.json'),
  };
}

function loadRawAbbSchemas() {
  const out = {};
  for (const f of fs.readdirSync(ABB_SCHEMAS_DIR)) {
    if (!f.endsWith('.schema.json')) continue;
    out[f] = JSON.parse(fs.readFileSync(path.join(ABB_SCHEMAS_DIR, f), 'utf8'));
  }
  return out;
}

function auditDraftRev2ContractDirect(filesByPath, schemas) {
  const parseJson = (p) => JSON.parse(filesByPath.get(p).data.toString('utf8'));
  const diffKeys = (actualObj, schemaProps) => {
    const actualKeys = Object.keys(actualObj || {});
    const allowedKeys = new Set(Object.keys(schemaProps || {}));
    return {
      unexpectedKeys: actualKeys.filter((k) => !allowedKeys.has(k) && !/^x_[a-z0-9_]+$/.test(k)),
    };
  };

  const pkgMeta = parseJson('package-meta.json');
  const pkgSchema = schemas['package-meta.schema.json'];
  const pkgReqMissing = (pkgSchema.required || []).filter((k) => !(k in pkgMeta));
  const pkgAllowedCap = new Set(pkgSchema.properties?.capabilities?.items?.enum || []);
  const pkgBadCaps = (pkgMeta.capabilities || []).filter((c) => !pkgAllowedCap.has(c));

  const bookSource = parseJson('content/book-source.json');
  const bsSchema = schemas['book-source.schema.json'];
  const bsReqMissing = (bsSchema.required || []).filter((k) => !(k in bookSource));
  const blkSchemaProps = bsSchema.properties?.blocks?.items?.properties || {};
  const blkRequired = bsSchema.properties?.blocks?.items?.required || [];
  const sampleBlk = bookSource.blocks?.[0] || {};
  const missingBlkReq = blkRequired.filter((k) => !(k in sampleBlk));
  const unexpectedBlkKeys = diffKeys(sampleBlk, blkSchemaProps).unexpectedKeys;

  const pageMap = parseJson('navigation/page-map.json');
  const pmSchema = schemas['page-map.schema.json'];
  const pmReqMissing = (pmSchema.required || []).filter((k) => !(k in pageMap));
  const pmItemSchema = pmSchema.properties?.pages?.items || {};
  const pmAllowedCov = new Set(pmItemSchema.properties?.coverage_class?.enum || []);
  const badCovClasses = Array.from(
    new Set((pageMap.pages || []).map((p) => p.coverage_class).filter((c) => !pmAllowedCov.has(c))),
  );

  const passport = parseJson('passport/metadata.json');
  const ppSchema = schemas['passport-metadata.schema.json'];
  const ppReqMissing = (ppSchema.required || []).filter((k) => !(k in passport));

  const sources = parseJson('provenance/sources.json');
  const srcSchema = schemas['sources.schema.json'];
  const srcReqMissing = (srcSchema.required || []).filter((k) => !(k in sources));
  const srcItemSchema = srcSchema.properties?.sources?.items || {};

  const readiness = parseJson('reports/readiness-report.json');
  const rrSchema = schemas['readiness-report.schema.json'];
  const rrReqMissing = (rrSchema.required || []).filter((k) => !(k in readiness));

  return {
    'package-meta.json': {
      missingRequired: pkgReqMissing,
      unexpectedRootKeys: diffKeys(pkgMeta, pkgSchema.properties).unexpectedKeys,
      disallowedCapabilities: pkgBadCaps,
      hasTocCapability: (pkgMeta.capabilities || []).includes('toc'),
      productionReadinessValue: pkgMeta.production_readiness,
      expectedProductionReadinessEnum: pkgSchema.properties?.production_readiness?.enum,
    },
    'content/book-source.json': {
      missingRootRequired: bsReqMissing,
      unexpectedRootKeys: diffKeys(bookSource, bsSchema.properties).unexpectedKeys,
      sampleBlockMissingRequired: missingBlkReq,
      sampleBlockUnexpectedKeys: unexpectedBlkKeys,
      blocksWithNullRoleTag: bookSource.blocks.filter((b) => b.role_tag === null).length,
      blocksWithSequentialNodeId: bookSource.blocks.filter((b) => /^p\d+_(b|img)\d+$/.test(b.node_id)).length,
      anchorsWithNonRev2Kind: bookSource.blocks.reduce(
        (acc, b) => acc + (b.anchors || []).filter((a) => !['page_anchor', 'region_anchor', 'text_anchor'].includes(a.kind)).length,
        0,
      ),
      blocksMissingReliabilityStatus: bookSource.blocks.filter((b) => !b.status?.reliability_status).length,
    },
    'navigation/page-map.json': {
      missingRootRequired: pmReqMissing,
      unexpectedRootKeys: diffKeys(pageMap, pmSchema.properties).unexpectedKeys,
      pagesWithNullMediaBox: pageMap.pages.filter((p) => p.media_box === null).length,
      disallowedCoverageClasses: badCovClasses,
      unexpectedPageKeys: diffKeys(pageMap.pages?.[0], pmItemSchema.properties).unexpectedKeys,
    },
    'passport/metadata.json': {
      missingRootRequired: ppReqMissing,
      unexpectedRootKeys: diffKeys(passport, ppSchema.properties).unexpectedKeys,
    },
    'provenance/sources.json': {
      missingRootRequired: srcReqMissing,
      unexpectedRootKeys: diffKeys(sources, srcSchema.properties).unexpectedKeys,
      sourceRoleObserved: sources.sources?.[0]?.role ?? null,
      expectedRoles: srcItemSchema.properties?.role?.enum ?? [],
      unexpectedSourceRecordKeys: diffKeys(sources.sources?.[0], srcItemSchema.properties).unexpectedKeys,
    },
    'reports/readiness-report.json': {
      missingRootRequired: rrReqMissing,
      unexpectedRootKeys: diffKeys(readiness, rrSchema.properties).unexpectedKeys,
      observedMetricGroups: Object.keys(readiness.metrics || {}),
      expectedMetricGroups: Object.keys(rrSchema.properties?.metrics_groups?.properties || {}),
    },
  };
}

function createPaddedPdf(sourcePdfBuffer, targetSizeBytes) {
  const latin = sourcePdfBuffer.toString('latin1');
  const xrefIdx = latin.lastIndexOf('\nxref\n') !== -1 ? latin.lastIndexOf('\nxref\n') + 1 : latin.lastIndexOf('xref');
  const sxMatch = latin.match(/startxref\s+(\d+)\s+%%EOF/);
  if (!sxMatch) throw new Error('startxref not found');
  const origOffset = parseInt(sxMatch[1], 10);
  const head = sourcePdfBuffer.subarray(0, xrefIdx);
  const tail = sourcePdfBuffer.subarray(xrefIdx);
  let streamLen = Math.max(0, targetSizeBytes - sourcePdfBuffer.length - 80);
  for (let i = 0; i < 3; i++) {
    const dummyHeader = `\n191 0 obj\n<< /Length ${streamLen} >>\nstream\n`;
    const dummyFooter = '\nendstream\nendobj\n';
    const dummyLen = Buffer.byteLength(dummyHeader, 'latin1') + streamLen + Buffer.byteLength(dummyFooter, 'latin1');
    const newOffset = origOffset + dummyLen;
    const newTailLatin = tail.toString('latin1').replace(/startxref\s+\d+\s+%%EOF/, `startxref\n${newOffset}\n%%EOF`);
    const total = head.length + dummyLen + Buffer.byteLength(newTailLatin, 'latin1');
    const diff = targetSizeBytes - total;
    if (diff === 0) break;
    streamLen = Math.max(0, streamLen + diff);
  }
  const dummyHeader = `\n191 0 obj\n<< /Length ${streamLen} >>\nstream\n`;
  const dummyFooter = '\nendstream\nendobj\n';
  const dummyObj = Buffer.concat([
    Buffer.from(dummyHeader, 'latin1'),
    Buffer.alloc(streamLen, 88),
    Buffer.from(dummyFooter, 'latin1'),
  ]);
  const newOffset = origOffset + dummyObj.length;
  const newTailLatin = tail.toString('latin1').replace(/startxref\s+\d+\s+%%EOF/, `startxref\n${newOffset}\n%%EOF`);
  return Buffer.concat([head, dummyObj, Buffer.from(newTailLatin, 'latin1')]);
}

function inspectBuiltPackage(archiveBuf, fileName, optionalAjvValidators, rawAbbSchemas) {
  const entries = readSafeZipBuffer(archiveBuf);
  const byPath = new Map(entries.map((e) => [e.path, e]));
  const totalUncompressed = entries.reduce((acc, e) => acc + e.data.length, 0);
  const verification = verifyBookPackageBuffer(archiveBuf);

  let ajvValidation = null;
  if (optionalAjvValidators) {
    const schemaErrors = {};
    let totalAjvErrors = 0;
    for (const [pkgPath, validate] of Object.entries(optionalAjvValidators)) {
      const entry = byPath.get(pkgPath);
      const parsed = JSON.parse(entry.data.toString('utf8'));
      const ok = Boolean(validate(parsed));
      const errs = ok ? [] : (validate.errors ?? []);
      totalAjvErrors += errs.length;
      schemaErrors[pkgPath] = { valid: ok, errorCount: errs.length };
    }
    ajvValidation = { ajvRuntimeAvailable: true, totalAjvErrors, files: schemaErrors };
  } else {
    ajvValidation = { ajvRuntimeAvailable: false };
  }

  const directRev2ContractAudit = auditDraftRev2ContractDirect(byPath, rawAbbSchemas);

  const bookSource = JSON.parse(byPath.get('content/book-source.json').data.toString('utf8'));
  const pageMap = JSON.parse(byPath.get('navigation/page-map.json').data.toString('utf8'));
  const packageMeta = JSON.parse(byPath.get('package-meta.json').data.toString('utf8'));
  const readiness = JSON.parse(byPath.get('reports/readiness-report.json').data.toString('utf8'));
  const passport = JSON.parse(byPath.get('passport/metadata.json').data.toString('utf8'));
  const sourcesJson = JSON.parse(byPath.get('provenance/sources.json').data.toString('utf8'));
  const srcPdfEntry = byPath.get('source.pdf');
  const searchDbEntry = byPath.get('search.db');

  let searchDbCheck = { present: false };
  if (searchDbEntry) {
    const { DatabaseSync } = require('node:sqlite');
    const tmpDb = path.join(os.tmpdir(), `brn_sync_search_${process.pid}.sqlite`);
    fs.writeFileSync(tmpDb, searchDbEntry.data);
    try {
      const db = new DatabaseSync(tmpDb, { readOnly: true });
      const docsCnt = Number(db.prepare('SELECT COUNT(*) AS c FROM documents').get()?.c ?? 0);
      const schemaVer = db.prepare("SELECT value FROM metadata WHERE key = 'schema_version'").get()?.value ?? null;
      const hits = db.prepare('SELECT node_id, title FROM search_fts WHERE search_fts MATCH ? LIMIT 5').all('механика');
      db.close();
      searchDbCheck = {
        present: true,
        zipMethod: searchDbEntry.method,
        sizeBytes: searchDbEntry.data.length,
        schemaVersion: schemaVer,
        docsCount: docsCnt,
        queryMechanikaHits: hits.length,
      };
    } finally {
      if (fs.existsSync(tmpDb)) fs.unlinkSync(tmpDb);
    }
  }

  return {
    fileName,
    archiveSha256: sha256Hex(archiveBuf),
    archiveSizeBytes: archiveBuf.length,
    totalUncompressedBytes: totalUncompressed,
    zipEntryCount: entries.length,
    entries: entries.map((e) => ({ path: e.path, method: e.method, sizeBytes: e.data.length })),
    brnValidatorResult: {
      valid: verification.valid,
      strictPassed: verification.strictPassed,
      production_valid: verification.production_valid,
      integrity_passed: verification.integrity_passed,
      source_pdf_hash_matched: verification.source_pdf_hash_matched,
      issuesCount: verification.issues.length,
      issues: verification.issues,
    },
    observedPackageMeta: {
      package_kind: packageMeta.package_kind,
      package_variant: packageMeta.package_variant,
      completeness_tier: packageMeta.completeness_tier,
      production_readiness: packageMeta.production_readiness,
      capabilities: packageMeta.capabilities,
    },
    observedContentStats: {
      blocksCount: bookSource.blocks.length,
      sequentialNodeIdsCount: bookSource.blocks.filter((b) => /^p\d+_(b|img)\d+$/.test(b.node_id)).length,
      blocksOver320Chars: bookSource.blocks.filter((b) => (b.raw_text || '').length > 320).length,
      maxRawTextLength: Math.max(...bookSource.blocks.map((b) => (b.raw_text || '').length)),
      humanConfirmedCount: bookSource.blocks.filter((b) => b.status?.human_verification?.status === 'confirmed').length,
      nullRoleTagCount: bookSource.blocks.filter((b) => b.role_tag === null).length,
      tableBlocksCount: bookSource.blocks.filter((b) => b.kind === 'table').length,
      formulaBlocksCount: bookSource.blocks.filter((b) => b.kind === 'formula').length,
      figureBlocksCount: bookSource.blocks.filter((b) => b.kind === 'figure').length,
      pageMapCount: pageMap.pages.length,
      nullMediaBoxPages: pageMap.pages.filter((p) => p.media_box === null).length,
      nonNullCropBoxPages: pageMap.pages.filter((p) => Array.isArray(p.crop_box)).length,
      passportPublicationTypes: passport.classification?.publication_types ?? null,
      readinessProductionReadiness: readiness.production_readiness,
      readinessMetricKeys: Object.keys(readiness.metrics || {}),
      sourcesRole: sourcesJson.sources?.[0]?.role ?? null,
      sourcePdfMethod: srcPdfEntry?.method ?? null,
      sourcePdfSizeBytes: srcPdfEntry?.data.length ?? 0,
    },
    searchDbCheck,
    ajvValidation,
    directRev2ContractAudit,
  };
}

async function main() {
  fs.mkdirSync(FIXTURES_DIR, { recursive: true });
  const fixturePath = path.join(ROOT_DIR, 'examples', 'fixtures', 'intro_mechanics_test_book.pdf');
  const sourcePdfBuffer = fs.readFileSync(fixturePath);
  const sourcePdfSha256 = sha256Hex(sourcePdfBuffer);

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'brn-sync-check-'));
  try {
    const tExtract0 = performance.now();
    const inspection = inspectPdfBuffer(sourcePdfBuffer, 'intro_mechanics_test_book.pdf');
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
    const tExtractMs = Math.round(performance.now() - tExtract0);
    const assetsDir = path.join(tmpDir, 'assets');

    const tBuildWithSearch0 = performance.now();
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
    const tBuildWithSearchMs = Math.round(performance.now() - tBuildWithSearch0);

    const tBuildNoSearch0 = performance.now();
    const builtNoSearch = buildBookPackageArchive({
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
    const tBuildNoSearchMs = Math.round(performance.now() - tBuildNoSearch0);

    const withSearchName = `${inspection.bookId}.production_lite_minimal.bpkg`;
    const noSearchName = `${inspection.bookId}.production_lite_minimal.no_search.bpkg`;
    fs.writeFileSync(path.join(FIXTURES_DIR, withSearchName), builtWithSearch.archiveBuffer);
    fs.writeFileSync(path.join(FIXTURES_DIR, noSearchName), builtNoSearch.archiveBuffer);

    const optionalAjvValidators = tryLoadOptionalAjvValidators();
    const rawAbbSchemas = loadRawAbbSchemas();
    const withSearchReport = inspectBuiltPackage(builtWithSearch.archiveBuffer, withSearchName, optionalAjvValidators, rawAbbSchemas);
    const noSearchReport = inspectBuiltPackage(builtNoSearch.archiveBuffer, noSearchName, optionalAjvValidators, rawAbbSchemas);

    // 50 MB boundary & scale measurement (without writing large binary to disk)
    const t50Start = performance.now();
    const pdf50Mb = createPaddedPdf(sourcePdfBuffer, 50 * 1024 * 1024);
    const insp50 = inspectPdfBuffer(pdf50Mb, 'intro_mechanics_50mb_padded.pdf');
    const ext50 = await extractPdfStructure(pdf50Mb, {
      sourceFileName: insp50.originalName,
      renderPreviews: false,
      extractImages: false,
    });
    const rdr50 = buildReaderDocument(ext50, { pdfBookmarks: [], sourceAvailable: true, bpkgAvailable: false });
    const bpkg50 = buildBookPackageArchive({
      extraction: ext50,
      readerDoc: rdr50,
      sourcePdfBuffer: pdf50Mb,
      packageProfile: 'full',
      packageKind: 'production',
      packageVariant: 'production_lite',
      completenessTier: 'minimal',
      includeSearchDb: false,
    });
    const t50Ms = Math.round(performance.now() - t50Start);
    const memAfter50 = getMemMb();

    const bpkg50Entries = readSafeZipBuffer(bpkg50.archiveBuffer);
    const bpkg50Uncompressed = bpkg50Entries.reduce((acc, e) => acc + e.data.length, 0);

    let over50RejectedCode = null;
    try {
      inspectPdfBuffer(Buffer.alloc(DEFAULT_MAX_PDF_SIZE_BYTES + 1, 0), 'too_big.pdf');
    } catch (err) {
      over50RejectedCode = err?.code ?? String(err);
    }

    const report = {
      generatedAt: new Date().toISOString(),
      nodeVersion: process.version,
      platform: `${process.platform}/${process.arch}`,
      sourceFixture: {
        path: 'examples/fixtures/intro_mechanics_test_book.pdf',
        sizeBytes: sourcePdfBuffer.length,
        sha256: sourcePdfSha256,
        bookId: inspection.bookId,
        pageCount: extraction.page_count,
        extractPlusReaderMs: tExtractMs,
      },
      configuredLimits: {
        DEFAULT_MAX_PDF_SIZE_BYTES,
        DEFAULT_ZIP_LIMITS,
        over50MbRejectionCode: over50RejectedCode,
      },
      buildTimingsMs: {
        withSearchDb: tBuildWithSearchMs,
        withoutSearchDb: tBuildNoSearchMs,
      },
      fixtures: [withSearchReport, noSearchReport],
      scaleCheck50Mb: {
        inputPdfBytes: pdf50Mb.length,
        pages: ext50.page_count,
        blocks: rdr50.blocks.length,
        bpkgSizeBytes: bpkg50.archiveBuffer.length,
        bpkgUncompressedBytes: bpkg50Uncompressed,
        zipEntryCount: bpkg50Entries.length,
        totalMs: t50Ms,
        memoryAfter50Mb: memAfter50,
      },
    };

    fs.writeFileSync(RESULTS_JSON_PATH, JSON.stringify(report, null, 2), 'utf8');
    console.log(JSON.stringify({
      withSearchSize: withSearchReport.archiveSizeBytes,
      noSearchSize: noSearchReport.archiveSizeBytes,
      withSearchBrnValid: withSearchReport.brnValidatorResult.production_valid,
      noSearchBrnValid: noSearchReport.brnValidatorResult.production_valid,
      ajvRuntimeAvailable: withSearchReport.ajvValidation.ajvRuntimeAvailable,
      extractMs: tExtractMs,
      buildWithSearchMs: tBuildWithSearchMs,
      buildNoSearchMs: tBuildNoSearchMs,
      scale50MbMs: t50Ms,
      rssAfter50Mb: memAfter50.rssMb,
    }, null, 2));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
