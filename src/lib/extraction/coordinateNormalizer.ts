import type { BBox, NormalizedBBox } from '../../types/extraction.ts';

function round4(n: number): number {
  return Math.round(n * 10000) / 10000;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/**
 * CoordinateNormalizer — converts PDF user-space coordinates (bottom-left origin)
 * to page viewport coordinates (top-left origin, PDF points) and normalized [0..1] bbox.
 */
export class CoordinateNormalizer {
  static readonly EPSILON = 0.5;

  pdfRectToTopLeft(
    x0: number,
    y0Pdf: number,
    x1: number,
    y1Pdf: number,
    pageHeight: number,
  ): BBox {
    const minX = Math.min(x0, x1);
    const maxX = Math.max(x0, x1);
    const topY = pageHeight - Math.max(y0Pdf, y1Pdf);
    const botY = pageHeight - Math.min(y0Pdf, y1Pdf);
    return [round2(minX), round2(topY), round2(maxX), round2(botY)];
  }

  normalize(bbox: BBox, pageWidth: number, pageHeight: number): NormalizedBBox {
    if (pageWidth <= 0 || pageHeight <= 0) {
      return [0, 0, 0, 0];
    }
    const clamp = (v: number) => Math.max(0, Math.min(1, v));
    return [
      round4(clamp(bbox[0] / pageWidth)),
      round4(clamp(bbox[1] / pageHeight)),
      round4(clamp(bbox[2] / pageWidth)),
      round4(clamp(bbox[3] / pageHeight)),
    ];
  }

  isWithinBounds(bbox: BBox, pageWidth: number, pageHeight: number): boolean {
    const [x0, y0, x1, y1] = bbox;
    return (
      Number.isFinite(x0) &&
      Number.isFinite(y0) &&
      Number.isFinite(x1) &&
      Number.isFinite(y1) &&
      x0 >= -CoordinateNormalizer.EPSILON &&
      y0 >= -CoordinateNormalizer.EPSILON &&
      x1 <= pageWidth + CoordinateNormalizer.EPSILON &&
      y1 <= pageHeight + CoordinateNormalizer.EPSILON &&
      x1 > x0 &&
      y1 > y0
    );
  }

  clampToPage(bbox: BBox, pageWidth: number, pageHeight: number): BBox {
    const x0 = Math.max(0, Math.min(pageWidth, bbox[0]));
    const y0 = Math.max(0, Math.min(pageHeight, bbox[1]));
    const x1 = Math.max(x0, Math.min(pageWidth, bbox[2]));
    const y1 = Math.max(y0, Math.min(pageHeight, bbox[3]));
    return [round2(x0), round2(y0), round2(x1), round2(y1)];
  }

  /**
   * Transforms a 1x1 unit image square [0,0]->[1,1] through a 6-element PDF CTM
   * [a, b, c, d, e, f] into top-left PDF page coordinates.
   */
  ctmToImageBBox(ctm: readonly number[], pageHeight: number): BBox {
    const [a, b, c, d, e, f] = ctm;
    const corners: Array<[number, number]> = [
      [e, f],
      [a + e, b + f],
      [c + e, d + f],
      [a + c + e, b + d + f],
    ];
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const [cx, cy] of corners) {
      if (cx < minX) minX = cx;
      if (cx > maxX) maxX = cx;
      if (cy < minY) minY = cy;
      if (cy > maxY) maxY = cy;
    }
    return this.pdfRectToTopLeft(minX, minY, maxX, maxY, pageHeight);
  }
}
