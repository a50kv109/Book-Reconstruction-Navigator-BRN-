export type BBox = [number, number, number, number]; // [x0, y0, x1, y1] in PDF points (top-left origin)
export type NormalizedBBox = [number, number, number, number]; // [x0, y0, x1, y1] in [0, 1]

export type VerificationStatus = 'verified' | 'unverified' | 'ambiguous';
export type AnchorCheckStatus = 'passed' | 'failed' | 'not_checked';
export type SemanticReviewStatus = 'human_confirmed' | 'llm_proposed' | 'heuristic' | 'not_reviewed';
export type ExtractionMethod = 'native_pdf_text' | 'ocr_fallback';

export type DetectedElementKind =
  | 'heading'
  | 'paragraph'
  | 'list_item'
  | 'numbered_item'
  | 'table_row'
  | 'caption'
  | 'formula'
  | 'header_footer'
  | 'image';

export interface FontInformation {
  name: string;
  size: number;
  is_bold: boolean;
  is_italic: boolean;
  is_monospace: boolean;
}

export interface PageAnchor {
  anchor_type: 'page_anchor';
  page_index: number;
  printed_label?: string;
}

export interface RegionAnchor {
  anchor_type: 'region_anchor';
  page_index: number;
  bbox: NormalizedBBox;
}

export interface TextAnchor {
  anchor_type: 'text_anchor';
  page_index: number;
  block_id: string;
  char_start: number;
  char_end: number;
  quote_hash: string;
}

export interface SemanticAnchor {
  anchor_type: 'semantic_anchor';
  target_node_id: string;
  locator_hint?: string;
}

export type BookAnchor = PageAnchor | RegionAnchor | TextAnchor | SemanticAnchor;

export interface AnchorValidationIssue {
  code: string;
  message: string;
}

export interface AnchorValidationResult {
  anchor_type: BookAnchor['anchor_type'];
  valid: boolean;
  status: AnchorCheckStatus;
  issues: AnchorValidationIssue[];
}

export interface LanguageHint {
  code: string; // BCP-47 hint, e.g. 'ru', 'en', 'und'
  scripts: string[];
  confidence: number;
  provider: 'heuristic_script_v1';
  aam_layer_ready: true;
}

export interface ExtractedTextBlock {
  block_id: string;
  page_index: number;
  text: string;
  bbox: BBox;
  normalized_bbox: NormalizedBBox;
  reading_order: number;
  extraction_method: ExtractionMethod;
  font_information: FontInformation;
  line_count: number;
  detected_kind: DetectedElementKind;
  classification_reason: string;
  verification_status: VerificationStatus;
  language: LanguageHint;
  anchors: Array<PageAnchor | RegionAnchor | TextAnchor>;
  anchor_check: AnchorCheckStatus;
  anchor_issues: AnchorValidationIssue[];
}

export interface ExtractedImage {
  image_id: string;
  page_index: number;
  bbox: BBox;
  normalized_bbox: NormalizedBBox;
  width: number;
  height: number;
  format: 'png' | 'jpeg' | 'raw_unknown';
  extracted_asset_path: string | null;
  sha256: string | null;
  extraction_method: 'pdf_xobject';
  caption_hint: string | null;
  verification_status: VerificationStatus;
  classification_reason: string;
  anchors: Array<PageAnchor | RegionAnchor>;
  anchor_check: AnchorCheckStatus;
  anchor_issues: AnchorValidationIssue[];
}

export interface ExtractedPage {
  page_index: number;
  page_width: number;
  page_height: number;
  rotation: number;
  media_box?: [number, number, number, number] | null;
  crop_box?: [number, number, number, number] | null;
  has_text_layer: boolean;
  text_provider: ExtractionMethod;
  raw_text: string;
  preview_image_path: string | null;
  text_blocks: ExtractedTextBlock[];
  images: ExtractedImage[];
}

export interface ExtractionDocumentMetadata {
  title?: string;
  author?: string;
  subject?: string;
  keywords?: string;
  creator?: string;
  producer?: string;
  creation_date?: string;
  mod_date?: string;
  pdf_format_version?: string;
  is_encrypted: boolean;
}

export interface ExtractionSummary {
  page_count: number;
  pages_with_text: number;
  empty_pages: number;
  text_block_count: number;
  image_count: number;
  extracted_image_files: number;
  preview_pages_rendered: number;
  anchors_checked: number;
  anchors_passed: number;
  anchors_failed: number;
  status_counts: Record<VerificationStatus, number>;
  kind_counts: Record<DetectedElementKind, number>;
  detected_languages: string[];
  bbox_out_of_bounds_count: number;
}

export interface BookPackageMappingPreview {
  manifest: Record<string, unknown>;
  toc: Array<Record<string, unknown>>;
  nodes: Array<Record<string, unknown>>;
  relations: Array<Record<string, unknown>>;
  mapping_note: string;
  schema_validation: {
    manifest_valid: boolean;
    toc_valid: boolean;
    nodes_valid: boolean;
    relations_valid: boolean;
    error_count: number;
    warning_count: number;
  };
}

export interface ExtractionDocument {
  extraction_version: string;
  document_id: string;
  book_id: string;
  source_file_name: string;
  source_sha256: string;
  source_size_bytes: number;
  page_count: number;
  metadata: ExtractionDocumentMetadata;
  engine: 'pdfjs_dist_node' | 'pymupdf';
  engine_version: string;
  pymupdf_available: boolean;
  engine_note: string;
  extracted_at: string;
  summary: ExtractionSummary;
  pages: ExtractedPage[];
  bookpackage_preview: BookPackageMappingPreview;
}

export interface ExtractionResultListItem {
  book_id: string;
  document_id: string;
  source_file_name: string;
  source_sha256: string;
  title?: string;
  page_count: number;
  text_block_count: number;
  image_count: number;
  engine: ExtractionDocument['engine'];
  extracted_at: string;
}

export interface ExtractionCapabilities {
  pymupdfAvailable: boolean;
  pythonVersion: string | null;
  ghostscriptAvailable: boolean;
  ghostscriptVersion: string | null;
  activeEngine: 'pdfjs_dist_node' | 'pymupdf';
  pdfjsVersion: string;
  ocrFallbackImplemented: false;
  ocrFallbackNote: string;
  aamLayerReady: true;
  pymupdfLimitationNote: string | null;
}
