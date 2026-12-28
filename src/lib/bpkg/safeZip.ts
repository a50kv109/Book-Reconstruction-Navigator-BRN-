import zlib from 'node:zlib';

export interface ZipEntryInput {
  path: string;
  data: Buffer;
  store?: boolean;
}

export interface ZipExtractedEntry {
  path: string;
  data: Buffer;
  compressedSize: number;
  uncompressedSize: number;
  crc32: number;
  method: number;
}

export interface ZipSecurityLimits {
  maxEntries: number;
  maxSingleFileBytes: number;
  maxTotalUncompressedBytes: number;
  maxCompressionRatio: number;
}

export const DEFAULT_ZIP_LIMITS: ZipSecurityLimits = {
  maxEntries: 512,
  maxSingleFileBytes: 64 * 1024 * 1024, // 64 MB
  maxTotalUncompressedBytes: 128 * 1024 * 1024, // 128 MB
  maxCompressionRatio: 100,
};

export class ZipSecurityError extends Error {
  public readonly code:
    | 'INVALID_ZIP'
    | 'ZIP_SLIP'
    | 'UNSAFE_PATH'
    | 'SYMLINK_FORBIDDEN'
    | 'DUPLICATE_ENTRY'
    | 'TOO_MANY_ENTRIES'
    | 'ENTRY_TOO_LARGE'
    | 'TOTAL_TOO_LARGE'
    | 'COMPRESSION_RATIO_EXCEEDED'
    | 'UNSUPPORTED_METHOD'
    | 'CRC_MISMATCH'
    | 'ENCRYPTED_ENTRY';

  constructor(
    code:
      | 'INVALID_ZIP'
      | 'ZIP_SLIP'
      | 'UNSAFE_PATH'
      | 'SYMLINK_FORBIDDEN'
      | 'DUPLICATE_ENTRY'
      | 'TOO_MANY_ENTRIES'
      | 'ENTRY_TOO_LARGE'
      | 'TOTAL_TOO_LARGE'
      | 'COMPRESSION_RATIO_EXCEEDED'
      | 'UNSUPPORTED_METHOD'
      | 'CRC_MISMATCH'
      | 'ENCRYPTED_ENTRY',
    message: string,
  ) {
    super(message);
    this.code = code;
    this.name = 'ZipSecurityError';
  }
}

const CRC_TABLE = new Uint32Array(256);
for (let i = 0; i < 256; i++) {
  let c = i;
  for (let k = 0; k < 8; k++) {
    c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  CRC_TABLE[i] = c >>> 0;
}

export function crc32(buffer: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buffer.length; i++) {
    c = CRC_TABLE[(c ^ buffer[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

const SAFE_ENTRY_PATH_RE =
  /^(?!\.{1,2}(?:\/|$))[A-Za-z0-9._-]+(?:\/(?!\.{1,2}(?:\/|$))[A-Za-z0-9._-]+)*$/;

export function assertSafeZipEntryPath(entryPath: string): void {
  if (!entryPath || typeof entryPath !== 'string') {
    throw new ZipSecurityError('UNSAFE_PATH', 'Путь файла в архиве пуст.');
  }
  if (entryPath.includes('\0')) {
    throw new ZipSecurityError('UNSAFE_PATH', 'Путь файла в архиве содержит нулевой байт.');
  }
  if (entryPath.includes('\\')) {
    throw new ZipSecurityError('ZIP_SLIP', `Запрещён обратный слэш в пути архива: "${entryPath}".`);
  }
  if (entryPath.startsWith('/') || /^[A-Za-z]:/.test(entryPath)) {
    throw new ZipSecurityError('ZIP_SLIP', `Запрещён абсолютный путь в архиве: "${entryPath}".`);
  }
  const segments = entryPath.split('/');
  if (segments.some((s) => s === '..' || s === '.' || s === '')) {
    throw new ZipSecurityError('ZIP_SLIP', `Обнаружена попытка выхода за каталог (ZIP Slip): "${entryPath}".`);
  }
  if (!SAFE_ENTRY_PATH_RE.test(entryPath)) {
    throw new ZipSecurityError('UNSAFE_PATH', `Недопустимые символы в пути архива: "${entryPath}".`);
  }
}

/**
 * Creates a deterministic, cross-platform ZIP archive using Node.js built-in zlib.
 */
export function createSafeZipBuffer(entries: ZipEntryInput[]): Buffer {
  const seen = new Set<string>();
  const localChunks: Buffer[] = [];
  const centralChunks: Buffer[] = [];
  let offset = 0;

  // Deterministic DOS timestamp (2025-01-01 00:00:00)
  const dosTime = 0x0000;
  const dosDate = ((2025 - 1980) << 9) | (1 << 5) | 1;

  for (const entry of entries) {
    assertSafeZipEntryPath(entry.path);
    if (seen.has(entry.path)) {
      throw new ZipSecurityError('DUPLICATE_ENTRY', `Дубликат записи в создаваемом ZIP: "${entry.path}".`);
    }
    seen.add(entry.path);

    const nameBuf = Buffer.from(entry.path, 'utf8');
    const raw = entry.data;
    const checksum = crc32(raw);

    const preferStore = Boolean(entry.store) || raw.length === 0 || entry.path.endsWith('.png');
    const compressed = preferStore ? raw : zlib.deflateRawSync(raw, { level: 6 });
    const useStore = preferStore || compressed.length >= raw.length;
    const method = useStore ? 0 : 8;
    const payload = useStore ? raw : compressed;

    // Local file header (30 bytes + name)
    const lfh = Buffer.alloc(30);
    lfh.writeUInt32LE(0x04034b50, 0);
    lfh.writeUInt16LE(20, 4); // version needed
    lfh.writeUInt16LE(0x0800, 6); // UTF-8 flag
    lfh.writeUInt16LE(method, 8);
    lfh.writeUInt16LE(dosTime, 10);
    lfh.writeUInt16LE(dosDate, 12);
    lfh.writeUInt32LE(checksum, 14);
    lfh.writeUInt32LE(payload.length, 18);
    lfh.writeUInt32LE(raw.length, 22);
    lfh.writeUInt16LE(nameBuf.length, 26);
    lfh.writeUInt16LE(0, 28); // extra len

    localChunks.push(lfh, nameBuf, payload);

    // Central directory header (46 bytes + name)
    const cdh = Buffer.alloc(46);
    cdh.writeUInt32LE(0x02014b50, 0);
    cdh.writeUInt16LE((3 << 8) | 20, 4); // UNIX + 2.0
    cdh.writeUInt16LE(20, 6); // version needed
    cdh.writeUInt16LE(0x0800, 8); // UTF-8 flag
    cdh.writeUInt16LE(method, 10);
    cdh.writeUInt16LE(dosTime, 12);
    cdh.writeUInt16LE(dosDate, 14);
    cdh.writeUInt32LE(checksum, 16);
    cdh.writeUInt32LE(payload.length, 20);
    cdh.writeUInt32LE(raw.length, 24);
    cdh.writeUInt16LE(nameBuf.length, 28);
    cdh.writeUInt16LE(0, 30); // extra len
    cdh.writeUInt16LE(0, 32); // comment len
    cdh.writeUInt16LE(0, 34); // disk number
    cdh.writeUInt16LE(0, 36); // internal attrs
    cdh.writeUInt32LE((0o100644 << 16) >>> 0, 38); // regular file 0644
    cdh.writeUInt32LE(offset, 42);

    centralChunks.push(cdh, nameBuf);
    offset += lfh.length + nameBuf.length + payload.length;
  }

  const centralDirBuf = Buffer.concat(centralChunks);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralDirBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localChunks, centralDirBuf, eocd]);
}

function findEocdOffset(zipBuffer: Buffer): number {
  const minOffset = Math.max(0, zipBuffer.length - 65557);
  for (let i = zipBuffer.length - 22; i >= minOffset; i--) {
    if (zipBuffer.readUInt32LE(i) === 0x06054b50) {
      const commentLen = zipBuffer.readUInt16LE(i + 20);
      if (i + 22 + commentLen === zipBuffer.length) {
        return i;
      }
    }
  }
  return -1;
}

/**
 * Safely reads & validates a ZIP buffer with full protection against:
 * - ZIP Slip / path traversal / backslashes / absolute paths
 * - UNIX symlinks
 * - Duplicate entry names
 * - Encrypted entries
 * - Zip bombs (entry count, single file size, total uncompressed size, compression ratio, zlib maxOutputLength)
 * - CRC-32 mismatch
 */
export function readSafeZipBuffer(
  zipBuffer: Buffer,
  limits: Partial<ZipSecurityLimits> = {},
): ZipExtractedEntry[] {
  const cfg: ZipSecurityLimits = { ...DEFAULT_ZIP_LIMITS, ...limits };
  if (!zipBuffer || zipBuffer.length < 22) {
    throw new ZipSecurityError('INVALID_ZIP', 'Файл слишком мал и не является корректным ZIP-архивом.');
  }

  const eocdOffset = findEocdOffset(zipBuffer);
  if (eocdOffset === -1) {
    throw new ZipSecurityError('INVALID_ZIP', 'Не найден заголовок End of Central Directory (EOCD).');
  }

  const entryCount = zipBuffer.readUInt16LE(eocdOffset + 10);
  const centralDirSize = zipBuffer.readUInt32LE(eocdOffset + 12);
  const centralDirOffset = zipBuffer.readUInt32LE(eocdOffset + 16);

  if (entryCount === 0) {
    throw new ZipSecurityError('INVALID_ZIP', 'ZIP-архив не содержит файлов.');
  }
  if (entryCount > cfg.maxEntries) {
    throw new ZipSecurityError(
      'TOO_MANY_ENTRIES',
      `Слишком много записей в архиве: ${entryCount} > ${cfg.maxEntries}.`,
    );
  }
  if (centralDirOffset + centralDirSize > zipBuffer.length) {
    throw new ZipSecurityError('INVALID_ZIP', 'Центральный каталог ZIP выходит за пределы файла.');
  }

  const entries: ZipExtractedEntry[] = [];
  const seenPaths = new Set<string>();
  let totalUncompressed = 0;
  let cdPos = centralDirOffset;

  for (let i = 0; i < entryCount; i++) {
    if (cdPos + 46 > zipBuffer.length || zipBuffer.readUInt32LE(cdPos) !== 0x02014b50) {
      throw new ZipSecurityError('INVALID_ZIP', `Повреждённый заголовок центрального каталога (#${i}).`);
    }

    const flags = zipBuffer.readUInt16LE(cdPos + 8);
    const method = zipBuffer.readUInt16LE(cdPos + 10);
    const expectedCrc = zipBuffer.readUInt32LE(cdPos + 16);
    const compressedSize = zipBuffer.readUInt32LE(cdPos + 20);
    const declaredUncompressedSize = zipBuffer.readUInt32LE(cdPos + 24);
    const nameLen = zipBuffer.readUInt16LE(cdPos + 28);
    const extraLen = zipBuffer.readUInt16LE(cdPos + 30);
    const commentLen = zipBuffer.readUInt16LE(cdPos + 32);
    const externalAttr = zipBuffer.readUInt32LE(cdPos + 38);
    const localHeaderOffset = zipBuffer.readUInt32LE(cdPos + 42);

    const nameEnd = cdPos + 46 + nameLen;
    if (nameEnd > zipBuffer.length) {
      throw new ZipSecurityError('INVALID_ZIP', 'Имя файла в ZIP выходит за пределы буфера.');
    }
    const entryName = zipBuffer.subarray(cdPos + 46, nameEnd).toString('utf8');
    cdPos = nameEnd + extraLen + commentLen;

    // Reject encrypted archives
    if ((flags & 0x01) !== 0) {
      throw new ZipSecurityError('ENCRYPTED_ENTRY', `Зашифрованная запись в пакете не поддерживается: "${entryName}".`);
    }

    // Reject UNIX symlinks (S_IFLNK = 0o120000)
    const unixMode = (externalAttr >>> 16) & 0o170000;
    if (unixMode === 0o120000) {
      throw new ZipSecurityError('SYMLINK_FORBIDDEN', `Символические ссылки в пакете запрещены: "${entryName}".`);
    }

    // Skip pure directory markers after safe check
    if (entryName.endsWith('/')) {
      const stripped = entryName.slice(0, -1);
      if (stripped.length > 0) assertSafeZipEntryPath(stripped);
      continue;
    }

    assertSafeZipEntryPath(entryName);

    if (seenPaths.has(entryName)) {
      throw new ZipSecurityError('DUPLICATE_ENTRY', `Обнаружен дубликат пути в архиве: "${entryName}".`);
    }
    seenPaths.add(entryName);

    if (declaredUncompressedSize > cfg.maxSingleFileBytes) {
      throw new ZipSecurityError(
        'ENTRY_TOO_LARGE',
        `Файл "${entryName}" превышает лимит размера (${declaredUncompressedSize} > ${cfg.maxSingleFileBytes}).`,
      );
    }

    if (localHeaderOffset + 30 > zipBuffer.length || zipBuffer.readUInt32LE(localHeaderOffset) !== 0x04034b50) {
      throw new ZipSecurityError('INVALID_ZIP', `Повреждённый локальный заголовок для "${entryName}".`);
    }

    const lfNameLen = zipBuffer.readUInt16LE(localHeaderOffset + 26);
    const lfExtraLen = zipBuffer.readUInt16LE(localHeaderOffset + 28);
    const dataStart = localHeaderOffset + 30 + lfNameLen + lfExtraLen;
    const dataEnd = dataStart + compressedSize;
    if (dataEnd > zipBuffer.length) {
      throw new ZipSecurityError('INVALID_ZIP', `Данные файла "${entryName}" выходят за пределы архива.`);
    }

    const compressedBuf = zipBuffer.subarray(dataStart, dataEnd);
    let data: Buffer;

    if (method === 0) {
      if (compressedBuf.length > cfg.maxSingleFileBytes) {
        throw new ZipSecurityError('ENTRY_TOO_LARGE', `Файл "${entryName}" превышает лимит размера.`);
      }
      data = Buffer.from(compressedBuf);
    } else if (method === 8) {
      try {
        data = zlib.inflateRawSync(compressedBuf, { maxOutputLength: cfg.maxSingleFileBytes });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.includes('maxOutputLength') || msg.includes('Buffer length')) {
          throw new ZipSecurityError(
            'ENTRY_TOO_LARGE',
            `Файл "${entryName}" при распаковке превысил лимит ${cfg.maxSingleFileBytes} байт.`,
          );
        }
        throw new ZipSecurityError('INVALID_ZIP', `Не удалось распаковать "${entryName}": ${msg}`);
      }
    } else {
      throw new ZipSecurityError(
        'UNSUPPORTED_METHOD',
        `Неподдерживаемый метод сжатия (${method}) для файла "${entryName}".`,
      );
    }

    // Check actual compression ratio against zip bomb attacks
    if (data.length > 64 * 1024) {
      const denom = Math.max(1, compressedBuf.length);
      const ratio = data.length / denom;
      if (ratio > cfg.maxCompressionRatio) {
        throw new ZipSecurityError(
          'COMPRESSION_RATIO_EXCEEDED',
          `Аномальный коэффициент сжатия (${ratio.toFixed(1)}x) у файла "${entryName}".`,
        );
      }
    }

    totalUncompressed += data.length;
    if (totalUncompressed > cfg.maxTotalUncompressedBytes) {
      throw new ZipSecurityError(
        'TOTAL_TOO_LARGE',
        `Суммарный распакованный размер превышает лимит (${totalUncompressed} > ${cfg.maxTotalUncompressedBytes}).`,
      );
    }

    const actualCrc = crc32(data);
    if (actualCrc !== expectedCrc) {
      throw new ZipSecurityError('CRC_MISMATCH', `Несовпадение CRC-32 для файла "${entryName}".`);
    }

    entries.push({
      path: entryName,
      data,
      compressedSize: compressedBuf.length,
      uncompressedSize: data.length,
      crc32: actualCrc,
      method,
    });
  }

  return entries;
}
