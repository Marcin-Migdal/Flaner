// node packages/planning/perf/measure.mjs --view=import,transactions,categories,rules --v=memo --cpu=4 --n=10 [--prof] [--rows=300] [--rules=300] [--out=file.json]
import { chromium } from "@playwright/test";
import { readFileSync, existsSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";

const args = Object.fromEntries(process.argv.slice(2).map((a) => a.replace(/^--/, "").split("=")).map(([k, v]) => [k, v ?? true]));
const here = path.dirname(fileURLToPath(import.meta.url));
const dist = path.join(here, args.dist ?? (args.prof ? "dist-prof" : "dist"));
const cpu = Number(args.cpu ?? 4);
const N = Number(args.n ?? 10);
const rows = Number(args.rows ?? 300);
const rules = Number(args.rules ?? 300);
const views = (args.view ?? "import,transactions,categories,rules").split(",");
const flags = args.v === true || !args.v ? "" : args.v;
const mobile = !!args.mobile;

const TYPES = { ".js": "text/javascript", ".css": "text/css", ".html": "text/html", ".woff2": "font/woff2" };
const server = createServer((req, res) => {
  const file = path.join(dist, new URL(req.url, "http://x").pathname);
  const found = path.extname(file) && existsSync(file) ? file : path.join(dist, "perf", "index.html");
  res.setHeader("content-type", TYPES[path.extname(found)] ?? "application/octet-stream");
  res.end(readFileSync(found));
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const origin = `http://127.0.0.1:${server.address().port}`;

// Synthetic Millennium export: `rows` settled card rows in one month, two bank accounts, all matched by a seeded rule
const A = ["Alfa", "Beta", "Gamma", "Delta", "Epsilon", "Zeta", "Eta", "Theta", "Jota", "Kappa", "Lambda", "Omega"];
const B = ["Market", "Bakery", "Pharmacy", "Cinema", "Station", "Books", "Garden", "Motors", "Clinic", "Studio"];
const C = ["Krakow", "Gdansk", "Lublin", "Poznan", "Opole"];
const payeeAt = (n) => `${A[n % 12]} ${B[Math.floor(n / 12) % 10]} ${C[Math.floor(n / 120) % 5]}${n % 4 === 0 ? " Branch Office North" : ""}`;
const csv = () => {
  const header = "Numer rachunku/karty,Data transakcji,Data rozliczenia,Rodzaj transakcji,Na konto/Z konta,Odbiorca/Zleceniodawca,Opis,Obciążenia,Uznania,Saldo,Waluta".split(",");
  const lines = Array.from({ length: rows }, (_, n) => {
    const date = `2026-11-${String(28 - Math.floor((n * 28) / rows)).padStart(2, "0")}`;
    const income = n % 12 === 5;
    return [n % 3 ? "PL00 1111 1111 1111 1111 1111 1111" : "PL00 2222 2222 2222 2222 2222 2222", date, date, "Card purchase", "", payeeAt((n * 7) % 600), n % 3 ? "Card purchase" : "Monthly payment for services", income ? "" : `-${(5 + n * 1.37).toFixed(2)}`, income ? (100 + n).toFixed(2) : "", (10000 - n).toFixed(2), "PLN"];
  });
  return "﻿" + [header, ...lines].map((l) => l.map((f) => `"${f}"`).join(",")).join("\r\n");
};

const browser = await chromium.launch({ channel: "chromium", headless: true });
const results = {};
const push = (view, step, sample) => ((results[view] ??= {})[step] ??= []).push(sample);

const metricsOf = async (cdp) => Object.fromEntries((await cdp.send("Performance.getMetrics")).metrics.map(({ name, value }) => [name, value]));

const open = async (url) => {
  const context = await browser.newContext({ viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 }, locale: "en-US", hasTouch: mobile });
  const page = await context.newPage();
  // Nothing leaves the machine
  await page.route((u) => !u.href.startsWith(origin), (r) => r.abort());
  page.on("pageerror", (e) => console.error("pageerror", e.message));
  await page.addInitScript(() => {
    window.__events = []; window.__long = []; window.__pressed = 0; window.__first = 0;
    // First list row on screen after a click: the frame after its category field or drag handle appears
    addEventListener("pointerdown", () => { window.__pressed = performance.now(); window.__first = 0; }, true);
    new MutationObserver((records) => {
      if (window.__first || !window.__pressed || !records.some((m) => [...m.addedNodes].some((n) => n.nodeType === 1 && n.querySelector('li input[role="combobox"], li button[aria-describedby^="DndDescribedBy"]')))) return;
      window.__first = -1;
      requestAnimationFrame(() => setTimeout(() => (window.__first = performance.now() - window.__pressed), 0));
    }).observe(document, { childList: true, subtree: true });
    new PerformanceObserver((l) => l.getEntries().forEach((e) => window.__events.push({ name: e.name, duration: e.duration, id: e.interactionId }))).observe({ type: "event", durationThreshold: 16 });
    new PerformanceObserver((l) => l.getEntries().forEach((e) => window.__long.push(e.duration))).observe({ type: "longtask" });
  });
  const cdp = await context.newCDPSession(page);
  await cdp.send("Performance.enable", { timeDomain: "timeTicks" });
  await page.goto(`${origin}${url}${url.includes("?") ? "&" : "?"}v=${flags}&rows=${rows}&rules=${rules}${args.query ? `&${args.query}` : ""}`.replace(/(#\w+)(.*)$/, "$2$1"));
  return { context, page, cdp };
};

/** Waits until no script, style or layout work ran for 350 ms (a write and its refetch take 90 ms). Timer-free: CPU throttling delays timers. */
const settle = async ({ cdp }) => {
  const work = async () => { const m = await metricsOf(cdp); return m.ScriptDuration + m.RecalcStyleDuration + m.LayoutDuration; };
  let last = await work();
  for (let quiet = 0, end = Date.now() + 20000; quiet < 350 && Date.now() < end; ) {
    await new Promise((r) => setTimeout(r, 70));
    const now = await work();
    quiet = now - last > 0.002 ? 0 : quiet + 70;
    last = now;
  }
};

const step = async (s, view, name, act) => {
  const { page, cdp } = s;
  await settle(s);
  await page.evaluate(() => { window.__events.length = 0; window.__long.length = 0; window.__commits.length = 0; window.__pressed = 0; window.__first = 0; });
  const before = await metricsOf(cdp);
  const profiled = args.cpuprofile && new RegExp(args.cpuprofile).test(name);
  if (profiled) { await cdp.send("Profiler.enable"); await cdp.send("Profiler.setSamplingInterval", { interval: 100 }); await cdp.send("Profiler.start"); }
  await act();
  await settle(s);
  if (profiled) writeFileSync(path.join(here, `${view}-${name.replace(/\W+/g, "_")}${flags ? "-" + flags.replaceAll(",", "_") : ""}.cpuprofile`), JSON.stringify((await cdp.send("Profiler.stop")).profile));
  const after = await metricsOf(cdp);
  const inPage = await page.evaluate(() => ({ events: [...window.__events], long: [...window.__long], commits: [...window.__commits], first: window.__first }));
  const ms = (key) => (after[key] - before[key]) * 1000;
  push(view, name, {
    inp: Math.max(0, ...inPage.events.filter((e) => e.id).map((e) => e.duration)),
    longest: Math.max(0, ...inPage.long),
    script: ms("ScriptDuration"), style: ms("RecalcStyleDuration"), layout: ms("LayoutDuration"), task: ms("TaskDuration"),
    react: inPage.commits.reduce((sum, c) => sum + c.actual, 0), commits: inPage.commits.length,
    nodes: after.Nodes, first: inPage.first,
  });
};

const scroll = async (s, view, selector) => {
  const { page, cdp } = s;
  await settle(s);
  const box = await page.evaluate((sel) => { const r = sel ? document.querySelector(sel).getBoundingClientRect() : { x: 0, y: 0, width: innerWidth, height: innerHeight }; return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }, selector);
  await page.evaluate(() => { window.__frames = []; window.__long.length = 0; let last = performance.now(); const tick = (t) => { window.__frames.push(t - last); last = t; window.__raf = requestAnimationFrame(tick); }; window.__raf = requestAnimationFrame(tick); });
  const before = await metricsOf(cdp);
  await cdp.send("Input.synthesizeScrollGesture", { x: box.x, y: box.y, yDistance: -8000, speed: 4000, gestureSourceType: mobile ? "touch" : "mouse" });
  const after = await metricsOf(cdp);
  const r = await page.evaluate(() => { cancelAnimationFrame(window.__raf); return { frames: window.__frames.slice(2).sort((a, b) => a - b), long: [...window.__long] }; });
  const ms = (key) => (after[key] - before[key]) * 1000;
  push(view, "scroll 8000 px", { p95: r.frames[Math.floor(r.frames.length * 0.95)], worst: r.frames.at(-1), late: r.frames.filter((f) => f > 25).length, frames: r.frames.length, longest: Math.max(0, ...r.long), script: ms("ScriptDuration"), style: ms("RecalcStyleDuration"), layout: ms("LayoutDuration"), task: ms("TaskDuration") });
};

/** Resolves the target first, so Playwright's own role query is not measured; returns the click alone. */
const clicker = async (s, locator, { x, y, modifier } = {}) => {
  await locator.scrollIntoViewIfNeeded();
  await settle(s);
  const box = await locator.boundingBox();
  return async () => {
    if (modifier) await s.page.keyboard.down(modifier);
    await s.page.mouse.click(box.x + (x ?? box.width / 2), box.y + (y ?? box.height / 2));
    if (modifier) await s.page.keyboard.up(modifier);
  };
};
const clickStep = async (s, view, name, locator, options) => step(s, view, name, await clicker(s, locator, options));

const throttle = (s) => s.cdp.send("Emulation.setCPUThrottlingRate", { rate: cpu });
// Typing a name shows matches of collapsed groups too
const pickOption = (page) => page.keyboard.type("fuel");

const RUN = {
  async transactions() {
    const s = await open("/planning/budget/transactions?month=2026-12#recurring");
    const { page } = s;
    await page.getByRole("tab", { name: "Transactions" }).waitFor();
    await settle(s); await throttle(s);
    const v = "transactions";
    await step(s, v, "first render (tab switch)", await clicker(s, page.getByRole("tab", { name: "Transactions" })));
    if (args.shot) await page.screenshot({ path: path.join(here, `shot-${v}${flags ? "-" + flags : ""}.png`) });
    const row = page.getByRole("listitem").filter({ has: page.getByRole("button", { name: /^Details of/ }) });
    if (mobile) return s;
    await clickStep(s, v, "select a row (Ctrl + click)", row.nth(2).getByRole("textbox", { name: /^Payee of/ }), { x: 30, y: 8, modifier: "Control" });
    await clickStep(s, v, "select another row", row.nth(4).getByRole("textbox", { name: /^Payee of/ }), { x: 30, y: 8, modifier: "Control" });
    await page.getByRole("button", { name: /^(clear selection|clear)$/i }).first().click();
    const amount = row.nth(3).getByRole("textbox", { name: /^Amount of/ });
    await amount.focus();
    await step(s, v, "type in the amount field", () => page.keyboard.type("12", { delay: 60 }));
    await step(s, v, "commit an amount (Enter)", () => page.keyboard.press("Enter"));
    await clickStep(s, v, "open a category chip", chipOf(row.nth(2)), { x: 40, y: 10 });
    await step(s, v, "type in the open chip", () => pickOption(page));
    await step(s, v, "pick a category", () => page.keyboard.press("Enter"));
    await clickStep(s, v, "expand a row", row.nth(5).getByRole("button", { name: /^Details of/ }));
    await page.getByRole("group", { name: "Filters" }).getByRole("button").first().click();
    await page.getByRole("searchbox").first().focus();
    await step(s, v, "search: first letter", () => page.keyboard.type("a"));
    await step(s, v, "search: second letter", () => page.keyboard.type("l"));
    await step(s, v, "search: clear", () => page.getByRole("searchbox").first().fill(""));
    await scroll(s, v, null);
    return s;
  },
  async import() {
    const s = await open("/planning/budget/transactions?month=2026-12");
    const { page } = s;
    const v = "import";
    await page.getByRole("button", { name: "Import file" }).first().click();
    const sheet = page.getByRole("dialog");
    await sheet.locator('input[type="file"]').setInputFiles({ name: "synthetic.csv", mimeType: "text/csv", buffer: Buffer.from(csv()) });
    const next = sheet.getByRole("button", { name: /^Preview \d+ rows?$/i });
    await next.waitFor();
    for (const [suffix, name] of [[/1111$/, "Main account"], [/2222$/, "Savings"]]) {
      await sheet.getByLabel(suffix).focus();
      await page.keyboard.press("ArrowDown");
      await page.getByRole("option", { name, exact: true }).click();
    }
    await settle(s); await throttle(s);
    await step(s, v, "first render (Settings to Preview)", await clicker(s, next));
    if (args.shot) await page.screenshot({ path: path.join(here, `shot-${v}${flags ? "-" + flags : ""}.png`) });
    const row = sheet.getByRole("listitem").filter({ has: page.getByRole("checkbox") });
    await clickStep(s, v, "uncheck a row", row.nth(2).getByRole("checkbox"));
    await clickStep(s, v, "check it again", row.nth(2).getByRole("checkbox"));
    if (!mobile) {
      const amount = row.nth(3).getByRole("textbox", { name: /^Amount of/ });
      await amount.focus();
      await step(s, v, "type in the amount field", () => page.keyboard.type("12", { delay: 60 }));
      await step(s, v, "commit an amount (Enter)", () => page.keyboard.press("Enter"));
      await clickStep(s, v, "open a category chip", chipOf(row.nth(2)), { x: 40, y: 10 });
      await step(s, v, "type in the open chip", () => pickOption(page));
      await step(s, v, "pick a category", () => page.keyboard.press("Enter"));
      await step(s, v, "Tab to the next category", () => page.keyboard.press("Tab"));
      await clickStep(s, v, "expand a row", row.nth(5).getByRole("button", { name: /^Details of/ }));
    }
    await clickStep(s, v, "filter: Unselected", sheet.getByRole("tab", { name: /^(Unselected|Not selected|Unchecked|Skipped)/ }));
    await clickStep(s, v, "filter: back to All", sheet.getByRole("tab", { name: /^All/ }));
    await scroll(s, v, '[data-slot="side-panel-body"]');
    return s;
  },
  async categories() {
    const s = await open("/planning/budget/settings");
    const { page } = s;
    const v = "categories";
    await page.getByRole("tab", { name: "Categories" }).waitFor();
    await settle(s); await throttle(s);
    await step(s, v, "first render (tab switch)", await clicker(s, page.getByRole("tab", { name: "Categories" })));
    if (args.shot) await page.screenshot({ path: path.join(here, `shot-${v}${flags ? "-" + flags : ""}.png`) });
    const expand = page.getByRole("button", { name: /^Show subcategories of/ });
    await clickStep(s, v, "expand one category (10 subcategories)", page.getByRole("button", { name: "Show subcategories of Personal" }));
    while (args.all !== "0" && (await expand.count()) > 0) await expand.first().click();
    await settle(s);
    const other = page.getByRole("button", { name: "Hide subcategories of Car" });
    await clickStep(s, v, "collapse one, all others open", other);
    await clickStep(s, v, "expand one, all others open", page.getByRole("button", { name: "Show subcategories of Car" }));
    if (args.shot) await page.screenshot({ path: path.join(here, `shot-${v}-open${flags ? "-" + flags : ""}.png`) });
    await clickStep(s, v, "open a row menu", page.getByRole("button", { name: /^Actions for/ }).nth(3));
    await page.keyboard.press("Escape");
    await settle(s);
    const handles = page.getByRole("region", { name: "Expense categories" }).getByRole("button", { name: /^Move/ });
    // Pointer drag of a main category past the next (expanded) one, 30 moves
    const from = await handles.first().boundingBox();
    await page.mouse.move(from.x + 8, from.y + 8);
    await step(s, v, "drag: pick up", async () => { await page.mouse.down(); await page.mouse.move(from.x + 8, from.y + 16, { steps: 2 }); });
    await page.evaluate(() => { window.__frames = []; let last = performance.now(); const tick = (t) => { window.__frames.push(t - last); last = t; window.__raf = requestAnimationFrame(tick); }; window.__raf = requestAnimationFrame(tick); });
    await step(s, v, "drag: 30 moves over 400 px", async () => { for (let i = 1; i <= 30; i++) { await page.mouse.move(from.x + 8, from.y + 16 + i * 13); await page.waitForTimeout(16); } });
    const frames = (await page.evaluate(() => { cancelAnimationFrame(window.__raf); return window.__frames.slice(2); })).sort((a, b) => a - b);
    results[v]["drag: 30 moves over 400 px"].at(-1).worst = frames.at(-1);
    results[v]["drag: 30 moves over 400 px"].at(-1).p95 = frames[Math.floor(frames.length * 0.95)];
    await step(s, v, "drag: drop and save", () => page.mouse.up());
    await handles.first().focus();
    await step(s, v, "keyboard reorder: Space", () => page.keyboard.press("Space"));
    await step(s, v, "keyboard reorder: arrow down", () => page.keyboard.press("ArrowDown"));
    await step(s, v, "keyboard reorder: drop and save", () => page.keyboard.press("Space"));
    return s;
  },
  async rules() {
    const s = await open("/planning/budget/settings");
    const { page } = s;
    const v = "rules";
    await page.getByRole("tab", { name: "Rules" }).waitFor();
    await settle(s); await throttle(s);
    await step(s, v, "first render (tab switch)", await clicker(s, page.getByRole("tab", { name: "Rules" })));
    if (args.shot) await page.screenshot({ path: path.join(here, `shot-${v}${flags ? "-" + flags : ""}.png`) });
    const row = page.getByRole("listitem").filter({ has: page.getByRole("button", { name: /^Edit the rule for/ }) });
    const keyword = page.getByRole("textbox", { name: /^Keyword/ }).first();
    await keyword.focus(); await page.keyboard.press("End");
    await step(s, v, "type in a keyword", () => page.keyboard.type("xy", { delay: 60 }));
    await step(s, v, "commit a keyword (Enter)", () => page.keyboard.press("Enter"));
    await clickStep(s, v, "open a rule's category", chipOf(row.nth(2)), { x: 40, y: 10 });
    await step(s, v, "type in the open picker", () => pickOption(page));
    await step(s, v, "pick a category", () => page.keyboard.press("Enter"));
    await clickStep(s, v, "switch to By category", page.getByRole("tab", { name: /categor/i }).last());
    await clickStep(s, v, "switch back to List", page.getByRole("tab", { name: /list/i }));
    await clickStep(s, v, "open the edit dialog", row.nth(2).getByRole("button", { name: /^Edit the rule for/ }));
    await page.keyboard.press("Escape");
    await settle(s);
    await page.getByRole("searchbox").first().focus();
    await step(s, v, "search: first letter", () => page.keyboard.type("a"));
    await step(s, v, "search: second letter", () => page.keyboard.type("l"));
    await step(s, v, "search: clear", () => page.getByRole("searchbox").first().fill(""));
    if (args.filter) {
      await clickStep(s, v, "open the category filter", page.getByRole("button", { name: "All categories" }));
      await clickStep(s, v, "filter by one category", page.getByRole("menuitemcheckbox").nth(1));
      await clickStep(s, v, "remove that category", page.getByRole("menuitemcheckbox").nth(1));
    }
    await scroll(s, v, null);
    return s;
  },
};
// The react-select control (or, in the lazy variant, the static chip standing in for it)
function chipOf(row) {
  return row.locator("[data-lazy-chip], .react-select__control").first();
}

const t0 = Date.now();
for (const view of views) {
  for (let i = -1; i < N; i++) {
    const keep = JSON.parse(JSON.stringify(results));
    const s = await RUN[view]();
    await s.context.close();
    // The first run only warms the browser's code cache
    if (i === -1 && N > 1) { for (const k of Object.keys(results)) delete results[k]; Object.assign(results, keep); }
  }
}
const version = browser.version();
await browser.close();
server.close();

const q = (list, p) => { const s = [...list].sort((a, b) => a - b); const i = (s.length - 1) * p; return s[Math.floor(i)] + (s[Math.ceil(i)] - s[Math.floor(i)]) * (i % 1); };
const summary = {};
for (const [view, steps] of Object.entries(results)) {
  console.log(`\n## ${view} | v=${flags || "baseline"} cpu=${cpu}x rows=${rows} rules=${rules} n=${N} ${args.prof ? "profiling" : "production"} build, Chromium ${version}`);
  for (const [name, samples] of Object.entries(steps)) {
    const keys = Object.keys(samples[0]);
    const s = ((summary[view] ??= {})[name] = Object.fromEntries(keys.map((k) => { const l = samples.map((x) => x[k]); return [k, { median: +q(l, 0.5).toFixed(1), q1: +q(l, 0.25).toFixed(1), q3: +q(l, 0.75).toFixed(1), min: +Math.min(...l).toFixed(1), max: +Math.max(...l).toFixed(1) }]; })));
    console.log(name.padEnd(42), keys.map((k) => `${k}=${s[k].median}${["inp", "longest", "task"].includes(k) ? `[${s[k].q1}-${s[k].q3}]` : ""}`).join(" "));
  }
}
if (args.out) writeFileSync(args.out, JSON.stringify({ flags, cpu, rows, rules, n: N, build: args.prof ? "profiling" : "production", chromium: version, summary }, null, 1));
console.log(`\n${((Date.now() - t0) / 1000).toFixed(0)} s`);
