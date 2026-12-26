import type { NormalizedBBox } from '../../types/extraction';
import type { ReaderBlock, ReaderTocEntry } from '../../types/dualRepresentation';

export interface FlattenedTocItem {
  tocId: string;
  parentTocId: string | null;
  ancestorTocIds: string[];
  depth: number;
  entry: ReaderTocEntry;
}

export interface TocNavigationResolution {
  tocId: string;
  nodeId: string | null;
  pageIndex: number | null;
  bbox: NormalizedBBox | null;
  hasVerifiedRegion: boolean;
  resolutionMethod: 'exact_node_id' | 'heading_title_match' | 'page_only' | 'unresolved';
}

export interface BlockTocMapping {
  tocId: string;
  title: string;
  ancestorTocIds: string[];
  pageIndex: number;
}

export interface BlockViewportMeasurement {
  nodeId: string;
  pageIndex: number;
  top: number;
  bottom: number;
}

function normalizeMatchText(raw: string): string {
  return raw
    .replace(/\s+/g, ' ')
    .replace(/[.,:;!?]+$/g, '')
    .trim()
    .toLowerCase();
}

/**
 * Flattens a nested ReaderTocEntry tree in pre-order while preserving parent/ancestor relationships.
 */
export function flattenTocEntries(
  entries: ReaderTocEntry[],
  parentTocId: string | null = null,
  ancestorTocIds: string[] = [],
  depth = 0,
): FlattenedTocItem[] {
  const out: FlattenedTocItem[] = [];
  for (const entry of entries) {
    const nextAncestors = parentTocId ? [...ancestorTocIds, parentTocId] : [...ancestorTocIds];
    out.push({
      tocId: entry.toc_id,
      parentTocId,
      ancestorTocIds: nextAncestors,
      depth,
      entry,
    });
    if (entry.children && entry.children.length > 0) {
      out.push(...flattenTocEntries(entry.children, entry.toc_id, nextAncestors, depth + 1));
    }
  }
  return out;
}

/**
 * Resolves a TOC item to its exact Reader node_id, PDF page_index, and verified bbox anchor.
 * Never fabricates approximate coordinates when no verified node/heading exists.
 */
export function resolveTocNavigationTarget(
  entry: ReaderTocEntry,
  blocks: ReaderBlock[],
): TocNavigationResolution {
  // 1. Exact node_id lookup (preferred, deterministic)
  if (entry.node_id) {
    const exact = blocks.find((b) => b.node_id === entry.node_id);
    if (exact) {
      return {
        tocId: entry.toc_id,
        nodeId: exact.node_id,
        pageIndex: exact.page_index,
        bbox: exact.anchor.normalized_bbox,
        hasVerifiedRegion: true,
        resolutionMethod: 'exact_node_id',
      };
    }
  }

  // 2. Deterministic heading title match on the target pdf_page_index (when node_id is null or filtered)
  if (entry.pdf_page_index !== null) {
    const normalizedEntryTitle = normalizeMatchText(entry.title);
    const matchingHeading = blocks.find(
      (b) =>
        b.kind === 'heading' &&
        b.page_index === entry.pdf_page_index &&
        normalizeMatchText(b.text) === normalizedEntryTitle,
    );
    if (matchingHeading) {
      return {
        tocId: entry.toc_id,
        nodeId: matchingHeading.node_id,
        pageIndex: matchingHeading.page_index,
        bbox: matchingHeading.anchor.normalized_bbox,
        hasVerifiedRegion: true,
        resolutionMethod: 'heading_title_match',
      };
    }

    // 3. Honest page-only fallback: jump to PDF page without inventing a fake bbox
    return {
      tocId: entry.toc_id,
      nodeId: entry.node_id,
      pageIndex: entry.pdf_page_index,
      bbox: null,
      hasVerifiedRegion: false,
      resolutionMethod: 'page_only',
    };
  }

  return {
    tocId: entry.toc_id,
    nodeId: entry.node_id,
    pageIndex: null,
    bbox: null,
    hasVerifiedRegion: false,
    resolutionMethod: 'unresolved',
  };
}

/**
 * Maps every ReaderBlock in reading order to its owning TOC item for smooth reverse scroll sync.
 */
export function buildBlockToTocMap(
  blocks: ReaderBlock[],
  tocEntries: ReaderTocEntry[],
): Map<string, BlockTocMapping> {
  const flatToc = flattenTocEntries(tocEntries);
  const byNodeId = new Map<string, FlattenedTocItem>();
  const byPageAndTitle = new Map<string, FlattenedTocItem>();
  const byPage = new Map<number, FlattenedTocItem[]>();

  for (const item of flatToc) {
    if (item.entry.node_id && !byNodeId.has(item.entry.node_id)) {
      byNodeId.set(item.entry.node_id, item);
    }
    if (item.entry.pdf_page_index !== null) {
      const key = `${item.entry.pdf_page_index}:${normalizeMatchText(item.entry.title)}`;
      if (!byPageAndTitle.has(key)) {
        byPageAndTitle.set(key, item);
      }
      const list = byPage.get(item.entry.pdf_page_index) ?? [];
      list.push(item);
      byPage.set(item.entry.pdf_page_index, list);
    }
  }

  const result = new Map<string, BlockTocMapping>();
  let currentToc: FlattenedTocItem | null = null;

  for (const block of blocks) {
    const direct = byNodeId.get(block.node_id);
    if (direct) {
      currentToc = direct;
    } else if (block.kind === 'heading') {
      const titleMatch = byPageAndTitle.get(
        `${block.page_index}:${normalizeMatchText(block.text)}`,
      );
      if (titleMatch) {
        currentToc = titleMatch;
      }
    } else if (!currentToc) {
      // Only initialize from page-level TOC match if block is already at/past that page
      const pageItems = byPage.get(block.page_index);
      if (pageItems && pageItems.length > 0) {
        currentToc = pageItems[0];
      }
    }

    if (currentToc) {
      result.set(block.node_id, {
        tocId: currentToc.tocId,
        title: currentToc.entry.title,
        ancestorTocIds: currentToc.ancestorTocIds,
        pageIndex: currentToc.entry.pdf_page_index ?? block.page_index,
      });
    }
  }

  return result;
}

/**
 * Computes the target scrollTop strictly inside an internal scroll container
 * so the selected heading sits cleanly near the top without scrolling window/document.
 */
export function computeScrollTopInsideContainer(params: {
  containerTop: number;
  containerScrollTop: number;
  elementTop: number;
  paddingTop?: number;
}): number {
  const padding = params.paddingTop ?? 16;
  const raw = params.containerScrollTop + (params.elementTop - params.containerTop) - padding;
  return Math.max(0, Math.round(raw));
}

/**
 * Computes scrollTop inside the Original PDF viewport to bring a verified normalized_bbox into view.
 */
export function computePdfTargetScrollTop(params: {
  containerHeight: number;
  pageContentHeight: number;
  bbox: NormalizedBBox;
  paddingTop?: number;
}): number {
  if (params.pageContentHeight <= params.containerHeight || params.pageContentHeight <= 0) {
    return 0;
  }
  const paddingTop = params.paddingTop ?? 56;
  const y0 = Math.max(0, Math.min(1, params.bbox[1]));
  const raw = y0 * params.pageContentHeight - paddingTop;
  const maxScroll = Math.max(0, params.pageContentHeight - params.containerHeight);
  return Math.max(0, Math.min(maxScroll, Math.round(raw)));
}

/**
 * Finds the ReaderBlock closest to the active reading line near the top of the Reader viewport.
 */
export function findVisibleNodeAtViewportTop(
  measurements: BlockViewportMeasurement[],
  containerTop: number,
  readingLineOffsetPx = 44,
): BlockViewportMeasurement | null {
  if (measurements.length === 0) return null;
  const anchorY = containerTop + readingLineOffsetPx;

  // Prefer the block currently spanning the reading line
  for (const m of measurements) {
    if (m.top <= anchorY && m.bottom >= anchorY) {
      return m;
    }
  }

  // Otherwise choose the first block just below the reading line, or the last block above it
  for (const m of measurements) {
    if (m.top >= anchorY) {
      return m;
    }
  }

  return measurements[measurements.length - 1];
}
