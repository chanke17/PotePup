/**
 * Zero-dependency pure-JS ZIP archive builder (STORE method 0 & DEFLATE method 8)
 * for PotePup `.potepup` skin packs.
 *
 * Uses only Node.js built-in `node:zlib` and produces standard ZIP files
 * compatible with `tools/potepup-skin-validator/validate.mjs`, PotePup's
 * offline drag-and-drop loader, and OS archive utilities.
 */

import zlib from "node:zlib";

const CRC32_TABLE = new Uint32Array(256);
for (let i = 0; i < 256; i++) {
  let c = i;
  for (let k = 0; k < 8; k++) {
    c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
  }
  CRC32_TABLE[i] = c >>> 0;
}

/**
 * Compute unsigned 32-bit IEEE 802.3 CRC-32 checksum.
 * @param {Uint8Array | Buffer} bytes
 * @returns {number}
 */
export function crc32(bytes) {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    c = CRC32_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

/**
 * Convert a Date to MS-DOS time/date fields used in ZIP headers.
 * @param {Date} date
 * @returns {{ dosTime: number, dosDate: number }}
 */
function toDosDateTime(date) {
  const year = Math.max(1980, Math.min(2107, date.getFullYear()));
  const month = date.getMonth() + 1;
  const day = date.getDate();
  const hours = date.getHours();
  const minutes = date.getMinutes();
  const seconds = Math.floor(date.getSeconds() / 2);
  const dosTime = (hours << 11) | (minutes << 5) | seconds;
  const dosDate = ((year - 1980) << 9) | (month << 5) | day;
  return { dosTime, dosDate };
}

/**
 * Validate and normalize an archive entry path (blocks zip-slip & backslashes).
 * @param {string} rawName
 * @returns {string}
 */
function assertSafeEntryName(rawName) {
  if (typeof rawName !== "string" || rawName.length === 0 || rawName.length > 240) {
    throw new Error(`Invalid ZIP entry name: ${JSON.stringify(rawName)}`);
  }
  if (rawName.includes("\0") || rawName.includes("\\") || rawName.startsWith("/") || /^[A-Za-z]:/.test(rawName)) {
    throw new Error(`Unsafe ZIP entry path rejected: ${JSON.stringify(rawName)}`);
  }
  const segs = rawName.split("/");
  for (const seg of segs) {
    if (seg === "" || seg === "." || seg === "..") {
      throw new Error(`Path traversal segment in ZIP entry: ${JSON.stringify(rawName)}`);
    }
  }
  return segs.join("/");
}

const ALREADY_COMPRESSED_EXT = /\.(?:png|webp|jpg|jpeg|zip|gz)$/i;

/**
 * Build a ZIP Buffer from an array of `{ name, data, compress? }` entries.
 *
 * By default, text/JSON entries use DEFLATE (method 8) when smaller than raw,
 * while already-compressed PNG/WebP entries use STORE (method 0) for speed
 * and optimal size.
 *
 * @param {Array<{ name: string, data: Buffer | Uint8Array | string, compress?: boolean }>} entries
 * @param {{ compress?: boolean, mtime?: Date }} [options]
 * @returns {Buffer}
 */
export function buildZip(entries, options = {}) {
  if (!Array.isArray(entries) || entries.length === 0) {
    throw new Error("ZIP archive requires at least one entry.");
  }

  const defaultCompress = options.compress !== false;
  const { dosTime, dosDate } = toDosDateTime(options.mtime instanceof Date ? options.mtime : new Date());
  const seen = new Set();

  const localParts = [];
  const centralParts = [];
  let offset = 0;
  let centralSize = 0;

  for (const entry of entries) {
    const safeName = assertSafeEntryName(entry.name);
    if (seen.has(safeName)) {
      throw new Error(`Duplicate ZIP entry: "${safeName}"`);
    }
    seen.add(safeName);

    const nameBuf = Buffer.from(safeName, "utf8");
    const rawBuf = Buffer.isBuffer(entry.data)
      ? entry.data
      : entry.data instanceof Uint8Array
        ? Buffer.from(entry.data.buffer, entry.data.byteOffset, entry.data.byteLength)
        : Buffer.from(String(entry.data), "utf8");

    const checksum = crc32(rawBuf);
    const shouldTryDeflate =
      entry.compress !== undefined
        ? Boolean(entry.compress)
        : defaultCompress && !ALREADY_COMPRESSED_EXT.test(safeName) && rawBuf.length > 64;

    let method = 0;
    let payloadBuf = rawBuf;
    if (shouldTryDeflate) {
      const deflated = zlib.deflateRawSync(rawBuf, { level: 6 });
      if (deflated.length < rawBuf.length) {
        method = 8;
        payloadBuf = deflated;
      }
    }

    // Local File Header (30 bytes + filename)
    const lh = Buffer.alloc(30 + nameBuf.length);
    lh.writeUInt32LE(0x04034b50, 0);        // Signature
    lh.writeUInt16LE(20, 4);                // Version needed (2.0)
    lh.writeUInt16LE(0x0800, 6);            // General purpose bit flag (UTF-8)
    lh.writeUInt16LE(method, 8);            // Compression method (0=STORE, 8=DEFLATE)
    lh.writeUInt16LE(dosTime, 10);          // Mod time
    lh.writeUInt16LE(dosDate, 12);          // Mod date
    lh.writeUInt32LE(checksum, 14);         // CRC-32
    lh.writeUInt32LE(payloadBuf.length, 18);// Compressed size
    lh.writeUInt32LE(rawBuf.length, 22);    // Uncompressed size
    lh.writeUInt16LE(nameBuf.length, 26);   // File name length
    lh.writeUInt16LE(0, 28);                // Extra field length
    nameBuf.copy(lh, 30);

    // Central Directory File Header (46 bytes + filename)
    const cd = Buffer.alloc(46 + nameBuf.length);
    cd.writeUInt32LE(0x02014b50, 0);        // Signature
    cd.writeUInt16LE((3 << 8) | 20, 4);     // Version made by (Unix, 2.0)
    cd.writeUInt16LE(20, 6);                // Version needed (2.0)
    cd.writeUInt16LE(0x0800, 8);            // General purpose bit flag (UTF-8)
    cd.writeUInt16LE(method, 10);           // Compression method
    cd.writeUInt16LE(dosTime, 12);          // Mod time
    cd.writeUInt16LE(dosDate, 14);          // Mod date
    cd.writeUInt32LE(checksum, 16);         // CRC-32
    cd.writeUInt32LE(payloadBuf.length, 20);// Compressed size
    cd.writeUInt32LE(rawBuf.length, 24);    // Uncompressed size
    cd.writeUInt16LE(nameBuf.length, 28);   // File name length
    cd.writeUInt16LE(0, 30);                // Extra field length
    cd.writeUInt16LE(0, 32);                // File comment length
    cd.writeUInt16LE(0, 34);                // Disk number start
    cd.writeUInt16LE(0, 36);                // Internal file attributes
    cd.writeUInt32LE((0o100644 << 16) >>> 0, 38); // External file attributes (regular file 0644)
    cd.writeUInt32LE(offset, 42);           // Relative offset of local header
    nameBuf.copy(cd, 46);

    localParts.push(lh, payloadBuf);
    centralParts.push(cd);
    offset += lh.length + payloadBuf.length;
    centralSize += cd.length;
  }

  // End of Central Directory Record (22 bytes)
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);        // Signature
  eocd.writeUInt16LE(0, 4);                 // Disk number
  eocd.writeUInt16LE(0, 6);                 // Start disk
  eocd.writeUInt16LE(entries.length, 8);    // Entries on this disk
  eocd.writeUInt16LE(entries.length, 10);   // Total entries
  eocd.writeUInt32LE(centralSize, 12);      // Size of central directory
  eocd.writeUInt32LE(offset, 16);           // Offset of central directory
  eocd.writeUInt16LE(0, 20);                // Comment length

  return Buffer.concat([...localParts, ...centralParts, eocd]);
}
