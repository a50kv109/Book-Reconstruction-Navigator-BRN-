import { createHash } from 'node:crypto';

export const DEFAULT_MAX_PDF_SIZE_BYTES = 50 * 1024 * 1024; // 50 MB
const PDF_MAGIC = Buffer.from('%PDF-', 'ascii');
const ALLOWED_MIME_TYPES = new Set([
  '',
  'application/pdf',
  'application/x-pdf',
  'application/acrobat',
  'application/octet-stream',
  'binary/octet-stream',
]);

export interface PdfInspectionResult {
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  sha256: string;
  bookId: string;
  pdfVersion: string;
  estimatedPageCount: number | null;
  pageCountSource: 'pages_tree_count' | 'regex_estimate' | 'unavailable';
  isEncrypted: boolean;
  hasEofMarker: boolean;
  hasXref: boolean;
  metadata: {
    title?: string;
    author?: string;
    subject?: string;
    creator?: string;
    producer?: string;
  };
}

export interface InspectPdfOptions {
  maxSizeBytes?: number;
  mimeType?: string;
}

export class PdfValidationError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = 'PdfValidationError';
    this.code = code;
  }
}

export function sanitizeOriginalFilename(rawName: string): string {
  const base = rawName.replace(/\\/g, '/').split('/').pop() ?? 'document.pdf';
  const cleaned = base.replace(/[\u0000-\u001f\u007f]/g, '').trim();
  if (!cleaned) {
    return 'document.pdf';
  }
  return cleaned.slice(0, 180);
}

function unescapePdfLiteralToBytes(value: string): Buffer {
  const bytes: number[] = [];
  for (let i = 0; i < value.length; i++) {
    const ch = value[i];
    if (ch === '\\' && i + 1 < value.length) {
      const next = value[i + 1];
      if (next === 'n') {
        bytes.push(0x0a);
        i++;
      } else if (next === 'r') {
        bytes.push(0x0d);
        i++;
      } else if (next === 't') {
        bytes.push(0x09);
        i++;
      } else if (next === 'b') {
        bytes.push(0x08);
        i++;
      } else if (next === 'f') {
        bytes.push(0x0c);
        i++;
      } else if (next === '(' || next === ')' || next === '\\') {
        bytes.push(next.charCodeAt(0));
        i++;
      } else if (next >= '0' && next <= '7') {
        let octal = next;
        if (i + 2 < value.length && value[i + 2] >= '0' && value[i + 2] <= '7') {
          octal += value[i + 2];
          if (i + 3 < value.length && value[i + 3] >= '0' && value[i + 3] <= '7') {
            octal += value[i + 3];
          }
        }
        bytes.push(parseInt(octal, 8) & 0xff);
        i += octal.length;
      } else if (next === '\n' || next === '\r') {
        if (next === '\r' && value[i + 2] === '\n') i++;
        i++;
      } else {
        bytes.push(next.charCodeAt(0) & 0xff);
        i++;
      }
    } else {
      bytes.push(ch.charCodeAt(0) & 0xff);
    }
  }
  return Buffer.from(bytes);
}

function decodePdfBytes(raw: Buffer): string {
  if (raw.length >= 2 && raw[0] === 0xfe && raw[1] === 0xff) {
    // UTF-16BE with BOM
    const body = raw.subarray(2);
    const swapped = Buffer.alloc(body.length - (body.length % 2));
    for (let i = 0; i + 1 < body.length; i += 2) {
      swapped[i] = body[i + 1];
      swapped[i + 1] = body[i];
    }
    return swapped.toString('utf16le').replace(/\0/g, '').trim();
  }
  if (raw.length >= 3 && raw[0] === 0xef && raw[1] === 0xbb && raw[2] === 0xbf) {
    return raw.subarray(3).toString('utf8').replace(/\0/g, '').trim();
  }
  return raw.toString('latin1').replace(/\0/g, '').trim();
}

function parsePdfStringValue(rawValue: string): string | undefined {
  const trimmed = rawValue.trim();
  if (trimmed.startsWith('(') && trimmed.endsWith(')')) {
    const inner = trimmed.slice(1, -1);
    const decoded = decodePdfBytes(unescapePdfLiteralToBytes(inner));
    return decoded ? decoded.slice(0, 240) : undefined;
  }
  if (trimmed.startsWith('<') && trimmed.endsWith('>')) {
    const cleanHex = trimmed.slice(1, -1).replace(/\s+/g, '');
    if (cleanHex.length >= 2 && cleanHex.length % 2 === 0) {
      const decoded = decodePdfBytes(Buffer.from(cleanHex, 'hex'));
      return decoded ? decoded.slice(0, 240) : undefined;
    }
  }
  return undefined;
}

function extractIndirectObjectBody(latinText: string, objNum: string): string | undefined {
  const pattern = new RegExp(`(?:^|[\\r\\n])${objNum}\\s+\\d+\\s+obj\\s*([\\s\\S]{0,4000}?)\\s*endobj`);
  const match = latinText.match(pattern);
  return match?.[1];
}

function extractInfoField(
  infoSource: string,
  fullText: string,
  fieldName: string,
): string | undefined {
  // Check indirect reference first: /Title 169 0 R
  const refMatch = infoSource.match(new RegExp(`\\/${fieldName}\\s+(\\d+)\\s+\\d+\\s+R`));
  if (refMatch?.[1]) {
    const body = extractIndirectObjectBody(fullText, refMatch[1]);
    if (body) {
      const decoded = parsePdfStringValue(body);
      if (decoded) return decoded;
    }
  }

  // Check inline literal string: /Title (...)
  const literalMatch = infoSource.match(
    new RegExp(`\\/${fieldName}\\s*\\(([^()\\\\]*(?:\\\\.[^()\\\\]*)*)\\)`),
  );
  if (literalMatch?.[1]) {
    const decoded = decodePdfBytes(unescapePdfLiteralToBytes(literalMatch[1]));
    if (decoded) return decoded.slice(0, 240);
  }

  // Check inline hex string: /Title <FEFF...>
  const hexMatch = infoSource.match(new RegExp(`\\/${fieldName}\\s*<([0-9A-Fa-f\\s]+)>`));
  if (hexMatch?.[1]) {
    const cleanHex = hexMatch[1].replace(/\s+/g, '');
    if (cleanHex.length >= 2 && cleanHex.length % 2 === 0) {
      const decoded = decodePdfBytes(Buffer.from(cleanHex, 'hex'));
      if (decoded) return decoded.slice(0, 240);
    }
  }

  return undefined;
}

function extractTrailerRef(tailText: string, key: string): string | undefined {
  const match = tailText.match(new RegExp(`\\/${key}\\s+(\\d+)\\s+\\d+\\s+R`));
  return match?.[1];
}

function extractObjectDict(latinText: string, objNum: string): string | undefined {
  const pattern = new RegExp(`(?:^|[\\r\\n])${objNum}\\s+\\d+\\s+obj\\s*(<<[\\s\\S]{0,4000}?>>)\\s*endobj`);
  const match = latinText.match(pattern);
  return match?.[1];
}

function extractPageCount(latinText: string, tailText: string): {
  count: number | null;
  source: 'pages_tree_count' | 'regex_estimate' | 'unavailable';
} {
  // Follow /Root -> /Pages -> /Count when available
  const rootObjNum = extractTrailerRef(tailText, 'Root');
  if (rootObjNum) {
    const rootDict = extractObjectDict(latinText, rootObjNum);
    if (rootDict) {
      const pagesObjMatch = rootDict.match(/\/Pages\s+(\d+)\s+\d+\s+R/);
      if (pagesObjMatch?.[1]) {
        const pagesDict = extractObjectDict(latinText, pagesObjMatch[1]);
        if (pagesDict) {
          const countMatch = pagesDict.match(/\/Count\s+(\d+)/);
          if (countMatch?.[1]) {
            const count = Number(countMatch[1]);
            if (Number.isInteger(count) && count > 0) {
              return { count, source: 'pages_tree_count' };
            }
          }
        }
      }
    }
  }

  // Fallback: scan /Type /Pages dictionaries allowing longer /Kids arrays
  const pagesDictMatches = latinText.matchAll(/<<(?:(?!>>).){0,2500}\/Type\s*\/Pages\b(?:(?!>>).){0,2500}>>/gs);
  let maxTreeCount = 0;
  for (const m of pagesDictMatches) {
    const countMatch = m[0].match(/\/Count\s+(\d+)/);
    if (countMatch?.[1]) {
      const n = Number(countMatch[1]);
      if (Number.isInteger(n) && n > maxTreeCount) {
        maxTreeCount = n;
      }
    }
  }

  const pageObjMatches = latinText.match(/\/Type\s*\/Page(?!s)\b/g);
  const regexCount = pageObjMatches && pageObjMatches.length > 0 ? pageObjMatches.length : null;

  if (maxTreeCount > 0) {
    return { count: maxTreeCount, source: 'pages_tree_count' };
  }
  if (regexCount !== null) {
    return { count: regexCount, source: 'regex_estimate' };
  }
  return { count: null, source: 'unavailable' };
}

export function inspectPdfBuffer(
  buffer: Buffer,
  originalName: string,
  maxSizeOrOptions: number | InspectPdfOptions = DEFAULT_MAX_PDF_SIZE_BYTES,
): PdfInspectionResult {
  const options: InspectPdfOptions =
    typeof maxSizeOrOptions === 'number'
      ? { maxSizeBytes: maxSizeOrOptions }
      : maxSizeOrOptions;
  const maxSizeBytes = options.maxSizeBytes ?? DEFAULT_MAX_PDF_SIZE_BYTES;
  const normalizedMime = (options.mimeType ?? '').split(';')[0].trim().toLowerCase();

  const safeName = sanitizeOriginalFilename(originalName);

  if (!safeName.toLowerCase().endsWith('.pdf')) {
    throw new PdfValidationError(
      'INVALID_EXTENSION',
      'Допускаются только файлы с расширением .pdf.',
    );
  }

  if (normalizedMime && !ALLOWED_MIME_TYPES.has(normalizedMime)) {
    throw new PdfValidationError(
      'INVALID_MIME_TYPE',
      `Недопустимый MIME-тип файла ("${normalizedMime}"). Ожидался application/pdf.`,
    );
  }

  if (!buffer || buffer.length === 0) {
    throw new PdfValidationError('EMPTY_FILE', 'Загруженный файл пуст.');
  }

  if (buffer.length > maxSizeBytes) {
    const limitMb = Math.round((maxSizeBytes / (1024 * 1024)) * 10) / 10;
    throw new PdfValidationError(
      'FILE_TOO_LARGE',
      `Размер файла превышает установленный лимит (${limitMb} МБ).`,
    );
  }

  if (buffer.length < PDF_MAGIC.length || !buffer.subarray(0, PDF_MAGIC.length).equals(PDF_MAGIC)) {
    throw new PdfValidationError(
      'INVALID_MAGIC_BYTES',
      'Файл не является корректным PDF (отсутствует заголовок %PDF-).',
    );
  }

  // Structural integrity check to catch truncated / corrupted PDFs
  const tailWindow = buffer.subarray(Math.max(0, buffer.length - 4096)).toString('latin1');
  const hasEofMarker = /%%EOF/.test(tailWindow);
  if (!hasEofMarker) {
    throw new PdfValidationError(
      'CORRUPTED_PDF',
      'Файл повреждён или обрезан: отсутствует завершающий маркер %%EOF.',
    );
  }

  const headAndTail =
    buffer.length <= 2 * 1024 * 1024
      ? buffer.toString('latin1')
      : buffer.subarray(0, 512 * 1024).toString('latin1') +
        '\n' +
        buffer.subarray(buffer.length - 1024 * 1024).toString('latin1');

  const hasEndObj = /\bendobj\b/.test(headAndTail);
  const hasStartXref = /\bstartxref\b/.test(tailWindow);
  const hasXref = /\bxref\b/.test(headAndTail) || /\/Type\s*\/XRef\b/.test(headAndTail);

  if (!hasEndObj || (!hasXref && !hasStartXref)) {
    throw new PdfValidationError(
      'CORRUPTED_PDF',
      'Файл повреждён: нарушена структура PDF (отсутствуют объекты endobj или таблица xref/startxref).',
    );
  }

  const sha256 = createHash('sha256').update(buffer).digest('hex');
  const bookId = `book_${sha256.slice(0, 16)}`;

  const headerSample = buffer.subarray(0, 32).toString('latin1');
  const versionMatch = headerSample.match(/%PDF-(\d+\.\d+)/);
  const pdfVersion = versionMatch?.[1] ?? 'unknown';

  // Scan up to 16 MB for metadata and page dictionary (safe for 4-5 MB books)
  const scanLimit = Math.min(buffer.length, 16 * 1024 * 1024);
  const latinText = buffer.subarray(0, scanLimit).toString('latin1');

  const pageResult = extractPageCount(latinText, tailWindow);
  const isEncrypted = /\/Encrypt\b/.test(latinText);

  // Target exact /Info dictionary referenced from trailer to avoid matching Outline bookmark /Title
  const infoObjNum = extractTrailerRef(tailWindow, 'Info');
  const infoDict = infoObjNum ? extractObjectDict(latinText, infoObjNum) : undefined;
  const infoSource = infoDict ?? latinText;

  const metadata: PdfInspectionResult['metadata'] = {};
  const title = extractInfoField(infoSource, latinText, 'Title');
  const author = extractInfoField(infoSource, latinText, 'Author');
  const subject = extractInfoField(infoSource, latinText, 'Subject');
  const creator = extractInfoField(infoSource, latinText, 'Creator');
  const producer = extractInfoField(infoSource, latinText, 'Producer');

  if (title) metadata.title = title;
  if (author) metadata.author = author;
  if (subject) metadata.subject = subject;
  if (creator) metadata.creator = creator;
  if (producer) metadata.producer = producer;

  return {
    originalName: safeName,
    mimeType: normalizedMime || 'application/pdf',
    sizeBytes: buffer.length,
    sha256,
    bookId,
    pdfVersion,
    estimatedPageCount: pageResult.count,
    pageCountSource: pageResult.source,
    isEncrypted,
    hasEofMarker,
    hasXref: hasXref || hasStartXref,
    metadata,
  };
}
