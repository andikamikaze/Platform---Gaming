# Game Platform rewrite

Vite + TypeScript + Phaser 3 + Zustand + GSAP, wrapped by Capacitor (mobile) and Tauri 2 (desktop). The legacy static site at the repository root stays live until cutover.

## Scripts

| Command | Purpose |
|---|---|
| `npm run dev` | Vite dev server (regenerates data, tokens, textures first) |
| `npm run build` | Typecheck + production build |
| `npm run typecheck` | `tsc --noEmit` |
| `npm test` | Full Vitest suite |
| `npm run generate` | Rebuild game data, CSS tokens and icon atlas |
| `npm run verify:game -- <id>` | Per-game migration gate |
| `npm run check:bundle` | Entry-chunk budget check (run after `npm run build`) |
| `npm run release:check` | Typecheck + full test suite + production build |
| `npm run cap:sync` | Build the web bundle and copy it into the native project |
| `npm run cap:add:android` | Generate the Android project (once) |
| `npm run cap:android` | Sync and open Android Studio |

`verify:game` flags: `--smoke` (Playwright audit test, skipped if not installed), `--skip-typecheck`, `--no-write`.

## Structure

```text
src/
  app/       router, AppShell and product pages (overview, library, play,
             rooms, progress, settings, help, community), shared components
  shell/     GameShell: shared HUD, overlays, pass-device shield
  engine/    PhaserHost, game contract, level system
  games/     one folder per game
  core/      Zustand stores (profile, library, stats, settings, room),
             Firebase, community client, room adapter, platform adapter
  assets/    token bridge + generated icon names
tools/       data/token/texture generators, verify-game CLI
public/      generated icon atlas
```

## Game module contract

```ts
export const meta: GameMeta = { id, name, category, catLabel, description, modes, layouts, maxPlayers, hiddenInfo };

export function create(services: GameServices): GameInstance {
  return { scenes: [/* Phaser scenes */], pause, restart, destroy };
}
```

Games render gameplay in Phaser; chrome, HUD, pause/cheat/help overlays and touch controls live in `GameShell` (DOM). Game logic must stay in a Phaser-free `logic.ts` so it can be unit-tested and validated headlessly.

## Migration workflow (agents)

1. Read the legacy file `Gaming/<id>.js` and reuse its rules, AI and level ideas. Port to TypeScript; do not rewrite from scratch.
2. Create `src/games/<id>/` with `meta.ts`, `logic.ts`, `scene.ts`, `levels.ts`, `levels.test.ts`.
3. `levels.ts` exports 100 static levels + a deterministic generator for 101+. `levels.test.ts` calls `validateCampaign()` from `src/engine/levels`.
4. Keep every legacy feature: help, cheats, pause, hint, level, score, best score, stats, audio, touch + keyboard.
5. Run `npm run verify:game -- <id>`. The script writes `src/app/migration-status.generated.json` (gitignored); read the CLI output. Never edit that file by hand.
6. Definition of done: typecheck, game tests, level validation and an optional smoke test.

Only one agent may edit a given `src/games/<id>/` folder at a time. Shared engine/shell files are frozen during parallel migration.

## Private rooms (online)

- Open `#/rooms` to create a room or join with a 6-character code. The player name lives in the v2 profile store (`gamespace.v2.profile`).
- The room document is host-authoritative: guests append intents to `rooms/{code}/actions`, the host validates them and publishes the next `state` + `stateVersion`.
- Hidden information never goes into the shared state. The host redacts hands and the draw pile, then writes each player's private payload to `rooms/{code}/secrets/{uid}`; Firestore rules let a player read only their own secret.
- Room-capable games are listed in `ROOM_GAMES` (`src/games/registry.ts`). Batch 0-2: tic-tac-toe, connect-four, reversi, chomp, dots-and-boxes, checkers, chess, domino, who-is-it, battleship, poker and uno. A game receives the room through `create({ shell, room })` and uses `RoomContext` from `src/core/rooms/types.ts`; seat-based games share `OnlineTurnRoom` from `src/core/rooms/turn-room.ts`, while hidden-info games publish per-seat secrets.
- Reconnect after a reload: anonymous auth keeps the uid, and the Rooms page keeps the last code in sessionStorage.
- Deploy the rules before testing online: `firebase deploy --only firestore:rules`.

## Multiplayer layout rules

- 1-4 players everywhere.
- Phone: split screen max 2P (landscape); 4P means hotseat (turn-based) or an online room per device.
- Tablet landscape, desktop and Tauri: split 4P allowed.
- Hidden-info games (cards, hidden roles) set `hiddenInfo: true`; the shell then shows the pass-device shield on turn changes via `shell.passTurn(...)`.

## Mobile (Capacitor)

The same Vite build runs inside a Capacitor shell. `capacitor.config.ts` points at `dist/`, and `vite.config.ts` keeps a relative base so `capacitor://localhost` works.

```bash
npm run cap:sync        # build + copy the web bundle into the native project
npm run cap:add:android # once: generate the android/ project
npm run cap:android     # sync + open Android Studio
```

Building the Android project needs a JDK and the Android SDK; device testing is deferred until that toolchain is installed. Web-side mobile support already lives in the app:

- `src/core/platform/` detects `web | capacitor | tauri` and exposes best-effort orientation lock and haptics (native plugins are imported lazily).
- `src/core/audio/unlock.ts` resumes game `AudioContext`s on the first tap/key, working around mobile autoplay policies.
- `src/core/platform/orientation.ts` keeps `html[data-orientation]` in sync; CSS pad sizing keys off it. Safe-area insets are available as `--safe-top/right/bottom/left`.
- Touch pads capture the pointer, so sliding a finger off a key no longer leaves the control stuck.

## CI builds (no local toolchain)

Both native targets build on GitHub Actions, so a local JDK/Android SDK or Rust/MSVC is optional:

- **Android APK** - `.github/workflows/android.yml` (`workflow_dispatch`). It generates `android/` (gitignored), builds the web bundle, and uploads `app-debug-apk`. Download it from the run page and install it on the device.
- **Desktop installer** - `.github/workflows/desktop.yml` (`workflow_dispatch`). The Tauri project lives in `src-tauri/`; the job uploads the NSIS installer as `desktop-installer`.

Add the `VITE_FIREBASE_*` repository secrets if the artifacts should include online rooms; without them the apps run with rooms disabled. The first Android run may need a Build-Tools/Platform version tweak based on the Gradle log.

The Tauri CLI is blocked by Application Control on some machines, so `src-tauri/` is committed and the CLI only runs in CI (or on an unrestricted machine).

## PWA and offline

`npm run build` emits an installable PWA: `manifest.webmanifest`, icons generated from `public/favicon.svg`, and `sw.js` via `vite-plugin-pwa`. The service worker precaches the app shell (entry JS/CSS, HTML, icons) and caches game chunks on demand, so the dashboard opens offline after the first visit; a game is available offline once it has been opened online. Firebase rooms still need the network.

`npm run check:bundle` enforces a 250 kB entry-chunk budget; Firebase, GSAP, Phaser and the games stay in their own lazy chunks.

CI (`.github/workflows/ci.yml`) runs typecheck, the full Vitest suite, and the production build with the bundle budget on every push/PR. The Playwright E2E scripts are run locally because they need Firebase config and a browser.

## Dev routes

Not linked from the sidebar:

- `#/audit` - audit workspace: one library card per game with an inline preview, level override 1/100/101 (the player's save is restored afterwards) and logic/UI/gameplay checks. Previews are capped at 6 concurrent Phaser instances and mount automatically as cards become visible.
- `#/smoke` - engine smoke test (Phaser, resize, input, HUD, pause).

## Firebase

Hosting, Firestore (rooms) and Realtime Database (community and WebRTC signaling) are deployed from the repository root:

```bash
cp .env.example .env.local   # fill VITE_FIREBASE_* from the Firebase console
firebase deploy --only hosting,firestore:rules,database
```

One-time setup:

1. Create a Firebase project and register a Web app.
2. Authentication → enable **Anonymous**.
3. Create a Firestore database and a Realtime Database; copy the Web app config into `.env.local`.
4. Deploy the rules with the command above (`firestore.rules` + `database.rules.json`, wired in `firebase.json`).
5. Test with two browsers: create a room in one, join the 6-character code in the other. Community data (`community/`) lives in the Realtime Database and can be seeded from its console.

Hosting serves `dist/`. Rooms are host-authoritative Firestore documents with heartbeat presence; this is casual-grade security, not anti-cheat. The sample rules are prototype-grade: for a public release add per-room host/player authorization, stricter `.validate` rules, App Check, rate limiting and server-side validation. Never put service-account credentials in frontend files.

## Repository history

The legacy static site that lived at the repository root has been retired; this app is the single source of deploy. `design.md` at the repository root is kept as the original design reference.
