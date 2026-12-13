// An .xlsx is a zip file. Before it is opened we read the zip's table of contents and refuse
// "zip bombs": small files that expand to gigabytes. Pure, reads the bytes only.
export const ZIP_LIMITS = { maxEntries: 200, maxUncompressed: 40 * 1024 * 1024 };

/** Returns null when the zip is acceptable, or a message the user can read. */
export function checkZip(bytes: Uint8Array): string | null {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const bad = "That .xlsx file could not be read. Save it again from Excel and retry.";
  let eocd = -1;
  for (let i = bytes.byteLength - 22; i >= Math.max(0, bytes.byteLength - 22 - 65535); i--) {
    if (v.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) return bad;
  const entries = v.getUint16(eocd + 10, true);
  const cdSize = v.getUint32(eocd + 12, true);
  const cdOffset = v.getUint32(eocd + 16, true);
  if (entries === 0xffff || cdSize === 0xffffffff || cdOffset === 0xffffffff) return "That .xlsx file is too large or unusual to import.";
  if (entries > ZIP_LIMITS.maxEntries) return "That .xlsx file contains too many parts to import.";
  if (cdOffset + cdSize > bytes.byteLength) return bad;
  let p = cdOffset;
  let total = 0;
  for (let n = 0; n < entries; n++) {
    if (p + 46 > bytes.byteLength || v.getUint32(p, true) !== 0x02014b50) return bad;
    const size = v.getUint32(p + 24, true);
    if (size === 0xffffffff) return "That .xlsx file is too large or unusual to import.";
    total += size;
    if (total > ZIP_LIMITS.maxUncompressed) return "That .xlsx file would expand to far more than a normal spreadsheet. It was not opened.";
    p += 46 + v.getUint16(p + 28, true) + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
  }
  return null;
}
