import { timingSafeEqual } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export interface RuntimePathOptions {
  moduleDir: string;
  env?: NodeJS.ProcessEnv;
  homeDir?: string;
}

export interface RuntimePaths {
  isDesktopMode: boolean;
  host: string;
  port: number;
  sessionToken: string | null;
  resourcesDir: string;
  distDir: string;
  schemasDir: string;
  docsDir: string;
  fixturePdfPath: string;
  dataDir: string;
  configDir: string;
  cacheDir: string;
  uploadDir: string;
  rawUploadStorageLabel: string;
  indexFile: string;
  testBooksDir: string;
  extractionsDir: string;
  readerCacheDir: string;
  packagesDir: string;
  projectsDir: string;
  jobsDir: string;
}

export function isTruthyEnv(value: string | undefined): boolean {
  const normalized = String(value ?? '').trim().toLowerCase();
  return normalized === '1' || normalized === 'true' || normalized === 'yes';
}

export function resolveListenPort(
  rawPort: string | undefined,
  fallback: number,
  allowZero: boolean,
): number {
  const trimmed = String(rawPort ?? '').trim();
  if (!trimmed) return fallback;
  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed) || !Number.isInteger(parsed)) return fallback;
  if (parsed === 0 && allowZero) return 0;
  return Math.max(1, Math.min(65535, parsed));
}

/**
 * Resolves immutable Program Files (`resourcesDir`) cleanly whether running
 * from repository root (`tsx server.ts`) or bundled under `dist-server/`.
 */
export function resolveResourcesDir(moduleDir: string, explicitResourcesDir?: string): string {
  const explicit = String(explicitResourcesDir ?? '').trim();
  if (explicit) {
    return path.resolve(explicit);
  }
  const resolvedModuleDir = path.resolve(moduleDir);
  if (path.basename(resolvedModuleDir) === 'dist-server') {
    const parent = path.dirname(resolvedModuleDir);
    if (fs.existsSync(path.join(parent, 'schemas', 'bookpackage')) || fs.existsSync(path.join(parent, 'dist'))) {
      return parent;
    }
  }
  return resolvedModuleDir;
}

/**
 * Separates immutable Program Files from writable XDG User Data in desktop mode,
 * while preserving legacy `./storage` behavior in standard local/dev mode.
 */
export function resolveRuntimePaths(options: RuntimePathOptions): RuntimePaths {
  const env = options.env ?? process.env;
  const homeDir = options.homeDir ?? os.homedir();
  const isDesktopMode = isTruthyEnv(env.BRN_DESKTOP_MODE);

  const resourcesDir = resolveResourcesDir(options.moduleDir, env.BRN_RESOURCES_DIR);
  const distDir = path.resolve(resourcesDir, 'dist');
  const schemasDir = path.resolve(resourcesDir, 'schemas', 'bookpackage');
  const docsDir = path.resolve(resourcesDir, 'docs');
  const fixturePdfPath = path.resolve(resourcesDir, 'examples', 'fixtures', 'intro_mechanics_test_book.pdf');

  const xdgDataHome = String(env.XDG_DATA_HOME ?? '').trim() || path.join(homeDir, '.local', 'share');
  const xdgConfigHome = String(env.XDG_CONFIG_HOME ?? '').trim() || path.join(homeDir, '.config');
  const xdgCacheHome = String(env.XDG_CACHE_HOME ?? '').trim() || path.join(homeDir, '.cache');

  const explicitDataDir = String(env.BRN_DATA_DIR ?? '').trim();
  const dataDir = explicitDataDir
    ? path.resolve(explicitDataDir)
    : isDesktopMode
      ? path.resolve(xdgDataHome, 'brn')
      : path.resolve(resourcesDir, 'storage');

  const explicitConfigDir = String(env.BRN_CONFIG_DIR ?? '').trim();
  const configDir = explicitConfigDir
    ? path.resolve(explicitConfigDir)
    : isDesktopMode
      ? path.resolve(xdgConfigHome, 'brn')
      : path.resolve(dataDir, 'config');

  const explicitCacheDir = String(env.BRN_CACHE_DIR ?? '').trim();
  const cacheDir = explicitCacheDir
    ? path.resolve(explicitCacheDir)
    : isDesktopMode
      ? path.resolve(xdgCacheHome, 'brn')
      : dataDir;

  const rawUploadStorageEnv = String(env.UPLOAD_STORAGE_DIR ?? '').trim();
  const uploadDir = rawUploadStorageEnv
    ? path.isAbsolute(rawUploadStorageEnv)
      ? path.resolve(rawUploadStorageEnv)
      : path.resolve(isDesktopMode ? dataDir : resourcesDir, rawUploadStorageEnv)
    : path.resolve(dataDir, 'uploads');

  const rawUploadStorageLabel = rawUploadStorageEnv || (isDesktopMode ? uploadDir : './storage/uploads');

  const host = String(env.BRN_HOST ?? '').trim() || (isDesktopMode ? '127.0.0.1' : '0.0.0.0');
  const port = resolveListenPort(env.BRN_PORT ?? env.PORT, isDesktopMode ? 0 : 3000, isDesktopMode);
  const rawToken = String(env.BRN_SESSION_TOKEN ?? '').trim();
  const sessionToken = rawToken.length > 0 ? rawToken : null;

  return {
    isDesktopMode,
    host,
    port,
    sessionToken,
    resourcesDir,
    distDir,
    schemasDir,
    docsDir,
    fixturePdfPath,
    dataDir,
    configDir,
    cacheDir,
    uploadDir,
    rawUploadStorageLabel,
    indexFile: path.resolve(uploadDir, 'index.json'),
    testBooksDir: path.resolve(dataDir, 'test-books'),
    extractionsDir: path.resolve(dataDir, 'extractions'),
    readerCacheDir: isDesktopMode ? path.resolve(cacheDir, 'reader-cache') : path.resolve(dataDir, 'reader-cache'),
    packagesDir: path.resolve(dataDir, 'packages'),
    projectsDir: path.resolve(dataDir, 'projects'),
    jobsDir: path.resolve(dataDir, 'jobs'),
  };
}

export function timingSafeTokenMatch(expected: string | null | undefined, provided: string | null | undefined): boolean {
  if (!expected || !provided) return false;
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(provided, 'utf8');
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export function parseCookieValue(cookieHeader: string | undefined, name: string): string | null {
  if (!cookieHeader) return null;
  const parts = cookieHeader.split(';');
  for (const part of parts) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    if (key === name) {
      try {
        return decodeURIComponent(part.slice(idx + 1).trim());
      } catch {
        return null;
      }
    }
  }
  return null;
}

export function isAllowedLoopbackOrigin(originHeader: string | undefined, actualPort: number): boolean {
  if (!originHeader) return true;
  try {
    const parsed = new URL(originHeader);
    if (parsed.protocol !== 'http:') return false;
    const isLoopback = parsed.hostname === '127.0.0.1' || parsed.hostname === 'localhost';
    if (!isLoopback) return false;
    const originPort = parsed.port ? Number(parsed.port) : 80;
    return originPort === actualPort;
  } catch {
    return false;
  }
}
