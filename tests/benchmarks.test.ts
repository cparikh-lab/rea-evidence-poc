import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { loadBenchmarks } from "../src/benchmarks.js";
import { validateEvidenceV2 } from "../src/schema.js";

const data = loadBenchmarks();

test("dataset contains the four verified apps and SHA-256 provenance", () => {
  assert.equal(data.apps.length, 4);
  const byId = Object.fromEntries(
    (data.apps as Array<{ id: string; apk: { sha256: string; bytes: number } }>).map((app) => [
      app.id,
      app,
    ]),
  );
  assert.equal(byId.telegram?.apk.sha256, "aea96bd8cbd9149009215cace1f98665e52b7d46967ca2e1a29e57967a241520");
  assert.equal(byId.telegram?.apk.bytes, 98112194);
  assert.equal(byId.brave?.apk.sha256, "2fb9ecfc5d74da03ca4cb0e6ef63541eed9e192c2babc43e144a5027de095143");
  assert.equal(byId.brave?.apk.bytes, 368929112);
  assert.equal(byId.whatsapp?.apk.sha256, "66967b0d9bf6a065c1f095d29fac5da1010feda81740db9578f0ea7e3c260892");
  assert.equal(byId.whatsapp?.apk.bytes, 176820766);
  assert.equal(byId.signal?.apk.sha256, "2a5d2bc8941fbb55cdaad9b38bb84fd6c6c86de1941c1ebf0f0ad6769d67117b");
  assert.equal(byId.signal?.apk.bytes, 118624991);
});

test("flagship native measurements match the verified brief", () => {
  const apps = data.apps as Array<{
    id: string;
    flagship: Record<string, unknown>;
    dex: Record<string, unknown>;
  }>;
  const telegram = apps.find((app) => app.id === "telegram")!;
  assert.equal(telegram.flagship.bytes, 24124632);
  assert.equal(telegram.flagship.javaExports, 435);
  assert.equal(telegram.flagship.jniOnLoad, "0x15d79c8");
  assert.equal((telegram.dex.ceiling as { size: number }).size, 65535);

  const brave = apps.find((app) => app.id === "brave")!;
  assert.equal(brave.flagship.bytes, 227347016);
  assert.equal(brave.flagship.javaExports, 356);
  assert.equal(brave.flagship.chromiumStubs, 355);

  const whatsapp = apps.find((app) => app.id === "whatsapp")!;
  assert.equal(whatsapp.flagship.bytes, 15338408);
  assert.equal(whatsapp.dex.files, 16);
  assert.equal(whatsapp.dex.bytes, 122815436);

  const signal = apps.find((app) => app.id === "signal")!;
  assert.equal(signal.flagship.javaExports, 690);
  assert.equal(signal.flagship.jniOnLoad, null);
  assert.equal((signal.dex.ceiling as { size: number }).size, 65532);
});

test("ablation totals add up and keep the verified ratios", () => {
  const ablation = data.ablation as {
    rawCliBytes: number;
    evidenceV2Bytes: number;
    evidenceV2Records: number;
    expertCliBytes: number;
    perAppRawCliBytes: Record<string, number>;
    perAppEvidenceBytes: Record<string, number>;
    singleQuery: { bytes: number };
    traps: unknown[];
    cliWins: unknown[];
  };
  const raw =
    ablation.perAppRawCliBytes.telegram! +
    ablation.perAppRawCliBytes.brave! +
    ablation.perAppRawCliBytes.whatsapp! +
    ablation.perAppRawCliBytes.signal!;
  const evidence =
    ablation.perAppEvidenceBytes.telegram! +
    ablation.perAppEvidenceBytes.brave! +
    ablation.perAppEvidenceBytes.whatsapp! +
    ablation.perAppEvidenceBytes.signal!;
  assert.equal(raw, 24471115);
  assert.equal(evidence, 28276);
  assert.equal(ablation.rawCliBytes, 24471115);
  assert.equal(ablation.evidenceV2Bytes, 28276);
  assert.equal(ablation.evidenceV2Records, 15);
  assert.equal(ablation.expertCliBytes, 12834);
  assert.equal(ablation.singleQuery.bytes, 269);
  assert.equal(ablation.traps.length, 4);
  assert.equal(ablation.cliWins.length, 3);
});

test("all 15 Evidence v2 records validate and keep explicit limitations", () => {
  assert.equal(data.evidence.length, 15);
  const ids = data.evidence.map((record) => record.id);
  assert.deepEqual(ids, [
    "tg-ev-001",
    "tg-ev-002",
    "tg-ev-003",
    "tg-ev-004",
    "br-ev-001",
    "br-ev-002",
    "br-ev-003",
    "br-ev-004",
    "wa-ev-001",
    "wa-ev-002",
    "wa-ev-003",
    "wa-ev-004",
    "sg-ev-001",
    "sg-ev-002",
    "sg-ev-003",
  ]);
  for (const record of data.evidence) {
    const result = validateEvidenceV2(record);
    assert.equal(result.ok, true, `${record.id}: ${JSON.stringify(result.issues)}`);
    assert.equal(record.limitations.length > 0, true);
    assert.equal(record.digest.value, record.target.sha256);
  }
});

test("benchmarks.json contains no em dash", () => {
  const raw = readFileSync(new URL("../data/benchmarks.json", import.meta.url), "utf8");
  assert.equal(raw.includes("\u2014"), false);
});
