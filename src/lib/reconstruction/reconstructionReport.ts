import type { ExtractionDocument, VerificationStatus } from '../../types/extraction.ts';
import type { ReaderDocument } from '../../types/dualRepresentation.ts';

// NOTE: 'anchors_passed' reflects automated geometric validation ONLY and never means human CHECKED verification (A2).
export type ReconstructionConfidenceState = 'observed' | 'extracted' | 'structured' | 'anchors_passed' | 'ambiguous' | 'not_processed' | 'rejected';

export interface ReconstructionPageReport {
  page_index: number;
  text_layer: 'present' | 'absent';
  coverage_classification: string;
  ocr_candidate: boolean;
  text_blocks: number;
  images: number;
  structural_elements: Record<string, number>;
  reader_nodes: number;
  anchors: { total: number; passed: number; failed: number; not_checked: number };
  toc_entries: number;
  states: ReconstructionConfidenceState[];
  warnings: string[];
  errors: string[];
  manual_review_required: boolean;
}

export interface ProgressiveReconstructionReport {
  schema_version: '1.0.0';
  book_id: string;
  source_sha256: string;
  generated_at: string;
  status: 'complete' | 'partial' | 'failed';
  counts: {
    pages: number;
    pages_with_text_layer: number;
    pages_without_text_layer: number;
    ocr_candidates: number;
    text_blocks: number;
    reader_nodes: number;
    images: number;
    tables: number;
    formulas: number;
    anchors: number;
    anchors_checked: number;
    toc_entries: number;
    pages_requiring_manual_review: number;
  };
  confidence_states: Record<ReconstructionConfidenceState, number>;
  warnings: string[];
  errors: string[];
  pages: ReconstructionPageReport[];
}

function flattenTocCount(reader: ReaderDocument): number {
  const count = (entries: ReaderDocument['toc']): number =>
    entries.reduce((sum, entry) => sum + 1 + count(entry.children), 0);
  return count(reader.toc);
}

function readerKindCounts(blocks: ReaderDocument['blocks'], pageIndex: number): Record<string, number> {
  const result: Record<string, number> = {};
  for (const block of blocks) {
    if (block.page_index !== pageIndex) continue;
    result[block.kind] = (result[block.kind] ?? 0) + 1;
  }
  return result;
}

function tocCountForPage(reader: ReaderDocument, pageIndex: number): number {
  const walk = (entries: ReaderDocument['toc']): number =>
    entries.reduce((sum, entry) => sum + Number(entry.pdf_page_index === pageIndex) + walk(entry.children), 0);
  return walk(reader.toc);
}

function getPageReport(extraction: ExtractionDocument, reader: ReaderDocument, pageIndex: number): ReconstructionPageReport {
  const page = extraction.pages[pageIndex];
  const pageNodes = reader.blocks.filter((block) => block.page_index === pageIndex);
  const statuses = [...page.text_blocks.map((block) => block.verification_status), ...page.images.map((image) => image.verification_status)];
  const anchors = [...page.text_blocks.flatMap((block) => block.anchors), ...page.images.flatMap((image) => image.anchors)];
  const passed = [...page.text_blocks, ...page.images].reduce((sum, item) => sum + item.anchors.filter((anchor) => item.anchor_check === 'passed' && anchor).length, 0);
  const failed = [...page.text_blocks, ...page.images].reduce((sum, item) => sum + item.anchors.filter((anchor) => item.anchor_check === 'failed' && anchor).length, 0);
  const notChecked = anchors.length - passed - failed;
  const coverage = reader.pages[pageIndex]?.coverage?.classification ?? (page.has_text_layer ? 'digital_text' : 'unknown');
  const ocrCandidate = coverage === 'scanned_page' || coverage === 'corrupted_text_layer';
  const warnings: string[] = [];
  const errors: string[] = [];
  if (!page.has_text_layer) warnings.push('No native text layer was detected on this page.');
  if (coverage === 'mixed_page') warnings.push('Text and image regions coexist; extraction coverage may be incomplete.');
  if (coverage === 'corrupted_text_layer') warnings.push('Corrupted text layer detected (encoding/glyph anomalies); page requires manual review or OCR.');
  if (ocrCandidate) warnings.push('OCR candidate only: no OCR engine was run and no recognized text is claimed.');
  if (failed > 0) warnings.push(`${failed} extracted anchors failed geometric checks.`);
  if (statuses.includes('ambiguous')) warnings.push('One or more extracted elements have ambiguous status.');
  if (pageNodes.length === 0 && page.text_blocks.length > 0) warnings.push('Text was extracted, but no Reader nodes were created.');
  if (pageIndex >= extraction.pages.length) errors.push('Page is absent from extraction output.');

  const states: ReconstructionConfidenceState[] = ['observed'];
  if (page.text_blocks.length > 0 || page.images.length > 0) states.push('extracted');
  if (pageNodes.length > 0) states.push('structured');
  if (anchors.length > 0 && failed === 0 && notChecked === 0 && !ocrCandidate) states.push('anchors_passed');
  if (statuses.includes('ambiguous') || ocrCandidate || coverage === 'unknown' || coverage === 'mixed_page') states.push('ambiguous');
  if (page.text_blocks.length === 0 && page.images.length === 0) states.push('not_processed');
  if (failed > 0) states.push('rejected');

  return {
    page_index: pageIndex,
    text_layer: page.has_text_layer ? 'present' : 'absent',
    coverage_classification: coverage,
    ocr_candidate: ocrCandidate,
    text_blocks: page.text_blocks.length,
    images: page.images.length,
    structural_elements: readerKindCounts(reader.blocks, pageIndex),
    reader_nodes: pageNodes.length,
    anchors: { total: anchors.length, passed, failed, not_checked: notChecked },
    toc_entries: tocCountForPage(reader, pageIndex),
    states,
    warnings,
    errors,
    manual_review_required: warnings.length > 0 || errors.length > 0 || statuses.some((status: VerificationStatus) => status !== 'verified'),
  };
}

export function buildProgressiveReconstructionReport(
  extraction: ExtractionDocument,
  reader: ReaderDocument,
): ProgressiveReconstructionReport {
  const pageCount = Math.max(extraction.page_count, extraction.pages.length);
  const pages: ReconstructionPageReport[] = Array.from({ length: pageCount }, (_, index) =>
    index < extraction.pages.length
      ? getPageReport(extraction, reader, index)
      : {
          page_index: index,
          text_layer: 'absent',
          coverage_classification: 'not_processed',
          ocr_candidate: false,
          text_blocks: 0,
          images: 0,
          structural_elements: {},
          reader_nodes: 0,
          anchors: { total: 0, passed: 0, failed: 0, not_checked: 0 },
          toc_entries: 0,
          states: ['observed', 'not_processed'],
          warnings: [],
          errors: ['Page is absent from extraction output.'],
          manual_review_required: true,
        },
  );
  const allAnchors = pages.reduce((sum, page) => sum + page.anchors.total, 0);
  const confidenceStates: ProgressiveReconstructionReport['confidence_states'] = {
    observed: pages.filter((page) => page.states.includes('observed')).length,
    extracted: pages.filter((page) => page.states.includes('extracted')).length,
    structured: pages.filter((page) => page.states.includes('structured')).length,
    anchors_passed: pages.filter((page) => page.states.includes('anchors_passed')).length,
    ambiguous: pages.filter((page) => page.states.includes('ambiguous')).length,
    not_processed: pages.filter((page) => page.states.includes('not_processed')).length,
    rejected: pages.filter((page) => page.states.includes('rejected')).length,
  };
  const warnings = Array.from(new Set(pages.flatMap((page) => page.warnings)));
  const errors = pages.flatMap((page) => page.errors.map((error) => `Page ${page.page_index + 1}: ${error}`));
  const counts = {
    pages: pageCount,
    pages_with_text_layer: pages.filter((page) => page.text_layer === 'present').length,
    pages_without_text_layer: pages.filter((page) => page.text_layer === 'absent').length,
    ocr_candidates: pages.filter((page) => page.ocr_candidate).length,
    text_blocks: extraction.pages.reduce((sum, page) => sum + page.text_blocks.length, 0),
    reader_nodes: reader.blocks.length,
    images: extraction.pages.reduce((sum, page) => sum + page.images.length, 0),
    tables: reader.blocks.filter((block) => block.kind === 'table').length,
    formulas: reader.blocks.filter((block) => block.kind === 'formula').length,
    anchors: allAnchors,
    anchors_checked: pages.reduce((sum, page) => sum + page.anchors.passed + page.anchors.failed, 0),
    toc_entries: flattenTocCount(reader),
    pages_requiring_manual_review: pages.filter((page) => page.manual_review_required).length,
  };
  const status =
    errors.length > 0 ||
    pages.length !== extraction.page_count ||
    counts.ocr_candidates > 0 ||
    confidenceStates.not_processed > 0 ||
    confidenceStates.rejected > 0
      ? 'partial'
      : 'complete';
  return {
    schema_version: '1.0.0',
    book_id: extraction.book_id,
    source_sha256: extraction.source_sha256,
    generated_at: new Date().toISOString(),
    status,
    counts,
    confidence_states: confidenceStates,
    warnings,
    errors,
    pages,
  };
}

