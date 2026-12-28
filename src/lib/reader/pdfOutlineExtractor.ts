import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';
import type { PdfBookmarkItem } from '../../types/dualRepresentation.ts';

interface RawOutlineNode {
  title?: string;
  dest?: string | Array<unknown> | null;
  items?: RawOutlineNode[];
}

/**
 * Safely extracts real PDF bookmarks (Outline) and attempts to resolve each destination
 * to an actual 0-based PDF page_index. Never fabricates page indices on broken destinations.
 */
export async function extractPdfBookmarks(pdfBuffer: Buffer): Promise<PdfBookmarkItem[]> {
  if (!pdfBuffer || pdfBuffer.length === 0) return [];
  if (pdfBuffer.subarray(0, 5).toString('ascii') !== '%PDF-') return [];

  const loadingTask = pdfjsLib.getDocument({
    data: new Uint8Array(pdfBuffer),
    useSystemFonts: true,
    disableFontFace: true,
    verbosity: 0,
  });

  try {
    const doc = await loadingTask.promise;
    const outline = (await doc.getOutline().catch(() => null)) as RawOutlineNode[] | null;
    if (!outline || !Array.isArray(outline) || outline.length === 0) {
      return [];
    }

    const result: PdfBookmarkItem[] = [];

    async function walk(nodes: RawOutlineNode[], level: number) {
      for (const node of nodes) {
        const title = typeof node.title === 'string' ? node.title.trim() : '';
        if (title) {
          let pageIndex: number | null = null;
          let rawDestRef: string | null = null;
          let resolutionError: string | null = null;

          try {
            let dest: Array<unknown> | null = null;
            if (typeof node.dest === 'string') {
              rawDestRef = `named:${node.dest}`;
              dest = (await doc.getDestination(node.dest)) as Array<unknown> | null;
            } else if (Array.isArray(node.dest)) {
              dest = node.dest;
              const first = dest[0] as { num?: number; gen?: number } | undefined;
              if (first && typeof first.num === 'number') {
                rawDestRef = `obj:${first.num}:${first.gen ?? 0}`;
              }
            }
            if (dest && dest.length > 0 && dest[0]) {
              const resolved = await doc.getPageIndex(dest[0] as Parameters<typeof doc.getPageIndex>[0]);
              if (Number.isInteger(resolved) && resolved >= 0 && resolved < doc.numPages) {
                pageIndex = resolved;
              } else {
                resolutionError = `Недопустимый индекс страницы: ${String(resolved)}`;
              }
            } else {
              resolutionError = 'Отсутствует целевой объект страницы в закладке PDF.';
            }
          } catch (err) {
            resolutionError = err instanceof Error ? err.message : 'Ошибка разрешения ссылки закладки PDF.';
          }

          result.push({
            title,
            page_index: pageIndex,
            level: Math.min(3, Math.max(1, level)),
            raw_dest_ref: rawDestRef,
            resolution_error: resolutionError,
          });
        }

        if (Array.isArray(node.items) && node.items.length > 0) {
          await walk(node.items, level + 1);
        }
      }
    }

    await walk(outline, 1);
    return result;
  } finally {
    await loadingTask.destroy();
  }
}
