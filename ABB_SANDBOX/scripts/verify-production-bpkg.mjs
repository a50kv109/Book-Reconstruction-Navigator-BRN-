import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import Ajv2020 from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SANDBOX_ROOT = path.resolve(__dirname, '..');
const UPSTREAM_SCHEMAS_DIR = path.join(
  SANDBOX_ROOT,
  'abb-upstream',
  'schemas',
  'production-bpkg-v1.0.0-draft',
);
const INBOX_DIR = path.join(SANDBOX_ROOT, 'inbox');
const require = createRequire(import.meta.url);

// Minimal standalone ZIP reader (independent of BRN's src/lib/bpkg/safeZip.ts)
function readZipEntriesStandalone(zipBuf) {
  let eocdOffset = -1;
  const minOff = Math.max(0, zipBuf.length - 65557);
  for (let i = zipBuf.length - 22; i >= minOff; i--) {
    if (zipBuf.readUInt32LE(i) === 0x06054b50) {
      const commentLen = zipBuf.readUInt16LE(i + 20);
      if (i + 22 + commentLen === zipBuf.length) {
        eocdOffset = i;
        break;
      }
    }
  }
  if (eocdOffset === -1) throw new Error('EOCD not found in ZIP');

  const count = zipBuf.readUInt16LE(eocdOffset + 10);
  let cdPos = zipBuf.readUInt32LE(eocdOffset + 16);
  const files = new Map();

  for (let i = 0; i < count; i++) {
    if (zipBuf.readUInt32LE(cdPos) !== 0x02014b50) {
      throw new Error(`Invalid central directory header at index ${i}`);
    }
    const method = zipBuf.readUInt16LE(cdPos + 10);
    const compressedSize = zipBuf.readUInt32LE(cdPos + 20);
    const nameLen = zipBuf.readUInt16LE(cdPos + 28);
    const extraLen = zipBuf.readUInt16LE(cdPos + 30);
    const commentLen = zipBuf.readUInt16LE(cdPos + 32);
    const localOff = zipBuf.readUInt32LE(cdPos + 42);
    const entryName = zipBuf.subarray(cdPos + 46, cdPos + 46 + nameLen).toString('utf8');
    cdPos += 46 + nameLen + extraLen + commentLen;

    if (entryName.endsWith('/')) continue;
    if (entryName.includes('..') || entryName.includes('\\') || entryName.startsWith('/')) {
      throw new Error(`Unsafe ZIP path: ${entryName}`);
    }
    if (zipBuf.readUInt32LE(localOff) !== 0x04034b50) {
      throw new Error(`Invalid local file header for ${entryName}`);
    }
    const lfNameLen = zipBuf.readUInt16LE(localOff + 26);
    const lfExtraLen = zipBuf.readUInt16LE(localOff + 28);
    const dataStart = localOff + 30 + lfNameLen + lfExtraLen;
    const rawSlice = zipBuf.subarray(dataStart, dataStart + compressedSize);
    const data = method === 0 ? Buffer.from(rawSlice) : method === 8 ? zlib.inflateRawSync(rawSlice) : null;
    if (!data) throw new Error(`Unsupported compression method ${method} for ${entryName}`);
    files.set(entryName, { method, data });
  }
  return files;
}

function sha256(buf) {
  return createHash('sha256').update(buf).digest('hex');
}

function loadAbbSchemaValidators() {
  const ajv = new Ajv2020({ allErrors: true, strict: false });
  addFormats(ajv);

  const schemaFiles = [
    'common.defs.schema.json',
    'package-meta.schema.json',
    'book-source.schema.json',
    'page-map.schema.json',
    'passport-metadata.schema.json',
    'sources.schema.json',
    'readiness-report.schema.json',
  ];

  for (const file of schemaFiles) {
    const schemaObj = JSON.parse(fs.readFileSync(path.join(UPSTREAM_SCHEMAS_DIR, file), 'utf8'));
    ajv.addSchema(schemaObj, file);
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

function testSearchDbStandalone(searchDbBuf, expectedMethod) {
  const { DatabaseSync } = require('node:sqlite');
  const tmpFile = path.join(SANDBOX_ROOT, 'inbox', `.tmp_search_check_${process.pid}.sqlite`);
  fs.writeFileSync(tmpFile, searchDbBuf);
  try {
    const db = new DatabaseSync(tmpFile, { readOnly: true });
    const countRow = db.prepare('SELECT COUNT(*) AS cnt FROM documents').get();
    const hits = db
      .prepare('SELECT node_id, title FROM search_fts WHERE search_fts MATCH ? LIMIT 5')
      .all('механика');
    const metaRows = db.prepare('SELECT key, value FROM metadata').all();
    const schemaVer = metaRows.find((r) => r.key === 'schema_version')?.value ?? null;
    db.close();
    return {
      ok: true,
      storeMethodZero: expectedMethod === 0,
      schemaVersion: schemaVer,
      docsCount: Number(countRow?.cnt ?? 0),
      sampleHits: hits.length,
    };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  } finally {
    if (fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile);
  }
}

function inspectPackage(bpkgPath, validators) {
  const zipBuf = fs.readFileSync(bpkgPath);
  const files = readZipEntriesStandalone(zipBuf);

  // 1. Package integrity check
  const integrityEntry = files.get('package-integrity.json');
  const integrityJson = integrityEntry ? JSON.parse(integrityEntry.data.toString('utf8')) : null;
  let integrityOk = Boolean(integrityJson && integrityJson.algorithm === 'sha256');
  const integrityErrors = [];
  if (integrityJson?.files) {
    if ('package-integrity.json' in integrityJson.files) {
      integrityOk = false;
      integrityErrors.push('Self-hash found in package-integrity.json');
    }
    for (const [relPath, entry] of files.entries()) {
      if (relPath === 'package-integrity.json') continue;
      const rec = integrityJson.files[relPath];
      if (!rec) {
        integrityOk = false;
        integrityErrors.push(`Unlisted file: ${relPath}`);
      } else if (rec.sha256 !== sha256(entry.data) || rec.size_bytes !== entry.data.length) {
        integrityOk = false;
        integrityErrors.push(`Checksum/size mismatch for: ${relPath}`);
      }
    }
  }

  // 2. source.pdf check
  const sourcePdfEntry = files.get('source.pdf');
  const sourcePdfValid = Boolean(
    sourcePdfEntry &&
      sourcePdfEntry.method === 0 &&
      sourcePdfEntry.data.subarray(0, 5).toString('ascii') === '%PDF-',
  );

  // 3. Validate each MIN file against upstream ABB Draft 2020-12 JSON Schemas
  const schemaResults = {};
  for (const [pkgPath, validate] of Object.entries(validators)) {
    const entry = files.get(pkgPath);
    if (!entry) {
      schemaResults[pkgPath] = { present: false, valid: false, errorCount: 1, errors: ['Missing file'] };
      continue;
    }
    const data = JSON.parse(entry.data.toString('utf8'));
    const valid = Boolean(validate(data));
    schemaResults[pkgPath] = {
      present: true,
      valid,
      errorCount: valid ? 0 : (validate.errors?.length ?? 0),
      errors: valid
        ? []
        : validate.errors.map((e) => ({
            instancePath: e.instancePath || '/',
            keyword: e.keyword,
            schemaPath: e.schemaPath,
            message: e.message,
            params: e.params,
          })),
    };
  }

  // 4. Functional data checks (regardless of schema key names)
  const manifest = JSON.parse(files.get('manifest.json').data.toString('utf8'));
  const bookSource = JSON.parse(files.get('content/book-source.json').data.toString('utf8'));
  const pageMap = JSON.parse(files.get('navigation/page-map.json').data.toString('utf8'));
  const toc = JSON.parse(files.get('toc.json').data.toString('utf8'));
  const packageMeta = JSON.parse(files.get('package-meta.json').data.toString('utf8'));
  const sourcesJson = JSON.parse(files.get('provenance/sources.json').data.toString('utf8'));
  const maxRawLen = Math.max(...bookSource.blocks.map((b) => (typeof b.raw_text === 'string' ? b.raw_text.length : 0)));
  const over320 = bookSource.blocks.filter((b) => typeof b.raw_text === 'string' && b.raw_text.length > 320).length;
  const confirmedCount = bookSource.blocks.filter((b) => b.status?.human_verification?.status === 'confirmed').length;
  const readingOrderMonotonic = bookSource.blocks.every(
    (b, idx) => idx === 0 || b.reading_order > bookSource.blocks[idx - 1].reading_order,
  );
  const sequentialNodeIdsCount = bookSource.blocks.filter((b) => /^p\d+_(b|img)\d+/.test(b.node_id)).length;
  const nullMediaBoxPagesCount = (pageMap.pages || []).filter((p) => p.media_box === null).length;

  let anchorGeometryOk = true;
  for (const b of bookSource.blocks) {
    for (const a of b.anchors || []) {
      if (a.bbox) {
        const [x0, y0, x1, y1] = a.bbox;
        if (x0 < 0 || y0 < 0 || x1 > 1 || y1 > 1 || x1 <= x0 || y1 <= y0) {
          anchorGeometryOk = false;
        }
      }
    }
  }

  const pdfSha = sourcePdfEntry ? sha256(sourcePdfEntry.data) : null;
  const tripleShaMatch =
    Boolean(pdfSha) &&
    manifest.source_pdf_sha256 === pdfSha &&
    integrityJson?.files?.['source.pdf']?.sha256 === pdfSha &&
    sourcesJson?.sources?.[0]?.sha256 === pdfSha;

  const searchEntry = files.get('search.db');
  const searchCheck = searchEntry ? testSearchDbStandalone(searchEntry.data, searchEntry.method) : { present: false };

  return {
    file: path.basename(bpkgPath),
    zipBytes: zipBuf.length,
    entryCount: files.size,
    integrity: { ok: integrityOk, errors: integrityErrors },
    sourcePdf: {
      present: Boolean(sourcePdfEntry),
      storeMethodZero: sourcePdfEntry?.method === 0,
      pdfHeaderValid: sourcePdfValid,
      sha256: pdfSha,
      tripleShaMatch,
    },
    metaObserved: {
      package_kind: packageMeta.package_kind,
      package_variant: packageMeta.package_variant,
      completeness_tier: packageMeta.completeness_tier,
      production_readiness: packageMeta.production_readiness,
    },
    functionalChecks: {
      blocksCount: bookSource.blocks.length,
      blocksOver320Chars: over320,
      maxRawTextLength: maxRawLen,
      sequentialNodeIdsCount,
      tocTopLevelCount: Array.isArray(toc) ? toc.length : 0,
      readingOrderStrictlyIncreasing: readingOrderMonotonic,
      pageMapCount: pageMap.pages?.length ?? 0,
      nullMediaBoxPagesCount,
      anchorGeometryInUnitRange: anchorGeometryOk,
      humanConfirmedCount: confirmedCount,
      searchDbPresent: Boolean(searchEntry),
      searchCheck,
    },
    abbDraftRev2SchemaValidation: schemaResults,
  };
}

function main() {
  const validators = loadAbbSchemaValidators();
  const bpkgFiles = fs
    .readdirSync(INBOX_DIR)
    .filter((f) => f.endsWith('.bpkg'))
    .sort()
    .map((f) => path.join(INBOX_DIR, f));

  if (bpkgFiles.length === 0) {
    console.error('No .bpkg files found in ABB_SANDBOX/inbox/');
    process.exit(1);
  }

  const reports = bpkgFiles.map((f) => inspectPackage(f, validators));
  console.log(JSON.stringify({ upstreamAbbCommit: '4c4f97e7bec30d3b806a464e74c8ee30e93fef07', reports }, null, 2));
}

main();
