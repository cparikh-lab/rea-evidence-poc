# APK Evidence v2

Use this skill when an agent must inspect an Android APK, DEX file, or ELF64 `.so` and return a compact, checkable record. The contract is static structural and packaging inspection only: ZIP layout, 16 KB alignment, DEX headers, ELF64 sections, dynamic tables, and `.dynsym`. Do not decompile, recover control flow, or scan for vulnerabilities.

## Evidence v2 record

Every finding is one JSON object:

- `id`: stable record id
- `target`: kind, name, package, version, bytes, SHA-256
- `provider`: tool name, version, method
- `digest`: `{ "algorithm": "sha256", "value": "<hex>" }`
- `confidence`: number in `[0, 1]`
- `observations[]`: `{ id, layer, claim, value, unit? }`
- `limitations[]`: at least one honest bound

`layer` is one of `packaging`, `dex`, `jni`, `hygiene`, `cli`.

Emit deterministic compact JSON. Keep raw dumps out of the record. If a claim is disputed, re-run the original measurement.

## Four inspection layers

### 1. Packaging and 16 KB alignment

Record APK bytes, SHA-256, ABI set, and per-ABI native totals.

Two independent 16 KB checks:

1. ZIP alignment: stored native libraries need a 16 KB data offset when `extractNativeLibs=false`.
2. ELF alignment: every `PT_LOAD` `p_align` must be at least 16384 for 16 KB page devices.

Passing one check does not imply the other. Deflated libraries (`extractNativeLibs=true`) still need ELF `PT_LOAD` alignment.

Universal APKs ship every ABI. Device footprint is one ABI slice. `unzip -l` summed across ABIs overcounts Telegram by 4.23x and Signal by 3.93x.

### 2. DEX budget

Parse the 0x70-byte header only: magic (`dex\n035` or `dex\n039`), `string_ids`, `type_ids`, `proto_ids`, `field_ids`, `method_ids`, `class_defs`.

`type_ids`, `proto_ids`, `field_ids`, and `method_ids` use 16-bit indices. Warn at 65,532 and fail the budget at 65,535. Telegram `classes2.dex` hits 65,535 `field_ids`. Signal `classes3.dex` sits at 65,532 `method_ids`.

Header counts are table sizes, not unique definitions. Count `assets/*.dex` separately from `classes*.dex`.

### 3. JNI boundary

For the flagship `arm64-v8a` library, record:

- file size, `.text`, `.rodata`
- stripped state (`.symtab` absent)
- `DT_NEEDED`
- `JNI_OnLoad` presence and address
- `.dynsym` `Java_*` export count and prefix classes

Telegram `libtmessages.49.so` uses mixed `Java_org_telegram_*`, JNI Zero, and Media3 names. Brave `libchrome.so` is almost entirely Chromium `Java_J_N_*` stubs. Signal `libsignal_jni.so` has static `Java_org_signal_*` exports and no `JNI_OnLoad`.

Container libraries are not JNI maps. WhatsApp `libs.so` is a Meta Superpack archive: no `.text`, no `DT_NEEDED`, seven `.dynsym` lines named `_superpack_archive_*`.

### 4. Release hygiene

Flag unstripped `.symtab` tables. Brave `libimpress_api_jni.so` keeps 95,027 `.symtab` entries; `readelf -sW` is about 200x larger than `.dynsym`.

`file` calls a library `not stripped` if any `.symtab` remains. WhatsApp `libs.so` has five leftover entries and still is not a debug build.

## Silent CLI traps

1. `readelf` without `-W` truncates long symbol names with `[...]`. Signal loses 720 Rust JNI names that way. Always pass `-W` before counting.
2. Universal ABI separation: never quote all-ABI native bytes as the device footprint.
3. Two-layer 16 KB alignment: check ZIP offsets and ELF `PT_LOAD` separately.
4. Container libs: Superpack and similar archives hide the real `.so` set. Inspect the container symbols, then state the limitation.

Also treat `strings -n 6` as a last resort. On Brave it is 9,200,540 B for one library.

## When raw CLI wins

Evidence v2 is a compression of measurements. It is the right default for an agent context window.

Raw CLI still wins in three cases:

1. Expert-filtered CLI for a known checklist can be smaller than the full Evidence v2 set (12,834 B versus 28,276 B on the 4-app bench).
2. A single targeted query is cheaper than loading this skill. `readelf -d libsignal_jni.so | grep NEEDED` is 269 B and 2.2 ms.
3. Ground truth. Re-run the original command when a digest, count, or alignment claim is challenged.

## Agent procedure

1. Hash the APK with SHA-256. Put that digest on every derived record.
2. Inventory ZIP entries. Split native libs by ABI. Record stored versus deflated and 16 KB ZIP alignment.
3. Parse each `classes*.dex` header. Record 16-bit ceiling pressure.
4. Parse each `arm64-v8a` ELF64 header, `PT_LOAD` aligns, `.dynamic`, and `.dynsym`.
5. Classify `Java_*` exports. Note missing `JNI_OnLoad` and container symbols.
6. Emit Evidence v2 with `limitations[]`. Do not paste `readelf`, `strings`, or `unzip -l` output into the record.

## Frozen 4-app anchors

Use these only as regression anchors. Re-hash any new APK.

- Telegram 13.4.6, `org.telegram.messenger.web`, 98,112,194 B, SHA-256 `aea96bd8cbd9149009215cace1f98665e52b7d46967ca2e1a29e57967a241520`
- Brave 1.101.68, `com.brave.browser`, 368,929,112 B, SHA-256 `2fb9ecfc5d74da03ca4cb0e6ef63541eed9e192c2babc43e144a5027de095143`
- WhatsApp 2.27.1.71, `com.whatsapp`, 176,820,766 B, SHA-256 `66967b0d9bf6a065c1f095d29fac5da1010feda81740db9578f0ea7e3c260892`
- Signal 8.39.5, `org.thoughtcrime.securesms`, 118,624,991 B, SHA-256 `2a5d2bc8941fbb55cdaad9b38bb84fd6c6c86de1941c1ebf0f0ad6769d67117b`

On that bench, unfiltered CLI is 24,471,115 B. Full Evidence v2 is 28,276 B across 15 records.

## Out of scope

No decompilation, no smali rewrite, no exploit proof, no network traffic, no runtime instrumentation. If the question needs those, say so in `limitations[]` and stop.
