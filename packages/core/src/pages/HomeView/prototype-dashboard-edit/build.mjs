// PROTOTYPE build: bundles everything into one HTML file that opens on any phone.
import { build } from "esbuild";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { createServer } from "node:http";
import { networkInterfaces } from "node:os";

async function page() {
  const out = await build({
    entryPoints: ["main.tsx"], bundle: true, minify: true, write: false, format: "iife",
    target: ["chrome100", "safari15"], jsx: "automatic", define: { "process.env.NODE_ENV": '"production"' },
  });
  const js = out.outputFiles[0].text.replaceAll("</script", "<\\/script");
  return readFileSync("template.html", "utf8")
    .replace("/*CSS*/", () => readFileSync("style.css", "utf8"))
    .replace("/*JS*/", () => js);
}

mkdirSync("dist", { recursive: true });
writeFileSync("dist/index.html", await page());
console.log("dist/index.html written");

if (process.argv.includes("--serve")) {
  const port = Number(process.env.PORT ?? 4391);
  createServer(async (_req, res) => {
    res.setHeader("content-type", "text/html; charset=utf-8");
    try { res.end(await page()); } catch (e) { res.statusCode = 500; res.end(String(e)); }
  }).listen(port, () => {
    console.log(`http://localhost:${port}`);
    for (const list of Object.values(networkInterfaces()))
      for (const n of list ?? []) if (n.family === "IPv4" && !n.internal) console.log(`http://${n.address}:${port}`);
  });
}
