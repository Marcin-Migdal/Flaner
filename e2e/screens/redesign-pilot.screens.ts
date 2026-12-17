import { expect, test, type Page } from "@playwright/test";
import path from "node:path";
import { signIn } from "../support/helpers/auth";
import {
  createUser,
  seedFriendRequest,
  seedFriendship,
  seedGroup,
  seedGroupMember,
  seedSpool,
  seedTemplate,
} from "../support/helpers/emulator";
import { ToolsPage } from "../support/pages/Tools.page";

// Current state of the redesign pilot views (Home + navigation, group details, Spooler) — light/dark × phone/desktop.

const OUT = path.join(__dirname, "..", "..", ".design-system", "screens");
const VIEWPORTS = {
  mobile: { width: 390, height: 844 },
  desktop: { width: 1440, height: 900 },
};

test.use({ deviceScaleFactor: 2 });

const shoot = async (page: Page, view: string) => {
  for (const [name, size] of Object.entries(VIEWPORTS)) {
    await page.setViewportSize(size);
    await page.waitForTimeout(500);
    await page.screenshot({
      path: path.join(OUT, `${view}-${name}.png`),
      fullPage: true,
    });
  }
};

for (const theme of ["light", "dark"] as const) {
  test(`redesign pilot — ${theme}`, async ({ page }) => {
    test.setTimeout(180_000);
    const user = await createUser({
      username: "marta",
      darkMode: theme === "dark",
      language: "pl",
    });
    const [anna, jan, ola, piotr, kasia] = await Promise.all(
      ["anna.nowak", "jan.kowalski", "ola", "piotr.wisniewski", "kasia_m"].map(
        (username) => createUser({ username }),
      ),
    );
    await Promise.all([seedFriendship(user, anna), seedFriendship(user, ola)]);
    await seedFriendRequest(user, piotr);
    await seedFriendRequest(kasia, user);

    const group = await seedGroup(user, {
      type: "private",
      requiresApproval: true,
      name: "Wyjazd w Bieszczady",
      description: "Planujemy majówkę: trasy, noclegi i wspólne koszty.",
    });
    await seedGroupMember(group, anna, "admin");
    await seedGroupMember(group, ola, "moderator");
    await Promise.all(
      [jan, piotr, kasia].map((member) => seedGroupMember(group, member)),
    );

    const charcoal = await seedTemplate(user, {
      type: "Matte",
      colorName: "Charcoal",
      colorHex: "#36393d",
    });
    const white = await seedTemplate(user, {
      colorName: "Jade White",
      colorHex: "#f4f5ef",
    });
    const orange = await seedTemplate(user, {
      material: "PETG",
      colorName: "Orange",
      colorHex: "#f57c1f",
    });
    const green = await seedTemplate(user, {
      type: "Silk",
      colorName: "Green",
      colorHex: "#2f9e5b",
    });
    await seedSpool(user, {
      name: "Bambu PLA Matte Charcoal",
      currentWeight: 742,
      template: charcoal,
    });
    await seedSpool(user, {
      name: "Biały do obudów",
      currentWeight: 86,
      template: white,
    });
    await seedSpool(user, {
      name: "PETG na zewnątrz",
      currentWeight: 412,
      template: orange,
    });
    await seedSpool(user, {
      name: "Zielony jedwabny",
      currentWeight: 965,
      template: green,
    });

    await signIn(page, user);
    await expect(
      page.getByRole("heading", { name: "Witaj w Flaner" }),
    ).toBeVisible();
    await expect(page.getByRole("main").getByRole("link")).toHaveCount(5);
    await shoot(page, `home-${theme}`);

    await page.setViewportSize(VIEWPORTS.mobile);
    await page
      .getByRole("button", { name: "Przełącz panel boczny" })
      .filter({ visible: true })
      .click();
    await page.waitForTimeout(500);
    await page.screenshot({ path: path.join(OUT, `nav-${theme}-mobile.png`) });
    await page.keyboard.press("Escape");

    await page.goto("/planning");
    await expect(page.getByRole("main").getByText("Terminarz")).toBeVisible();
    await shoot(page, `tiles-${theme}`);

    await page.goto(`/community/groups/${group.id}`);
    await expect(page.getByRole("main").getByText("kasia_m")).toBeVisible();
    await shoot(page, `group-${theme}`);

    const tools = new ToolsPage(page);
    await page.goto("/tools/spooler");
    await expect(tools.spoolCard("Zielony jedwabny")).toBeVisible();
    await shoot(page, `spooler-${theme}`);
  });
}
