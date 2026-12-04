// Bundle size budget of one app (#215): fails when the gzip size of its built JS/CSS exceeds the budget.
// Run: npx nx run <app>:bundle-size (builds first). CI runs it for affected apps only.
// Usage: node scripts/bundle-size.mjs <app-root> --entryKb=<n> --totalKb=<n>
//   entry: what loads first. A remote's remoteEntry.js, core's JS/CSS referenced by index.html.
//   total: every .js/.css in dist (MF type bundles excluded; build emits no .map files, see vite.sentry.ts).
// The budgets live in packages/<app>/project.json → targets.bundle-size.options; raising one is a reviewed change.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { gzipSync } from "node:zlib";

const ASSET = /\.(js|css)$/;

const gzipKb = (file) => gzipSync(readFileSync(file), { level: 9 }).length / 1024;

const assets = (dir) =>
  readdirSync(dir, { withFileTypes: true, recursive: true })
    .filter((entry) => entry.isFile() && ASSET.test(entry.name) && !entry.parentPath.includes("@mf-types"))
    .map((entry) => path.join(entry.parentPath, entry.name));

/** Local JS/CSS a page loads up front: <script src>, <link href> (stylesheet, modulepreload). */
export const htmlEntryFiles = (html) =>
  [...html.matchAll(/\s(?:src|href)="\/?([^"]+)"/g)].map((match) => match[1]).filter((file) => ASSET.test(file) && !/^(\/|[a-z]+:)/i.test(file));

export const measure = (dist) => {
  const remoteEntry = path.join(dist, "remoteEntry.js");
  const entryFiles = existsSync(remoteEntry)
    ? [remoteEntry]
    : htmlEntryFiles(readFileSync(path.join(dist, "index.html"), "utf8")).map((file) => path.join(dist, file));
  const sum = (files) => files.reduce((kb, file) => kb + gzipKb(file), 0);
  return { entry: sum(entryFiles), total: sum(assets(dist)) };
};

/** One row per metric; `ok` false when the size is over its budget. */
export const compare = (sizes, budgets) =>
  Object.entries(budgets).map(([metric, limit]) => ({ metric, size: sizes[metric], limit, ok: sizes[metric] <= limit }));

const main = () => {
  const { positionals, values } = parseArgs({ allowPositionals: true, options: { entryKb: { type: "string" }, totalKb: { type: "string" } } });
  const [root] = positionals;
  if (!root || !values.entryKb || !values.totalKb) throw new Error("Usage: node scripts/bundle-size.mjs <app-root> --entryKb=<n> --totalKb=<n>");

  const app = path.basename(root);
  const rows = compare(measure(path.join(root, "dist")), { entry: Number(values.entryKb), total: Number(values.totalKb) });
  for (const { metric, size, limit, ok } of rows) {
    console.log(`${ok ? "ok  " : "OVER"} ${app} ${metric}: ${size.toFixed(1)} kB gzip (budget ${limit} kB)`);
  }
  if (rows.some((row) => !row.ok)) {
    console.error(`\n${app} is over its bundle size budget. Shrink the bundle, or raise the budget in ${root}/project.json (targets.bundle-size.options) as a reviewed change: see .agents/docs/observability.md.`);
    process.exit(1);
  }
};

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
