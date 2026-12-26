import fs from 'node:fs';
import path from 'node:path';
import { deflateSync } from 'node:zlib';

const CRC_TABLE = new Uint32Array(256);
for (let i = 0; i < 256; i++) {
  let c = i;
  for (let k = 0; k < 8; k++) {
    c = (c & 1) ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  CRC_TABLE[i] = c >>> 0;
}

function crc32(buf) {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc = CRC_TABLE[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodeRgbaPng(width, height, pixels) {
  const rowBytes = width * 4;
  const scanlines = Buffer.alloc((rowBytes + 1) * height);
  for (let y = 0; y < height; y++) {
    const dstOffset = y * (rowBytes + 1);
    const srcOffset = y * rowBytes;
    scanlines[dstOffset] = 0;
    scanlines.set(pixels.subarray(srcOffset, srcOffset + rowBytes), dstOffset + 1);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', deflateSync(scanlines, { level: 6 })),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}

function insideRoundedRect(x, y, rx, ry, rw, rh, radius) {
  if (x < rx || x > rx + rw || y < ry || y > ry + rh) return false;
  const cx = Math.max(rx + radius, Math.min(x, rx + rw - radius));
  const cy = Math.max(ry + radius, Math.min(y, ry + rh - radius));
  const dx = x - cx;
  const dy = y - cy;
  return dx * dx + dy * dy <= radius * radius;
}

function renderIconPixels(size) {
  const pixels = new Uint8Array(size * size * 4);
  const scale = size / 512;

  const fillPixel = (idx, r, g, b, a = 255) => {
    pixels[idx] = r;
    pixels[idx + 1] = g;
    pixels[idx + 2] = b;
    pixels[idx + 3] = a;
  };

  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      const x = (px + 0.5) / scale;
      const y = (py + 0.5) / scale;
      const idx = (py * size + px) * 4;

      if (!insideRoundedRect(x, y, 24, 24, 464, 464, 96)) {
        fillPixel(idx, 0, 0, 0, 0);
        continue;
      }

      // Background dark slate gradient
      const t = (x + y) / 1024;
      let r = Math.round(15 + t * 15);
      let g = Math.round(23 + t * 18);
      let b = Math.round(42 + t * 17);

      // Border
      if (!insideRoundedRect(x, y, 32, 32, 448, 448, 88)) {
        r = 51;
        g = 65;
        b = 85;
      }

      // Left page (Original PDF)
      if (insideRoundedRect(x, y, 88, 108, 156, 296, 18)) {
        r = 248;
        g = 250;
        b = 252;
        if (insideRoundedRect(x, y, 110, 140, 96, 16, 6)) {
          r = 15; g = 23; b = 42;
        } else if (
          insideRoundedRect(x, y, 110, 176, 112, 12, 5) ||
          insideRoundedRect(x, y, 110, 200, 104, 12, 5) ||
          insideRoundedRect(x, y, 110, 320, 112, 12, 5) ||
          insideRoundedRect(x, y, 110, 344, 88, 12, 5)
        ) {
          r = 148; g = 163; b = 184;
        } else if (insideRoundedRect(x, y, 104, 232, 124, 64, 10)) {
          if (!insideRoundedRect(x, y, 110, 238, 112, 52, 6)) {
            r = 37; g = 99; b = 235;
          } else {
            r = 219; g = 234; b = 254;
            if (insideRoundedRect(x, y, 116, 250, 98, 10, 4)) {
              r = 29; g = 78; b = 216;
            } else if (insideRoundedRect(x, y, 116, 268, 76, 10, 4)) {
              r = 59; g = 130; b = 246;
            }
          }
        }
      }

      // Right page (Reader)
      if (insideRoundedRect(x, y, 268, 108, 156, 296, 18)) {
        r = 255;
        g = 255;
        b = 255;
        if (insideRoundedRect(x, y, 290, 140, 108, 16, 6)) {
          r = 15; g = 23; b = 42;
        } else if (
          insideRoundedRect(x, y, 290, 178, 112, 10, 4) ||
          insideRoundedRect(x, y, 290, 198, 112, 10, 4) ||
          insideRoundedRect(x, y, 290, 218, 90, 10, 4) ||
          insideRoundedRect(x, y, 290, 314, 112, 10, 4) ||
          insideRoundedRect(x, y, 290, 334, 100, 10, 4) ||
          insideRoundedRect(x, y, 290, 354, 84, 10, 4)
        ) {
          r = 71; g = 85; b = 105;
        } else if (insideRoundedRect(x, y, 284, 246, 124, 44, 10)) {
          if (!insideRoundedRect(x, y, 289, 251, 114, 34, 6)) {
            r = 56; g = 189; b = 248;
          } else {
            r = 239; g = 246; b = 255;
            if (insideRoundedRect(x, y, 296, 263, 96, 10, 4)) {
              r = 2; g = 132; b = 199;
            }
          }
        }
      }

      // Sync badge across spine
      const dx = x - 256;
      const dy = y - 264;
      const distSq = dx * dx + dy * dy;
      if (distSq <= 31 * 31) {
        if (distSq >= 25 * 25) {
          r = 15; g = 23; b = 42;
        } else {
          r = 37; g = 99; b = 235;
          if (
            (Math.abs(dy + 7) <= 3 && dx >= -13 && dx <= 13) ||
            (Math.abs(dy - 7) <= 3 && dx >= -13 && dx <= 13)
          ) {
            r = 255; g = 255; b = 255;
          }
        }
      }

      fillPixel(idx, r, g, b, 255);
    }
  }

  return pixels;
}

export function generateDesktopIcons(outputDir) {
  fs.mkdirSync(outputDir, { recursive: true });
  const sizes = [64, 128, 256, 512];
  const generated = [];
  for (const size of sizes) {
    const pngBuffer = encodeRgbaPng(size, size, renderIconPixels(size));
    const filePath = path.join(outputDir, `icon-${size}x${size}.png`);
    fs.writeFileSync(filePath, pngBuffer);
    generated.push(filePath);
  }
  return generated;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const outDir = path.resolve(process.cwd(), 'desktop', 'assets', 'icons');
  const files = generateDesktopIcons(outDir);
  console.log('Generated desktop PNG icons:', files.join(', '));
}
