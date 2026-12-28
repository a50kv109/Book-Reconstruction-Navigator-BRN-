import type { ExtractedPage } from '../../types/extraction.ts';

export type PageCoverageClass =
  | 'digital_text'
  | 'scanned_page'
  | 'corrupted_text_layer'
  | 'mixed_page'
  | 'unknown';

export type OcrRoutingAction = 'use_native' | 'run_ocr' | 'redo_ocr' | 'review' | 'skip';

export interface PageTextCoverageMetrics {
  char_count: number;
  non_ws_chars: number;
  block_count: number;
  empty_block_count: number;
  null_char_count: number;
  replacement_char_count: number;
  pua_char_count: number;
  control_char_count: number;
  garbage_ratio: number;
  alpha_ratio: number;
  image_count: number;
  image_area_ratio: number;
}

export interface PageTextCoverageReport {
  page_index: number;
  classification: PageCoverageClass;
  recommended_action: OcrRoutingAction;
  metrics: PageTextCoverageMetrics;
  reasons: string[];
}

export interface DocumentCoverageSummary {
  page_count: number;
  counts: Record<PageCoverageClass, number>;
  ocr_candidate_pages: number[];
  redo_ocr_candidate_pages: number[];
  digital_pages: number[];
  mixed_pages: number[];
  unknown_pages: number[];
  pages: PageTextCoverageReport[];
}

function countMatching(str: string, re: RegExp): number {
  const m = str.match(re);
  return m ? m.length : 0;
}

function estimateImageAreaRatio(page: ExtractedPage): number {
  const pageArea = Math.max(0, page.page_width) * Math.max(0, page.page_height);
  if (pageArea <= 0 || page.images.length === 0) return 0;

  let total = 0;
  for (const img of page.images) {
    const w = Math.max(0, Math.min(page.page_width, img.bbox[2]) - Math.max(0, img.bbox[0]));
    const h = Math.max(0, Math.min(page.page_height, img.bbox[3]) - Math.max(0, img.bbox[1]));
    total += w * h;
  }
  return Math.min(1, Math.round((total / pageArea) * 10000) / 10000);
}

/**
 * Classifies a single extracted PDF page for intelligent OCR routing.
 * Ensures clean digital pages are NOT blindly sent to OCR, while scans and
 * corrupted layers (null bytes, replacement glyphs, PUA, control chars) are flagged.
 */
export function classifyPageTextCoverage(page: ExtractedPage): PageTextCoverageReport {
  const rawText = page.raw_text ?? '';
  const charCount = rawText.length;
  const nonWsText = rawText.replace(/\s+/g, '');
  const nonWsChars = nonWsText.length;

  const nullCharCount = countMatching(rawText, /\u0000/g);
  const replacementCharCount = countMatching(rawText, /\uFFFD/g);
  const puaCharCount = countMatching(rawText, /[\uE000-\uF8FF]/g);
  // Control chars excluding tab (\x09), LF (\x0a), CR (\x0d), and null (counted separately)
  const controlCharCount = countMatching(rawText, /[\x01-\x08\x0B\x0C\x0E-\x1F\x7F]/g);

  const garbageTotal = nullCharCount + replacementCharCount + puaCharCount + controlCharCount;
  const garbageRatio =
    nonWsChars > 0 ? Math.round((garbageTotal / nonWsChars) * 10000) / 10000 : 0;

  const alphaCount = countMatching(nonWsText, /[\p{L}]/gu);
  const alphaRatio =
    nonWsChars > 0 ? Math.round((alphaCount / nonWsChars) * 10000) / 10000 : 0;

  const blockCount = page.text_blocks.length;
  const emptyBlockCount = page.text_blocks.filter((b) => !b.text || !b.text.trim()).length;
  const imageCount = page.images.length;
  const imageAreaRatio = estimateImageAreaRatio(page);

  const metrics: PageTextCoverageMetrics = {
    char_count: charCount,
    non_ws_chars: nonWsChars,
    block_count: blockCount,
    empty_block_count: emptyBlockCount,
    null_char_count: nullCharCount,
    replacement_char_count: replacementCharCount,
    pua_char_count: puaCharCount,
    control_char_count: controlCharCount,
    garbage_ratio: garbageRatio,
    alpha_ratio: alphaRatio,
    image_count: imageCount,
    image_area_ratio: imageAreaRatio,
  };

  const reasons: string[] = [];

  if (page.page_width <= 0 || page.page_height <= 0) {
    reasons.push('Некорректные или нулевые размеры страницы.');
    return {
      page_index: page.page_index,
      classification: 'unknown',
      recommended_action: 'review',
      metrics,
      reasons,
    };
  }

  // Case 1: Scanned page — large raster image and absent/tiny text layer
  if (nonWsChars < 20 && imageCount > 0 && imageAreaRatio >= 0.35) {
    reasons.push(
      `Обнаружено крупное растровое изображение (${Math.round(imageAreaRatio * 100)}% площади) при минимальном текстовом слое (${nonWsChars} симв.).`,
    );
    return {
      page_index: page.page_index,
      classification: 'scanned_page',
      recommended_action: 'run_ocr',
      metrics,
      reasons,
    };
  }

  // Case 2: Blank or near-empty page without large images
  if (nonWsChars === 0 && imageCount === 0) {
    reasons.push('Нет текстового слоя и встроенных изображений (пустая или векторная страница).');
    return {
      page_index: page.page_index,
      classification: 'unknown',
      recommended_action: 'skip',
      metrics,
      reasons,
    };
  }

  // Case 3: Corrupted text layer — null/replacement/PUA/control anomalies or severely garbled encoding
  const hasSevereNullOrRepl =
    nullCharCount >= 3 ||
    replacementCharCount >= 3 ||
    garbageRatio >= 0.05 ||
    (blockCount >= 2 && emptyBlockCount / blockCount >= 0.5);
  const hasLowReadableChars = nonWsChars >= 40 && alphaRatio < 0.25 && garbageTotal > 0;

  if (hasSevereNullOrRepl || hasLowReadableChars) {
    if (nullCharCount > 0) reasons.push(`Обнаружены нулевые байты \\u0000: ${nullCharCount}.`);
    if (replacementCharCount > 0) reasons.push(`Обнаружены символы замены \\uFFFD: ${replacementCharCount}.`);
    if (puaCharCount > 0) reasons.push(`Символы Private Use Area: ${puaCharCount}.`);
    if (controlCharCount > 0) reasons.push(`Управляющие символы: ${controlCharCount}.`);
    if (garbageRatio >= 0.05) {
      reasons.push(`Высокая доля повреждённых символов (${(garbageRatio * 100).toFixed(1)}%).`);
    }
    if (blockCount >= 2 && emptyBlockCount / blockCount >= 0.5) {
      reasons.push(`Пустых текстовых блоков: ${emptyBlockCount} из ${blockCount}.`);
    }
    return {
      page_index: page.page_index,
      classification: 'corrupted_text_layer',
      recommended_action: 'redo_ocr',
      metrics,
      reasons,
    };
  }

  // Case 4: Mixed page — meaningful native text AND large raster graphics / embedded scans
  if (nonWsChars >= 20 && imageCount > 0 && imageAreaRatio >= 0.12) {
    reasons.push(
      `Содержит цифровой текст (${nonWsChars} симв.) и встроенную графику (${imageCount} шт., ${Math.round(imageAreaRatio * 100)}% площади).`,
    );
    if (garbageTotal > 0) {
      reasons.push(`Есть единичные проблемные глифы (${garbageTotal} шт.) — проверить визуально.`);
    }
    return {
      page_index: page.page_index,
      classification: 'mixed_page',
      recommended_action: 'use_native',
      metrics,
      reasons,
    };
  }

  // Case 5: Clean digital text (note minor isolated encoding warnings transparently)
  if (nonWsChars >= 20) {
    reasons.push(`Чистый текстовый слой (${nonWsChars} симв., ${blockCount} блоков). OCR не требуется.`);
    if (garbageTotal > 0) {
      reasons.push(`Единичные символы с предупреждением кодировки (${garbageTotal} шт.) — сверять с оригиналом.`);
    }
    return {
      page_index: page.page_index,
      classification: 'digital_text',
      recommended_action: 'use_native',
      metrics,
      reasons,
    };
  }

  // Remaining sparse content (<20 chars, small/no image)
  reasons.push(`Недостаточно данных для уверенной классификации (${nonWsChars} симв., ${imageCount} изобр.).`);
  return {
    page_index: page.page_index,
    classification: 'unknown',
    recommended_action: 'review',
    metrics,
    reasons,
  };
}

export function summarizeDocumentTextCoverage(pages: ExtractedPage[]): DocumentCoverageSummary {
  const counts: Record<PageCoverageClass, number> = {
    digital_text: 0,
    scanned_page: 0,
    corrupted_text_layer: 0,
    mixed_page: 0,
    unknown: 0,
  };

  const reports: PageTextCoverageReport[] = [];
  const ocrCandidatePages: number[] = [];
  const redoOcrCandidatePages: number[] = [];
  const digitalPages: number[] = [];
  const mixedPages: number[] = [];
  const unknownPages: number[] = [];

  for (const page of pages) {
    const report = classifyPageTextCoverage(page);
    reports.push(report);
    counts[report.classification]++;
    if (report.classification === 'scanned_page') ocrCandidatePages.push(page.page_index);
    else if (report.classification === 'corrupted_text_layer') redoOcrCandidatePages.push(page.page_index);
    else if (report.classification === 'digital_text') digitalPages.push(page.page_index);
    else if (report.classification === 'mixed_page') mixedPages.push(page.page_index);
    else unknownPages.push(page.page_index);
  }

  return {
    page_count: pages.length,
    counts,
    ocr_candidate_pages: ocrCandidatePages,
    redo_ocr_candidate_pages: redoOcrCandidatePages,
    digital_pages: digitalPages,
    mixed_pages: mixedPages,
    unknown_pages: unknownPages,
    pages: reports,
  };
}
