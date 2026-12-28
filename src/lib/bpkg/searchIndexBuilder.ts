import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { BookSearchHit, ReaderBlock, ReaderBlockKind, ReaderDocument } from '../../types/dualRepresentation.ts';
import type { AnchorCheckStatus, NormalizedBBox } from '../../types/extraction.ts';
import { buildNormalizedTextViews, foldYoToE } from '../reader/textNormalizer.ts';

interface SqliteStatement {
  run(...params: Array<string | number | null>): unknown;
  all(...params: Array<string | number | null>): Array<Record<string, unknown>>;
  get(...params: Array<string | number | null>): Record<string, unknown> | undefined;
}

interface SqliteDatabase {
  exec(sql: string): void;
  prepare(sql: string): SqliteStatement;
  close(): void;
}

interface NodeSqliteModule {
  DatabaseSync: new (filename: string) => SqliteDatabase;
}

const require = createRequire(import.meta.url);

function loadSqlite(): NodeSqliteModule {
  return require('node:sqlite') as NodeSqliteModule;
}

function blockSearchText(block: ReaderBlock): {
  title: string;
  body: string;
  searchTitle: string;
  searchSection: string;
  searchBody: string;
} {
  let title = '';
  let body = '';
  switch (block.kind) {
    case 'heading':
      title = block.text.replace(/\s+/g, ' ').trim();
      body = '';
      break;
    case 'formula':
      title = block.section_title ?? 'Формула';
      body = [block.raw_text, block.latex_hint ?? ''].filter(Boolean).join(' ');
      break;
    case 'table':
      title = block.section_title ?? 'Таблица';
      body = [block.headers.join(' '), block.raw_text].filter(Boolean).join(' ');
      break;
    case 'figure':
      title = block.caption ?? 'Иллюстрация';
      body = block.caption ?? '';
      break;
    default:
      title = block.section_title ?? '';
      body = block.text;
      break;
  }

  const titleNorm = buildNormalizedTextViews(title);
  const sectionNorm = buildNormalizedTextViews(block.section_title ?? '');
  const bodyNorm = buildNormalizedTextViews(body);

  return {
    title,
    body,
    searchTitle: titleNorm.search_text,
    searchSection: sectionNorm.search_text,
    searchBody: bodyNorm.search_text,
  };
}

/**
 * Escapes user query into safe SQLite FTS5 tokens (supports Cyrillic, Latin, digits, Greek symbols).
 * Never injects raw FTS5 operators (AND/OR/NOT/NEAR/quotes/asterisks) from user input.
 */
export function buildSafeFtsQuery(rawQuery: string): string | null {
  const cleaned = rawQuery.trim();
  if (!cleaned) return null;
  const tokens = cleaned
    .split(/\s+/)
    .map((t) => t.replace(/["'()*^:{}[\]]/g, '').trim())
    .filter((t) => t.length > 0)
    .slice(0, 8);

  if (tokens.length === 0) return null;
  // Quote each token so hyphens/math/dots never trigger FTS5 syntax errors; prefix-match tokens >= 2 chars
  return tokens
    .map((t) => {
      const safe = t.replace(/"/g, '""');
      const hasOnlyWordChars = /^[\p{L}\p{N}_]+$/u.test(safe);
      return hasOnlyWordChars && safe.length >= 2 ? `"${safe}"*` : `"${safe}"`;
    })
    .join(' ');
}

/**
 * Builds a portable SQLite 3 FTS5 search database (`search.db`) file on disk
 * and returns the raw database bytes plus the number of indexed documents.
 */
export function buildSearchDatabaseBuffer(readerDoc: ReaderDocument): {
  buffer: Buffer;
  indexedCount: number;
} {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bpkg-fts-'));
  const dbPath = path.join(tmpDir, 'search.db');
  const { DatabaseSync } = loadSqlite();
  let db: SqliteDatabase | null = null;

  try {
    db = new DatabaseSync(dbPath);
    db.exec('PRAGMA journal_mode = DELETE;');
    db.exec(`
      CREATE TABLE metadata (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );
      CREATE TABLE documents (
        rowid_id INTEGER PRIMARY KEY AUTOINCREMENT,
        node_id TEXT NOT NULL UNIQUE,
        kind TEXT NOT NULL,
        title TEXT NOT NULL,
        section_title TEXT,
        body TEXT NOT NULL,
        search_body TEXT NOT NULL,
        page_index INTEGER NOT NULL,
        printed_page_label TEXT,
        anchor_check TEXT NOT NULL,
        processing_state TEXT NOT NULL DEFAULT 'processed',
        human_status TEXT NOT NULL DEFAULT 'not_reviewed',
        bbox_x0 REAL NOT NULL,
        bbox_y0 REAL NOT NULL,
        bbox_x1 REAL NOT NULL,
        bbox_y1 REAL NOT NULL
      );
      CREATE INDEX idx_documents_kind ON documents(kind);
      CREATE VIRTUAL TABLE search_fts USING fts5(
        node_id UNINDEXED,
        title,
        section_title,
        body,
        tokenize = 'unicode61 remove_diacritics 0'
      );
    `);

    const insertMeta = db.prepare('INSERT INTO metadata (key, value) VALUES (?, ?)');
    insertMeta.run('book_id', readerDoc.book_id);
    insertMeta.run('source_sha256', readerDoc.source_sha256);
    insertMeta.run('tokenizer', 'unicode61 remove_diacritics 0');
    insertMeta.run('yo_folded', 'true');
    insertMeta.run('schema_version', '1.2.0');

    const insertDoc = db.prepare(`
      INSERT INTO documents (
        node_id, kind, title, section_title, body, search_body,
        page_index, printed_page_label, anchor_check,
        processing_state, human_status,
        bbox_x0, bbox_y0, bbox_x1, bbox_y1
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const insertFts = db.prepare(`
      INSERT INTO search_fts (rowid, node_id, title, section_title, body)
      VALUES (?, ?, ?, ?, ?)
    `);

    let indexedCount = 0;
    db.exec('BEGIN TRANSACTION;');
    try {
      for (const block of readerDoc.blocks) {
        if (block.role_tag === 'running_header' || block.role_tag === 'page_number') continue;
        const { title, body, searchTitle, searchSection, searchBody } = blockSearchText(block);
        if (!title && !body) continue;
        const pageCov = readerDoc.pages[block.page_index]?.coverage?.classification ?? 'unknown';
        const processingState =
          pageCov === 'scanned_page' || pageCov === 'corrupted_text_layer'
            ? 'ocr_required'
            : 'processed';
        const [x0, y0, x1, y1] = block.anchor.normalized_bbox;
        const res = insertDoc.run(
          block.node_id,
          block.kind,
          title,
          block.section_title ?? null,
          body,
          searchBody,
          block.page_index,
          block.printed_page_label ?? null,
          block.anchor.anchor_check,
          processingState,
          'not_reviewed',
          x0,
          y0,
          x1,
          y1,
        ) as { lastInsertRowid?: number | bigint };
        const rowId = Number(res?.lastInsertRowid ?? indexedCount + 1);
        // Index dehyphenated & yo->e folded text in FTS5 while keeping original `title` & `body` untouched
        insertFts.run(rowId, block.node_id, searchTitle, searchSection, searchBody);
        indexedCount++;
      }
      db.exec('COMMIT;');
    } catch (err) {
      db.exec('ROLLBACK;');
      throw err;
    }

    db.close();
    db = null;

    const buffer = fs.readFileSync(dbPath);
    return { buffer, indexedCount };
  } finally {
    if (db) {
      try {
        db.close();
      } catch {
        // Ignore close error
      }
    }
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

/**
 * Executes a safe, parameterized SQLite FTS5 search against `search.db`
 * (with automatic LIKE fallback when query contains pure math/symbol expressions
 * that `unicode61` drops as punctuation, e.g., "F = m·a" or "Δv").
 */
export function querySearchDatabase(
  dbPath: string,
  rawQuery: string,
  limit = 30,
  options?: { nodeTypes?: ReaderBlockKind[] },
): BookSearchHit[] {
  const safeLimit = Math.max(1, Math.min(100, Math.floor(limit)));
  const trimmed = rawQuery.trim();
  if (!trimmed || !fs.existsSync(dbPath)) return [];

  const allowedNodeTypes = (options?.nodeTypes ?? []).filter((t): t is ReaderBlockKind => Boolean(t));
  const kindFilterClause =
    allowedNodeTypes.length > 0
      ? ` AND d.kind IN (${allowedNodeTypes.map(() => '?').join(', ')})`
      : '';

  const normalizedQuery = foldYoToE(trimmed);
  const { DatabaseSync } = loadSqlite();
  let db: SqliteDatabase | null = null;
  try {
    db = new DatabaseSync(dbPath);
    const ftsQuery = buildSafeFtsQuery(normalizedQuery);
    const hits: BookSearchHit[] = [];
    const seen = new Set<string>();

    if (ftsQuery) {
      try {
        const stmt = db.prepare(`
          SELECT
            d.node_id,
            d.kind,
            d.title,
            d.section_title,
            d.body,
            d.page_index,
            d.printed_page_label,
            d.anchor_check,
            d.bbox_x0,
            d.bbox_y0,
            d.bbox_x1,
            d.bbox_y1,
            snippet(search_fts, 3, '«', '»', '…', 14) AS body_snippet,
            snippet(search_fts, 1, '«', '»', '…', 10) AS title_snippet,
            bm25(search_fts, 0.0, 6.0, 2.0, 1.0) AS rank_score
          FROM search_fts
          JOIN documents d ON d.rowid_id = search_fts.rowid
          WHERE search_fts MATCH ?${kindFilterClause}
          ORDER BY rank_score ASC, d.page_index ASC
          LIMIT ?
        `);
        const rows = stmt.all(ftsQuery, ...allowedNodeTypes, safeLimit);
        for (const r of rows) {
          const nodeId = String(r.node_id);
          seen.add(nodeId);
          const bodySnip = String(r.body_snippet ?? '').replace(/\s+/g, ' ').trim();
          const titleSnip = String(r.title_snippet ?? '').replace(/\s+/g, ' ').trim();
          const fallback = (String(r.body || r.title || '')).replace(/\s+/g, ' ').slice(0, 160);
          const pageIndex = Number(r.page_index);
          hits.push({
            node_id: nodeId,
            kind: String(r.kind) as ReaderBlockKind,
            title: String(r.title || r.section_title || `Стр. ${pageIndex + 1}`),
            section_title: r.section_title ? String(r.section_title) : null,
            snippet: bodySnip.includes('«') ? bodySnip : titleSnip.includes('«') ? titleSnip : fallback,
            page_index: pageIndex,
            page_number: pageIndex + 1,
            printed_page_label: r.printed_page_label ? String(r.printed_page_label) : null,
            anchor_check: String(r.anchor_check) as AnchorCheckStatus,
            normalized_bbox: [
              Number(r.bbox_x0),
              Number(r.bbox_y0),
              Number(r.bbox_x1),
              Number(r.bbox_y1),
            ] as NormalizedBBox,
            rank: Number(r.rank_score ?? 0),
          });
        }
      } catch {
        // Fall through to substring LIKE fallback for complex punctuation/math queries
      }
    }

    // Substring fallback for pure math expressions / Greek symbols or yo->e folded substring
    if (hits.length < safeLimit && (hits.length === 0 || /[=∑∫√Δ≈≤≥≠→←×÷±²³·]/.test(trimmed))) {
      const likeRaw = `%${trimmed.replace(/[%_\\]/g, '\\$&')}%`;
      const likeFolded = `%${normalizedQuery.replace(/[%_\\]/g, '\\$&')}%`;
      const likeKindClause =
        allowedNodeTypes.length > 0
          ? ` AND kind IN (${allowedNodeTypes.map(() => '?').join(', ')})`
          : '';
      const hasSearchBodyCol = Boolean(
        db.prepare("SELECT 1 FROM pragma_table_info('documents') WHERE name = 'search_body';").get(),
      );
      const sql = hasSearchBodyCol
        ? `
          SELECT
            node_id, kind, title, section_title, body,
            page_index, printed_page_label, anchor_check,
            bbox_x0, bbox_y0, bbox_x1, bbox_y1
          FROM documents
          WHERE (title LIKE ? ESCAPE '\\' OR body LIKE ? ESCAPE '\\' OR search_body LIKE ? ESCAPE '\\')${likeKindClause}
          ORDER BY page_index ASC
          LIMIT ?
        `
        : `
          SELECT
            node_id, kind, title, section_title, body,
            page_index, printed_page_label, anchor_check,
            bbox_x0, bbox_y0, bbox_x1, bbox_y1
          FROM documents
          WHERE (title LIKE ? ESCAPE '\\' OR body LIKE ? ESCAPE '\\')${likeKindClause}
          ORDER BY page_index ASC
          LIMIT ?
        `;
      const likeStmt = db.prepare(sql);
      const params = hasSearchBodyCol
        ? [likeRaw, likeRaw, likeFolded, ...allowedNodeTypes, safeLimit]
        : [likeRaw, likeRaw, ...allowedNodeTypes, safeLimit];
      const rows = likeStmt.all(...params);
      for (const r of rows) {
        const nodeId = String(r.node_id);
        if (seen.has(nodeId)) continue;
        seen.add(nodeId);
        const rawBody = String(r.body || r.title || '').replace(/\s+/g, ' ');
        const idx = foldYoToE(rawBody).toLowerCase().indexOf(normalizedQuery.toLowerCase());
        let snip = rawBody.slice(0, 160);
        if (idx >= 0) {
          const start = Math.max(0, idx - 45);
          const end = Math.min(rawBody.length, idx + trimmed.length + 75);
          snip =
            (start > 0 ? '…' : '') +
            rawBody.slice(start, idx) +
            '«' +
            rawBody.slice(idx, idx + trimmed.length) +
            '»' +
            rawBody.slice(idx + trimmed.length, end) +
            (end < rawBody.length ? '…' : '');
        }
        const pageIndex = Number(r.page_index);
        hits.push({
          node_id: nodeId,
          kind: String(r.kind) as ReaderBlockKind,
          title: String(r.title || r.section_title || `Стр. ${pageIndex + 1}`),
          section_title: r.section_title ? String(r.section_title) : null,
          snippet: snip,
          page_index: pageIndex,
          page_number: pageIndex + 1,
          printed_page_label: r.printed_page_label ? String(r.printed_page_label) : null,
          anchor_check: String(r.anchor_check) as AnchorCheckStatus,
          normalized_bbox: [
            Number(r.bbox_x0),
            Number(r.bbox_y0),
            Number(r.bbox_x1),
            Number(r.bbox_y1),
          ] as NormalizedBBox,
          rank: 10,
        });
        if (hits.length >= safeLimit) break;
      }
    }

    return hits;
  } finally {
    if (db) {
      try {
        db.close();
      } catch {
        // Ignore close error
      }
    }
  }
}

export function inspectSearchDatabaseBuffer(buffer: Buffer): {
  valid: boolean;
  docsCount: number;
  metadata?: Record<string, string>;
  error?: string;
} {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bpkg-fts-chk-'));
  const dbPath = path.join(tmpDir, 'search.db');
  const { DatabaseSync } = loadSqlite();
  let db: SqliteDatabase | null = null;
  try {
    fs.writeFileSync(dbPath, buffer);
    db = new DatabaseSync(dbPath);
    const check = db.prepare('PRAGMA quick_check;').get();
    const okVal = check ? Object.values(check)[0] : null;
    if (okVal !== 'ok') {
      return { valid: false, docsCount: 0, error: `PRAGMA quick_check: ${String(okVal)}` };
    }
    const row = db.prepare('SELECT COUNT(*) AS cnt FROM documents;').get();
    const ftsRow = db.prepare('SELECT COUNT(*) AS cnt FROM search_fts;').get();
    const docsCount = Number(row?.cnt ?? 0);
    const ftsCount = Number(ftsRow?.cnt ?? 0);
    if (docsCount !== ftsCount) {
      return {
        valid: false,
        docsCount,
        error: `Рассинхрон таблиц documents (${docsCount}) и search_fts (${ftsCount}).`,
      };
    }
    const metadata: Record<string, string> = {};
    try {
      const metaRows = db.prepare('SELECT key, value FROM metadata;').all();
      for (const mr of metaRows) {
        if (mr.key !== undefined && mr.value !== undefined) {
          metadata[String(mr.key)] = String(mr.value);
        }
      }
    } catch {
      // Legacy DB without metadata table remains valid at SQLite level
    }
    return { valid: true, docsCount, metadata };
  } catch (err) {
    return { valid: false, docsCount: 0, error: err instanceof Error ? err.message : String(err) };
  } finally {
    if (db) {
      try {
        db.close();
      } catch {
        // Ignore
      }
    }
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}
