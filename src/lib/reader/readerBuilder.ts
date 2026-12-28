import type {
  BBox,
  ExtractedTextBlock,
  ExtractionDocument,
  NormalizedBBox,
  VerificationStatus,
} from '../../types/extraction.ts';
import type {
  PdfBookmarkItem,
  ReaderBlock,
  ReaderDocument,
  ReaderFigureBlock,
  ReaderFormulaBlock,
  ReaderHeadingBlock,
  ReaderPageOverlayItem,
  ReaderPageSummary,
  ReaderParagraphBlock,
  ReaderTableBlock,
  ReaderTableRow,
  ReaderTocEntry,
  TocSourceKind,
} from '../../types/dualRepresentation.ts';
import { summarizeDocumentTextCoverage } from '../extraction/textCoverageRouter.ts';
import { detectRunningHeadersAndPageNumbers } from './runningHeaderDetector.ts';
import { buildNormalizedTextViews } from './textNormalizer.ts';

function sanitizeId(raw: string): string {
  return raw.replace(/[^A-Za-z0-9._:-]/g, '_').slice(0, 128) || 'node_0';
}

function normalizeTitleForMatch(raw: string): string {
  return raw
    .replace(/\s+/g, ' ')
    .replace(/[.,:;!?]+$/g, '')
    .trim()
    .toLowerCase();
}

function detectEncodingWarning(text: string): { hasWarning: boolean; note: string | null } {
  const nullCount = (text.match(/\u0000/g) ?? []).length;
  const replCount = (text.match(/\uFFFD/g) ?? []).length;
  if (nullCount > 0 || replCount > 0) {
    return {
      hasWarning: true,
      note: `В исходном текстовом слое PDF обнаружены нераспознанные глифы (\\u0000: ${nullCount}, \\uFFFD: ${replCount}). Сверяйте фрагмент с оригиналом слева.`,
    };
  }
  return { hasWarning: false, note: null };
}

function splitTableCells(rawLine: string): string[] {
  if (rawLine.includes('|')) {
    return rawLine
      .split('|')
      .map((c) => c.trim())
      .filter((c) => c.length > 0);
  }
  if (rawLine.includes('\t')) {
    return rawLine
      .split(/\t+/)
      .map((c) => c.trim())
      .filter((c) => c.length > 0);
  }
  // Multi-space split first
  const bySpaces = rawLine
    .split(/\s{2,}/)
    .map((c) => c.trim())
    .filter((c) => c.length > 0);
  if (bySpaces.length >= 2) return bySpaces;

  // Fallback for single-spaced pdfjs table_row lines: keep as single row string (honest, no fake columns)
  return [rawLine.trim()];
}

function inferHeadingLevel(text: string, fontSize: number, maxHeadingSize: number): 1 | 2 | 3 {
  const t = text.trim();
  if (/^\d+\.\d+\.\d+/.test(t)) return 3;
  if (/^\d+\.\d+/.test(t)) return 2;
  if (/^(?:глава|раздел|часть|приложение|\d+\.)\s+/i.test(t) || fontSize >= maxHeadingSize * 0.86) return 1;
  if (fontSize >= maxHeadingSize * 0.62) return 2;
  return 3;
}

function looksLikePrintedFormula(text: string): boolean {
  const trimmed = text.trim();
  if (trimmed.length > 110 || trimmed.includes('\n')) return false;
  const wordCount = trimmed.split(/\s+/).filter((w) => /[A-Za-zА-Яа-я]{4,}/.test(w)).length;
  const mathHits = (trimmed.match(/[=∑∫√Δ≈≤≥≠→←×÷±²³·⇒[\]]/g) ?? []).length;
  return wordCount <= 3 && mathHits >= 2 && trimmed.includes('=');
}

function buildSafeLatexHint(rawText: string): string | null {
  const single = rawText.replace(/\s+/g, ' ').trim();
  if (!single || single.includes('\u0000') || single.length > 140) return null;
  // Convert only obvious unambiguous Unicode math symbols for readable display preview
  return single
    .replace(/·/g, ' \\cdot ')
    .replace(/×/g, ' \\times ')
    .replace(/÷/g, ' \\div ')
    .replace(/±/g, ' \\pm ')
    .replace(/≈/g, ' \\approx ')
    .replace(/≤/g, ' \\le ')
    .replace(/≥/g, ' \\ge ')
    .replace(/≠/g, ' \\ne ')
    .replace(/⇒/g, ' \\Rightarrow ')
    .replace(/→/g, ' \\to ')
    .replace(/−/g, '-')
    .replace(/²/g, '^2')
    .replace(/³/g, '^3')
    .replace(/₀/g, '_0')
    .replace(/₁/g, '_1')
    .replace(/₂/g, '_2')
    .replace(/ₓ/g, '_x')
    .replace(/ᵧ/g, '_y')
    .replace(/Δ/g, '\\Delta ')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

function unionBBox(boxes: BBox[]): BBox {
  return [
    Math.round(Math.min(...boxes.map((b) => b[0])) * 100) / 100,
    Math.round(Math.min(...boxes.map((b) => b[1])) * 100) / 100,
    Math.round(Math.max(...boxes.map((b) => b[2])) * 100) / 100,
    Math.round(Math.max(...boxes.map((b) => b[3])) * 100) / 100,
  ];
}

function unionNormBBox(boxes: NormalizedBBox[]): NormalizedBBox {
  return [
    Math.round(Math.min(...boxes.map((b) => b[0])) * 10000) / 10000,
    Math.round(Math.min(...boxes.map((b) => b[1])) * 10000) / 10000,
    Math.round(Math.max(...boxes.map((b) => b[2])) * 10000) / 10000,
    Math.round(Math.max(...boxes.map((b) => b[3])) * 10000) / 10000,
  ];
}

interface PrintedTocLine {
  title: string;
  printed_page_label: string;
  level: 1 | 2 | 3;
  source_page_index: number;
}

const PRINTED_TOC_LINE_RE = /^((?:\d+(?:\.\d+)*\.?\s+)?[^\n]{2,120}?)(?:\s+[.\-·_]{2,}\s*|\s+)(\d{1,4}|[IVXLCivxlc]{1,7})$/;

function parsePrintedTocFromExtraction(extraction: ExtractionDocument): PrintedTocLine[] {
  const results: PrintedTocLine[] = [];
  const candidatePages = extraction.pages.slice(0, Math.min(8, extraction.pages.length));

  for (const page of candidatePages) {
    const hasTocHeader = page.text_blocks.some((b) =>
      /^(оглавление|содержание|contents|table of contents)$/i.test(b.text.trim()),
    );
    if (!hasTocHeader) continue;

    for (const block of page.text_blocks) {
      if (block.detected_kind === 'header_footer' || block.detected_kind === 'heading') continue;
      const lines = block.text.split('\n');
      for (const line of lines) {
        const clean = line.replace(/\s+/g, ' ').trim();
        const m = clean.match(PRINTED_TOC_LINE_RE);
        if (!m) continue;
        const title = m[1].trim();
        const printedLabel = m[2].trim();
        if (title.length < 3 || /^\d+$/.test(title)) continue;
        const level: 1 | 2 | 3 = /^\d+\.\d+\.\d+/.test(title)
          ? 3
          : /^\d+\.\d+/.test(title)
            ? 2
            : 1;
        results.push({
          title,
          printed_page_label: printedLabel,
          level,
          source_page_index: page.page_index,
        });
      }
    }
    if (results.length > 0) break;
  }

  return results;
}

function nestTocEntries(flat: ReaderTocEntry[]): ReaderTocEntry[] {
  const roots: ReaderTocEntry[] = [];
  const stack: ReaderTocEntry[] = [];

  for (const entry of flat) {
    const node: ReaderTocEntry = { ...entry, children: [] };
    while (stack.length > 0 && stack[stack.length - 1].level >= node.level) {
      stack.pop();
    }
    if (stack.length === 0) {
      roots.push(node);
    } else {
      stack[stack.length - 1].children.push(node);
    }
    stack.push(node);
  }
  return roots;
}

/**
 * Extracts a reliable printed page label map from footers/headers if present (e.g., "Стр. 3 из 24"),
 * falling back to 1-based PDF page number only clearly marked as fallback/null.
 */
function detectPrintedPageLabels(extraction: ExtractionDocument): Map<number, string> {
  const map = new Map<number, string>();
  for (const page of extraction.pages) {
    let found: string | null = null;
    for (const block of page.text_blocks) {
      if (block.detected_kind !== 'header_footer') continue;
      const m = block.text.match(/(?:стр\.?|page|p\.)\s*(\d{1,4})/i);
      if (m) {
        found = m[1];
        break;
      }
    }
    if (found) {
      map.set(page.page_index, found);
    }
  }
  return map;
}

export interface BuildReaderOptions {
  pdfBookmarks?: PdfBookmarkItem[];
  sourceAvailable?: boolean;
  bpkgAvailable?: boolean;
}

/**
 * Deterministically transforms an M1.1 ExtractionDocument (and optional PDF bookmarks)
 * into a structured Dual Representation ReaderDocument.
 * Does NOT overwrite or alter original PDF text.
 */
export function buildReaderDocument(
  extraction: ExtractionDocument,
  options: BuildReaderOptions = {},
): ReaderDocument {
  const pdfBookmarks = options.pdfBookmarks ?? [];
  const printedPageLabels = detectPrintedPageLabels(extraction);
  const coverageSummary = summarizeDocumentTextCoverage(extraction.pages);
  const marginDetection = detectRunningHeadersAndPageNumbers(extraction.pages);

  // Estimate max heading font size to assign relative heading levels (1..3)
  let maxHeadingSize = 14;
  for (const p of extraction.pages) {
    for (const b of p.text_blocks) {
      if (b.detected_kind === 'heading' && b.font_information.size > maxHeadingSize) {
        maxHeadingSize = b.font_information.size;
      }
    }
  }

  const blocks: ReaderBlock[] = [];
  const pages: ReaderPageSummary[] = [];
  const headingCandidates: ReaderHeadingBlock[] = [];

  let currentSectionTitle: string | null = null;
  let globalOrder = 0;
  let encodingWarningCount = 0;
  let dehyphenationEditCount = 0;

  for (const page of extraction.pages) {
    const printedLabel = printedPageLabels.get(page.page_index) ?? null;
    const pageCoverage = coverageSummary.pages[page.page_index];
    const overlayItems: ReaderPageOverlayItem[] = [];
    let pageHasWarning = false;

    const sortedTextBlocks = [...page.text_blocks].sort((a, b) => a.reading_order - b.reading_order);
    let i = 0;

    while (i < sortedTextBlocks.length) {
      const blk = sortedTextBlocks[i];
      const detectedRole = marginDetection.blockRoles.get(blk.block_id) ?? null;
      if (detectedRole === 'running_header' || detectedRole === 'page_number') {
        // Preserve in ReaderDocument with explicit role_tag so Reader UI can hide/show without deleting data
        const nodeId = sanitizeId(blk.block_id);
        const warn = detectEncodingWarning(blk.text);
        if (warn.hasWarning) {
          encodingWarningCount++;
          pageHasWarning = true;
        }
        const norm = buildNormalizedTextViews(blk.text);
        const marginBlock: ReaderParagraphBlock = {
          node_id: nodeId,
          kind: 'paragraph',
          text: blk.text,
          page_index: page.page_index,
          printed_page_label: printedLabel,
          section_title: currentSectionTitle,
          reading_order: globalOrder++,
          verification_status: blk.verification_status,
          classification_reason:
            detectedRole === 'page_number'
              ? 'Определено как номер страницы (сохранено в данных, скрывается по умолчанию).'
              : 'Определено как повторяющийся колонтитул (сохранено в данных, скрывается по умолчанию).',
          anchor: {
            page_index: page.page_index,
            printed_page_label: printedLabel,
            bbox: blk.bbox,
            normalized_bbox: blk.normalized_bbox,
            anchor_check: blk.anchor_check,
          },
          source_block_ids: [blk.block_id],
          has_encoding_warning: warn.hasWarning,
          encoding_warning_note: warn.note,
          source_font: blk.font_information,
          role_tag: detectedRole,
          normalized_text: norm.normalized_text,
          dehyphenation_count: norm.dehyphenation_edits.length,
          dehyphenation_edits: norm.dehyphenation_edits,
        };
        blocks.push(marginBlock);
        i++;
        continue;
      }

      // Group consecutive table_row blocks into a single structured ReaderTableBlock
      if (blk.detected_kind === 'table_row') {
        const group: ExtractedTextBlock[] = [blk];
        let j = i + 1;
        while (j < sortedTextBlocks.length && sortedTextBlocks[j].detected_kind === 'table_row') {
          const prev = group[group.length - 1];
          const next = sortedTextBlocks[j];
          const vGap = next.bbox[1] - prev.bbox[3];
          if (vGap <= 36) {
            group.push(next);
            j++;
          } else {
            break;
          }
        }

        const tableNodeId = sanitizeId(group[0].block_id);
        const rowsData: ReaderTableRow[] = group.map((g) => ({
          source_block_id: g.block_id,
          cells: splitTableCells(g.text.replace(/\n/g, ' ')),
          bbox: g.bbox,
          normalized_bbox: g.normalized_bbox,
          page_index: g.page_index,
        }));
        const rawText = group.map((g) => g.text).join('\n');
        const warn = detectEncodingWarning(rawText);
        if (warn.hasWarning) {
          encodingWarningCount++;
          pageHasWarning = true;
        }
        const combinedBBox = unionBBox(group.map((g) => g.bbox));
        const combinedNorm = unionNormBBox(group.map((g) => g.normalized_bbox));
        const firstIsHeader = rowsData.length >= 2 && rowsData[0].cells.length >= 2;
        const headers = firstIsHeader ? rowsData[0].cells : [];
        const bodyRows = firstIsHeader ? rowsData.slice(1) : rowsData;

        const tableBlock: ReaderTableBlock = {
          node_id: tableNodeId,
          kind: 'table',
          page_index: page.page_index,
          printed_page_label: printedLabel,
          section_title: currentSectionTitle,
          reading_order: globalOrder++,
          verification_status: 'ambiguous',
          classification_reason:
            group.length > 1
              ? `Сгруппировано ${group.length} последовательных строк таблицы (table_row). Сверяйте разбиение колонок с оригиналом.`
              : 'Одиночная строка табличного вида (table_row).',
          anchor: {
            page_index: page.page_index,
            printed_page_label: printedLabel,
            bbox: combinedBBox,
            normalized_bbox: combinedNorm,
            anchor_check: group.every((g) => g.anchor_check === 'passed') ? 'passed' : 'failed',
          },
          source_block_ids: group.map((g) => g.block_id),
          has_encoding_warning: warn.hasWarning,
          encoding_warning_note: warn.note,
          source_font: group[0].font_information,
          headers,
          rows: bodyRows,
          raw_text: rawText,
        };
        blocks.push(tableBlock);
        overlayItems.push({
          node_id: tableNodeId,
          kind: 'table',
          page_index: page.page_index,
          bbox: combinedBBox,
          normalized_bbox: combinedNorm,
          label: `Таблица (${rowsData.length} стр.)`,
          verification_status: tableBlock.verification_status,
        });
        i = j;
        continue;
      }

      const nodeId = sanitizeId(blk.block_id);
      const warn = detectEncodingWarning(blk.text);
      if (warn.hasWarning) {
        encodingWarningCount++;
        pageHasWarning = true;
      }

      // Re-tag clear standalone equations mislabeled as heading in M1.1 (e.g. "[F] = [m] · [a] = ...")
      const isFormula =
        blk.detected_kind === 'formula' ||
        (blk.detected_kind === 'heading' && looksLikePrintedFormula(blk.text));

      if (isFormula) {
        const formulaBlock: ReaderFormulaBlock = {
          node_id: nodeId,
          kind: 'formula',
          page_index: page.page_index,
          printed_page_label: printedLabel,
          section_title: currentSectionTitle,
          reading_order: globalOrder++,
          verification_status: blk.detected_kind === 'heading' ? 'ambiguous' : blk.verification_status,
          classification_reason:
            blk.detected_kind === 'heading'
              ? 'Переклассифицировано в Reader Representation как формула (исходный блок M1.1 был помечен heading из-за крупного шрифта).'
              : blk.classification_reason,
          anchor: {
            page_index: page.page_index,
            printed_page_label: printedLabel,
            bbox: blk.bbox,
            normalized_bbox: blk.normalized_bbox,
            anchor_check: blk.anchor_check,
          },
          source_block_ids: [blk.block_id],
          has_encoding_warning: warn.hasWarning,
          encoding_warning_note: warn.note,
          source_font: blk.font_information,
          raw_text: blk.text,
          latex_hint: buildSafeLatexHint(blk.text),
        };
        blocks.push(formulaBlock);
        overlayItems.push({
          node_id: nodeId,
          kind: 'formula',
          page_index: page.page_index,
          bbox: blk.bbox,
          normalized_bbox: blk.normalized_bbox,
          label: 'Формула',
          verification_status: formulaBlock.verification_status,
        });
      } else if (blk.detected_kind === 'heading') {
        const cleanHeading = blk.text.replace(/\s+/g, ' ').trim();
        const level = inferHeadingLevel(cleanHeading, blk.font_information.size, maxHeadingSize);
        if (cleanHeading.length >= 2 && cleanHeading.length <= 180) {
          currentSectionTitle = cleanHeading;
        }
        const headingBlock: ReaderHeadingBlock = {
          node_id: nodeId,
          kind: 'heading',
          level,
          text: blk.text,
          page_index: page.page_index,
          printed_page_label: printedLabel,
          section_title: currentSectionTitle,
          reading_order: globalOrder++,
          verification_status: blk.verification_status,
          classification_reason: blk.classification_reason,
          anchor: {
            page_index: page.page_index,
            printed_page_label: printedLabel,
            bbox: blk.bbox,
            normalized_bbox: blk.normalized_bbox,
            anchor_check: blk.anchor_check,
          },
          source_block_ids: [blk.block_id],
          has_encoding_warning: warn.hasWarning,
          encoding_warning_note: warn.note,
          source_font: blk.font_information,
        };
        blocks.push(headingBlock);
        headingCandidates.push(headingBlock);
        overlayItems.push({
          node_id: nodeId,
          kind: 'heading',
          page_index: page.page_index,
          bbox: blk.bbox,
          normalized_bbox: blk.normalized_bbox,
          label: cleanHeading.slice(0, 48),
          verification_status: headingBlock.verification_status,
        });
      } else {
        const kind: ReaderParagraphBlock['kind'] =
          blk.detected_kind === 'caption'
            ? 'caption'
            : blk.detected_kind === 'list_item'
              ? 'list_item'
              : blk.detected_kind === 'numbered_item'
                ? 'numbered_item'
                : 'paragraph';

        const norm = buildNormalizedTextViews(blk.text);
        dehyphenationEditCount += norm.dehyphenation_edits.length;
        const pBlock: ReaderParagraphBlock = {
          node_id: nodeId,
          kind,
          text: blk.text,
          page_index: page.page_index,
          printed_page_label: printedLabel,
          section_title: currentSectionTitle,
          reading_order: globalOrder++,
          verification_status: blk.verification_status,
          classification_reason: blk.classification_reason,
          anchor: {
            page_index: page.page_index,
            printed_page_label: printedLabel,
            bbox: blk.bbox,
            normalized_bbox: blk.normalized_bbox,
            anchor_check: blk.anchor_check,
          },
          source_block_ids: [blk.block_id],
          has_encoding_warning: warn.hasWarning,
          encoding_warning_note: warn.note,
          source_font: blk.font_information,
          role_tag: null,
          normalized_text: norm.normalized_text,
          dehyphenation_count: norm.dehyphenation_edits.length,
          dehyphenation_edits: norm.dehyphenation_edits,
        };
        blocks.push(pBlock);
        overlayItems.push({
          node_id: nodeId,
          kind,
          page_index: page.page_index,
          bbox: blk.bbox,
          normalized_bbox: blk.normalized_bbox,
          label: blk.text.replace(/\s+/g, ' ').slice(0, 40),
          verification_status: pBlock.verification_status,
        });
      }
      i++;
    }

    // Add extracted figures on this page
    for (const img of page.images) {
      const figNodeId = sanitizeId(img.image_id);
      const figBlock: ReaderFigureBlock = {
        node_id: figNodeId,
        kind: 'figure',
        page_index: page.page_index,
        printed_page_label: printedLabel,
        section_title: currentSectionTitle,
        reading_order: globalOrder++,
        verification_status: img.verification_status,
        classification_reason: img.classification_reason,
        anchor: {
          page_index: page.page_index,
          printed_page_label: printedLabel,
          bbox: img.bbox,
          normalized_bbox: img.normalized_bbox,
          anchor_check: img.anchor_check,
        },
        source_block_ids: [img.image_id],
        has_encoding_warning: false,
        encoding_warning_note: null,
        image_id: img.image_id,
        asset_path: img.extracted_asset_path,
        width: img.width,
        height: img.height,
        sha256: img.sha256,
        caption: img.caption_hint,
      };
      blocks.push(figBlock);
      overlayItems.push({
        node_id: figNodeId,
        kind: 'figure',
        page_index: page.page_index,
        bbox: img.bbox,
        normalized_bbox: img.normalized_bbox,
        label: img.caption_hint ? img.caption_hint.slice(0, 40) : 'Изображение',
        verification_status: figBlock.verification_status,
      });
    }

    pages.push({
      page_index: page.page_index,
      printed_page_label: printedLabel,
      page_width: page.page_width,
      page_height: page.page_height,
      preview_image_path: page.preview_image_path,
      block_count: overlayItems.length,
      has_encoding_warning: pageHasWarning,
      overlay_items: overlayItems,
      rotation: page.rotation ?? 0,
      media_box: page.media_box ?? null,
      crop_box: page.crop_box ?? null,
      coverage: pageCoverage
        ? {
            classification: pageCoverage.classification,
            recommended_action: pageCoverage.recommended_action,
            garbage_ratio: pageCoverage.metrics.garbage_ratio,
            image_area_ratio: pageCoverage.metrics.image_area_ratio,
          }
        : undefined,
    });
  }

  // --- Multi-source TOC reconciliation ---
  const printedTocLines = parsePrintedTocFromExtraction(extraction);
  const sourcesPresent = new Set<TocSourceKind>();
  if (pdfBookmarks.length > 0) sourcesPresent.add('pdf_bookmark');
  if (printedTocLines.length > 0) sourcesPresent.add('printed_toc');
  if (headingCandidates.length > 0) sourcesPresent.add('heading');

  const headingByNorm = new Map<string, ReaderHeadingBlock>();
  for (const h of headingCandidates) {
    const key = normalizeTitleForMatch(h.text);
    if (!headingByNorm.has(key)) headingByNorm.set(key, h);
  }

  const bookmarkByNorm = new Map<string, PdfBookmarkItem>();
  for (const bm of pdfBookmarks) {
    const key = normalizeTitleForMatch(bm.title);
    if (!bookmarkByNorm.has(key)) bookmarkByNorm.set(key, bm);
  }

  const flatToc: ReaderTocEntry[] = [];
  const usedHeadingIds = new Set<string>();

  if (printedTocLines.length > 0) {
    printedTocLines.forEach((line, idx) => {
      const norm = normalizeTitleForMatch(line.title);
      let matchedHeading = headingByNorm.get(norm);
      if (!matchedHeading) {
        matchedHeading = headingCandidates.find((h) => {
          const hn = normalizeTitleForMatch(h.text);
          return hn.length >= 4 && (hn.startsWith(norm.slice(0, 18)) || norm.startsWith(hn.slice(0, 18)));
        });
      }
      const matchedBm = bookmarkByNorm.get(norm);

      const sources: TocSourceKind[] = ['printed_toc'];
      if (matchedHeading) sources.push('heading');
      if (matchedBm) sources.push('pdf_bookmark');

      const parsedPrintedPage = /^\d+$/.test(line.printed_page_label)
        ? Number(line.printed_page_label)
        : null;
      const pdfPageFromHeading = matchedHeading ? matchedHeading.page_index : null;
      const pdfPageFromBm = matchedBm ? matchedBm.page_index : null;

      let finalPageIndex: number | null = pdfPageFromHeading;
      if (finalPageIndex === null && parsedPrintedPage !== null && parsedPrintedPage >= 1 && parsedPrintedPage <= extraction.page_count) {
        finalPageIndex = parsedPrintedPage - 1;
      }

      let status: VerificationStatus = 'unverified';
      const notes: string[] = [];

      if (matchedHeading && parsedPrintedPage !== null) {
        const headingPrintedLabel = printedPageLabels.get(matchedHeading.page_index);
        if (headingPrintedLabel && headingPrintedLabel !== line.printed_page_label) {
          status = 'ambiguous';
          notes.push(
            `Печатный номер "${line.printed_page_label}" не совпадает с меткой страницы "${headingPrintedLabel}" (PDF стр. ${matchedHeading.page_index + 1}).`,
          );
        } else if (headingPrintedLabel === line.printed_page_label) {
          status = 'verified';
        } else if (matchedHeading.page_index + 1 === parsedPrintedPage) {
          status = 'verified';
        } else {
          status = 'ambiguous';
          notes.push(
            `Печатная стр. "${line.printed_page_label}" отличается от физической стр. PDF ${matchedHeading.page_index + 1}.`,
          );
        }
      } else if (!matchedHeading) {
        status = 'ambiguous';
        notes.push('Заголовок из печатного оглавления не найден среди кандидатов M1.1.');
      }

      if (matchedBm && finalPageIndex !== null && pdfPageFromBm !== null && pdfPageFromBm !== finalPageIndex) {
        status = 'ambiguous';
        notes.push(
          `Закладка PDF ссылается на стр. ${pdfPageFromBm + 1} (${matchedBm.raw_dest_ref ?? 'без ref'}), тогда как раздел найден на стр. ${finalPageIndex + 1}.`,
        );
      }

      if (matchedHeading) usedHeadingIds.add(matchedHeading.node_id);

      flatToc.push({
        toc_id: `toc_${idx}`,
        node_id: matchedHeading?.node_id ?? null,
        title: line.title,
        level: line.level,
        printed_page_label: line.printed_page_label,
        pdf_page_index: finalPageIndex,
        sources,
        verification_status: status,
        ambiguity_note: notes.length > 0 ? notes.join(' ') : null,
        children: [],
      });
    });
  } else if (pdfBookmarks.length > 0) {
    pdfBookmarks.forEach((bm, idx) => {
      const norm = normalizeTitleForMatch(bm.title);
      const matchedHeading = headingByNorm.get(norm);
      const sources: TocSourceKind[] = ['pdf_bookmark'];
      if (matchedHeading) {
        sources.push('heading');
        usedHeadingIds.add(matchedHeading.node_id);
      }
      const notes: string[] = [];
      let status: VerificationStatus = matchedHeading ? 'verified' : 'ambiguous';
      if (bm.page_index !== null && matchedHeading && bm.page_index !== matchedHeading.page_index) {
        status = 'ambiguous';
        notes.push(
          `Закладка PDF указывает на стр. ${bm.page_index + 1}, а заголовок найден на стр. ${matchedHeading.page_index + 1}.`,
        );
      } else if (bm.page_index === null) {
        status = 'ambiguous';
        notes.push(bm.resolution_error ?? 'Не удалось определить страницу по закладке PDF.');
      }

      const resolvedPage = matchedHeading?.page_index ?? bm.page_index;
      flatToc.push({
        toc_id: `toc_bm_${idx}`,
        node_id: matchedHeading?.node_id ?? null,
        title: bm.title,
        level: Math.min(3, Math.max(1, bm.level)),
        printed_page_label: resolvedPage !== null ? (printedPageLabels.get(resolvedPage) ?? null) : null,
        pdf_page_index: resolvedPage,
        sources,
        verification_status: status,
        ambiguity_note: notes.length > 0 ? notes.join(' ') : null,
        children: [],
      });
    });
  } else {
    headingCandidates.forEach((h, idx) => {
      const clean = h.text.replace(/\s+/g, ' ').trim();
      if (clean.length < 2) return;
      flatToc.push({
        toc_id: `toc_h_${idx}`,
        node_id: h.node_id,
        title: clean.slice(0, 180),
        level: h.level,
        printed_page_label: h.printed_page_label,
        pdf_page_index: h.page_index,
        sources: ['heading'],
        verification_status: h.verification_status,
        ambiguity_note:
          h.verification_status === 'ambiguous'
            ? 'Кандидат выделен только по эвристике заголовка (отсутствуют закладки и печатное оглавление).'
            : null,
        children: [],
      });
    });
  }

  const tocAmbiguousCount = flatToc.filter((t) => t.verification_status === 'ambiguous').length;
  const nestedToc = nestTocEntries(flatToc);

  return {
    book_id: extraction.book_id,
    title: extraction.metadata?.title?.trim() || extraction.source_file_name,
    authors: extraction.metadata?.author?.trim() ? [extraction.metadata.author.trim()] : [],
    source_file_name: extraction.source_file_name,
    source_sha256: extraction.source_sha256,
    page_count: extraction.page_count,
    engine: extraction.engine,
    engine_version: extraction.engine_version,
    extraction_version: extraction.extraction_version,
    extracted_at: extraction.extracted_at,
    detected_languages: extraction.summary.detected_languages,
    toc_sources_present: Array.from(sourcesPresent),
    toc_ambiguous_count: tocAmbiguousCount,
    encoding_warning_count: encodingWarningCount,
    toc: nestedToc,
    pages,
    blocks,
    pdf_bookmarks: pdfBookmarks,
    source_available: Boolean(options.sourceAvailable),
    bpkg_available: Boolean(options.bpkgAvailable),
    running_header_count: marginDetection.headerCount,
    page_number_count: marginDetection.pageNumberCount,
    dehyphenation_edit_count: dehyphenationEditCount,
    coverage_counts: coverageSummary.counts,
  };
}

/**
 * Flattens ReaderTocEntry tree strictly into M0.2 toc.schema.json items (only entries with valid node_id).
 */
export function toM02Toc(entries: ReaderTocEntry[]): Array<Record<string, unknown>> {
  const usedIds = new Set<string>();

  function convert(items: ReaderTocEntry[]): Array<Record<string, unknown>> {
    const out: Array<Record<string, unknown>> = [];
    for (const item of items) {
      if (!item.node_id || usedIds.has(item.node_id)) {
        // Still promote valid children if parent lacked a resolved node_id
        if (item.children.length > 0) {
          out.push(...convert(item.children));
        }
        continue;
      }
      usedIds.add(item.node_id);
      const record: Record<string, unknown> = {
        node_id: item.node_id,
        title: item.title.trim() || 'Раздел',
        children: convert(item.children),
      };
      if (item.printed_page_label && item.printed_page_label.trim().length > 0) {
        record.printed_page_label = item.printed_page_label.trim();
      }
      out.push(record);
    }
    return out;
  }

  return convert(entries);
}
