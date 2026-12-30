import type { ExtractionDocument } from '../../types/extraction.ts';
import type { ReaderBlock, ReaderDocument } from '../../types/dualRepresentation.ts';
import { computeFullQuoteHash } from '../extraction/anchorService.ts';
import {
  PRODUCTION_CONTRACT_VERSION,
  createDefaultStatusEnvelope,
  type BibliographicClassificationEntry,
  type BookSourceBlock,
  type BookSourceDocument,
  type CompletenessTier,
  type CoverProvenance,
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
  type TextDiffKind,
  type TocNavigationEntry,
} from './productionTypes.ts';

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
  subtitle?: string | null;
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

const NUMBERED_FIGURE_CAPTION_RE = /^(?:рис\.?|рисунок|fig\.?|figure)\s*\d+/i;

/**
 * Conservatively identifies an original cover image on PDF page 0 only.
 * Never fabricates a cover or guesses across body pages.
 */
function detectOriginalCover(readerDoc: ReaderDocument): {
  cover: CoverProvenance;
  coverNodeId: string | null;
} {
  const candidates = readerDoc.blocks.filter((b): b is Extract<ReaderBlock, { kind: 'figure' }> => {
    if (b.kind !== 'figure' || b.page_index !== 0) return false;
    if (!b.asset_path || b.width < 200 || b.height < 200) return false;
    const [x0, y0, x1, y1] = b.anchor.normalized_bbox;
    const area = Math.max(0, x1 - x0) * Math.max(0, y1 - y0);
    if (area < 0.12) return false;
    if (b.caption && NUMBERED_FIGURE_CAPTION_RE.test(b.caption.trim())) return false;
    return true;
  });

  if (candidates.length === 0) {
    return {
      coverNodeId: null,
      cover: {
        origin: 'NO_COVER',
        has_original_pdf_cover: false,
        source_pdf_page: null,
        asset_path: null,
        bbox: null,
        width: null,
        height: null,
        aspect_ratio: null,
        affects_book_completeness: false,
        note: 'Оригинальное изображение обложки на первой странице source.pdf не обнаружено; сгенерированная обложка BRN не создавалась.',
      },
    };
  }

  candidates.sort((a, b) => {
    const areaA = (a.anchor.normalized_bbox[2] - a.anchor.normalized_bbox[0]) * (a.anchor.normalized_bbox[3] - a.anchor.normalized_bbox[1]);
    const areaB = (b.anchor.normalized_bbox[2] - b.anchor.normalized_bbox[0]) * (b.anchor.normalized_bbox[3] - b.anchor.normalized_bbox[1]);
    return areaB - areaA;
  });
  const best = candidates[0];
  const ratio = best.height > 0 ? Math.round((best.width / best.height) * 1000) / 1000 : null;
  return {
    coverNodeId: sanitizeNodeId(best.node_id),
    cover: {
      origin: 'ORIGINAL_COVER',
      has_original_pdf_cover: true,
      source_pdf_page: 0,
      asset_path: best.asset_path,
      bbox: [...best.anchor.normalized_bbox],
      width: best.width,
      height: best.height,
      aspect_ratio: ratio,
      affects_book_completeness: false,
      note: 'Изображение извлечено с титульной/обложечной страницы (page_index=0) встроенного source.pdf без художественной переработки.',
    },
  };
}

function findMatchingCaptionNodeId(
  figureBlock: Extract<ReaderBlock, { kind: 'figure' }>,
  pageBlocks: ReaderBlock[],
  isCover: boolean,
): string | null {
  const captionText = figureBlock.caption?.replace(/\s+/g, ' ').trim();
  if (captionText) {
    const figNumMatch = captionText.match(/^(?:рис\.?|рисунок|fig\.?|figure)\s*(\d+)/i);
    if (figNumMatch) {
      const figRe = new RegExp(`^(?:рис\\.?|рисунок|fig\\.?|figure)\\s*${figNumMatch[1]}(?:\\D|$)`, 'i');
      const matched = pageBlocks.find(
        (b) =>
          (b.kind === 'caption' || b.kind === 'paragraph') &&
          figRe.test(b.text.replace(/\s+/g, ' ').trim()),
      );
      if (matched) return sanitizeNodeId(matched.node_id);
    }
    const prefix = captionText.slice(0, 28).toLowerCase();
    const byPrefix = pageBlocks.find(
      (b) =>
        b.kind === 'caption' &&
        b.text.replace(/\s+/g, ' ').trim().toLowerCase().startsWith(prefix),
    );
    if (byPrefix) return sanitizeNodeId(byPrefix.node_id);
  }
  if (isCover) {
    const coverCaption = pageBlocks.find(
      (b) =>
        (b.kind === 'caption' || b.kind === 'paragraph') &&
        /(?:иллюстрация на обложке|обложка|cover artwork|cover illustration)/i.test(b.text),
    );
    if (coverCaption) return sanitizeNodeId(coverCaption.node_id);
  }
  return null;
}

function collectTocNavigation(
  entries: ReaderDocument['toc'],
  parentNodeId: string | null,
  navOut: TocNavigationEntry[],
  ambiguousTitlesOut: string[],
): void {
  for (const entry of entries) {
    const safeNodeId = entry.node_id ? sanitizeNodeId(entry.node_id) : sanitizeNodeId(entry.toc_id);
    const level: 1 | 2 | 3 = entry.level <= 1 ? 1 : entry.level === 2 ? 2 : 3;
    const isAmbiguous = entry.verification_status === 'ambiguous' || Boolean(entry.ambiguity_note);
    if (isAmbiguous) ambiguousTitlesOut.push(entry.title);
    navOut.push({
      node_id: safeNodeId,
      title: entry.title,
      level,
      page_index: entry.pdf_page_index ?? null,
      printed_page_label: entry.printed_page_label ?? null,
      parent_node_id: parentNodeId,
      ambiguous: isAmbiguous,
      sources: [...entry.sources],
    });
    if (entry.children.length > 0) {
      collectTocNavigation(entry.children, safeNodeId, navOut, ambiguousTitlesOut);
    }
  }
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

  const { cover: detectedCover, coverNodeId } = detectOriginalCover(readerDoc);
  const blocksByPage = new Map<number, ReaderBlock[]>();
  for (const b of readerDoc.blocks) {
    const list = blocksByPage.get(b.page_index) ?? [];
    list.push(b);
    blocksByPage.set(b.page_index, list);
  }

  // Track heading stack to populate parent_node_id deterministically
  const headingStack: Array<{ level: 1 | 2 | 3; nodeId: string }> = [];
  const seenNodeIds = new Set<string>();
  const bookSourceBlocks: BookSourceBlock[] = [];
  const encodingWarningNodeIds: string[] = [];
  const failedAnchorNodeIds: string[] = [];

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
    const rawTextHash = computeFullQuoteHash(rawText);
    const normalizedText = block.normalized_text ?? null;
    const normalizedTextSha256 =
      normalizedText !== null ? computeFullQuoteHash(normalizedText) : null;
    const textDiffKind: TextDiffKind =
      normalizedText === null
        ? 'none'
        : normalizedText === rawText
          ? 'identical'
          : 'whitespace_or_dehyphenation';
    const dehyphenationCount =
      'dehyphenation_count' in block && typeof block.dehyphenation_count === 'number'
        ? block.dehyphenation_count
        : 0;

    const anchors = toProductionAnchors(block, rawText);
    totalAnchors += anchors.length;
    if (block.anchor.anchor_check === 'passed') passedAnchors += anchors.length;
    else if (block.anchor.anchor_check === 'failed') {
      failedAnchors += anchors.length;
      failedAnchorNodeIds.push(nodeId);
    } else notCheckedAnchors += anchors.length;

    if (block.has_encoding_warning) {
      blocksWithEncodingWarning++;
      encodingWarningNodeIds.push(nodeId);
    }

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
      section_title: block.section_title ?? null,
      heading_level: headingLevel,
      role_tag: block.role_tag ?? null,
      language: resolveBlockLanguage(block, extraction, primaryLanguage),
      raw_text: rawText,
      raw_text_hash: rawTextHash,
      normalized_text: normalizedText,
      normalized_text_sha256: normalizedTextSha256,
      text_diff_kind: textDiffKind,
      dehyphenation_count: dehyphenationCount,
      source_block_ids: [...block.source_block_ids],
      anchors,
      status,
    };

    if (block.kind === 'table') {
      sourceBlock.table_summary = {
        headers: [...block.headers],
        row_count: block.rows.length,
        header_detected: block.headers.length >= 2,
        column_split_confidence: block.headers.length >= 2 ? 'delimited' : 'unparsed_lines',
      };
    } else if (block.kind === 'formula') {
      sourceBlock.formula_summary = {
        latex_hint: block.latex_hint ?? null,
        is_verified: false,
      };
    } else if (block.kind === 'figure') {
      const isCover = coverNodeId !== null && nodeId === coverNodeId;
      const captionNodeId = findMatchingCaptionNodeId(
        block,
        blocksByPage.get(block.page_index) ?? [],
        isCover,
      );
      sourceBlock.figure_summary = {
        asset_path: block.asset_path ?? null,
        caption: block.caption ?? null,
        caption_node_id: captionNodeId,
        is_cover: isCover,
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

  const ocrCandidatePageIndices: number[] = [];
  const encodingWarningPageIndices: number[] = [];

  for (let i = 0; i < pageCount; i++) {
    const extPage = extraction.pages[i];
    const readerPage = readerDoc.pages[i];
    const hasTextLayer = extPage?.has_text_layer ?? false;
    if (hasTextLayer) pagesWithTextLayer++;
    else pagesWithoutTextLayer++;

    const coverageClass = readerPage?.coverage?.classification ?? (hasTextLayer ? 'digital_text' : 'unknown');
    const recommendedAction = readerPage?.coverage?.recommended_action ?? (hasTextLayer ? 'use_native' : 'review');

    if (coverageClass === 'digital_text') digitalTextPages++;
    else if (coverageClass === 'scanned_page') {
      scannedPages++;
      ocrCandidatePageIndices.push(i);
    } else if (coverageClass === 'corrupted_text_layer') {
      corruptedTextLayerPages++;
      ocrCandidatePageIndices.push(i);
    } else if (coverageClass === 'mixed_page') mixedPages++;
    else unknownPages++;

    const hasEncodingWarning = readerPage?.has_encoding_warning ?? false;
    if (hasEncodingWarning) {
      pagesWithEncodingWarning++;
      encodingWarningPageIndices.push(i);
    }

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

  const tocNavigation: TocNavigationEntry[] = [];
  const tocAmbiguousTitles: string[] = [];
  collectTocNavigation(readerDoc.toc, null, tocNavigation, tocAmbiguousTitles);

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
    toc_navigation: tocNavigation,
  };

  const passport: PassportMetadataDocument = {
    format_version: PRODUCTION_CONTRACT_VERSION,
    book_id: extraction.book_id,
    bibliography: {
      title: readerDoc.title?.trim() || extraction.source_file_name || null,
      ...(passportOverrides?.subtitle !== undefined ? { subtitle: passportOverrides.subtitle } : {}),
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
    cover: detectedCover,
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
    diagnostics: {
      ocr_candidate_page_indices: ocrCandidatePageIndices,
      encoding_warning_page_indices: encodingWarningPageIndices,
      encoding_warning_node_ids: encodingWarningNodeIds,
      failed_anchor_node_ids: failedAnchorNodeIds,
      toc_ambiguous_titles: tocAmbiguousTitles,
      missing_page_gaps: [],
      missing_page_detection_supported: false,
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
