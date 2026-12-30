import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import multer from 'multer';
import { createHash, randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  isAllowedLoopbackOrigin,
  parseCookieValue,
  resolveRuntimePaths,
  timingSafeTokenMatch,
} from './src/lib/runtime/desktopPaths.ts';
import {
  inspectPdfBuffer,
  PdfValidationError,
} from './src/lib/pdfInspector.ts';
import {
  generateMechanicsTestBookPdf,
  TEST_BOOK_FILE_NAME,
} from './src/lib/testBookGenerator.ts';
import {
  detectExtractionCapabilities,
  extractPdfStructure,
} from './src/lib/extraction/pdfExtractionEngine.ts';
import {
  validateBookPackagePayload,
  type ValidationTarget,
} from './src/lib/bookPackageValidator.ts';
import type {
  DocFileSummary,
  PdfDocumentRecord,
  SchemaFileSummary,
  TestBookSummary,
} from './src/types/factory.ts';
import type {
  ExtractionDocument,
  ExtractionResultListItem,
} from './src/types/extraction.ts';
import type { BpkgBuildSummary, ReaderDocument } from './src/types/dualRepresentation.ts';
import { extractPdfBookmarks } from './src/lib/reader/pdfOutlineExtractor.ts';
import { buildReaderDocument } from './src/lib/reader/readerBuilder.ts';
import {
  buildSearchDatabaseBuffer,
  querySearchDatabase,
} from './src/lib/bpkg/searchIndexBuilder.ts';
import { buildBookPackageArchive } from './src/lib/bpkg/bpkgBuilder.ts';
import { parseBpkgBuildRequestOptions } from './src/lib/bpkg/buildRequest.ts';
import { rebuildExtractionFromPackageSource } from './src/lib/bpkg/readerRecovery.ts';
import { buildProgressiveReconstructionReport, type ProgressiveReconstructionReport } from './src/lib/reconstruction/reconstructionReport.ts';
import {
  unpackVerifiedBookPackage,
  verifyBookPackageBuffer,
} from './src/lib/bpkg/bpkgReader.ts';
import { ZipSecurityError } from './src/lib/bpkg/safeZip.ts';
import {
  loadBookProject,
  saveBookProject,
} from './src/lib/project/bookProjectStore.ts';
import { streamFileWithRange } from './src/lib/http/rangeStreaming.ts';
import {
  classifyPageTextCoverage,
  summarizeDocumentTextCoverage,
} from './src/lib/extraction/textCoverageRouter.ts';
import {
  loadJobProgress,
  runChunkedJobWithCheckpoint,
} from './src/lib/jobs/jobProgressStore.ts';
import { cropPngByNormalizedBBox } from './src/lib/reader/cropService.ts';
import type { ReaderBlockKind } from './src/types/dualRepresentation.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function parsePositiveIntEnv(raw: string | undefined, fallback: number, min: number, max: number): number {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) return fallback;
  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed) || !Number.isInteger(parsed)) return fallback;
  return Math.max(min, Math.min(max, parsed));
}

const RUNTIME_PATHS = resolveRuntimePaths({ moduleDir: __dirname });
const IS_DESKTOP_MODE = RUNTIME_PATHS.isDesktopMode;
const HOST = RUNTIME_PATHS.host;
const PORT = RUNTIME_PATHS.port;
const SESSION_TOKEN = RUNTIME_PATHS.sessionToken;
const MAX_PDF_SIZE_MB = parsePositiveIntEnv(process.env.MAX_PDF_SIZE_MB, 50, 1, 200);
const MAX_PDF_SIZE_BYTES = MAX_PDF_SIZE_MB * 1024 * 1024;
const EXTERNAL_AI_ENABLED =
  String(process.env.FACTORY_EXTERNAL_AI_ENABLED ?? 'false').trim().toLowerCase() === 'true';
const FASTAPI_CONFIGURED = Boolean((process.env.FASTAPI_BACKEND_URL ?? '').trim());
const TEST_BOOK_GENERATOR_ENABLED =
  process.env.NODE_ENV !== 'production' ||
  String(process.env.ENABLE_TEST_BOOK_GENERATOR ?? '').trim().toLowerCase() === 'true';

const SCHEMAS_DIR = RUNTIME_PATHS.schemasDir;
const DOCS_DIR = RUNTIME_PATHS.docsDir;
const RAW_UPLOAD_STORAGE_DIR = RUNTIME_PATHS.rawUploadStorageLabel;
const UPLOAD_DIR = RUNTIME_PATHS.uploadDir;
const INDEX_FILE = RUNTIME_PATHS.indexFile;
const TEST_BOOKS_DIR = RUNTIME_PATHS.testBooksDir;
const TEST_BOOK_PDF_PATH = path.resolve(TEST_BOOKS_DIR, TEST_BOOK_FILE_NAME);
const TEST_BOOK_META_PATH = path.resolve(TEST_BOOKS_DIR, 'meta.json');
const EXTRACTIONS_DIR = RUNTIME_PATHS.extractionsDir;
const READER_CACHE_DIR = RUNTIME_PATHS.readerCacheDir;
const PACKAGES_DIR = RUNTIME_PATHS.packagesDir;
const PROJECTS_DIR = RUNTIME_PATHS.projectsDir;
const JOBS_DIR = RUNTIME_PATHS.jobsDir;
const FIXTURE_PDF_PATH = RUNTIME_PATHS.fixturePdfPath;
const MAX_BPKG_SIZE_BYTES = 160 * 1024 * 1024;
const READER_CACHE_FORMAT = '1.4.0';

const BOOK_ID_RE = /^book_[a-f0-9]{16,64}$/;
const PAGE_INDEX_RE = /^\d{1,4}$/;
const ASSET_FILE_RE = /^page_\d{3,5}_img_\d+\.png$/;

function readAppVersion(): string {
  try {
    const pkgPath = path.resolve(RUNTIME_PATHS.resourcesDir, 'package.json');
    if (fs.existsSync(pkgPath)) {
      const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8')) as { version?: unknown };
      if (typeof pkg.version === 'string' && pkg.version.trim()) return pkg.version.trim();
    }
  } catch {
    // Fallback below
  }
  return '0.1.0-m1.5';
}

function atomicWriteFileSync(targetPath: string, data: string | Buffer, encoding?: BufferEncoding): void {
  fs.mkdirSync(path.dirname(targetPath), { recursive: true });
  const tempPath = `${targetPath}.${randomUUID()}.tmp`;
  try {
    if (typeof data === 'string') {
      fs.writeFileSync(tempPath, data, encoding ?? 'utf8');
    } else {
      fs.writeFileSync(tempPath, data);
    }
    fs.renameSync(tempPath, targetPath);
  } catch (err) {
    try {
      if (fs.existsSync(tempPath)) fs.unlinkSync(tempPath);
    } catch {
      // Ignore cleanup error
    }
    throw err;
  }
}
const ALLOWED_NODE_KINDS = new Set<ReaderBlockKind>([
  'heading',
  'paragraph',
  'numbered_item',
  'list_item',
  'caption',
  'formula',
  'table',
  'figure',
]);

interface StoredPdfRecord extends PdfDocumentRecord {
  storedFileName: string;
}

const VALID_TARGETS = new Set<ValidationTarget>([
  'manifest',
  'classification',
  'toc',
  'nodes',
  'relations',
  'package-integrity',
  'bundle',
]);

function ensureStorageDir(): void {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

function ensureTestBooksDir(): void {
  fs.mkdirSync(TEST_BOOKS_DIR, { recursive: true });
}

function ensureExtractionsDir(): void {
  fs.mkdirSync(EXTRACTIONS_DIR, { recursive: true });
}

function ensureM12Dirs(): void {
  fs.mkdirSync(READER_CACHE_DIR, { recursive: true });
  fs.mkdirSync(PACKAGES_DIR, { recursive: true });
  fs.mkdirSync(PROJECTS_DIR, { recursive: true });
  fs.mkdirSync(JOBS_DIR, { recursive: true });
}

function findSourcePdfPathForBook(bookId: string, expectedSha256?: string): string | null {
  // 1. Check permanent fixture
  if (fs.existsSync(FIXTURE_PDF_PATH)) {
    const buf = fs.readFileSync(FIXTURE_PDF_PATH);
    const sha = createHash('sha256').update(buf).digest('hex');
    if (expectedSha256 ? sha === expectedSha256 : `book_${sha.slice(0, 16)}` === bookId) {
      return FIXTURE_PDF_PATH;
    }
  }
  // 2. Check uploaded files
  const records = readIndex();
  const matched = records.find((r) => (expectedSha256 ? r.sha256 === expectedSha256 : r.bookId === bookId));
  if (matched) {
    const candidate = path.resolve(UPLOAD_DIR, matched.storedFileName);
    if (isInsideDir(candidate, UPLOAD_DIR) && fs.existsSync(candidate)) {
      return candidate;
    }
  }
  // 3. Check test-books dir
  if (fs.existsSync(TEST_BOOK_PDF_PATH)) {
    const buf = fs.readFileSync(TEST_BOOK_PDF_PATH);
    const sha = createHash('sha256').update(buf).digest('hex');
    if (expectedSha256 ? sha === expectedSha256 : `book_${sha.slice(0, 16)}` === bookId) {
      return TEST_BOOK_PDF_PATH;
    }
  }
  // 4. Check imported source extracted from a verified .bpkg
  const importedPath = path.resolve(PACKAGES_DIR, `${bookId}.source.pdf`);
  if (BOOK_ID_RE.test(bookId) && isInsideDir(importedPath, PACKAGES_DIR) && fs.existsSync(importedPath)) {
    return importedPath;
  }
  return null;
}

function loadExtractionForBook(bookId: string): ExtractionDocument | null {
  if (!BOOK_ID_RE.test(bookId)) return null;
  const jsonPath = path.resolve(EXTRACTIONS_DIR, bookId, 'extraction-result.json');
  if (!isInsideDir(jsonPath, EXTRACTIONS_DIR) || !fs.existsSync(jsonPath)) return null;
  try {
    return JSON.parse(fs.readFileSync(jsonPath, 'utf8')) as ExtractionDocument;
  } catch {
    return null;
  }
}

function saveReconstructionReport(
  extraction: ExtractionDocument,
  readerDoc: ReaderDocument,
): ProgressiveReconstructionReport {
  const report = buildProgressiveReconstructionReport(extraction, readerDoc);
  const reportPath = path.resolve(EXTRACTIONS_DIR, extraction.book_id, 'reconstruction-report.json');
  if (!BOOK_ID_RE.test(extraction.book_id) || !isInsideDir(reportPath, EXTRACTIONS_DIR)) {
    throw new Error('Недопустимый путь Reconstruction Report.');
  }
  atomicWriteFileSync(reportPath, JSON.stringify(report, null, 2), 'utf8');
  return report;
}

async function restoreImportedExtraction(
  unpacked: ReturnType<typeof unpackVerifiedBookPackage>,
): Promise<{ status: 'restored' | 'incomplete'; reason?: string }> {
  const bookId = unpacked.verification.book_id;
  if (!bookId || !BOOK_ID_RE.test(bookId)) {
    throw new Error('Verified BookPackage does not contain a valid book_id.');
  }
  const expectedSha = String(unpacked.manifest.source_pdf_sha256 ?? '').toLowerCase();
  const existing = loadExtractionForBook(bookId);
  if (existing) {
    if (existing.book_id !== bookId || existing.source_sha256 !== expectedSha) {
      throw new Error('Существующий extraction cache имеет другую идентичность; импорт не будет его перезаписывать.');
    }
    return { status: 'restored' };
  }

  if (!unpacked.sourcePdfBuffer) {
    return {
      status: 'incomplete',
      reason: 'Пакет не содержит source.pdf, а M0.2 хранит только excerpts узлов; полный Reader не может быть восстановлен без потери текста.',
    };
  }

  fs.mkdirSync(EXTRACTIONS_DIR, { recursive: true });
  const finalDir = path.resolve(EXTRACTIONS_DIR, bookId);
  if (!isInsideDir(finalDir, EXTRACTIONS_DIR) || fs.existsSync(finalDir)) {
    throw new Error('Каталог extraction уже существует без проверяемого результата; импорт не будет его перезаписывать.');
  }

  const tempDir = path.resolve(EXTRACTIONS_DIR, `.import-${randomUUID()}`);
  try {
    fs.mkdirSync(tempDir, { recursive: true });
    const tempSourcePdfPath = path.resolve(tempDir, '.source.pdf');
    fs.writeFileSync(tempSourcePdfPath, unpacked.sourcePdfBuffer);
    const recovery = await rebuildExtractionFromPackageSource(unpacked, tempDir, {
      renderPreviews: true,
      sourcePdfPath: tempSourcePdfPath,
    });
    if (fs.existsSync(tempSourcePdfPath)) fs.unlinkSync(tempSourcePdfPath);
    if (recovery.status !== 'restored' || !recovery.extraction) {
      return { status: 'incomplete', reason: recovery.reason };
    }
    fs.renameSync(tempDir, finalDir);
    return { status: 'restored' };
  } finally {
    if (fs.existsSync(tempDir)) fs.rmSync(tempDir, { recursive: true, force: true });
  }
}

async function getOrBuildReaderArtifacts(bookId: string): Promise<{
  extraction: ExtractionDocument;
  readerDoc: ReaderDocument;
  searchDbPath: string;
} | null> {
  ensureM12Dirs();
  const extraction = loadExtractionForBook(bookId);
  if (!extraction) return null;

  const cacheDir = path.resolve(READER_CACHE_DIR, bookId);
  if (!isInsideDir(cacheDir, READER_CACHE_DIR)) return null;
  fs.mkdirSync(cacheDir, { recursive: true });

  const readerCachePath = path.resolve(cacheDir, 'reader-doc.json');
  const searchDbPath = path.resolve(cacheDir, 'search.db');
  const sourcePdfPath = findSourcePdfPathForBook(bookId, extraction.source_sha256);
  const bpkgPath = path.resolve(PACKAGES_DIR, `${bookId}.bpkg`);
  const bpkgAvailable = isInsideDir(bpkgPath, PACKAGES_DIR) && fs.existsSync(bpkgPath);

  if (fs.existsSync(readerCachePath) && fs.existsSync(searchDbPath)) {
    try {
      const cached = JSON.parse(fs.readFileSync(readerCachePath, 'utf8')) as ReaderDocument & {
        _cache_format?: string;
      };
      if (
        cached._cache_format === READER_CACHE_FORMAT &&
        cached.source_sha256 === extraction.source_sha256 &&
        cached.extracted_at === extraction.extracted_at
      ) {
        cached.source_available = Boolean(sourcePdfPath);
        cached.bpkg_available = bpkgAvailable;
        saveReconstructionReport(extraction, cached);
        return { extraction, readerDoc: cached, searchDbPath };
      }
    } catch {
      // Rebuild cache below
    }
  }

  let pdfBookmarks: Awaited<ReturnType<typeof extractPdfBookmarks>> = [];
  if (sourcePdfPath) {
    try {
      pdfBookmarks = await extractPdfBookmarks(fs.readFileSync(sourcePdfPath));
    } catch {
      pdfBookmarks = [];
    }
  }

  const readerDoc = buildReaderDocument(extraction, {
    pdfBookmarks,
    sourceAvailable: Boolean(sourcePdfPath),
    bpkgAvailable,
  });

  const { buffer: dbBuffer } = buildSearchDatabaseBuffer(readerDoc);
  atomicWriteFileSync(
    readerCachePath,
    JSON.stringify({ ...readerDoc, _cache_format: READER_CACHE_FORMAT }, null, 2),
    'utf8',
  );
  atomicWriteFileSync(searchDbPath, dbBuffer);
  saveReconstructionReport(extraction, readerDoc);

  return { extraction, readerDoc, searchDbPath };
}

function readBuiltPackagesList(): BpkgBuildSummary[] {
  ensureM12Dirs();
  const files = fs.readdirSync(PACKAGES_DIR).filter((f) => f.endsWith('.meta.json'));
  const list: BpkgBuildSummary[] = [];
  for (const fileName of files) {
    const fullPath = path.resolve(PACKAGES_DIR, fileName);
    if (!isInsideDir(fullPath, PACKAGES_DIR)) continue;
    try {
      const parsed = JSON.parse(fs.readFileSync(fullPath, 'utf8')) as BpkgBuildSummary;
      const pkgFile = path.resolve(PACKAGES_DIR, `${parsed.book_id}.bpkg`);
      if (BOOK_ID_RE.test(parsed.book_id) && isInsideDir(pkgFile, PACKAGES_DIR) && fs.existsSync(pkgFile)) {
        list.push(parsed);
      }
    } catch {
      // Skip malformed meta
    }
  }
  return list.sort((a, b) => b.created_at.localeCompare(a.created_at));
}

function readExtractionSummaryList(): ExtractionResultListItem[] {
  ensureExtractionsDir();
  const entries = fs.readdirSync(EXTRACTIONS_DIR, { withFileTypes: true });
  const list: ExtractionResultListItem[] = [];
  for (const entry of entries) {
    if (!entry.isDirectory() || !BOOK_ID_RE.test(entry.name)) continue;
    const jsonPath = path.resolve(EXTRACTIONS_DIR, entry.name, 'extraction-result.json');
    if (!isInsideDir(jsonPath, EXTRACTIONS_DIR) || !fs.existsSync(jsonPath)) continue;
    try {
      const parsed = JSON.parse(fs.readFileSync(jsonPath, 'utf8')) as ExtractionDocument;
      list.push({
        book_id: parsed.book_id,
        document_id: parsed.document_id,
        source_file_name: parsed.source_file_name,
        source_sha256: parsed.source_sha256,
        title: parsed.metadata?.title,
        page_count: parsed.page_count,
        text_block_count: parsed.summary?.text_block_count ?? 0,
        image_count: parsed.summary?.image_count ?? 0,
        engine: parsed.engine,
        extracted_at: parsed.extracted_at,
      });
    } catch {
      // Skip unreadable result file
    }
  }
  return list.sort((a, b) => b.extracted_at.localeCompare(a.extracted_at));
}

function readSavedTestBook(): TestBookSummary | null {
  if (!isInsideDir(TEST_BOOK_PDF_PATH, TEST_BOOKS_DIR) || !isInsideDir(TEST_BOOK_META_PATH, TEST_BOOKS_DIR)) {
    return null;
  }
  if (!fs.existsSync(TEST_BOOK_PDF_PATH) || !fs.existsSync(TEST_BOOK_META_PATH)) {
    return null;
  }
  try {
    const parsed = JSON.parse(fs.readFileSync(TEST_BOOK_META_PATH, 'utf8')) as TestBookSummary;
    const stats = fs.statSync(TEST_BOOK_PDF_PATH);
    if (!parsed || typeof parsed.sha256 !== 'string' || stats.size !== parsed.sizeBytes) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function isInsideDir(targetPath: string, baseDir: string): boolean {
  const resolvedBase = path.resolve(baseDir);
  const resolvedTarget = path.resolve(targetPath);
  return resolvedTarget.startsWith(resolvedBase + path.sep);
}

function readIndex(): StoredPdfRecord[] {
  ensureStorageDir();
  if (!fs.existsSync(INDEX_FILE)) {
    return [];
  }
  try {
    const raw = fs.readFileSync(INDEX_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as StoredPdfRecord[]) : [];
  } catch {
    return [];
  }
}

function writeIndex(records: StoredPdfRecord[]): void {
  ensureStorageDir();
  atomicWriteFileSync(INDEX_FILE, JSON.stringify(records, null, 2), 'utf8');
}

function stripInternalRecord(record: StoredPdfRecord): PdfDocumentRecord {
  const { storedFileName: _ignored, ...publicRecord } = record;
  return {
    ...publicRecord,
    mimeType: publicRecord.mimeType ?? 'application/pdf',
    hasEofMarker: publicRecord.hasEofMarker ?? true,
    hasXref: publicRecord.hasXref ?? true,
  };
}

function scanSchemas(): Map<string, { summary: SchemaFileSummary; fullPath: string }> {
  const map = new Map<string, { summary: SchemaFileSummary; fullPath: string }>();
  if (!fs.existsSync(SCHEMAS_DIR)) {
    return map;
  }
  const files = fs
    .readdirSync(SCHEMAS_DIR)
    .filter((f) => f.endsWith('.schema.json'))
    .sort();
  for (const fileName of files) {
    const fullPath = path.resolve(SCHEMAS_DIR, fileName);
    if (!isInsideDir(fullPath, SCHEMAS_DIR)) continue;
    const raw = fs.readFileSync(fullPath, 'utf8');
    const stats = fs.statSync(fullPath);
    let title = fileName;
    let description = '';
    try {
      const parsed = JSON.parse(raw) as Record<string, unknown>;
      if (typeof parsed.title === 'string') title = parsed.title;
      if (typeof parsed.description === 'string') description = parsed.description;
    } catch {
      // Leave fallback title
    }
    map.set(fileName, {
      fullPath,
      summary: {
        name: fileName,
        title,
        description,
        sizeBytes: stats.size,
        path: `schemas/bookpackage/${fileName}`,
      },
    });
  }
  return map;
}

function extractMarkdownTitle(content: string, fallback: string): string {
  const line = content
    .split(/\r?\n/)
    .find((l) => l.trim().startsWith('# '));
  return line ? line.replace(/^#\s+/, '').trim() : fallback;
}

function scanDocs(): Map<string, { summary: DocFileSummary; fullPath: string }> {
  const map = new Map<string, { summary: DocFileSummary; fullPath: string }>();
  if (!fs.existsSync(DOCS_DIR)) {
    return map;
  }

  function walk(dir: string) {
    const entries = fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) =>
      a.name.localeCompare(b.name),
    );
    for (const entry of entries) {
      const fullPath = path.resolve(dir, entry.name);
      if (!isInsideDir(fullPath, DOCS_DIR)) continue;
      if (entry.isDirectory()) {
        walk(fullPath);
      } else if (entry.isFile() && entry.name.endsWith('.md')) {
        const relPath = path.relative(DOCS_DIR, fullPath).replace(/\\/g, '/');
        const parts = relPath.split('/');
        const section = parts.length > 1 ? parts[0] : 'root';
        const fileName = parts[parts.length - 1];
        const raw = fs.readFileSync(fullPath, 'utf8');
        const stats = fs.statSync(fullPath);
        map.set(relPath, {
          fullPath,
          summary: {
            slug: relPath,
            section,
            fileName,
            title: extractMarkdownTitle(raw, fileName.replace(/\.md$/i, '')),
            path: `docs/${relPath}`,
            sizeBytes: stats.size,
          },
        });
      }
    }
  }

  walk(DOCS_DIR);
  return map;
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_PDF_SIZE_BYTES,
    files: 1,
  },
});

const uploadBpkg = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_BPKG_SIZE_BYTES,
    files: 1,
  },
});

async function startServer() {
  ensureStorageDir();
  const app = express();
  const startedAt = Date.now();

  app.disable('x-powered-by');
  app.use(express.json({ limit: '2mb' }));

  let boundPort = PORT;
  if (IS_DESKTOP_MODE) {
    app.get('/', (req: Request, res: Response, next: NextFunction) => {
      const tokenParam = typeof req.query.brn_token === 'string' ? req.query.brn_token : null;
      if (SESSION_TOKEN && tokenParam) {
        if (!timingSafeTokenMatch(SESSION_TOKEN, tokenParam)) {
          res.status(403).send('Forbidden: invalid desktop session token.');
          return;
        }
        res.setHeader(
          'Set-Cookie',
          `brn_desktop_session=${encodeURIComponent(SESSION_TOKEN)}; HttpOnly; SameSite=Strict; Path=/`,
        );
        res.redirect(302, '/');
        return;
      }
      next();
    });

    app.use('/api', (req: Request, res: Response, next: NextFunction) => {
      const originHeader = req.get('origin');
      if (originHeader && boundPort > 0 && !isAllowedLoopbackOrigin(originHeader, boundPort)) {
        res.status(403).json({ error: 'Cross-origin access is disabled in desktop mode.' });
        return;
      }
      if (SESSION_TOKEN) {
        const headerToken = req.get('x-brn-session-token');
        const cookieToken = parseCookieValue(req.get('cookie'), 'brn_desktop_session');
        if (
          !timingSafeTokenMatch(SESSION_TOKEN, headerToken) &&
          !timingSafeTokenMatch(SESSION_TOKEN, cookieToken)
        ) {
          res.status(401).json({ error: 'Desktop session authentication required.' });
          return;
        }
      }
      next();
    });
  }

  app.get('/api/health', (_req: Request, res: Response) => {
    const schemaCount = scanSchemas().size;
    const docCount = scanDocs().size;
    const uploadedCount = readIndex().length;
    res.json({
      status: 'ok',
      service: 'book-to-app-factory-workspace',
      version: readAppVersion(),
      runtime: `Node.js ${process.version} / Express`,
      uptimeSeconds: Math.floor((Date.now() - startedAt) / 1000),
      maxPdfSizeMb: MAX_PDF_SIZE_MB,
      uploadStorageDir: RAW_UPLOAD_STORAGE_DIR,
      externalAiEnabled: EXTERNAL_AI_ENABLED,
      fastApiConfigured: FASTAPI_CONFIGURED,
      testBookGeneratorEnabled: TEST_BOOK_GENERATOR_ENABLED,
      uploadedCount,
      schemaCount,
      docCount,
      storageReady: fs.existsSync(UPLOAD_DIR),
      timestamp: new Date().toISOString(),
    });
  });

  app.get('/api/dev/test-book', (_req: Request, res: Response) => {
    if (!TEST_BOOK_GENERATOR_ENABLED) {
      res.status(403).json({ enabled: false, error: 'Генератор тестовых книг отключён в production.' });
      return;
    }
    res.json({ enabled: true, book: readSavedTestBook() });
  });

  app.post('/api/dev/test-book/generate', async (_req: Request, res: Response) => {
    if (!TEST_BOOK_GENERATOR_ENABLED) {
      res.status(403).json({ error: 'Генератор тестовых книг отключён в production.' });
      return;
    }
    if (!isInsideDir(TEST_BOOK_PDF_PATH, TEST_BOOKS_DIR) || !isInsideDir(TEST_BOOK_META_PATH, TEST_BOOKS_DIR)) {
      res.status(400).json({ error: 'Недопустимый путь сохранения тестовой книги.' });
      return;
    }
    try {
      ensureTestBooksDir();
      const generated = await generateMechanicsTestBookPdf();
      fs.writeFileSync(TEST_BOOK_PDF_PATH, generated.buffer);

      const summary: TestBookSummary = {
        fileName: generated.fileName,
        title: generated.title,
        author: generated.author,
        sizeBytes: generated.sizeBytes,
        pageCount: generated.pageCount,
        sha256: generated.sha256,
        bookId: generated.bookId,
        generatedAt: generated.generatedAt,
        downloadUrl: '/api/dev/test-book/download',
      };
      fs.writeFileSync(TEST_BOOK_META_PATH, JSON.stringify(summary, null, 2), 'utf8');

      res.status(201).json({ book: summary });
    } catch (err) {
      console.error('Failed to generate test PDF book:', err);
      res.status(500).json({ error: 'Не удалось сгенерировать тестовую PDF-книгу.' });
    }
  });

  app.get('/api/dev/test-book/download', (_req: Request, res: Response) => {
    if (!TEST_BOOK_GENERATOR_ENABLED) {
      res.status(403).json({ error: 'Генератор тестовых книг отключён в production.' });
      return;
    }
    if (!isInsideDir(TEST_BOOK_PDF_PATH, TEST_BOOKS_DIR) || !fs.existsSync(TEST_BOOK_PDF_PATH)) {
      res.status(404).json({ error: 'Тестовая книга ещё не создана.' });
      return;
    }
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${TEST_BOOK_FILE_NAME}"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'no-store');
    res.sendFile(TEST_BOOK_PDF_PATH);
  });

  app.get('/api/intake/files', (_req: Request, res: Response) => {
    const records = readIndex()
      .sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt))
      .map(stripInternalRecord);
    res.json({ files: records });
  });

  app.get('/api/intake/files/:id', (req: Request, res: Response) => {
    const id = req.params.id;
    const record = readIndex().find((r) => r.id === id);
    if (!record) {
      res.status(404).json({ error: 'Загруженный файл не найден.' });
      return;
    }
    res.json({ document: stripInternalRecord(record) });
  });

  app.post('/api/intake/upload', (req: Request, res: Response) => {
    upload.single('file')(req, res, (err: unknown) => {
      if (err) {
        if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
          res.status(413).json({
            code: 'FILE_TOO_LARGE',
            error: `Размер файла превышает лимит (${Math.round(MAX_PDF_SIZE_BYTES / (1024 * 1024))} МБ).`,
          });
          return;
        }
        res.status(400).json({
          code: 'UPLOAD_ERROR',
          error: 'Не удалось прочитать загружаемый файл.',
        });
        return;
      }

      const file = req.file;
      if (!file) {
        res.status(400).json({
          code: 'FILE_REQUIRED',
          error: 'Выберите PDF-файл для загрузки.',
        });
        return;
      }

      try {
        const originalName = Buffer.from(file.originalname, 'latin1').toString('utf8');
        const effectiveName = originalName.includes('\uFFFD') ? file.originalname : originalName;
        const inspection = inspectPdfBuffer(file.buffer, effectiveName, {
          maxSizeBytes: MAX_PDF_SIZE_BYTES,
          mimeType: file.mimetype,
        });

        const records = readIndex();
        const existing = records.find((r) => r.sha256 === inspection.sha256);

        const storedFileName = existing ? existing.storedFileName : `${randomUUID()}.pdf`;
        const targetPath = path.resolve(UPLOAD_DIR, storedFileName);
        if (!isInsideDir(targetPath, UPLOAD_DIR)) {
          res.status(400).json({ code: 'INVALID_PATH', error: 'Недопустимый путь сохранения.' });
          return;
        }

        if (!existing || !fs.existsSync(targetPath)) {
          fs.writeFileSync(targetPath, file.buffer);
        }

        const newRecord: StoredPdfRecord = {
          id: randomUUID(),
          storedFileName,
          originalName: inspection.originalName,
          mimeType: inspection.mimeType,
          sizeBytes: inspection.sizeBytes,
          sha256: inspection.sha256,
          bookId: inspection.bookId,
          pdfVersion: inspection.pdfVersion,
          estimatedPageCount: inspection.estimatedPageCount,
          pageCountSource: inspection.pageCountSource,
          isEncrypted: inspection.isEncrypted,
          hasEofMarker: inspection.hasEofMarker,
          hasXref: inspection.hasXref,
          metadata: inspection.metadata,
          uploadedAt: new Date().toISOString(),
          duplicateOfExisting: Boolean(existing),
        };

        records.push(newRecord);
        writeIndex(records);

        res.status(201).json({
          accepted: true,
          document: stripInternalRecord(newRecord),
        });
      } catch (validationErr) {
        if (validationErr instanceof PdfValidationError) {
          res.status(400).json({
            code: validationErr.code,
            error: validationErr.message,
          });
          return;
        }
        res.status(500).json({
          code: 'INSPECT_ERROR',
          error: 'Внутренняя ошибка при проверке PDF-файла.',
        });
      }
    });
  });

  app.delete('/api/intake/files/:id', (req: Request, res: Response) => {
    const id = req.params.id;
    const records = readIndex();
    const targetIdx = records.findIndex((r) => r.id === id);
    if (targetIdx === -1) {
      res.status(404).json({ error: 'Запись не найдена.' });
      return;
    }

    const [removed] = records.splice(targetIdx, 1);
    writeIndex(records);

    const stillReferenced = records.some((r) => r.storedFileName === removed.storedFileName);
    if (!stillReferenced) {
      const filePath = path.resolve(UPLOAD_DIR, removed.storedFileName);
      if (isInsideDir(filePath, UPLOAD_DIR) && fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
      }
    }

    res.json({ deleted: true, id: removed.id });
  });

  app.get('/api/schemas', (_req: Request, res: Response) => {
    const list = Array.from(scanSchemas().values()).map((entry) => entry.summary);
    res.json({ schemas: list });
  });

  app.get('/api/schemas/:name', (req: Request, res: Response) => {
    const name = req.params.name;
    const schemas = scanSchemas();
    const entry = schemas.get(name);
    if (!entry) {
      res.status(404).json({ error: 'Файл схемы не найден.' });
      return;
    }
    const content = fs.readFileSync(entry.fullPath, 'utf8');
    let parsed: Record<string, unknown> = {};
    try {
      parsed = JSON.parse(content) as Record<string, unknown>;
    } catch {
      parsed = {};
    }
    res.json({ schema: { ...entry.summary, content, parsed } });
  });

  app.get('/api/docs', (_req: Request, res: Response) => {
    const list = Array.from(scanDocs().values()).map((entry) => entry.summary);
    res.json({ docs: list });
  });

  app.get('/api/docs/content', (req: Request, res: Response) => {
    const slug = typeof req.query.slug === 'string' ? req.query.slug : '';
    const docs = scanDocs();
    const entry = docs.get(slug);
    if (!entry) {
      res.status(404).json({ error: 'Документ не найден.' });
      return;
    }
    const content = fs.readFileSync(entry.fullPath, 'utf8');
    res.json({ doc: { ...entry.summary, content } });
  });

  app.post('/api/validate-bookpackage', (req: Request, res: Response) => {
    const body = req.body as { target?: unknown; payload?: unknown } | undefined;
    if (!body || typeof body.target !== 'string' || !VALID_TARGETS.has(body.target as ValidationTarget)) {
      res.status(400).json({
        error: 'Укажите корректный target: manifest, classification, toc, nodes, relations, package-integrity или bundle.',
      });
      return;
    }
    const result = validateBookPackagePayload(body.target as ValidationTarget, body.payload);
    res.json({ result });
  });

  // --- M1.1 PDF Structural Extraction API ---
  app.get('/api/extraction/capabilities', (_req: Request, res: Response) => {
    res.json(detectExtractionCapabilities());
  });

  app.get('/api/extraction/results', (_req: Request, res: Response) => {
    res.json({ results: readExtractionSummaryList() });
  });

  app.get('/api/extraction/results/:bookId', (req: Request, res: Response) => {
    const bookId = req.params.bookId;
    if (!BOOK_ID_RE.test(bookId)) {
      res.status(400).json({ error: 'Некорректный идентификатор book_id.' });
      return;
    }
    const jsonPath = path.resolve(EXTRACTIONS_DIR, bookId, 'extraction-result.json');
    if (!isInsideDir(jsonPath, EXTRACTIONS_DIR) || !fs.existsSync(jsonPath)) {
      res.status(404).json({ error: 'Результат извлечения для этой книги не найден.' });
      return;
    }
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.sendFile(jsonPath);
  });

  app.get('/api/extraction/results/:bookId/download', (req: Request, res: Response) => {
    const bookId = req.params.bookId;
    if (!BOOK_ID_RE.test(bookId)) {
      res.status(400).json({ error: 'Некорректный идентификатор book_id.' });
      return;
    }
    const jsonPath = path.resolve(EXTRACTIONS_DIR, bookId, 'extraction-result.json');
    if (!isInsideDir(jsonPath, EXTRACTIONS_DIR) || !fs.existsSync(jsonPath)) {
      res.status(404).json({ error: 'Файл extraction-result.json не найден.' });
      return;
    }
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${bookId}_extraction_result.json"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.sendFile(jsonPath);
  });

  app.get('/api/extraction/results/:bookId/pages/:pageIndex/preview', (req: Request, res: Response) => {
    const bookId = req.params.bookId;
    const rawIdx = req.params.pageIndex;
    if (!BOOK_ID_RE.test(bookId) || !PAGE_INDEX_RE.test(rawIdx)) {
      res.status(400).json({ error: 'Некорректные параметры страницы.' });
      return;
    }
    const fileName = `page_${String(Number(rawIdx) + 1).padStart(3, '0')}.png`;
    const filePath = path.resolve(EXTRACTIONS_DIR, bookId, 'pages', fileName);
    if (!isInsideDir(filePath, EXTRACTIONS_DIR) || !fs.existsSync(filePath)) {
      res.status(404).json({ error: 'Изображение предпросмотра страницы не найдено.' });
      return;
    }
    res.setHeader('Content-Type', 'image/png');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.sendFile(filePath);
  });

  app.get('/api/extraction/results/:bookId/assets/:assetFile', (req: Request, res: Response) => {
    const bookId = req.params.bookId;
    const assetFile = req.params.assetFile;
    if (!BOOK_ID_RE.test(bookId) || !ASSET_FILE_RE.test(assetFile)) {
      res.status(400).json({ error: 'Некорректные параметры ресурса.' });
      return;
    }
    const filePath = path.resolve(EXTRACTIONS_DIR, bookId, 'assets', assetFile);
    if (!isInsideDir(filePath, EXTRACTIONS_DIR) || !fs.existsSync(filePath)) {
      res.status(404).json({ error: 'Извлечённое изображение не найдено.' });
      return;
    }
    res.setHeader('Content-Type', 'image/png');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.sendFile(filePath);
  });

  app.post('/api/extraction/analyze/:fileId', async (req: Request, res: Response) => {
    const fileId = req.params.fileId;
    const record = readIndex().find((r) => r.id === fileId);
    if (!record) {
      res.status(404).json({ error: 'Загруженный PDF-файл не найден.' });
      return;
    }
    const pdfPath = path.resolve(UPLOAD_DIR, record.storedFileName);
    if (!isInsideDir(pdfPath, UPLOAD_DIR) || !fs.existsSync(pdfPath)) {
      res.status(404).json({ error: 'Исходный PDF отсутствует в хранилище.' });
      return;
    }
    if (!BOOK_ID_RE.test(record.bookId)) {
      res.status(400).json({ error: 'Некорректный book_id записи.' });
      return;
    }
    const outputDir = path.resolve(EXTRACTIONS_DIR, record.bookId);
    if (!isInsideDir(outputDir, EXTRACTIONS_DIR)) {
      res.status(400).json({ error: 'Недопустимый каталог сохранения результата.' });
      return;
    }
    try {
      const buffer = fs.readFileSync(pdfPath);
      const extraction = await extractPdfStructure(buffer, {
        sourceFileName: record.originalName,
        sourcePdfPath: pdfPath,
        outputDir,
        renderPreviews: true,
        extractImages: true,
      });
      saveReconstructionReport(
        extraction,
        buildReaderDocument(extraction, { sourceAvailable: true, bpkgAvailable: false }),
      );
      res.status(201).json({ result: extraction });
    } catch (err) {
      console.error('PDF structural extraction failed:', err);
      res.status(500).json({ error: 'Ошибка при структурном извлечении PDF.' });
    }
  });

  app.post('/api/extraction/analyze-fixture', async (_req: Request, res: Response) => {
    if (!TEST_BOOK_GENERATOR_ENABLED) {
      res.status(403).json({ error: 'Анализ встроенного эталона доступен только в режиме разработки.' });
      return;
    }
    if (!fs.existsSync(FIXTURE_PDF_PATH)) {
      res.status(404).json({ error: 'Эталонный файл examples/fixtures/intro_mechanics_test_book.pdf не найден.' });
      return;
    }
    try {
      const buffer = fs.readFileSync(FIXTURE_PDF_PATH);
      const fixtureSha = createHash('sha256').update(buffer).digest('hex');
      const bookId = `book_${fixtureSha.slice(0, 16)}`;
      const outputDir = path.resolve(EXTRACTIONS_DIR, bookId);
      if (!isInsideDir(outputDir, EXTRACTIONS_DIR)) {
        res.status(400).json({ error: 'Недопустимый каталог сохранения.' });
        return;
      }
      const extraction = await extractPdfStructure(buffer, {
        sourceFileName: 'intro_mechanics_test_book.pdf',
        sourcePdfPath: FIXTURE_PDF_PATH,
        outputDir,
        renderPreviews: true,
        extractImages: true,
      });
      saveReconstructionReport(
        extraction,
        buildReaderDocument(extraction, { sourceAvailable: true, bpkgAvailable: false }),
      );
      res.status(201).json({ result: extraction });
    } catch (err) {
      console.error('Fixture extraction failed:', err);
      res.status(500).json({ error: 'Ошибка при извлечении структуры эталонной книги.' });
    }
  });

  // --- M1.2 Dual Representation Reader, FTS5 Search, BookPackage (.bpkg) & Book Project API ---
  app.get('/api/reader/:bookId', async (req: Request, res: Response) => {
    const bookId = req.params.bookId;
    if (!BOOK_ID_RE.test(bookId)) {
      res.status(400).json({ error: 'Некорректный идентификатор book_id.' });
      return;
    }
    try {
      const artifacts = await getOrBuildReaderArtifacts(bookId);
      if (!artifacts) {
        res.status(404).json({ error: 'Сначала выполните структурное извлечение PDF для этой книги.' });
        return;
      }
      const project = loadBookProject(PROJECTS_DIR, bookId, artifacts.extraction.source_sha256);
      res.json({
        reader: artifacts.readerDoc,
        project,
      });
    } catch (err) {
      console.error('Reader build error:', err);
      res.status(500).json({ error: 'Не удалось построить читательское представление книги.' });
    }
  });

  app.get('/api/reconstruction/:bookId/report', async (req: Request, res: Response) => {
    const bookId = req.params.bookId;
    if (!BOOK_ID_RE.test(bookId)) {
      res.status(400).json({ error: 'Некорректный идентификатор book_id.' });
      return;
    }
    try {
      const artifacts = await getOrBuildReaderArtifacts(bookId);
      if (!artifacts) {
        res.status(404).json({ error: 'Для книги пока нет extraction result; Reconstruction Report не построен.' });
        return;
      }
      const report = saveReconstructionReport(artifacts.extraction, artifacts.readerDoc);
      res.json({ report });
    } catch (err) {
      console.error('Reconstruction report build error:', err);
      res.status(500).json({ error: 'Не удалось построить Reconstruction Report.' });
    }
  });

  app.get('/api/reader/:bookId/source.pdf', (req: Request, res: Response) => {
    const bookId = req.params.bookId;
    if (!BOOK_ID_RE.test(bookId)) {
      res.status(400).json({ error: 'Некорректный идентификатор book_id.' });
      return;
    }
    const extraction = loadExtractionForBook(bookId);
    const sourcePdfPath = findSourcePdfPathForBook(bookId, extraction?.source_sha256);
    if (!sourcePdfPath) {
      res.status(404).json({ error: 'Исходный PDF не найден для потоковой выдачи.' });
      return;
    }
    streamFileWithRange(req, res, sourcePdfPath, {
      contentType: 'application/pdf',
      fileName: extraction?.source_file_name ?? `${bookId}.pdf`,
      inline: true,
    });
  });

  app.get('/api/reader/:bookId/coverage', (req: Request, res: Response) => {
    const bookId = req.params.bookId;
    if (!BOOK_ID_RE.test(bookId)) {
      res.status(400).json({ error: 'Некорректный идентификатор book_id.' });
      return;
    }
    const extraction = loadExtractionForBook(bookId);
    if (!extraction) {
      res.status(404).json({ error: 'Результат извлечения не найден.' });
      return;
    }
    res.json({
      book_id: bookId,
      source_sha256: extraction.source_sha256,
      coverage: summarizeDocumentTextCoverage(extraction.pages),
    });
  });

  app.get('/api/extraction/results/:bookId/pages/:pageIndex/crop', (req: Request, res: Response) => {
    const bookId = req.params.bookId;
    const rawIdx = req.params.pageIndex;
    if (!BOOK_ID_RE.test(bookId) || !PAGE_INDEX_RE.test(rawIdx)) {
      res.status(400).json({ error: 'Некорректные параметры страницы.' });
      return;
    }
    const pageIndex = Number(rawIdx);
    const x0 = Number(req.query.x0);
    const y0 = Number(req.query.y0);
    const x1 = Number(req.query.x1);
    const y1 = Number(req.query.y1);
    const pad = req.query.pad !== undefined ? Number(req.query.pad) : 6;
    if (![x0, y0, x1, y1, pad].every((n) => Number.isFinite(n)) || x1 <= x0 || y1 <= y0) {
      res.status(400).json({ error: 'Некорректные координаты кропа (x0, y0, x1, y1).' });
      return;
    }
    const fileName = `page_${String(pageIndex + 1).padStart(3, '0')}.png`;
    const filePath = path.resolve(EXTRACTIONS_DIR, bookId, 'pages', fileName);
    if (!isInsideDir(filePath, EXTRACTIONS_DIR) || !fs.existsSync(filePath)) {
      res.status(404).json({ error: 'Изображение страницы для кропа не найдено.' });
      return;
    }
    try {
      const extraction = loadExtractionForBook(bookId);
      const rawRot = extraction?.pages?.[pageIndex]?.rotation ?? 0;
      const isDisplaySpace = Boolean(extraction?.extraction_version && extraction.extraction_version !== '1.1.0');
      const cropped = cropPngByNormalizedBBox(fs.readFileSync(filePath), [x0, y0, x1, y1], {
        rotationDeg: isDisplaySpace ? 0 : rawRot,
        paddingPx: pad,
      });
      res.setHeader('Content-Type', 'image/png');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('X-Crop-Rect', `${cropped.cropRect.x},${cropped.cropRect.y},${cropped.cropRect.width},${cropped.cropRect.height}`);
      res.setHeader('X-Source-Page-Index', String(pageIndex));
      res.setHeader('Cache-Control', 'private, max-age=300');
      res.send(cropped.pngBuffer);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Не удалось построить кроп области оригинала.',
      });
    }
  });

  app.get('/api/jobs/:bookId/progress', (req: Request, res: Response) => {
    const bookId = req.params.bookId;
    if (!BOOK_ID_RE.test(bookId)) {
      res.status(400).json({ error: 'Некорректный идентификатор book_id.' });
      return;
    }
    ensureM12Dirs();
    try {
      const progress = loadJobProgress(JOBS_DIR, bookId);
      if (!progress) {
        res.status(404).json({ error: 'Контрольная точка (progress.json) ещё не создана.' });
        return;
      }
      res.json({ progress });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Ошибка чтения прогресса.' });
    }
  });

  app.post('/api/jobs/:bookId/run', async (req: Request, res: Response) => {
    const bookId = req.params.bookId;
    if (!BOOK_ID_RE.test(bookId)) {
      res.status(400).json({ error: 'Некорректный идентификатор book_id.' });
      return;
    }
    ensureM12Dirs();
    const extraction = loadExtractionForBook(bookId);
    if (!extraction) {
      res.status(404).json({ error: 'Сначала выполните извлечение PDF для этой книги.' });
      return;
    }
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as {
      chunkSize?: number;
      stopAfterChunks?: number;
      forceReset?: boolean;
    };
    try {
      const jobResult = await runChunkedJobWithCheckpoint({
        jobsBaseDir: JOBS_DIR,
        bookId,
        sourceSha256: extraction.source_sha256,
        processorVersion: extraction.extraction_version || '1.4.0',
        pageCount: extraction.page_count,
        chunkSize: typeof body.chunkSize === 'number' ? body.chunkSize : 12,
        stopAfterChunks:
          typeof body.stopAfterChunks === 'number' && Number.isInteger(body.stopAfterChunks) && body.stopAfterChunks > 0
            ? body.stopAfterChunks
            : undefined,
        forceReset: Boolean(body.forceReset),
        processPage: async (pageIdx) => {
          const page = extraction.pages[pageIdx];
          if (!page) {
            throw new Error(`Страница ${pageIdx} не найдена.`);
          }
          const report = classifyPageTextCoverage(page);
          return {
            coverageClass: report.classification,
            skipped: report.recommended_action === 'skip',
          };
        },
      });
      res.json(jobResult);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Ошибка выполнения чанкированной задачи.',
      });
    }
  });

  app.get('/api/reader/:bookId/search', async (req: Request, res: Response) => {
    const bookId = req.params.bookId;
    const rawQuery = typeof req.query.q === 'string' ? req.query.q : '';
    const limitParam = typeof req.query.limit === 'string' ? Number(req.query.limit) : 30;
    const rawNodeType = typeof req.query.node_type === 'string' ? req.query.node_type : '';
    const nodeTypes = rawNodeType
      .split(',')
      .map((s) => s.trim() as ReaderBlockKind)
      .filter((s) => ALLOWED_NODE_KINDS.has(s));

    if (!BOOK_ID_RE.test(bookId)) {
      res.status(400).json({ error: 'Некорректный идентификатор book_id.' });
      return;
    }
    try {
      const artifacts = await getOrBuildReaderArtifacts(bookId);
      if (!artifacts) {
        res.status(404).json({ error: 'Индекс поиска не найден: сначала выполните извлечение PDF.' });
        return;
      }
      if (!rawQuery.trim()) {
        res.json({ query: rawQuery, node_types: nodeTypes, hits: [] });
        return;
      }
      const hits = querySearchDatabase(
        artifacts.searchDbPath,
        rawQuery,
        Number.isFinite(limitParam) ? limitParam : 30,
        { nodeTypes },
      );
      res.json({ query: rawQuery, node_types: nodeTypes, hits });
    } catch (err) {
      console.error('FTS5 search error:', err);
      res.status(500).json({ error: 'Ошибка локального поиска SQLite FTS5.' });
    }
  });

  app.get('/api/bpkg/list', (_req: Request, res: Response) => {
    res.json({ packages: readBuiltPackagesList() });
  });

  app.post('/api/bpkg/build/:bookId', async (req: Request, res: Response) => {
    const bookId = req.params.bookId;
    if (!BOOK_ID_RE.test(bookId)) {
      res.status(400).json({ error: 'Некорректный идентификатор book_id.' });
      return;
    }
    try {
      ensureM12Dirs();
      const artifacts = await getOrBuildReaderArtifacts(bookId);
      if (!artifacts) {
        res.status(404).json({ error: 'Не найден результат извлечения для сборки .bpkg.' });
        return;
      }
      const sourcePdfPath = findSourcePdfPathForBook(bookId, artifacts.extraction.source_sha256);
      if (!sourcePdfPath) {
        res.status(404).json({
          error: 'Исходный source.pdf недоступен для сборки полного профиля .bpkg.',
        });
        return;
      }
      const sourcePdfBuffer = fs.readFileSync(sourcePdfPath);
      const assetsDir = path.resolve(EXTRACTIONS_DIR, bookId, 'assets');
      const parsedBuildOptions = parseBpkgBuildRequestOptions(
        req.body,
        req.query as Record<string, unknown>,
      );
      if (!parsedBuildOptions.ok) {
        res.status(400).json({ error: parsedBuildOptions.error, code: parsedBuildOptions.code });
        return;
      }
      const { includeSearchDb, allowWorking } = parsedBuildOptions.value;
      const { archiveBuffer, summary } = buildBookPackageArchive({
        extraction: artifacts.extraction,
        readerDoc: artifacts.readerDoc,
        sourcePdfBuffer,
        assetsDir: isInsideDir(assetsDir, EXTRACTIONS_DIR) ? assetsDir : undefined,
        packageProfile: 'full',
        packageKind: 'production',
        packageVariant: 'production_lite',
        completenessTier: 'minimal',
        includeSearchDb,
        allowWorking,
      });

      const outPkgPath = path.resolve(PACKAGES_DIR, `${bookId}.bpkg`);
      const outMetaPath = path.resolve(PACKAGES_DIR, `${bookId}.meta.json`);
      if (!isInsideDir(outPkgPath, PACKAGES_DIR) || !isInsideDir(outMetaPath, PACKAGES_DIR)) {
        res.status(400).json({ error: 'Недопустимый путь сохранения пакета.' });
        return;
      }
      atomicWriteFileSync(outPkgPath, archiveBuffer);
      atomicWriteFileSync(outMetaPath, JSON.stringify(summary, null, 2), 'utf8');

      res.status(201).json({ package: summary });
    } catch (err) {
      console.error('BookPackage build failed:', err);
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Ошибка сборки пакета .bpkg.',
      });
    }
  });

  app.get('/api/bpkg/download/:bookId', (req: Request, res: Response) => {
    const bookId = req.params.bookId;
    if (!BOOK_ID_RE.test(bookId)) {
      res.status(400).json({ error: 'Некорректный идентификатор book_id.' });
      return;
    }
    const pkgPath = path.resolve(PACKAGES_DIR, `${bookId}.bpkg`);
    if (!isInsideDir(pkgPath, PACKAGES_DIR) || !fs.existsSync(pkgPath)) {
      res.status(404).json({ error: 'Пакет .bpkg ещё не собран для этой книги.' });
      return;
    }
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', `attachment; filename="${bookId}.bpkg"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'no-store');
    res.sendFile(pkgPath);
  });

  app.post('/api/bpkg/verify/:bookId', (req: Request, res: Response) => {
    const bookId = req.params.bookId;
    if (!BOOK_ID_RE.test(bookId)) {
      res.status(400).json({ error: 'Некорректный идентификатор book_id.' });
      return;
    }
    const pkgPath = path.resolve(PACKAGES_DIR, `${bookId}.bpkg`);
    if (!isInsideDir(pkgPath, PACKAGES_DIR) || !fs.existsSync(pkgPath)) {
      res.status(404).json({ error: 'Пакет .bpkg не найден для проверки.' });
      return;
    }
    try {
      const result = verifyBookPackageBuffer(fs.readFileSync(pkgPath));
      res.json({ verification: result });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Ошибка проверки целостности .bpkg.',
      });
    }
  });

  app.post('/api/bpkg/import', (req: Request, res: Response) => {
    uploadBpkg.single('file')(req, res, async (err: unknown) => {
      if (err) {
        if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
          res.status(413).json({ error: `Размер архива .bpkg превышает лимит (${Math.round(MAX_BPKG_SIZE_BYTES / (1024 * 1024))} МБ).` });
          return;
        }
        res.status(400).json({ error: 'Не удалось прочитать загружаемый файл .bpkg.' });
        return;
      }
      const file = req.file;
      if (!file) {
        res.status(400).json({ error: 'Выберите файл .bpkg для повторного открытия.' });
        return;
      }
      try {
        ensureM12Dirs();
        const unpacked = unpackVerifiedBookPackage(file.buffer);
        const bookId = unpacked.verification.book_id;
        if (!bookId || !BOOK_ID_RE.test(bookId)) {
          res.status(400).json({ error: 'В manifest.json отсутствует корректный book_id.' });
          return;
        }

        const pkgPath = path.resolve(PACKAGES_DIR, `${bookId}.bpkg`);
        if (!isInsideDir(pkgPath, PACKAGES_DIR)) {
          res.status(400).json({ error: 'Недопустимый путь сохранения пакета.' });
          return;
        }
        const incomingPackageSha = createHash('sha256').update(file.buffer).digest('hex');
        if (fs.existsSync(pkgPath)) {
          const existingPackageSha = createHash('sha256').update(fs.readFileSync(pkgPath)).digest('hex');
          if (existingPackageSha !== incomingPackageSha) {
            res.status(409).json({ error: 'Для этой книги уже сохранён другой BookPackage; существующий пакет не перезаписан.' });
            return;
          }
        }

        const srcOut = path.resolve(PACKAGES_DIR, `${bookId}.source.pdf`);
        if (unpacked.sourcePdfBuffer && fs.existsSync(srcOut)) {
          const existingSourceSha = createHash('sha256').update(fs.readFileSync(srcOut)).digest('hex');
          const incomingSourceSha = createHash('sha256').update(unpacked.sourcePdfBuffer).digest('hex');
          if (existingSourceSha !== incomingSourceSha) {
            res.status(409).json({ error: 'Сохранённый оригинал PDF расходится с импортируемым пакетом; файл не перезаписан.' });
            return;
          }
        }

        // Reader requires extraction-result.json. Rebuild this private cache
        // from the verified embedded original before committing package files.
        const readerRestoration = await restoreImportedExtraction(unpacked);

        if (!fs.existsSync(pkgPath)) fs.writeFileSync(pkgPath, file.buffer, { flag: 'wx' });

        // Save immutable source.pdf separately if embedded
        if (unpacked.sourcePdfBuffer) {
          if (isInsideDir(srcOut, PACKAGES_DIR)) {
            if (!fs.existsSync(srcOut)) {
              fs.writeFileSync(srcOut, unpacked.sourcePdfBuffer, { flag: 'wx' });
            }
          }
        }

        // Update search.db cache safely if present
        if (unpacked.searchDbBuffer) {
          const cacheDir = path.resolve(READER_CACHE_DIR, bookId);
          if (isInsideDir(cacheDir, READER_CACHE_DIR)) {
            fs.mkdirSync(cacheDir, { recursive: true });
            fs.writeFileSync(path.resolve(cacheDir, 'search.db'), unpacked.searchDbBuffer);
          }
        }

        const metaSummary: BpkgBuildSummary = {
          book_id: bookId,
          package_profile: (unpacked.verification.package_profile as BpkgBuildSummary['package_profile']) ?? 'full',
          file_name: `${bookId}.bpkg`,
          size_bytes: file.buffer.length,
          package_sha256: createHash('sha256').update(file.buffer).digest('hex'),
          source_pdf_sha256: String(unpacked.manifest.source_pdf_sha256 ?? ''),
          entry_count: unpacked.verification.file_count,
          has_source_pdf: Boolean(unpacked.sourcePdfBuffer),
          has_search_db: Boolean(unpacked.searchDbBuffer),
          search_docs_indexed: unpacked.verification.search_docs_count,
          assets_count: unpacked.assets.size,
          nodes_count: unpacked.nodes.length,
          toc_count: unpacked.toc.length,
          relations_count: unpacked.relations.length,
          created_at: String(unpacked.manifest.created_at ?? new Date().toISOString()),
          download_url: `/api/bpkg/download/${bookId}`,
          integrity_verified: unpacked.verification.integrity_passed,
          schema_valid: unpacked.verification.schemas_valid,
          strict_schema_passed: unpacked.verification.strict_schemas_passed,
          warning_count: unpacked.verification.issues.filter((i) => i.severity === 'warning').length,
          error_count: unpacked.verification.issues.filter((i) => i.severity === 'error').length,
        };
        atomicWriteFileSync(
          path.resolve(PACKAGES_DIR, `${bookId}.meta.json`),
          JSON.stringify(metaSummary, null, 2),
          'utf8',
        );
        const readerArtifacts = readerRestoration.status === 'restored'
          ? await getOrBuildReaderArtifacts(bookId)
          : null;

        res.status(201).json({
          package: metaSummary,
          verification: unpacked.verification,
          hasExtractionCache: Boolean(loadExtractionForBook(bookId)),
          readerAvailable: Boolean(readerArtifacts),
          readerRestoration,
        });
      } catch (verifyErr) {
        if (verifyErr instanceof ZipSecurityError) {
          res.status(400).json({ code: verifyErr.code, error: verifyErr.message });
          return;
        }
        res.status(400).json({
          error: verifyErr instanceof Error ? verifyErr.message : 'Архив .bpkg отклонён проверкой.',
        });
      }
    });
  });

  app.get('/api/projects/:bookId', (req: Request, res: Response) => {
    const bookId = req.params.bookId;
    if (!BOOK_ID_RE.test(bookId)) {
      res.status(400).json({ error: 'Некорректный идентификатор book_id.' });
      return;
    }
    const extraction = loadExtractionForBook(bookId);
    const sourceSha = extraction?.source_sha256 ?? '';
    const project = loadBookProject(PROJECTS_DIR, bookId, sourceSha);
    res.json({ project });
  });

  app.put('/api/projects/:bookId', (req: Request, res: Response) => {
    const bookId = req.params.bookId;
    if (!BOOK_ID_RE.test(bookId)) {
      res.status(400).json({ error: 'Некорректный идентификатор book_id.' });
      return;
    }
    const body = req.body as Record<string, unknown> | undefined;
    if (!body || typeof body !== 'object') {
      res.status(400).json({ error: 'Ожидалось JSON-тело настроек проекта.' });
      return;
    }
    try {
      const extraction = loadExtractionForBook(bookId);
      const sourceSha = extraction?.source_sha256 ?? (typeof body.source_sha256 === 'string' ? body.source_sha256 : '');
      const updated = saveBookProject(PROJECTS_DIR, bookId, sourceSha, {
        reader_preferences: body.reader_preferences as Parameters<typeof saveBookProject>[3]['reader_preferences'],
        toc_overrides: body.toc_overrides as Parameters<typeof saveBookProject>[3]['toc_overrides'],
        user_data: body.user_data as Parameters<typeof saveBookProject>[3]['user_data'],
      });
      res.json({ project: updated });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Не удалось сохранить проект книги.',
      });
    }
  });

  // Error handler for malformed JSON bodies
  app.use((err: unknown, _req: Request, res: Response, next: NextFunction) => {
    if (err && typeof err === 'object' && 'type' in err && (err as { type?: string }).type === 'entity.parse.failed') {
      res.status(400).json({ error: 'Некорректный JSON в теле запроса.' });
      return;
    }
    next(err);
  });

  // Explicit JSON 404 for unknown /api routes (avoid serving SPA index.html)
  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  if (process.env.NODE_ENV === 'production') {
    const distDir = RUNTIME_PATHS.distDir;
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  const httpServer = app.listen(PORT, HOST, () => {
    const addr = httpServer.address();
    boundPort = typeof addr === 'object' && addr ? addr.port : PORT;
    const readyUrl = `http://${HOST === '0.0.0.0' ? 'localhost' : HOST}:${boundPort}`;
    console.log(`BOOK-TO-APP Factory workspace listening on ${readyUrl}`);
    if (IS_DESKTOP_MODE) {
      console.log(
        `BRN_DESKTOP_READY ${JSON.stringify({
          url: readyUrl,
          port: boundPort,
          host: HOST,
          dataDir: RUNTIME_PATHS.dataDir,
          configDir: RUNTIME_PATHS.configDir,
          cacheDir: RUNTIME_PATHS.cacheDir,
          resourcesDir: RUNTIME_PATHS.resourcesDir,
        })}`,
      );
    }
  });

  const shutdown = (signal: string) => {
    if (IS_DESKTOP_MODE) {
      console.log(`BRN desktop server shutting down (${signal})...`);
    }
    httpServer.close(() => {
      process.exit(0);
    });
    const forceTimer = setTimeout(() => process.exit(0), 2500);
    forceTimer.unref();
  };
  process.once('SIGTERM', () => shutdown('SIGTERM'));
  process.once('SIGINT', () => shutdown('SIGINT'));
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
