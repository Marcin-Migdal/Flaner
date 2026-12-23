// PROTOTYPE - grid rules from #390, no React here.
export type Grid = "phone" | "desktop";
export type Size = "S" | "M" | "L";
export type Item = { i: string; x: number; y: number; w: number; h: number };
export type Dash = { phone: Item[]; desktop: Item[]; actions: string[] };

export const COLS = { phone: 2, desktop: 6 };
export const GAP = { phone: 12, desktop: 16 };
export const ROW = 80;
/** How many empty rows below the last widget a widget may be dragged into. */
export const EXTRA_ROWS = 2;
export const SIZE_NAME: Record<Size, string> = { S: "Mały", M: "Średni", L: "Duży" };

/** Columns alone pick the variant; any height from MIN_H to MAX_H is allowed in every variant. */
export const MIN_H = 2;
export const MAX_H = { phone: 6, desktop: 8 };
/** The phone has two widths, so two variants; full width shows the large content, as much as fits. */
export const WIDTHS: Record<Grid, [Size, number][]> = {
  desktop: [["S", 2], ["M", 3], ["L", 4]],
  phone: [["S", 1], ["L", 2]],
};

export const WIDGETS: Record<string, { name: string; big: string; lines: string[]}> = {
  waiting: { name: "Czeka na Ciebie", big: "4 sprawy", lines: ["Ania zaprasza Cię do grupy", "Głosowanie: Weekend w górach nad Dunajcem", "Potwierdź spłatę 40 zł", "Zaproszenie do znajomych: Kuba", "Prośba o dołączenie: Planszówki", "Wybierz termin: Urodziny Oli"] },
  calendar: { name: "Kalendarz", big: "Kolacja, za 3 dni", lines: ["Kolacja · 26 gru", "Sylwester u Kasi · 31 gru", "Narty · 9–12 sty", "Koncert · 20 sty", "W głosowaniu: Majówka", "W głosowaniu: Planszówki"] },
  splits: { name: "Splity", big: "Dostaniesz 120 zł", lines: ["Mieszkanie · +180 zł", "Góry 2026 · −60 zł", "Ania: Ty płacisz 40 zł", "Kuba: płaci Ci 90 zł", "Ola: płaci Ci 90 zł"] },
  spooler: { name: "Spooler", big: "2 na wyczerpaniu", lines: ["PLA czarny · 60 g", "PETG biały · 110 g", "PLA czerwony · 420 g", "TPU · 700 g"] },
  summary: { name: "Budżet: podsumowanie", big: "+1 240 zł", lines: ["Przychody · 6 200 zł", "Wydatki · 4 960 zł", "Do 23 listopada: −8%", "Jedzenie · 1 100 zł", "Transport · 430 zł", "Dom · 2 300 zł"] },
  transactions: { name: "Budżet: transakcje", big: "3 do sprawdzenia", lines: ["22 gru · Sklep · −84,20 zł", "22 gru · Paliwo · −210 zł", "21 gru · Kino · −62 zł", "20 gru · Przelew · +300 zł", "19 gru · Apteka · −35 zł", "19 gru · Sklep · −51 zł", "18 gru · Prąd · −190 zł"] },
  planner: { name: "Budżet: planer", big: "Zostało 640 zł", lines: ["Jedzenie · 82%", "Transport · 61%", "Rozrywka · 40%", "Czynsz · 28 gru · 1 900 zł", "Internet · 30 gru · 60 zł"] },
};

export const ACTIONS: Record<string, { name: string; missing?: string }> = {
  expense: { name: "Dodaj wydatek" }, event: { name: "Dodaj wydarzenie" }, transaction: { name: "Dodaj transakcję" },
  settle: { name: "Rozlicz się" }, print: { name: "Zapisz wydruk" }, spool: { name: "Dodaj szpulę", missing: "Najpierw utwórz szablon szpuli" },
};

const it = (i: string, x: number, y: number, w: number, h: number): Item => ({ i, x, y, w, h });
const ACT = ["expense", "event", "transaction"];
export const SCENARIOS: Record<string, Dash> = {
  "Pełny (7)": {
    actions: ACT,
    desktop: [it("waiting", 0, 0, 4, 4), it("calendar", 4, 0, 2, 2), it("splits", 4, 2, 2, 2), it("spooler", 0, 4, 3, 3), it("summary", 3, 4, 3, 3), it("transactions", 0, 7, 4, 4), it("planner", 4, 7, 2, 3)],
    phone: [it("waiting", 0, 0, 2, 3), it("calendar", 0, 3, 1, 2), it("splits", 1, 3, 1, 2), it("spooler", 0, 5, 2, 3), it("summary", 0, 8, 1, 2), it("planner", 1, 8, 1, 2), it("transactions", 0, 10, 2, 5)],
  },
  "Trzy, z dziurami": {
    actions: ACT,
    desktop: [it("waiting", 0, 0, 3, 3), it("calendar", 4, 1, 2, 2), it("splits", 1, 4, 2, 2)],
    phone: [it("waiting", 0, 0, 2, 3), it("calendar", 1, 4, 1, 2), it("splits", 0, 7, 1, 2)],
  },
  "Wszystkie akcje": { actions: Object.keys(ACTIONS), desktop: [it("waiting", 0, 0, 4, 4)], phone: [it("waiting", 0, 0, 2, 3)] },
  Pusty: { actions: [], desktop: [], phone: [] },
};

export const variantOf = (g: Grid, w: number): Size => [...WIDTHS[g]].reverse().find(([, c]) => w >= c)?.[0] ?? "S";
export const bottom = (l: readonly Item[]) => l.reduce((m, a) => Math.max(m, a.y + a.h), 0);
export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

/** Nearest allowed size. */
export function snapSize(g: Grid, w: number, h: number, maxW: number) {
  const widths = WIDTHS[g].map(([, c]) => c).filter((c) => c <= maxW);
  return { w: clamp(w, widths[0], widths[widths.length - 1]), h: clamp(h, MIN_H, MAX_H[g]) };
}

const hit = (a: Item, b: Item) => a.i !== b.i && a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/**
 * Always computed from the layout the gesture started with, so a pushed widget returns when the moved one goes on.
 * swap: a pushed widget first tries the place the moved widget left.
 */
export function resolve(g: Grid, base: readonly Item[], active: Item, swap: boolean): Item[] {
  const from = base.find((b) => b.i === active.i);
  const rest = base.filter((b) => b.i !== active.i).sort((a, b) => a.y - b.y || a.x - b.x);
  const placed: Item[] = [active];
  const queue = [...rest];
  while (queue.length) {
    let cur = { ...queue.shift()! };
    if (swap && from && hit(cur, active)) {
      const there = { ...cur, x: Math.min(from.x, COLS[g] - cur.w), y: from.y };
      if (![active, ...placed, ...queue].some((o) => hit(there, o))) { placed.push(there); continue; }
    }
    for (let c = placed.find((p) => hit(p, cur)); c; c = placed.find((p) => hit(p, cur))) cur = { ...cur, y: c.y + c.h };
    placed.push(cur);
  }
  return base.map((b) => placed.find((p) => p.i === b.i)!);
}
