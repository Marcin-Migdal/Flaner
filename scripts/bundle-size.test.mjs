// Run: node --test scripts/bundle-size.test.mjs
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { compare, htmlEntryFiles, measure } from "./bundle-size.mjs";

test("htmlEntryFiles keeps local JS/CSS only", () => {
  const html = `<link rel="icon" href="/icon.svg"><script type="module" src="/assets/a.js"></script>
    <link rel="modulepreload" href="/remoteEntry-x.js"><link rel="stylesheet" href="/assets/b.css">
    <script src="https://cdn.example.com/c.js"></script><script src="//cdn.example.com/d.js"></script>
    <img data-src="/e.js">`;
  assert.deepEqual(htmlEntryFiles(html), ["assets/a.js", "remoteEntry-x.js", "assets/b.css"]);
});

test("measure: remote entry is remoteEntry.js, total skips @mf-types and non-assets", () => {
  const dist = mkdtempSync(path.join(tmpdir(), "bundle-size-"));
  try {
    mkdirSync(path.join(dist, "assets"));
    mkdirSync(path.join(dist, "@mf-types"));
    writeFileSync(path.join(dist, "remoteEntry.js"), "a".repeat(1000));
    writeFileSync(path.join(dist, "assets", "app.js"), "b".repeat(1000));
    writeFileSync(path.join(dist, "@mf-types", "types.js"), "c".repeat(1000));
    writeFileSync(path.join(dist, "index.html"), '<script src="/assets/app.js"></script>');
    writeFileSync(path.join(dist, "logo.png"), "d".repeat(1000));

    const { entry, total } = measure(dist);
    assert.ok(entry > 0);
    assert.ok(Math.abs(total - 2 * entry) < 0.01, "total = remoteEntry.js + assets/app.js");
  } finally {
    rmSync(dist, { recursive: true });
  }
});

test("compare flags only metrics over budget", () => {
  assert.deepEqual(compare({ entry: 10, total: 500.5 }, { entry: 10, total: 500 }), [
    { metric: "entry", size: 10, limit: 10, ok: true },
    { metric: "total", size: 500.5, limit: 500, ok: false },
  ]);
});
