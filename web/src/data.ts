import dataset from "../../data/benchmarks.json";

export {
  formatByteFields,
  formatBytes,
  formatCount,
  formatExactBytes,
  formatObservationValue,
  humanizeByteCopy,
} from "./formatBytes";

export type AppId = "telegram" | "brave" | "whatsapp" | "signal";
export type LayerId = "packaging" | "dex" | "jni" | "native";

export interface JavaClass {
  prefix: string;
  count: number;
}

export interface AppBench {
  id: AppId;
  name: string;
  shortName: string;
  packageName: string;
  versionName: string;
  versionCode: number;
  compileSdk?: number;
  license?: string;
  chromium?: string;
  minSdk?: number;
  targetSdk?: number;
  extractNativeLibs?: boolean;
  apk: {
    bytes: number;
    megabytes: number;
    sha256: string;
    abi: string;
    nativeLibs: number;
    nativeCompression: string;
    allAbiNativeBytes?: number;
    arm64NativeBytes: number;
    universalOvercount?: number;
    uncompressedNativePercent: number;
    nativeStored?: number;
    arm64PtLoad16k?: number;
  };
  dex: {
    files: number;
    version: string;
    compression: string;
    bytes: number;
    classes: number;
    methodRefs: number;
    fieldRefs?: number;
    extra?: string;
    uncompressedApkPercent?: number;
    ceiling?: { file: string; table: string; size: number; remaining?: number };
  };
  flagship: {
    name: string;
    bytes: number;
    text?: number | null;
    rodata?: number;
    stripped?: boolean;
    dtNeeded?: number | string[];
    jniOnLoad?: string | null;
    javaExports?: number;
    javaClasses?: JavaClass[];
    apkPercent?: number;
    chromiumStubs?: number;
    container?: string;
    dynsymLines?: number;
    fileLabel?: string;
  };
  hygieneLeak?: {
    name: string;
    bytes: number;
    symtabEntries: number;
  };
  secondaryNative?: {
    name: string;
    bytes: number;
    exports: number;
  };
  fullApp: {
    rawCliBytes: number;
    evidenceBytes: number;
    ratio: number;
  };
  layers: Record<LayerId, string>;
}

export interface EvidenceRecord {
  schema: string;
  id: string;
  target: {
    kind: string;
    name: string;
    packageName?: string;
    versionName?: string;
    bytes?: number;
    sha256?: string;
  };
  digest: { algorithm: string; value: string };
  confidence: number;
  observations: Array<{
    id: string;
    layer: string;
    claim: string;
    value: unknown;
    unit?: string;
  }>;
  limitations: string[];
}

export interface Ablation {
  rawCliBytes: number;
  rawCliTokens: number;
  evidenceV2Bytes: number;
  evidenceV2Tokens: number;
  evidenceVsRawRatio: number;
  expertCliBytes: number;
  expertCliTokens: number;
  skillMdBytesApprox: number;
  singleQuery: {
    command: string;
    bytes: number;
    tokens: number;
    milliseconds: number;
    vsSkillRatio: number;
  };
  traps: Array<{ id: string; title: string; detail: string }>;
  cliWins: Array<{ id: string; title: string; detail: string }>;
}

export const apps = dataset.apps as AppBench[];
export const evidence = dataset.evidence as EvidenceRecord[];
export const ablation = dataset.ablation as Ablation;

export function appById(id: AppId): AppBench {
  const found = apps.find((app) => app.id === id);
  if (!found) {
    throw new Error(`unknown app ${id}`);
  }
  return found;
}

export function evidenceForApp(id: AppId): EvidenceRecord[] {
  const prefix = { telegram: "tg-", brave: "br-", whatsapp: "wa-", signal: "sg-" }[id];
  return evidence.filter((record) => record.id.startsWith(prefix));
}

export function formatRatio(value: number): string {
  return `${value.toLocaleString("en-US", { maximumFractionDigits: 1 })}x`;
}
