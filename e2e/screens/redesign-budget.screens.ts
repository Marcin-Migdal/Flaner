import { test, type Page } from "@playwright/test";
import path from "node:path";
import { signIn } from "../support/helpers/auth";
import {
  pinPublicKeys,
  seedBudget,
  seedBudgetInvitation,
  seedSharedAccount,
  seedTransactions,
} from "../support/helpers/budget";
import {
  createUser,
  seedFriendship,
  seedGroup,
  seedGroupMember,
} from "../support/helpers/emulator";
import { BudgetGatePage } from "../support/pages/BudgetGate.page";
import { BudgetPlannerPage } from "../support/pages/BudgetPlanner.page";
import { BudgetSettingsPage } from "../support/pages/BudgetSettings.page";
import { BudgetTransactionsPage } from "../support/pages/BudgetTransactions.page";

// Budget dialogs and views, plus the event and group-invite dialogs, with the shared redesign rules (#364) applied
// as injected CSS / DOM text, to show the target look before it is built: npm run design:screens -- redesign-budget
const OUT = path.join(__dirname, "..", "..", ".design-system", "screens");
const PASS = "purple tractor sings loudly";
const CSS = `
[data-slot=dialog-content],[data-slot=sheet-content],[data-slot=alert-dialog-content]{background:var(--background)!important}
[data-slot=dialog-footer],[data-slot=alert-dialog-footer]{background:transparent!important}
[data-slot=input],textarea,[data-slot=checkbox]:not([data-state=checked]),[class*="-control"],[data-slot=popover-trigger].w-full{background-color:var(--card)!important}
[data-slot=tabs-list]{background:var(--surface-strong)!important}
[data-slot=tabs-list] [data-state=active]{background:var(--card)!important}
:is([data-slot=dialog-content],[data-slot=sheet-content]) :is([class^="bg-muted"],[class*=" bg-muted"],[class^="bg-surface"],[class*=" bg-surface"],[class^="bg-accent"],[class*=" bg-accent"],[class^="bg-secondary"],[class*=" bg-secondary"]):not([data-slot=tabs-list],[data-slot=avatar-fallback],[data-slot=badge],button){background-color:var(--card)!important;border:1px solid var(--border)}
[data-slot=dialog-content] .border-border.rounded-lg:not(button){background-color:var(--card)!important}
[data-slot=avatar-fallback]{background:linear-gradient(to top right,var(--brand),var(--brand-dark))!important;color:var(--brand-foreground)!important;font-weight:700!important}
[data-slot=dialog-header]{border-bottom:1px solid var(--border)!important;padding-bottom:12px!important}
[data-slot=field] > div > button:first-child{border-right-color:transparent!important}
[data-slot=button][data-variant=default],[data-slot=button][class*=" bg-primary"],button[class*=" bg-primary"]{background:var(--brand)!important;color:var(--brand-foreground)!important}
@media (max-width:639px){
 [data-slot=dialog-content],[data-slot=alert-dialog-content]{inset:auto 0 0 0!important;margin:0!important;width:100%!important;max-width:100%!important;max-height:calc(100dvh - 40px)!important;border-radius:24px 24px 0 0!important;animation:none!important}
 [data-slot=dialog-footer],[data-slot=alert-dialog-footer]{flex-direction:row!important;justify-content:flex-end!important;background:transparent!important}
}`;
test.use({ deviceScaleFactor: 2 });

test("budget dialogs", async ({ page }) => {
  test.setTimeout(580_000);
  const [user, anna, jan] = await Promise.all(
    ["marta", "anna.nowak", "jan.kowalski"].map((username) =>
      createUser({ username, darkMode: false, language: "pl" }),
    ),
  );
  const annaBudget = await seedBudget(anna, {
    passphrase: PASS,
    accountName: "Anna",
    publicKeyPins: {},
  });
  const janBudget = await seedBudget(jan, {
    passphrase: PASS,
    accountName: "Jan",
    publicKeyPins: {},
  });
  await Promise.all([
    seedFriendship(user, anna, Date.now()),
    seedFriendship(user, jan, Date.now()),
  ]);
  const budget = await seedBudget(user, {
    passphrase: PASS,
    accountName: "Moje konto",
    publicKeyPins: await pinPublicKeys([annaBudget, janBudget]),
  });
  await seedSharedAccount(budget, [annaBudget], { name: "Wspólne mieszkanie" });
  await seedBudgetInvitation(
    janBudget,
    await seedSharedAccount(janBudget, [], { name: "Wakacje 2027" }),
    budget,
  );
  await seedTransactions(budget.account, [
    {
      date: new Date().toLocaleDateString("sv-SE"),
      payee: "Biedronka",
      amount: 4990,
      categories: { [user.uid]: budget.categories.expense[0].id },
    },
  ]);
  await page.setViewportSize({ width: 390, height: 844 });
  await signIn(page, user);
  const trip = await seedGroup(user, {
    type: "private",
    requiresApproval: true,
    name: "Wyjazd w Bieszczady",
    description: "Planujemy majówkę.",
  });
  await seedGroupMember(trip, anna, "admin");
  await page.goto("/planning/budget/settings");
  const main = page.getByRole("main");
  await main.getByRole("button", { name: /^odblokuj$/i }).waitFor();
  await page.addStyleTag({ content: CSS });
  await page.waitForTimeout(700);
  await page.screenshot({ path: path.join(OUT, "bd-gate-light-mobile.png") });
  await new BudgetGatePage(page).unlock(PASS);
  const settings = new BudgetSettingsPage(page);
  await settings.lockButton.waitFor();
  const button = (name: RegExp) =>
    main
      .getByRole("button", { name })
      .filter({ visible: true })
      .first()
      .click({ timeout: 8000 });
  const T = new BudgetTransactionsPage(page);
  const P = new BudgetPlannerPage(page);
  const list: [string, string, (p: Page) => Promise<unknown>][] = [
    ["v-summary", "summary", async (p) => p.waitForTimeout(800)],
    ["v-transactions", "transactions", async (p) => p.waitForTimeout(800)],
    ["v-settings", "settings", async (p) => p.waitForTimeout(800)],
    ["account", "settings", () => button(/^dodaj konto$/i)],
    ["passphrase", "settings", () => button(/^zmień hasło$/i)],
    [
      "recovery",
      "settings",
      () => button(/^(nowy klucz odzyskiwania|wygeneruj)$/i),
    ],
    ["reset", "settings", () => settings.openReset()],
    [
      "delete",
      "settings",
      () => settings.accountAction("Wspólne mieszkanie", /^usuń$/i),
    ],
    ["members", "settings", () => settings.openMembers("Wspólne mieszkanie")],
    [
      "invite",
      "settings",
      async () => {
        const m = await settings.openMembers("Wspólne mieszkanie");
        await m.getByRole("button", { name: /^zaproś znajomego$/i }).click();
        await settings.inviteDialog("Wspólne mieszkanie").waitFor();
      },
    ],
    ["invitation", "settings", () => settings.reviewInvitationButton.click()],
    ["category", "settings#categories", () => button(/dodaj kategorię/i)],
    [
      "add",
      "transactions",
      async () => {
        await T.addTransactionButton.click();
        await T.addDialog.waitFor();
      },
    ],
    ["filters", "transactions", () => button(/^filtry/i)],
    [
      "limit",
      "planner",
      async () => {
        if (await P.startCard.isVisible()) await P.startWithoutCopy();
        await P.addLimitButton.click({ timeout: 8000 });
      },
    ],
  ];
  for (const [size, viewport] of [
    ["mobile", { width: 390, height: 844 }],
    ["desktop", { width: 1440, height: 900 }],
  ] as const) {
    await page.setViewportSize(viewport);
    try {
      await page.goto("/planning/scheduling");
      await page.waitForTimeout(2500);
      await page.addStyleTag({ content: CSS });
      await main
        .getByRole("button", {
          name: /dodaj wydarzenie|nowe wydarzenie|^dodaj$/i,
        })
        .filter({ visible: true })
        .first()
        .click({ timeout: 8000 });
      const dlg = page.getByRole("dialog");
      await dlg.waitFor();
      await dlg.evaluate((d) => {
        const byText = (t: string) =>
          [...d.querySelectorAll("label, h2, button")].find(
            (e) => e.textContent?.trim() === t,
          );
        const field = (t: string) =>
          byText(t)?.closest("[data-slot=field]") ?? byText(t)?.parentElement;
        const end = field("Czas na wybór dat"),
          desc = field("Opis (opcjonalnie)");
        if (
          end &&
          desc &&
          desc.compareDocumentPosition(end) & Node.DOCUMENT_POSITION_FOLLOWING
        )
          desc.before(end);
        const lab = byText("Czas na wybór dat");
        if (lab) lab.textContent = "Głosowanie do";
        const h = d.querySelector("h2");
        if (h) h.textContent = "Utwórz wydarzenie";
        const b = [...d.querySelectorAll("button")].find(
          (e) => e.textContent?.trim() === "Dodaj",
        );
        if (b?.lastChild) b.lastChild.textContent = "Utwórz wydarzenie";
      });
      await page.waitForTimeout(600);
      await page.screenshot({
        path: path.join(OUT, `bd-event-light-${size}.png`),
      });
    } catch (e) {
      console.log("SKIPPED event", size, String(e).slice(0, 300));
    }
    await page.goto(`/community/groups/${trip.id}`);
    await main.getByText("anna.nowak").first().waitFor();
    await page.addStyleTag({ content: CSS });
    await button(/^zaproś$/i);
    await page.getByRole("dialog").getByRole("textbox").first().fill("a");
    await page.waitForTimeout(1200);
    await page
      .getByRole("dialog")
      .getByRole("heading")
      .first()
      .evaluate((h) => {
        h.textContent = "Zaproś do grupy";
      });
    await page.screenshot({
      path: path.join(OUT, `bd-ginvite-light-${size}.png`),
    });
    for (const [name, view, open] of list) {
      if (
        size === "desktop" &&
        [
          "filters",
          "delete",
          "invite",
          "invitation",
          "reset",
          "recovery",
        ].includes(name)
      )
        continue;
      try {
        await page.goto("about:blank");
        await page.goto(`/planning/budget/${view}`);
        await page.waitForTimeout(1800);
        await page.addStyleTag({ content: CSS });
        await open(page);
        await page.waitForTimeout(900);
        await page.screenshot({
          path: path.join(OUT, `bd-${name}-light-${size}.png`),
        });
      } catch (e) {
        console.log("SKIPPED", name, size, String(e).slice(0, 300));
      }
    }
  }
});
