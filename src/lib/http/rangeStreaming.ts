import fs from 'node:fs';
import type { Request, Response } from 'express';

export type ParsedRangeResult =
  | { kind: 'full' }
  | { kind: 'partial'; start: number; end: number; length: number }
  | { kind: 'unsatisfiable' };

export const DEFAULT_MAX_RANGE_CHUNK_BYTES = 4 * 1024 * 1024; // 4 MiB cap only when open-ended is requested? Wait: keep RFC 9110 exact for explicit ranges

/**
 * Parses a single HTTP Range header (`bytes=start-end`, `bytes=start-`, `bytes=-suffix`)
 * strictly per RFC 9110. Rejects multi-range, malformed syntax, negative/inverted bounds,
 * and ranges beyond `fileSize - 1` as `unsatisfiable`.
 */
export function parseHttpRangeHeader(
  rawHeader: string | undefined,
  fileSize: number,
): ParsedRangeResult {
  if (!rawHeader || typeof rawHeader !== 'string' || !rawHeader.trim()) {
    return { kind: 'full' };
  }
  if (!Number.isFinite(fileSize) || fileSize <= 0) {
    return { kind: 'unsatisfiable' };
  }

  const header = rawHeader.trim();
  const match = header.match(/^bytes=(\d*)-(\d*)$/i);
  if (!match) {
    return { kind: 'unsatisfiable' };
  }

  const [, startStr, endStr] = match;
  if (!startStr && !endStr) {
    return { kind: 'unsatisfiable' };
  }

  // Suffix range: bytes=-N (last N bytes)
  if (!startStr && endStr) {
    const suffixLength = Number(endStr);
    if (!Number.isSafeInteger(suffixLength) || suffixLength <= 0) {
      return { kind: 'unsatisfiable' };
    }
    const start = Math.max(0, fileSize - suffixLength);
    const end = fileSize - 1;
    return { kind: 'partial', start, end, length: end - start + 1 };
  }

  const start = Number(startStr);
  if (!Number.isSafeInteger(start) || start < 0 || start >= fileSize) {
    return { kind: 'unsatisfiable' };
  }

  // Open-ended range: bytes=start-
  if (!endStr) {
    const end = fileSize - 1;
    return { kind: 'partial', start, end, length: end - start + 1 };
  }

  const parsedEnd = Number(endStr);
  if (!Number.isSafeInteger(parsedEnd) || parsedEnd < start) {
    return { kind: 'unsatisfiable' };
  }

  const end = Math.min(parsedEnd, fileSize - 1);
  return { kind: 'partial', start, end, length: end - start + 1 };
}

export interface StreamFileOptions {
  contentType: string;
  fileName?: string;
  inline?: boolean;
  cacheControl?: string;
}

/**
 * Streams a file over HTTP with strict Range support (`200`, `206 Partial Content`,
 * `416 Range Not Satisfiable`) without loading the entire file into RAM.
 */
export function streamFileWithRange(
  req: Request,
  res: Response,
  filePath: string,
  options: StreamFileOptions,
): void {
  const stats = fs.statSync(filePath);
  if (!stats.isFile()) {
    res.status(404).json({ error: 'Файл не найден.' });
    return;
  }

  const fileSize = stats.size;
  res.setHeader('Accept-Ranges', 'bytes');
  res.setHeader('Content-Type', options.contentType);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', options.cacheControl ?? 'private, max-age=300');
  if (options.fileName) {
    const safeName = options.fileName.replace(/[\r\n"\\/]/g, '_');
    const disp = options.inline === false ? 'attachment' : 'inline';
    res.setHeader('Content-Disposition', `${disp}; filename="${safeName}"`);
  }

  const parsed = parseHttpRangeHeader(req.headers.range, fileSize);
  if (parsed.kind === 'unsatisfiable') {
    res.setHeader('Content-Range', `bytes */${fileSize}`);
    res.status(416).json({ error: 'Запрошенный диапазон байт недоступен (Range Not Satisfiable).' });
    return;
  }

  if (parsed.kind === 'full') {
    res.setHeader('Content-Length', String(fileSize));
    res.status(200);
    if (req.method === 'HEAD') {
      res.end();
      return;
    }
    const stream = fs.createReadStream(filePath);
    stream.on('error', () => {
      if (!res.headersSent) res.status(500).end();
      else res.destroy();
    });
    stream.pipe(res);
    return;
  }

  res.setHeader('Content-Range', `bytes ${parsed.start}-${parsed.end}/${fileSize}`);
  res.setHeader('Content-Length', String(parsed.length));
  res.status(206);
  if (req.method === 'HEAD') {
    res.end();
    return;
  }

  const stream = fs.createReadStream(filePath, { start: parsed.start, end: parsed.end });
  stream.on('error', () => {
    if (!res.headersSent) res.status(500).end();
    else res.destroy();
  });
  stream.pipe(res);
}
