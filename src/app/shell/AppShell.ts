import { h } from "../dom";
import { DialogHost, type DialogHandle } from "../components/dialog";
import { icon } from "../components/icon";
import { toast } from "../components/toast";
import { playerInitial, playerName, profileStore } from "../../core/stores/profile";
import { autoLockDelayMs, settingsStore } from "../../core/stores/settings";
import { GAMES } from "../../data/games.generated";
import { LockScreen, setUnlocked } from "../screens/lock";

export type PageView =
  | "desktop"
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
  icon: string;
  desktopLabel: string;
}

const PAGE_META: Record<PageView, PageMeta> = {
  desktop: { group: "Workspace", title: "Desktop", icon: "monitor", desktopLabel: "Desktop" },
  overview: { group: "Workspace", title: "Overview", icon: "home", desktopLabel: "My Computer" },
  library: { group: "Workspace", title: "Game Library", icon: "layoutDashboard", desktopLabel: "Games" },
  play: { group: "Workspace", title: "Play", icon: "play", desktopLabel: "Play" },
  rooms: { group: "Workspace", title: "Rooms", icon: "users", desktopLabel: "Network" },
  progress: { group: "Your Space", title: "Progress", icon: "chart", desktopLabel: "Progress" },
  settings: { group: "Preferences", title: "Settings", icon: "settings", desktopLabel: "Control Panel" },
  help: { group: "Preferences", title: "Help & Support", icon: "helpCircle", desktopLabel: "Help" },
  community: { group: "Community", title: "Community", icon: "users", desktopLabel: "Community" },
};

const DESKTOP_ORDER: PageView[] = [
  "overview",
  "library",
  "play",
  "rooms",
  "community",
  "progress",
  "settings",
  "help",
];

const START_GROUPS: PageView[][] = [
  ["overview", "library", "play", "rooms"],
  ["community", "progress"],
  ["settings", "help"],
];

export interface AppShellOptions {
  onNavigate(view: PageView): void;
}

/**
 * Desktop shell: wallpaper, desktop icons, one application window, taskbar and
 * Start menu. Pages render their content into `setContent`.
 */
export class AppShell {
  readonly root: HTMLElement;
  readonly content: HTMLElement;
  readonly dialogs: DialogHost;

  private readonly options: AppShellOptions;
  private readonly windowEl: HTMLElement;
  private readonly windowTitle: HTMLElement;
  private readonly windowTitleIcon: HTMLElement;
  private readonly navButtons = new Map<PageView, HTMLElement[]>();
  private readonly startMenu: HTMLElement;
  private readonly startButton: HTMLButtonElement;
  private readonly taskButton: HTMLButtonElement;
  private readonly taskIcon: HTMLElement;
  private readonly taskLabel: HTMLElement;
  private readonly peekButton: HTMLButtonElement;
  private readonly trayStatus: HTMLElement;
  private readonly clock: HTMLElement;
  private readonly crtOverlay: HTMLElement;
  private readonly taskbar: HTMLElement;
  private readonly menuItems: HTMLButtonElement[] = [];
  private readonly unsubscribers: Array<() => void> = [];
  private clockTimer = 0;
  private idleTimer = 0;
  private lockScreen: LockScreen | null = null;
  private lastNonDesktopView: PageView = "overview";
  private activeView: PageView = "overview";

  constructor(options: AppShellOptions) {
    this.options = options;
    this.dialogs = new DialogHost();

    this.windowTitle = h("span", { class: "title-bar-text" });
    this.windowTitleIcon = h("span", { class: "title-bar-icon" }, icon("gamepad2"));

    this.windowEl = h(
      "section",
      { class: "window app-window", "aria-labelledby": "appWindowTitle" },
      h(
        "div",
        { class: "title-bar" },
        this.windowTitleIcon,
        this.windowTitle,
        h("span", { class: "title-bar-spacer" }),
        h("span", { class: "title-bar-grip", "aria-hidden": "true" }),
      ),
      h("div", { class: "window-body" }, (this.content = h("main", { class: "page-content", id: "page-content" }))),
      h(
        "div",
        { class: "window-statusbar" },
        h("span", { class: "status-cell", text: `Game Space v0.3.0` }),
        h("span", { class: "status-cell", text: `${GAMES.length} games` }),
        h("span", { class: "status-cell status-tagline", text: "Play \u2022 Learn \u2022 Have Fun!" }),
        h(
          "span",
          { class: "status-cell status-links" },
          h("button", { class: "status-link", type: "button", onclick: () => this.openAbout() }, "About"),
          h("button", { class: "status-link", type: "button", onclick: () => this.openPrivacy() }, "Privacy"),
        ),
      ),
    );
    this.windowTitle.id = "appWindowTitle";

    const desktopIcons = h(
      "nav",
      { class: "desktop-icons", "aria-label": "Desktop" },
      ...DESKTOP_ORDER.map((view) => this.desktopIcon(view)),
    );

    this.startMenu = h("div", { class: "start-menu", id: "startMenu", hidden: true });
    this.startButton = h(
      "button",
      {
        class: "start-button",
        type: "button",
        "aria-haspopup": "menu",
        "aria-controls": "startMenu",
        "aria-expanded": "false",
      },
      icon("gamepad2"),
      h("strong", { text: "Start" }),
    );
    this.startButton.addEventListener("click", (event) => {
      event.stopPropagation();
      this.toggleStartMenu();
    });

    this.taskIcon = h("span", { class: "task-icon" }, icon("layoutDashboard"));
    this.taskLabel = h("span", { class: "task-label", text: "Games" });
    this.taskButton = h(
      "button",
      { class: "task-button", type: "button", "aria-pressed": "false" },
      this.taskIcon,
      this.taskLabel,
    );
    this.taskButton.addEventListener("click", () => this.toggleMinimize());

    this.peekButton = h(
      "button",
      {
        class: "taskbar-peek",
        type: "button",
        "aria-label": "Show desktop",
        "aria-pressed": "false",
        title: "Show desktop",
      },
      icon("monitor"),
    );
    this.peekButton.addEventListener("click", () => this.togglePeek());

    this.clock = h("span", { class: "clock" });
    this.trayStatus = h(
      "span",
      { class: "tray-status", title: "Browser ready", "aria-label": "Connection: browser ready" },
      h("span", { class: "status-dot" }),
      icon("globe"),
    );

    const avatar = h(
      "button",
      { class: "tray-button avatar avatar-small", type: "button", "aria-label": "Edit player profile" },
      playerInitial(),
    );
    avatar.addEventListener("click", () => this.openProfile());
    this.avatarButton = avatar;

    this.taskbar = h(
      "div",
      { class: "taskbar", role: "navigation", "aria-label": "Taskbar" },
      this.startButton,
      h("div", { class: "task-buttons" }, this.taskButton),
      h(
        "div",
        { class: "tray" },
        this.trayStatus,
        h("span", { class: "tray-divider", "aria-hidden": "true" }),
        this.clock,
        avatar,
      ),
      this.peekButton,
    );

    this.root = h(
      "div",
      { class: "desktop" },
      h("div", { class: "desktop-decor", "aria-hidden": "true" }),
      desktopIcons,
      this.windowEl,
      this.startMenu,
      this.taskbar,
    );
    this.crtOverlay = h("div", { class: "crt-overlay", "aria-hidden": "true" });
    document.body.append(this.crtOverlay);

    this.buildStartMenu();
    this.bindGlobalEvents();
    this.syncClock();

    this.unsubscribers.push(
      settingsStore.subscribe(() => {
        this.syncCrt();
        this.restartIdleTimer();
      }),
      profileStore.subscribe(() => this.syncProfile()),
    );
    this.syncCrt();
    this.syncProfile();
    this.setView("overview");
    this.restartIdleTimer();
  }

  private avatarButton: HTMLButtonElement;

  private desktopIcon(view: PageView): HTMLElement {
    const meta = PAGE_META[view];
    const button = h(
      "button",
      { class: "desktop-icon", type: "button", "data-page-link": view, title: meta.title },
      h("span", { class: "desktop-icon-img" }, icon(meta.icon)),
      h("span", { class: "desktop-icon-label", text: meta.desktopLabel }),
    );
    button.addEventListener("click", () => this.options.onNavigate(view));
    const list = this.navButtons.get(view) ?? [];
    list.push(button);
    this.navButtons.set(view, list);
    return button;
  }

  private buildStartMenu(): void {
    const items: Array<HTMLElement> = [];

    START_GROUPS.forEach((group, index) => {
      if (index > 0) items.push(h("div", { class: "start-separator", role: "separator" }));
      for (const view of group) {
        const meta = PAGE_META[view];
        const button = h(
          "button",
          { class: "start-item", type: "button", role: "menuitem", "data-page-link": view },
          h("span", { class: "start-item-icon" }, icon(meta.icon)),
          h("span", { text: meta.title }),
        );
        button.addEventListener("click", () => {
          this.closeStartMenu();
          this.options.onNavigate(view);
        });
        items.push(button);
        this.menuItems.push(button);
        const list = this.navButtons.get(view) ?? [];
        list.push(button);
        this.navButtons.set(view, list);
      }
    });

    items.push(h("div", { class: "start-separator", role: "separator" }));
    const lock = h(
      "button",
      { class: "start-item", type: "button", role: "menuitem" },
      h("span", { class: "start-item-icon" }, icon("lock")),
      h("span", { text: "Lock" }),
    );
    lock.addEventListener("click", () => {
      this.closeStartMenu();
      this.lock();
    });
    items.push(lock);
    this.menuItems.push(lock);

    items.push(h("div", { class: "start-separator", role: "separator" }));
    const about = h(
      "button",
      { class: "start-item", type: "button", role: "menuitem" },
      h("span", { class: "start-item-icon" }, icon("info")),
      h("span", { text: "About" }),
    );
    about.addEventListener("click", () => {
      this.closeStartMenu();
      this.openAbout();
    });
    const privacy = h(
      "button",
      { class: "start-item", type: "button", role: "menuitem" },
      h("span", { class: "start-item-icon" }, icon("file")),
      h("span", { text: "Privacy" }),
    );
    privacy.addEventListener("click", () => {
      this.closeStartMenu();
      this.openPrivacy();
    });
    items.push(about, privacy);

    this.startMenu.append(
      h("div", { class: "start-banner" }, h("strong", { text: "GAME SPACE" }), h("span", { text: "95" })),
      h("div", { class: "start-items", role: "menu", "aria-label": "Start menu" }, ...items),
    );

    this.startMenu.addEventListener("keydown", (event) => {
      const all = this.menuItems.concat([about, privacy]);
      const index = all.indexOf(document.activeElement as HTMLButtonElement);
      if (event.key === "ArrowDown") {
        event.preventDefault();
        all[(index + 1) % all.length]?.focus();
      } else if (event.key === "ArrowUp") {
        event.preventDefault();
        all[(index - 1 + all.length) % all.length]?.focus();
      } else if (event.key === "Home") {
        event.preventDefault();
        all[0]?.focus();
      } else if (event.key === "End") {
        event.preventDefault();
        all[all.length - 1]?.focus();
      } else if (event.key === "Escape") {
        event.preventDefault();
        this.closeStartMenu();
        this.startButton.focus();
      }
    });
  }

  private readonly onDocumentPointerDown = (event: PointerEvent): void => {
    if (this.startMenu.hidden) return;
    const target = event.target as Node;
    if (!this.startMenu.contains(target) && !this.startButton.contains(target)) this.closeStartMenu();
  };

  private readonly onDocumentKeydown = (event: KeyboardEvent): void => {
    if (event.key === "Escape" && !this.startMenu.hidden) {
      this.closeStartMenu();
      this.startButton.focus();
    }
  };

  private readonly onOnlineChange = (): void => this.syncConnection();

  private readonly onActivity = (): void => {
    if (!this.lockScreen) this.restartIdleTimer();
  };

  private bindGlobalEvents(): void {
    document.addEventListener("pointerdown", this.onDocumentPointerDown);
    document.addEventListener("pointerdown", this.onActivity, { passive: true });
    document.addEventListener("keydown", this.onDocumentKeydown);
    document.addEventListener("keydown", this.onActivity);
    window.addEventListener("online", this.onOnlineChange);
    window.addEventListener("offline", this.onOnlineChange);
    this.clockTimer = window.setInterval(() => this.syncClock(), 30_000);
    this.syncConnection();
  }

  private syncConnection(): void {
    const online = navigator.onLine;
    this.trayStatus.title = online ? "Browser ready" : "Offline";
    this.trayStatus.setAttribute("aria-label", online ? "Connection: browser ready" : "Connection: offline");
    this.trayStatus.classList.toggle("is-offline", !online);
  }

  private syncClock(): void {
    const now = new Date();
    this.clock.textContent = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
    this.clock.title = now.toLocaleDateString();
  }

  private syncCrt(): void {
    const crt = settingsStore.getState().crt;
    document.documentElement.dataset.crt = crt;
    this.root.dataset.crt = crt;
  }

  private syncProfile(): void {
    this.avatarButton.textContent = playerInitial();
    this.avatarButton.title = playerName();
  }

  toggleStartMenu(force?: boolean): void {
    const open = typeof force === "boolean" ? force : this.startMenu.hidden === true;
    this.startMenu.hidden = !open;
    this.startButton.setAttribute("aria-expanded", String(open));
    this.startButton.classList.toggle("active", open);
    if (open) this.menuItems[0]?.focus();
  }

  closeStartMenu(): void {
    this.toggleStartMenu(false);
  }

  isLocked(): boolean {
    return this.lockScreen !== null;
  }

  /** Lock the desktop: the login window takes focus and the taskbar goes inert. */
  lock(): void {
    if (this.lockScreen || !this.root.isConnected) return;
    setUnlocked(false);
    this.closeStartMenu();
    this.dialogs.closeAll();
    this.stopIdleTimer();
    this.taskbar.inert = true;
    this.windowEl.inert = true;
    this.root.classList.add("is-locked");
    const desktopIcons = this.root.querySelector<HTMLElement>(".desktop-icons");
    if (desktopIcons) desktopIcons.inert = true;
    this.windowEl.classList.add("is-locked");
    this.lockScreen = new LockScreen({
      onUnlock: (result) => {
        setUnlocked(true);
        this.hideLock();
        this.options.onNavigate("desktop");
        toast(result.guest ? "Playing as Guest" : `Welcome back, ${result.name}!`);
      },
    });
    this.root.append(this.lockScreen.el);
    this.lockScreen.focus();
  }

  hideLock(): void {
    if (!this.lockScreen) return;
    this.lockScreen.el.remove();
    this.lockScreen = null;
    this.taskbar.inert = false;
    this.windowEl.inert = false;
    this.root.classList.remove("is-locked");
    const desktopIcons = this.root.querySelector<HTMLElement>(".desktop-icons");
    if (desktopIcons) desktopIcons.inert = false;
    this.windowEl.classList.remove("is-locked");
    this.restartIdleTimer();
  }

  private stopIdleTimer(): void {
    if (!this.idleTimer) return;
    window.clearTimeout(this.idleTimer);
    this.idleTimer = 0;
  }

  private restartIdleTimer(): void {
    this.stopIdleTimer();
    if (this.lockScreen || !settingsStore.getState().autoLock) return;
    this.idleTimer = window.setTimeout(() => this.lock(), autoLockDelayMs(settingsStore.getState().autoLockMinutes));
  }

  private toggleMinimize(): void {
    const minimized = this.windowEl.classList.toggle("is-minimized");
    this.taskButton.setAttribute("aria-pressed", String(minimized));
    if (!minimized) this.windowEl.scrollIntoView({ block: "nearest" });
  }

  /** Show-desktop toggle: hides the window, or restores the last one. */
  private togglePeek(): void {
    this.closeStartMenu();
    if (this.activeView === "desktop") this.options.onNavigate(this.lastNonDesktopView);
    else this.options.onNavigate("desktop");
  }

  setView(view: PageView): void {
    this.activeView = view;
    const meta = PAGE_META[view];
    this.windowTitle.textContent = `GAME SPACE \u2014 ${meta.title}`;
    this.windowTitleIcon.replaceChildren(icon(meta.icon));
    this.taskIcon.replaceChildren(icon(meta.icon));
    this.taskLabel.textContent = meta.title;
    this.windowEl.classList.remove("is-minimized");
    this.taskButton.setAttribute("aria-pressed", "false");
    const desktopOnly = view === "desktop";
    if (!desktopOnly) this.lastNonDesktopView = view;
    this.peekButton.setAttribute("aria-pressed", String(desktopOnly));
    this.peekButton.setAttribute("aria-label", desktopOnly ? "Restore windows" : "Show desktop");
    this.peekButton.title = desktopOnly ? "Restore windows" : "Show desktop";
    this.windowEl.hidden = desktopOnly;
    this.taskButton.hidden = desktopOnly;
    for (const [key, nodes] of this.navButtons) {
      const active = key === view;
      for (const node of nodes) {
        node.classList.toggle("active", active);
        if (active) node.setAttribute("aria-current", "page");
        else node.removeAttribute("aria-current");
      }
    }
    this.closeStartMenu();
    window.scrollTo(0, 0);
  }

  getView(): PageView {
    return this.activeView;
  }

  setContent(el: HTMLElement): void {
    this.content.replaceChildren(el);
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
    document.removeEventListener("pointerdown", this.onDocumentPointerDown);
    document.removeEventListener("pointerdown", this.onActivity);
    document.removeEventListener("keydown", this.onDocumentKeydown);
    document.removeEventListener("keydown", this.onActivity);
    window.removeEventListener("online", this.onOnlineChange);
    window.removeEventListener("offline", this.onOnlineChange);
    window.clearInterval(this.clockTimer);
    this.stopIdleTimer();
    this.lockScreen?.el.remove();
    this.lockScreen = null;
    this.dialogs.destroy();
    this.crtOverlay.remove();
    delete document.documentElement.dataset.crt;
    this.root.remove();
  }
}
