const BYTE_COPY = /\b(\d{1,3}(?:,\d{3})+|\d+)\s*B\b/g;

export function formatBytes(value: number): string {
  const sign = value < 0 ? "-" : "";
  const n = Math.abs(value);
  if (n >= 1_000_000) {
    return `${sign}${(n / 1_000_000).toFixed(2)} MB`;
  }
  if (n >= 1_000) {
    return `${sign}${(n / 1_000).toFixed(1)} KB`;
  }
  return `${sign}${Math.round(n)} B`;
}

export function formatExactBytes(value: number): string {
  return `${value.toLocaleString("en-US")} B`;
}

export function formatCount(value: number): string {
  return value.toLocaleString("en-US");
}

export function humanizeByteCopy(text: string): string {
  return text.replace(BYTE_COPY, (_match, raw: string) => formatBytes(Number(raw.replaceAll(",", ""))));
}

export function formatByteFields(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map((item) => formatByteFields(item));
  }
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [key, nested] of Object.entries(value)) {
      if (
        typeof nested === "number" &&
        (/bytes$/i.test(key) || key === "text" || key === "rodata")
      ) {
        out[key] = formatBytes(nested);
      } else {
        out[key] = formatByteFields(nested);
      }
    }
    return out;
  }
  return value;
}

export function formatObservationValue(value: unknown, unit?: string): string {
  if (typeof value === "number" && unit === "bytes") {
    return formatBytes(value);
  }
  if (typeof value === "string") {
    return humanizeByteCopy(value);
  }
  return JSON.stringify(formatByteFields(value), null, 2);
}
