import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';
import { CoordinateNormalizer } from './coordinateNormalizer.ts';
import { detectTextLanguageHint } from './languageDetector.ts';
import { buildPageAnchor, buildRegionAnchor, buildTextAnchor, validateAnchor } from './anchorService.ts';
import { classifyTextBlock } from './structureClassifier.ts';
import { encodePixelsToPng } from './pngEncoder.ts';
import { NativePdfTextProvider, type PageTextProvider } from './pageTextProvider.ts';
import { buildBookPackagePreview } from './bookPackageMapper.ts';
import type {
  BBox,
  DetectedElementKind,
  ExtractedImage,
  ExtractedPage,
  ExtractedTextBlock,
  ExtractionCapabilities,
  ExtractionDocument,
  ExtractionDocumentMetadata,
  ExtractionSummary,
  FontInformation,
  VerificationStatus,
} from '../../types/extraction.ts';

export const EXTRACTION_VERSION = '1.1.1';

type PdfJsDoc = Awaited<ReturnType<typeof pdfjsLib.getDocument>['promise']>;
type PdfJsPage = Awaited<ReturnType<PdfJsDoc['getPage']>>;

interface TextRun {
  str: string;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  baselineY: number;
  fontSize: number;
  fontName: string;
  fontInfo: FontInformation;
}

interface VisualLine {
  runs: TextRun[];
  text: string;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  baselineY: number;
  dominantFont: FontInformation;
  columnSpread: boolean;
}

export interface ExtractionOptions {
  sourceFileName: string;
  sourcePdfPath?: string;
  outputDir?: string;
  renderPreviews?: boolean;
  extractImages?: boolean;
  textProvider?: PageTextProvider;
}

function multiplyCtm(m1: number[], m2: number[]): number[] {
  return [
    m1[0] * m2[0] + m1[2] * m2[1],
    m1[1] * m2[0] + m1[3] * m2[1],
    m1[0] * m2[2] + m1[2] * m2[3],
    m1[1] * m2[2] + m1[3] * m2[3],
    m1[0] * m2[4] + m1[2] * m2[5] + m1[4],
    m1[1] * m2[4] + m1[3] * m2[5] + m1[5],
  ];
}

function applyAffineTransform(x: number, y: number, m: readonly number[]): [number, number] {
  return [x * m[0] + y * m[2] + m[4], x * m[1] + y * m[3] + m[5]];
}

function rectToDisplayBBox(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  viewportTransform: readonly number[],
): BBox {
  const corners = [
    applyAffineTransform(x0, y0, viewportTransform),
    applyAffineTransform(x1, y0, viewportTransform),
    applyAffineTransform(x0, y1, viewportTransform),
    applyAffineTransform(x1, y1, viewportTransform),
  ];
  const xs = corners.map((c) => c[0]);
  const ys = corners.map((c) => c[1]);
  return [
    Math.round(Math.min(...xs) * 100) / 100,
    Math.round(Math.min(...ys) * 100) / 100,
    Math.round(Math.max(...xs) * 100) / 100,
    Math.round(Math.max(...ys) * 100) / 100,
  ];
}

function parseFontFlags(rawFontName: string): FontInformation {
  const cleaned = rawFontName.replace(/^[A-Z]{6}\+/, '').trim() || 'Unknown';
  const lower = cleaned.toLowerCase();
  return {
    name: cleaned,
    size: 10,
    is_bold: lower.includes('bold') || lower.includes('demi') || lower.includes('semibold') || lower.includes('heavy'),
    is_italic: lower.includes('italic') || lower.includes('oblique'),
    is_monospace: lower.includes('mono') || lower.includes('courier') || lower.includes('consolas'),
  };
}

function safeCommandVersion(cmd: string, args: string[]): string | null {
  try {
    return execFileSync(cmd, args, { encoding: 'utf8', timeout: 5000 }).trim().split(/\r?\n/)[0] || 'available';
  } catch {
    return null;
  }
}

export function detectExtractionCapabilities(): ExtractionCapabilities {
  const pythonVersion = safeCommandVersion('python3', ['--version']);
  let pymupdfAvailable = false;
  if (pythonVersion) {
    try {
      execFileSync('python3', ['-c', 'import fitz'], { stdio: 'ignore', timeout: 5000 });
      pymupdfAvailable = true;
    } catch {
      pymupdfAvailable = false;
    }
  }
  const ghostscriptVersion = safeCommandVersion('gs', ['--version']);
  const pdfjsVersion = typeof pdfjsLib.version === 'string' ? pdfjsLib.version : 'installed';

  return {
    pymupdfAvailable,
    pythonVersion,
    ghostscriptAvailable: Boolean(ghostscriptVersion),
    ghostscriptVersion,
    activeEngine: pymupdfAvailable ? 'pymupdf' : 'pdfjs_dist_node',
    pdfjsVersion,
    ocrFallbackImplemented: false,
    ocrFallbackNote: 'Контракт PageTextProvider (ocr_fallback) подготовлен, OCR-движок будет подключён позже.',
    aamLayerReady: true,
    pymupdfLimitationNote: pymupdfAvailable
      ? null
      : 'В текущем контейнере Google AI Studio отсутствуют pip и модуль PyMuPDF (fitz). Для реального извлечения структуры используется pdfjs-dist (Node.js) + Ghostscript для рендеринга страниц. Готовая реализация на PyMuPDF находится в backend/app/pdf_extraction/ для локального запуска.',
  };
}

/**
 * 1. PdfDocumentReader — opens a PDF buffer safely without mutating the source bytes.
 */
export class PdfDocumentReader {
  async open(buffer: Buffer): Promise<{
    doc: PdfJsDoc;
    loadingTask: ReturnType<typeof pdfjsLib.getDocument>;
  }> {
    if (!buffer || buffer.length === 0) {
      throw new Error('PDF буфер пуст.');
    }
    const header = buffer.subarray(0, 5).toString('ascii');
    if (header !== '%PDF-') {
      throw new Error('Некорректный PDF: отсутствует сигнатура %PDF-.');
    }
    const loadingTask = pdfjsLib.getDocument({
      data: new Uint8Array(buffer),
      useSystemFonts: true,
      disableFontFace: true,
      verbosity: 0,
    });
    const doc = await loadingTask.promise;
    return { doc, loadingTask };
  }
}

/**
 * 2. PdfMetadataExtractor — extracts real PDF /Info metadata.
 */
export class PdfMetadataExtractor {
  async extract(doc: PdfJsDoc): Promise<ExtractionDocumentMetadata> {
    const meta = await doc.getMetadata().catch(() => null);
    const info = (meta?.info ?? {}) as Record<string, unknown>;
    const str = (key: string): string | undefined => {
      const val = info[key];
      return typeof val === 'string' && val.trim().length > 0 ? val.trim() : undefined;
    };
    return {
      title: str('Title'),
      author: str('Author'),
      subject: str('Subject'),
      keywords: str('Keywords'),
      creator: str('Creator'),
      producer: str('Producer'),
      creation_date: str('CreationDate'),
      mod_date: str('ModDate'),
      pdf_format_version: str('PDFFormatVersion'),
      is_encrypted: Boolean(info.EncryptFilterName),
    };
  }
}

/**
 * 3. TextBlockExtractor — groups real PDF text runs into reading-order visual lines & structural blocks.
 */
export class TextBlockExtractor {
  private readonly normalizer: CoordinateNormalizer;
  private readonly textProvider: PageTextProvider;

  constructor(
    normalizer: CoordinateNormalizer,
    textProvider: PageTextProvider,
  ) {
    this.normalizer = normalizer;
    this.textProvider = textProvider;
  }

  async extractBlocks(params: {
    page: PdfJsPage;
    pageIndex: number;
    pageWidth: number;
    pageHeight: number;
    pageCount: number;
    viewportTransform: readonly number[];
  }): Promise<{ blocks: ExtractedTextBlock[]; rawText: string }> {
    const { page, pageIndex, pageWidth, pageHeight, pageCount, viewportTransform } = params;
    const textContent = await page.getTextContent({ includeMarkedContent: false });

    const runs: TextRun[] = [];
    for (const rawItem of textContent.items) {
      if (!('str' in rawItem)) continue;
      const str = rawItem.str;
      if (!str || !str.trim()) continue;

      const t = rawItem.transform;
      const fontSize = Math.max(4, Math.round((Math.hypot(t[0], t[1]) || rawItem.height || 10) * 10) / 10);
      const runWidth = rawItem.width > 0 ? rawItem.width : Math.max(fontSize * 0.45 * str.length, 2);
      const runHeight = rawItem.height > 0 ? rawItem.height : fontSize;

      const tx = t[4];
      const ty = t[5];
      const pdfYTop = ty + runHeight * 0.85;
      const pdfYBot = ty - runHeight * 0.18;
      const bbox = rectToDisplayBBox(tx, pdfYBot, tx + runWidth, pdfYTop, viewportTransform);
      const [, baselineDisplayY] = applyAffineTransform(tx, ty, viewportTransform);

      let resolvedFontName = rawItem.fontName || 'Unknown';
      try {
        const fontObj = page.commonObjs.get(rawItem.fontName) as { name?: string } | undefined;
        if (fontObj?.name) resolvedFontName = fontObj.name;
      } catch {
        // Fallback to fontName key
      }
      const styleInfo = textContent.styles[rawItem.fontName] as { fontFamily?: string } | undefined;
      if (resolvedFontName.startsWith('g_d') && styleInfo?.fontFamily) {
        resolvedFontName = styleInfo.fontFamily;
      }

      const fontInfo = parseFontFlags(resolvedFontName);
      fontInfo.size = fontSize;

      runs.push({
        str,
        x0: bbox[0],
        y0: bbox[1],
        x1: bbox[2],
        y1: bbox[3],
        baselineY: Math.round(baselineDisplayY * 100) / 100,
        fontSize,
        fontName: resolvedFontName,
        fontInfo,
      });
    }

    if (runs.length === 0) {
      return { blocks: [], rawText: '' };
    }

    // Estimate median body font size on this page (weighted by char length)
    const sizeBuckets = new Map<number, number>();
    for (const r of runs) {
      const bucket = Math.round(r.fontSize * 2) / 2;
      sizeBuckets.set(bucket, (sizeBuckets.get(bucket) ?? 0) + r.str.trim().length);
    }
    let medianBodyFontSize = 10;
    let maxWeight = -1;
    for (const [sz, wt] of sizeBuckets.entries()) {
      if (wt > maxWeight) {
        maxWeight = wt;
        medianBodyFontSize = sz;
      }
    }

    // Group runs into visual lines sorted top-to-bottom, left-to-right
    runs.sort((a, b) => {
      if (Math.abs(a.baselineY - b.baselineY) > Math.max(2.5, Math.min(a.fontSize, b.fontSize) * 0.42)) {
        return a.baselineY - b.baselineY;
      }
      return a.x0 - b.x0;
    });

    const lineGroups: TextRun[][] = [];
    for (const run of runs) {
      const current = lineGroups[lineGroups.length - 1];
      if (!current) {
        lineGroups.push([run]);
        continue;
      }
      const refRun = current[0];
      const tol = Math.max(2.8, Math.min(refRun.fontSize, run.fontSize) * 0.45);
      if (Math.abs(run.baselineY - refRun.baselineY) <= tol) {
        current.push(run);
      } else {
        lineGroups.push([run]);
      }
    }

    const lines: VisualLine[] = lineGroups.map((lineRuns) => {
      lineRuns.sort((a, b) => a.x0 - b.x0);
      let text = '';
      let columnSpread = false;
      let maxGap = 0;

      for (let i = 0; i < lineRuns.length; i++) {
        const cur = lineRuns[i];
        if (i === 0) {
          text = cur.str;
        } else {
          const prev = lineRuns[i - 1];
          const gap = cur.x0 - prev.x1;
          if (gap > maxGap) maxGap = gap;
          if (gap > Math.max(24, cur.fontSize * 2.2) && lineRuns.length >= 2) {
            columnSpread = true;
          }
          if (gap > Math.max(1.8, cur.fontSize * 0.18) && !text.endsWith(' ') && !cur.str.startsWith(' ')) {
            text += ' ';
          }
          text += cur.str;
        }
      }

      const x0 = Math.min(...lineRuns.map((r) => r.x0));
      const y0 = Math.min(...lineRuns.map((r) => r.y0));
      const x1 = Math.max(...lineRuns.map((r) => r.x1));
      const y1 = Math.max(...lineRuns.map((r) => r.y1));

      // Dominant font by character count in the line
      let bestRun = lineRuns[0];
      for (const r of lineRuns) {
        if (r.str.trim().length > bestRun.str.trim().length) bestRun = r;
      }

      return {
        runs: lineRuns,
        text: text.trimEnd(),
        x0,
        y0,
        x1,
        y1,
        baselineY: lineRuns[0].baselineY,
        dominantFont: { ...bestRun.fontInfo },
        columnSpread: columnSpread && lineRuns.length >= 3,
      };
    });

    // Group visual lines into structural blocks
    const blockGroups: VisualLine[][] = [];
    for (const line of lines) {
      const prevBlock = blockGroups[blockGroups.length - 1];
      if (!prevBlock) {
        blockGroups.push([line]);
        continue;
      }
      const prevLine = prevBlock[prevBlock.length - 1];
      const verticalGap = line.y0 - prevLine.y1;
      const lineHeight = Math.max(prevLine.dominantFont.size, line.dominantFont.size);
      const fontSizeChanged = Math.abs(line.dominantFont.size - prevLine.dominantFont.size) > 1.2;
      const startsCaption = /^(?:Рис\.|Рисунок|Табл\.|Таблица|Глава|Раздел|Иллюстрация)/i.test(prevBlock[0].text.trim());
      const tightContinuation = verticalGap >= -2 && verticalGap <= Math.max(5.5, lineHeight * 0.58);
      const boldTransition =
        !startsCaption &&
        line.dominantFont.is_bold !== prevLine.dominantFont.is_bold &&
        (line.dominantFont.is_bold || prevLine.text.length < 75);
      const isNewSpecialPrefix =
        /^(?:[•◦▪■–—\-*]|\d+[.)]|\d+\.\d+\s|Рис\.|Рисунок|Табл\.|Таблица|Глава|Раздел)/i.test(
          line.text.trim(),
        );
      const bigGap = verticalGap > Math.max(6.5, lineHeight * 0.72);
      const horizontalJump = Math.abs(line.x0 - prevLine.x0) > 65;

      if (
        bigGap ||
        (fontSizeChanged && !(startsCaption && tightContinuation)) ||
        boldTransition ||
        line.columnSpread ||
        prevLine.columnSpread ||
        isNewSpecialPrefix ||
        (horizontalJump && prevBlock.length === 1 && !(startsCaption && tightContinuation))
      ) {
        blockGroups.push([line]);
      } else {
        prevBlock.push(line);
      }
    }

    const blocks: ExtractedTextBlock[] = blockGroups.map((group, idx) => {
      const text = group.map((l) => l.text).join('\n').trim();
      const rawBBox: BBox = [
        Math.round(Math.min(...group.map((l) => l.x0)) * 100) / 100,
        Math.round(Math.min(...group.map((l) => l.y0)) * 100) / 100,
        Math.round(Math.max(...group.map((l) => l.x1)) * 100) / 100,
        Math.round(Math.max(...group.map((l) => l.y1)) * 100) / 100,
      ];
      const isWithin = this.normalizer.isWithinBounds(rawBBox, pageWidth, pageHeight);
      const boundedForNorm = this.normalizer.clampToPage(rawBBox, pageWidth, pageHeight);
      const normalizedBBox = this.normalizer.normalize(boundedForNorm, pageWidth, pageHeight);

      // Dominant font across lines in block
      let dominant = group[0].dominantFont;
      let maxLen = group[0].text.length;
      for (const l of group) {
        if (l.text.length > maxLen) {
          maxLen = l.text.length;
          dominant = l.dominantFont;
        }
      }

      const columnSpread = group.some((l) => l.columnSpread);
      const classification = classifyTextBlock({
        text,
        bbox: rawBBox,
        pageHeight,
        pageWidth,
        font: dominant,
        medianBodyFontSize,
        lineCount: group.length,
        columnSpread,
      });

      const blockId = `p${pageIndex}_b${idx}`;
      const pageAnchor = buildPageAnchor(pageIndex, String(pageIndex + 1));
      const regionAnchor = buildRegionAnchor(pageIndex, normalizedBBox);
      const textAnchor = buildTextAnchor(pageIndex, blockId, text, 0, text.length);

      const anchorChecks = [
        validateAnchor(pageAnchor, { pageCount }),
        validateAnchor(regionAnchor, { pageCount, pageWidth, pageHeight, rawBBox }),
        validateAnchor(textAnchor, { pageCount, sourceBlockId: blockId, sourceBlockText: text }),
      ];

      const issues = anchorChecks.flatMap((c) => c.issues);
      const allPassed = isWithin && anchorChecks.every((c) => c.valid);

      return {
        block_id: blockId,
        page_index: pageIndex,
        text,
        bbox: rawBBox,
        normalized_bbox: normalizedBBox,
        reading_order: idx,
        extraction_method: this.textProvider.method,
        font_information: dominant,
        line_count: group.length,
        detected_kind: classification.detected_kind,
        classification_reason: classification.classification_reason,
        verification_status: classification.verification_status,
        language: detectTextLanguageHint(text),
        anchors: [pageAnchor, regionAnchor, textAnchor],
        anchor_check: allPassed ? 'passed' : 'failed',
        anchor_issues: issues,
      };
    });

    const combinedText = blocks.map((b) => b.text).join('\n\n');
    const provided = this.textProvider.extractPageText(pageIndex, combinedText);
    return { blocks, rawText: provided.text };
  }
}

/**
 * 4. ImageExtractor — detects embedded PDF image XObjects with exact CTM bboxes & exports real PNG files.
 */
export class ImageExtractor {
  private readonly normalizer: CoordinateNormalizer;

  constructor(normalizer: CoordinateNormalizer) {
    this.normalizer = normalizer;
  }

  async extractImages(params: {
    page: PdfJsPage;
    pageIndex: number;
    pageWidth: number;
    pageHeight: number;
    pageCount: number;
    viewportTransform: readonly number[];
    textBlocks: ExtractedTextBlock[];
    outputDir?: string;
    exportFiles: boolean;
  }): Promise<ExtractedImage[]> {
    const { page, pageIndex, pageWidth, pageHeight, pageCount, viewportTransform, textBlocks, outputDir, exportFiles } = params;
    const ops = await page.getOperatorList();
    const images: ExtractedImage[] = [];

    let ctm = [1, 0, 0, 1, 0, 0];
    const stack: number[][] = [];
    let imageIdx = 0;

    for (let i = 0; i < ops.fnArray.length; i++) {
      const fn = ops.fnArray[i];
      const args = ops.argsArray[i];

      if (fn === pdfjsLib.OPS.save) {
        stack.push([...ctm]);
      } else if (fn === pdfjsLib.OPS.restore) {
        ctm = stack.pop() ?? [1, 0, 0, 1, 0, 0];
      } else if (fn === pdfjsLib.OPS.transform && Array.isArray(args) && args.length === 6) {
        ctm = multiplyCtm(ctm, args as number[]);
      } else if (fn === pdfjsLib.OPS.paintImageXObject || fn === pdfjsLib.OPS.paintInlineImageXObject) {
        const displayCtm = multiplyCtm([...viewportTransform], ctm);
        const [a, b, c, d, e, f] = displayCtm;
        const corners = [
          [e, f],
          [a + e, b + f],
          [c + e, d + f],
          [a + c + e, b + d + f],
        ];
        const xs = corners.map((pt) => pt[0]);
        const ys = corners.map((pt) => pt[1]);
        const bbox: BBox = [
          Math.round(Math.min(...xs) * 100) / 100,
          Math.round(Math.min(...ys) * 100) / 100,
          Math.round(Math.max(...xs) * 100) / 100,
          Math.round(Math.max(...ys) * 100) / 100,
        ];
        const bounded = this.normalizer.clampToPage(bbox, pageWidth, pageHeight);
        const normalizedBBox = this.normalizer.normalize(bounded, pageWidth, pageHeight);

        let width = Math.max(1, Math.round(Math.abs(bbox[2] - bbox[0])));
        let height = Math.max(1, Math.round(Math.abs(bbox[3] - bbox[1])));
        let format: ExtractedImage['format'] = 'raw_unknown';
        let extractedAssetPath: string | null = null;
        let sha256: string | null = null;

        try {
          const obj =
            fn === pdfjsLib.OPS.paintInlineImageXObject
              ? (args?.[0] as { width?: number; height?: number; kind?: number; data?: Uint8Array | Uint8ClampedArray } | undefined)
              : await new Promise<{ width?: number; height?: number; kind?: number; data?: Uint8Array | Uint8ClampedArray } | undefined>(
                  (resolve) => {
                    const timer = setTimeout(() => resolve(undefined), 1500);
                    page.objs.get(args[0], (resolvedObj: unknown) => {
                      clearTimeout(timer);
                      resolve(resolvedObj as { width?: number; height?: number; kind?: number; data?: Uint8Array | Uint8ClampedArray } | undefined);
                    });
                  },
                );

          if (obj?.width && obj?.height) {
            width = obj.width;
            height = obj.height;
          }

          if (exportFiles && outputDir && obj?.data && obj.width && obj.height) {
            const expectedRgb = obj.width * obj.height * 3;
            const expectedRgba = obj.width * obj.height * 4;
            const expectedGray = obj.width * obj.height;
            let channels: 1 | 3 | 4 | null = null;
            if (obj.kind === 2 || obj.data.length === expectedRgb) channels = 3;
            else if (obj.kind === 3 || obj.data.length === expectedRgba) channels = 4;
            else if (obj.data.length === expectedGray) channels = 1;

            if (channels) {
              const pngBuffer = encodePixelsToPng(obj.width, obj.height, obj.data, channels);
              const assetsDir = path.resolve(outputDir, 'assets');
              fs.mkdirSync(assetsDir, { recursive: true });
              const fileName = `page_${String(pageIndex + 1).padStart(3, '0')}_img_${imageIdx}.png`;
              fs.writeFileSync(path.resolve(assetsDir, fileName), pngBuffer);
              extractedAssetPath = `assets/${fileName}`;
              sha256 = createHash('sha256').update(pngBuffer).digest('hex');
              format = 'png';
            }
          }
        } catch {
          // Keep geometric metadata even if pixel buffer could not be decoded
        }

        // Find closest caption block immediately below the image
        const captionBlock = textBlocks.find(
          (b) =>
            b.detected_kind === 'caption' &&
            b.bbox[1] >= bbox[3] - 4 &&
            b.bbox[1] <= bbox[3] + 45,
        );

        const imageId = `p${pageIndex}_img${imageIdx}`;
        const pageAnchor = buildPageAnchor(pageIndex, String(pageIndex + 1));
        const regionAnchor = buildRegionAnchor(pageIndex, normalizedBBox);
        const anchorChecks = [
          validateAnchor(pageAnchor, { pageCount }),
          validateAnchor(regionAnchor, { pageCount, pageWidth, pageHeight, rawBBox: bbox }),
        ];
        const issues = anchorChecks.flatMap((c) => c.issues);
        const valid = this.normalizer.isWithinBounds(bbox, pageWidth, pageHeight) && anchorChecks.every((c) => c.valid);

        images.push({
          image_id: imageId,
          page_index: pageIndex,
          bbox,
          normalized_bbox: normalizedBBox,
          width,
          height,
          format,
          extracted_asset_path: extractedAssetPath,
          sha256,
          extraction_method: 'pdf_xobject',
          caption_hint: captionBlock ? captionBlock.text.slice(0, 220) : null,
          verification_status: valid ? 'verified' : 'ambiguous',
          classification_reason: extractedAssetPath
            ? `Встроенное изображение XObject (${width}×${height} px), сохранено как PNG.`
            : `Обнаружен графический объект XObject (${width}×${height} px).`,
          anchors: [pageAnchor, regionAnchor],
          anchor_check: valid ? 'passed' : 'failed',
          anchor_issues: issues,
        });

        imageIdx++;
      }
    }

    return images;
  }
}

/**
 * 5. PageExtractor — extracts a single page's geometry, text blocks, and images.
 */
export class PageExtractor {
  private readonly textExtractor: TextBlockExtractor;
  private readonly imageExtractor: ImageExtractor;

  constructor(
    textExtractor: TextBlockExtractor,
    imageExtractor: ImageExtractor,
  ) {
    this.textExtractor = textExtractor;
    this.imageExtractor = imageExtractor;
  }

  async extractPage(params: {
    doc: PdfJsDoc;
    pageIndex: number;
    pageCount: number;
    outputDir?: string;
    extractImages: boolean;
    previewImagePath: string | null;
    textProvider: PageTextProvider;
  }): Promise<ExtractedPage> {
    const { doc, pageIndex, pageCount, outputDir, extractImages, previewImagePath, textProvider } = params;
    const page = await doc.getPage(pageIndex + 1);
    const viewport = page.getViewport({ scale: 1 });
    const pageWidth = Math.round(viewport.width * 100) / 100;
    const pageHeight = Math.round(viewport.height * 100) / 100;

    // Populate commonObjs fonts via operator list first
    await page.getOperatorList();

    const { blocks, rawText } = await this.textExtractor.extractBlocks({
      page,
      pageIndex,
      pageWidth,
      pageHeight,
      pageCount,
      viewportTransform: viewport.transform,
    });

    const images = await this.imageExtractor.extractImages({
      page,
      pageIndex,
      pageWidth,
      pageHeight,
      pageCount,
      viewportTransform: viewport.transform,
      textBlocks: blocks,
      outputDir,
      exportFiles: extractImages,
    });

    const rawViewBox = Array.isArray(viewport.viewBox) && viewport.viewBox.length === 4
      ? viewport.viewBox
      : Array.isArray(page.view) && page.view.length === 4
        ? page.view
        : null;
    const cropBox: [number, number, number, number] | null = rawViewBox
      ? [
          Math.round(rawViewBox[0] * 100) / 100,
          Math.round(rawViewBox[1] * 100) / 100,
          Math.round(rawViewBox[2] * 100) / 100,
          Math.round(rawViewBox[3] * 100) / 100,
        ]
      : null;

    page.cleanup();

    return {
      page_index: pageIndex,
      page_width: pageWidth,
      page_height: pageHeight,
      rotation: viewport.rotation ?? 0,
      // pdfjs-dist PDFPageProxy exposes effective view/CropBox, not a separate uncropped MediaBox.
      media_box: null,
      crop_box: cropBox,
      has_text_layer: rawText.trim().length > 0,
      text_provider: textProvider.method,
      raw_text: rawText,
      preview_image_path: previewImagePath,
      text_blocks: blocks,
      images,
    };
  }
}

/**
 * 6. ExtractionResultBuilder — assembles summary metrics, anchors check stats, and BookPackage preview.
 */
export class ExtractionResultBuilder {
  build(params: {
    sourceBuffer: Buffer;
    sourceFileName: string;
    metadata: ExtractionDocumentMetadata;
    pages: ExtractedPage[];
    capabilities: ExtractionCapabilities;
  }): ExtractionDocument {
    const { sourceBuffer, sourceFileName, metadata, pages, capabilities } = params;
    const sourceSha256 = createHash('sha256').update(sourceBuffer).digest('hex');
    const bookId = `book_${sourceSha256.slice(0, 16)}`;
    const documentId = `doc_${sourceSha256.slice(0, 16)}`;
    const extractedAt = new Date().toISOString();

    const statusCounts: Record<VerificationStatus, number> = {
      verified: 0,
      unverified: 0,
      ambiguous: 0,
    };
    const kindCounts: Record<DetectedElementKind, number> = {
      heading: 0,
      paragraph: 0,
      list_item: 0,
      numbered_item: 0,
      table_row: 0,
      caption: 0,
      formula: 0,
      header_footer: 0,
      image: 0,
    };
    const langSet = new Set<string>();

    let textBlockCount = 0;
    let imageCount = 0;
    let extractedImageFiles = 0;
    let previewPagesRendered = 0;
    let pagesWithText = 0;
    let anchorsChecked = 0;
    let anchorsPassed = 0;
    let anchorsFailed = 0;
    let bboxOutOfBoundsCount = 0;

    for (const p of pages) {
      if (p.has_text_layer) pagesWithText++;
      if (p.preview_image_path) previewPagesRendered++;

      for (const b of p.text_blocks) {
        textBlockCount++;
        statusCounts[b.verification_status]++;
        kindCounts[b.detected_kind]++;
        if (b.language.code !== 'und') langSet.add(b.language.code);
        anchorsChecked += b.anchors.length;
        if (b.anchor_check === 'passed') {
          anchorsPassed += b.anchors.length;
        } else {
          anchorsFailed += b.anchors.length;
          if (b.anchor_issues.some((i) => i.code.includes('OUT_OF_'))) {
            bboxOutOfBoundsCount++;
          }
        }
      }

      for (const img of p.images) {
        imageCount++;
        statusCounts[img.verification_status]++;
        kindCounts.image++;
        if (img.extracted_asset_path) extractedImageFiles++;
        anchorsChecked += img.anchors.length;
        if (img.anchor_check === 'passed') {
          anchorsPassed += img.anchors.length;
        } else {
          anchorsFailed += img.anchors.length;
          if (img.anchor_issues.some((i) => i.code.includes('OUT_OF_'))) {
            bboxOutOfBoundsCount++;
          }
        }
      }
    }

    const summary: ExtractionSummary = {
      page_count: pages.length,
      pages_with_text: pagesWithText,
      empty_pages: pages.length - pagesWithText,
      text_block_count: textBlockCount,
      image_count: imageCount,
      extracted_image_files: extractedImageFiles,
      preview_pages_rendered: previewPagesRendered,
      anchors_checked: anchorsChecked,
      anchors_passed: anchorsPassed,
      anchors_failed: anchorsFailed,
      status_counts: statusCounts,
      kind_counts: kindCounts,
      detected_languages: Array.from(langSet),
      bbox_out_of_bounds_count: bboxOutOfBoundsCount,
    };

    const bookpackagePreview = buildBookPackagePreview({
      bookId,
      sourceSha256,
      sourceFileName,
      metadata,
      pages,
      summary,
      extractedAt,
    });

    return {
      extraction_version: EXTRACTION_VERSION,
      document_id: documentId,
      book_id: bookId,
      source_file_name: sourceFileName,
      source_sha256: sourceSha256,
      source_size_bytes: sourceBuffer.length,
      page_count: pages.length,
      metadata,
      engine: 'pdfjs_dist_node',
      engine_version: `pdfjs-dist ${capabilities.pdfjsVersion}`,
      pymupdf_available: capabilities.pymupdfAvailable,
      engine_note:
        capabilities.pymupdfLimitationNote ??
        'Извлечение выполнено движком pdfjs-dist (Node.js) с нормализацией координат.',
      extracted_at: extractedAt,
      summary,
      pages,
      bookpackage_preview: bookpackagePreview,
    };
  }
}

/**
 * Ghostscript safe page renderer (PNG previews at 100 DPI for bbox visual overlay).
 */
function renderPagePreviewsWithGhostscript(
  sourcePdfPath: string,
  outputDir: string,
  pageCount: number,
): Map<number, string> {
  const result = new Map<number, string>();
  const pagesDir = path.resolve(outputDir, 'pages');
  fs.mkdirSync(pagesDir, { recursive: true });
  const pattern = path.resolve(pagesDir, 'page_%03d.png');

  try {
    execFileSync(
      'gs',
      [
        '-q',
        '-dSAFER',
        '-dBATCH',
        '-dNOPAUSE',
        '-sDEVICE=png16m',
        '-r100',
        '-dTextAlphaBits=4',
        '-dGraphicsAlphaBits=4',
        `-sOutputFile=${pattern}`,
        sourcePdfPath,
      ],
      { timeout: 60000 },
    );
    for (let i = 0; i < pageCount; i++) {
      const fileName = `page_${String(i + 1).padStart(3, '0')}.png`;
      if (fs.existsSync(path.resolve(pagesDir, fileName))) {
        result.set(i, `pages/${fileName}`);
      }
    }
  } catch {
    // Non-fatal: structural extraction still succeeds without raster preview images
  }
  return result;
}

/**
 * Main M1.1 entry point — executes real structural extraction on any PDF buffer.
 */
export async function extractPdfStructure(
  buffer: Buffer,
  options: ExtractionOptions,
): Promise<ExtractionDocument> {
  const capabilities = detectExtractionCapabilities();
  const normalizer = new CoordinateNormalizer();
  const textProvider = options.textProvider ?? new NativePdfTextProvider();
  const reader = new PdfDocumentReader();
  const metadataExtractor = new PdfMetadataExtractor();
  const textExtractor = new TextBlockExtractor(normalizer, textProvider);
  const imageExtractor = new ImageExtractor(normalizer);
  const pageExtractor = new PageExtractor(textExtractor, imageExtractor);
  const builder = new ExtractionResultBuilder();

  const { doc, loadingTask } = await reader.open(buffer);
  try {
    const metadata = await metadataExtractor.extract(doc);
    const pageCount = doc.numPages;

    let previewMap = new Map<number, string>();
    if (options.renderPreviews && options.outputDir && options.sourcePdfPath && capabilities.ghostscriptAvailable) {
      previewMap = renderPagePreviewsWithGhostscript(options.sourcePdfPath, options.outputDir, pageCount);
    }

    const pages: ExtractedPage[] = [];
    for (let pageIndex = 0; pageIndex < pageCount; pageIndex++) {
      const extracted = await pageExtractor.extractPage({
        doc,
        pageIndex,
        pageCount,
        outputDir: options.outputDir,
        extractImages: Boolean(options.extractImages && options.outputDir),
        previewImagePath: previewMap.get(pageIndex) ?? null,
        textProvider,
      });
      pages.push(extracted);
    }

    const result = builder.build({
      sourceBuffer: buffer,
      sourceFileName: options.sourceFileName,
      metadata,
      pages,
      capabilities,
    });

    if (options.outputDir) {
      fs.mkdirSync(options.outputDir, { recursive: true });
      fs.writeFileSync(
        path.resolve(options.outputDir, 'extraction-result.json'),
        JSON.stringify(result, null, 2),
        'utf8',
      );
    }

    return result;
  } finally {
    await loadingTask.destroy();
  }
}
