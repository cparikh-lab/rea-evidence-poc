import { basename } from "node:path";
import { parseDex, isDex } from "./dex.js";
import { parseElf64, isElf } from "./elf.js";
import { sha256Hex } from "./hash.js";
import { DEFAULT_LIMITATIONS, PROVIDER } from "./provider.js";
import type { EvidenceObservation, EvidenceV2 } from "./schema.js";
import { abiFromLibPath, isZip, parseZip, readZipEntry, type ZipEntry } from "./zip.js";

function observation(
  id: string,
  layer: EvidenceObservation["layer"],
  claim: string,
  value: unknown,
  unit?: string,
): EvidenceObservation {
  return unit ? { id, layer, claim, value, unit } : { id, layer, claim, value };
}

function recordId(kind: string, digest: string): string {
  return `${kind}-${digest.slice(0, 10)}`;
}

export function inspectElf(buf: Uint8Array, name: string, path?: string): EvidenceV2 {
  const digest = sha256Hex(buf);
  const report = parseElf64(buf);
  const observations: EvidenceObservation[] = [
    observation("elf-bytes", "jni", "ELF file size", buf.length, "bytes"),
    observation("elf-machine", "jni", "ELF e_machine", report.header.machine),
    observation("elf-stripped", "hygiene", "No .symtab section (stripped)", report.stripped),
    observation("elf-pt-load-16k", "packaging", "All PT_LOAD segments have p_align >= 16384", report.ptLoad.compatible16k),
    observation("elf-pt-load-aligns", "packaging", "PT_LOAD p_align values", report.ptLoad.aligns, "bytes"),
    observation("elf-dt-needed", "jni", "DT_NEEDED shared libraries", report.needed),
    observation("elf-dynsym-count", "jni", "Named .dynsym entries", report.dynsymCount),
    observation("elf-java-exports", "jni", "Java_* export count", report.javaExports.total),
    observation("elf-java-classes", "jni", "Java_* export classification", report.javaExports.classes),
    observation("elf-jni-onload", "jni", "JNI_OnLoad present", report.jniOnLoad),
    observation("elf-text-size", "jni", ".text size", report.textSize, "bytes"),
    observation("elf-rodata-size", "jni", ".rodata size", report.rodataSize, "bytes"),
  ];
  return {
    schema: "rea.evidence.v2",
    id: recordId("elf", digest),
    target: {
      kind: "elf",
      name,
      bytes: buf.length,
      sha256: digest,
      ...(path ? { path } : {}),
    },
    provider: { ...PROVIDER },
    digest: { algorithm: "sha256", value: digest },
    confidence: report.header.machine === 183 ? 0.99 : 0.7,
    observations,
    limitations: [
      ...DEFAULT_LIMITATIONS,
      ...report.warnings,
      "Symbol classification uses exported .dynsym names only.",
    ],
  };
}

export function inspectDex(buf: Uint8Array, name: string, path?: string): EvidenceV2 {
  const digest = sha256Hex(buf);
  const report = parseDex(buf);
  const h = report.header;
  return {
    schema: "rea.evidence.v2",
    id: recordId("dex", digest),
    target: {
      kind: "dex",
      name,
      bytes: buf.length,
      sha256: digest,
      ...(path ? { path } : {}),
    },
    provider: { ...PROVIDER },
    digest: { algorithm: "sha256", value: digest },
    confidence: 0.99,
    observations: [
      observation("dex-version", "dex", "DEX version", h.version),
      observation("dex-file-size", "dex", "DEX header file_size", h.fileSize, "bytes"),
      observation("dex-string-ids", "dex", "string_ids size", h.stringIdsSize),
      observation("dex-type-ids", "dex", "type_ids size", h.typeIdsSize),
      observation("dex-proto-ids", "dex", "proto_ids size", h.protoIdsSize),
      observation("dex-field-ids", "dex", "field_ids size", h.fieldIdsSize),
      observation("dex-method-ids", "dex", "method_ids size", h.methodIdsSize),
      observation("dex-class-defs", "dex", "class_defs size", h.classDefsSize),
      observation("dex-u16-warnings", "dex", "16-bit table ceiling warnings", report.warnings),
    ],
    limitations: [...DEFAULT_LIMITATIONS],
  };
}

function summarizeNative(buf: Uint8Array, entry: ZipEntry): Record<string, unknown> {
  const payload = readZipEntry(buf, entry);
  if (!isElf(payload)) {
    return {
      name: entry.name,
      bytes: payload.length,
      stored: entry.stored,
      zipAligned16k: entry.zipAligned16k,
      elf: false,
    };
  }
  const elf = parseElf64(payload);
  return {
    name: entry.name,
    bytes: payload.length,
    stored: entry.stored,
    zipAligned16k: entry.zipAligned16k,
    elf: true,
    stripped: elf.stripped,
    ptLoad16k: elf.ptLoad.compatible16k,
    needed: elf.needed,
    javaExports: elf.javaExports.total,
    jniOnLoad: elf.jniOnLoad,
    textSize: elf.textSize,
    rodataSize: elf.rodataSize,
  };
}

export function inspectApk(buf: Uint8Array, name: string, path?: string): EvidenceV2 {
  const digest = sha256Hex(buf);
  const zip = parseZip(buf);
  const dexEntries = zip.entries.filter((entry) => /(^|\/)classes.*\.dex$/.test(entry.name) || entry.name.endsWith(".dex"));
  const soEntries = zip.entries.filter((entry) => abiFromLibPath(entry.name));
  const abis = [...new Set(soEntries.map((entry) => abiFromLibPath(entry.name)!))].sort();

  const dexSummaries = dexEntries.map((entry) => {
    const payload = readZipEntry(buf, entry);
    if (!isDex(payload)) {
      return { name: entry.name, bytes: payload.length, dex: false };
    }
    const dex = parseDex(payload);
    return {
      name: entry.name,
      bytes: payload.length,
      stored: entry.stored,
      version: dex.header.version,
      classDefs: dex.header.classDefsSize,
      methodIds: dex.header.methodIdsSize,
      fieldIds: dex.header.fieldIdsSize,
      warnings: dex.warnings,
    };
  });

  const nativeByAbi: Record<string, { count: number; uncompressedBytes: number; stored: number; zipAligned16k: number }> = {};
  for (const abi of abis) {
    nativeByAbi[abi] = { count: 0, uncompressedBytes: 0, stored: 0, zipAligned16k: 0 };
  }
  for (const entry of soEntries) {
    const abi = abiFromLibPath(entry.name)!;
    const slot = nativeByAbi[abi]!;
    slot.count += 1;
    slot.uncompressedBytes += entry.uncompressedSize;
    if (entry.stored) slot.stored += 1;
    if (entry.zipAligned16k) slot.zipAligned16k += 1;
  }

  const arm64 = soEntries.filter((entry) => abiFromLibPath(entry.name) === "arm64-v8a");
  const flagship = [...arm64].sort((a, b) => b.uncompressedSize - a.uncompressedSize)[0];
  const flagshipSummary = flagship ? summarizeNative(buf, flagship) : null;

  const allAbiBytes = soEntries.reduce((sum, entry) => sum + entry.uncompressedSize, 0);
  const arm64Bytes = arm64.reduce((sum, entry) => sum + entry.uncompressedSize, 0);

  return {
    schema: "rea.evidence.v2",
    id: recordId("apk", digest),
    target: {
      kind: "apk",
      name,
      bytes: buf.length,
      sha256: digest,
      ...(path ? { path } : {}),
    },
    provider: { ...PROVIDER },
    digest: { algorithm: "sha256", value: digest },
    confidence: 0.97,
    observations: [
      observation("apk-bytes", "packaging", "APK file size", buf.length, "bytes"),
      observation("apk-entry-count", "packaging", "ZIP central directory entries", zip.entries.length),
      observation("apk-abis", "packaging", "Native ABIs present", abis),
      observation("apk-native-by-abi", "packaging", "Per-ABI native library totals", nativeByAbi),
      observation("apk-all-abi-native-bytes", "packaging", "Uncompressed native bytes across all ABIs", allAbiBytes, "bytes"),
      observation("apk-arm64-native-bytes", "packaging", "Uncompressed arm64-v8a native bytes", arm64Bytes, "bytes"),
      observation("apk-dex", "dex", "DEX file summaries", dexSummaries),
      observation("apk-flagship-arm64", "jni", "Largest arm64-v8a shared library", flagshipSummary),
    ],
    limitations: [
      ...DEFAULT_LIMITATIONS,
      "APK inspect reports ZIP layout, DEX headers, and ELF structure. It does not decode AndroidManifest.xml.",
    ],
  };
}

export function inspectBytes(buf: Uint8Array, path: string): EvidenceV2 {
  const name = basename(path);
  if (isElf(buf)) {
    return inspectElf(buf, name, path);
  }
  if (isDex(buf)) {
    return inspectDex(buf, name, path);
  }
  if (isZip(buf)) {
    return inspectApk(buf, name, path);
  }
  throw new Error(`unrecognized file type: ${path}`);
}
