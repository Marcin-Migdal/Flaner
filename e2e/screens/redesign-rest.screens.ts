import { test, type Locator, type Page } from "@playwright/test";
import path from "node:path";
import { signIn } from "../support/helpers/auth";
import {
  createUser,
  seedDocument,
  seedEvent,
  seedFriendRequest,
  seedFriendship,
  seedGroup,
  seedGroupInvitation,
  seedGroupMember,
  seedNotification,
  seedSplitGroup,
  seedSpool,
  seedTemplate,
} from "../support/helpers/emulator";

// Current state of the views and large sheets / dialogs left after the redesign pilot — light/dark × phone/desktop.

const OUT = path.join(__dirname, "..", "..", ".design-system", "screens");
const PHONE = { width: 390, height: 844 };
const DESKTOP = { width: 1440, height: 900 };

test.use({ deviceScaleFactor: 2 });

for (const theme of ["light", "dark"] as const) {
  test(`redesign rest — ${theme}`, async ({ page }) => {
    test.setTimeout(600_000);

    /** Both viewports; `open` runs at each size (sheets and dialogs differ per size). A failed step is reported, not fatal. */
    const shoot = async (
      view: string,
      url: string,
      ready: (page: Page) => Locator,
      open?: (page: Page) => Promise<void>,
    ) => {
      for (const [name, size] of [
        ["mobile", PHONE],
        ["desktop", DESKTOP],
      ] as const) {
        try {
          await page.setViewportSize(size);
          await page.goto("about:blank");
          await page.goto(url);
          await ready(page).first().waitFor({ timeout: 20_000 });
          if (open) await open(page);
          await page.waitForTimeout(700);
          await page.screenshot({
            path: path.join(OUT, `${view}-${theme}-${name}.png`),
            fullPage: !open,
          });
        } catch (error) {
          console.log(
            `SKIPPED ${view}-${theme}-${name}: ${String(error).split("\n").slice(0, 3).join(" ")}`,
          );
        }
      }
    };
    const click =
      (name: RegExp, nth = 0) =>
      (p: Page) =>
        p
          .getByRole("button", { name })
          .filter({ visible: true })
          .nth(nth)
          .click({ timeout: 8_000 });

    if (theme === "dark") await page.emulateMedia({ colorScheme: "dark" });
    await page.addInitScript(
      (isDark) => isDark && localStorage.setItem("theme", "dark"),
      theme === "dark",
    );
    await shoot("login", "/login", (p) =>
      p.getByRole("heading", { level: 1, name: /^(sign in|zaloguj się)$/i }),
    );

    const user = await createUser({
      username: "marta",
      darkMode: theme === "dark",
      language: "pl",
    });
    const [anna, jan, ola, piotr, kasia, tomek] = await Promise.all(
      [
        "anna.nowak",
        "jan.kowalski",
        "ola",
        "piotr.wisniewski",
        "kasia_m",
        "tomek.zielinski",
      ].map((username) => createUser({ username })),
    );
    const day = 86_400_000;
    await Promise.all(
      [anna, jan, ola].map((friend, i) =>
        seedFriendship(user, friend, Date.now() - (i + 2) * 11 * day),
      ),
    );
    await Promise.all([
      seedFriendRequest(user, piotr),
      seedFriendRequest(kasia, user),
      seedFriendRequest(tomek, user),
    ]);

    const trip = await seedGroup(user, {
      type: "private",
      requiresApproval: true,
      name: "Wyjazd w Bieszczady",
      description: "Planujemy majówkę: trasy, noclegi i wspólne koszty.",
    });
    await Promise.all([
      seedGroupMember(trip, anna, "admin"),
      seedGroupMember(trip, ola, "moderator"),
      seedGroupMember(trip, jan),
    ]);
    const games = await seedGroup(anna, {
      type: "public",
      requiresApproval: false,
      name: "Planszówki",
      description: "Co drugi piątek.",
    });
    await seedGroupMember(games, user);
    const flat = await seedGroup(ola, {
      type: "private",
      requiresApproval: true,
      name: "Mieszkanie na Długiej",
    });
    await seedGroupMember(flat, user, "admin");
    await seedGroupInvitation(
      await seedGroup(jan, {
        type: "private",
        requiresApproval: true,
        name: "Biegacze",
      }),
      user,
      jan,
    );
    await seedGroupInvitation(
      await seedGroup(kasia, {
        type: "public",
        requiresApproval: true,
        name: "Klub książki",
      }),
      user,
      kasia,
    );

    await seedNotification(user, "friend_request_a", {
      type: "friend_request",
      sender: kasia,
    });
    await seedNotification(user, "group_invitation_b", {
      type: "group_invitation",
      sender: jan,
      groupId: trip.id,
      groupName: "Biegacze",
    });
    await seedNotification(user, "event_invitation_c", {
      type: "event_invitation",
      sender: anna,
    });
    await seedNotification(user, "friend_request_accepted_d", {
      type: "friend_request_accepted",
      sender: ola,
      read: true,
    });

    const slot = (
      from: number,
      to: number,
      color: "blue" | "violet" | "teal" | "pink",
    ) => ({
      start: new Date(Date.UTC(2026, 11, from, 11)).toISOString(),
      end: new Date(Date.UTC(2026, 11, to, 11)).toISOString(),
      color,
    });
    const slots = [
      slot(18, 20, "blue"),
      slot(21, 22, "violet"),
      slot(26, 28, "teal"),
      slot(29, 30, "pink"),
    ];
    const key = (i: number) => `${slots[i].start}_${slots[i].end}`;
    const event = await seedEvent(user, {
      name: "Weekend w górach",
      participants: [user, anna, jan, ola, kasia],
      proposedDates: slots,
      votes: {
        [user.uid]: { [key(0)]: "yes", [key(1)]: "maybe" },
        [anna.uid]: {
          [key(0)]: "yes",
          [key(1)]: "no",
          [key(2)]: "yes",
          [key(3)]: "maybe",
        },
        [jan.uid]: {
          [key(0)]: "yes",
          [key(1)]: "yes",
          [key(2)]: "no",
          [key(3)]: "no",
        },
        [ola.uid]: {
          [key(0)]: "maybe",
          [key(1)]: "no",
          [key(2)]: "yes",
          [key(3)]: "yes",
        },
      },
    });

    const thirds = (amount: number) =>
      [user, anna, jan].map(({ uid }) => ({ userId: uid, amount: amount / 3 }));
    const split = await seedSplitGroup([user, anna, jan], {
      name: "Weekend w górach",
      defaultCurrency: "PLN",
      expenses: [
        {
          title: "Nocleg w schronisku",
          category: "housing",
          amount: 63000,
          currency: "PLN",
          date: "2026-12-12",
          paidBy: user.uid,
          splits: thirds(63000),
        },
        {
          title: "Paliwo",
          category: "transport",
          amount: 24000,
          currency: "PLN",
          date: "2026-12-12",
          paidBy: anna.uid,
          splits: thirds(24000),
        },
        {
          title: "Zakupy na kolację",
          category: "food",
          amount: 18600,
          currency: "PLN",
          date: "2026-12-13",
          paidBy: jan.uid,
          splits: thirds(18600),
        },
        {
          title: "Wypożyczenie nart",
          category: "entertainment",
          amount: 33000,
          currency: "PLN",
          date: "2026-12-14",
          paidBy: user.uid,
          splits: thirds(33000),
        },
      ],
      settlements: [
        {
          payerId: anna.uid,
          receiverId: user.uid,
          amount: 5000,
          currency: "PLN",
          date: "2026-12-15",
          status: "pending",
        },
      ],
    });
    await seedSplitGroup([anna, user, ola], {
      name: "Mieszkanie na Długiej",
      defaultCurrency: "PLN",
      expenses: [
        {
          title: "Internet",
          category: "housing",
          amount: 9000,
          currency: "PLN",
          date: "2026-12-01",
          paidBy: anna.uid,
          splits: [anna, user, ola].map(({ uid }) => ({
            userId: uid,
            amount: 3000,
          })),
        },
      ],
      settlements: [],
    });

    const charcoal = await seedTemplate(user, {
      type: "Matte",
      colorName: "Charcoal",
      colorHex: "#36393d",
    });
    await seedTemplate(user, {
      material: "PETG",
      colorName: "Orange",
      colorHex: "#f57c1f",
    });
    const spool = await seedSpool(user, {
      name: "Bambu PLA Matte Charcoal",
      currentWeight: 742,
      template: charcoal,
    });
    const used = await seedSpool(user, {
      name: "Stara szara",
      currentWeight: 0,
      template: charcoal,
    });
    await seedDocument(`spools/${used.id}`, {
      ...used,
      isFinished: true,
      finishedAt: Date.now(),
    });

    await signIn(page, user);
    await page.getByRole("heading", { name: "Witaj w Flaner" }).waitFor();

    const main = (text: string | RegExp) => (p: Page) =>
      p.getByRole("main").getByText(text).filter({ visible: true });
    await shoot("notifications", "/", main("Witaj w Flaner"), async (p) => {
      if ((p.viewportSize()?.width ?? 0) < 768)
        await click(/przełącz panel boczny/i)(p);
      await p.waitForTimeout(400);
      await click(/^powiadomienia/i)(p);
    });
    await shoot("friends", "/community/friends", main("anna.nowak"));
    await shoot(
      "friends-search",
      "/community/friends",
      main("anna.nowak"),
      async (p) => {
        await p.getByRole("tab", { name: "Szukaj znajomych" }).click();
        await p.getByPlaceholder("Wpisz nazwę użytkownika...").fill("a");
        await p.waitForTimeout(900);
      },
    );
    await shoot(
      "friends-invitations",
      "/community/friends",
      main("anna.nowak"),
      click(/^zaproszenia/i),
    );
    await shoot("groups", "/community/groups", main("Planszówki"));
    await shoot(
      "groups-create",
      "/community/groups",
      main("Planszówki"),
      click(/utwórz grupę/i),
    );
    await shoot(
      "groups-invitations",
      "/community/groups",
      main("Planszówki"),
      click(/zaproszenia do grup/i),
    );
    await shoot(
      "group-manage",
      `/community/groups/${trip.id}`,
      main("anna.nowak"),
      click(/^zarządzaj$/i),
    );
    await shoot(
      "group-invite",
      `/community/groups/${trip.id}`,
      main("anna.nowak"),
      async (p) => {
        await click(/^zaproś$/i)(p);
        await p.getByRole("dialog").getByRole("textbox").first().fill("a");
        await p.waitForTimeout(900);
      },
    );
    const scheduling = `/planning/scheduling#${event.id}`;
    await shoot("calendar", scheduling, main("Weekend w górach"));
    await shoot(
      "calendar-grid",
      scheduling,
      main("Weekend w górach"),
      async (p) => {
        await p
          .getByRole("tab", { name: "Dostępność" })
          .or(p.getByRole("button", { name: "Dostępność" }))
          .first()
          .click({ timeout: 8_000 });
      },
    );
    await shoot(
      "calendar-ranking",
      scheduling,
      main("Weekend w górach"),
      click(/ranking/i),
    );
    await shoot(
      "calendar-create",
      scheduling,
      main("Weekend w górach"),
      click(/dodaj wydarzenie|^dodaj$/i),
    );
    await shoot(
      "calendar-edit",
      scheduling,
      main("Weekend w górach"),
      async (p) => {
        await click(/więcej akcji/i)(p);
        await p.getByRole("menuitem", { name: /^edytuj$/i }).click();
      },
    );
    await shoot("calendar-people", scheduling, main("Weekend w górach"), click(/osoby i głosy|osób|osoby/i));
    const splits = `/planning/splits#${split.id}`;
    await shoot(
      "splits-list",
      "/planning/splits",
      main("Mieszkanie na Długiej"),
    );
    await shoot("splits", splits, main("Nocleg w schronisku"));
    await shoot("splits-balances", splits, main("Nocleg w schronisku"), (p) =>
      p.getByRole("tab", { name: "Salda" }).click(),
    );
    await shoot(
      "splits-expense",
      splits,
      main("Nocleg w schronisku"),
      click(/dodaj wydatek/i),
    );
    await shoot(
      "splits-settle",
      splits,
      main("Nocleg w schronisku"),
      click(/rozlicz się/i),
    );
    await shoot("spooler-finished", "/tools/spooler", main(spool.name));
    await shoot("spooler-templates", "/tools/spooler", main(spool.name), (p) =>
      p.getByRole("tab", { name: /szablony/i }).click(),
    );
    await shoot(
      "spooler-template-form",
      "/tools/spooler",
      main(spool.name),
      async (p) => {
        await p.getByRole("tab", { name: /szablony/i }).click();
        await click(/dodaj szablon/i)(p);
      },
    );
    await shoot(
      "spooler-form",
      "/tools/spooler",
      main(spool.name),
      click(/dodaj szpulę/i),
    );
    await shoot("settings", "/settings", (p) =>
      p.getByRole("heading", { name: "Ustawienia" }),
    );
  });
}
