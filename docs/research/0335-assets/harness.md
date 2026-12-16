# Harness for #335

Put these files and `measure.mjs` in `packages/planning/perf/`. Everything runs on synthetic data, without Firebase. `index.html` only sets `window.__V` from the `v` query parameter and loads `main.tsx`; `perf.css` imports `../src/index.css`.

```bash
npm ci
npm install --no-save @tanstack/react-virtual@3.15.0 babel-plugin-react-compiler @rolldown/plugin-babel
CONFIG=packages/planning/perf/vite.perf.config.ts
OUT=dist-orig npx vite build -c $CONFIG                 # untouched code
COMPILER=1 OUT=dist-compiler npx vite build -c $CONFIG  # untouched code with React Compiler
NODE_ENV=development OUT=dist-dev npx vite build -c $CONFIG --mode development
git apply docs/research/0335-assets/prototype.patch     # adds the switches
OUT=dist npx vite build -c $CONFIG
PROFILING=1 OUT=dist-prof npx vite build -c $CONFIG     # React Profiler timings
node packages/planning/perf/measure.mjs --dist=dist-orig --cpu=4 --n=10
node packages/planning/perf/measure.mjs --cpu=4 --n=10 --v=memo,picker,tiplazy,rsearch,recur,defer
```

Switches: `memo`, `defer`, `picker`, `tiplazy` (tooltip on hover), `tipshared` (one provider), `fmt`, `cv` (content-visibility), `virt`, `rsearch` and `recur` (deferred Rules search and suggestions input), `catmemo`, `catmenu`, `filtermenu`.

## `index.html`

```html
<!doctype html>
<html lang="en"><head><meta charset="UTF-8" /><meta name="viewport" content="width=device-width, initial-scale=1.0" /><title>perf</title>
<script>window.__V=new Set((new URLSearchParams(location.search).get("v")||"").split(",").filter(Boolean));</script>
</head><body><div id="root"></div><script type="module" src="./main.tsx"></script></body></html>
```

## `vite.perf.config.ts`

```ts
import path from "path";
import { defineConfig } from "vite";
import react, { reactCompilerPreset } from "@vitejs/plugin-react";
import babel from "@rolldown/plugin-babel";
import tailwindcss from "@tailwindcss/vite";

// PROFILING=1: react-dom's profiling build (Profiler timings); otherwise the plain production build
const profiling = process.env.PROFILING === "1";
const real = path.resolve(__dirname, "../src/api/budget/endpoints.ts").replaceAll("\\", "/");
const planning = path.resolve(__dirname, "..");

export default defineConfig({
  root: planning,
  publicDir: false,
  base: "/",
  envDir: __dirname,
  define: Object.fromEntries(["API_KEY", "AUTH_DOMAIN", "PROJECT_ID", "STORAGE_BUCKET", "MESSAGING_SENDER_ID", "APP_ID", "MEASUREMENT_ID"].map((k) => [`import.meta.env.VITE_${k}`, JSON.stringify(`demo-${k}`)])),
  resolve: {
    alias: [
      { find: "@", replacement: path.resolve(planning, "src") },
      ...(profiling ? [{ find: /^react-dom\/client$/, replacement: "react-dom/profiling" }] : []),
    ],
    dedupe: ["react", "react-dom"],
  },
  build: {
    target: "chrome89",
    outDir: path.resolve(__dirname, process.env.OUT ?? (profiling ? "dist-prof" : "dist")),
    emptyOutDir: true,
    sourcemap: process.env.MAPS === "1",
    minify: process.env.NOMIN === "1" ? false : undefined,
    rollupOptions: { input: path.resolve(__dirname, "index.html") },
  },
  plugins: [
    {
      name: "fake-endpoints",
      enforce: "pre",
      async resolveId(source, importer, options) {
        if (source.endsWith("endpoints.ts?real")) return real + "?real";
        const resolved = await this.resolve(source, importer, { ...options, skipSelf: true });
        return resolved?.id.replaceAll("\\", "/") === real && !importer?.includes("?real") ? path.resolve(__dirname, "endpoints.ts") : null;
      },
    },
    tailwindcss(),
    react(),
    ...(process.env.COMPILER === "1" ? [babel({ presets: [reactCompilerPreset()] })] : []),
  ],
});
```

## `main.tsx`

```tsx
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import i18n from "i18next";
import { Fragment, Profiler, StrictMode, useEffect, useState, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { initReactI18next } from "react-i18next";
import { BrowserRouter, useLocation, useNavigate } from "react-router";
import { AuthContext } from "@flaner/shared/context/AuthContext/AuthContext.context";
import commonEn from "../../core/public/locales/en/common.json";
import uiEn from "../public/locales/en/ui.json";
import planningEn from "../public/locales/en/planning.json";
import { BudgetProvider, useBudgetSession } from "../src/context/BudgetContext";
import { BudgetSettingsView } from "../src/views/BudgetSettingsView";
import { BudgetTransactionsView } from "../src/views/BudgetTransactionsView";
import "./perf.css";

type Commit = { phase: string; actual: number; base: number; at: number };
const commits: Commit[] = [];
Object.assign(window, { __commits: commits });

void i18n.use(initReactI18next).init({ lng: "en", fallbackLng: "en", defaultNS: "common", resources: { en: { common: commonEn, ui: uiEn, planning: planningEn } }, interpolation: { escapeValue: false } });
// As core's createQueryClient: no refetch on focus
const queryClient = new QueryClient({ defaultOptions: { queries: { refetchOnWindowFocus: false, retry: false } } });
const noop = () => Promise.resolve();
const auth = {
  user: { uid: "perf-user", username: "perf", avatarUrl: "", darkMode: false, language: "en" as const, email: "perf@example.test" },
  isLoading: false, signOutUser: noop, signInWithGoogleUser: noop, signInWithEmailUser: noop, signUpWithEmailUser: noop,
  updateUser: () => undefined, unverifiedEmail: null, resendVerificationEmail: noop, confirmEmailVerification: () => Promise.resolve(true),
};

const Unlock = ({ children }: { children: ReactNode }) => {
  const { budget, setBudget } = useBudgetSession();
  const [key, setKey] = useState<CryptoKey | null>(null);
  useEffect(() => void crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]).then(setKey), []);
  useEffect(() => {
    if (key) setBudget({ uid: "perf-user", keyId: "k", userKey: key });
  }, [key, setBudget]);
  return budget ? children : null;
};

const View = () => {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  Object.assign(window, { __navigate: navigate });
  return pathname.endsWith("/settings") ? <BudgetSettingsView /> : <BudgetTransactionsView />;
};

// As core/src/bootstrap.tsx (StrictMode does nothing in a production build)
const Root = import.meta.env.DEV ? StrictMode : Fragment;

createRoot(document.getElementById("root")!).render(
  <Root>
  <AuthContext.Provider value={auth}>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <BudgetProvider>
          <Unlock>
            <main className="mx-auto w-full max-w-7xl p-6">
              <Profiler id="view" onRender={(_id, phase, actual, base, _start, at) => commits.push({ phase, actual, base, at })}>
                <View />
              </Profiler>
            </main>
          </Unlock>
        </BudgetProvider>
      </BrowserRouter>
    </QueryClientProvider>
  </AuthContext.Provider>
  </Root>,
);
```

## `endpoints.ts`

```ts
/** The real endpoints module with every call the measured views make answered from memory, after a fixed latency. */
export * from "../src/api/budget/endpoints.ts?real";
import { accounts, monthOf, profile, rules as seedRules, setMonth, tree as seedTree } from "./data";
import type * as T from "../src/api/budget/types";
import { deleteRule, editRule } from "../src/utils/categorizationRules";

const READ_MS = 30;
const WRITE_MS = 60;
const later = <V,>(ms: number, value: () => V) => new Promise<V>((resolve) => setTimeout(() => resolve(value()), ms));
// A read returns new objects, as a decrypt does; TanStack Query's structural sharing then keeps the unchanged ones
const read = <V,>(value: () => V) => later(READ_MS, () => structuredClone(value()));

let rules = seedRules;
let tree = seedTree;

const monthsBetween = (from: string, to: string) => {
  const months: string[] = [];
  for (let [y, m] = from.split("-").map(Number); `${y}-${String(m).padStart(2, "0")}` <= to; m === 12 ? ((y += 1), (m = 1)) : (m += 1)) months.push(`${y}-${String(m).padStart(2, "0")}`);
  return months;
};
export const getBudgetProfile = () => read(() => profile);
export const getBudgetAccounts = () => read(() => accounts);
export const getBudgetAccountsWithTransactions = () => read(() => accounts.map(({ id }) => id));
export const getBudgetCategories = () => read(() => tree);
export const getBudgetRules = () => read(() => rules);
export const getBudgetInvitations = () => read(() => []);
export const getBudgetRecurring = () => read(() => ({ recurring: [], dismissedKeys: {}, sources: {} }));
export const getBudgetTransactions = (_b: T.UnlockedBudget, { from, to }: { from: string; to: string }) => read(() => monthsBetween(from, to).flatMap(monthOf));
export const getAccountTransactions = (_b: T.UnlockedBudget, accountId: string, { from, to }: { from: string; to: string }) => read(() => monthsBetween(from.slice(0, 7), to.slice(0, 7)).flatMap(monthOf).filter((x) => x.accountId === accountId));
export const updateBudgetTransactions = (_b: T.UnlockedBudget, updates: T.BudgetTransactionUpdate[]) => later(WRITE_MS, () => {
  for (const { ref, patch } of updates) {
    const month = ref.date.slice(0, 7);
    setMonth(month, monthOf(month).map((x) => (x.id === ref.id ? { ...x, ...patch } : x)));
  }
  return [];
});
export const updateBudgetCategories = (_b: T.UnlockedBudget, change: T.BudgetCategoryTreeChange) => later(WRITE_MS, () => structuredClone((tree = change(tree))));
export const editBudgetRule = (_b: T.UnlockedBudget, id: string, changes: T.BudgetRuleChanges) => later(WRITE_MS, () => (rules = editRule(rules, id, changes)));
export const deleteBudgetRule = (_b: T.UnlockedBudget, id: string) => later(WRITE_MS, () => (rules = deleteRule(rules, id)));
```

## `data.ts`

```ts
import i18n from "i18next";
import planningEn from "../public/locales/en/planning.json";
import { buildDefaultCategoryTree } from "../src/utils/defaultBudgetCategories";
import type { BudgetAccount, BudgetProfile, BudgetRule, BudgetTransaction } from "../src/api/budget/types";

/** Deterministic synthetic data. Nothing here comes from a real statement. */
const params = new URLSearchParams(location.search);
export const ROWS = Number(params.get("rows") ?? 300);
export const RULES = Number(params.get("rules") ?? 300);
export const HISTORY = Number(params.get("history") ?? 150);
export const BACKGROUND = Number(params.get("background") ?? ROWS);
export const NOW_MONTH = "2026-12";

let seed = 42;
const random = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
const pick = <T,>(list: T[]): T => list[Math.floor(random() * list.length)];

const A = ["Alfa", "Beta", "Gamma", "Delta", "Epsilon", "Zeta", "Eta", "Theta", "Jota", "Kappa", "Lambda", "Omega"];
const B = ["Market", "Bakery", "Pharmacy", "Cinema", "Station", "Books", "Garden", "Motors", "Clinic", "Studio"];
const C = ["Krakow", "Gdansk", "Lublin", "Poznan", "Opole"];
/** 600 distinct counterparties; some are longer than the 190 px column, so their tooltip applies. */
export const payeeAt = (n: number) => `${A[n % 12]} ${B[Math.floor(n / 12) % 10]} ${C[Math.floor(n / 120) % 5]}${n % 4 === 0 ? " Branch Office North" : ""}`;

let ids = 0;
const t = i18n.createInstance();
void t.init({ lng: "en", resources: { en: { planning: planningEn } }, defaultNS: "planning", initAsync: false });
export const tree = buildDefaultCategoryTree(t.getFixedT("en", "planning"), () => `cat-${ids++}`);
const expenseIds = tree.expense.flatMap((c) => c.subcategories.map((s) => s.id));
const incomeIds = tree.income.map((c) => c.id);

const uid = "perf-user";
const account = (id: string, name: string): BudgetAccount => ({ id, name, defaultCurrency: "PLN", hidden: false, shared: false, ownerId: uid, members: [], createdAt: 1 });
export const accounts = [account("acc-1", "Main account"), account("acc-2", "Savings")];
export const profile: BudgetProfile = { mainCurrency: "PLN", mainAccountId: "acc-1", fileAccountMappings: {} };

export const rules: BudgetRule[] = Array.from({ length: RULES }, (_, n) => {
  const type = n % 10 === 9 ? ("income" as const) : ("expense" as const);
  const byAccount = n % 5 === 0;
  return {
    type,
    ...(byAccount ? { account: String(10 ** 15 + n), payee: payeeAt(n) } : {}),
    payeeKeywords: byAccount ? [] : [payeeAt(n).toLowerCase()],
    descriptionKeywords: n % 3 === 0 ? ["card purchase"] : [],
    categoryId: type === "income" ? incomeIds[n % incomeIds.length] : expenseIds[n % expenseIds.length],
  };
});

const transaction = (month: string, n: number, count: number): BudgetTransaction => {
  const type = n % 12 === 0 ? ("income" as const) : ("expense" as const);
  const amount = 500 + Math.floor(random() * 40000);
  return {
    id: `${month}-${n}`,
    accountId: n % 3 === 0 ? "acc-2" : "acc-1",
    date: `${month}-${String(1 + Math.floor((n * 28) / count)).padStart(2, "0")}`,
    type, amount, currency: "PLN", amountMain: amount, rate: 1, rateDate: `${month}-01`, rateOverridden: false,
    payee: payeeAt(Math.floor(random() * 600)),
    description: n % 3 === 0 ? "Monthly payment for services, invoice 12/2026" : "Card purchase",
    categoryId: n % 15 === 7 ? null : type === "income" ? pick(incomeIds) : pick(expenseIds),
    confirmed: n % 4 !== 0,
    excluded: n % 40 === 1,
    ...(n % 25 === 3 ? { splitOffs: [{ id: `s-${n}`, amount: 100, categoryId: expenseIds[0], note: "part", excluded: false }] } : {}),
  };
};
const cache = new Map<string, BudgetTransaction[]>();
export const monthOf = (month: string) => {
  let rows = cache.get(month);
  if (!rows) {
    const count = month === NOW_MONTH ? BACKGROUND : HISTORY;
    cache.set(month, (rows = month > NOW_MONTH || month < "2026-01" ? [] : Array.from({ length: count }, (_, n) => transaction(month, n, count))));
  }
  return rows;
};
export const setMonth = (month: string, rows: BudgetTransaction[]) => cache.set(month, rows);
```
