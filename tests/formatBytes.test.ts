import assert from "node:assert/strict";
import { test } from "node:test";
import {
  formatBytes,
  formatExactBytes,
  formatObservationValue,
  humanizeByteCopy,
} from "../web/src/formatBytes.js";

test("formatBytes uses decimal SI units matching the frozen bench", () => {
  assert.equal(formatBytes(98112194), "98.11 MB");
  assert.equal(formatBytes(368929112), "368.93 MB");
  assert.equal(formatBytes(176820766), "176.82 MB");
  assert.equal(formatBytes(118624991), "118.62 MB");
  assert.equal(formatBytes(24471115), "24.47 MB");
  assert.equal(formatBytes(28276), "28.3 KB");
  assert.equal(formatBytes(12834), "12.8 KB");
  assert.equal(formatBytes(269), "269 B");
});

test("formatBytes falls back across KB and B thresholds", () => {
  assert.equal(formatBytes(0), "0 B");
  assert.equal(formatBytes(999), "999 B");
  assert.equal(formatBytes(1000), "1.0 KB");
  assert.equal(formatBytes(2210), "2.2 KB");
  assert.equal(formatBytes(999999), "1000.0 KB");
  assert.equal(formatBytes(1000000), "1.00 MB");
  assert.equal(formatExactBytes(98112194), "98,112,194 B");
});

test("humanizeByteCopy rewrites raw B counts and leaves 16 KB alignment copy", () => {
  assert.equal(
    humanizeByteCopy("arm64-v8a slice is 36,615,168 B versus 155,058,464 B across all ABIs"),
    "arm64-v8a slice is 36.62 MB versus 155.06 MB across all ABIs",
  );
  assert.equal(
    humanizeByteCopy("A filtered CLI bundle is 12,834 B, less than half of the 28,276 B full Evidence v2 set."),
    "A filtered CLI bundle is 12.8 KB, less than half of the 28.3 KB full Evidence v2 set.",
  );
  assert.equal(
    humanizeByteCopy("readelf -d libsignal_jni.so | grep NEEDED is 269 B and 2.2 ms"),
    "readelf -d libsignal_jni.so | grep NEEDED is 269 B and 2.2 ms",
  );
  assert.equal(
    humanizeByteCopy("ZIP 16 KB alignment and ELF PT_LOAD 16 KB alignment remain independent checks."),
    "ZIP 16 KB alignment and ELF PT_LOAD 16 KB alignment remain independent checks.",
  );
});

test("observation display formats byte fields while keeping other values", () => {
  assert.equal(formatObservationValue(98112194, "bytes"), "98.11 MB");
  assert.equal(
    formatObservationValue({ bytes: 227347016, apkPercent: 61.62 }),
    JSON.stringify({ bytes: "227.35 MB", apkPercent: 61.62 }, null, 2),
  );
  assert.equal(
    formatObservationValue({ text: 17101396, rodata: 2040563 }),
    JSON.stringify({ text: "17.10 MB", rodata: "2.04 MB" }, null, 2),
  );
});
