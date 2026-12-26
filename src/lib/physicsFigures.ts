import { deflateSync } from 'node:zlib';

export type PhysicsPlateKind =
  | 'cover_field'
  | 'vector_field'
  | 'projectile_map'
  | 'spacetime_map'
  | 'centripetal_field'
  | 'potential_dipole'
  | 'energy_landscape';

// CRC32 lookup table for valid PNG chunk checksums
const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  CRC_TABLE[n] = c >>> 0;
}

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type: string, data: Buffer): Buffer {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  const combined = Buffer.concat([typeBuf, data]);
  crcBuf.writeUInt32BE(crc32(combined), 0);
  return Buffer.concat([length, typeBuf, data, crcBuf]);
}

function encodePngRgb(width: number, height: number, rgbData: Uint8Array): Buffer {
  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // color type RGB
  ihdr[10] = 0; // compression
  ihdr[11] = 0; // filter
  ihdr[12] = 0; // interlace

  const stride = width * 3;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    const rowStart = y * (stride + 1);
    raw[rowStart] = 0; // filter type None
    raw.set(rgbData.subarray(y * stride, (y + 1) * stride), rowStart + 1);
  }

  // Use level 6 balanced zlib compression (genuine image stream, fast generation)
  const compressed = deflateSync(raw, { level: 3 });
  return Buffer.concat([
    signature,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', compressed),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}

function clampByte(v: number): number {
  if (v <= 0) return 0;
  if (v >= 255) return 255;
  return v | 0;
}

// Deterministic fine drafting-paper micro-texture so plates look like crisp textbook lithographs
function paperGrain(x: number, y: number, seed: number): number {
  let n = Math.imul(x + seed * 31, 374761393) + Math.imul(y + seed * 17, 668265263);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) & 0xff) / 255 - 0.5;
}

function mixColor(
  a: [number, number, number],
  b: [number, number, number],
  t: number,
): [number, number, number] {
  const k = Math.max(0, Math.min(1, t));
  return [
    a[0] + (b[0] - a[0]) * k,
    a[1] + (b[1] - a[1]) * k,
    a[2] + (b[2] - a[2]) * k,
  ];
}

export function renderPhysicsPlatePng(
  kind: PhysicsPlateKind,
  width = 1120,
  height = 560,
): Buffer {
  const rgb = new Uint8Array(width * height * 3);

  const deepNavy: [number, number, number] = [18, 42, 74];
  const slateBlue: [number, number, number] = [48, 96, 148];
  const steelTeal: [number, number, number] = [66, 134, 158];
  const iceGray: [number, number, number] = [232, 239, 246];
  const paperWhite: [number, number, number] = [247, 249, 252];
  const amberAccent: [number, number, number] = [196, 128, 48];
  const crimsonAccent: [number, number, number] = [168, 56, 56];

  const seed = kind.length * 13 + kind.charCodeAt(0);

  for (let y = 0; y < height; y++) {
    const ny = y / (height - 1); // 0..1 top->bottom
    for (let x = 0; x < width; x++) {
      const nx = x / (width - 1); // 0..1 left->right
      let col: [number, number, number] = paperWhite;

      if (kind === 'cover_field') {
        const u = nx * 2 - 1;
        const v = (ny * 2 - 1) * (height / width);
        const r1 = Math.hypot(u + 0.38, v - 0.04) + 0.001;
        const r2 = Math.hypot(u - 0.42, v + 0.06) + 0.001;
        const field = Math.sin(r1 * 24) * 0.45 + Math.cos(r2 * 20) * 0.45 + Math.sin((u + v) * 8) * 0.1;
        const contour = Math.exp(-Math.pow(Math.abs(((field * 3) % 1 + 1) % 1 - 0.5) * 14, 2));
        const baseT = 0.5 + 0.5 * (1 / (1 + r1 * 2.2) - 1 / (1 + r2 * 2.2));
        col = mixColor(deepNavy, steelTeal, baseT);
        col = mixColor(col, [215, 228, 242], contour * 0.28);
        const grain = paperGrain(x, y, seed) * 20;
        col = [col[0] + grain, col[1] + grain, col[2] + grain];
      } else if (kind === 'vector_field') {
        const u = (nx - 0.5) * 4;
        const v = (0.5 - ny) * 2.2;
        const mag = Math.hypot(-v + 0.3 * u, u - 0.3 * v);
        const t = Math.min(1, mag / 2.6);
        col = mixColor(iceGray, slateBlue, t * 0.85);
        const iso = Math.abs(((mag * 4.5) % 1) - 0.5) < 0.04;
        if (iso) col = mixColor(col, deepNavy, 0.55);
        const psi = 0.5 * (u * u + v * v) + 0.45 * Math.atan2(v, u);
        if (Math.abs(((psi * 1.4) % 1 + 1) % 1 - 0.5) < 0.03) {
          col = mixColor(col, amberAccent, 0.85);
        }
        const grain = paperGrain(x, y, seed) * 14;
        col = [col[0] + grain, col[1] + grain, col[2] + grain];
      } else if (kind === 'projectile_map') {
        const rx = nx * 105; // distance m
        const ry = (1 - ny) * 42; // height m
        const g = 9.81;
        const v0 = 30;
        const maxH = (v0 * v0) / (2 * g);
        const energyBg = Math.min(1, ry / (maxH * 1.05));
        col = mixColor(iceGray, [214, 228, 242], energyBg);
        // Parabolic envelope: y = v0^2/(2g) - g*x^2/(2*v0^2)
        const envY = maxH - (g * rx * rx) / (2 * v0 * v0);
        if (Math.abs(ry - envY) < 0.38 && envY >= 0) {
          col = mixColor(col, crimsonAccent, 0.8);
        }
        const angles = [20, 30, 45, 60, 75];
        for (let aIdx = 0; aIdx < angles.length; aIdx++) {
          const rad = (angles[aIdx] * Math.PI) / 180;
          const tFlight = rx / (v0 * Math.cos(rad));
          const py = v0 * Math.sin(rad) * tFlight - 0.5 * g * tFlight * tFlight;
          if (py >= 0 && Math.abs(ry - py) < 0.42) {
            col = aIdx === 2 ? amberAccent : deepNavy;
          }
        }
        const grain = paperGrain(x, y, seed) * 14;
        col = [col[0] + grain, col[1] + grain, col[2] + grain];
      } else if (kind === 'spacetime_map') {
        const t = nx * 10; // seconds
        const pos = (1 - ny) * 120; // meters
        const band = ((Math.floor(pos / 10) + Math.floor(t)) % 2 === 0) ? 0.05 : 0;
        col = mixColor(paperWhite, iceGray, band + nx * 0.2);
        const v1 = 4;
        const v2 = 8;
        const v3 = 12;
        if (Math.abs(pos - v1 * t) < 0.85) col = steelTeal;
        if (Math.abs(pos - v2 * t) < 0.85) col = deepNavy;
        if (Math.abs(pos - v3 * t) < 0.85) col = amberAccent;
        if (Math.abs(pos - (20 + 6 * t)) < 0.7) col = crimsonAccent;
        // Phase contours of constant velocity ratio
        const ratio = pos / (t + 0.35);
        if (Math.abs(((ratio * 0.25) % 1) - 0.5) < 0.025) {
          col = mixColor(col, slateBlue, 0.28);
        }
        const grain = paperGrain(x, y, seed) * 13;
        col = [col[0] + grain, col[1] + grain, col[2] + grain];
      } else if (kind === 'centripetal_field') {
        const u = (nx - 0.5) * 2.6;
        const v = (0.5 - ny) * 2.6 * (height / width);
        const r = Math.hypot(u, v);
        const aMag = Math.min(1, r / 1.15);
        col = mixColor([240, 245, 250], deepNavy, aMag * 0.72);
        const rings = [0.22, 0.42, 0.62, 0.82];
        for (const ring of rings) {
          if (Math.abs(r - ring) < 0.012) {
            col = mixColor(col, amberAccent, 0.9);
          }
        }
        // Angular spokes
        const theta = Math.atan2(v, u);
        if (r > 0.14 && r < 0.9 && Math.abs(Math.sin(theta * 6)) < 0.03) {
          col = mixColor(col, [220, 232, 245], 0.55);
        }
        const grain = paperGrain(x, y, seed) * 15;
        col = [col[0] + grain, col[1] + grain, col[2] + grain];
      } else if (kind === 'potential_dipole') {
        const u = (nx - 0.5) * 3.4;
        const v = (0.5 - ny) * 1.8;
        const d1 = Math.hypot(u + 0.65, v) + 0.18;
        const d2 = Math.hypot(u - 0.65, v) + 0.18;
        const potential = 1 / d1 - 1 / d2;
        const t = 0.5 + 0.5 * Math.tanh(potential * 0.9);
        col = mixColor(slateBlue, amberAccent, t);
        const level = ((potential * 2.4) % 1 + 1) % 1;
        if (Math.abs(level - 0.5) < 0.045) {
          col = mixColor(col, deepNavy, 0.65);
        }
        if (d1 < 0.25 || d2 < 0.25) {
          col = d1 < 0.25 ? crimsonAccent : deepNavy;
        }
        const grain = paperGrain(x, y, seed) * 15;
        col = [col[0] + grain, col[1] + grain, col[2] + grain];
      } else {
        // energy_landscape: double-well potential U(x) = 0.45*(x^2 - 1)^2 + 0.12*x
        const u = (nx - 0.5) * 3.2;
        const eAxis = (1 - ny) * 2.2;
        const pot = 0.45 * Math.pow(u * u - 1, 2) + 0.12 * u + 0.18;
        if (eAxis < pot) {
          const depth = Math.min(1, (pot - eAxis) / 1.4);
          col = mixColor(steelTeal, deepNavy, depth);
        } else {
          col = mixColor(paperWhite, iceGray, Math.min(1, (eAxis - pot) * 0.45));
        }
        // Horizontal total-energy levels E1, E2, E3
        const levels = [0.55, 0.85, 1.25];
        for (let l = 0; l < levels.length; l++) {
          if (Math.abs(eAxis - levels[l]) < 0.012) {
            col = l === 1 ? crimsonAccent : amberAccent;
          }
        }
        if (Math.abs(eAxis - pot) < 0.018) {
          col = deepNavy;
        }
        const grain = paperGrain(x, y, seed) * 14;
        col = [col[0] + grain, col[1] + grain, col[2] + grain];
      }

      // Crisp scientific grid lines every ~80px
      if (x % 80 === 0 || y % 80 === 0) {
        col = mixColor(col, [100, 116, 139], 0.22);
      }

      // 2px crisp border frame
      if (x < 2 || x >= width - 2 || y < 2 || y >= height - 2) {
        col = deepNavy;
      }

      const idx = (y * width + x) * 3;
      rgb[idx] = clampByte(col[0]);
      rgb[idx + 1] = clampByte(col[1]);
      rgb[idx + 2] = clampByte(col[2]);
    }
  }

  return encodePngRgb(width, height, rgb);
}
