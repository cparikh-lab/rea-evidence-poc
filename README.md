# LAB-02: REA Evidence Contract POC

Clean-room TypeScript inspector and interactive 4-APK architecture visualizer for the Evidence v2 contract.

X Article: [https://x.com/cparikh_/status/2137698827322662971](https://x.com/cparikh_/status/2137698827322662971)

Video thread: [https://x.com/cparikh_/status/2137700706664751457](https://x.com/cparikh_/status/2137700706664751457)

Live demo: [https://cparikh-lab.github.io/rea-evidence-poc/](https://cparikh-lab.github.io/rea-evidence-poc/)

Source: [https://github.com/cparikh-lab/rea-evidence-poc](https://github.com/cparikh-lab/rea-evidence-poc)

Lab: [https://cparikh-lab.github.io](https://cparikh-lab.github.io)

This POC asks a narrow systems question: how much of an Android APK can an agent keep if the tool returns a typed Evidence v2 record instead of unfiltered `readelf`, `strings`, and `unzip -l` dumps? The inspector is defensive and static. It reads ZIP layout, 16 KB alignment, DEX headers, and ELF64 sections, dynamic tables, and `.dynsym`. It does not decompile code or scan for vulnerabilities.

## Architecture

```
APK (ZIP)
  packaging: ABI split, stored vs deflated, 16 KB ZIP alignment
  DEX: header tables, 16-bit 65,535 ceilings
  JNI: ELF64 .dynsym Java_* exports, JNI_OnLoad, DT_NEEDED
  native: PT_LOAD 16 KB alignment, .text / .rodata, stripped check
        |
        v
Evidence v2
  id, target, provider, digest, confidence, observations[], limitations[]
        |
        +--> CLI: inspect | ab-report | validate
        +--> SKILL.md: 4-layer agent contract
        +--> GitHub Pages: Three.js layer explorer, A/B ablation, JSON inspector
```

The library is zero-dependency TypeScript for ELF64 and DEX. ZIP inventory uses Node `zlib` only to inflate deflated entries. SHA-256 provenance is recorded on every Evidence v2 digest.

## Verified 4-app bench

Measurements below are the frozen LAB-02 dataset in `data/benchmarks.json`. Numbers are not re-derived in CI from downloaded APKs.

| App | APK bytes | SHA-256 | Native layout | Flagship arm64 |
| --- | ---: | --- | --- | --- |
| Telegram 13.4.6 | 98,112,194 | `aea96bd8...241520` | 4-ABI, 16 deflated `.so`, 4.23x universal overcount | `libtmessages.49.so` 24,124,632 B, 435 `Java_*` |
| Brave 1.101.68 | 368,929,112 | `2fb9ecfc...095143` | arm64 split, 9/9 stored + 16 KB ZIP-aligned | `libchrome.so` 227,347,016 B, 356 `Java_*` |
| WhatsApp 2.27.1.71 | 176,820,766 | `66967b0d...260892` | 4-ABI, 16/16 stored + 16 KB ZIP-aligned | Superpack `libs.so` 15,338,408 B |
| Signal 8.39.5 | 118,624,991 | `2a5d2bc8...7117b` | 4-ABI, 48 deflated `.so`, 3.93x overcount | `libsignal_jni.so` 10,130,600 B, 690 `Java_*` |

Telegram `classes2.dex` hits the 65,535 `field_ids` ceiling. Signal `classes3.dex` sits at 65,532 `method_ids`. Brave `libimpress_api_jni.so` retains a 95,027-entry `.symtab`.

## Honest A/B ablation

| Bundle | Bytes | Tokens (approx) | Versus raw CLI |
| --- | ---: | ---: | ---: |
| Unfiltered raw CLI, 4 APKs | 24,471,115 | 6,117,779 | 1.0x |
| Full Evidence v2, 15 records | 28,276 | 7,069 | 865.4x smaller |
| Evidence v2 + 6 KB SKILL.md | ~34,276 | | 713.9x smaller |
| Expert-filtered CLI | 12,834 | 3,208 | smaller than Evidence v2 |
| Single `readelf -d` query | 269 | 67 | 22.3x smaller than SKILL.md |

Unfiltered CLI is the wrong default for an agent context window. Evidence v2 is 865.4x smaller, and still 62.3x smaller after dropping `strings` and the unstripped `.symtab` dump. Raw CLI still wins when the question is already known: an expert-filtered bundle is less than half the size of full Evidence v2, and one `readelf` query beats loading the skill.

Silent traps encoded in `SKILL.md`:

- `readelf` without `-W` truncates 720 Signal Rust JNI symbols with `[...]`
- `file` calls WhatsApp `libs.so` `not stripped` because 5 `.symtab` entries remain
- `unzip -l` overcounts universal native footprint by 4.23x (Telegram) and 3.93x (Signal)
- ZIP 16 KB alignment and ELF `PT_LOAD` 16 KB alignment are independent; Superpack containers hide the real `.so` set

## Quickstart

Node.js 20 or later.

```bash
npm install
npm test
npm run inspect -- path/to/app.apk --pretty
npm run inspect -- ab-report --pretty
```

CLI commands:

```bash
npx tsx src/cli.ts inspect libfoo.so
npx tsx src/cli.ts inspect classes.dex
npx tsx src/cli.ts inspect app.apk
npx tsx src/cli.ts ab-report
npx tsx src/cli.ts validate evidence.json
```

`inspect` writes deterministic compact Evidence v2 JSON. `validate` checks `id`, `target`, `provider`, `digest`, `confidence`, `observations[]`, and `limitations[]`.

## Web app

```bash
npm run dev
```

The visualizer switches among Telegram, Brave, WhatsApp, and Signal. The Three.js scene stacks ZIP/16 KB packaging, DEX slabs, the JNI bridge, and native `.so` modules. Drag to orbit, hover or click a layer, and use the A/B explorer for the log-scale comparison. The JSON inspector shows `observations[]`, `limitations[]`, and SHA-256 provenance.

Production build:

```bash
BASE_PATH=/rea-evidence-poc/ npm run build
```

Static files are written to `web/dist`.

## Layout

```
src/                 Evidence v2 schema, ELF64 parser, DEX parser, CLI
tests/               Parser, schema, CLI, and benchmark integrity tests
data/benchmarks.json Frozen 4-app measurements and 15 Evidence v2 records
SKILL.md             Drop-in agent skill for the 4-layer contract
web/                 Vite + React + Three.js visualizer
```

## Limitations

- Static structural inspection only. No runtime behavior, no decompilation, no vulnerability scan.
- The 4-app numbers are verified measurements of specific APK bytes. Other builds will differ.
- Evidence records for `.so` files carry the parent APK SHA-256. Separate library hashes are not in this dataset.
- Superpack containers and Chromium `Java_J_N_*` stubs need the limitations field. Export counts alone misread those boundaries.
- DEX header counts are table sizes, not unique methods.

## License

MIT
