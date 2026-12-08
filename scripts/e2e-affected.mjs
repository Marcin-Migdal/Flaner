// Picks the Playwright projects (e2e/playwright.config.ts) affected by a PR.
// Usage: node scripts/e2e-affected.mjs <base-sha>
// Writes to $GITHUB_OUTPUT (and stdout) `projects`: a JSON array of `{ project, shard, total }`, one per Playwright
// shard (all projects for a full run, `[]` for none); ci.yml runs one E2E job per entry.
import { execFileSync } from "node:child_process";
import { appendFileSync } from "node:fs";

const MFES = ["community", "settings", "planning", "shopping", "tools"];
// Playwright projects in e2e/playwright.config.ts, slowest first so the longest job starts first.
const ALL_PROJECTS = ["community", "core", "planning", "tools", "settings", "mobile", "shopping"];
// Playwright shards per project (#312); every other project runs as one job
const SHARDS = { planning: 3, community: 2 };
const FULL_SUITE_PACKAGES = ["core", "shared", "ui-components", "test-utils"];
// Files outside packages/ that cannot affect E2E.
const IGNORED = [/^\.agents\//, /^\.claude\//, /\.md$/];

const base = process.argv[2];
if (!base) throw new Error("Usage: node scripts/e2e-affected.mjs <base-sha>");

const run = (cmd, args) => execFileSync(cmd, args, { encoding: "utf8" }).trim();

const affected = JSON.parse(run("npx", ["nx", "show", "projects", "--affected", `--base=${base}`, "--head=HEAD", "--json"]));
const changedFiles = run("git", ["diff", "--name-only", `${base}...HEAD`]).split("\n").filter(Boolean);

const projects = new Set();
let full = affected.some((p) => FULL_SUITE_PACKAGES.includes(p));

for (const mfe of MFES) {
  if (affected.includes(mfe)) projects.add(mfe).add("core").add("mobile");
}

for (const file of changedFiles) {
  if (file.startsWith("packages/") || IGNORED.some((re) => re.test(file))) continue;
  const e2eProject = file.match(/^e2e\/(core|mobile|community|settings|planning|shopping|tools)\//)?.[1];
  const pageObject = file.match(/^e2e\/support\/pages\/(.+\.page)\.ts$/)?.[1];
  if (e2eProject) projects.add(e2eProject);
  else if (pageObject) {
    // A page object runs only the projects whose specs import it; imported by another page object → full run.
    let importers = [];
    try {
      importers = run("git", ["grep", "-l", "-F", `/${pageObject}"`, "--", "e2e"]).split("\n").filter(Boolean);
    } catch {} // git grep exits 1 when nothing imports it
    for (const importer of importers) {
      const project = importer.match(/^e2e\/(core|mobile|community|settings|planning|shopping|tools)\//)?.[1];
      if (project) projects.add(project);
      else full = true;
    }
  } else full = true; // e2e/support helpers, e2e config, root config, lockfile, CI
}

const selected = full ? ALL_PROJECTS : ALL_PROJECTS.filter((p) => projects.has(p));
const jobs = selected.flatMap((project) => {
  const total = SHARDS[project] ?? 1;
  return Array.from({ length: total }, (_, index) => ({ project, shard: index + 1, total }));
});
const output = `projects=${JSON.stringify(jobs)}\n`;
console.log(`nx affected: ${affected.join(", ") || "-"}`);
console.log(output);
if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, output);
