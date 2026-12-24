import { expect, type Locator, type Page } from "@playwright/test";
import type { E2EUser } from "../helpers/emulator";

/** The host's shell: sidebar navigation, user menu, notifications and toasts (the signed-in `user`'s view). */
export class AppShellPage {
  readonly page: Page;
  readonly logo: Locator;
  /** The mobile header (hidden from `md` up). */
  readonly header: Locator;
  readonly sidebarTrigger: Locator;
  readonly userMenuButton: Locator;
  /** Notifications trigger: in the sidebar, on a phone the top bar's bell (with the menu open, its item). Its name includes the unread count. */
  readonly notificationsButton: Locator;
  readonly toasts: Locator;

  constructor(page: Page, user: Pick<E2EUser, "username">) {
    this.page = page;
    this.logo = page.getByRole("link", { name: "FLANER", exact: true });
    this.header = page.getByRole("banner");
    this.sidebarTrigger = page.getByRole("button", { name: /^(toggle sidebar|przełącz panel boczny)$/i }).filter({ visible: true });
    // Its name is the avatar's initials followed by the username
    this.userMenuButton = page.getByRole("button", { name: user.username });
    this.notificationsButton = page.getByRole("button", { name: /^(notifications|powiadomienia)/i });
    this.toasts = page.getByRole("region", { name: /^notifications/i }).getByRole("listitem");
  }

  async goto(path = "/") {
    await this.page.goto(path);
  }

  /** A sidebar link by its exact label. */
  navLink(name: string): Locator {
    // Not in the page itself: a widget on Start may be named like its app
    return this.page.getByRole("link", { name, exact: true }).and(this.page.locator(":not(main *)"));
  }

  /** A sidebar section name (Planning, Community, Tools): it folds and unfolds the section (`aria-expanded`). */
  navSection(label: string): Locator {
    // A folded section holding the current page adds a hidden note to its name
    return this.page.getByRole("button", { name: new RegExp(`^${label}( \\(|$)`) });
  }

  /** The document theme: the app toggles `dark` on `<html>`. */
  get documentRoot(): Locator {
    return this.page.locator("html");
  }

  toast(text: string): Locator {
    return this.toasts.filter({ hasText: text });
  }

  /** Clicks a toast's content, which opens the notification's target. */
  async openToast(text: string) {
    await this.toast(text).getByRole("button", { name: text }).click();
  }

  async dismissToast(text: string) {
    await this.toast(text).getByRole("button", { name: /^dismiss$/i }).click();
  }

  /** The notifications list: a popover next to the menu on desktop, a bottom sheet on a phone. */
  get notificationsList(): Locator {
    return this.page.getByRole("dialog", { name: /^(notifications|powiadomienia)$/i });
  }

  /** The top bar's bell on a phone, with `count` unread notifications. */
  bellWithUnread(count: number): Locator {
    return this.header.getByRole("button", { name: new RegExp(`^(notifications|powiadomienia) ${count}$`, "i") });
  }

  /** Every open dialog, sheet and popover. */
  get openDialogs(): Locator {
    return this.page.getByRole("dialog");
  }

  /** Opens the notifications list (on a phone with the top bar's bell). */
  async openNotifications() {
    await this.notificationsButton.click();
    await expect(this.notificationsList).toBeVisible();
  }

  /** On a phone: opens the notifications list through the menu, which then closes. */
  async openNotificationsFromMenu() {
    await this.sidebarTrigger.click();
    await this.page.getByRole("dialog").getByRole("button", { name: /^(notifications|powiadomienia)/i }).click();
    await expect(this.notificationsList).toBeVisible();
  }

  /** Opens the notifications list and clicks the notification whose text matches `text`. */
  async openNotification(text: RegExp) {
    await this.openNotifications();
    await this.notificationsList.getByRole("button", { name: text }).click();
  }

  /** Accepts or declines an invitation in the notifications list; `name` is its group, or else its sender. */
  async answerNotification(name: string, answer: "accept" | "decline") {
    const label = answer === "accept" ? "(accept|akceptuj)" : "(decline|odrzuć)";
    const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    await this.notificationsList.getByRole("button", { name: new RegExp(`^${label}: ${escaped}$`, "i") }).click();
  }

  private async chooseFromUserMenu(submenu: RegExp, option: RegExp) {
    await this.userMenuButton.click();
    await this.page.getByRole("menuitem", { name: submenu }).click();
    await this.page.getByRole("menu", { name: submenu }).getByRole("menuitem", { name: option }).click();
    await expect(this.page.getByRole("menu")).toHaveCount(0);
  }

  async switchTheme(theme: "light" | "dark") {
    await this.chooseFromUserMenu(/^(theme|motyw)$/i, theme === "light" ? /^(light|jasny)$/i : /^(dark|ciemny)$/i);
  }

  async signOut() {
    await this.userMenuButton.click();
    await this.page.getByRole("menuitem", { name: /^(sign out|wyloguj)/i }).click();
    await this.page.waitForURL(/\/login/);
  }
}
