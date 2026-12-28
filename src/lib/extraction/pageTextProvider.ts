import type { ExtractionMethod } from '../../types/extraction.ts';

export interface PageTextPayload {
  pageIndex: number;
  text: string;
  method: ExtractionMethod;
  confidence: number | null;
}

/**
 * Unified abstraction allowing native PDF text extraction now and OCR fallback later.
 */
export interface PageTextProvider {
  readonly method: ExtractionMethod;
  isAvailable(): boolean;
  extractPageText(pageIndex: number, nativeText: string): PageTextPayload;
}

export class NativePdfTextProvider implements PageTextProvider {
  readonly method: ExtractionMethod = 'native_pdf_text';

  isAvailable(): boolean {
    return true;
  }

  extractPageText(pageIndex: number, nativeText: string): PageTextPayload {
    return {
      pageIndex,
      text: nativeText,
      method: this.method,
      confidence: nativeText.trim().length > 0 ? 1.0 : null,
    };
  }
}

/**
 * Reserved contract for future OCR integration (Tesseract / PaddleOCR).
 * Not implemented in M1.1.
 */
export class OcrFallbackProvider implements PageTextProvider {
  readonly method: ExtractionMethod = 'ocr_fallback';

  isAvailable(): boolean {
    return false;
  }

  extractPageText(_pageIndex: number, _nativeText: string): PageTextPayload {
    throw new Error('ocr_fallback не реализован на этапе M1.1 (зарезервированный контракт).');
  }
}
