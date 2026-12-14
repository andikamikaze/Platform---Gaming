# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- Casual player: opens a simple browser game and starts playing immediately.
- Returning player: finds a game they have played before.
- Two-player user: plays with one friend through a private invite code.
- Mobile player: plays with touch controls without zooming or horizontal scrolling.

## Product Purpose

Game Space is a browser-game hub: one dashboard collects simple games, each game loads on demand, and the whole experience is wrapped in a retro desktop-OS metaphor. Success means a player can pick a game and start in as few steps as possible, on desktop or mobile.

## Positioning

A local-first game portal with an OS-9x desktop shell: the dashboard is the product's face, games are independent modules with a shared mount contract, and multiplayer is limited to private two-player rooms rather than public matchmaking.

## Operating Context

- Static site hosted on GitHub Pages (also packaged for Capacitor/Tauri).
- Solo play runs entirely in the browser; progress, favorites and preferences live in local storage.
- Two-player rooms use Firebase (anonymous guest identity, private invite code, presence, action relay).
- Players use mouse, keyboard or touch; the same flows must work on phones, tablets and desktops.

## Capabilities and Constraints

- 200 games in the catalog, each with category, description, player count, curated play modes and controls.
- Game modules load lazily through a registry and expose a `mount()` lifecycle with cleanup.
- The in-game chrome (HUD, overlays, touch pad) is shared across games.
- The dashboard opens with a short boot splash, then a local profile lock screen (name + pixel avatar, no password, guest entry). Auto-lock after five minutes idle is on by default and can be disabled in Settings, where the idle timeout is adjustable from 1 to 99 minutes.
- No permanent accounts, public chat, global matchmaking, leaderboards or payments in the current scope.
- Visual direction is pinned by `design.md`: retro desktop OS 9x, VGA-derived palette, pixel icons, monospace type, no rounded corners or blur on chrome.
- Accessibility target: WCAG 2.2 AA, keyboard-operable flows, visible focus, reduced-motion support, 44px touch targets.

## Brand Commitments

- Product name in the current UI: **Game Space** (`game space PLAYGROUND`).
- The design document and target mockup use the generic name **Game Platform**; the window title may use either without changing product truth.
- Retro pixel aesthetic is a binding commitment, not a suggestion.

## Evidence on Hand

- `design.md` (visual and architectural specification).
- `src/data/games.generated.ts` (200 game entries).
- `public/assets/icons.png` + `icons.json` (48px icon atlas used by the game renderer).
- `src/app/ui.css`, `src/style.css` (current dashboard and game-shell styling).
- Eight current dashboard screenshots supplied by the user (dark modern UI) as the anti-reference.

## Product Principles

1. Game first: the route to a playable game stays short.
2. Retro OS: chrome is consistent, deliberate and never competes with the game.
3. Pixel-perfect: integer grid, hard edges, no blur or rounded chrome.
4. Responsive by default: every main flow works with mouse, keyboard and touch.
5. Local-first: solo play needs no account, backend or connection.
