export type Route =
  | { name: "dashboard" }
  | { name: "audit" }
  | { name: "rooms" }
  | { name: "game"; id: string }
  | { name: "play"; id: string }
  | { name: "smoke" }
  | { name: "not-found"; path: string };

export function parseRoute(hash: string = window.location.hash): Route {
  const path = hash.replace(/^#/, "").replace(/\/+$/, "") || "/";
  if (path === "/") return { name: "dashboard" };
  if (path === "/audit") return { name: "audit" };
  if (path === "/rooms") return { name: "rooms" };
  if (path === "/smoke") return { name: "smoke" };
  const play = /^\/play\/([a-z0-9-]+)$/.exec(path);
  if (play?.[1]) return { name: "play", id: play[1] };
  const game = /^\/game\/([a-z0-9-]+)$/.exec(path);
  if (game?.[1]) return { name: "game", id: game[1] };
  return { name: "not-found", path };
}

export function navigate(path: string): void {
  window.location.hash = path;
}

export function onRouteChange(handler: (route: Route) => void): () => void {
  const listener = () => handler(parseRoute());
  window.addEventListener("hashchange", listener);
  return () => window.removeEventListener("hashchange", listener);
}
