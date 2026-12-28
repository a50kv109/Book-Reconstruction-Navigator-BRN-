import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type {
  BookProjectState,
  ReaderFontFamily,
  ReaderPreferences,
  ReaderTheme,
  TocManualOverride,
  UserBookmark,
  UserNote,
} from '../../types/dualRepresentation.ts';

const BOOK_ID_RE = /^book_[a-f0-9]{16,64}$/;
const ALLOWED_FONTS = new Set<ReaderFontFamily>(['literata', 'georgia', 'sans', 'serif', 'mono']);
const ALLOWED_THEMES = new Set<ReaderTheme>(['light', 'sepia', 'dark']);

export const DEFAULT_READER_PREFERENCES: ReaderPreferences = {
  fontFamily: 'literata',
  fontSizePx: 17,
  lineHeight: 1.68,
  contentMaxWidthPx: 720,
  theme: 'light',
  splitRatio: 0.46,
  hideRunningHeaders: true,
};

export function createDefaultBookProject(bookId: string, sourceSha256: string): BookProjectState {
  return {
    schema_version: '1.0.0',
    book_id: bookId,
    source_sha256: sourceSha256,
    reader_preferences: { ...DEFAULT_READER_PREFERENCES },
    toc_overrides: [],
    user_data: {
      bookmarks: [],
      notes: [],
      last_page_index: 0,
      last_node_id: null,
      last_char_offset: 0,
      last_scroll_top: 0,
    },
    updated_at: new Date().toISOString(),
  };
}

function clamp(val: unknown, fallback: number, min: number, max: number): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
  return Math.max(min, Math.min(max, val));
}

function sanitizePreferences(raw: unknown, fallback: ReaderPreferences): ReaderPreferences {
  if (!raw || typeof raw !== 'object') return { ...fallback };
  const obj = raw as Record<string, unknown>;
  return {
    fontFamily:
      typeof obj.fontFamily === 'string' && ALLOWED_FONTS.has(obj.fontFamily as ReaderFontFamily)
        ? (obj.fontFamily as ReaderFontFamily)
        : fallback.fontFamily,
    fontSizePx: Math.round(clamp(obj.fontSizePx, fallback.fontSizePx, 13, 28)),
    lineHeight: Math.round(clamp(obj.lineHeight, fallback.lineHeight, 1.25, 2.2) * 100) / 100,
    contentMaxWidthPx: Math.round(clamp(obj.contentMaxWidthPx, fallback.contentMaxWidthPx, 480, 1080)),
    theme:
      typeof obj.theme === 'string' && ALLOWED_THEMES.has(obj.theme as ReaderTheme)
        ? (obj.theme as ReaderTheme)
        : fallback.theme,
    splitRatio: Math.round(clamp(obj.splitRatio, fallback.splitRatio, 0.28, 0.72) * 1000) / 1000,
    hideRunningHeaders:
      typeof obj.hideRunningHeaders === 'boolean'
        ? obj.hideRunningHeaders
        : (fallback.hideRunningHeaders ?? true),
  };
}

function sanitizeBookmarks(raw: unknown): UserBookmark[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === 'object')
    .slice(0, 500)
    .map((item) => ({
      id: typeof item.id === 'string' && item.id.trim() ? item.id.slice(0, 80) : `bm_${Date.now()}`,
      node_id: typeof item.node_id === 'string' ? item.node_id.slice(0, 128) : '',
      page_index: Number.isInteger(item.page_index) && (item.page_index as number) >= 0 ? (item.page_index as number) : 0,
      title: typeof item.title === 'string' ? item.title.slice(0, 240) : 'Закладка',
      created_at: typeof item.created_at === 'string' ? item.created_at : new Date().toISOString(),
    }))
    .filter((b) => b.node_id.length > 0);
}

function sanitizeNotes(raw: unknown): UserNote[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === 'object')
    .slice(0, 500)
    .map((item) => ({
      id: typeof item.id === 'string' && item.id.trim() ? item.id.slice(0, 80) : `note_${Date.now()}`,
      node_id: typeof item.node_id === 'string' ? item.node_id.slice(0, 128) : '',
      page_index: Number.isInteger(item.page_index) && (item.page_index as number) >= 0 ? (item.page_index as number) : 0,
      text: typeof item.text === 'string' ? item.text.slice(0, 4000) : '',
      created_at: typeof item.created_at === 'string' ? item.created_at : new Date().toISOString(),
      updated_at: typeof item.updated_at === 'string' ? item.updated_at : new Date().toISOString(),
    }))
    .filter((n) => n.node_id.length > 0 && n.text.trim().length > 0);
}

function sanitizeTocOverrides(raw: unknown): TocManualOverride[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === 'object')
    .slice(0, 500)
    .map((item) => ({
      node_id: typeof item.node_id === 'string' ? item.node_id.slice(0, 128) : '',
      custom_title: typeof item.custom_title === 'string' ? item.custom_title.trim().slice(0, 240) : '',
      updated_at: typeof item.updated_at === 'string' ? item.updated_at : new Date().toISOString(),
    }))
    .filter((o) => o.node_id.length > 0 && o.custom_title.length > 0);
}

function resolveProjectFile(projectsBaseDir: string, bookId: string): string {
  if (!BOOK_ID_RE.test(bookId)) {
    throw new Error('Некорректный идентификатор book_id.');
  }
  const base = path.resolve(projectsBaseDir);
  const target = path.resolve(base, bookId, 'project.json');
  if (!target.startsWith(base + path.sep)) {
    throw new Error('Недопустимый путь сохранения проекта книги.');
  }
  return target;
}

/**
 * Loads Book Project state (preferences, manual TOC overrides, bookmarks, notes, reading progress)
 * stored SEPARATELY from immutable `.bpkg` and `source.pdf`.
 */
export function loadBookProject(
  projectsBaseDir: string,
  bookId: string,
  sourceSha256: string,
): BookProjectState {
  const filePath = resolveProjectFile(projectsBaseDir, bookId);
  if (!fs.existsSync(filePath)) {
    return createDefaultBookProject(bookId, sourceSha256);
  }
  try {
    const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8')) as Partial<BookProjectState>;
    const defaults = createDefaultBookProject(bookId, sourceSha256);
    const rawUserData = (parsed.user_data && typeof parsed.user_data === 'object'
      ? parsed.user_data
      : {}) as Record<string, unknown>;

    return {
      schema_version: '1.0.0',
      book_id: bookId,
      source_sha256: typeof parsed.source_sha256 === 'string' ? parsed.source_sha256 : sourceSha256,
      reader_preferences: sanitizePreferences(parsed.reader_preferences, defaults.reader_preferences),
      toc_overrides: sanitizeTocOverrides(parsed.toc_overrides),
      user_data: {
        bookmarks: sanitizeBookmarks(rawUserData.bookmarks),
        notes: sanitizeNotes(rawUserData.notes),
        last_page_index:
          Number.isInteger(rawUserData.last_page_index) && (rawUserData.last_page_index as number) >= 0
            ? (rawUserData.last_page_index as number)
            : 0,
        last_node_id:
          typeof rawUserData.last_node_id === 'string' && rawUserData.last_node_id.trim()
            ? rawUserData.last_node_id.slice(0, 128)
            : null,
        last_char_offset:
          Number.isInteger(rawUserData.last_char_offset) && (rawUserData.last_char_offset as number) >= 0
            ? (rawUserData.last_char_offset as number)
            : 0,
        last_scroll_top:
          typeof rawUserData.last_scroll_top === 'number' &&
          Number.isFinite(rawUserData.last_scroll_top) &&
          rawUserData.last_scroll_top >= 0
            ? Math.round(rawUserData.last_scroll_top)
            : 0,
      },
      updated_at: typeof parsed.updated_at === 'string' ? parsed.updated_at : new Date().toISOString(),
    };
  } catch {
    return createDefaultBookProject(bookId, sourceSha256);
  }
}

/**
 * Atomically saves Book Project & User Data to disk, preserving all edits even if PDF extraction is re-run.
 */
export function saveBookProject(
  projectsBaseDir: string,
  bookId: string,
  sourceSha256: string,
  patch: Partial<Pick<BookProjectState, 'reader_preferences' | 'toc_overrides' | 'user_data'>>,
): BookProjectState {
  const existing = loadBookProject(projectsBaseDir, bookId, sourceSha256);
  const nextUserData = patch.user_data
    ? {
        bookmarks:
          patch.user_data.bookmarks !== undefined
            ? sanitizeBookmarks(patch.user_data.bookmarks)
            : existing.user_data.bookmarks,
        notes:
          patch.user_data.notes !== undefined
            ? sanitizeNotes(patch.user_data.notes)
            : existing.user_data.notes,
        last_page_index:
          patch.user_data.last_page_index !== undefined &&
          Number.isInteger(patch.user_data.last_page_index) &&
          patch.user_data.last_page_index >= 0
            ? patch.user_data.last_page_index
            : existing.user_data.last_page_index,
        last_node_id:
          patch.user_data.last_node_id !== undefined
            ? typeof patch.user_data.last_node_id === 'string' && patch.user_data.last_node_id.trim()
              ? patch.user_data.last_node_id.slice(0, 128)
              : null
            : existing.user_data.last_node_id,
        last_char_offset:
          patch.user_data.last_char_offset !== undefined &&
          Number.isInteger(patch.user_data.last_char_offset) &&
          patch.user_data.last_char_offset >= 0
            ? patch.user_data.last_char_offset
            : (existing.user_data.last_char_offset ?? 0),
        last_scroll_top:
          patch.user_data.last_scroll_top !== undefined &&
          typeof patch.user_data.last_scroll_top === 'number' &&
          Number.isFinite(patch.user_data.last_scroll_top) &&
          patch.user_data.last_scroll_top >= 0
            ? Math.round(patch.user_data.last_scroll_top)
            : (existing.user_data.last_scroll_top ?? 0),
      }
    : existing.user_data;

  const updated: BookProjectState = {
    schema_version: '1.0.0',
    book_id: bookId,
    source_sha256: sourceSha256,
    reader_preferences:
      patch.reader_preferences !== undefined
        ? sanitizePreferences(patch.reader_preferences, existing.reader_preferences)
        : existing.reader_preferences,
    toc_overrides:
      patch.toc_overrides !== undefined
        ? sanitizeTocOverrides(patch.toc_overrides)
        : existing.toc_overrides,
    user_data: nextUserData,
    updated_at: new Date().toISOString(),
  };

  const filePath = resolveProjectFile(projectsBaseDir, bookId);
  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true });
  const tmpFile = `${filePath}.${randomUUID()}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(updated, null, 2), 'utf8');
  fs.renameSync(tmpFile, filePath);
  return updated;
}
