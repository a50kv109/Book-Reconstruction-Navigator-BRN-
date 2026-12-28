import { createHash } from 'node:crypto';
import type {
  AnchorValidationIssue,
  AnchorValidationResult,
  BBox,
  BookAnchor,
  NormalizedBBox,
  PageAnchor,
  RegionAnchor,
  TextAnchor,
} from '../../types/extraction.ts';

/**
 * Legacy M0.2 quote hash (32-hex prefix of SHA-256).
 * Preserved for backward compatibility with schemas/bookpackage/*.schema.json.
 */
export function computeQuoteHash(text: string): string {
  return createHash('sha256').update(text, 'utf8').digest('hex').slice(0, 32);
}

/**
 * Production contract quote hash (full 64-hex SHA-256).
 * Computed strictly from exact raw_text UTF-8 bytes without trimming or normalization (D-04, Q1 Option A).
 */
export function computeFullQuoteHash(rawText: string): string {
  return createHash('sha256').update(rawText, 'utf8').digest('hex');
}

export function buildPageAnchor(pageIndex: number, printedLabel?: string): PageAnchor {
  const anchor: PageAnchor = {
    anchor_type: 'page_anchor',
    page_index: pageIndex,
  };
  if (printedLabel) {
    anchor.printed_label = printedLabel;
  }
  return anchor;
}

export function buildRegionAnchor(pageIndex: number, normalizedBBox: NormalizedBBox): RegionAnchor {
  return {
    anchor_type: 'region_anchor',
    page_index: pageIndex,
    bbox: normalizedBBox,
  };
}

export function buildTextAnchor(
  pageIndex: number,
  blockId: string,
  text: string,
  charStart = 0,
  charEnd = text.length,
): TextAnchor {
  const safeStart = Math.max(0, Math.min(charStart, text.length));
  const safeEnd = Math.max(safeStart, Math.min(charEnd, text.length));
  const excerpt = text.slice(safeStart, safeEnd);
  return {
    anchor_type: 'text_anchor',
    page_index: pageIndex,
    block_id: blockId,
    char_start: safeStart,
    char_end: safeEnd,
    quote_hash: computeQuoteHash(excerpt),
  };
}

export interface AnchorValidationContext {
  pageCount: number;
  pageWidth?: number;
  pageHeight?: number;
  rawBBox?: BBox;
  sourceBlockText?: string;
  sourceBlockId?: string;
}

/**
 * Technical (deterministic) verification of BookPackage anchors.
 * Does NOT perform semantic review of content.
 * Note: semantic_anchor is intentionally not auto-generated in M1.1.
 */
export function validateAnchor(
  anchor: BookAnchor,
  context: AnchorValidationContext,
): AnchorValidationResult {
  const issues: AnchorValidationIssue[] = [];

  if (anchor.anchor_type === 'semantic_anchor') {
    issues.push({
      code: 'SEMANTIC_ANCHOR_DEFERRED',
      message: 'semantic_anchor не проверяется и не генерируется автоматически на этапе M1.1.',
    });
    return {
      anchor_type: anchor.anchor_type,
      valid: false,
      status: 'not_checked',
      issues,
    };
  }

  // Page existence check
  if (!Number.isInteger(anchor.page_index) || anchor.page_index < 0 || anchor.page_index >= context.pageCount) {
    issues.push({
      code: 'PAGE_OUT_OF_RANGE',
      message: `page_index=${anchor.page_index} выходит за диапазон [0, ${Math.max(0, context.pageCount - 1)}].`,
    });
  }

  if (anchor.anchor_type === 'region_anchor') {
    const [x0, y0, x1, y1] = anchor.bbox;
    if (
      !Number.isFinite(x0) ||
      !Number.isFinite(y0) ||
      !Number.isFinite(x1) ||
      !Number.isFinite(y1)
    ) {
      issues.push({
        code: 'BBOX_NON_FINITE',
        message: 'Координаты region_anchor содержат нечисловые значения.',
      });
    } else {
      if (x0 < 0 || y0 < 0 || x1 > 1 || y1 > 1) {
        issues.push({
          code: 'BBOX_OUT_OF_NORMALIZED_RANGE',
          message: `Нормализованный bbox [${x0}, ${y0}, ${x1}, ${y1}] выходит за пределы [0, 1].`,
        });
      }
      if (x1 <= x0 || y1 <= y0) {
        issues.push({
          code: 'BBOX_INVERTED_OR_EMPTY',
          message: `Некорректная геометрия bbox [${x0}, ${y0}, ${x1}, ${y1}]: требуется x1 > x0 и y1 > y0.`,
        });
      }
    }

    if (
      context.rawBBox &&
      context.pageWidth !== undefined &&
      context.pageHeight !== undefined
    ) {
      const [rx0, ry0, rx1, ry1] = context.rawBBox;
      if (rx0 < -0.5 || ry0 < -0.5 || rx1 > context.pageWidth + 0.5 || ry1 > context.pageHeight + 0.5) {
        issues.push({
          code: 'RAW_BBOX_OUT_OF_PAGE',
          message: `Исходный bbox [${rx0}, ${ry0}, ${rx1}, ${ry1}] выходит за границы страницы ${context.pageWidth}x${context.pageHeight}.`,
        });
      }
    }
  }

  if (anchor.anchor_type === 'text_anchor') {
    if (!anchor.block_id || !anchor.block_id.trim()) {
      issues.push({
        code: 'TEXT_ANCHOR_MISSING_BLOCK_ID',
        message: 'text_anchor не содержит ссылки block_id.',
      });
    } else if (context.sourceBlockId && anchor.block_id !== context.sourceBlockId) {
      issues.push({
        code: 'TEXT_ANCHOR_BLOCK_MISMATCH',
        message: `block_id "${anchor.block_id}" не совпадает с исходным блоком "${context.sourceBlockId}".`,
      });
    }

    if (anchor.char_start < 0 || anchor.char_end <= anchor.char_start) {
      issues.push({
        code: 'TEXT_ANCHOR_INVALID_RANGE',
        message: `Некорректный символьный диапазон [${anchor.char_start}, ${anchor.char_end}].`,
      });
    }

    if (context.sourceBlockText !== undefined) {
      if (anchor.char_end > context.sourceBlockText.length) {
        issues.push({
          code: 'TEXT_ANCHOR_RANGE_OUT_OF_TEXT',
          message: `char_end=${anchor.char_end} превышает длину текста блока (${context.sourceBlockText.length}).`,
        });
      } else {
        const expectedHash = computeQuoteHash(
          context.sourceBlockText.slice(anchor.char_start, anchor.char_end),
        );
        if (anchor.quote_hash !== expectedHash) {
          issues.push({
            code: 'TEXT_ANCHOR_HASH_MISMATCH',
            message: 'quote_hash не совпадает с текстом исходного блока.',
          });
        }
      }
    }
  }

  const valid = issues.length === 0;
  return {
    anchor_type: anchor.anchor_type,
    valid,
    status: valid ? 'passed' : 'failed',
    issues,
  };
}
