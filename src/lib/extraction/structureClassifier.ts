import type {
  BBox,
  DetectedElementKind,
  FontInformation,
  VerificationStatus,
} from '../../types/extraction.ts';

export interface ClassificationResult {
  detected_kind: DetectedElementKind;
  verification_status: VerificationStatus;
  classification_reason: string;
}

const CAPTION_RE = /^(рис\.?|рисунок|табл\.?|таблица|схема|диаграмма|иллюстрация|fig\.?|figure|table)\s*\d+/i;
const BULLET_RE = /^(?:[•◦▪■–—\-*])\s+\S/;
const NUMBERED_SECTION_RE = /^\d+(?:\.\d+){1,4}\.?\s+\S/;
const NUMBERED_CHAPTER_RE = /^(?:глава|раздел|часть|приложение)\s+[IVXLC\d]+/i;
const NUMBERED_ITEM_RE = /^(?:\d+[.)]|[a-zа-я][.)])\s+\S/i;
const FORMULA_HINT_RE = /[=∑∫√Δ≈≤≥≠→←×÷±²³·]/;

/**
 * Physical & geometric layout classifier (NOT semantic understanding).
 * Intentionally avoids declaring large-font text a verified chapter without corroborating review.
 */
export function classifyTextBlock(params: {
  text: string;
  bbox: BBox;
  pageHeight: number;
  pageWidth: number;
  font: FontInformation;
  medianBodyFontSize: number;
  lineCount: number;
  columnSpread: boolean;
}): ClassificationResult {
  const { text, bbox, pageHeight, font, medianBodyFontSize, lineCount, columnSpread } = params;
  const trimmed = text.trim();
  const [x0, y0, , y1] = bbox;
  const isNearTop = y0 < pageHeight * 0.068;
  const isNearBottom = y1 > pageHeight * 0.935;

  // Running header / footer detection
  if (
    (isNearTop || isNearBottom) &&
    font.size <= medianBodyFontSize * 0.95 &&
    lineCount <= 2 &&
    trimmed.length <= 140
  ) {
    return {
      detected_kind: 'header_footer',
      verification_status: 'verified',
      classification_reason: `Колонтитул или номер страницы в краевой зоне (${isNearTop ? 'верх' : 'низ'}), шрифт ${font.size} pt.`,
    };
  }

  // Captions near figures or tables
  if (CAPTION_RE.test(trimmed)) {
    return {
      detected_kind: 'caption',
      verification_status: 'verified',
      classification_reason: 'Явный префикс подписи (Рисунок / Рис. / Таблица / Табл. / Fig.).',
    };
  }

  // Tabular rows (multiple spaced column segments or box/pipe formatting)
  if (columnSpread || (trimmed.includes(' | ') && lineCount <= 2) || /\t/.test(trimmed)) {
    return {
      detected_kind: 'table_row',
      verification_status: 'ambiguous',
      classification_reason: 'Несколько горизонтально разнесённых колонок в одной строке (кандидат в строку таблицы; требует проверки таблицы на этапе M1.2/M2).',
    };
  }

  // Bullet lists
  if (BULLET_RE.test(trimmed)) {
    return {
      detected_kind: 'list_item',
      verification_status: 'verified',
      classification_reason: 'Маркер маркированного списка в начале блока.',
    };
  }

  // Strong heading candidates (large font, bold, or explicit chapter/section prefix)
  const isSignificantlyLarger = font.size >= medianBodyFontSize * 1.22;
  const isSlightlyLargerBold = font.is_bold && font.size >= medianBodyFontSize * 1.05;
  const looksLikeHeadingLength = lineCount <= 3 && trimmed.length <= 160;

  if (looksLikeHeadingLength && (NUMBERED_CHAPTER_RE.test(trimmed) || NUMBERED_SECTION_RE.test(trimmed))) {
    if (isSignificantlyLarger || font.is_bold) {
      return {
        detected_kind: 'heading',
        verification_status: 'ambiguous',
        classification_reason: `Нумерованный заголовок (шрифт ${font.size} pt${font.is_bold ? ', полужирный' : ''}). Не подтверждён как глава до проверки оглавления и смыслового анализа.`,
      };
    }
    return {
      detected_kind: 'numbered_item',
      verification_status: 'unverified',
      classification_reason: 'Нумерованный префикс раздела или пункта без выраженного выделения шрифтом.',
    };
  }

  if (looksLikeHeadingLength && (isSignificantlyLarger || isSlightlyLargerBold)) {
    return {
      detected_kind: 'heading',
      verification_status: 'ambiguous',
      classification_reason: `Крупный/полужирный шрифт (${font.size} pt при базовом ${medianBodyFontSize} pt). Только по размеру шрифта заголовок не считается подтверждённой главой.`,
    };
  }

  // Standalone formula candidates (avoid matching long narrative prose with inline variables)
  const mathHits = (trimmed.match(new RegExp(FORMULA_HINT_RE.source, 'g')) ?? []).length;
  const wordCount = trimmed.split(/\s+/).filter((w) => /[A-Za-zА-Яа-я]{4,}/.test(w)).length;
  if (
    lineCount <= 3 &&
    trimmed.length <= 110 &&
    wordCount <= 4 &&
    ((font.is_monospace && mathHits >= 1) || (mathHits >= 2 && trimmed.includes('=')) || (trimmed.includes('=') && x0 > 70 && trimmed.length <= 70))
  ) {
    return {
      detected_kind: 'formula',
      verification_status: 'ambiguous',
      classification_reason: 'Признаки математической формулы (операторы/спецсимволы, короткая строка или моноширинный шрифт).',
    };
  }

  // Numbered list items / exercises
  if (NUMBERED_ITEM_RE.test(trimmed)) {
    return {
      detected_kind: 'numbered_item',
      verification_status: 'unverified',
      classification_reason: 'Нумерованный элемент списка или задачи в начале блока.',
    };
  }

  // Default body paragraph
  return {
    detected_kind: 'paragraph',
    verification_status: trimmed.length >= 20 ? 'verified' : 'unverified',
    classification_reason:
      trimmed.length >= 20
        ? `Обычный текстовый блок базового кегля (${font.size} pt).`
        : 'Короткий текстовый фрагмент без однозначных признаков заголовка или подписи.',
  };
}
