import type { ExtractedPage, ExtractedTextBlock } from '../../types/extraction.ts';

export type MarginBlockRole = 'running_header' | 'page_number' | null;

export interface MarginDetectionResult {
  blockRoles: Map<string, Exclude<MarginBlockRole, null>>;
  runningHeaderFingerprints: string[];
  headerCount: number;
  pageNumberCount: number;
}

const PURE_PAGE_NUMBER_RE =
  /^(?:[-–—]\s*\d{1,4}\s*[-–—]|\d{1,4}|(?:стр\.?|page|p\.|с\.)\s*\d{1,4}(?:\s*(?:из|of|\/)\s*\d{1,4})?)$/i;

const MEANINGFUL_HEADING_RE =
  /^(?:глава|раздел|часть|приложение|введение|заключение|литература|оглавление|содержание|chapter|section|appendix|\d+\.\s+[A-ZА-ЯЁІЇЄҐ])/i;

function normalizeMarginFingerprint(text: string): string {
  return text
    .replace(/\d+/g, '#')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

function getMarginBand(block: ExtractedTextBlock): 'top' | 'bottom' | null {
  const [, y0, , y1] = block.normalized_bbox;
  if (y0 <= 0.12 && y1 <= 0.16) return 'top';
  if (y1 >= 0.88 && y0 >= 0.84) return 'bottom';
  return null;
}

/**
 * Detects repeating running headers and page numbers across pages WITHOUT deleting them
 * from source data. Applies conservative safeguards so substantive headings are never
 * mistakenly hidden as running headers.
 */
export function detectRunningHeadersAndPageNumbers(pages: ExtractedPage[]): MarginDetectionResult {
  const blockRoles = new Map<string, Exclude<MarginBlockRole, null>>();
  const fingerprintPages = new Map<string, Set<number>>();
  const candidates: Array<{ block: ExtractedTextBlock; band: 'top' | 'bottom'; fp: string }> = [];

  for (const page of pages) {
    for (const block of page.text_blocks) {
      const clean = block.text.replace(/\s+/g, ' ').trim();
      if (!clean) continue;
      const band = getMarginBand(block);

      // Explicit page numbers inside margin band
      if (band && clean.length <= 36 && PURE_PAGE_NUMBER_RE.test(clean)) {
        blockRoles.set(block.block_id, 'page_number');
        continue;
      }

      // Already flagged header_footer from M1.1: refine as page_number vs running_header
      if (block.detected_kind === 'header_footer') {
        if (PURE_PAGE_NUMBER_RE.test(clean)) {
          blockRoles.set(block.block_id, 'page_number');
        } else {
          blockRoles.set(block.block_id, 'running_header');
        }
        continue;
      }

      // Never treat clear substantive chapter/section headings as running headers
      if (
        !band ||
        clean.length > 140 ||
        block.line_count > 2 ||
        MEANINGFUL_HEADING_RE.test(clean)
      ) {
        continue;
      }

      const fp = `${band}:${normalizeMarginFingerprint(clean)}`;
      candidates.push({ block, band, fp });
      let pageSet = fingerprintPages.get(fp);
      if (!pageSet) {
        pageSet = new Set<number>();
        fingerprintPages.set(fp, pageSet);
      }
      pageSet.add(page.page_index);
    }
  }

  const totalPages = pages.length;
  const minPagesRequired = totalPages >= 4 ? Math.max(3, Math.ceil(totalPages * 0.25)) : Number.POSITIVE_INFINITY;
  const runningHeaderFingerprints: string[] = [];

  for (const [fp, pageSet] of fingerprintPages.entries()) {
    if (pageSet.size >= minPagesRequired) {
      runningHeaderFingerprints.push(fp);
    }
  }
  const repeatingSet = new Set(runningHeaderFingerprints);

  for (const cand of candidates) {
    if (repeatingSet.has(cand.fp) && !blockRoles.has(cand.block.block_id)) {
      blockRoles.set(cand.block.block_id, 'running_header');
    }
  }

  let headerCount = 0;
  let pageNumberCount = 0;
  for (const role of blockRoles.values()) {
    if (role === 'running_header') headerCount++;
    else pageNumberCount++;
  }

  return {
    blockRoles,
    runningHeaderFingerprints,
    headerCount,
    pageNumberCount,
  };
}
