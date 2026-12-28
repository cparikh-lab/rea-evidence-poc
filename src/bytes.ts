export function u16(buf: Uint8Array, offset: number): number {
  if (offset + 2 > buf.length) {
    throw new Error(`truncated u16 at ${offset}`);
  }
  return buf[offset]! | (buf[offset + 1]! << 8);
}

export function u32(buf: Uint8Array, offset: number): number {
  if (offset + 4 > buf.length) {
    throw new Error(`truncated u32 at ${offset}`);
  }
  return (
    (buf[offset]! |
      (buf[offset + 1]! << 8) |
      (buf[offset + 2]! << 16) |
      (buf[offset + 3]! << 24)) >>>
    0
  );
}

export function i32(buf: Uint8Array, offset: number): number {
  return u32(buf, offset) | 0;
}

export function u64(buf: Uint8Array, offset: number): bigint {
  if (offset + 8 > buf.length) {
    throw new Error(`truncated u64 at ${offset}`);
  }
  const lo = BigInt(u32(buf, offset));
  const hi = BigInt(u32(buf, offset + 4));
  return lo | (hi << 32n);
}

export function i64(buf: Uint8Array, offset: number): bigint {
  const value = u64(buf, offset);
  return value >= 0x8000000000000000n ? value - 0x10000000000000000n : value;
}

export function ascii(buf: Uint8Array, offset: number, length: number): string {
  if (offset + length > buf.length) {
    throw new Error(`truncated ascii at ${offset}`);
  }
  let out = "";
  for (let i = 0; i < length; i += 1) {
    out += String.fromCharCode(buf[offset + i]!);
  }
  return out;
}

export function cstring(buf: Uint8Array, offset: number, limit = buf.length): string {
  if (offset < 0 || offset >= buf.length) {
    throw new Error(`string offset ${offset} out of range`);
  }
  let end = offset;
  const max = Math.min(limit, buf.length);
  while (end < max && buf[end] !== 0) {
    end += 1;
  }
  return ascii(buf, offset, end - offset);
}

export function writeU16(buf: Uint8Array, offset: number, value: number): void {
  buf[offset] = value & 0xff;
  buf[offset + 1] = (value >>> 8) & 0xff;
}

export function writeU32(buf: Uint8Array, offset: number, value: number): void {
  buf[offset] = value & 0xff;
  buf[offset + 1] = (value >>> 8) & 0xff;
  buf[offset + 2] = (value >>> 16) & 0xff;
  buf[offset + 3] = (value >>> 24) & 0xff;
}

export function writeU64(buf: Uint8Array, offset: number, value: number | bigint): void {
  const v = typeof value === "bigint" ? value : BigInt(value);
  writeU32(buf, offset, Number(v & 0xffffffffn));
  writeU32(buf, offset + 4, Number((v >> 32n) & 0xffffffffn));
}

export function writeI64(buf: Uint8Array, offset: number, value: number | bigint): void {
  const v = typeof value === "bigint" ? value : BigInt(value);
  const unsigned = v < 0n ? v + 0x10000000000000000n : v;
  writeU64(buf, offset, unsigned);
}
