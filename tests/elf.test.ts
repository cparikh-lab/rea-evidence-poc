import assert from "node:assert/strict";
import { test } from "node:test";
import { parseElf64 } from "../src/elf.js";
import { inspectElf } from "../src/inspect.js";
import { validateEvidenceV2 } from "../src/schema.js";
import { buildElf64 } from "./fixtures.js";

test("parses synthetic ELF64 AArch64 header, sections, and JNI exports", () => {
  const buf = buildElf64();
  const report = parseElf64(buf);
  assert.equal(report.header.machine, 183);
  assert.equal(report.header.class, 64);
  assert.equal(report.stripped, true);
  assert.equal(report.hasSymtab, false);
  assert.equal(report.ptLoad.compatible16k, true);
  assert.deepEqual(report.needed, ["libc.so", "libm.so"]);
  assert.equal(report.jniOnLoad.present, true);
  assert.equal(report.jniOnLoad.value, "0x15d79c8");
  assert.equal(report.javaExports.total, 3);
  assert.equal(report.textSize, 256);
  assert.equal(report.rodataSize, 64);
  const prefixes = report.javaExports.classes.map((item) => item.prefix).sort();
  assert.deepEqual(prefixes, [
    "Java_androidx_media3_*",
    "Java_org_jni_1zero_GEN_1JNI_*",
    "Java_org_telegram_*",
  ]);
});

test("detects an unstripped .symtab and 4 KB PT_LOAD alignment", () => {
  const buf = buildElf64({ stripped: false, align: 4096 });
  const report = parseElf64(buf);
  assert.equal(report.stripped, false);
  assert.equal(report.hasSymtab, true);
  assert.equal(report.ptLoad.compatible16k, false);
  assert.deepEqual(report.ptLoad.aligns, [4096]);
});

test("classifies Chromium Java_J_N_* stubs and Signal Java_org_signal_* exports", () => {
  const brave = parseElf64(
    buildElf64({
      symbols: [
        { name: "JNI_OnLoad", value: 0x8558594 },
        { name: "Java_J_N_Mabc", value: 0x1000 },
        { name: "Java_J_N_Mdef", value: 0x1100 },
        { name: "Java_org_chromium_foo", value: 0x1200 },
      ],
    }),
  );
  assert.equal(brave.javaExports.total, 3);
  assert.equal(brave.javaExports.classes[0]?.prefix, "Java_J_N_*");
  assert.equal(brave.javaExports.classes[0]?.count, 2);
  assert.equal(brave.jniOnLoad.value, "0x8558594");

  const signal = parseElf64(
    buildElf64({
      needed: ["libz.so", "libdl.so", "libm.so", "libc.so"],
      symbols: [
        { name: "Java_org_signal_foo", value: 0x10 },
        { name: "Java_org_signal_bar", value: 0x20 },
      ],
    }),
  );
  assert.equal(signal.jniOnLoad.present, false);
  assert.equal(signal.javaExports.total, 2);
  assert.deepEqual(signal.needed, ["libz.so", "libdl.so", "libm.so", "libc.so"]);
});

test("rejects truncated and non-ELF buffers", () => {
  assert.throws(() => parseElf64(new Uint8Array(16)), /shorter than 64-byte header/);
  const junk = new Uint8Array(64);
  junk[0] = 0x00;
  assert.throws(() => parseElf64(junk), /missing ELF magic/);
});

test("ELF inspect emits valid Evidence v2", () => {
  const evidence = inspectElf(buildElf64(), "libfixture.so");
  const result = validateEvidenceV2(evidence);
  assert.equal(result.ok, true);
  assert.equal(evidence.limitations.length > 0, true);
});
