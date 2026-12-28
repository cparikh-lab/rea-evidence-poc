import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

const ROOT = new URL("..", import.meta.url).pathname;
const SKIP = new Set(["node_modules", "dist", ".git", "web/dist"]);

function walk(dir: string, files: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (SKIP.has(name)) continue;
    const path = join(dir, name);
    const stat = statSync(path);
    if (stat.isDirectory()) {
      if (name === "node_modules" || name === "dist" || name === ".git") continue;
      walk(path, files);
    } else if (/\.(md|ts|tsx|css|html|json|yml)$/.test(name)) {
      files.push(path);
    }
  }
  return files;
}

test("tracked source and docs contain no em dash", () => {
  const files = walk(ROOT);
  const hits: string[] = [];
  for (const file of files) {
    const text = readFileSync(file, "utf8");
    if (text.includes("\u2014")) {
      hits.push(file);
    }
  }
  assert.deepEqual(hits, []);
});

test("SKILL.md stays near the 6 KB budget", () => {
  const skill = readFileSync(join(ROOT, "SKILL.md"));
  assert.equal(skill.length > 4000, true);
  assert.equal(skill.length < 8000, true);
});
