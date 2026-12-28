import { inflateRawSync } from "node:zlib";
import { u16, u32 } from "./bytes.js";

export const ZIP_LOCAL = 0x04034b50;
export const ZIP_CENTRAL = 0x02014b50;
export const ZIP_EOCD = 0x06054b50;
export const ZIP_STORED = 0;
export const ZIP_DEFLATE = 8;
export const PAGE_16K = 16384;

export interface ZipEntry {
  name: string;
  method: number;
  compressedSize: number;
  uncompressedSize: number;
  localHeaderOffset: number;
  dataOffset: number;
  zipAligned16k: boolean;
  stored: boolean;
}

export interface ZipArchive {
  entries: ZipEntry[];
}

function findEocd(buf: Uint8Array): number {
  const min = Math.max(0, buf.length - 22 - 65535);
  for (let i = buf.length - 22; i >= min; i -= 1) {
    if (u32(buf, i) === ZIP_EOCD) {
      return i;
    }
  }
  throw new Error("ZIP end of central directory not found");
}

export function parseZip(buf: Uint8Array): ZipArchive {
  if (buf.length < 22) {
    throw new Error("ZIP buffer too small");
  }
  const eocd = findEocd(buf);
  const count = u16(buf, eocd + 10);
  const cdSize = u32(buf, eocd + 12);
  const cdOff = u32(buf, eocd + 16);
  if (cdOff + cdSize > buf.length) {
    throw new Error("ZIP central directory overruns buffer");
  }

  const entries: ZipEntry[] = [];
  let cursor = cdOff;
  for (let i = 0; i < count; i += 1) {
    if (u32(buf, cursor) !== ZIP_CENTRAL) {
      throw new Error(`bad central directory signature at ${cursor}`);
    }
    const method = u16(buf, cursor + 10);
    const compressedSize = u32(buf, cursor + 20);
    const uncompressedSize = u32(buf, cursor + 24);
    const nameLen = u16(buf, cursor + 28);
    const extraLen = u16(buf, cursor + 30);
    const commentLen = u16(buf, cursor + 32);
    const localHeaderOffset = u32(buf, cursor + 42);
    const name = Buffer.from(buf.subarray(cursor + 46, cursor + 46 + nameLen)).toString("utf8");
    if (u32(buf, localHeaderOffset) !== ZIP_LOCAL) {
      throw new Error(`bad local header for ${name}`);
    }
    const localNameLen = u16(buf, localHeaderOffset + 26);
    const localExtraLen = u16(buf, localHeaderOffset + 28);
    const dataOffset = localHeaderOffset + 30 + localNameLen + localExtraLen;
    entries.push({
      name,
      method,
      compressedSize,
      uncompressedSize,
      localHeaderOffset,
      dataOffset,
      zipAligned16k: dataOffset % PAGE_16K === 0,
      stored: method === ZIP_STORED,
    });
    cursor += 46 + nameLen + extraLen + commentLen;
  }
  return { entries };
}

export function readZipEntry(buf: Uint8Array, entry: ZipEntry): Uint8Array {
  const start = entry.dataOffset;
  const end = start + entry.compressedSize;
  if (end > buf.length) {
    throw new Error(`ZIP entry ${entry.name} overruns buffer`);
  }
  const payload = buf.subarray(start, end);
  if (entry.method === ZIP_STORED) {
    return payload;
  }
  if (entry.method === ZIP_DEFLATE) {
    return inflateRawSync(payload);
  }
  throw new Error(`unsupported ZIP method ${entry.method} for ${entry.name}`);
}

export function isZip(buf: Uint8Array): boolean {
  return buf.length >= 4 && u32(buf, 0) === ZIP_LOCAL;
}

export function abiFromLibPath(name: string): string | null {
  const match = /^lib\/([^/]+)\/[^/]+\.so$/.exec(name);
  return match ? match[1]! : null;
}
