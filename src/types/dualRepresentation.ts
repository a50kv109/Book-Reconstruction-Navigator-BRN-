import type {
  AnchorCheckStatus,
  BBox,
  FontInformation,
  NormalizedBBox,
  VerificationStatus,
} from './extraction.ts';

export type TocSourceKind = 'pdf_bookmark' | 'printed_toc' | 'heading';

export interface PdfBookmarkItem {
  title: string;
  page_index: number | null;
  level: number;
  raw_dest_ref?: string | null;
  resolution_error?: string | null;
}

export interface ReaderTocEntry {
  toc_id: string;
  node_id: string | null;
  title: string;
  level: number;
  printed_page_label: string | null;
  pdf_page_index: number | null;
  sources: TocSourceKind[];
  verification_status: VerificationStatus;
  ambiguity_note: string | null;
  children: ReaderTocEntry[];
}

export type ReaderBlockKind =
  | 'heading'
  | 'paragraph'
  | 'numbered_item'
  | 'list_item'
  | 'caption'
  | 'formula'
  | 'table'
  | 'figure';

export interface ReaderAnchorRef {
  page_index: number;
  printed_page_label: string | null;
  bbox: BBox;
  normalized_bbox: NormalizedBBox;
  anchor_check: AnchorCheckStatus;
}

export interface ReaderBaseBlock {
  node_id: string;
  kind: ReaderBlockKind;
  page_index: number;
  printed_page_label: string | null;
  section_title: string | null;
  reading_order: number;
  verification_status: VerificationStatus;
  classification_reason: string;
  anchor: ReaderAnchorRef;
  source_block_ids: string[];
  has_encoding_warning: boolean;
  encoding_warning_note: string | null;
  source_font?: FontInformation;
  role_tag?: 'running_header' | 'page_number' | null;
  normalized_text?: string;
  dehyphenation_count?: number;
  dehyphenation_edits?: Array<{
    raw_start: number;
    raw_end: number;
    raw_fragment: string;
    normalized_fragment: string;
  }>;
}

export interface ReaderHeadingBlock extends ReaderBaseBlock {
  kind: 'heading';
  level: 1 | 2 | 3;
  text: string;
}

export interface ReaderParagraphBlock extends ReaderBaseBlock {
  kind: 'paragraph' | 'numbered_item' | 'list_item' | 'caption';
  text: string;
}

export interface ReaderFormulaBlock extends ReaderBaseBlock {
  kind: 'formula';
  raw_text: string;
  latex_hint: string | null;
}

export interface ReaderTableRow {
  source_block_id: string;
  cells: string[];
  bbox: BBox;
  normalized_bbox: NormalizedBBox;
  page_index: number;
}

export interface ReaderTableBlock extends ReaderBaseBlock {
  kind: 'table';
  headers: string[];
  rows: ReaderTableRow[];
  raw_text: string;
}

export interface ReaderFigureBlock extends ReaderBaseBlock {
  kind: 'figure';
  image_id: string;
  asset_path: string | null;
  width: number;
  height: number;
  sha256: string | null;
  caption: string | null;
}

export type ReaderBlock =
  | ReaderHeadingBlock
  | ReaderParagraphBlock
  | ReaderFormulaBlock
  | ReaderTableBlock
  | ReaderFigureBlock;

export interface ReaderPageOverlayItem {
  node_id: string;
  kind: ReaderBlockKind;
  page_index: number;
  bbox: BBox;
  normalized_bbox: NormalizedBBox;
  label: string;
  verification_status: VerificationStatus;
}

export interface ReaderPageSummary {
  page_index: number;
  printed_page_label: string | null;
  page_width: number;
  page_height: number;
  preview_image_path: string | null;
  block_count: number;
  has_encoding_warning: boolean;
  overlay_items: ReaderPageOverlayItem[];
  rotation?: number;
  media_box?: [number, number, number, number] | null;
  crop_box?: [number, number, number, number] | null;
  coverage?: {
    classification: 'digital_text' | 'scanned_page' | 'corrupted_text_layer' | 'mixed_page' | 'unknown';
    recommended_action: 'use_native' | 'run_ocr' | 'redo_ocr' | 'review' | 'skip';
    garbage_ratio: number;
    image_area_ratio: number;
  };
}

export interface ReaderDocument {
  book_id: string;
  title: string;
  authors: string[];
  source_file_name: string;
  source_sha256: string;
  page_count: number;
  engine: string;
  engine_version: string;
  extraction_version: string;
  extracted_at: string;
  detected_languages: string[];
  toc_sources_present: TocSourceKind[];
  toc_ambiguous_count: number;
  encoding_warning_count: number;
  toc: ReaderTocEntry[];
  pages: ReaderPageSummary[];
  blocks: ReaderBlock[];
  pdf_bookmarks: PdfBookmarkItem[];
  source_available: boolean;
  bpkg_available: boolean;
  running_header_count?: number;
  page_number_count?: number;
  dehyphenation_edit_count?: number;
  coverage_counts?: Record<'digital_text' | 'scanned_page' | 'corrupted_text_layer' | 'mixed_page' | 'unknown', number>;
}

export interface BookSearchHit {
  node_id: string;
  kind: ReaderBlockKind;
  title: string;
  section_title: string | null;
  snippet: string;
  page_index: number;
  page_number: number;
  printed_page_label: string | null;
  anchor_check: AnchorCheckStatus;
  normalized_bbox: NormalizedBBox;
  rank: number;
}

export type ReaderFontFamily = 'literata' | 'georgia' | 'sans' | 'serif' | 'mono';
export type ReaderTheme = 'light' | 'sepia' | 'dark';

export interface ReaderPreferences {
  fontFamily: ReaderFontFamily;
  fontSizePx: number;
  lineHeight: number;
  contentMaxWidthPx: number;
  theme: ReaderTheme;
  splitRatio: number;
  hideRunningHeaders?: boolean;
}

export interface UserBookmark {
  id: string;
  node_id: string;
  page_index: number;
  title: string;
  created_at: string;
}

export interface UserNote {
  id: string;
  node_id: string;
  page_index: number;
  text: string;
  created_at: string;
  updated_at: string;
}

export interface TocManualOverride {
  node_id: string;
  custom_title: string;
  updated_at: string;
}

export interface BookProjectUserData {
  bookmarks: UserBookmark[];
  notes: UserNote[];
  last_page_index: number;
  last_node_id: string | null;
  last_char_offset?: number;
  last_scroll_top?: number;
}

export interface BookProjectState {
  schema_version: '1.0.0';
  book_id: string;
  source_sha256: string;
  reader_preferences: ReaderPreferences;
  toc_overrides: TocManualOverride[];
  user_data: BookProjectUserData;
  updated_at: string;
}

export interface BpkgFileEntrySummary {
  path: string;
  size_bytes: number;
  sha256: string;
}

export interface BpkgBuildSummary {
  book_id: string;
  package_profile: 'compact' | 'full' | 'extended';
  file_name: string;
  size_bytes: number;
  package_sha256: string;
  source_pdf_sha256: string;
  entry_count: number;
  has_source_pdf: boolean;
  has_search_db: boolean;
  search_docs_indexed: number;
  assets_count: number;
  nodes_count: number;
  toc_count: number;
  relations_count: number;
  created_at: string;
  download_url: string;
  integrity_verified: boolean;
  schema_valid: boolean;
  strict_schema_passed: boolean;
  warning_count: number;
  error_count: number;
  package_kind?: 'production' | 'workspace' | 'legacy_m02';
  package_variant?: 'production_lite' | 'production_full';
  completeness_tier?: 'minimal' | 'full' | 'extended';
  production_readiness?: 'ready' | 'working' | 'ocr_required' | 'incomplete';
  production_valid?: boolean;
  production_issue_count?: number;
  full_text_blocks_count?: number;
}

export interface BpkgVerificationIssue {
  severity: 'error' | 'warning';
  code: string;
  path?: string;
  message: string;
}

export interface BpkgVerifyResult {
  valid: boolean;
  zip_security_passed: boolean;
  integrity_passed: boolean;
  source_pdf_hash_matched: boolean | null;
  schemas_valid: boolean;
  strict_schemas_passed: boolean;
  ajv_schemas_valid?: boolean;
  search_db_valid: boolean;
  search_docs_count: number;
  book_id: string | null;
  package_profile: string | null;
  file_count: number;
  uncompressed_bytes: number;
  issues: BpkgVerificationIssue[];
  package_kind?: 'production' | 'workspace' | 'legacy_m02';
  package_variant?: 'production_lite' | 'production_full';
  completeness_tier?: 'minimal' | 'full' | 'extended';
  production_readiness?: 'ready' | 'working' | 'ocr_required' | 'incomplete';
  production_valid?: boolean;
  production_issue_count?: number;
}
