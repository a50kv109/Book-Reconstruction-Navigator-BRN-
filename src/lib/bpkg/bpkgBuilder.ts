import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { ExtractionDocument } from '../../types/extraction.ts';
import type { BpkgBuildSummary, ReaderDocument } from '../../types/dualRepresentation.ts';
import { validateBookPackagePayload } from '../bookPackageValidator.ts';
import { toM02Toc } from '../reader/readerBuilder.ts';
import { buildSearchDatabaseBuffer } from './searchIndexBuilder.ts';
import { createSafeZipBuffer, type ZipEntryInput } from './safeZip.ts';
import { verifyBookPackageBuffer } from './bpkgReader.ts';
import { buildProductionLiteLayer, type ProductionPassportOverrides } from './productionExporter.ts';
import { validateProductionBookPackage } from './productionValidator.ts';
import {
  isSupportedProductionCombination,
  type CompletenessTier,
  type PackageKind,
  type PackageVariant,
  type ProductionReadiness,
} from './productionTypes.ts';

const BRN_PRODUCER_VERSION = '0.1.0-m1.5';

function sha256Hex(buf: Buffer): string {
  return createHash('sha256').update(buf).digest('hex');
}

function sanitizeNodeId(raw: string): string {
  return raw.replace(/[^A-Za-z0-9._:-]/g, '_').slice(0, 128) || 'node_0';
}

function buildDeterministicClassification(
  extraction: ExtractionDocument,
  readerDoc: ReaderDocument,
): Record<string, unknown> {
  const hasEquations = readerDoc.blocks.some((b) => b.kind === 'formula');
  const hasTables = readerDoc.blocks.some((b) => b.kind === 'table');
  const hasFigures = readerDoc.blocks.some((b) => b.kind === 'figure');
  const allText = readerDoc.blocks
    .slice(0, 80)
    .map((b) => (b.kind === 'heading' || b.kind === 'paragraph' || b.kind === 'numbered_item' || b.kind === 'list_item' || b.kind === 'caption' ? b.text : ''))
    .join(' ')
    .toLowerCase();

  const looksEducational =
    /учебн|пособи|задач|определени|раздел|упражнени|вопрос/i.test(allText) || hasEquations;

  const categories: Array<Record<string, unknown>> = [
    looksEducational
      ? {
          tag: 'educational',
          confidence: hasEquations ? 0.72 : 0.58,
          source: 'rule_based',
          rationale: 'Детерминированная эвристика M1.2: наличие разделов, определений, задач или формул (без внешнего AI).',
        }
      : {
          tag: 'reference',
          confidence: 0.45,
          source: 'rule_based',
          rationale: 'Базовая детерминированная категория по умолчанию до этапа семантической классификации M2.',
        },
  ];

  const uiProfile = new Set<string>(['reader_pdf', 'reader_reflow', 'toc', 'search', 'bookmarks']);
  if (hasFigures) uiProfile.add('figures_registry');
  if (hasTables) uiProfile.add('tables_registry');
  if (hasEquations) uiProfile.add('equations_registry');

  const uncertaintyFlags: string[] = [];
  if (readerDoc.toc_ambiguous_count > 0) uncertaintyFlags.push('toc_has_ambiguous_entries');
  if (readerDoc.encoding_warning_count > 0) uncertaintyFlags.push('pdf_encoding_warnings');
  uncertaintyFlags.push('semantic_review_pending_m2');

  return {
    book_id: extraction.book_id,
    categories,
    ui_profile: Array.from(uiProfile),
    uncertainty_flags: uncertaintyFlags,
  };
}

function buildM02NodesFromReader(readerDoc: ReaderDocument): Array<Record<string, unknown>> {
  const nodes: Array<Record<string, unknown>> = [];
  const seen = new Set<string>();

  for (const block of readerDoc.blocks) {
    const nodeId = sanitizeNodeId(block.node_id);
    if (seen.has(nodeId)) continue;
    seen.add(nodeId);

    const nodeType =
      block.kind === 'heading'
        ? 'section'
        : block.kind === 'formula'
          ? 'equation'
          : block.kind === 'table'
            ? 'table'
            : block.kind === 'figure'
              ? 'figure'
              : 'text_block';

    const pageAnchor: Record<string, unknown> = {
      anchor_type: 'page_anchor',
      page_index: block.page_index,
    };
    if (block.printed_page_label) {
      pageAnchor.printed_label = block.printed_page_label;
    }

    const regionAnchor: Record<string, unknown> = {
      anchor_type: 'region_anchor',
      page_index: block.page_index,
      bbox: block.anchor.normalized_bbox,
    };

    const anchors: Array<Record<string, unknown>> = [pageAnchor, regionAnchor];

    if (block.kind !== 'figure') {
      const rawText =
        block.kind === 'table'
          ? block.raw_text
          : block.kind === 'formula'
            ? block.raw_text
            : block.text;
      if (rawText.length > 0) {
        const quoteHash = createHash('sha256').update(rawText, 'utf8').digest('hex').slice(0, 32);
        anchors.push({
          anchor_type: 'text_anchor',
          page_index: block.page_index,
          block_id: block.source_block_ids[0] ?? nodeId,
          char_start: 0,
          char_end: rawText.length,
          quote_hash: quoteHash,
        });
      }
    }

    const node: Record<string, unknown> = {
      node_id: nodeId,
      type: nodeType,
      verification_status: block.verification_status,
      anchor_check: block.anchor.anchor_check,
      semantic_review: block.kind === 'figure' ? 'not_reviewed' : 'heuristic',
      anchors,
      metadata: {
        reader_kind: block.kind,
        source_block_ids: block.source_block_ids,
        has_encoding_warning: block.has_encoding_warning,
        classification_reason: block.classification_reason,
      },
    };

    if (block.kind === 'heading') {
      node.title = block.text.slice(0, 200);
      node.text_excerpt = block.text.slice(0, 320);
    } else if (block.kind === 'formula') {
      node.text_excerpt = block.raw_text.slice(0, 320);
      if (block.latex_hint) {
        (node.metadata as Record<string, unknown>).latex_hint = block.latex_hint;
      }
    } else if (block.kind === 'table') {
      node.text_excerpt = block.raw_text.slice(0, 320);
      (node.metadata as Record<string, unknown>).headers = block.headers;
      (node.metadata as Record<string, unknown>).row_count = block.rows.length;
    } else if (block.kind === 'figure') {
      if (block.asset_path) node.asset_path = block.asset_path;
      if (block.caption) node.caption = block.caption;
      (node.metadata as Record<string, unknown>).width = block.width;
      (node.metadata as Record<string, unknown>).height = block.height;
    } else {
      node.text_excerpt = block.text.slice(0, 320);
    }

    nodes.push(node);
  }

  return nodes;
}

export interface BuildBookPackageOptions {
  extraction: ExtractionDocument;
  readerDoc: ReaderDocument;
  sourcePdfBuffer: Buffer;
  assetsDir?: string;
  packageProfile?: 'compact' | 'full' | 'extended';
  /** Stage 1: set to 'production' to emit production_lite + minimal layer over M0.2. */
  packageKind?: PackageKind;
  packageVariant?: PackageVariant;
  completenessTier?: CompletenessTier;
  /** OD-03: search.db is optional in Production BookPackage (default true for BRN UI compatibility). */
  includeSearchDb?: boolean;
  /** OD-06: working packages are rejected as production by default. */
  allowWorking?: boolean;
  packageRevision?: number;
  productionReadinessOverride?: ProductionReadiness;
  passportOverrides?: ProductionPassportOverrides;
}

/**
 * Builds a complete, schema-validated, integrity-hashed `.bpkg` ZIP archive in memory.
 * - Preserves untouched `source.pdf` for profile `full` / `extended`
 * - Builds real SQLite FTS5 `search.db`
 * - Generates `package-integrity.json` with SHA-256 of EVERY file except itself
 * - Immediately re-opens and verifies the archive before returning
 */
export function buildBookPackageArchive(options: BuildBookPackageOptions): {
  archiveBuffer: Buffer;
  summary: BpkgBuildSummary;
} {
  const { extraction, readerDoc, sourcePdfBuffer, assetsDir } = options;
  const packageProfile = options.packageProfile ?? 'full';
  const isProduction = options.packageKind === 'production';
  const includeSearchDb = options.includeSearchDb ?? true;
  const allowWorking = Boolean(options.allowWorking);

  let packageVariant: PackageVariant | undefined;
  let completenessTier: CompletenessTier | undefined;
  if (isProduction) {
    packageVariant = options.packageVariant ?? 'production_lite';
    completenessTier = options.completenessTier ?? 'minimal';
    if (!isSupportedProductionCombination(packageVariant, completenessTier)) {
      throw new Error(
        `Неподдерживаемое сочетание package_variant="${packageVariant}" и completeness_tier="${completenessTier}" (SD-01, Q2).`,
      );
    }
    if (packageVariant === 'production_full') {
      throw new Error(
        'Комплектация production_full + full реализуется на Этапе 2. На Этапе 1 доступен production_lite + minimal.',
      );
    }
    if (packageProfile === 'compact') {
      throw new Error(
        'Production BookPackage обязан содержать неизменяемый source.pdf (A1). Профиль M0.2 "compact" не является производственным.',
      );
    }
    if (!sourcePdfBuffer || sourcePdfBuffer.length === 0) {
      throw new Error(
        'Для сборки Production BookPackage обязателен непустой исходный source.pdf (A1).',
      );
    }
  }

  const sourcePdfSha256 = sha256Hex(sourcePdfBuffer);

  if (sourcePdfSha256 !== extraction.source_sha256) {
    throw new Error(
      `SHA-256 исходного PDF (${sourcePdfSha256}) не совпадает с результатом извлечения (${extraction.source_sha256}).`,
    );
  }

  const createdAt = new Date().toISOString();
  const detectedLanguages = extraction.summary.detected_languages.filter((l) => l !== 'und');
  const primaryLanguage = detectedLanguages[0] ?? 'und';
  const manifest: Record<string, unknown> = {
    book_id: extraction.book_id,
    title: readerDoc.title || extraction.source_file_name,
    language: primaryLanguage,
    languages: detectedLanguages.length > 0 ? detectedLanguages : ['und'],
    schema_version: '1.0.0',
    min_runtime_version: '1.0.0',
    package_profile: packageProfile,
    source_pdf_sha256: sourcePdfSha256,
    created_at: createdAt,
    page_count: Math.max(1, extraction.page_count),
  };
  if (readerDoc.authors.length > 0) {
    manifest.authors = readerDoc.authors;
  }

  const classification = buildDeterministicClassification(extraction, readerDoc);
  const nodes = buildM02NodesFromReader(readerDoc);
  const toc = toM02Toc(readerDoc.toc);
  // Strictly NO fabricated semantic relations; root relations.json stays M0.2 array (D-06)
  const relations: Array<Record<string, unknown>> = [];

  let searchDbBuffer: Buffer | null = null;
  let searchDocsIndexed = 0;
  if (includeSearchDb) {
    const builtSearch = buildSearchDatabaseBuffer(readerDoc);
    searchDbBuffer = builtSearch.buffer;
    searchDocsIndexed = builtSearch.indexedCount;
  }

  // Collect all payload files BEFORE package-integrity.json
  const entries: ZipEntryInput[] = [
    { path: 'manifest.json', data: Buffer.from(JSON.stringify(manifest, null, 2), 'utf8') },
    { path: 'classification.json', data: Buffer.from(JSON.stringify(classification, null, 2), 'utf8') },
    { path: 'toc.json', data: Buffer.from(JSON.stringify(toc, null, 2), 'utf8') },
    { path: 'nodes.json', data: Buffer.from(JSON.stringify(nodes, null, 2), 'utf8') },
    { path: 'relations.json', data: Buffer.from(JSON.stringify(relations, null, 2), 'utf8') },
  ];
  if (searchDbBuffer) {
    entries.push({ path: 'search.db', data: searchDbBuffer, store: true });
  }

  // Stage 1: emit production_lite + minimal layer over M0.2
  let productionArtifacts: ReturnType<typeof buildProductionLiteLayer> | null = null;
  if (isProduction && packageVariant && completenessTier) {
    productionArtifacts = buildProductionLiteLayer({
      extraction,
      readerDoc,
      sourcePdfSha256,
      sourcePdfSizeBytes: sourcePdfBuffer.length,
      createdAt,
      packageVariant,
      completenessTier,
      packageRevision: options.packageRevision ?? 1,
      searchDbIncluded: Boolean(searchDbBuffer),
      producerVersion: BRN_PRODUCER_VERSION,
      productionReadinessOverride: options.productionReadinessOverride,
      passportOverrides: options.passportOverrides,
    });
    for (const pf of productionArtifacts.jsonFiles) {
      entries.push({ path: pf.path, data: pf.data });
    }
  }

  // Include extracted PNG assets if available
  let assetsCount = 0;
  if (assetsDir && fs.existsSync(assetsDir)) {
    const resolvedBase = path.resolve(assetsDir);
    const assetFiles = fs
      .readdirSync(resolvedBase)
      .filter((f) => /^page_\d{3,5}_img_\d+\.png$/.test(f))
      .sort();
    for (const fileName of assetFiles) {
      const fullPath = path.resolve(resolvedBase, fileName);
      if (!fullPath.startsWith(resolvedBase + path.sep)) continue;
      const buf = fs.readFileSync(fullPath);
      entries.push({ path: `assets/${fileName}`, data: buf, store: true });
      assetsCount++;
    }
  }

  const includeSourcePdf = packageProfile === 'full' || packageProfile === 'extended';
  if (includeSourcePdf) {
    entries.push({ path: 'source.pdf', data: sourcePdfBuffer, store: true });
  }

  // Compute package-integrity.json WITHOUT self-hashing (covers ALL files including Stage 1 production files)
  const filesMap: Record<string, { sha256: string; size_bytes: number }> = {};
  for (const entry of entries) {
    filesMap[entry.path] = {
      sha256: sha256Hex(entry.data),
      size_bytes: entry.data.length,
    };
  }
  const packageIntegrity = {
    algorithm: 'sha256' as const,
    files: filesMap,
  };

  // Validate M0.2 bundle BEFORE creating archive
  const validation = validateBookPackagePayload('bundle', {
    manifest,
    classification,
    toc,
    nodes,
    relations,
    'package-integrity': packageIntegrity,
  });

  if (!validation.valid) {
    const firstErr = validation.issues.find((i) => i.severity === 'error');
    throw new Error(
      `Пакет не прошёл валидацию M0.2 перед сборкой: ${firstErr?.code} — ${firstErr?.message}`,
    );
  }

  entries.push({
    path: 'package-integrity.json',
    data: Buffer.from(JSON.stringify(packageIntegrity, null, 2), 'utf8'),
  });

  // Validate Stage 1 production contract BEFORE zipping
  if (isProduction) {
    const preZipMap = new Map(entries.map((e) => [e.path, e.data]));
    const prodValidation = validateProductionBookPackage(preZipMap, { allowWorking });
    if (!prodValidation.valid) {
      const firstProdErr = prodValidation.issues.find((i) => i.severity === 'error');
      throw new Error(
        `Пакет не прошёл производственную валидацию перед сборкой: ${firstProdErr?.code} — ${firstProdErr?.message}`,
      );
    }
  }

  const archiveBuffer = createSafeZipBuffer(entries);
  const packageSha256 = sha256Hex(archiveBuffer);

  // Self-verify round-trip immediately
  const verifyResult = verifyBookPackageBuffer(archiveBuffer, undefined, { allowWorking });
  if (!verifyResult.valid) {
    const firstVerifyErr = verifyResult.issues.find((i) => i.severity === 'error');
    throw new Error(
      `Собранный архив .bpkg не прошёл повторную самопроверку: ${firstVerifyErr?.code ?? 'VERIFY_FAILED'} — ${firstVerifyErr?.message ?? 'неизвестная ошибка'}`,
    );
  }

  const summary: BpkgBuildSummary = {
    book_id: extraction.book_id,
    package_profile: packageProfile,
    file_name: `${extraction.book_id}.bpkg`,
    size_bytes: archiveBuffer.length,
    package_sha256: packageSha256,
    source_pdf_sha256: sourcePdfSha256,
    entry_count: entries.length,
    has_source_pdf: includeSourcePdf,
    has_search_db: Boolean(searchDbBuffer),
    search_docs_indexed: searchDocsIndexed,
    assets_count: assetsCount,
    nodes_count: nodes.length,
    toc_count: toc.length,
    relations_count: relations.length,
    created_at: createdAt,
    download_url: `/api/bpkg/download/${extraction.book_id}`,
    integrity_verified: verifyResult.integrity_passed && verifyResult.valid,
    schema_valid: verifyResult.schemas_valid,
    strict_schema_passed: verifyResult.strict_schemas_passed,
    warning_count: verifyResult.issues.filter((i) => i.severity === 'warning').length,
    error_count: verifyResult.issues.filter((i) => i.severity === 'error').length,
  };

  if (productionArtifacts) {
    summary.package_kind = 'production';
    summary.package_variant = productionArtifacts.meta.package_variant;
    summary.completeness_tier = productionArtifacts.meta.completeness_tier;
    summary.production_readiness = productionArtifacts.meta.production_readiness;
    summary.production_valid = verifyResult.production_valid;
    summary.production_issue_count = verifyResult.production_issue_count;
    summary.full_text_blocks_count = productionArtifacts.bookSource.blocks.length;
  }

  return { archiveBuffer, summary };
}
