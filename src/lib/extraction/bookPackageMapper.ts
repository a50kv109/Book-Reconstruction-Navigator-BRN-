import { validateBookPackagePayload } from '../bookPackageValidator.ts';
import type {
  BookPackageMappingPreview,
  ExtractedPage,
  ExtractionDocumentMetadata,
  ExtractionSummary,
} from '../../types/extraction.ts';

function sanitizeNodeId(raw: string): string {
  const cleaned = raw.replace(/[^A-Za-z0-9._:-]/g, '_');
  return cleaned.slice(0, 128) || 'node_0';
}

/**
 * Prepares a draft mapping of M1.1 extracted structure into BookPackage M0.2 shapes.
 * - Does NOT alter schemas/bookpackage/*.schema.json
 * - Does NOT generate fake semantic relations (relations = [])
 * - Marks heading nodes as semantic_review: "heuristic" until human/M2 review
 */
export function buildBookPackagePreview(params: {
  bookId: string;
  sourceSha256: string;
  sourceFileName: string;
  metadata: ExtractionDocumentMetadata;
  pages: ExtractedPage[];
  summary: ExtractionSummary;
  extractedAt: string;
}): BookPackageMappingPreview {
  const { bookId, sourceSha256, sourceFileName, metadata, pages, summary, extractedAt } = params;

  const languages =
    summary.detected_languages.length > 0
      ? summary.detected_languages.filter((l) => l !== 'und')
      : [];
  const primaryLang = languages[0] ?? 'und';
  const languageList = languages.length > 0 ? languages : [primaryLang];

  const manifest: Record<string, unknown> = {
    book_id: bookId,
    title: metadata.title?.trim() || sourceFileName,
    language: primaryLang,
    languages: languageList,
    schema_version: '1.0.0',
    min_runtime_version: '1.0.0',
    package_profile: 'full',
    source_pdf_sha256: sourceSha256,
    created_at: extractedAt,
    page_count: Math.max(1, pages.length),
  };
  if (metadata.author?.trim()) {
    manifest.authors = [metadata.author.trim()];
  }

  const nodes: Array<Record<string, unknown>> = [];
  const toc: Array<Record<string, unknown>> = [];

  for (const page of pages) {
    for (const block of page.text_blocks) {
      if (block.detected_kind === 'header_footer') continue;

      const nodeType =
        block.detected_kind === 'heading'
          ? 'section'
          : block.detected_kind === 'formula'
            ? 'equation'
            : block.detected_kind === 'table_row'
              ? 'table'
              : 'text_block';

      const nodeId = sanitizeNodeId(block.block_id);
      const node: Record<string, unknown> = {
        node_id: nodeId,
        type: nodeType,
        verification_status: block.verification_status,
        anchor_check: block.anchor_check,
        semantic_review: 'heuristic',
        text_excerpt: block.text.slice(0, 320),
        anchors: block.anchors,
        metadata: {
          detected_kind: block.detected_kind,
          classification_reason: block.classification_reason,
          extraction_method: block.extraction_method,
          reading_order: block.reading_order,
          language_hint: block.language.code,
          bbox_pdf_points: block.bbox,
          font: block.font_information,
        },
      };
      if (nodeType === 'section') {
        node.title = block.text.slice(0, 180);
        toc.push({
          node_id: nodeId,
          title: block.text.slice(0, 180),
          printed_page_label: String(page.page_index + 1),
          children: [],
        });
      }
      nodes.push(node);
    }

    for (const img of page.images) {
      const nodeId = sanitizeNodeId(img.image_id);
      const node: Record<string, unknown> = {
        node_id: nodeId,
        type: 'figure',
        verification_status: img.verification_status,
        anchor_check: img.anchor_check,
        semantic_review: 'not_reviewed',
        anchors: img.anchors,
        metadata: {
          width: img.width,
          height: img.height,
          format: img.format,
          sha256: img.sha256,
          bbox_pdf_points: img.bbox,
        },
      };
      if (img.extracted_asset_path) {
        node.asset_path = img.extracted_asset_path;
      }
      if (img.caption_hint) {
        node.caption = img.caption_hint;
      }
      nodes.push(node);
    }
  }

  // Strictly NO fabricated semantic relations at M1.1
  const relations: Array<Record<string, unknown>> = [];

  const vManifest = validateBookPackagePayload('manifest', manifest);
  const vToc = validateBookPackagePayload('toc', toc);
  const vNodes = validateBookPackagePayload('nodes', nodes);
  const vRelations = validateBookPackagePayload('relations', relations);

  const allIssues = [
    ...vManifest.issues,
    ...vToc.issues,
    ...vNodes.issues,
    ...vRelations.issues,
  ];

  return {
    manifest,
    toc,
    nodes,
    relations,
    mapping_note:
      'Предварительное отображение в структуры BookPackage M0.2 (manifest/toc/nodes/relations). semantic_anchor и семантические связи relations намеренно не генерируются до этапа M2.',
    schema_validation: {
      manifest_valid: vManifest.valid,
      toc_valid: vToc.valid,
      nodes_valid: vNodes.valid,
      relations_valid: vRelations.valid,
      error_count: allIssues.filter((i) => i.severity === 'error').length,
      warning_count: allIssues.filter((i) => i.severity === 'warning').length,
    },
  };
}
