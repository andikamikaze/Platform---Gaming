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

`verify:game` flags: `--smoke` (Playwright audit test, skipped if not installed), `--skip-typecheck`, `--no-write`.

## Structure

```text
src/
  app/       router, pages (dashboard, audit, game detail), migration status
  shell/     GameShell: shared HUD, overlays, pass-device shield
  engine/    PhaserHost, game contract, level system
  games/     one folder per game
  core/      Zustand stores, Firebase, room adapter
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
5. Run `npm run verify:game -- <id>`. The script writes `src/app/migration-status.generated.json`; the audit page reads it. Never edit that file by hand.
6. Definition of done: typecheck, game tests, level validation, optional smoke test, and a green card on `#/audit`.

Only one agent may edit a given `src/games/<id>/` folder at a time. Shared engine/shell files are frozen during parallel migration.

## Private rooms (online)

- Open `#/rooms` to create a room or join with a 6-character code. The player name is shared with the legacy site through `gamespace_player_name`.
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

## Firebase

```bash
cp .env.example .env.local   # fill VITE_FIREBASE_* from the Firebase console
firebase deploy --only hosting,firestore:rules
```

Hosting serves `dist/`. Rooms are host-authoritative Firestore documents with heartbeat presence; this is casual-grade security, not anti-cheat.
