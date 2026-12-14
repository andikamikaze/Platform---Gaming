import "./assets/generated/tokens.generated.css";
import "./style.css";
import "./app/chrome.css";
import "./app/desktop.css";
import "./app/screens.css";
import "./app/ui.css";
import { registerSW } from "virtual:pwa-register";
import type { PageContext } from "./app/context";
import { createHelpPage } from "./app/pages/help";
import { createLibraryPage } from "./app/pages/library";
import { createOverviewPage } from "./app/pages/overview";
import { createPlayHubPage } from "./app/pages/play-hub";
import { createProgressPage } from "./app/pages/progress";
import { createSettingsPage } from "./app/pages/settings";
import { createNotFoundPage } from "./app/pages/not-found";
import type { Page } from "./app/pages/types";
import { navigate, onRouteChange, parseRoute, type Route } from "./app/router";
import { AppShell, type PageView } from "./app/shell/AppShell";
import { BootScreen } from "./app/screens/boot";
import { isUnlocked } from "./app/screens/lock";
import { watchOrientation } from "./core/platform/orientation";
import { applyTheme, settingsStore } from "./core/stores/settings";

function applyPreferences(): void {
  const state = settingsStore.getState();
  document.body.classList.toggle("compact-ui", state.compact);
  document.body.classList.toggle("reduce-motion", state.reduceMotion);
}

applyTheme();
settingsStore.subscribe(applyTheme);
settingsStore.subscribe(applyPreferences);
applyPreferences();
watchOrientation();
if (import.meta.env.PROD) registerSW({ immediate: true });

const appRoot = document.querySelector<HTMLElement>("#app");
if (!appRoot) throw new Error("Missing #app root element");
const root: HTMLElement = appRoot;

const VIEW_PATH: Record<PageView, string> = {
  desktop: "/desktop",
  overview: "/",
  library: "/library",
  play: "/play",
  rooms: "/rooms",
  progress: "/progress",
  settings: "/settings",
  help: "/help",
  community: "/community",
};

const shell = new AppShell({
  onNavigate: (view) => navigate(VIEW_PATH[view]),
});
root.append(shell.root);

const boot = new BootScreen();
boot.mount();
const bootDone = boot.run();

const context: PageContext = { navigate, dialogs: shell.dialogs, shell };

let current: Page | null = null;
let renderToken = 0;

async function createPage(route: Route): Promise<{ page: Page; view: PageView }> {
  switch (route.name) {
    case "desktop":
      return { page: { el: document.createElement("div"), destroy: () => {} }, view: "desktop" };
    case "overview":
      return { page: createOverviewPage(context), view: "overview" };
    case "library":
      return { page: createLibraryPage(context), view: "library" };
    case "play-hub":
      return { page: createPlayHubPage(context), view: "play" };
    case "rooms": {
      // Rooms own the Firestore client; keep Firebase out of the entry chunk.
      const { createRoomsPage } = await import("./app/pages/rooms");
      return { page: createRoomsPage(), view: "rooms" };
    }
    case "progress":
      return { page: createProgressPage(), view: "progress" };
    case "settings":
      return { page: createSettingsPage(context), view: "settings" };
    case "help":
      return { page: createHelpPage(context), view: "help" };
    case "community": {
      const { createCommunityPage } = await import("./app/pages/community");
      return { page: createCommunityPage(context, route.view), view: "community" };
    }
    case "play": {
      // PlayPage pulls in Phaser through the game registry, so keep it lazy.
      const { createPlayPage } = await import("./app/pages/play");
      return { page: await createPlayPage(route.id), view: "library" };
    }
    case "smoke": {
      // Keep Phaser out of the main bundle: it loads only when a game opens.
      const { createSmokePage } = await import("./app/pages/smoke");
      return { page: await createSmokePage(), view: "library" };
    }
    case "audit": {
      // Dev-only workspace: lazy so its card grid never reaches the entry.
      const { createAuditPage } = await import("./app/pages/audit");
      return { page: createAuditPage(), view: "library" };
    }
    case "not-found":
      return { page: createNotFoundPage(route.path), view: "overview" };
  }
}

async function render(): Promise<void> {
  const token = ++renderToken;
  current?.destroy();
  current = null;
  const route = parseRoute();
  const { page, view } = await createPage(route);
  if (token !== renderToken) {
    page.destroy();
    return;
  }
  current = page;
  shell.setView(view);
  shell.setContent(page.el);
  page.mounted?.();
  window.scrollTo({ top: 0 });
}

onRouteChange(() => {
  void render();
});
void render()
  .then(() => bootDone)
  .then(() => {
    if (!isUnlocked()) shell.lock();
  });
