import { inflateSync } from 'node:zlib';
import { encodePixelsToPng } from '../extraction/pngEncoder.ts';
import type { NormalizedBBox } from '../../types/extraction.ts';

const PNG_SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

export interface DecodedPng {
  width: number;
  height: number;
  channels: 1 | 3 | 4;
  pixels: Buffer;
}

function paethPredictor(a: number, b: number, c: number): number {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}

/**
 * Decodes a standard 8-bit non-interlaced PNG buffer (Grayscale, RGB, or RGBA)
 * using only Node built-in `node:zlib` (zero native/external dependencies).
 */
export function decodePngBuffer(buffer: Buffer): DecodedPng {
  if (buffer.length < 33 || !buffer.subarray(0, 8).equals(PNG_SIGNATURE)) {
    throw new Error('Некорректная сигнатура PNG.');
  }

  let offset = 8;
  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = 0;
  let interlace = 0;
  const idatChunks: Buffer[] = [];

  while (offset + 8 <= buffer.length) {
    const length = buffer.readUInt32BE(offset);
    const type = buffer.subarray(offset + 4, offset + 8).toString('ascii');
    const dataStart = offset + 8;
    const dataEnd = dataStart + length;
    if (dataEnd + 4 > buffer.length) break;

    const chunk = buffer.subarray(dataStart, dataEnd);
    if (type === 'IHDR') {
      width = chunk.readUInt32BE(0);
      height = chunk.readUInt32BE(4);
      bitDepth = chunk[8];
      colorType = chunk[9];
      interlace = chunk[12];
    } else if (type === 'IDAT') {
      idatChunks.push(chunk);
    } else if (type === 'IEND') {
      break;
    }
    offset = dataEnd + 4;
  }

  if (width <= 0 || height <= 0 || width > 12000 || height > 12000) {
    throw new Error(`Недопустимые размеры PNG: ${width}x${height}`);
  }
  if (bitDepth !== 8 || interlace !== 0) {
    throw new Error(`Неподдерживаемый формат PNG (bitDepth=${bitDepth}, interlace=${interlace}).`);
  }

  let channels: 1 | 3 | 4;
  if (colorType === 0) channels = 1;
  else if (colorType === 2) channels = 3;
  else if (colorType === 6) channels = 4;
  else throw new Error(`Неподдерживаемый colorType PNG: ${colorType}`);

  const stride = width * channels;
  const expectedLength = (stride + 1) * height;
  const inflated = inflateSync(Buffer.concat(idatChunks), { maxOutputLength: expectedLength + 64 });
  if (inflated.length < expectedLength) {
    throw new Error('Повреждённый поток IDAT в PNG.');
  }

  const pixels = Buffer.alloc(height * stride);
  for (let y = 0; y < height; y++) {
    const filterType = inflated[y * (stride + 1)];
    const rowStart = y * (stride + 1) + 1;
    const outStart = y * stride;
    const prevStart = (y - 1) * stride;

    for (let x = 0; x < stride; x++) {
      const raw = inflated[rowStart + x];
      const left = x >= channels ? pixels[outStart + x - channels] : 0;
      const up = y > 0 ? pixels[prevStart + x] : 0;
      const upLeft = y > 0 && x >= channels ? pixels[prevStart + x - channels] : 0;

      let value = raw;
      if (filterType === 1) value = (raw + left) & 0xff;
      else if (filterType === 2) value = (raw + up) & 0xff;
      else if (filterType === 3) value = (raw + Math.floor((left + up) / 2)) & 0xff;
      else if (filterType === 4) value = (raw + paethPredictor(left, up, upLeft)) & 0xff;
      else if (filterType !== 0) {
        throw new Error(`Неизвестный фильтр PNG: ${filterType}`);
      }
      pixels[outStart + x] = value;
    }
  }

  return { width, height, channels, pixels };
}

/**
 * Maps a normalized top-left bbox `[x0, y0, x1, y1]` to rotated rendered-image space.
 */
export function applyPageRotationToNormalizedBBox(
  bbox: NormalizedBBox,
  rotationDeg: number,
): NormalizedBBox {
  const normRot = (((Math.round(rotationDeg) % 360) + 360) % 360) as number;
  const [x0, y0, x1, y1] = bbox;
  if (normRot === 90) {
    return [1 - y1, x0, 1 - y0, x1];
  }
  if (normRot === 180) {
    return [1 - x1, 1 - y1, 1 - x0, 1 - y0];
  }
  if (normRot === 270) {
    return [y0, 1 - x1, y1, 1 - x0];
  }
  return [x0, y0, x1, y1];
}

export interface CropResult {
  pngBuffer: Buffer;
  cropRect: { x: number; y: number; width: number; height: number };
  sourceSize: { width: number; height: number };
}

/**
 * Crops a normalized bbox region from a rendered page PNG with safe clamping,
 * rotation awareness, and configurable pixel padding.
 */
export function cropPngByNormalizedBBox(
  pagePngBuffer: Buffer,
  normalizedBBox: NormalizedBBox,
  options: { rotationDeg?: number; paddingPx?: number; minSizePx?: number } = {},
): CropResult {
  const [bx0, by0, bx1, by1] = normalizedBBox;
  if (
    !Number.isFinite(bx0) || !Number.isFinite(by0) ||
    !Number.isFinite(bx1) || !Number.isFinite(by1) ||
    bx1 <= bx0 || by1 <= by0
  ) {
    throw new Error('Некорректные координаты bbox для кропа (ожидается x1 > x0 и y1 > y0).');
  }

  const decoded = decodePngBuffer(pagePngBuffer);
  const rotated = applyPageRotationToNormalizedBBox(
    [
      Math.max(0, Math.min(1, bx0)),
      Math.max(0, Math.min(1, by0)),
      Math.max(0, Math.min(1, bx1)),
      Math.max(0, Math.min(1, by1)),
    ],
    options.rotationDeg ?? 0,
  );

  const pad = Math.max(0, Math.min(48, Math.round(options.paddingPx ?? 6)));
  const minSize = Math.max(4, Math.round(options.minSizePx ?? 8));

  const x0 = Math.max(0, Math.floor(rotated[0] * decoded.width) - pad);
  const y0 = Math.max(0, Math.floor(rotated[1] * decoded.height) - pad);
  const x1 = Math.min(decoded.width, Math.ceil(rotated[2] * decoded.width) + pad);
  const y1 = Math.min(decoded.height, Math.ceil(rotated[3] * decoded.height) + pad);

  const cropW = x1 - x0;
  const cropH = y1 - y0;
  if (cropW < minSize || cropH < minSize) {
    throw new Error(`Область кропа слишком мала или вне границ (${cropW}×${cropH} px).`);
  }

  const outPixels = Buffer.alloc(cropW * cropH * decoded.channels);
  const srcStride = decoded.width * decoded.channels;
  const dstStride = cropW * decoded.channels;

  for (let row = 0; row < cropH; row++) {
    const srcStart = (y0 + row) * srcStride + x0 * decoded.channels;
    const dstStart = row * dstStride;
    decoded.pixels.copy(outPixels, dstStart, srcStart, srcStart + dstStride);
  }

  return {
    pngBuffer: encodePixelsToPng(cropW, cropH, outPixels, decoded.channels),
    cropRect: { x: x0, y: y0, width: cropW, height: cropH },
    sourceSize: { width: decoded.width, height: decoded.height },
  };
}
