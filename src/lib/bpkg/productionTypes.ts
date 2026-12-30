import type { AnchorCheckStatus, NormalizedBBox } from '../../types/extraction.ts';

/**
 * Production BookPackage contract types (Stage 0).
 *
 * Owner decisions encoded here:
 * - D-04 (Q1 Option A): production text anchors use full 64-hex SHA-256 of exact UTF-8 raw_text (no trimming/normalization).
 * - D-05 (A2, A3): human_verification.status uses 'confirmed' strictly for human review against the original;
 *   automatic checks are isolated in auto_check and never produce 'confirmed'.
 * - D-06: root relations.json stays M0.2 array (schemas/bookpackage/relations.schema.json is frozen).
 * - OD-03: search.db is optional in Production BookPackage; ABB builds its own index.
 * - OD-06: working packages are not accepted as production by default.
 * - SD-01 (Q2): package_variant and completeness_tier are orthogonal axes;
 *   v1 supports only (production_lite + minimal) and (production_full + full).
 * - Q3 Option A: legacy M0.2 verification_status ('verified') is never mapped to human_verification.status = 'confirmed'.
 */

export const PRODUCTION_CONTRACT_VERSION = '1.0.0' as const;
export const SHA256_HEX_RE = /^[a-f0-9]{64}$/;

export type PackageKind = 'production' | 'workspace' | 'legacy_m02';
export type PackageVariant = 'production_lite' | 'production_full';
export type CompletenessTier = 'minimal' | 'full' | 'extended';
export type ProductionReadiness = 'ready' | 'working' | 'ocr_required' | 'incomplete';

export interface SupportedProductionCombination {
  package_variant: PackageVariant;
  completeness_tier: CompletenessTier;
}

export const SUPPORTED_PRODUCTION_COMBINATIONS: readonly SupportedProductionCombination[] = [
  { package_variant: 'production_lite', completeness_tier: 'minimal' },
  { package_variant: 'production_full', completeness_tier: 'full' },
] as const;

export function isSupportedProductionCombination(
  packageVariant: PackageVariant,
  completenessTier: CompletenessTier,
): boolean {
  return SUPPORTED_PRODUCTION_COMBINATIONS.some(
    (combo) =>
      combo.package_variant === packageVariant &&
      combo.completeness_tier === completenessTier,
  );
}

export type ProcessingState =
  | 'processed'
  | 'ocr_required'
  | 'partial'
  | 'failed'
  | 'not_processed';

export type HumanVerificationStatus =
  | 'not_reviewed'
  | 'confirmed'
  | 'reconstructed'
  | 'uncertain'
  | 'confirmed_lost'
  | 'rejected';

export interface AutoCheckSummary {
  geometry: AnchorCheckStatus;
  encoding_warning: boolean;
  classification_source: 'rule_based' | 'heuristic' | 'ocr' | 'none';
  notes: string[];
}

export interface HumanVerification {
  status: HumanVerificationStatus;
  reviewer: string | null;
  reviewed_at: string | null;
  basis_source_id: string | null;
  note: string | null;
}

export interface StatusEnvelope {
  processing_state: ProcessingState;
  auto_check: AutoCheckSummary;
  human_verification: HumanVerification;
}

/**
 * Always initializes human_verification as 'not_reviewed'.
 * Automated checks (even 'passed' or legacy M0.2 'verified') can never produce 'confirmed'.
 */
export function createDefaultStatusEnvelope(params: {
  processingState?: ProcessingState;
  geometryCheck: AnchorCheckStatus;
  encodingWarning?: boolean;
  classificationSource?: AutoCheckSummary['classification_source'];
  notes?: string[];
}): StatusEnvelope {
  return {
    processing_state: params.processingState ?? 'processed',
    auto_check: {
      geometry: params.geometryCheck,
      encoding_warning: Boolean(params.encodingWarning),
      classification_source: params.classificationSource ?? 'heuristic',
      notes: params.notes ? [...params.notes] : [],
    },
    human_verification: {
      status: 'not_reviewed',
      reviewer: null,
      reviewed_at: null,
      basis_source_id: null,
      note: null,
    },
  };
}

const VALID_PROCESSING_STATES = new Set<ProcessingState>([
  'processed',
  'ocr_required',
  'partial',
  'failed',
  'not_processed',
]);

const VALID_HUMAN_STATUSES = new Set<HumanVerificationStatus>([
  'not_reviewed',
  'confirmed',
  'reconstructed',
  'uncertain',
  'confirmed_lost',
  'rejected',
]);

export interface StatusEnvelopeValidationIssue {
  code: string;
  message: string;
}

export function validateStatusEnvelope(envelope: unknown): StatusEnvelopeValidationIssue[] {
  const issues: StatusEnvelopeValidationIssue[] = [];
  if (!envelope || typeof envelope !== 'object' || Array.isArray(envelope)) {
    return [{ code: 'INVALID_STATUS_ENVELOPE', message: 'StatusEnvelope должен быть объектом.' }];
  }

  const obj = envelope as Record<string, unknown>;
  const processingState = obj.processing_state;
  if (typeof processingState !== 'string' || !VALID_PROCESSING_STATES.has(processingState as ProcessingState)) {
    issues.push({
      code: 'INVALID_PROCESSING_STATE',
      message: `Недопустимый processing_state: "${String(processingState)}".`,
    });
  }

  const hv = obj.human_verification;
  if (!hv || typeof hv !== 'object' || Array.isArray(hv)) {
    issues.push({
      code: 'MISSING_HUMAN_VERIFICATION',
      message: 'Отсутствует объект human_verification.',
    });
    return issues;
  }

  const hvObj = hv as Record<string, unknown>;
  const status = hvObj.status;
  if (status === 'checked') {
    issues.push({
      code: 'FORBIDDEN_CHECKED_STATUS',
      message: 'Значение human_verification.status="checked" запрещено; используйте "confirmed" (D-05).',
    });
    return issues;
  }

  if (typeof status !== 'string' || !VALID_HUMAN_STATUSES.has(status as HumanVerificationStatus)) {
    issues.push({
      code: 'INVALID_HUMAN_STATUS',
      message: `Недопустимый human_verification.status: "${String(status)}".`,
    });
    return issues;
  }

  const hasReviewer = typeof hvObj.reviewer === 'string' && hvObj.reviewer.trim().length > 0;
  const hasReviewedAt = typeof hvObj.reviewed_at === 'string' && hvObj.reviewed_at.trim().length > 0;

  if (status === 'confirmed') {
    if (processingState !== 'processed') {
      issues.push({
        code: 'CONFIRMED_REQUIRES_PROCESSED',
        message: 'human_verification.status="confirmed" допускается только при processing_state="processed" (A2).',
      });
    }
    if (!hasReviewer || !hasReviewedAt) {
      issues.push({
        code: 'CONFIRMED_REQUIRES_ATTRIBUTION',
        message: 'human_verification.status="confirmed" требует заполненных reviewer и reviewed_at (A2).',
      });
    }
  }

  if (status === 'confirmed_lost' && (!hasReviewer || !hasReviewedAt)) {
    issues.push({
      code: 'LOST_REQUIRES_ATTRIBUTION',
      message: 'human_verification.status="confirmed_lost" требует подтверждения человеком (reviewer и reviewed_at, A3).',
    });
  }

  return issues;
}

export type ProductionCoordinateSpace = 'display_normalized_top_left';

export type ProductionAnchor =
  | {
      kind: 'page';
      page_index: number;
      printed_page_label: string | null;
      segment_index: number;
    }
  | {
      kind: 'region';
      page_index: number;
      printed_page_label: string | null;
      coordinate_space: ProductionCoordinateSpace;
      bbox: NormalizedBBox;
      segment_index: number;
    }
  | {
      kind: 'text';
      page_index: number;
      printed_page_label: string | null;
      source_block_id: string;
      char_start: number;
      char_end: number;
      quote_hash: string; // Full 64-hex SHA-256 of exact UTF-8 raw_text (D-04, Q1 Option A)
      quote_hash_algorithm: 'sha256_exact_utf8';
      segment_index: number;
    };

export interface ProductionPackageMeta {
  format_version: typeof PRODUCTION_CONTRACT_VERSION;
  book_id: string;
  package_kind: PackageKind;
  package_variant: PackageVariant;
  completeness_tier: CompletenessTier;
  production_readiness: ProductionReadiness;
  package_revision: number;
  created_at: string;
  source_pdf_included: boolean;
  source_pdf_sha256: string;
  search_db_included: boolean;
  relations_format: 'm02_array';
  quote_hash_policy: 'sha256_exact_utf8_64hex';
  human_verification_enum: readonly HumanVerificationStatus[];
  capabilities: string[];
  producer: {
    name: string;
    version: string;
    extraction_version: string;
  };
}

export type TextDiffKind = 'identical' | 'whitespace_or_dehyphenation' | 'none';

export interface BookSourceBlock {
  node_id: string;
  kind: string;
  reading_order: number;
  page_index: number;
  printed_page_label: string | null;
  parent_node_id: string | null;
  section_title?: string | null;
  heading_level: 1 | 2 | 3 | null;
  role_tag: 'running_header' | 'page_number' | null;
  language: string;
  raw_text: string;
  raw_text_hash?: string;
  normalized_text: string | null;
  normalized_text_sha256: string | null;
  text_diff_kind?: TextDiffKind;
  dehyphenation_count?: number;
  source_block_ids: string[];
  anchors: ProductionAnchor[];
  status: StatusEnvelope;
  table_summary?: {
    headers: string[];
    row_count: number;
    header_detected?: boolean;
    column_split_confidence?: 'delimited' | 'unparsed_lines';
  };
  formula_summary?: {
    latex_hint: string | null;
    is_verified?: boolean;
  };
  figure_summary?: {
    asset_path: string | null;
    caption: string | null;
    caption_node_id?: string | null;
    is_cover?: boolean;
    width: number;
    height: number;
  };
}

export interface BookSourceDocument {
  format_version: typeof PRODUCTION_CONTRACT_VERSION;
  book_id: string;
  source_pdf_sha256: string;
  text_truncation_policy: 'never_truncate';
  quote_hash_policy: 'sha256_exact_utf8_64hex';
  blocks: BookSourceBlock[];
}

export type PdfBox = [number, number, number, number];

export interface PageMapEntry {
  page_index: number;
  printed_page_label: string | null;
  width_pt: number;
  height_pt: number;
  rotation_deg: number;
  media_box: PdfBox | null;
  crop_box: PdfBox | null;
  coordinate_space: ProductionCoordinateSpace;
  coverage_class: string;
  recommended_action: string;
  has_text_layer: boolean;
  has_encoding_warning: boolean;
  node_ids: string[];
}

export interface TocNavigationEntry {
  node_id: string;
  title: string;
  level: 1 | 2 | 3;
  page_index: number | null;
  printed_page_label: string | null;
  parent_node_id: string | null;
  ambiguous: boolean;
  sources: string[];
}

export interface PageMapDocument {
  format_version: typeof PRODUCTION_CONTRACT_VERSION;
  book_id: string;
  page_count: number;
  pages: PageMapEntry[];
  toc_navigation?: TocNavigationEntry[];
}

export interface BibliographicClassificationEntry {
  system: 'BBK' | 'UDK' | 'DDC' | 'LCC' | 'OTHER';
  raw_value: string;
  source: 'pdf_metadata' | 'user_input' | 'external_catalog';
}

export type CoverOrigin = 'ORIGINAL_COVER' | 'GENERATED_COVER' | 'NO_COVER';

export interface CoverProvenance {
  origin: CoverOrigin;
  has_original_pdf_cover: boolean;
  source_pdf_page: number | null;
  asset_path: string | null;
  bbox: NormalizedBBox | null;
  width: number | null;
  height: number | null;
  aspect_ratio: number | null;
  affects_book_completeness: false;
  note: string;
}

export interface PassportMetadataDocument {
  format_version: typeof PRODUCTION_CONTRACT_VERSION;
  book_id: string;
  bibliography: {
    title: string | null;
    subtitle?: string | null;
    authors: string[];
    publisher: string | null;
    year: number | null;
    edition: string | null;
    isbn: string | null;
    language: string;
    languages: string[];
  };
  classification: {
    publication_types: string[];
    subject_domains: string[];
    topics: string[];
    bibliographic_classifications: BibliographicClassificationEntry[];
  };
  cover?: CoverProvenance;
  source_pdf_sha256: string;
  reconstruction_disclaimer: string;
}

export interface ProvenanceSourceRecord {
  source_id: string;
  role: 'primary_original' | 'supplementary_original';
  file_name: string;
  archive_path: string | null;
  included_in_archive: boolean;
  sha256: string;
  size_bytes: number | null;
  page_count: number | null;
}

export interface ProvenanceSourcesDocument {
  format_version: typeof PRODUCTION_CONTRACT_VERSION;
  book_id: string;
  sources: ProvenanceSourceRecord[];
}

export interface ReadinessDiagnostics {
  ocr_candidate_page_indices: number[];
  encoding_warning_page_indices: number[];
  encoding_warning_node_ids: string[];
  failed_anchor_node_ids: string[];
  toc_ambiguous_titles: string[];
  missing_page_gaps: Array<{
    after_page_index: number;
    expected_range: string;
  }>;
  missing_page_detection_supported: false;
}

/**
 * 7 independent metric groups without a single weighted readiness percentage (owner decision A6).
 */
export interface ReadinessReportDocument {
  format_version: typeof PRODUCTION_CONTRACT_VERSION;
  book_id: string;
  source_pdf_sha256: string;
  generated_at: string;
  production_readiness: ProductionReadiness;
  metrics: {
    source_integrity: {
      source_pdf_included: boolean;
      source_sha256_verified: boolean;
      page_count: number;
    };
    text_coverage: {
      pages_with_text_layer: number;
      pages_without_text_layer: number;
      digital_text_pages: number;
      scanned_pages: number;
      corrupted_text_layer_pages: number;
      mixed_pages: number;
      unknown_pages: number;
    };
    structural_extraction: {
      total_nodes: number;
      headings: number;
      paragraphs: number;
      tables: number;
      formulas: number;
      figures: number;
      toc_entries: number;
      toc_ambiguous_entries: number;
    };
    anchor_geometry: {
      total_anchors: number;
      passed: number;
      failed: number;
      not_checked: number;
    };
    encoding_quality: {
      blocks_with_encoding_warning: number;
      pages_with_encoding_warning: number;
      dehyphenation_edits: number;
    };
    human_review: {
      not_reviewed: number;
      confirmed: number;
      reconstructed: number;
      uncertain: number;
      confirmed_lost: number;
      rejected: number;
    };
    ocr_status: {
      ocr_engine_executed: boolean;
      ocr_candidate_pages: number;
    };
  };
  diagnostics?: ReadinessDiagnostics;
  warnings: string[];
  errors: string[];
}
