export const PROVIDER = {
  name: "rea-evidence-poc",
  version: "0.1.0",
  method: "static-structural",
} as const;

export const DEFAULT_LIMITATIONS = [
  "Static structural and packaging inspection only. No decompilation, control-flow recovery, or vulnerability scanning.",
  "DEX header counts are table sizes (references), not unique method or field definitions.",
  "JNI export names are taken from .dynsym. RegisterNatives tables and Superpack containers can hide the real boundary.",
  "16 KB PT_LOAD alignment and 16 KB ZIP alignment are independent checks. Passing one does not imply the other.",
  "Universal APK native totals include every ABI. Device footprint is the matching ABI slice.",
  "Evidence v2 compresses CLI dumps. A disputed claim is settled by re-running the original measurement.",
] as const;
