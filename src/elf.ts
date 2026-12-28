import { ascii, cstring, i64, u16, u32, u64 } from "./bytes.js";

export const ELF_MAGIC = "\x7fELF";
export const EM_AARCH64 = 183;
export const PT_LOAD = 1;
export const PT_DYNAMIC = 2;
export const SHT_SYMTAB = 2;
export const SHT_STRTAB = 3;
export const SHT_DYNAMIC = 6;
export const SHT_DYNSYM = 11;
export const DT_NULL = 0n;
export const DT_NEEDED = 1n;
export const DT_STRTAB = 5n;
export const DT_SYMTAB = 6n;
export const PAGE_16K = 16384;
export const JNI_ONLOAD = "JNI_OnLoad";

export interface Elf64Header {
  class: 64;
  data: "little";
  type: number;
  machine: number;
  version: number;
  entry: string;
  phoff: number;
  shoff: number;
  flags: number;
  ehsize: number;
  phentsize: number;
  phnum: number;
  shentsize: number;
  shnum: number;
  shstrndx: number;
}

export interface Elf64ProgramHeader {
  type: number;
  flags: number;
  offset: number;
  vaddr: string;
  paddr: string;
  filesz: number;
  memsz: number;
  align: number;
}

export interface Elf64SectionHeader {
  name: string;
  type: number;
  flags: string;
  addr: string;
  offset: number;
  size: number;
  link: number;
  info: number;
  addralign: number;
  entsize: number;
}

export interface Elf64Symbol {
  name: string;
  value: string;
  size: number;
  bind: number;
  type: number;
  shndx: number;
}

export interface JavaExportClass {
  prefix: string;
  count: number;
}

export interface Elf64Report {
  header: Elf64Header;
  programHeaders: Elf64ProgramHeader[];
  sections: Elf64SectionHeader[];
  stripped: boolean;
  hasSymtab: boolean;
  ptLoad: {
    count: number;
    aligns: number[];
    compatible16k: boolean;
  };
  needed: string[];
  dynsymCount: number;
  javaExports: {
    total: number;
    classes: JavaExportClass[];
    names: string[];
  };
  jniOnLoad: {
    present: boolean;
    value: string | null;
  };
  textSize: number | null;
  rodataSize: number | null;
  warnings: string[];
}

function hex64(value: bigint): string {
  return `0x${value.toString(16)}`;
}

function asNumber(value: bigint, label: string): number {
  if (value > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new Error(`${label} exceeds Number.MAX_SAFE_INTEGER`);
  }
  return Number(value);
}

function classifyJavaExports(names: string[]): JavaExportClass[] {
  const counts = new Map<string, number>();
  for (const name of names) {
    const prefix = javaPrefix(name);
    counts.set(prefix, (counts.get(prefix) ?? 0) + 1);
  }
  return [...counts.entries()]
    .map(([prefix, count]) => ({ prefix, count }))
    .sort((a, b) => b.count - a.count || (a.prefix < b.prefix ? -1 : 1));
}

function javaPrefix(name: string): string {
  if (name.startsWith("Java_org_telegram_")) return "Java_org_telegram_*";
  if (name.startsWith("Java_org_jni_1zero_GEN_1JNI_")) return "Java_org_jni_1zero_GEN_1JNI_*";
  if (name.startsWith("Java_androidx_media3_")) return "Java_androidx_media3_*";
  if (name.startsWith("Java_J_N_")) return "Java_J_N_*";
  if (name.startsWith("Java_org_signal_")) return "Java_org_signal_*";
  const parts = name.split("_");
  if (parts.length >= 3) {
    return `${parts.slice(0, 3).join("_")}_*`;
  }
  return name;
}

function readSymbols(
  buf: Uint8Array,
  section: Elf64SectionHeader,
  strtab: Elf64SectionHeader | undefined,
): Elf64Symbol[] {
  if (!strtab) {
    return [];
  }
  const entsize = section.entsize || 24;
  if (entsize < 24) {
    throw new Error(`unexpected symbol entsize ${entsize}`);
  }
  const count = Math.floor(section.size / entsize);
  const symbols: Elf64Symbol[] = [];
  const strBase = strtab.offset;
  const strLimit = strtab.offset + strtab.size;
  for (let i = 0; i < count; i += 1) {
    const off = section.offset + i * entsize;
    const nameOff = u32(buf, off);
    const info = buf[off + 4]!;
    const shndx = u16(buf, off + 6);
    const value = u64(buf, off + 8);
    const size = asNumber(u64(buf, off + 16), "st_size");
    const name = nameOff === 0 ? "" : cstring(buf, strBase + nameOff, strLimit);
    symbols.push({
      name,
      value: hex64(value),
      size,
      bind: info >> 4,
      type: info & 0xf,
      shndx,
    });
  }
  return symbols;
}

export function parseElf64(buf: Uint8Array): Elf64Report {
  if (buf.length < 64) {
    throw new Error("ELF buffer shorter than 64-byte header");
  }
  if (ascii(buf, 0, 4) !== ELF_MAGIC) {
    throw new Error("missing ELF magic");
  }
  if (buf[4] !== 2) {
    throw new Error("expected ELFCLASS64");
  }
  if (buf[5] !== 1) {
    throw new Error("expected little-endian ELF");
  }

  const header: Elf64Header = {
    class: 64,
    data: "little",
    type: u16(buf, 16),
    machine: u16(buf, 18),
    version: u32(buf, 20),
    entry: hex64(u64(buf, 24)),
    phoff: asNumber(u64(buf, 32), "e_phoff"),
    shoff: asNumber(u64(buf, 40), "e_shoff"),
    flags: u32(buf, 48),
    ehsize: u16(buf, 52),
    phentsize: u16(buf, 54),
    phnum: u16(buf, 56),
    shentsize: u16(buf, 58),
    shnum: u16(buf, 60),
    shstrndx: u16(buf, 62),
  };

  const warnings: string[] = [];
  if (header.machine !== EM_AARCH64) {
    warnings.push(`e_machine ${header.machine} is not AArch64 (183)`);
  }
  if (header.ehsize !== 64) {
    warnings.push(`e_ehsize ${header.ehsize} is not 64`);
  }
  if (header.phentsize !== 0 && header.phentsize !== 56) {
    throw new Error(`unexpected e_phentsize ${header.phentsize}`);
  }
  if (header.shentsize !== 0 && header.shentsize !== 64) {
    throw new Error(`unexpected e_shentsize ${header.shentsize}`);
  }

  const programHeaders: Elf64ProgramHeader[] = [];
  for (let i = 0; i < header.phnum; i += 1) {
    const off = header.phoff + i * header.phentsize;
    programHeaders.push({
      type: u32(buf, off),
      flags: u32(buf, off + 4),
      offset: asNumber(u64(buf, off + 8), "p_offset"),
      vaddr: hex64(u64(buf, off + 16)),
      paddr: hex64(u64(buf, off + 24)),
      filesz: asNumber(u64(buf, off + 32), "p_filesz"),
      memsz: asNumber(u64(buf, off + 40), "p_memsz"),
      align: asNumber(u64(buf, off + 48), "p_align"),
    });
  }

  const rawSections: Array<Omit<Elf64SectionHeader, "name"> & { nameOff: number }> = [];
  for (let i = 0; i < header.shnum; i += 1) {
    const off = header.shoff + i * header.shentsize;
    rawSections.push({
      nameOff: u32(buf, off),
      type: u32(buf, off + 4),
      flags: hex64(u64(buf, off + 8)),
      addr: hex64(u64(buf, off + 16)),
      offset: asNumber(u64(buf, off + 24), "sh_offset"),
      size: asNumber(u64(buf, off + 32), "sh_size"),
      link: u32(buf, off + 40),
      info: u32(buf, off + 44),
      addralign: asNumber(u64(buf, off + 48), "sh_addralign"),
      entsize: asNumber(u64(buf, off + 56), "sh_entsize"),
    });
  }

  const shstr =
    header.shstrndx < rawSections.length ? rawSections[header.shstrndx] : undefined;
  const sections: Elf64SectionHeader[] = rawSections.map((section) => {
    let name = "";
    if (shstr && section.nameOff !== 0) {
      name = cstring(buf, shstr.offset + section.nameOff, shstr.offset + shstr.size);
    }
    const { nameOff: _nameOff, ...rest } = section;
    return { name, ...rest };
  });

  const byName = new Map(sections.map((section) => [section.name, section]));
  const hasSymtab = sections.some((section) => section.type === SHT_SYMTAB || section.name === ".symtab");
  const stripped = !hasSymtab;

  const loads = programHeaders.filter((ph) => ph.type === PT_LOAD);
  const aligns = loads.map((ph) => ph.align);
  const compatible16k = loads.length > 0 && loads.every((ph) => ph.align >= PAGE_16K);

  const dynsymSection = sections.find((section) => section.type === SHT_DYNSYM || section.name === ".dynsym");
  const dynstrSection =
    (dynsymSection && sections[dynsymSection.link]) || byName.get(".dynstr");
  const dynsym = dynsymSection ? readSymbols(buf, dynsymSection, dynstrSection) : [];
  const javaNames = dynsym
    .map((symbol) => symbol.name)
    .filter((name) => name.startsWith("Java_"))
    .sort();
  const jni = dynsym.find((symbol) => symbol.name === JNI_ONLOAD);

  const dynamicSection = sections.find(
    (section) => section.type === SHT_DYNAMIC || section.name === ".dynamic",
  );
  const needed: string[] = [];
  if (dynamicSection) {
    const dynstr =
      (dynamicSection.link < sections.length ? sections[dynamicSection.link] : undefined) ||
      byName.get(".dynstr");
    const entsize = dynamicSection.entsize || 16;
    const count = Math.floor(dynamicSection.size / entsize);
    for (let i = 0; i < count; i += 1) {
      const off = dynamicSection.offset + i * entsize;
      const tag = i64(buf, off);
      const val = u64(buf, off + 8);
      if (tag === DT_NULL) {
        break;
      }
      if (tag === DT_NEEDED && dynstr) {
        needed.push(cstring(buf, dynstr.offset + asNumber(val, "DT_NEEDED"), dynstr.offset + dynstr.size));
      }
    }
  }

  const text = byName.get(".text");
  const rodata = byName.get(".rodata");

  return {
    header,
    programHeaders,
    sections,
    stripped,
    hasSymtab,
    ptLoad: {
      count: loads.length,
      aligns,
      compatible16k,
    },
    needed,
    dynsymCount: dynsym.filter((symbol) => symbol.name.length > 0).length,
    javaExports: {
      total: javaNames.length,
      classes: classifyJavaExports(javaNames),
      names: javaNames,
    },
    jniOnLoad: {
      present: Boolean(jni),
      value: jni ? jni.value : null,
    },
    textSize: text ? text.size : null,
    rodataSize: rodata ? rodata.size : null,
    warnings,
  };
}

export function isElf(buf: Uint8Array): boolean {
  return buf.length >= 4 && ascii(buf, 0, 4) === ELF_MAGIC;
}
