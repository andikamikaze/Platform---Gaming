import { h } from "../dom";
import { DialogHost, type DialogHandle } from "../components/dialog";
import { icon } from "../components/icon";
import { playerInitial, playerName, profileStore } from "../../core/stores/profile";
import { settingsStore } from "../../core/stores/settings";

export type PageView =
  | "overview"
  | "library"
  | "play"
  | "rooms"
  | "progress"
  | "settings"
  | "help"
  | "community";

interface PageMeta {
  group: string;
  title: string;
}

const PAGE_META: Record<PageView, PageMeta> = {
  overview: { group: "Workspace", title: "Overview" },
  library: { group: "Workspace", title: "Game Library" },
  play: { group: "Workspace", title: "Play" },
  rooms: { group: "Workspace", title: "Rooms" },
  progress: { group: "Your Space", title: "Progress" },
  settings: { group: "Preferences", title: "Settings" },
  help: { group: "Preferences", title: "Help & Support" },
  community: { group: "Community", title: "Community" },
};

const PRIMARY_NAV: Array<{ view: PageView; label: string; icon: string }> = [
  { view: "overview", label: "Overview", icon: "home" },
  { view: "library", label: "Games", icon: "layoutDashboard" },
  { view: "play", label: "Play", icon: "play" },
  { view: "rooms", label: "Rooms", icon: "users" },
];

const MORE_NAV: Array<{ view: PageView; label: string; icon: string }> = [
  { view: "community", label: "Community", icon: "users" },
  { view: "progress", label: "Progress", icon: "chart" },
  { view: "settings", label: "Settings", icon: "settings" },
  { view: "help", label: "Help & Support", icon: "helpCircle" },
];

export interface AppShellOptions {
  onNavigate(view: PageView): void;
}

/**
 * Persistent product chrome for the rewrite: sidebar, topbar, dialogs and the
 * footer. Pages only render their content into `setContent`.
 */
export class AppShell {
  readonly root: HTMLElement;
  readonly content: HTMLElement;
  readonly dialogs: DialogHost;

  private readonly options: AppShellOptions;
  private readonly breadcrumbGroup: HTMLElement;
  private readonly breadcrumbCurrent: HTMLElement;
  private readonly navButtons = new Map<PageView, HTMLElement>();
  private readonly avatar: HTMLButtonElement;
  private readonly themeButton: HTMLButtonElement;
  private readonly moreNav: HTMLElement;
  private readonly moreBackdrop: HTMLElement;
  private readonly unsubscribers: Array<() => void> = [];
  private activeView: PageView = "overview";

  constructor(options: AppShellOptions) {
    this.options = options;
    this.dialogs = new DialogHost();

    this.breadcrumbGroup = h("span", { text: "Workspace" });
    this.breadcrumbCurrent = h("strong", { text: "Overview" });

    this.avatar = h(
      "button",
      { class: "avatar avatar-small", type: "button", "aria-label": "Edit player profile" },
      playerInitial(),
    );
    this.avatar.addEventListener("click", () => this.openProfile());

    this.themeButton = h("button", {
      class: "icon-button theme-toggle",
      type: "button",
      "aria-label": "Switch theme",
      title: "Switch theme",
    });
    this.themeButton.append(icon(this.themeIconName()));
    this.themeButton.addEventListener("click", () => this.cycleTheme());

    const moreToggle = h(
      "button",
      {
        class: "more-toggle",
        type: "button",
        "aria-label": "More options",
        "aria-controls": "moreNav",
        "aria-expanded": "false",
      },
      icon("moreHorizontal"),
    );
    moreToggle.addEventListener("click", () => this.toggleMoreMenu());

    const helpButton = h("button", {
      class: "icon-button",
      type: "button",
      "aria-label": "Help",
      title: "Help & Support",
    });
    helpButton.append(icon("helpCircle"));
    helpButton.addEventListener("click", () => this.options.onNavigate("help"));

    const topbar = h(
      "header",
      { class: "topbar" },
      h("div", { class: "breadcrumbs" }, this.breadcrumbGroup, h("i", { text: "/" }), this.breadcrumbCurrent),
      h(
        "div",
        { class: "topbar-actions" },
        h(
          "span",
          { class: "connection-status" },
          h("span", { class: "status-dot" }),
          "Browser ready",
        ),
        this.themeButton,
        moreToggle,
        helpButton,
        this.avatar,
      ),
    );

    this.moreNav = h(
      "nav",
      { class: "more-nav", id: "moreNav", "aria-label": "More navigation" },
      h("span", { class: "nav-caption", text: "More" }),
      ...MORE_NAV.map((item) => this.navLink(item, "side-link")),
    );

    const sidebar = h(
      "aside",
      { class: "app-sidebar", "aria-label": "Game menu" },
      h(
        "a",
        { class: "brand", href: "#/", "aria-label": "Game Space home" },
        h(
          "span",
          { class: "brand-mark", "aria-hidden": "true" },
          h("span"),
          h("span"),
          h("span"),
          h("span"),
        ),
        h(
          "span",
          { class: "brand-copy" },
          h("strong", { text: "game space" }),
          h("small", { text: "PLAYGROUND" }),
        ),
      ),
      h(
        "nav",
        { class: "main-nav", "aria-label": "Main navigation" },
        ...PRIMARY_NAV.map((item) => this.navLink(item, "side-link")),
      ),
      this.moreNav,
    );

    this.moreBackdrop = h("div", { class: "more-backdrop", "aria-hidden": "true", hidden: true });
    this.moreBackdrop.addEventListener("click", () => this.toggleMoreMenu(false));

    const footerYear = h("span", { text: String(new Date().getFullYear()) });
    const footer = h(
      "footer",
      { class: "page-footer" },
      h("span", {}, "\u00a9 ", footerYear, " Game Space"),
      h(
        "span",
        { class: "footer-links" },
        h("button", { class: "footer-link", type: "button", onclick: () => this.openAbout() }, "About"),
        h("button", { class: "footer-link", type: "button", onclick: () => this.openPrivacy() }, "Privacy"),
      ),
    );

    this.content = h("main", { class: "page-content", id: "page-content" });
    const mainContent = h(
      "main",
      { class: "main-content", id: "dashboard" },
      topbar,
      h("div", { class: "page-wrap" }, this.content, footer),
    );

    this.root = h("div", { class: "app-shell" }, sidebar, this.moreBackdrop, mainContent);

    this.unsubscribers.push(
      settingsStore.subscribe(() => this.syncThemeButton()),
      profileStore.subscribe(() => this.syncProfile()),
    );
    this.syncProfile();
    this.setView("overview");
  }

  private navLink(item: { view: PageView; label: string; icon: string }, className: string): HTMLElement {
    const link = h(
      "button",
      { class: className, type: "button", "data-page-link": item.view, title: item.label },
      h("span", { class: "nav-icon" }, icon(item.icon)),
      h("span", { text: item.label }),
    );
    link.addEventListener("click", () => this.options.onNavigate(item.view));
    this.navButtons.set(item.view, link);
    return link;
  }

  setView(view: PageView): void {
    this.activeView = view;
    const meta = PAGE_META[view];
    this.breadcrumbGroup.textContent = meta.group;
    this.breadcrumbCurrent.textContent = meta.title;
    for (const [key, node] of this.navButtons) {
      const active = key === view;
      node.classList.toggle("active", active);
      if (active) node.setAttribute("aria-current", "page");
      else node.removeAttribute("aria-current");
    }
    this.toggleMoreMenu(false);
    window.scrollTo(0, 0);
  }

  getView(): PageView {
    return this.activeView;
  }

  setContent(el: HTMLElement): void {
    this.content.replaceChildren(el);
  }

  private themeIconName(): string {
    const theme = settingsStore.getState().theme;
    return theme === "dark" ? "moon" : theme === "light" ? "sun" : "circle";
  }

  private syncThemeButton(): void {
    this.themeButton.replaceChildren(icon(this.themeIconName()));
  }

  private cycleTheme(): void {
    const state = settingsStore.getState();
    const order = ["system", "light", "dark"] as const;
    const next = order[(order.indexOf(state.theme) + 1) % order.length] ?? "system";
    state.setTheme(next);
  }

  private syncProfile(): void {
    this.avatar.textContent = playerInitial();
    this.avatar.title = playerName();
  }

  toggleMoreMenu(force?: boolean): void {
    const open = typeof force === "boolean" ? force : !this.moreNav.classList.contains("is-open");
    this.moreNav.classList.toggle("is-open", open);
    this.moreBackdrop.hidden = !open;
    for (const button of this.root.querySelectorAll(".more-toggle")) {
      button.setAttribute("aria-expanded", String(open));
    }
  }

  openProfile(): void {
    const input = h("input", {
      id: "playerNameInput",
      maxlength: 20,
      placeholder: "Guest",
      value: profileStore.getState().name,
    });
    const error = h("p", { class: "inline-error", hidden: true });
    const body = h(
      "div",
      { class: "field-group" },
      h("label", { for: "playerNameInput", text: "Display name" }),
      input,
      error,
    );
    let handle: DialogHandle | null = null;
    handle = this.dialogs.open({
      eyebrow: "PLAYER PROFILE",
      title: "Your display name",
      subtitle: "This name appears in your game rooms.",
      body,
      actions: [
        {
          label: "Save name",
          variant: "primary",
          close: false,
          onClick: () => {
            const value = input.value.trim();
            if (!value) {
              error.textContent = "Name cannot be empty (1-20 characters).";
              error.hidden = false;
              input.focus();
              return;
            }
            profileStore.getState().setName(value);
            handle?.close();
          },
        },
      ],
    });
    input.focus();
  }

  /** First-visit onboarding, mirroring the legacy welcome dialog. */
  openWelcome(): void {
    if (profileStore.getState().name) return;
    const input = h("input", { id: "welcomeNameInput", maxlength: 20, placeholder: "Guest" });
    const error = h("p", { class: "inline-error", hidden: true });
    let handle: DialogHandle | null = null;
    handle = this.dialogs.open({
      eyebrow: "WELCOME",
      title: "What should we call you?",
      subtitle: "Your name stays on this device only. Favorites, history, and best scores are saved locally too.",
      body: h(
        "div",
        { class: "field-group" },
        h("label", { for: "welcomeNameInput", text: "Display name" }),
        input,
        error,
      ),
      persistent: true,
      actions: [
        {
          label: "Start playing",
          variant: "primary",
          close: false,
          onClick: () => {
            const value = input.value.trim();
            if (!value) {
              error.textContent = "Please enter a display name (1-20 characters).";
              error.hidden = false;
              input.focus();
              return;
            }
            profileStore.getState().setName(value);
            handle?.close();
          },
        },
      ],
    });
    input.focus();
  }

  openInfo(title: string, body: HTMLElement | string): DialogHandle {
    return this.dialogs.open({ title, body, wide: true });
  }

  private openAbout(): void {
    this.openInfo(
      "About Game Space",
      h(
        "div",
        { class: "info-copy" },
        h("p", {
          text: "Game Space is a lightweight browser-game hub. Pick a game from the catalog and play immediately, or create a private room for two players.",
        }),
        h("p", {
          text: "Solo play runs entirely in your browser. Favorites, history, best scores, and preferences are stored locally on this device.",
        }),
      ),
    );
  }

  private openPrivacy(): void {
    this.openInfo(
      "Privacy",
      h(
        "div",
        { class: "info-copy" },
        h("p", {
          text: "No account is required to play. Your display name, favorites, history, and settings are saved only in this browser's local storage.",
        }),
        h("p", {
          text: "Private rooms and the community use an anonymous guest identity to connect players. Room codes are shared only by invitation and are not published on this site.",
        }),
      ),
    );
  }

  destroy(): void {
    for (const unsubscribe of this.unsubscribers.splice(0)) unsubscribe();
    this.dialogs.destroy();
    this.root.remove();
  }
}
