import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import type { ExtractionDocument } from '../../types/extraction';
import { extractPdfBookmarks } from '../reader/pdfOutlineExtractor';
import { buildReaderDocument, toM02Toc } from '../reader/readerBuilder';
import {
  buildSafeFtsQuery,
  buildSearchDatabaseBuffer,
  querySearchDatabase,
} from './searchIndexBuilder';
import { buildBookPackageArchive } from './bpkgBuilder';
import { unpackVerifiedBookPackage, verifyBookPackageBuffer } from './bpkgReader';
import { rebuildExtractionFromPackageSource } from './readerRecovery';
import { crc32, createSafeZipBuffer, readSafeZipBuffer, ZipSecurityError } from './safeZip';
import { loadBookProject, saveBookProject } from '../project/bookProjectStore';
import { buildProgressiveReconstructionReport } from '../reconstruction/reconstructionReport';

const FIXTURE_PDF_PATH = path.resolve(process.cwd(), 'examples', 'fixtures', 'intro_mechanics_test_book.pdf');
const FIXTURE_SHA256 = '15d6c47d88431813b568e2c05af3230c6e6a0b23ae2058041157082e514102b6';
const FIXTURE_EXTRACTION_PATH = path.resolve(
  process.cwd(),
  'storage',
  'extractions',
  'book_15d6c47d88431813',
  'extraction-result.json',
);
const FIXTURE_ASSETS_DIR = path.resolve(
  process.cwd(),
  'storage',
  'extractions',
  'book_15d6c47d88431813',
  'assets',
);

function buildRawSingleEntryZip(
  entryName: string,
  payload: Buffer,
  opts?: { method?: 0 | 8; externalAttr?: number; duplicate?: boolean },
): Buffer {
  const entries = opts?.duplicate ? [entryName, entryName] : [entryName];
  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  let offset = 0;
  const method = opts?.method ?? 0;
  const comp = method === 8 ? zlib.deflateRawSync(payload, { level: 9 }) : payload;
  const checksum = crc32(payload);
  const extAttr = opts?.externalAttr ?? (0o100644 << 16) >>> 0;

  for (const name of entries) {
    const nameBuf = Buffer.from(name, 'utf8');
    const lfh = Buffer.alloc(30);
    lfh.writeUInt32LE(0x04034b50, 0);
    lfh.writeUInt16LE(20, 4);
    lfh.writeUInt16LE(0x0800, 6);
    lfh.writeUInt16LE(method, 8);
    lfh.writeUInt32LE(checksum, 14);
    lfh.writeUInt32LE(comp.length, 18);
    lfh.writeUInt32LE(payload.length, 22);
    lfh.writeUInt16LE(nameBuf.length, 26);
    localParts.push(lfh, nameBuf, comp);

    const cdh = Buffer.alloc(46);
    cdh.writeUInt32LE(0x02014b50, 0);
    cdh.writeUInt16LE((3 << 8) | 20, 4);
    cdh.writeUInt16LE(20, 6);
    cdh.writeUInt16LE(0x0800, 8);
    cdh.writeUInt16LE(method, 10);
    cdh.writeUInt32LE(checksum, 16);
    cdh.writeUInt32LE(comp.length, 20);
    cdh.writeUInt32LE(payload.length, 24);
    cdh.writeUInt16LE(nameBuf.length, 28);
    cdh.writeUInt32LE(extAttr >>> 0, 38);
    cdh.writeUInt32LE(offset, 42);
    centralParts.push(cdh, nameBuf);

    offset += lfh.length + nameBuf.length + comp.length;
  }

  const cdBuf = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(cdBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);
  return Buffer.concat([...localParts, cdBuf, eocd]);
}

function loadFixtureExtraction(): ExtractionDocument {
  assert.ok(fs.existsSync(FIXTURE_PDF_PATH), 'Permanent fixture PDF must exist');
  assert.ok(fs.existsSync(FIXTURE_EXTRACTION_PATH), 'M1.1 extraction fixture JSON must exist');
  const pdfBuf = fs.readFileSync(FIXTURE_PDF_PATH);
  const sha = createHash('sha256').update(pdfBuf).digest('hex');
  assert.equal(sha, FIXTURE_SHA256, 'Permanent fixture SHA-256 must remain immutable');
  return JSON.parse(fs.readFileSync(FIXTURE_EXTRACTION_PATH, 'utf8')) as ExtractionDocument;
}

test('M1.2: Reader Representation preserves fixture integrity, groups tables, flags encoding warnings, and reconciles multi-source TOC', async () => {
  const extraction = loadFixtureExtraction();
  const pdfBuf = fs.readFileSync(FIXTURE_PDF_PATH);
  const bookmarks = await extractPdfBookmarks(pdfBuf);

  assert.ok(bookmarks.length >= 10, `Expected >= 10 PDF bookmarks, got ${bookmarks.length}`);

  const reader = buildReaderDocument(extraction, {
    pdfBookmarks: bookmarks,
    sourceAvailable: true,
    bpkgAvailable: false,
  });

  assert.equal(reader.page_count, 24);
  assert.equal(reader.source_sha256, FIXTURE_SHA256);
  assert.ok(reader.toc_sources_present.includes('pdf_bookmark'));
  assert.ok(reader.toc_sources_present.includes('printed_toc'));
  assert.ok(reader.toc_sources_present.includes('heading'));
  assert.ok(reader.toc.length >= 8, `Expected >= 8 top-level TOC entries, got ${reader.toc.length}`);

  // Verify printed page label differs or matches physical page accurately and ambiguity is recorded when PDF bookmarks are stale
  const introToc = reader.toc.find((t) => t.title.includes('Введение'));
  assert.ok(introToc, 'TOC should include "1. Введение"');
  assert.equal(introToc.printed_page_label, '3');
  assert.equal(introToc.pdf_page_index, 2); // 0-based page 3

  // Verify grouped tables and figures exist
  const tableBlocks = reader.blocks.filter((b) => b.kind === 'table');
  const figureBlocks = reader.blocks.filter((b) => b.kind === 'figure');
  const formulaBlocks = reader.blocks.filter((b) => b.kind === 'formula');
  assert.ok(tableBlocks.length >= 1, 'Expected grouped table blocks');
  assert.equal(figureBlocks.length, 7, 'Expected 7 extracted figures');
  assert.ok(formulaBlocks.length >= 2, 'Expected formula blocks including dimension formula');

  // Verify encoding warning flag catches \u0000 without deleting source text
  assert.ok(reader.encoding_warning_count >= 1, 'Expected at least 1 encoding warning on fixture');

  // Strict M0.2 TOC export contains no forbidden fields
  const m02Toc = toM02Toc(reader.toc);
  assert.ok(m02Toc.length >= 5);
  for (const item of m02Toc) {
    assert.ok(typeof item.node_id === 'string');
    assert.ok(typeof item.title === 'string');
    assert.ok(Array.isArray(item.children));
    assert.equal('ambiguity_note' in item, false);
    assert.equal('sources' in item, false);
  }
});

test('M1.2: SQLite FTS5 search.db handles Cyrillic, Latin, math symbols, safe escaping, and Python interoperability', async () => {
  const extraction = loadFixtureExtraction();
  const reader = buildReaderDocument(extraction);
  const { buffer: dbBuffer, indexedCount } = buildSearchDatabaseBuffer(reader);

  assert.ok(indexedCount > 100, `Expected >100 indexed FTS5 records, got ${indexedCount}`);
  assert.ok(dbBuffer.length > 4096);

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bpkg-fts-test-'));
  const dbPath = path.join(tmpDir, 'search.db');
  fs.writeFileSync(dbPath, dbBuffer);

  try {
    // Cyrillic query
    const cyrHits = querySearchDatabase(dbPath, 'Ньютона');
    assert.ok(cyrHits.length >= 1, 'Expected Cyrillic search hits for "Ньютона"');
    assert.ok(cyrHits[0].page_number >= 1 && cyrHits[0].page_number <= 24);
    assert.equal(cyrHits[0].normalized_bbox.length, 4);

    // Mixed / Latin query
    const latHits = querySearchDatabase(dbPath, 'sin');
    assert.ok(latHits.length >= 1, 'Expected Latin search hits for "sin"');

    // Formula / Greek symbol fallback query
    const symHits = querySearchDatabase(dbPath, 'Δv');
    assert.ok(symHits.length >= 1, 'Expected math symbol search hits for "Δv"');

    // Safe escaping on malformed FTS5 operators
    assert.ok(buildSafeFtsQuery('"unclosed AND OR * (test)') !== null);
    const weirdHits = querySearchDatabase(dbPath, '"unclosed AND OR * (кинематика)');
    assert.ok(Array.isArray(weirdHits));

    // Verify Python 3 sqlite3 reads the exact same .db file cleanly
    const pyOut = execFileSync(
      'python3',
      [
        '-c',
        `import sqlite3, sys; c=sqlite3.connect(sys.argv[1]); print(c.execute("SELECT COUNT(*) FROM search_fts WHERE search_fts MATCH ?", ("Ньютона*",)).fetchone()[0])`,
        dbPath,
      ],
      { encoding: 'utf8' },
    ).trim();
    assert.ok(Number(pyOut) >= 1, `Python sqlite3 should read search.db FTS5 hits, got: ${pyOut}`);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('M1.2: BookPackage (.bpkg) builder produces valid M0.2 archive with untouched source.pdf, no self-hash, and round-trip unpack', async () => {
  const extraction = loadFixtureExtraction();
  const pdfBuf = fs.readFileSync(FIXTURE_PDF_PATH);
  const bookmarks = await extractPdfBookmarks(pdfBuf);
  const reader = buildReaderDocument(extraction, { pdfBookmarks: bookmarks });

  const { archiveBuffer, summary } = buildBookPackageArchive({
    extraction,
    readerDoc: reader,
    sourcePdfBuffer: pdfBuf,
    assetsDir: FIXTURE_ASSETS_DIR,
    packageProfile: 'full',
  });

  assert.equal(summary.integrity_verified, true);
  assert.equal(summary.schema_valid, true);
  assert.equal(summary.has_source_pdf, true);
  assert.equal(summary.has_search_db, true);
  assert.equal(summary.relations_count, 0, 'No fabricated semantic relations allowed in M1.2');
  assert.equal(summary.source_pdf_sha256, FIXTURE_SHA256);
  assert.equal(summary.assets_count, 7);

  // Full unpack & verify
  const unpacked = unpackVerifiedBookPackage(archiveBuffer);
  assert.equal(unpacked.verification.valid, true);
  assert.equal(unpacked.verification.integrity_passed, true);
  assert.equal(unpacked.verification.source_pdf_hash_matched, true);
  assert.equal(unpacked.verification.schemas_valid, true);
  assert.equal(unpacked.verification.search_db_valid, true);
  assert.ok(unpacked.sourcePdfBuffer !== null);
  assert.equal(
    createHash('sha256').update(unpacked.sourcePdfBuffer).digest('hex'),
    FIXTURE_SHA256,
    'Embedded source.pdf bytes must match original fixture SHA-256 exactly',
  );

  // Confirm package-integrity.json does NOT self-hash
  const filesMap = unpacked.integrity.files as Record<string, unknown>;
  assert.equal('package-integrity.json' in filesMap, false);
  assert.equal('source.pdf' in filesMap, true);
  assert.equal('search.db' in filesMap, true);
});

test('M1.5 P0: imported full BookPackage rebuilds Reader extraction from embedded source without changing package identity', async () => {
  const extraction = loadFixtureExtraction();
  const pdfBuf = fs.readFileSync(FIXTURE_PDF_PATH);
  const reader = buildReaderDocument(extraction);
  const { archiveBuffer } = buildBookPackageArchive({
    extraction,
    readerDoc: reader,
    sourcePdfBuffer: pdfBuf,
    assetsDir: FIXTURE_ASSETS_DIR,
    packageProfile: 'full',
  });
  const unpacked = unpackVerifiedBookPackage(archiveBuffer);
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'brn-import-reader-'));

  try {
    const recovery = await rebuildExtractionFromPackageSource(unpacked, tmpDir);
    assert.equal(recovery.status, 'restored');
    assert.ok(recovery.extraction);
    assert.equal(recovery.extraction.book_id, unpacked.verification.book_id);
    assert.equal(recovery.extraction.source_sha256, unpacked.manifest.source_pdf_sha256);
    assert.equal(
      createHash('sha256').update(unpacked.sourcePdfBuffer!).digest('hex'),
      extraction.source_sha256,
      'Imported original PDF bytes and SHA-256 must remain unchanged',
    );

    const restoredReader = buildReaderDocument(recovery.extraction, { sourceAvailable: true, bpkgAvailable: true });
    assert.ok(restoredReader.blocks.length > 0, 'Reader must have content after import');
    assert.deepEqual(
      restoredReader.blocks.map((block) => block.node_id).sort(),
      unpacked.nodes.map((node) => String(node.node_id)).sort(),
      'Reader node identities must remain stable across package import recovery',
    );
    assert.ok(restoredReader.blocks.every((block) => block.anchor.page_index >= 0));
    assert.equal(unpacked.verification.valid, true);
    assert.equal(unpacked.verification.source_pdf_hash_matched, true);
    assert.deepEqual(unpacked.relations, []);

    const compact = buildBookPackageArchive({
      extraction,
      readerDoc: reader,
      sourcePdfBuffer: pdfBuf,
      packageProfile: 'compact',
    });
    const compactUnpacked = unpackVerifiedBookPackage(compact.archiveBuffer);
    const incomplete = await rebuildExtractionFromPackageSource(compactUnpacked, path.join(tmpDir, 'compact'));
    assert.equal(incomplete.status, 'incomplete');
    assert.equal(incomplete.extraction, null);
    assert.match(incomplete.reason ?? '', /no source\.pdf/i);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('M1.2 Security: rejects ZIP Slip, backslash traversal, duplicate entries, symlinks, zip bombs, and tampered hashes', () => {
  // 1. ZIP Slip ../
  assert.throws(
    () => readSafeZipBuffer(buildRawSingleEntryZip('../evil.txt', Buffer.from('bad'))),
    (err: unknown) => err instanceof ZipSecurityError && err.code === 'ZIP_SLIP',
  );

  // 2. Backslash traversal
  assert.throws(
    () => readSafeZipBuffer(buildRawSingleEntryZip('assets\\..\\evil.txt', Buffer.from('bad'))),
    (err: unknown) => err instanceof ZipSecurityError && err.code === 'ZIP_SLIP',
  );

  // 3. Duplicate entries
  assert.throws(
    () => readSafeZipBuffer(buildRawSingleEntryZip('manifest.json', Buffer.from('{}'), { duplicate: true })),
    (err: unknown) => err instanceof ZipSecurityError && err.code === 'DUPLICATE_ENTRY',
  );

  // 4. UNIX symlink (S_IFLNK = 0o120000)
  assert.throws(
    () =>
      readSafeZipBuffer(
        buildRawSingleEntryZip('link.txt', Buffer.from('/etc/passwd'), {
          externalAttr: (0o120777 << 16) >>> 0,
        }),
      ),
    (err: unknown) => err instanceof ZipSecurityError && err.code === 'SYMLINK_FORBIDDEN',
  );

  // 5. Zip bomb (high compression ratio)
  const zeroBlob = Buffer.alloc(512 * 1024, 0x41);
  assert.throws(
    () =>
      readSafeZipBuffer(buildRawSingleEntryZip('bomb.txt', zeroBlob, { method: 8 }), {
        maxCompressionRatio: 20,
      }),
    (err: unknown) => err instanceof ZipSecurityError && err.code === 'COMPRESSION_RATIO_EXCEEDED',
  );

  // 6. Tampered SHA-256 / self-hash in package-integrity.json
  const selfHashZip = createSafeZipBuffer([
    { path: 'manifest.json', data: Buffer.from('{"book_id":"book_1234567890abcdef"}') },
    {
      path: 'package-integrity.json',
      data: Buffer.from(
        JSON.stringify({
          algorithm: 'sha256',
          files: {
            'manifest.json': { sha256: '0'.repeat(64), size_bytes: 10 },
            'package-integrity.json': { sha256: '1'.repeat(64), size_bytes: 10 },
          },
        }),
      ),
    },
  ]);
  const res = verifyBookPackageBuffer(selfHashZip);
  assert.equal(res.valid, false);
  assert.equal(res.integrity_passed, false);
  assert.ok(res.issues.some((i) => i.code === 'SELF_HASH_FORBIDDEN'));
  assert.ok(res.issues.some((i) => i.code === 'SHA256_MISMATCH'));
});

test('M1.2: Book Project & User Data persist separately and survive re-extraction', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bpkg-proj-test-'));
  const bookId = 'book_15d6c47d88431813';
  try {
    const saved = saveBookProject(tmpDir, bookId, FIXTURE_SHA256, {
      reader_preferences: {
        fontFamily: 'mono',
        fontSizePx: 20,
        lineHeight: 1.8,
        contentMaxWidthPx: 820,
        theme: 'sepia',
        splitRatio: 0.52,
      },
      toc_overrides: [
        { node_id: 'p2_b1', custom_title: '1. Введение (правка)', updated_at: new Date().toISOString() },
      ],
      user_data: {
        bookmarks: [
          { id: 'bm_1', node_id: 'p7_b1', page_index: 7, title: 'Кинематика', created_at: new Date().toISOString() },
        ],
        notes: [
          {
            id: 'note_1',
            node_id: 'p7_b1',
            page_index: 7,
            text: 'Повторить формулы перемещения',
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          },
        ],
        last_page_index: 7,
        last_node_id: 'p7_b1',
      },
    });

    assert.equal(saved.reader_preferences.theme, 'sepia');
    assert.equal(saved.user_data.bookmarks.length, 1);

    // Reload simulating fresh session after PDF re-extraction
    const reloaded = loadBookProject(tmpDir, bookId, FIXTURE_SHA256);
    assert.equal(reloaded.reader_preferences.fontFamily, 'mono');
    assert.equal(reloaded.reader_preferences.fontSizePx, 20);
    assert.equal(reloaded.reader_preferences.splitRatio, 0.52);
    assert.equal(reloaded.toc_overrides[0].custom_title, '1. Введение (правка)');
    assert.equal(reloaded.user_data.bookmarks[0].node_id, 'p7_b1');
    assert.equal(reloaded.user_data.notes[0].text, 'Повторить формулы перемещения');
    assert.equal(reloaded.user_data.last_page_index, 7);

    // Updating only preferences must NOT wipe bookmarks/notes/overrides
    const updatedPrefsOnly = saveBookProject(tmpDir, bookId, FIXTURE_SHA256, {
      reader_preferences: { ...reloaded.reader_preferences, theme: 'dark' },
    });
    assert.equal(updatedPrefsOnly.reader_preferences.theme, 'dark');
    assert.equal(updatedPrefsOnly.user_data.bookmarks.length, 1);
    assert.equal(updatedPrefsOnly.user_data.notes.length, 1);
    assert.equal(updatedPrefsOnly.toc_overrides.length, 1);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Regression: BookPackage keeps "und" when language is undetermined, safeZip ignores fake EOCD in comment, and Reconstruction Report flags corrupted text layers honestly', () => {
  // 1. Undetermined language must stay "und" (not silently rewritten to "ru")
  const extraction = loadFixtureExtraction();
  const pdfBuf = fs.readFileSync(FIXTURE_PDF_PATH);
  const undExtraction: ExtractionDocument = {
    ...extraction,
    summary: { ...extraction.summary, detected_languages: [] },
  };
  const undReader = buildReaderDocument(undExtraction);
  const { archiveBuffer } = buildBookPackageArchive({
    extraction: undExtraction,
    readerDoc: undReader,
    sourcePdfBuffer: pdfBuf,
    packageProfile: 'full',
  });
  const unpacked = unpackVerifiedBookPackage(archiveBuffer);
  assert.equal(unpacked.manifest.language, 'und');
  assert.deepEqual(unpacked.manifest.languages, ['und']);

  // 2. safeZip ignores bogus EOCD bytes inside trailing ZIP comment
  const validZip = createSafeZipBuffer([{ path: 'manifest.json', data: Buffer.from('{}') }]);
  const fakeComment = Buffer.from('PK\x05\x06' + 'x'.repeat(20), 'latin1');
  const commentedZip = Buffer.from(validZip);
  commentedZip.writeUInt16LE(fakeComment.length, commentedZip.length - 2);
  const withComment = Buffer.concat([commentedZip, fakeComment]);
  const parsedEntries = readSafeZipBuffer(withComment);
  assert.equal(parsedEntries.length, 1);
  assert.equal(parsedEntries[0].path, 'manifest.json');

  // 3. Reconstruction report marks corrupted_text_layer as ambiguous (NOT checked) and status as partial
  const corruptExtraction: ExtractionDocument = {
    ...extraction,
    page_count: 1,
    pages: [
      {
        ...extraction.pages[0],
        page_index: 0,
        has_text_layer: true,
        raw_text: 'Текст \u0000\u0000\u0000\uFFFD\uFFFD\uFFFD повреждён',
        text_blocks: [
          {
            ...extraction.pages[0].text_blocks[0],
            text: 'Текст \u0000\u0000\u0000\uFFFD\uFFFD\uFFFD повреждён',
            verification_status: 'verified',
            anchor_check: 'passed',
            anchors: [{ anchor_type: 'page_anchor', page_index: 0 }],
          },
        ],
        images: [],
      },
    ],
  };
  const corruptReader = buildReaderDocument(corruptExtraction);
  const report = buildProgressiveReconstructionReport(corruptExtraction, corruptReader);
  assert.equal(report.status, 'partial');
  assert.equal(report.pages[0].coverage_classification, 'corrupted_text_layer');
  assert.equal(report.pages[0].ocr_candidate, true);
  assert.ok(report.pages[0].states.includes('ambiguous'));
  assert.equal(report.pages[0].states.includes('anchors_passed'), false);
  assert.ok(report.pages[0].warnings.some((w) => /Corrupted text layer/i.test(w)));
});
