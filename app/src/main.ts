import "./style.css";
import { createAuditPage } from "./app/pages/audit";
import { createDashboardPage } from "./app/pages/dashboard";
import { createGamePage, createNotFoundPage } from "./app/pages/game";
import { createRoomsPage } from "./app/pages/rooms";
import type { Page } from "./app/pages/types";
import { onRouteChange, parseRoute, type Route } from "./app/router";
import { applyTheme, settingsStore } from "./core/stores/settings";

applyTheme();
settingsStore.subscribe(applyTheme);

const appRoot = document.querySelector<HTMLElement>("#app");
if (!appRoot) throw new Error("Missing #app root element");
const root: HTMLElement = appRoot;

let current: Page | null = null;
let renderToken = 0;

async function createPage(route: Route): Promise<Page> {
  switch (route.name) {
    case "dashboard":
      return createDashboardPage();
    case "audit":
      return createAuditPage();
    case "rooms":
      return createRoomsPage();
    case "game":
      return createGamePage(route.id);
    case "play": {
      // PlayPage pulls in Phaser through the game registry, so keep it lazy.
      const { createPlayPage } = await import("./app/pages/play");
      return createPlayPage(route.id);
    }
    case "smoke": {
      // Keep Phaser out of the main bundle: it loads only when a game opens.
      const { createSmokePage } = await import("./app/pages/smoke");
      return createSmokePage();
    }
    case "not-found":
      return createNotFoundPage(route.path);
  }
}

async function render(): Promise<void> {
  const token = ++renderToken;
  current?.destroy();
  current = null;
  const page = await createPage(parseRoute());
  if (token !== renderToken) {
    page.destroy();
    return;
  }
  current = page;
  root.replaceChildren(page.el);
  page.mounted?.();
  window.scrollTo({ top: 0 });
}

onRouteChange(() => {
  void render();
});
void render();
