import { deflateSync } from 'node:zlib';

const CRC_TABLE = new Uint32Array(256);
for (let i = 0; i < 256; i++) {
  let c = i;
  for (let k = 0; k < 8; k++) {
    c = (c & 1) ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  CRC_TABLE[i] = c >>> 0;
}

function crc32(buf: Buffer): number {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc = CRC_TABLE[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function makeChunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

/**
 * Encodes raw pixels (GRAY 1Bpp, RGB 3Bpp, or RGBA 4Bpp) into a valid PNG buffer.
 */
export function encodePixelsToPng(
  width: number,
  height: number,
  pixels: Uint8Array | Uint8ClampedArray,
  channels: 1 | 3 | 4,
): Buffer {
  const expected = width * height * channels;
  if (width <= 0 || height <= 0 || pixels.length < expected) {
    throw new Error(`Invalid pixel buffer: ${width}x${height}x${channels}, got ${pixels.length} bytes`);
  }

  const colorType = channels === 1 ? 0 : channels === 3 ? 2 : 6;
  const rowBytes = width * channels;
  const scanlines = Buffer.alloc((rowBytes + 1) * height);

  for (let y = 0; y < height; y++) {
    const dstOffset = y * (rowBytes + 1);
    const srcOffset = y * rowBytes;
    scanlines[dstOffset] = 0; // PNG filter type: None
    scanlines.set(pixels.subarray(srcOffset, srcOffset + rowBytes), dstOffset + 1);
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = colorType;
  ihdr[10] = 0; // compression
  ihdr[11] = 0; // filter
  ihdr[12] = 0; // interlace

  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const compressed = deflateSync(scanlines, { level: 3 });

  return Buffer.concat([
    signature,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', compressed),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}
