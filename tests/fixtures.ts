import { writeI64, writeU16, writeU32, writeU64 } from "../src/bytes.js";

export interface FixtureSymbol {
  name: string;
  value: number;
  size?: number;
}

export interface ElfFixtureOptions {
  align?: number;
  stripped?: boolean;
  needed?: string[];
  symbols?: FixtureSymbol[];
  textSize?: number;
  rodataSize?: number;
}

function alignUp(value: number, align: number): number {
  return Math.ceil(value / align) * align;
}

function encodeStrings(names: string[]): { blob: Uint8Array; offsets: Map<string, number> } {
  const offsets = new Map<string, number>();
  const parts: number[] = [0];
  offsets.set("", 0);
  for (const name of names) {
    if (offsets.has(name)) continue;
    offsets.set(name, parts.length);
    for (let i = 0; i < name.length; i += 1) {
      parts.push(name.charCodeAt(i));
    }
    parts.push(0);
  }
  return { blob: Uint8Array.from(parts), offsets };
}

export function buildElf64(options: ElfFixtureOptions = {}): Uint8Array {
  const align = options.align ?? 16384;
  const stripped = options.stripped ?? true;
  const needed = options.needed ?? ["libc.so", "libm.so"];
  const symbols = options.symbols ?? [
    { name: "JNI_OnLoad", value: 0x15d79c8, size: 32 },
    { name: "Java_org_telegram_messenger_Utilities_aesIge", value: 0x2000, size: 64 },
    { name: "Java_org_jni_1zero_GEN_1JNI_00024_init", value: 0x2100, size: 16 },
    { name: "Java_androidx_media3_decoder_Decoder_decode", value: 0x2200, size: 16 },
  ];
  const textSize = options.textSize ?? 256;
  const rodataSize = options.rodataSize ?? 64;

  const dynNames = ["", ...needed, ...symbols.map((symbol) => symbol.name)];
  const dynstr = encodeStrings(dynNames);
  const shNames = stripped
    ? ["", ".dynstr", ".dynsym", ".dynamic", ".text", ".rodata", ".shstrtab"]
    : ["", ".dynstr", ".dynsym", ".dynamic", ".text", ".rodata", ".shstrtab", ".strtab", ".symtab"];
  const shstr = encodeStrings(shNames);

  const dynsymCount = 1 + symbols.length;
  const dynsymSize = dynsymCount * 24;
  const dynamicCount = needed.length + 1;
  const dynamicSize = dynamicCount * 16;
  const shnum = shNames.length;
  const phnum = 2;
  const ehsize = 64;
  const phentsize = 56;
  const shentsize = 64;

  let cursor = ehsize + phnum * phentsize;
  const dynstrOff = alignUp(cursor, 8);
  cursor = dynstrOff + dynstr.blob.length;
  const dynsymOff = alignUp(cursor, 8);
  cursor = dynsymOff + dynsymSize;
  const dynamicOff = alignUp(cursor, 8);
  cursor = dynamicOff + dynamicSize;
  const textOff = alignUp(cursor, 16);
  cursor = textOff + textSize;
  const rodataOff = alignUp(cursor, 8);
  cursor = rodataOff + rodataSize;
  const shstrOff = alignUp(cursor, 1);
  cursor = shstrOff + shstr.blob.length;

  let strtabOff = 0;
  let symtabOff = 0;
  let strtabSize = 0;
  let symtabSize = 0;
  let strtab: { blob: Uint8Array; offsets: Map<string, number> } = {
    blob: new Uint8Array(),
    offsets: new Map<string, number>(),
  };
  if (!stripped) {
    strtab = encodeStrings(["", ...symbols.map((symbol) => symbol.name), "local_debug_symbol"]);
    strtabOff = alignUp(cursor, 1);
    strtabSize = strtab.blob.length;
    cursor = strtabOff + strtabSize;
    symtabOff = alignUp(cursor, 8);
    symtabSize = (2 + symbols.length) * 24;
    cursor = symtabOff + symtabSize;
  }

  const shoff = alignUp(cursor, 8);
  const fileSize = shoff + shnum * shentsize;
  const buf = new Uint8Array(fileSize);

  buf[0] = 0x7f;
  buf[1] = 0x45;
  buf[2] = 0x4c;
  buf[3] = 0x46;
  buf[4] = 2;
  buf[5] = 1;
  buf[6] = 1;
  writeU16(buf, 16, 3);
  writeU16(buf, 18, 183);
  writeU32(buf, 20, 1);
  writeU64(buf, 24, 0x1000);
  writeU64(buf, 32, ehsize);
  writeU64(buf, 40, shoff);
  writeU16(buf, 52, ehsize);
  writeU16(buf, 54, phentsize);
  writeU16(buf, 56, phnum);
  writeU16(buf, 58, shentsize);
  writeU16(buf, 60, shnum);
  writeU16(buf, 62, 6);

  const writePh = (
    index: number,
    type: number,
    flags: number,
    offset: number,
    filesz: number,
    palign: number,
  ) => {
    const off = ehsize + index * phentsize;
    writeU32(buf, off, type);
    writeU32(buf, off + 4, flags);
    writeU64(buf, off + 8, offset);
    writeU64(buf, off + 16, offset);
    writeU64(buf, off + 24, offset);
    writeU64(buf, off + 32, filesz);
    writeU64(buf, off + 40, filesz);
    writeU64(buf, off + 48, palign);
  };
  writePh(0, 1, 5, 0, fileSize, align);
  writePh(1, 2, 6, dynamicOff, dynamicSize, 8);

  buf.set(dynstr.blob, dynstrOff);

  const writeSym = (
    base: number,
    index: number,
    nameOff: number,
    value: number,
    size: number,
    bind: number,
    type: number,
  ) => {
    const off = base + index * 24;
    writeU32(buf, off, nameOff);
    buf[off + 4] = (bind << 4) | type;
    buf[off + 5] = 0;
    writeU16(buf, off + 6, 4);
    writeU64(buf, off + 8, value);
    writeU64(buf, off + 16, size);
  };
  writeSym(dynsymOff, 0, 0, 0, 0, 0, 0);
  symbols.forEach((symbol, index) => {
    writeSym(
      dynsymOff,
      index + 1,
      dynstr.offsets.get(symbol.name) ?? 0,
      symbol.value,
      symbol.size ?? 0,
      1,
      2,
    );
  });

  needed.forEach((lib, index) => {
    const off = dynamicOff + index * 16;
    writeI64(buf, off, 1);
    writeU64(buf, off + 8, dynstr.offsets.get(lib) ?? 0);
  });
  writeI64(buf, dynamicOff + needed.length * 16, 0);
  writeU64(buf, dynamicOff + needed.length * 16 + 8, 0);

  buf.fill(0x1f, textOff, textOff + textSize);
  buf.fill(0x2a, rodataOff, rodataOff + rodataSize);
  buf.set(shstr.blob, shstrOff);

  if (!stripped) {
    buf.set(strtab.blob, strtabOff);
    writeSym(symtabOff, 0, 0, 0, 0, 0, 0);
    symbols.forEach((symbol, index) => {
      writeSym(
        symtabOff,
        index + 1,
        strtab.offsets.get(symbol.name) ?? 0,
        symbol.value,
        symbol.size ?? 0,
        1,
        2,
      );
    });
    writeSym(
      symtabOff,
      symbols.length + 1,
      strtab.offsets.get("local_debug_symbol") ?? 0,
      0x3000,
      8,
      0,
      2,
    );
  }

  const writeSh = (
    index: number,
    name: string,
    type: number,
    flags: number,
    offset: number,
    size: number,
    link: number,
    entsize: number,
    addralign: number,
  ) => {
    const off = shoff + index * shentsize;
    writeU32(buf, off, shstr.offsets.get(name) ?? 0);
    writeU32(buf, off + 4, type);
    writeU64(buf, off + 8, flags);
    writeU64(buf, off + 16, offset);
    writeU64(buf, off + 24, offset);
    writeU64(buf, off + 32, size);
    writeU32(buf, off + 40, link);
    writeU32(buf, off + 44, 0);
    writeU64(buf, off + 48, addralign);
    writeU64(buf, off + 56, entsize);
  };

  writeSh(0, "", 0, 0, 0, 0, 0, 0, 0);
  writeSh(1, ".dynstr", 3, 2, dynstrOff, dynstr.blob.length, 0, 0, 1);
  writeSh(2, ".dynsym", 11, 2, dynsymOff, dynsymSize, 1, 24, 8);
  writeSh(3, ".dynamic", 6, 3, dynamicOff, dynamicSize, 1, 16, 8);
  writeSh(4, ".text", 1, 6, textOff, textSize, 0, 0, 16);
  writeSh(5, ".rodata", 1, 2, rodataOff, rodataSize, 0, 0, 8);
  writeSh(6, ".shstrtab", 3, 0, shstrOff, shstr.blob.length, 0, 0, 1);
  if (!stripped) {
    writeSh(7, ".strtab", 3, 0, strtabOff, strtabSize, 0, 0, 1);
    writeSh(8, ".symtab", 2, 0, symtabOff, symtabSize, 7, 24, 8);
  }

  return buf;
}

export interface DexFixtureOptions {
  version?: "035" | "039";
  stringIds?: number;
  typeIds?: number;
  protoIds?: number;
  fieldIds?: number;
  methodIds?: number;
  classDefs?: number;
}

export function buildDex(options: DexFixtureOptions = {}): Uint8Array {
  const version = options.version ?? "035";
  const buf = new Uint8Array(0x70);
  buf[0] = 0x64;
  buf[1] = 0x65;
  buf[2] = 0x78;
  buf[3] = 0x0a;
  buf[4] = version.charCodeAt(0);
  buf[5] = version.charCodeAt(1);
  buf[6] = version.charCodeAt(2);
  buf[7] = 0;
  writeU32(buf, 32, buf.length);
  writeU32(buf, 36, 0x70);
  writeU32(buf, 40, 0x12345678);
  writeU32(buf, 56, options.stringIds ?? 12);
  writeU32(buf, 64, options.typeIds ?? 8);
  writeU32(buf, 72, options.protoIds ?? 4);
  writeU32(buf, 80, options.fieldIds ?? 6);
  writeU32(buf, 88, options.methodIds ?? 10);
  writeU32(buf, 96, options.classDefs ?? 3);
  writeU32(buf, 104, 0);
  writeU32(buf, 108, 0x70);
  return buf;
}
