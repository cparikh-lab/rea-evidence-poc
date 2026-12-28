export const EVIDENCE_SCHEMA = "rea.evidence.v2" as const;

export const EVIDENCE_LAYERS = [
  "packaging",
  "dex",
  "jni",
  "hygiene",
  "cli",
] as const;

export type EvidenceLayer = (typeof EVIDENCE_LAYERS)[number];

export type EvidenceTargetKind = "apk" | "elf" | "dex" | "zip" | "report";

export interface EvidenceTarget {
  kind: EvidenceTargetKind;
  name: string;
  packageName?: string;
  versionName?: string;
  versionCode?: number;
  path?: string;
  bytes?: number;
  sha256?: string;
}

export interface EvidenceProvider {
  name: string;
  version: string;
  method: string;
}

export interface EvidenceDigest {
  algorithm: "sha256";
  value: string;
}

export interface EvidenceObservation {
  id: string;
  layer: EvidenceLayer;
  claim: string;
  value: unknown;
  unit?: string;
}

export interface EvidenceV2 {
  schema: typeof EVIDENCE_SCHEMA;
  id: string;
  target: EvidenceTarget;
  provider: EvidenceProvider;
  digest: EvidenceDigest;
  confidence: number;
  observations: EvidenceObservation[];
  limitations: string[];
}

export interface ValidationIssue {
  path: string;
  message: string;
}

export interface ValidationResult {
  ok: boolean;
  issues: ValidationIssue[];
  value?: EvidenceV2;
}

const SHA256_RE = /^[0-9a-f]{64}$/;
const ID_RE = /^[a-z0-9][a-z0-9._-]{1,63}$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function push(issues: ValidationIssue[], path: string, message: string): void {
  issues.push({ path, message });
}

function requireString(
  issues: ValidationIssue[],
  path: string,
  value: unknown,
  opts?: { min?: number; max?: number; pattern?: RegExp },
): value is string {
  if (typeof value !== "string") {
    push(issues, path, "expected string");
    return false;
  }
  if (opts?.min !== undefined && value.length < opts.min) {
    push(issues, path, `expected at least ${opts.min} characters`);
    return false;
  }
  if (opts?.max !== undefined && value.length > opts.max) {
    push(issues, path, `expected at most ${opts.max} characters`);
    return false;
  }
  if (opts?.pattern && !opts.pattern.test(value)) {
    push(issues, path, "failed pattern check");
    return false;
  }
  return true;
}

function requireNumber(
  issues: ValidationIssue[],
  path: string,
  value: unknown,
  opts?: { min?: number; max?: number; integer?: boolean },
): value is number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    push(issues, path, "expected finite number");
    return false;
  }
  if (opts?.integer && !Number.isInteger(value)) {
    push(issues, path, "expected integer");
    return false;
  }
  if (opts?.min !== undefined && value < opts.min) {
    push(issues, path, `expected >= ${opts.min}`);
    return false;
  }
  if (opts?.max !== undefined && value > opts.max) {
    push(issues, path, `expected <= ${opts.max}`);
    return false;
  }
  return true;
}

function validateTarget(issues: ValidationIssue[], value: unknown): void {
  if (!isRecord(value)) {
    push(issues, "target", "expected object");
    return;
  }
  const kinds: EvidenceTargetKind[] = ["apk", "elf", "dex", "zip", "report"];
  if (typeof value.kind !== "string" || !kinds.includes(value.kind as EvidenceTargetKind)) {
    push(issues, "target.kind", "expected apk, elf, dex, zip, or report");
  }
  requireString(issues, "target.name", value.name, { min: 1, max: 256 });
  if (value.packageName !== undefined) {
    requireString(issues, "target.packageName", value.packageName, { min: 1, max: 256 });
  }
  if (value.versionName !== undefined) {
    requireString(issues, "target.versionName", value.versionName, { min: 1, max: 64 });
  }
  if (value.versionCode !== undefined) {
    requireNumber(issues, "target.versionCode", value.versionCode, { min: 0, integer: true });
  }
  if (value.path !== undefined) {
    requireString(issues, "target.path", value.path, { min: 1, max: 1024 });
  }
  if (value.bytes !== undefined) {
    requireNumber(issues, "target.bytes", value.bytes, { min: 0, integer: true });
  }
  if (value.sha256 !== undefined) {
    requireString(issues, "target.sha256", value.sha256, { pattern: SHA256_RE });
  }
}

function validateProvider(issues: ValidationIssue[], value: unknown): void {
  if (!isRecord(value)) {
    push(issues, "provider", "expected object");
    return;
  }
  requireString(issues, "provider.name", value.name, { min: 1, max: 128 });
  requireString(issues, "provider.version", value.version, { min: 1, max: 64 });
  requireString(issues, "provider.method", value.method, { min: 1, max: 128 });
}

function validateDigest(issues: ValidationIssue[], value: unknown): void {
  if (!isRecord(value)) {
    push(issues, "digest", "expected object");
    return;
  }
  if (value.algorithm !== "sha256") {
    push(issues, "digest.algorithm", "expected sha256");
  }
  requireString(issues, "digest.value", value.value, { pattern: SHA256_RE });
}

function validateObservation(issues: ValidationIssue[], value: unknown, index: number): void {
  const path = `observations[${index}]`;
  if (!isRecord(value)) {
    push(issues, path, "expected object");
    return;
  }
  requireString(issues, `${path}.id`, value.id, { min: 1, max: 64, pattern: ID_RE });
  if (
    typeof value.layer !== "string" ||
    !EVIDENCE_LAYERS.includes(value.layer as EvidenceLayer)
  ) {
    push(issues, `${path}.layer`, "expected packaging, dex, jni, hygiene, or cli");
  }
  requireString(issues, `${path}.claim`, value.claim, { min: 1, max: 512 });
  if (!("value" in value)) {
    push(issues, `${path}.value`, "required");
  }
  if (value.unit !== undefined) {
    requireString(issues, `${path}.unit`, value.unit, { min: 1, max: 32 });
  }
}

export function validateEvidenceV2(input: unknown): ValidationResult {
  const issues: ValidationIssue[] = [];
  if (!isRecord(input)) {
    return { ok: false, issues: [{ path: "", message: "expected object" }] };
  }

  if (input.schema !== EVIDENCE_SCHEMA) {
    push(issues, "schema", `expected ${EVIDENCE_SCHEMA}`);
  }
  requireString(issues, "id", input.id, { min: 2, max: 64, pattern: ID_RE });
  validateTarget(issues, input.target);
  validateProvider(issues, input.provider);
  validateDigest(issues, input.digest);
  requireNumber(issues, "confidence", input.confidence, { min: 0, max: 1 });

  if (!Array.isArray(input.observations)) {
    push(issues, "observations", "expected array");
  } else if (input.observations.length === 0) {
    push(issues, "observations", "expected at least one observation");
  } else {
    const seen = new Set<string>();
    input.observations.forEach((item, index) => {
      validateObservation(issues, item, index);
      if (isRecord(item) && typeof item.id === "string") {
        if (seen.has(item.id)) {
          push(issues, `observations[${index}].id`, "duplicate observation id");
        }
        seen.add(item.id);
      }
    });
  }

  if (!Array.isArray(input.limitations)) {
    push(issues, "limitations", "expected array");
  } else if (input.limitations.length === 0) {
    push(issues, "limitations", "expected at least one limitation");
  } else {
    input.limitations.forEach((item, index) => {
      requireString(issues, `limitations[${index}]`, item, { min: 1, max: 512 });
    });
  }

  if (issues.length > 0) {
    return { ok: false, issues };
  }
  return { ok: true, issues, value: input as unknown as EvidenceV2 };
}

export function assertEvidenceV2(input: unknown): EvidenceV2 {
  const result = validateEvidenceV2(input);
  if (!result.ok || !result.value) {
    const detail = result.issues.map((issue) => `${issue.path}: ${issue.message}`).join("; ");
    throw new Error(`Evidence v2 validation failed: ${detail}`);
  }
  return result.value;
}
