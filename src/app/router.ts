export type CommunityView = "feed" | "communities" | "events" | "online" | "guidelines";

export type Route =
  | { name: "overview" }
  | { name: "desktop" }
  | { name: "library" }
  | { name: "play-hub" }
  | { name: "rooms" }
  | { name: "progress" }
  | { name: "settings" }
  | { name: "help" }
  | { name: "community"; view: CommunityView | null }
  | { name: "play"; id: string }
  | { name: "audit" }
  | { name: "smoke" }
  | { name: "not-found"; path: string };

const COMMUNITY_VIEWS: readonly CommunityView[] = [
  "feed",
  "communities",
  "events",
  "online",
  "guidelines",
];

function isCommunityView(value: string): value is CommunityView {
  return (COMMUNITY_VIEWS as readonly string[]).includes(value);
}

export function parseRoute(hash: string = window.location.hash): Route {
  const path = hash.replace(/^#/, "").replace(/\/+$/, "") || "/";
  if (path === "/") return { name: "overview" };
  if (path === "/desktop") return { name: "desktop" };
  if (path === "/library") return { name: "library" };
  if (path === "/play") return { name: "play-hub" };
  if (path === "/rooms") return { name: "rooms" };
  if (path === "/progress") return { name: "progress" };
  if (path === "/settings") return { name: "settings" };
  if (path === "/help") return { name: "help" };
  if (path === "/community") return { name: "community", view: null };
  const community = /^\/community\/([a-z-]+)$/.exec(path);
  if (community?.[1] && isCommunityView(community[1])) {
    return { name: "community", view: community[1] };
  }
  if (path === "/audit") return { name: "audit" };
  if (path === "/smoke") return { name: "smoke" };
  const play = /^\/play\/([a-z0-9-]+)$/.exec(path);
  if (play?.[1]) return { name: "play", id: play[1] };
  return { name: "not-found", path };
}

export function navigate(path: string): void {
  window.location.hash = path;
}

export function onRouteChange(handler: (route: Route) => void): () => void {
  const listener = (): void => handler(parseRoute());
  window.addEventListener("hashchange", listener);
  return () => window.removeEventListener("hashchange", listener);
}
