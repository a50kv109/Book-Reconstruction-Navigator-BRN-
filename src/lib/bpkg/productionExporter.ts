import type { ExtractionDocument } from '../../types/extraction';
import type { ReaderBlock, ReaderDocument } from '../../types/dualRepresentation';
import { computeFullQuoteHash } from '../extraction/anchorService';
import {
  PRODUCTION_CONTRACT_VERSION,
  createDefaultStatusEnvelope,
  type BibliographicClassificationEntry,
  type BookSourceBlock,
  type BookSourceDocument,
  type CompletenessTier,
  type PageMapDocument,
  type PageMapEntry,
  type PackageVariant,
  type PassportMetadataDocument,
  type ProcessingState,
  type ProductionAnchor,
  type ProductionPackageMeta,
  type ProductionReadiness,
  type ProvenanceSourcesDocument,
  type ReadinessReportDocument,
} from './productionTypes';

export const PRODUCTION_REQUIRED_FILES = [
  'package-meta.json',
  'content/book-source.json',
  'navigation/page-map.json',
  'passport/metadata.json',
  'provenance/sources.json',
  'reports/readiness-report.json',
] as const;

export const DEFAULT_RECONSTRUCTION_DISCLAIMER =
  'Цифровое представление сформировано автоматически из оригинального PDF без участия человека-рецензента. ' +
  'Автоматические проверки геометрии и классификации не являются подтверждением достоверности. ' +
  'Единственным первичным источником истины остаётся встроенный файл source.pdf.';

export interface ProductionPassportOverrides {
  publisher?: string | null;
  year?: number | null;
  edition?: string | null;
  isbn?: string | null;
  publication_types?: string[];
  subject_domains?: string[];
  topics?: string[];
  bibliographic_classifications?: BibliographicClassificationEntry[];
}

export interface BuildProductionLiteInput {
  extraction: ExtractionDocument;
  readerDoc: ReaderDocument;
  sourcePdfSha256: string;
  sourcePdfSizeBytes: number;
  createdAt: string;
  packageVariant: PackageVariant;
  completenessTier: CompletenessTier;
  packageRevision: number;
  searchDbIncluded: boolean;
  producerVersion: string;
  productionReadinessOverride?: ProductionReadiness;
  passportOverrides?: ProductionPassportOverrides;
}

export interface ProductionLiteArtifacts {
  meta: ProductionPackageMeta;
  bookSource: BookSourceDocument;
  pageMap: PageMapDocument;
  passport: PassportMetadataDocument;
  sources: ProvenanceSourcesDocument;
  readinessReport: ReadinessReportDocument;
  jsonFiles: Array<{ path: (typeof PRODUCTION_REQUIRED_FILES)[number]; data: Buffer }>;
}

function sanitizeNodeId(raw: string): string {
  return raw.replace(/[^A-Za-z0-9._:-]/g, '_').slice(0, 128) || 'node_0';
}

function resolveBlockRawText(block: ReaderBlock): string {
  if (block.kind === 'figure') {
    return block.caption ?? '';
  }
  if (block.kind === 'table' || block.kind === 'formula') {
    return block.raw_text;
  }
  return block.text;
}

function resolveBlockLanguage(
  block: ReaderBlock,
  extraction: ExtractionDocument,
  fallbackLanguage: string,
): string {
  const firstSrcId = block.source_block_ids[0];
  const page = extraction.pages[block.page_index];
  if (page && firstSrcId) {
    const found = page.text_blocks.find((tb) => tb.block_id === firstSrcId);
    const code = found?.language?.code?.trim();
    if (code) return code;
  }
  return fallbackLanguage || 'und';
}

function toProductionAnchors(block: ReaderBlock, rawText: string): ProductionAnchor[] {
  const printedLabel = block.printed_page_label ?? null;
  const anchors: ProductionAnchor[] = [
    {
      kind: 'page',
      page_index: block.page_index,
      printed_page_label: printedLabel,
      segment_index: 0,
    },
    {
      kind: 'region',
      page_index: block.page_index,
      printed_page_label: printedLabel,
      coordinate_space: 'display_normalized_top_left',
      bbox: block.anchor.normalized_bbox,
      segment_index: 0,
    },
  ];

  // D-04 (Q1 Option A): full 64-hex SHA-256 of exact raw_text UTF-8 bytes without trimming/normalization
  if (block.kind !== 'figure' && rawText.length > 0) {
    anchors.push({
      kind: 'text',
      page_index: block.page_index,
      printed_page_label: printedLabel,
      source_block_id: block.source_block_ids[0] ?? sanitizeNodeId(block.node_id),
      char_start: 0,
      char_end: rawText.length,
      quote_hash: computeFullQuoteHash(rawText),
      quote_hash_algorithm: 'sha256_exact_utf8',
      segment_index: 0,
    });
  }

  return anchors;
}

function countTocEntries(entries: ReaderDocument['toc']): number {
  return entries.reduce((sum, entry) => sum + 1 + countTocEntries(entry.children), 0);
}

/**
 * Pure Stage 1 builder for the `production_lite + minimal` Production BookPackage layer.
 * - Preserves full text without 320-char truncation (`never_truncate`)
 * - Uses full 64-hex SHA-256 exact UTF-8 quote hashes (`D-04`, `Q1` Option A)
 * - Keeps `human_verification.status === 'not_reviewed'` for all automated blocks (`D-05`, `Q3` Option A)
 * - Does not emit Stage 2 structures (`tables.json`, `formulas.json`, extra crops, `assets/catalog.json`, `id-aliases.json`)
 */
export function buildProductionLiteLayer(input: BuildProductionLiteInput): ProductionLiteArtifacts {
  const {
    extraction,
    readerDoc,
    sourcePdfSha256,
    sourcePdfSizeBytes,
    createdAt,
    packageVariant,
    completenessTier,
    packageRevision,
    searchDbIncluded,
    producerVersion,
    productionReadinessOverride,
    passportOverrides,
  } = input;

  const detectedLanguages = extraction.summary.detected_languages.filter((l) => l && l !== 'und');
  const primaryLanguage = detectedLanguages[0] ?? 'und';
  const languageList = detectedLanguages.length > 0 ? detectedLanguages : ['und'];

  const pageCount = Math.max(1, extraction.page_count);
  const pageNodeIds = new Map<number, string[]>();
  for (let i = 0; i < pageCount; i++) {
    pageNodeIds.set(i, []);
  }

  // Track heading stack to populate parent_node_id deterministically
  const headingStack: Array<{ level: 1 | 2 | 3; nodeId: string }> = [];
  const seenNodeIds = new Set<string>();
  const bookSourceBlocks: BookSourceBlock[] = [];

  let totalAnchors = 0;
  let passedAnchors = 0;
  let failedAnchors = 0;
  let notCheckedAnchors = 0;
  let blocksWithEncodingWarning = 0;
  let headingsCount = 0;
  let paragraphsCount = 0;
  let tablesCount = 0;
  let formulasCount = 0;
  let figuresCount = 0;

  for (const block of readerDoc.blocks) {
    const nodeId = sanitizeNodeId(block.node_id);
    if (seenNodeIds.has(nodeId)) continue;
    seenNodeIds.add(nodeId);

    let parentNodeId: string | null = null;
    let headingLevel: 1 | 2 | 3 | null = null;

    if (block.kind === 'heading') {
      headingLevel = block.level;
      while (headingStack.length > 0 && headingStack[headingStack.length - 1].level >= block.level) {
        headingStack.pop();
      }
      parentNodeId = headingStack.length > 0 ? headingStack[headingStack.length - 1].nodeId : null;
      headingStack.push({ level: block.level, nodeId });
      headingsCount++;
    } else {
      parentNodeId = headingStack.length > 0 ? headingStack[headingStack.length - 1].nodeId : null;
      if (block.kind === 'table') tablesCount++;
      else if (block.kind === 'formula') formulasCount++;
      else if (block.kind === 'figure') figuresCount++;
      else paragraphsCount++;
    }

    const pageSummary = readerDoc.pages[block.page_index];
    const pageCoverageClass = pageSummary?.coverage?.classification ?? 'unknown';
    const processingState: ProcessingState =
      pageCoverageClass === 'scanned_page' || pageCoverageClass === 'corrupted_text_layer'
        ? 'ocr_required'
        : 'processed';

    const rawText = resolveBlockRawText(block);
    const normalizedText = block.normalized_text ?? null;
    const normalizedTextSha256 =
      normalizedText !== null ? computeFullQuoteHash(normalizedText) : null;

    const anchors = toProductionAnchors(block, rawText);
    totalAnchors += anchors.length;
    if (block.anchor.anchor_check === 'passed') passedAnchors += anchors.length;
    else if (block.anchor.anchor_check === 'failed') failedAnchors += anchors.length;
    else notCheckedAnchors += anchors.length;

    if (block.has_encoding_warning) blocksWithEncodingWarning++;

    const statusNotes: string[] = [];
    if (block.encoding_warning_note) statusNotes.push(block.encoding_warning_note);
    if (processingState === 'ocr_required') {
      statusNotes.push(`Страница требует OCR (${pageCoverageClass}); OCR в BRN ещё не выполнялся.`);
    }

    // Q3 Option A: NEVER map legacy M0.2 verification_status='verified' into human_verification.status='confirmed'.
    const status = createDefaultStatusEnvelope({
      processingState,
      geometryCheck: block.anchor.anchor_check,
      encodingWarning: block.has_encoding_warning,
      classificationSource: block.kind === 'figure' ? 'rule_based' : 'heuristic',
      notes: statusNotes,
    });

    const sourceBlock: BookSourceBlock = {
      node_id: nodeId,
      kind: block.kind,
      reading_order: block.reading_order,
      page_index: block.page_index,
      printed_page_label: block.printed_page_label ?? null,
      parent_node_id: parentNodeId,
      heading_level: headingLevel,
      role_tag: block.role_tag ?? null,
      language: resolveBlockLanguage(block, extraction, primaryLanguage),
      raw_text: rawText,
      normalized_text: normalizedText,
      normalized_text_sha256: normalizedTextSha256,
      source_block_ids: [...block.source_block_ids],
      anchors,
      status,
    };

    if (block.kind === 'table') {
      sourceBlock.table_summary = {
        headers: [...block.headers],
        row_count: block.rows.length,
      };
    } else if (block.kind === 'formula') {
      sourceBlock.formula_summary = {
        latex_hint: block.latex_hint ?? null,
      };
    } else if (block.kind === 'figure') {
      sourceBlock.figure_summary = {
        asset_path: block.asset_path ?? null,
        caption: block.caption ?? null,
        width: block.width,
        height: block.height,
      };
    }

    bookSourceBlocks.push(sourceBlock);
    const list = pageNodeIds.get(block.page_index) ?? [];
    list.push(nodeId);
    pageNodeIds.set(block.page_index, list);
  }

  // Build navigation/page-map.json for ALL pages 0..pageCount-1
  const pageMapEntries: PageMapEntry[] = [];
  let pagesWithTextLayer = 0;
  let pagesWithoutTextLayer = 0;
  let digitalTextPages = 0;
  let scannedPages = 0;
  let corruptedTextLayerPages = 0;
  let mixedPages = 0;
  let unknownPages = 0;
  let pagesWithEncodingWarning = 0;

  for (let i = 0; i < pageCount; i++) {
    const extPage = extraction.pages[i];
    const readerPage = readerDoc.pages[i];
    const hasTextLayer = extPage?.has_text_layer ?? false;
    if (hasTextLayer) pagesWithTextLayer++;
    else pagesWithoutTextLayer++;

    const coverageClass = readerPage?.coverage?.classification ?? (hasTextLayer ? 'digital_text' : 'unknown');
    const recommendedAction = readerPage?.coverage?.recommended_action ?? (hasTextLayer ? 'use_native' : 'review');

    if (coverageClass === 'digital_text') digitalTextPages++;
    else if (coverageClass === 'scanned_page') scannedPages++;
    else if (coverageClass === 'corrupted_text_layer') corruptedTextLayerPages++;
    else if (coverageClass === 'mixed_page') mixedPages++;
    else unknownPages++;

    const hasEncodingWarning = readerPage?.has_encoding_warning ?? false;
    if (hasEncodingWarning) pagesWithEncodingWarning++;

    pageMapEntries.push({
      page_index: i,
      printed_page_label: readerPage?.printed_page_label ?? null,
      width_pt: readerPage?.page_width ?? extPage?.page_width ?? 0,
      height_pt: readerPage?.page_height ?? extPage?.page_height ?? 0,
      rotation_deg: readerPage?.rotation ?? extPage?.rotation ?? 0,
      media_box: readerPage?.media_box ?? extPage?.media_box ?? null,
      crop_box: readerPage?.crop_box ?? extPage?.crop_box ?? null,
      coordinate_space: 'display_normalized_top_left',
      coverage_class: coverageClass,
      recommended_action: recommendedAction,
      has_text_layer: hasTextLayer,
      has_encoding_warning: hasEncodingWarning,
      node_ids: pageNodeIds.get(i) ?? [],
    });
  }

  const ocrCandidatePages = scannedPages + corruptedTextLayerPages;
  const warnings: string[] = [];
  const errors: string[] = [];
  if (ocrCandidatePages > 0) {
    warnings.push(`Обнаружено ${ocrCandidatePages} стр., требующих OCR (OCR в BRN ещё не выполнялся).`);
  }
  if (readerDoc.toc_ambiguous_count > 0) {
    warnings.push(`В оглавлении обнаружено ${readerDoc.toc_ambiguous_count} неоднозначных записей.`);
  }
  if (blocksWithEncodingWarning > 0) {
    warnings.push(`В ${blocksWithEncodingWarning} блоках обнаружены предупреждения кодировки PDF.`);
  }
  if (failedAnchors > 0) {
    warnings.push(`Геометрическая проверка якорей выявила ${failedAnchors} якорей со статусом failed.`);
  }
  if (bookSourceBlocks.length === 0) {
    warnings.push('Из документа не извлечено ни одного структурного блока.');
  }

  const computedReadiness: ProductionReadiness =
    productionReadinessOverride ??
    (extraction.pages.length < pageCount || bookSourceBlocks.length === 0
      ? 'incomplete'
      : ocrCandidatePages > 0
        ? 'ocr_required'
        : 'ready');

  const capabilities = ['source_pdf', 'full_text', 'page_map', 'passport', 'provenance', 'readiness_report'];
  if (searchDbIncluded) capabilities.push('search_db');

  const meta: ProductionPackageMeta = {
    format_version: PRODUCTION_CONTRACT_VERSION,
    book_id: extraction.book_id,
    package_kind: 'production',
    package_variant: packageVariant,
    completeness_tier: completenessTier,
    production_readiness: computedReadiness,
    package_revision: Math.max(1, Math.floor(packageRevision)),
    created_at: createdAt,
    source_pdf_included: true,
    source_pdf_sha256: sourcePdfSha256,
    search_db_included: searchDbIncluded,
    relations_format: 'm02_array',
    quote_hash_policy: 'sha256_exact_utf8_64hex',
    human_verification_enum: [
      'not_reviewed',
      'confirmed',
      'reconstructed',
      'uncertain',
      'confirmed_lost',
      'rejected',
    ],
    capabilities,
    producer: {
      name: 'Book Reconstruction Navigator (BRN)',
      version: producerVersion,
      extraction_version: extraction.extraction_version,
    },
  };

  const bookSource: BookSourceDocument = {
    format_version: PRODUCTION_CONTRACT_VERSION,
    book_id: extraction.book_id,
    source_pdf_sha256: sourcePdfSha256,
    text_truncation_policy: 'never_truncate',
    quote_hash_policy: 'sha256_exact_utf8_64hex',
    blocks: bookSourceBlocks,
  };

  const pageMap: PageMapDocument = {
    format_version: PRODUCTION_CONTRACT_VERSION,
    book_id: extraction.book_id,
    page_count: pageCount,
    pages: pageMapEntries,
  };

  const passport: PassportMetadataDocument = {
    format_version: PRODUCTION_CONTRACT_VERSION,
    book_id: extraction.book_id,
    bibliography: {
      title: readerDoc.title?.trim() || extraction.source_file_name || null,
      authors: [...readerDoc.authors],
      publisher: passportOverrides?.publisher ?? null,
      year: passportOverrides?.year ?? null,
      edition: passportOverrides?.edition ?? null,
      isbn: passportOverrides?.isbn ?? null,
      language: primaryLanguage,
      languages: languageList,
    },
    classification: {
      publication_types: passportOverrides?.publication_types ? [...passportOverrides.publication_types] : [],
      subject_domains: passportOverrides?.subject_domains ? [...passportOverrides.subject_domains] : [],
      topics: passportOverrides?.topics ? [...passportOverrides.topics] : [],
      bibliographic_classifications: passportOverrides?.bibliographic_classifications
        ? [...passportOverrides.bibliographic_classifications]
        : [],
    },
    source_pdf_sha256: sourcePdfSha256,
    reconstruction_disclaimer: DEFAULT_RECONSTRUCTION_DISCLAIMER,
  };

  const sources: ProvenanceSourcesDocument = {
    format_version: PRODUCTION_CONTRACT_VERSION,
    book_id: extraction.book_id,
    sources: [
      {
        source_id: `src_${sourcePdfSha256.slice(0, 16)}`,
        role: 'primary_original',
        file_name: extraction.source_file_name,
        archive_path: 'source.pdf',
        included_in_archive: true,
        sha256: sourcePdfSha256,
        size_bytes: sourcePdfSizeBytes,
        page_count: pageCount,
      },
    ],
  };

  // A6: 7 independent metric groups, NO single weighted readiness percentage
  const readinessReport: ReadinessReportDocument = {
    format_version: PRODUCTION_CONTRACT_VERSION,
    book_id: extraction.book_id,
    source_pdf_sha256: sourcePdfSha256,
    generated_at: createdAt,
    production_readiness: computedReadiness,
    metrics: {
      source_integrity: {
        source_pdf_included: true,
        source_sha256_verified: sourcePdfSha256 === extraction.source_sha256,
        page_count: pageCount,
      },
      text_coverage: {
        pages_with_text_layer: pagesWithTextLayer,
        pages_without_text_layer: pagesWithoutTextLayer,
        digital_text_pages: digitalTextPages,
        scanned_pages: scannedPages,
        corrupted_text_layer_pages: corruptedTextLayerPages,
        mixed_pages: mixedPages,
        unknown_pages: unknownPages,
      },
      structural_extraction: {
        total_nodes: bookSourceBlocks.length,
        headings: headingsCount,
        paragraphs: paragraphsCount,
        tables: tablesCount,
        formulas: formulasCount,
        figures: figuresCount,
        toc_entries: countTocEntries(readerDoc.toc),
        toc_ambiguous_entries: readerDoc.toc_ambiguous_count,
      },
      anchor_geometry: {
        total_anchors: totalAnchors,
        passed: passedAnchors,
        failed: failedAnchors,
        not_checked: notCheckedAnchors,
      },
      encoding_quality: {
        blocks_with_encoding_warning: blocksWithEncodingWarning,
        pages_with_encoding_warning: pagesWithEncodingWarning,
        dehyphenation_edits: readerDoc.dehyphenation_edit_count ?? 0,
      },
      human_review: {
        not_reviewed: bookSourceBlocks.length,
        confirmed: 0,
        reconstructed: 0,
        uncertain: 0,
        confirmed_lost: 0,
        rejected: 0,
      },
      ocr_status: {
        ocr_engine_executed: false,
        ocr_candidate_pages: ocrCandidatePages,
      },
    },
    warnings,
    errors,
  };

  const jsonFiles: Array<{ path: (typeof PRODUCTION_REQUIRED_FILES)[number]; data: Buffer }> = [
    { path: 'package-meta.json', data: Buffer.from(JSON.stringify(meta, null, 2), 'utf8') },
    { path: 'content/book-source.json', data: Buffer.from(JSON.stringify(bookSource, null, 2), 'utf8') },
    { path: 'navigation/page-map.json', data: Buffer.from(JSON.stringify(pageMap, null, 2), 'utf8') },
    { path: 'passport/metadata.json', data: Buffer.from(JSON.stringify(passport, null, 2), 'utf8') },
    { path: 'provenance/sources.json', data: Buffer.from(JSON.stringify(sources, null, 2), 'utf8') },
    { path: 'reports/readiness-report.json', data: Buffer.from(JSON.stringify(readinessReport, null, 2), 'utf8') },
  ];

  return { meta, bookSource, pageMap, passport, sources, readinessReport, jsonFiles };
}
