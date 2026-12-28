import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { PageCoverageClass } from '../extraction/textCoverageRouter.ts';

const BOOK_ID_RE = /^book_[a-f0-9]{16,64}$/;

export const DEFAULT_CHUNK_SIZE = 15;
export const MIN_CHUNK_SIZE = 10;
export const MAX_CHUNK_SIZE = 25;

export type PageJobStatus = 'pending' | 'in_progress' | 'done' | 'failed' | 'skipped';
export type OverallJobStatus = 'pending' | 'running' | 'paused' | 'completed' | 'failed';

export interface PageJobRecord {
  page_index: number;
  status: PageJobStatus;
  attempts: number;
  coverage_class?: PageCoverageClass;
  error?: string | null;
  updated_at: string;
}

export interface JobProgressState {
  schema_version: '1.0.0';
  book_id: string;
  source_sha256: string;
  processor_version: string;
  chunk_size: number;
  page_count: number;
  status: OverallJobStatus;
  completed_count: number;
  failed_count: number;
  pending_count: number;
  pages: PageJobRecord[];
  created_at: string;
  updated_at: string;
}

export interface InitOrResumeResult {
  state: JobProgressState;
  resumed: boolean;
  reset_reason: string | null;
  pending_chunks: number[][];
}

export function clampChunkSize(raw: number | undefined): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return DEFAULT_CHUNK_SIZE;
  return Math.max(MIN_CHUNK_SIZE, Math.min(MAX_CHUNK_SIZE, Math.round(raw)));
}

export function resolveJobProgressPath(jobsBaseDir: string, bookId: string): string {
  if (!BOOK_ID_RE.test(bookId)) {
    throw new Error('Некорректный идентификатор book_id.');
  }
  const base = path.resolve(jobsBaseDir);
  const target = path.resolve(base, bookId, 'progress.json');
  if (!target.startsWith(base + path.sep)) {
    throw new Error('Недопустимый путь сохранения progress.json.');
  }
  return target;
}

function recomputeCounts(state: JobProgressState): void {
  let completed = 0;
  let failed = 0;
  let pending = 0;
  for (const p of state.pages) {
    if (p.status === 'done' || p.status === 'skipped') completed++;
    else if (p.status === 'failed') failed++;
    else pending++;
  }
  state.completed_count = completed;
  state.failed_count = failed;
  state.pending_count = pending;
}

export function buildPendingChunks(state: JobProgressState): number[][] {
  const todo = state.pages
    .filter((p) => p.status === 'pending' || p.status === 'failed' || p.status === 'in_progress')
    .map((p) => p.page_index)
    .sort((a, b) => a - b);

  const chunks: number[][] = [];
  for (let i = 0; i < todo.length; i += state.chunk_size) {
    chunks.push(todo.slice(i, i + state.chunk_size));
  }
  return chunks;
}

export function saveJobProgress(jobsBaseDir: string, state: JobProgressState): JobProgressState {
  recomputeCounts(state);
  state.updated_at = new Date().toISOString();
  const filePath = resolveJobProgressPath(jobsBaseDir, state.book_id);
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tmpPath = `${filePath}.${randomUUID()}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(state, null, 2), 'utf8');
  fs.renameSync(tmpPath, filePath);
  return state;
}

export function loadJobProgress(jobsBaseDir: string, bookId: string): JobProgressState | null {
  const filePath = resolveJobProgressPath(jobsBaseDir, bookId);
  if (!fs.existsSync(filePath)) return null;
  try {
    const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8')) as JobProgressState;
    if (!parsed || parsed.book_id !== bookId || !Array.isArray(parsed.pages)) return null;
    return parsed;
  } catch {
    return null;
  }
}

function createFreshState(params: {
  bookId: string;
  sourceSha256: string;
  processorVersion: string;
  pageCount: number;
  chunkSize: number;
}): JobProgressState {
  const now = new Date().toISOString();
  const pages: PageJobRecord[] = Array.from({ length: params.pageCount }, (_, i) => ({
    page_index: i,
    status: 'pending',
    attempts: 0,
    error: null,
    updated_at: now,
  }));
  const state: JobProgressState = {
    schema_version: '1.0.0',
    book_id: params.bookId,
    source_sha256: params.sourceSha256,
    processor_version: params.processorVersion,
    chunk_size: clampChunkSize(params.chunkSize),
    page_count: params.pageCount,
    status: 'pending',
    completed_count: 0,
    failed_count: 0,
    pending_count: params.pageCount,
    pages,
    created_at: now,
    updated_at: now,
  };
  return state;
}

/**
 * Loads an existing checkpoint if source SHA-256, processor version, and page count match.
 * Protects against stale checkpoints whenever the source PDF or extractor version changes.
 */
export function initOrResumeJobProgress(params: {
  jobsBaseDir: string;
  bookId: string;
  sourceSha256: string;
  processorVersion: string;
  pageCount: number;
  chunkSize?: number;
  forceReset?: boolean;
}): InitOrResumeResult {
  const desiredChunkSize = clampChunkSize(params.chunkSize);
  const existing = params.forceReset ? null : loadJobProgress(params.jobsBaseDir, params.bookId);

  if (existing) {
    if (existing.source_sha256 !== params.sourceSha256) {
      const fresh = createFreshState({
        bookId: params.bookId,
        sourceSha256: params.sourceSha256,
        processorVersion: params.processorVersion,
        pageCount: params.pageCount,
        chunkSize: desiredChunkSize,
      });
      saveJobProgress(params.jobsBaseDir, fresh);
      return {
        state: fresh,
        resumed: false,
        reset_reason: 'SHA-256 исходного PDF изменился — устаревший checkpoint сброшен.',
        pending_chunks: buildPendingChunks(fresh),
      };
    }

    if (existing.processor_version !== params.processorVersion) {
      const fresh = createFreshState({
        bookId: params.bookId,
        sourceSha256: params.sourceSha256,
        processorVersion: params.processorVersion,
        pageCount: params.pageCount,
        chunkSize: desiredChunkSize,
      });
      saveJobProgress(params.jobsBaseDir, fresh);
      return {
        state: fresh,
        resumed: false,
        reset_reason: `Версия обработчика изменилась (${existing.processor_version} → ${params.processorVersion}) — checkpoint сброшен.`,
        pending_chunks: buildPendingChunks(fresh),
      };
    }

    if (existing.page_count !== params.pageCount || existing.pages.length !== params.pageCount) {
      const fresh = createFreshState({
        bookId: params.bookId,
        sourceSha256: params.sourceSha256,
        processorVersion: params.processorVersion,
        pageCount: params.pageCount,
        chunkSize: desiredChunkSize,
      });
      saveJobProgress(params.jobsBaseDir, fresh);
      return {
        state: fresh,
        resumed: false,
        reset_reason: 'Количество страниц не совпадает с checkpoint — начат новый прогон.',
        pending_chunks: buildPendingChunks(fresh),
      };
    }

    // Resume safely: keep done/skipped pages untouched, normalize in_progress back to pending
    for (const p of existing.pages) {
      if (p.status === 'in_progress') {
        p.status = 'pending';
        p.updated_at = new Date().toISOString();
      }
    }
    existing.chunk_size = desiredChunkSize;
    saveJobProgress(params.jobsBaseDir, existing);
    return {
      state: existing,
      resumed: true,
      reset_reason: null,
      pending_chunks: buildPendingChunks(existing),
    };
  }

  const fresh = createFreshState({
    bookId: params.bookId,
    sourceSha256: params.sourceSha256,
    processorVersion: params.processorVersion,
    pageCount: params.pageCount,
    chunkSize: desiredChunkSize,
  });
  saveJobProgress(params.jobsBaseDir, fresh);
  return {
    state: fresh,
    resumed: false,
    reset_reason: null,
    pending_chunks: buildPendingChunks(fresh),
  };
}

export function markJobPage(
  jobsBaseDir: string,
  state: JobProgressState,
  pageIndex: number,
  update: { status: PageJobStatus; coverageClass?: PageCoverageClass; error?: string | null },
): JobProgressState {
  const rec = state.pages.find((p) => p.page_index === pageIndex);
  if (!rec) {
    throw new Error(`Страница ${pageIndex} отсутствует в checkpoint ${state.book_id}.`);
  }
  if (update.status === 'in_progress') {
    rec.attempts += 1;
  }
  rec.status = update.status;
  if (update.coverageClass !== undefined) {
    rec.coverage_class = update.coverageClass;
  }
  rec.error = update.error ?? null;
  rec.updated_at = new Date().toISOString();
  return saveJobProgress(jobsBaseDir, state);
}

/**
 * Executes pending/failed pages in bounded chunks (10..25 pages), persisting `progress.json`
 * after every page so work can resume cleanly after interruption or crash.
 */
export async function runChunkedJobWithCheckpoint(params: {
  jobsBaseDir: string;
  bookId: string;
  sourceSha256: string;
  processorVersion: string;
  pageCount: number;
  chunkSize?: number;
  forceReset?: boolean;
  signal?: AbortSignal;
  stopAfterChunks?: number;
  processPage: (pageIndex: number) => Promise<{ coverageClass?: PageCoverageClass; skipped?: boolean }>;
}): Promise<{
  state: JobProgressState;
  resumed: boolean;
  reset_reason: string | null;
  processed_pages: number[];
  interrupted: boolean;
}> {
  const init = initOrResumeJobProgress({
    jobsBaseDir: params.jobsBaseDir,
    bookId: params.bookId,
    sourceSha256: params.sourceSha256,
    processorVersion: params.processorVersion,
    pageCount: params.pageCount,
    chunkSize: params.chunkSize,
    forceReset: params.forceReset,
  });

  const { state, pending_chunks: chunks } = init;
  const processedPages: number[] = [];
  let interrupted = false;

  if (chunks.length === 0) {
    state.status = state.failed_count > 0 ? 'failed' : 'completed';
    saveJobProgress(params.jobsBaseDir, state);
    return {
      state,
      resumed: init.resumed,
      reset_reason: init.reset_reason,
      processed_pages: processedPages,
      interrupted: false,
    };
  }

  state.status = 'running';
  saveJobProgress(params.jobsBaseDir, state);

  for (let c = 0; c < chunks.length; c++) {
    if (params.signal?.aborted || (params.stopAfterChunks !== undefined && c >= params.stopAfterChunks)) {
      interrupted = true;
      state.status = 'paused';
      saveJobProgress(params.jobsBaseDir, state);
      break;
    }

    const chunk = chunks[c];
    for (const pageIndex of chunk) {
      if (params.signal?.aborted) {
        interrupted = true;
        break;
      }
      markJobPage(params.jobsBaseDir, state, pageIndex, { status: 'in_progress' });
      try {
        const res = await params.processPage(pageIndex);
        markJobPage(params.jobsBaseDir, state, pageIndex, {
          status: res.skipped ? 'skipped' : 'done',
          coverageClass: res.coverageClass,
          error: null,
        });
        processedPages.push(pageIndex);
      } catch (err) {
        markJobPage(params.jobsBaseDir, state, pageIndex, {
          status: 'failed',
          error: err instanceof Error ? err.message : String(err),
        });
      }
    }

    if (interrupted) {
      state.status = 'paused';
      saveJobProgress(params.jobsBaseDir, state);
      break;
    }
  }

  if (!interrupted) {
    recomputeCounts(state);
    state.status = state.failed_count > 0 ? 'failed' : state.pending_count === 0 ? 'completed' : 'paused';
    saveJobProgress(params.jobsBaseDir, state);
  }

  return {
    state,
    resumed: init.resumed,
    reset_reason: init.reset_reason,
    processed_pages: processedPages,
    interrupted,
  };
}
