import { createHash } from 'node:crypto';
import type { BpkgVerificationIssue, BpkgVerifyResult } from '../../types/dualRepresentation.ts';
import { validateBookPackagePayload } from '../bookPackageValidator.ts';
import { readSafeZipBuffer, ZipSecurityError, type ZipExtractedEntry, type ZipSecurityLimits } from './safeZip.ts';
import { inspectSearchDatabaseBuffer } from './searchIndexBuilder.ts';
import { validateProductionBookPackage, type ProductionValidationOptions } from './productionValidator.ts';
import { validateM02BundleWithAjv2020 } from './schemaAjvValidator.ts';

const REQUIRED_JSON_FILES = [
  'manifest.json',
  'classification.json',
  'toc.json',
  'nodes.json',
  'relations.json',
  'package-integrity.json',
] as const;

function sha256Hex(buf: Buffer): string {
  return createHash('sha256').update(buf).digest('hex');
}

export interface UnpackedBookPackage {
  manifest: Record<string, unknown>;
  classification: Record<string, unknown>;
  toc: Array<Record<string, unknown>>;
  nodes: Array<Record<string, unknown>>;
  relations: Array<Record<string, unknown>>;
  integrity: Record<string, unknown>;
  searchDbBuffer: Buffer | null;
  sourcePdfBuffer: Buffer | null;
  assets: Map<string, Buffer>;
  verification: BpkgVerifyResult;
}

/**
 * Safely inspects & verifies a `.bpkg` ZIP archive in memory without writing untrusted paths to disk.
 * Checks: ZIP Slip, symlinks, duplicate entries, zip-bomb ratios, CRC-32, SHA-256 manifest (no self-hash),
 * source.pdf SHA-256 equality, M0.2 schemas + cross-file refs, and SQLite FTS5 integrity.
 */
function verifyZipEntries(
  entries: ZipExtractedEntry[],
  options: ProductionValidationOptions = {},
): {
  verification: BpkgVerifyResult;
  byPath: Map<string, Buffer>;
} {
  const issues: BpkgVerificationIssue[] = [];
  const byPath = new Map(entries.map((e) => [e.path, e.data]));
  const uncompressedBytes = entries.reduce((sum, e) => sum + e.uncompressedSize, 0);

  // Check required JSON files
  for (const reqFile of REQUIRED_JSON_FILES) {
    if (!byPath.has(reqFile)) {
      issues.push({
        severity: 'error',
        code: 'MISSING_REQUIRED_FILE',
        path: reqFile,
        message: `В пакете .bpkg отсутствует обязательный файл "${reqFile}".`,
      });
    }
  }

  const parseJson = (name: string): unknown => {
    const buf = byPath.get(name);
    if (!buf) return undefined;
    try {
      return JSON.parse(buf.toString('utf8'));
    } catch {
      issues.push({
        severity: 'error',
        code: 'INVALID_JSON',
        path: name,
        message: `Файл "${name}" содержит некорректный JSON.`,
      });
      return undefined;
    }
  };

  const manifest = parseJson('manifest.json');
  const classification = parseJson('classification.json');
  const toc = parseJson('toc.json');
  const nodes = parseJson('nodes.json');
  const relations = parseJson('relations.json');
  const integrity = parseJson('package-integrity.json');

  // Verify package-integrity.json hashes (and reject self-hash or unlisted files)
  let integrityPassed = false;
  if (integrity && typeof integrity === 'object' && !Array.isArray(integrity)) {
    const integrityObj = integrity as { algorithm?: unknown; files?: unknown };
    const filesMap =
      integrityObj.files && typeof integrityObj.files === 'object' && !Array.isArray(integrityObj.files)
        ? (integrityObj.files as Record<string, { sha256?: unknown; size_bytes?: unknown }>)
        : null;

    if (integrityObj.algorithm !== 'sha256' || !filesMap) {
      issues.push({
        severity: 'error',
        code: 'INVALID_INTEGRITY_MANIFEST',
        path: 'package-integrity.json',
        message: 'Некорректная структура package-integrity.json.',
      });
    } else {
      let allMatch = true;
      if ('package-integrity.json' in filesMap) {
        allMatch = false;
        issues.push({
          severity: 'error',
          code: 'SELF_HASH_FORBIDDEN',
          path: 'package-integrity.json',
          message: 'package-integrity.json не должен хэшировать сам себя.',
        });
      }

      for (const [relPath, expected] of Object.entries(filesMap)) {
        const data = byPath.get(relPath);
        if (!data) {
          allMatch = false;
          issues.push({
            severity: 'error',
            code: 'INTEGRITY_MISSING_FILE',
            path: relPath,
            message: `Файл "${relPath}" указан в package-integrity.json, но отсутствует в архиве.`,
          });
          continue;
        }
        const actualSha = sha256Hex(data);
        if (actualSha !== expected.sha256) {
          allMatch = false;
          issues.push({
            severity: 'error',
            code: 'SHA256_MISMATCH',
            path: relPath,
            message: `Контрольная сумма SHA-256 не совпадает для "${relPath}".`,
          });
        }
        if (data.length !== expected.size_bytes) {
          allMatch = false;
          issues.push({
            severity: 'error',
            code: 'SIZE_MISMATCH',
            path: relPath,
            message: `Размер файла "${relPath}" (${data.length}) не совпадает с манифестом (${String(expected.size_bytes)}).`,
          });
        }
      }

      // Check for unexpected unlisted files
      for (const entryPath of byPath.keys()) {
        if (entryPath === 'package-integrity.json') continue;
        if (!(entryPath in filesMap)) {
          allMatch = false;
          issues.push({
            severity: 'error',
            code: 'UNLISTED_ARCHIVE_FILE',
            path: entryPath,
            message: `Файл "${entryPath}" присутствует в архиве, но не зарегистрирован в package-integrity.json.`,
          });
        }
      }

      integrityPassed = allMatch;
    }
  }

  // Validate M0.2 schemas + cross-file references
  const bundle: Record<string, unknown> = {};
  if (manifest !== undefined) bundle.manifest = manifest;
  if (classification !== undefined) bundle.classification = classification;
  if (toc !== undefined) bundle.toc = toc;
  if (nodes !== undefined) bundle.nodes = nodes;
  if (relations !== undefined) bundle.relations = relations;
  if (integrity !== undefined) bundle['package-integrity'] = integrity;

  const schemaRes = validateBookPackagePayload('bundle', bundle);
  for (const issue of schemaRes.issues) {
    issues.push({
      severity: issue.severity,
      code: issue.code,
      path: issue.path,
      message: issue.message,
    });
  }

  // Independent JSON Schema Draft 2020-12 validation via Ajv2020 (additive; does not replace bookPackageValidator)
  const ajvRes = validateM02BundleWithAjv2020(bundle);
  for (const issue of ajvRes.issues) {
    issues.push(issue);
  }

  // Check source.pdf hash match for full/extended profiles
  let sourcePdfHashMatched: boolean | null = null;
  const manifestObj = (manifest && typeof manifest === 'object' && !Array.isArray(manifest))
    ? (manifest as Record<string, unknown>)
    : null;
  const bookId = typeof manifestObj?.book_id === 'string' ? manifestObj.book_id : null;
  const packageProfile = typeof manifestObj?.package_profile === 'string' ? manifestObj.package_profile : null;
  const expectedPdfSha = typeof manifestObj?.source_pdf_sha256 === 'string' ? manifestObj.source_pdf_sha256 : null;

  const sourcePdfBuf = byPath.get('source.pdf');
  if (sourcePdfBuf && expectedPdfSha) {
    const actualPdfSha = sha256Hex(sourcePdfBuf);
    sourcePdfHashMatched = actualPdfSha === expectedPdfSha;
    if (!sourcePdfHashMatched) {
      issues.push({
        severity: 'error',
        code: 'SOURCE_PDF_SHA_MISMATCH',
        path: 'source.pdf',
        message: 'SHA-256 встроенного source.pdf не совпадает с manifest.source_pdf_sha256.',
      });
    }
  } else if (packageProfile === 'full' || packageProfile === 'extended') {
    sourcePdfHashMatched = false;
    issues.push({
      severity: 'error',
      code: 'SOURCE_PDF_REQUIRED',
      path: 'source.pdf',
      message: `Профиль "${packageProfile}" требует наличия неизменяемого source.pdf в пакете.`,
    });
  }

  // Inspect optional production layer (package-meta.json)
  let isProductionPackage = false;
  let declaredSearchDbOptional = false;
  const packageMetaRaw = parseJson('package-meta.json');
  if (packageMetaRaw && typeof packageMetaRaw === 'object' && !Array.isArray(packageMetaRaw)) {
    const pm = packageMetaRaw as Record<string, unknown>;
    if (pm.package_kind === 'production') {
      isProductionPackage = true;
      if (pm.search_db_included === false) {
        declaredSearchDbOptional = true;
      }
    }
  }

  // Validate SQLite FTS5 search.db (strictly optional per OD-03 for production packages)
  let searchDbValid = false;
  let searchDocsCount = 0;
  let searchDbMeta: Record<string, string> | undefined;
  const searchDbBuf = byPath.get('search.db');
  if (searchDbBuf) {
    const chk = inspectSearchDatabaseBuffer(searchDbBuf);
    searchDbValid = chk.valid;
    searchDocsCount = chk.docsCount;
    searchDbMeta = chk.metadata;
    if (!chk.valid) {
      issues.push({
        severity: 'error',
        code: 'INVALID_SEARCH_DB',
        path: 'search.db',
        message: `Повреждённый индекс search.db: ${chk.error ?? 'unknown error'}`,
      });
    }
  } else if (!declaredSearchDbOptional) {
    issues.push({
      severity: 'warning',
      code: 'MISSING_SEARCH_DB',
      path: 'search.db',
      message: 'В пакете отсутствует локальный поисковый индекс search.db.',
    });
  }

  let prodRes: ReturnType<typeof validateProductionBookPackage> | null = null;
  if (isProductionPackage) {
    const sourcePdfEntry = entries.find((e) => e.path === 'source.pdf');
    if (sourcePdfEntry && sourcePdfEntry.method !== 0) {
      issues.push({
        severity: 'error',
        code: 'PROD_SOURCE_PDF_NOT_STORE',
        path: 'source.pdf',
        message: `В производственном пакете source.pdf обязан храниться без сжатия (STORE, method=0), получено method=${sourcePdfEntry.method}.`,
      });
    }
    if (searchDbValid && searchDbMeta) {
      if (bookId && searchDbMeta.book_id && searchDbMeta.book_id !== bookId) {
        issues.push({
          severity: 'error',
          code: 'PROD_SEARCH_DB_BOOK_ID_MISMATCH',
          path: 'search.db',
          message: `search.db metadata.book_id (${searchDbMeta.book_id}) не совпадает с manifest.book_id (${bookId}).`,
        });
      }
      if (expectedPdfSha && searchDbMeta.source_sha256 && searchDbMeta.source_sha256 !== expectedPdfSha) {
        issues.push({
          severity: 'error',
          code: 'PROD_SEARCH_DB_SHA_MISMATCH',
          path: 'search.db',
          message: 'search.db metadata.source_sha256 не совпадает с source_pdf_sha256.',
        });
      }
    }
    prodRes = validateProductionBookPackage(byPath, options);
    for (const pi of prodRes.issues) {
      issues.push(pi);
    }
  }

  const hasError = issues.some((i) => i.severity === 'error');
  const verification: BpkgVerifyResult = {
    valid: !hasError,
    zip_security_passed: true,
    integrity_passed: integrityPassed,
    source_pdf_hash_matched: sourcePdfHashMatched,
    schemas_valid: schemaRes.valid,
    strict_schemas_passed: schemaRes.strictPassed,
    ajv_schemas_valid: ajvRes.valid,
    search_db_valid: searchDbValid,
    search_docs_count: searchDocsCount,
    book_id: bookId,
    package_profile: packageProfile,
    file_count: entries.length,
    uncompressed_bytes: uncompressedBytes,
    issues,
  };
  if (prodRes) {
    verification.package_kind = prodRes.package_kind;
    verification.package_variant = prodRes.package_variant;
    verification.completeness_tier = prodRes.completeness_tier;
    verification.production_readiness = prodRes.production_readiness;
    verification.production_valid = prodRes.valid;
    verification.production_issue_count = prodRes.issues.length;
  }
  return { verification, byPath };
}

/**
 * Safely inspects & verifies a `.bpkg` ZIP archive in memory without writing untrusted paths to disk.
 * Checks: ZIP Slip, symlinks, duplicate entries, zip-bomb ratios, CRC-32, SHA-256 manifest (no self-hash),
 * source.pdf SHA-256 equality, M0.2 schemas + cross-file refs, and SQLite FTS5 integrity.
 */
export function verifyBookPackageBuffer(
  archiveBuffer: Buffer,
  limits?: Partial<ZipSecurityLimits>,
  options?: ProductionValidationOptions,
): BpkgVerifyResult {
  try {
    const entries = readSafeZipBuffer(archiveBuffer, limits);
    return verifyZipEntries(entries, options).verification;
  } catch (err) {
    const code = err instanceof ZipSecurityError ? err.code : 'INVALID_ZIP';
    const message = err instanceof Error ? err.message : 'Ошибка чтения ZIP-архива.';
    return {
      valid: false,
      zip_security_passed: false,
      integrity_passed: false,
      source_pdf_hash_matched: null,
      schemas_valid: false,
      strict_schemas_passed: false,
      search_db_valid: false,
      search_docs_count: 0,
      book_id: null,
      package_profile: null,
      file_count: 0,
      uncompressed_bytes: 0,
      issues: [{ severity: 'error', code, message }],
    };
  }
}

/**
 * Unpacks a verified `.bpkg` archive in memory so the server can re-open imported packages safely.
 * Parses and verifies the ZIP buffer in a single pass.
 */
export function unpackVerifiedBookPackage(
  archiveBuffer: Buffer,
  limits?: Partial<ZipSecurityLimits>,
  options?: ProductionValidationOptions,
): UnpackedBookPackage {
  const entries = readSafeZipBuffer(archiveBuffer, limits);
  const { verification, byPath } = verifyZipEntries(entries, options);
  if (!verification.valid) {
    const first = verification.issues.find((i) => i.severity === 'error');
    throw new Error(first ? `${first.code}: ${first.message}` : 'Пакет .bpkg не прошёл проверку.');
  }
  const assets = new Map<string, Buffer>();
  for (const [entryPath, data] of byPath.entries()) {
    if (entryPath.startsWith('assets/') && entryPath.endsWith('.png')) {
      assets.set(entryPath, data);
    }
  }

  return {
    manifest: JSON.parse(byPath.get('manifest.json')!.toString('utf8')) as Record<string, unknown>,
    classification: JSON.parse(byPath.get('classification.json')!.toString('utf8')) as Record<string, unknown>,
    toc: JSON.parse(byPath.get('toc.json')!.toString('utf8')) as Array<Record<string, unknown>>,
    nodes: JSON.parse(byPath.get('nodes.json')!.toString('utf8')) as Array<Record<string, unknown>>,
    relations: JSON.parse(byPath.get('relations.json')!.toString('utf8')) as Array<Record<string, unknown>>,
    integrity: JSON.parse(byPath.get('package-integrity.json')!.toString('utf8')) as Record<string, unknown>,
    searchDbBuffer: byPath.get('search.db') ?? null,
    sourcePdfBuffer: byPath.get('source.pdf') ?? null,
    assets,
    verification,
  };
}
