import { createHash } from 'node:crypto';
import type { BpkgVerificationIssue } from '../../types/dualRepresentation.ts';
import { computeFullQuoteHash } from '../extraction/anchorService.ts';
import { PRODUCTION_REQUIRED_FILES } from './productionExporter.ts';
import {
  SHA256_HEX_RE,
  isSupportedProductionCombination,
  validateStatusEnvelope,
  type CompletenessTier,
  type PackageVariant,
  type ProductionReadiness,
} from './productionTypes.ts';

export interface ProductionValidationOptions {
  /** OD-06: working packages are rejected as production by default. */
  allowWorking?: boolean;
}

export interface ProductionValidationResult {
  valid: boolean;
  issues: BpkgVerificationIssue[];
  package_kind?: 'production' | 'workspace' | 'legacy_m02';
  package_variant?: PackageVariant;
  completeness_tier?: CompletenessTier;
  production_readiness?: ProductionReadiness;
}

const REQUIRED_READINESS_METRIC_GROUPS = [
  'source_integrity',
  'text_coverage',
  'structural_extraction',
  'anchor_geometry',
  'encoding_quality',
  'human_review',
  'ocr_status',
] as const;

const FORBIDDEN_SINGLE_PERCENT_KEYS = [
  'overall_percent',
  'overall_score',
  'readiness_percent',
  'total_score',
  'quality_percent',
] as const;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function sha256Hex(buf: Buffer): string {
  return createHash('sha256').update(buf).digest('hex');
}

/**
 * Validates the Stage 1 Production BookPackage contract (`production_lite + minimal`).
 * Does NOT require `search.db` (OD-03).
 * Does NOT accept `working` packages unless `options.allowWorking === true` (OD-06).
 * Verifies exact 64-hex UTF-8 SHA-256 `quote_hash` values (D-04, Q1 Option A),
 * strict separation of auto/human status (D-05, A2/A3), mandatory `source.pdf` (A1),
 * M0.2 array `relations.json` (D-06), full `page-map`, `passport`, `provenance`, and 7 metric groups (A6).
 */
export function validateProductionBookPackage(
  byPath: Map<string, Buffer>,
  options: ProductionValidationOptions = {},
): ProductionValidationResult {
  const issues: BpkgVerificationIssue[] = [];
  const allowWorking = Boolean(options.allowWorking);

  const pushErr = (code: string, message: string, filePath?: string) => {
    issues.push({ severity: 'error', code, path: filePath, message });
  };

  for (const reqPath of PRODUCTION_REQUIRED_FILES) {
    if (!byPath.has(reqPath)) {
      pushErr(
        'PROD_MISSING_FILE',
        `В производственном пакете отсутствует обязательный файл "${reqPath}".`,
        reqPath,
      );
    }
  }

  const parseJson = (relPath: string): unknown => {
    const buf = byPath.get(relPath);
    if (!buf) return undefined;
    try {
      return JSON.parse(buf.toString('utf8'));
    } catch {
      pushErr('PROD_INVALID_JSON', `Файл "${relPath}" содержит некорректный JSON.`, relPath);
      return undefined;
    }
  };

  const manifestRaw = parseJson('manifest.json');
  const nodesRaw = parseJson('nodes.json');
  const relationsRaw = parseJson('relations.json');
  const metaRaw = parseJson('package-meta.json');
  const bookSourceRaw = parseJson('content/book-source.json');
  const pageMapRaw = parseJson('navigation/page-map.json');
  const passportRaw = parseJson('passport/metadata.json');
  const sourcesRaw = parseJson('provenance/sources.json');
  const readinessRaw = parseJson('reports/readiness-report.json');

  // D-06: root relations.json must stay M0.2 array
  if (relationsRaw !== undefined && !Array.isArray(relationsRaw)) {
    pushErr(
      'PROD_RELATIONS_NOT_ARRAY',
      'Корневой relations.json должен оставаться массивом M0.2 (D-06).',
      'relations.json',
    );
  }

  // Validate package-meta.json
  let packageVariant: PackageVariant | undefined;
  let completenessTier: CompletenessTier | undefined;
  let productionReadiness: ProductionReadiness | undefined;
  let expectedPdfSha: string | null = null;
  let metaBookId: string | null = null;

  if (isRecord(metaRaw)) {
    metaBookId = typeof metaRaw.book_id === 'string' ? metaRaw.book_id : null;
    if (metaRaw.package_kind !== 'production') {
      pushErr(
        'PROD_INVALID_PACKAGE_KIND',
        `Ожидается package_kind="production", получено "${String(metaRaw.package_kind)}".`,
        'package-meta.json',
      );
    }

    const pv = metaRaw.package_variant;
    const ct = metaRaw.completeness_tier;
    if (pv !== 'production_lite' && pv !== 'production_full') {
      pushErr('PROD_INVALID_VARIANT', `Недопустимый package_variant: "${String(pv)}".`, 'package-meta.json');
    } else {
      packageVariant = pv;
    }
    if (ct !== 'minimal' && ct !== 'full' && ct !== 'extended') {
      pushErr('PROD_INVALID_TIER', `Недопустимый completeness_tier: "${String(ct)}".`, 'package-meta.json');
    } else {
      completenessTier = ct;
    }
    if (packageVariant && completenessTier && !isSupportedProductionCombination(packageVariant, completenessTier)) {
      pushErr(
        'PROD_UNSUPPORTED_COMBINATION',
        `Сочетание "${packageVariant} + ${completenessTier}" не поддерживается в первой версии (SD-01, Q2).`,
        'package-meta.json',
      );
    }

    const pr = metaRaw.production_readiness;
    if (pr !== 'ready' && pr !== 'working' && pr !== 'ocr_required' && pr !== 'incomplete') {
      pushErr('PROD_INVALID_READINESS', `Недопустимый production_readiness: "${String(pr)}".`, 'package-meta.json');
    } else {
      productionReadiness = pr;
      if (pr === 'working' && !allowWorking) {
        pushErr(
          'PROD_WORKING_NOT_ALLOWED',
          'Рабочий пакет (production_readiness="working") не принимается как производственный по умолчанию (OD-06).',
          'package-meta.json',
        );
      }
    }

    if (metaRaw.relations_format !== 'm02_array') {
      pushErr('PROD_RELATIONS_FORMAT_MISMATCH', 'package-meta.relations_format должен быть "m02_array" (D-06).', 'package-meta.json');
    }
    if (metaRaw.quote_hash_policy !== 'sha256_exact_utf8_64hex') {
      pushErr('PROD_QUOTE_HASH_POLICY_MISMATCH', 'package-meta.quote_hash_policy должен быть "sha256_exact_utf8_64hex" (D-04, Q1).', 'package-meta.json');
    }
    if (metaRaw.source_pdf_included !== true) {
      pushErr('PROD_SOURCE_PDF_FLAG_FALSE', 'Production BookPackage обязан иметь source_pdf_included=true (A1).', 'package-meta.json');
    }

    if (typeof metaRaw.source_pdf_sha256 === 'string' && SHA256_HEX_RE.test(metaRaw.source_pdf_sha256)) {
      expectedPdfSha = metaRaw.source_pdf_sha256;
    } else {
      pushErr('PROD_INVALID_SOURCE_SHA', 'Некорректный source_pdf_sha256 в package-meta.json.', 'package-meta.json');
    }

    // OD-03: search.db is strictly OPTIONAL, only verify declared flag matches archive contents
    const hasSearchDb = byPath.has('search.db');
    if (metaRaw.search_db_included !== hasSearchDb) {
      pushErr(
        'PROD_SEARCH_DB_FLAG_MISMATCH',
        `package-meta.search_db_included (${String(metaRaw.search_db_included)}) не совпадает с фактическим наличием search.db (${hasSearchDb}).`,
        'package-meta.json',
      );
    }

    if (isRecord(manifestRaw)) {
      if (expectedPdfSha && manifestRaw.source_pdf_sha256 !== expectedPdfSha) {
        pushErr('PROD_MANIFEST_SHA_MISMATCH', 'source_pdf_sha256 в manifest.json и package-meta.json не совпадают.', 'manifest.json');
      }
      if (metaBookId && manifestRaw.book_id !== metaBookId) {
        pushErr('PROD_BOOK_ID_MISMATCH', 'book_id в manifest.json и package-meta.json не совпадают.', 'manifest.json');
      }
    }
  } else if (metaRaw !== undefined) {
    pushErr('PROD_META_TYPE', 'package-meta.json должен быть объектом.', 'package-meta.json');
  }

  // A1: mandatory source.pdf with exact SHA-256 verification
  const sourcePdfBuf = byPath.get('source.pdf');
  if (!sourcePdfBuf) {
    pushErr('PROD_SOURCE_PDF_REQUIRED', 'В производственном пакете обязателен неизменяемый source.pdf (A1).', 'source.pdf');
  } else if (expectedPdfSha) {
    const actualSha = sha256Hex(sourcePdfBuf);
    if (actualSha !== expectedPdfSha) {
      pushErr('PROD_SOURCE_PDF_SHA_MISMATCH', 'SHA-256 встроенного source.pdf не совпадает с package-meta.json.', 'source.pdf');
    }
  }

  // Validate content/book-source.json
  const blockNodeIds = new Set<string>();
  const blockPageMap = new Map<string, number>();
  const parentRefs: Array<{ nodeId: string; parentId: string; path: string }> = [];
  const captionRefs: Array<{ nodeId: string; captionNodeId: string; path: string }> = [];
  let prevReadingOrder = -1;

  if (isRecord(bookSourceRaw)) {
    if (metaBookId && typeof bookSourceRaw.book_id === 'string' && bookSourceRaw.book_id !== metaBookId) {
      pushErr('PROD_BOOK_ID_MISMATCH', 'book_id в content/book-source.json и package-meta.json не совпадают.', 'content/book-source.json');
    }
    if (bookSourceRaw.text_truncation_policy !== 'never_truncate') {
      pushErr(
        'PROD_TRUNCATION_POLICY_INVALID',
        'content/book-source.json обязан иметь text_truncation_policy="never_truncate" (D-01).',
        'content/book-source.json',
      );
    }
    if (bookSourceRaw.quote_hash_policy !== 'sha256_exact_utf8_64hex') {
      pushErr(
        'PROD_BOOK_SOURCE_HASH_POLICY_INVALID',
        'content/book-source.json обязан иметь quote_hash_policy="sha256_exact_utf8_64hex" (D-04, Q1).',
        'content/book-source.json',
      );
    }
    if (expectedPdfSha && bookSourceRaw.source_pdf_sha256 !== expectedPdfSha) {
      pushErr('PROD_BOOK_SOURCE_SHA_MISMATCH', 'source_pdf_sha256 в book-source.json не совпадает с package-meta.json.', 'content/book-source.json');
    }
    if (!Array.isArray(bookSourceRaw.blocks)) {
      pushErr('PROD_BOOK_SOURCE_BLOCKS_INVALID', 'content/book-source.json.blocks должен быть массивом.', 'content/book-source.json');
    } else {
      for (let i = 0; i < bookSourceRaw.blocks.length; i++) {
        const blk = bookSourceRaw.blocks[i];
        const blkPath = `content/book-source.json#blocks[${i}]`;
        if (!isRecord(blk)) {
          pushErr('PROD_BLOCK_INVALID', 'Элемент blocks[] должен быть объектом.', blkPath);
          continue;
        }
        const nodeId = typeof blk.node_id === 'string' ? blk.node_id : '';
        if (!nodeId) {
          pushErr('PROD_BLOCK_MISSING_ID', 'У блока отсутствует node_id.', blkPath);
          continue;
        }
        if (blockNodeIds.has(nodeId)) {
          pushErr('PROD_DUPLICATE_NODE_ID', `Дубликат node_id "${nodeId}" в content/book-source.json.`, blkPath);
        }
        blockNodeIds.add(nodeId);
        if (typeof blk.page_index === 'number' && Number.isInteger(blk.page_index)) {
          blockPageMap.set(nodeId, blk.page_index);
        }
        if (typeof blk.reading_order === 'number' && Number.isInteger(blk.reading_order)) {
          if (blk.reading_order <= prevReadingOrder) {
            pushErr(
              'PROD_READING_ORDER_NOT_MONOTONIC',
              `reading_order блока "${nodeId}" (${blk.reading_order}) не строго возрастает (предыдущий: ${prevReadingOrder}).`,
              blkPath,
            );
          }
          prevReadingOrder = blk.reading_order;
        }
        if (typeof blk.parent_node_id === 'string' && blk.parent_node_id.length > 0) {
          parentRefs.push({ nodeId, parentId: blk.parent_node_id, path: blkPath });
        }

        if (typeof blk.raw_text !== 'string') {
          pushErr('PROD_BLOCK_RAW_TEXT_MISSING', `У блока "${nodeId}" отсутствует строковый raw_text.`, blkPath);
        } else if (blk.raw_text_hash !== undefined) {
          if (typeof blk.raw_text_hash !== 'string' || !SHA256_HEX_RE.test(blk.raw_text_hash)) {
            pushErr('PROD_RAW_TEXT_HASH_INVALID', `raw_text_hash блока "${nodeId}" должен быть 64-hex SHA-256.`, blkPath);
          } else if (blk.raw_text_hash !== computeFullQuoteHash(blk.raw_text)) {
            pushErr('PROD_RAW_TEXT_HASH_MISMATCH', `raw_text_hash не совпадает с SHA-256(UTF-8 raw_text) для "${nodeId}".`, blkPath);
          }
        }

        if (isRecord(blk.figure_summary)) {
          if (typeof blk.figure_summary.asset_path === 'string' && blk.figure_summary.asset_path.length > 0) {
            if (!byPath.has(blk.figure_summary.asset_path)) {
              pushErr(
                'PROD_FIGURE_ASSET_MISSING',
                `Блок "${nodeId}" ссылается на отсутствующий в архиве файл "${blk.figure_summary.asset_path}".`,
                blkPath,
              );
            }
          }
          if (typeof blk.figure_summary.caption_node_id === 'string' && blk.figure_summary.caption_node_id.length > 0) {
            captionRefs.push({
              nodeId,
              captionNodeId: blk.figure_summary.caption_node_id,
              path: blkPath,
            });
          }
        }

        // Validate StatusEnvelope (D-05, A2, A3)
        const statusIssues = validateStatusEnvelope(blk.status);
        for (const si of statusIssues) {
          pushErr(`PROD_${si.code}`, `${nodeId}: ${si.message}`, blkPath);
        }

        // Validate production anchors & 64-hex exact UTF-8 SHA-256 quote_hash
        if (!Array.isArray(blk.anchors)) {
          pushErr('PROD_BLOCK_ANCHORS_INVALID', `У блока "${nodeId}" отсутствует массив anchors.`, blkPath);
          continue;
        }
        for (let aIdx = 0; aIdx < blk.anchors.length; aIdx++) {
          const anchor = blk.anchors[aIdx];
          const aPath = `${blkPath}.anchors[${aIdx}]`;
          if (!isRecord(anchor)) {
            pushErr('PROD_ANCHOR_INVALID', 'Якорь должен быть объектом.', aPath);
            continue;
          }
          if (anchor.kind === 'region') {
            if (anchor.coordinate_space !== 'display_normalized_top_left') {
              pushErr('PROD_ANCHOR_COORD_SPACE', `Недопустимый coordinate_space: "${String(anchor.coordinate_space)}".`, aPath);
            }
            const bbox = anchor.bbox;
            if (
              !Array.isArray(bbox) ||
              bbox.length !== 4 ||
              !bbox.every((v) => typeof v === 'number' && Number.isFinite(v))
            ) {
              pushErr('PROD_ANCHOR_BBOX_INVALID', 'Некорректный bbox в region anchor.', aPath);
            } else {
              const [x0, y0, x1, y1] = bbox as number[];
              if (x0 < 0 || y0 < 0 || x1 > 1 || y1 > 1 || x1 <= x0 || y1 <= y0) {
                pushErr('PROD_ANCHOR_BBOX_RANGE', `bbox [${x0}, ${y0}, ${x1}, ${y1}] вне [0,1] или инвертирован.`, aPath);
              }
            }
          } else if (anchor.kind === 'text') {
            const qh = anchor.quote_hash;
            if (typeof qh !== 'string' || !SHA256_HEX_RE.test(qh)) {
              pushErr(
                'PROD_QUOTE_HASH_LENGTH',
                `text anchor quote_hash должен быть полным 64-hex SHA-256 (получено ${typeof qh === 'string' ? qh.length : 0} симв., D-04).`,
                aPath,
              );
            } else if (typeof blk.raw_text === 'string') {
              const cs = typeof anchor.char_start === 'number' ? anchor.char_start : -1;
              const ce = typeof anchor.char_end === 'number' ? anchor.char_end : -1;
              if (!Number.isInteger(cs) || !Number.isInteger(ce) || cs < 0 || ce <= cs || ce > blk.raw_text.length) {
                pushErr('PROD_TEXT_ANCHOR_RANGE', `Некорректный диапазон [${cs}, ${ce}] для блока длиной ${blk.raw_text.length}.`, aPath);
              } else {
                const expectedHash = computeFullQuoteHash(blk.raw_text.slice(cs, ce));
                if (qh !== expectedHash) {
                  pushErr('PROD_QUOTE_HASH_MISMATCH', `quote_hash не совпадает с точным SHA-256(UTF-8 raw_text) для "${nodeId}".`, aPath);
                }
              }
            }
          }
        }
      }
      for (const ref of parentRefs) {
        if (!blockNodeIds.has(ref.parentId)) {
          pushErr(
            'PROD_DANGLING_PARENT_NODE_ID',
            `Блок "${ref.nodeId}" ссылается на несуществующий parent_node_id "${ref.parentId}".`,
            ref.path,
          );
        }
      }
      for (const ref of captionRefs) {
        if (!blockNodeIds.has(ref.captionNodeId)) {
          pushErr(
            'PROD_DANGLING_CAPTION_NODE_ID',
            `Иллюстрация "${ref.nodeId}" ссылается на несуществующий caption_node_id "${ref.captionNodeId}".`,
            ref.path,
          );
        }
      }
    }
  } else if (bookSourceRaw !== undefined) {
    pushErr('PROD_BOOK_SOURCE_TYPE', 'content/book-source.json должен быть объектом.', 'content/book-source.json');
  }

  // Validate nodes.json figure asset_path references exist in archive
  if (Array.isArray(nodesRaw)) {
    for (let i = 0; i < nodesRaw.length; i++) {
      const node = nodesRaw[i];
      if (!isRecord(node)) continue;
      if (typeof node.asset_path === 'string' && node.asset_path.length > 0 && !byPath.has(node.asset_path)) {
        pushErr(
          'PROD_NODE_ASSET_MISSING',
          `Узел "${String(node.node_id ?? i)}" в nodes.json ссылается на отсутствующий файл "${node.asset_path}".`,
          `nodes.json#[${i}]`,
        );
      }
    }
  }

  // Validate navigation/page-map.json
  if (isRecord(pageMapRaw)) {
    if (metaBookId && typeof pageMapRaw.book_id === 'string' && pageMapRaw.book_id !== metaBookId) {
      pushErr('PROD_BOOK_ID_MISMATCH', 'book_id в navigation/page-map.json и package-meta.json не совпадают.', 'navigation/page-map.json');
    }
    const pageCount = typeof pageMapRaw.page_count === 'number' ? pageMapRaw.page_count : -1;
    if (!Number.isInteger(pageCount) || pageCount < 1) {
      pushErr('PROD_PAGE_MAP_COUNT', 'navigation/page-map.json.page_count должен быть положительным целым.', 'navigation/page-map.json');
    } else if (!Array.isArray(pageMapRaw.pages) || pageMapRaw.pages.length !== pageCount) {
      pushErr(
        'PROD_PAGE_MAP_LENGTH',
        `navigation/page-map.json должен содержать ровно ${pageCount} записей pages[].`,
        'navigation/page-map.json',
      );
    } else {
      const mappedNodeIds = new Set<string>();
      for (let i = 0; i < pageMapRaw.pages.length; i++) {
        const entry = pageMapRaw.pages[i];
        const pPath = `navigation/page-map.json#pages[${i}]`;
        if (!isRecord(entry) || entry.page_index !== i) {
          pushErr('PROD_PAGE_MAP_INDEX', `Нарушен непрерывный порядок page_index (ожидалось ${i}).`, pPath);
          continue;
        }
        if (entry.coordinate_space !== 'display_normalized_top_left') {
          pushErr('PROD_PAGE_MAP_COORD_SPACE', `Недопустимый coordinate_space: "${String(entry.coordinate_space)}".`, pPath);
        }
        if (!Array.isArray(entry.node_ids)) {
          pushErr('PROD_PAGE_MAP_NODES_INVALID', 'pages[].node_ids должен быть массивом.', pPath);
          continue;
        }
        for (const nid of entry.node_ids) {
          if (typeof nid !== 'string' || !blockNodeIds.has(nid)) {
            pushErr('PROD_PAGE_MAP_DANGLING_NODE', `page-map ссылается на несуществующий node_id "${String(nid)}".`, pPath);
          } else {
            mappedNodeIds.add(nid);
            const expectedPage = blockPageMap.get(nid);
            if (expectedPage !== undefined && expectedPage !== i) {
              pushErr('PROD_PAGE_MAP_WRONG_PAGE', `Узел "${nid}" указан на странице ${i}, но принадлежит странице ${expectedPage}.`, pPath);
            }
          }
        }
      }
      for (const nid of blockNodeIds) {
        if (!mappedNodeIds.has(nid)) {
          pushErr('PROD_PAGE_MAP_UNMAPPED_NODE', `Узел "${nid}" отсутствует в navigation/page-map.json.`, 'navigation/page-map.json');
        }
      }
    }
  } else if (pageMapRaw !== undefined) {
    pushErr('PROD_PAGE_MAP_TYPE', 'navigation/page-map.json должен быть объектом.', 'navigation/page-map.json');
  }

  // Validate passport/metadata.json
  if (isRecord(passportRaw)) {
    if (metaBookId && typeof passportRaw.book_id === 'string' && passportRaw.book_id !== metaBookId) {
      pushErr('PROD_BOOK_ID_MISMATCH', 'book_id в passport/metadata.json и package-meta.json не совпадают.', 'passport/metadata.json');
    }
    if (!isRecord(passportRaw.bibliography)) {
      pushErr('PROD_PASSPORT_BIBLIOGRAPHY', 'В passport/metadata.json отсутствует объект bibliography.', 'passport/metadata.json');
    } else if (
      passportRaw.bibliography.subtitle !== undefined &&
      passportRaw.bibliography.subtitle !== null &&
      typeof passportRaw.bibliography.subtitle !== 'string'
    ) {
      pushErr(
        'PROD_PASSPORT_SUBTITLE_INVALID',
        'passport.bibliography.subtitle должен быть строкой или null.',
        'passport/metadata.json',
      );
    }
    if (!isRecord(passportRaw.classification)) {
      pushErr('PROD_PASSPORT_CLASSIFICATION', 'В passport/metadata.json отсутствует объект classification.', 'passport/metadata.json');
    } else {
      for (const key of ['publication_types', 'subject_domains', 'topics', 'bibliographic_classifications']) {
        const value = passportRaw.classification[key];
        if (!Array.isArray(value)) {
          pushErr('PROD_PASSPORT_CLASS_LEVEL', `passport.classification.${key} должен быть массивом.`, 'passport/metadata.json');
        } else if (key !== 'bibliographic_classifications' && value.some((item) => typeof item !== 'string')) {
          pushErr(
            'PROD_PASSPORT_CLASS_ITEM_INVALID',
            `Все элементы passport.classification.${key} должны быть строками.`,
            'passport/metadata.json',
          );
        }
      }
    }
    if (isRecord(passportRaw.cover) && passportRaw.cover.origin === 'ORIGINAL_COVER') {
      const coverPath = passportRaw.cover.asset_path;
      if (typeof coverPath !== 'string' || !byPath.has(coverPath)) {
        pushErr(
          'PROD_COVER_ASSET_MISSING',
          `passport.cover (ORIGINAL_COVER) ссылается на отсутствующий файл "${String(coverPath)}".`,
          'passport/metadata.json',
        );
      }
    }
    if (typeof passportRaw.reconstruction_disclaimer !== 'string' || passportRaw.reconstruction_disclaimer.trim().length === 0) {
      pushErr('PROD_PASSPORT_DISCLAIMER', 'В passport/metadata.json отсутствует reconstruction_disclaimer.', 'passport/metadata.json');
    }
    if (expectedPdfSha && passportRaw.source_pdf_sha256 !== expectedPdfSha) {
      pushErr('PROD_PASSPORT_SHA_MISMATCH', 'source_pdf_sha256 в passport/metadata.json не совпадает с package-meta.json.', 'passport/metadata.json');
    }
  } else if (passportRaw !== undefined) {
    pushErr('PROD_PASSPORT_TYPE', 'passport/metadata.json должен быть объектом.', 'passport/metadata.json');
  }

  // Validate provenance/sources.json
  if (isRecord(sourcesRaw)) {
    if (metaBookId && typeof sourcesRaw.book_id === 'string' && sourcesRaw.book_id !== metaBookId) {
      pushErr('PROD_BOOK_ID_MISMATCH', 'book_id в provenance/sources.json и package-meta.json не совпадают.', 'provenance/sources.json');
    }
    if (!Array.isArray(sourcesRaw.sources) || sourcesRaw.sources.length === 0) {
      pushErr('PROD_SOURCES_EMPTY', 'provenance/sources.json.sources должен содержать хотя бы primary_original.', 'provenance/sources.json');
    } else {
      const primary = sourcesRaw.sources.find((s) => isRecord(s) && s.role === 'primary_original');
      if (!primary || !isRecord(primary)) {
        pushErr('PROD_SOURCES_NO_PRIMARY', 'В provenance/sources.json отсутствует запись role="primary_original".', 'provenance/sources.json');
      } else {
        if (primary.included_in_archive !== true || primary.archive_path !== 'source.pdf') {
          pushErr('PROD_SOURCES_PRIMARY_NOT_INCLUDED', 'primary_original обязан ссылаться на включённый source.pdf (A1).', 'provenance/sources.json');
        }
        if (expectedPdfSha && primary.sha256 !== expectedPdfSha) {
          pushErr('PROD_SOURCES_SHA_MISMATCH', 'SHA-256 primary_original в provenance/sources.json не совпадает с source.pdf.', 'provenance/sources.json');
        }
        if (sourcePdfBuf && primary.size_bytes !== sourcePdfBuf.length) {
          pushErr('PROD_SOURCES_SIZE_MISMATCH', 'size_bytes primary_original в provenance/sources.json не совпадает с размером source.pdf.', 'provenance/sources.json');
        }
      }
    }
  } else if (sourcesRaw !== undefined) {
    pushErr('PROD_SOURCES_TYPE', 'provenance/sources.json должен быть объектом.', 'provenance/sources.json');
  }

  // Validate reports/readiness-report.json (A6: 7 independent metric groups, no single overall %)
  if (isRecord(readinessRaw)) {
    if (metaBookId && typeof readinessRaw.book_id === 'string' && readinessRaw.book_id !== metaBookId) {
      pushErr('PROD_BOOK_ID_MISMATCH', 'book_id в reports/readiness-report.json и package-meta.json не совпадают.', 'reports/readiness-report.json');
    }
    for (const forbiddenKey of FORBIDDEN_SINGLE_PERCENT_KEYS) {
      if (forbiddenKey in readinessRaw) {
        pushErr(
          'PROD_READINESS_SINGLE_PERCENT',
          `Запрещено единое сводное поле "${forbiddenKey}" в readiness-report.json (A6).`,
          'reports/readiness-report.json',
        );
      }
    }
    if (!isRecord(readinessRaw.metrics)) {
      pushErr('PROD_READINESS_METRICS_MISSING', 'В readiness-report.json отсутствует объект metrics.', 'reports/readiness-report.json');
    } else {
      for (const group of REQUIRED_READINESS_METRIC_GROUPS) {
        if (!isRecord(readinessRaw.metrics[group])) {
          pushErr(
            'PROD_READINESS_GROUP_MISSING',
            `В readiness-report.metrics отсутствует группа "${group}" (A6).`,
            'reports/readiness-report.json',
          );
        }
      }
      for (const forbiddenKey of FORBIDDEN_SINGLE_PERCENT_KEYS) {
        if (forbiddenKey in readinessRaw.metrics) {
          pushErr(
            'PROD_READINESS_SINGLE_PERCENT',
            `Запрещено единое сводное поле metrics.${forbiddenKey} в readiness-report.json (A6).`,
            'reports/readiness-report.json',
          );
        }
      }
    }
    if (expectedPdfSha && readinessRaw.source_pdf_sha256 !== expectedPdfSha) {
      pushErr('PROD_READINESS_SHA_MISMATCH', 'source_pdf_sha256 в readiness-report.json не совпадает с package-meta.json.', 'reports/readiness-report.json');
    }
  } else if (readinessRaw !== undefined) {
    pushErr('PROD_READINESS_TYPE', 'reports/readiness-report.json должен быть объектом.', 'reports/readiness-report.json');
  }

  return {
    valid: !issues.some((i) => i.severity === 'error'),
    issues,
    package_kind: 'production',
    package_variant: packageVariant,
    completeness_tier: completenessTier,
    production_readiness: productionReadiness,
  };
}
