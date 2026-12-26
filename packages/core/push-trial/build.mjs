// PROTOTYPE (#456), never merge.
import { build } from "esbuild";
const e = process.env;
if (!e.VITE_API_KEY) throw new Error("VITE_* env vars are missing");
await build({
  entryPoints: [new URL("app.js", import.meta.url).pathname.replace(/^\/([A-Z]:)/, "$1")],
  outfile: new URL("../public/push-trial/app.js", import.meta.url).pathname.replace(/^\/([A-Z]:)/, "$1"),
  bundle: true, minify: true, format: "esm", target: "chrome89",
  define: { __FIREBASE_CONFIG__: JSON.stringify({ apiKey: e.VITE_API_KEY, projectId: e.VITE_PROJECT_ID, messagingSenderId: e.VITE_MESSAGING_SENDER_ID, appId: e.VITE_APP_ID }) },
});
