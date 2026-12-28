import { ascii, u32 } from "./bytes.js";

export const DEX_HEADER_SIZE = 0x70;
export const DEX_ENDIAN_CONSTANT = 0x12345678;
export const DEX_U16_CEILING = 65535;
export const DEX_U16_NEAR = 65532;

export type DexVersion = "035" | "037" | "038" | "039" | string;

export interface DexHeader {
  magic: string;
  version: DexVersion;
  checksum: number;
  signatureHex: string;
  fileSize: number;
  headerSize: number;
  endianTag: number;
  linkSize: number;
  linkOff: number;
  mapOff: number;
  stringIdsSize: number;
  stringIdsOff: number;
  typeIdsSize: number;
  typeIdsOff: number;
  protoIdsSize: number;
  protoIdsOff: number;
  fieldIdsSize: number;
  fieldIdsOff: number;
  methodIdsSize: number;
  methodIdsOff: number;
  classDefsSize: number;
  classDefsOff: number;
  dataSize: number;
  dataOff: number;
}

export interface DexCeilingWarning {
  table: "type_ids" | "proto_ids" | "field_ids" | "method_ids";
  size: number;
  ceiling: number;
  remaining: number;
  severity: "hit" | "near";
}

export interface DexReport {
  header: DexHeader;
  warnings: DexCeilingWarning[];
}

function signatureHex(buf: Uint8Array, offset: number): string {
  let out = "";
  for (let i = 0; i < 20; i += 1) {
    out += buf[offset + i]!.toString(16).padStart(2, "0");
  }
  return out;
}

export function isDex(buf: Uint8Array): boolean {
  if (buf.length < 8) {
    return false;
  }
  return ascii(buf, 0, 4) === "dex\n" && buf[7] === 0;
}

export function parseDex(buf: Uint8Array): DexReport {
  if (buf.length < DEX_HEADER_SIZE) {
    throw new Error("DEX buffer shorter than 0x70-byte header");
  }
  if (!isDex(buf)) {
    throw new Error("missing DEX magic");
  }
  const version = ascii(buf, 4, 3);
  const header: DexHeader = {
    magic: `dex\\n${version}`,
    version,
    checksum: u32(buf, 8),
    signatureHex: signatureHex(buf, 12),
    fileSize: u32(buf, 32),
    headerSize: u32(buf, 36),
    endianTag: u32(buf, 40),
    linkSize: u32(buf, 44),
    linkOff: u32(buf, 48),
    mapOff: u32(buf, 52),
    stringIdsSize: u32(buf, 56),
    stringIdsOff: u32(buf, 60),
    typeIdsSize: u32(buf, 64),
    typeIdsOff: u32(buf, 68),
    protoIdsSize: u32(buf, 72),
    protoIdsOff: u32(buf, 76),
    fieldIdsSize: u32(buf, 80),
    fieldIdsOff: u32(buf, 84),
    methodIdsSize: u32(buf, 88),
    methodIdsOff: u32(buf, 92),
    classDefsSize: u32(buf, 96),
    classDefsOff: u32(buf, 100),
    dataSize: u32(buf, 104),
    dataOff: u32(buf, 108),
  };

  if (header.headerSize !== DEX_HEADER_SIZE) {
    throw new Error(`unexpected DEX header_size ${header.headerSize}`);
  }
  if (header.endianTag !== DEX_ENDIAN_CONSTANT) {
    throw new Error("unexpected DEX endian_tag");
  }
  if (header.fileSize !== 0 && header.fileSize > buf.length) {
    throw new Error(`DEX file_size ${header.fileSize} exceeds buffer ${buf.length}`);
  }

  const warnings: DexCeilingWarning[] = [];
  const tables: Array<DexCeilingWarning["table"]> = [
    "type_ids",
    "proto_ids",
    "field_ids",
    "method_ids",
  ];
  const sizes: Record<DexCeilingWarning["table"], number> = {
    type_ids: header.typeIdsSize,
    proto_ids: header.protoIdsSize,
    field_ids: header.fieldIdsSize,
    method_ids: header.methodIdsSize,
  };
  for (const table of tables) {
    const size = sizes[table];
    if (size >= DEX_U16_CEILING) {
      warnings.push({
        table,
        size,
        ceiling: DEX_U16_CEILING,
        remaining: DEX_U16_CEILING - size,
        severity: "hit",
      });
    } else if (size >= DEX_U16_NEAR) {
      warnings.push({
        table,
        size,
        ceiling: DEX_U16_CEILING,
        remaining: DEX_U16_CEILING - size,
        severity: "near",
      });
    }
  }

  return { header, warnings };
}
