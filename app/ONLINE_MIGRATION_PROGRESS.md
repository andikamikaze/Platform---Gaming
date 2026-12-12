# Online Migration Progress
Updated: 2026-12-11 by ONLINE_MIGRATION_TRACKER

## Summary
- Batches done: 10/10 (Batch 2 has one environmental block; all other caveats closed or decided)
- PLAN STATUS: COMPLETE 2026-12-12. Batches 1-10 are done; the only remaining item is the Firestore rules emulator check, blocked by the environment (no JRE), plus a watched mini-soccer flake.
- Current batch: none
- App: 199 games (200 dirs with index.ts incl. `_smoke`); ROOM_GAMES = 45 entries (src/games/registry.ts:219)
- Room layer: src/core/rooms (firestore-room, room-session host-authoritative, turn-room, race-room, realtime-session, webrtc mesh/channel/signal, rtdb-signal). Room store + #/rooms page + reconnect/resume in src/core/stores/room.ts and src/app/pages/rooms.ts (`readRoomResume`, `reconnect(code)`).
- Coverage: 45/45 ROOM_GAMES have online.ts; 44/45 have online.test.ts (true-or-false missing).
- Extras outside the 10-batch plan: tic-tac-toe and uno are room-enabled.
- Verified 2026-12-11: `npx vitest run src/core/rooms src/games/{connect-four,reversi,chomp,dots-and-boxes,checkers,chess}/online.test.ts` -> 13 files, 43 tests passed.
- Verified 2026-12-11 (lead): `npx tsc --noEmit` clean; `npx vitest run` over the 6 Batch 1 games -> 34 files / 193 tests passed.
- Swap seat: `rotateSeats()` in room-logic.ts (2P swap, 3-4P rotate, ignores stale players), `swapSeats()` on RoomAdapter/RoomContext/RoomSession (host only), "Swap seats" button on #/rooms for host; tests in room-logic.test.ts + room-session.test.ts; core/rooms suite passes.
- Transport harness: src/core/rooms/testing-room.ts (in-memory 2-peer RoomContext with disconnectGuest/reconnectGuest + secret replay); online.transport.test.ts in all 6 Batch 1 games (host applies guest moves and both seats sync; out-of-turn/illegal intent rejected; reconnect mid-match catches up and accepts the next move).
- Fixed 2026-12-11: Firestore rejects nested arrays -> src/core/rooms/room-codec.ts (JSON encode/decode for state, action payloads, secrets; legacy plain objects still decode) wired into firestore-room.ts; room-codec.test.ts; core/rooms suite 30 tests pass.
- Fixed 2026-12-11: phantom move from "Start match" click reaching Phaser global pointer tracking -> lobby overlay stops pointer/mouse/click propagation and closes on start; verified authoritative Firestore state stays turn 0 / version 1 after Start.
- Two-tab E2E: tests/e2e/connect-four-room.mjs (`npm run test:e2e`) - Playwright Chromium, two isolated contexts (separate anonymous uids), create/join by code, start, 7 keyboard moves to a vertical win, result dialog + host score 1W, no browser errors, host leaves (room deleted). Last run: ok true, exit 0.

## Batch 1 - Board 2P klasik [done]
| Game | online.ts | host/guest test | browser E2E | status | evidence |
|---|---|---|---|---|---|
| connect-four | yes | done | done | done | two-tab E2E (tests/e2e/connect-four-room.mjs) |
| reversi | yes | done | done | done | two-tab E2E (tests/e2e/reversi-room.mjs) |
| chomp | yes | done | done | done | two-tab E2E (tests/e2e/chomp-room.mjs) |
| dots-and-boxes | yes | done | done | done | two-tab E2E (tests/e2e/dots-and-boxes-room.mjs) |
| checkers | yes | done | done | done | two-tab E2E (tests/e2e/checkers-room.mjs) |
| chess | yes | done | done | done | two-tab E2E (tests/e2e/chess-room.mjs) |

All 6 E2E scripts pass; `npm run test:e2e` chains all six. Each computes cell geometry from the scene layout, plays legal alternating moves, asserts the HUD turn chip on both pages after every move, asserts no page/console errors, and deletes the room on exit. Prior gaps (swap seat, host/guest transport, reconnect) were closed earlier.

## Batch 2 - Hidden-info [done-with-caveat]
| Game | online.ts | controller | RoomContext in index | secret plumbing | redaction | online tests | transport/host-validation/privacy | status | evidence |
|---|---|---|---|---|---|---|---|---|---|
| battleship | yes | online-controller.ts | yes | publishSecret + onSecret | redactBattleState + mergeBattleSecret | 2 | done | done | online.transport.test.ts added |
| domino | yes | online-controller.ts | yes | publishSecret + onSecret | redactRound + mergeOwnHand | 4 | done | done | online.transport.test.ts added |
| who-is-it | yes | online-controller.ts | yes | publishSecret + onSecret | redactWhoState + mergeWhoSecret | 4 | done | done | online.transport.test.ts added |
| poker | yes | online-controller.ts | yes | publishSecret + onSecret | redactPokerState + mergePokerSecret | 2 | done | done | online.transport.test.ts added |

- Caveat: Firestore rules emulator check is BLOCKED BY ENVIRONMENT. @firebase/rules-unit-testing 6.0.0 is installed, but the Firestore emulator requires Java and this machine has no JRE (`java` not found on PATH; no JRE under Program Files/LOCALAPPDATA common locations). Not a code issue. Rules already restrict secrets/{uid} to own-read/host-write.

- Transport tests drive the real online controller over testing-room: host applies guest intent + both seats sync; out-of-turn and illegal intents rejected with unchanged host state; reconnect mid-match recovers latest public state AND replays the player's own secret (fleet/hand/character/hole cards); published state never exposes the opponent's private data (redacted fields checked against the host's full state).
- No online-scene.ts in any of the 4; each index.ts takes RoomContext and lists a "room" mode (poker: soloBot + room).
- Secret plumbing verified: RoomContext/RoomAdapter expose publishSecret + onSecret (src/core/rooms/types.ts:62-67, 93-98); firestore-room enforces host-only writes; firestore.rules `secrets/{uid}` allows read only for own uid and write only for host.
- No shared redaction utility: each game owns its redaction + merge helpers. testing-room.ts replays latest secrets on reconnect; room-session fans out secret updates.
- Verified 2026-12-11 (lead): `npx tsc --noEmit` clean; `npx vitest run` over the 4 games -> 23 files / 141 tests passed (was 19 files / 124).
- Firestore rules emulator check: BLOCKED BY ENVIRONMENT (see caveat above).

## Batch 3 - Board/party 4P [done]
| Game | online.ts | controller | RoomContext in index | maxPlayers | 4-peer transport test | status | evidence |
|---|---|---|---|---|---|---|---|
| ludo | yes | yes | yes | 4 | done | done | 4 seats, turn rotation, per-seat state, rematch |
| snakes-and-ladders | yes | yes | yes | 4 | done | done | 4 seats, turn rotation, per-seat state, rematch |
| sorry | yes | yes | yes | 4 | done | done | 4 seats, turn rotation, per-seat state, rematch |
| monopoly | yes | yes | yes | 4 | done | done | 4 seats, turn rotation, per-seat state, rematch; mid-game state ~5.8 KiB (Firestore limit 1 MiB) |
| pesta-bintang | yes | yes | yes | 4 | done | done | NEW online: host-authoritative serialisable match state replayed deterministically from a seed; scene online table/results/rematch; minigame intro->play->results transport test; no dedicated online unit test file (transport + index tests cover it) |

- Transport tests use the multi-peer harness (`createTestRoomPair`, src/core/rooms/testing-room.ts): all seat views sync, out-of-turn/illegal intents rejected with unchanged host state, peer disconnects mid-match, reconnects and can act again.
- Verified 2026-12-11 (lead): `npx tsc --noEmit` clean; ludo+snakes-and-ladders+sorry+monopoly = 133 tests passed; pesta-bintang = 38 tests passed; full suite by an agent = 708 files / 4808 tests passed.
- Product decisions and work (2026-12-12): spectator = DECIDED OUT of scope (plan says optional; rooms stay player-only). Turn timer + auto-skip = IMPLEMENTED in shared OnlineTurnRoom: turnMs clock (default 45s) with host interval, secondsLeft(), tick(), timeout policy (default forfeit for 2P, pass turn for 3-4P), custom timeout handler hook, and automatic handling when a player leaves (skip seat in 3-4P, end match with remaining winner in 2P). New turn-room.test.ts with 6 tests.
- Guest lobby bug fixed: room lobby now closes on the guest when the host publishes the opening state (game-preview.ts).

## Batch 4 - Race quiz/education [done]
| Game | online.ts | RaceRoom contract | ROOM_GAMES | transport test | status | evidence |
|---|---|---|---|---|---|---|
| true-or-false | yes | yes | yes | done | done | online.test.ts (judge/reveal) added + transport |
| target-24 | yes | yes | yes | done | done | transport over RaceRoom |
| emoji-guess | yes | yes | yes | done | done | judge normalizes guesses (case/punctuation), null for empty; transport |
| math-challenge | yes | yes | yes | done | done | transport over RaceRoom |
| geography-quiz | yes | yes | yes | done | done | transport over RaceRoom |
| periodic-quiz | yes | yes | yes | done | done | transport over RaceRoom |
| rock-paper-scissors | yes | yes | yes | done | done | 2 seats, judgeRound (win 3 / draw 1 / loss 0); transport |

- Transport via createTestRoomPair covers: round opens on every peer with public view hiding other seats' answers during the question phase; all seats answer -> host reveals and scores, every peer equals host; duplicate/illegal/post-reveal answers rejected; peer disconnects mid-round and a fresh room catches up after pair.reconnectPeer(uid).
- Verified 2026-12-11 (lead): `npx tsc --noEmit` clean; true-or-false+target-24+emoji-guess+math-challenge = 107 tests, geography-quiz 33, periodic-quiz 27, rock-paper-scissors 23.

## Batch 5 - Race words [done]
| Game | online.ts | RaceRoom contract | ROOM_GAMES | transport test | status | evidence |
|---|---|---|---|---|---|---|
| wordle | yes | yes | yes (maxPlayers 4) | done | done | transport + judging edge cases; registry entry verified |
| word-guess | yes | yes | yes | done | done | transport + judging edge cases |
| word-scramble | yes | yes | yes | done | done | transport + judging edge cases |
| word-search | yes | yes | yes | done | done | transport + judging edge cases |
| crossword-mini | yes | yes | yes | done | done | transport + judging edge cases |
| word-builder | yes | yes | yes | done | done | transport + judging edge cases |
| word-chain | yes | yes | yes | done | done | transport + judging edge cases |

- Transport via createTestRoomPair covers: round opens on every peer with answers hidden in the public view; all seats answer -> host reveals/scores and every peer equals the host; duplicate/illegal/post-reveal answers rejected; peer disconnects mid-round and a fresh RaceRoom catches up after pair.reconnectPeer(uid).
- Word judging edge cases extended in each online.test.ts: normalisation, empty/invalid answers, reveal labels, determinism.
- wordle registered in ROOM_GAMES with maxPlayers 4; an accidental duplicate key was created and immediately removed - final registry typechecks clean.
- Verified 2026-12-11 (lead): `npx tsc --noEmit` clean; wordle 34, word-guess 19, word-scramble 34, word-search 28, crossword-mini 24, word-builder 36, word-chain 31 tests passed.

## Batch 6 - Casino/table/dice [done]
| Game | online.ts | path | peers | transport | host-only RNG | status | evidence |
|---|---|---|---|---|---|---|---|
| blackjack | yes | RaceRoom | 4 | done | done | done | transport test |
| coin-flip | yes | RaceRoom | 4 | done | done | done | transport test |
| dice-roller | yes | RaceRoom | 4 | done | done | done | transport test |
| roulette | yes | RaceRoom | 4 | done | done | done | shared table; transport test |
| lucky-wheel | yes | RaceRoom | 4 | done | done | done | shared table; transport test |
| slot-machine | yes | RaceRoom | 4 | done | done | done | shared table; transport test |
| yahtzee | yes | online controller | 2 | done | done | done | transport test |
| farkle | yes | online controller | 2 | done | done | done | transport test |

- Coverage: host-only RNG proven (all peers see identical question/dice/spin; guest RNG never consumed); guest intents applied by host with both views synced; out-of-turn/illegal rejected with unchanged host state; disconnect mid-match + reconnect catches up and can act again; duplicate/post-reveal answers rejected.
- Product decision (lead): roulette, slot-machine and lucky-wheel stay "shared table" prediction games - host spins once, every seat bets/predicts the same outcome (green 0 pays 500, others 100). Already how RaceRoom models them.
- Verified 2026-12-11 (lead): `npx tsc --noEmit` clean; blackjack 33, coin-flip 30, dice-roller 32, roulette 29, lucky-wheel 28, slot-machine 35, yahtzee 27, farkle 27 tests passed.

## Batch 7 - Party/co-op/kids/music [done]
| Game | online path | ROOM_GAMES | transport test | status | evidence |
|---|---|---|---|---|---|
| balloon-pop | RaceRoom (4 peers) | yes | done | done | transport test |
| counting-farm | RaceRoom (4 peers) | yes | done | done | transport test |
| odd-one-out | RaceRoom (4 peers) | yes | done | done | transport test |
| pattern-party | RaceRoom (4 peers) | yes | done | done | transport test |
| shape-sorter | RaceRoom (4 peers) | yes | done | done | transport test |
| music-memory | RaceRoom (4 peers) | yes | done | done | transport test |
| charades | RaceRoom, new online mode | yes (maxPlayers 4) | done | done | public riddle clue, all seats answer, host scores; index wired with RoomContext, "room" mode |
| imposter | hidden-role online + online-controller | yes (maxPlayers 4) | done | done | per-seat secrets via publishSecret (role + crew word/category); clues containing the word rejected; no role/word leaks into public state; reconnect replays secret |
| beat-maker | shared-control co-op | yes (maxPlayers 4) | done | done | host-authoritative shared grid; any seat may edit; out-of-range rejected; reconnect catches up |
| edm-pad | shared-control co-op | yes (maxPlayers 4) | done | done | host-authoritative pad pattern; any seat may edit; out-of-range rejected; reconnect catches up |
| virtual-piano | shared-control co-op | yes (maxPlayers 4) | done | done | host-authoritative melody; any seat may edit; out-of-range rejected; reconnect catches up |

- Race transport coverage: host-only RNG, hidden answers, reveal/scores synced, duplicate/post-reveal rejected, reconnect mid-round.
- Verified 2026-12-11 (lead): `npx tsc --noEmit` clean; balloon-pop 23, counting-farm 23, odd-one-out 34, pattern-party 34, shape-sorter 27, music-memory 25, charades 31, imposter 22, beat-maker 20, edm-pad 15, virtual-piano 24 tests passed.

## Batch 8 - Realtime arcade validation [done]
| Game | online/realtime | ROOM_GAMES | transport test | status | evidence |
|---|---|---|---|---|---|
| pong | existing online | 2 | done | done | RealtimeSession + testing-mesh: snapshot replication host->guest, guest input applied next host step, malformed input ignored, late-join catch-up |
| snake | new realtime online | 2 | done | done | JSON-safe state, step(state, inputs, dt) reuses logic.ts, serialize/deserialize validation, host-only seeded RNG, createRoomMesh(room, { db }), startRoom, teardown; unit + 4 transport tests |
| whack-a-mole | new realtime online | 4 | done | done | same contract as snake |
| space-invaders | new realtime online | 2 | done | done | same contract as snake |

- Adapter decision (confirmed from code): WebRTC P2P mesh carries per-tick inputs/snapshots (webrtc-room.ts builds the mesh for a Firestore room); RTDB is signaling only (rtdb-signal.ts). RealtimeSession is the fixed-step host-authoritative loop with snapshot buffering; testing-mesh.ts is an in-memory star-topology mesh for tests.
- Verified 2026-12-11 (lead): `npx tsc --noEmit` clean; pong 33, snake 92, whack-a-mole 36, space-invaders 46 tests passed; agent full-suite regression 750 files / 5066 tests passed.

## Batch 9 - Realtime physics [done]
| Game | realtime online | ROOM_GAMES | status | evidence |
|---|---|---|---|---|
| arena-battle | RealtimeSession + WebRTC mesh | 2 | done | JSON-safe host-authoritative state, per-seat inputs onto pure logic (stepSim), validated serialize/deserialize with safe fallback, seeded RNG cursor in snapshot (no Math.random), scene online branch, startRoom, destroy teardown |
| tennis | RealtimeSession + WebRTC mesh | 2 | done | same contract, stepBall |
| mini-soccer | RealtimeSession + WebRTC mesh | 4 | done | same contract; one earlier full-suite transport failure was a flake (passed in isolation) - watch it |
| pool | RealtimeSession + WebRTC mesh | 2 | done | same contract, physicsStep |

- Adapter: createRoomMesh(room, { db }) over the Batch 8 WebRTC mesh + RealtimeSession.
- Determinism principle: only the host steps physics; guests send inputs and render snapshots, so no cross-device floating-point determinism is required.
- Verified 2026-12-11 (lead): `npx tsc --noEmit` clean; pool 54, mini-soccer 36, tennis 41, arena-battle 38 tests passed; agent full-suite run 758 files / 5120 tests passed. Known flake: one mini-soccer transport failure in an earlier full-suite run. 2026-12-12: 10/10 isolated runs pass, no reproducible failure, no code change - record as watch under full-suite load.

## Batch 10 - Strategy/sim/RPG [done]
- Pinned set = 32 games. USER DECISION 2026-12-11: split APPROVED (10 online, 22 solo).
- ONLINE (10), all done with transport + reconnect tests and ROOM_GAMES entries:
  - Wave 1 (clash): clash-royale 2, clash-smash 2, clash-quest 2, clash-tactic 4. Note: clash-smash and clash-royale were first delivered with Firestore RoomContext carrying tick traffic and corrected to createRoomMesh + RealtimeSession (WebRTC mesh, RTDB signaling) before closing.
  - Wave 2: city-take-over 2, tower-guard 2, stickman-war 2, alien-siege 2 - all online over the WebRTC mesh (RealtimeSession).
  - Wave 3: war-of-survivors 2 (turn/action model: day resolution is discrete, RoomContext + OnlineTurnRoom) and zombie-survival 2 (realtime mesh).
- SOLO by product decision - no online work (22): pemimpin-nusantara, mafia-empire, one-page-quest, sword-master, hexa-polis, poly-tribes, rise-of-empires, clash-village, agriculture-empire, airport-empire, banking-empire, courier-company-empire, detective-empire, livestock-empire, military-empire-tycoon, police-empire-tycoon, port-empire-tycoon, prison-empire-tycoon, public-empire-tycoon, railway-empire-tycoon, supermarket-empire, truck-empire-tycoon.
- Verified 2026-12-12 (lead): `npx tsc --noEmit` clean; final full suite 778 files / 5287 tests passed. Per-wave: wave 1 = 173 (36+52+39+46), wave 2 = 153 (38+46+32+37), wave 3 = 60 (31+29).

## Follow-up - HUD-level resume audit [done]
9 pre-existing resume findings FIXED and re-audited (regression test each, save at level 100/101 + scene/HUD assertion where applicable):
- block-pop, pusher-square, screw-out, number-hunt: session loaded the board from progress.unlocked but never synced levelIndex.
- lane-rush, road-crossing: progress never applied to levelIndex/level at construction; next() was also clamped to unlocked.
- remember-where: levelIndex was force-reset to 1 on load/start/lobby.
- pemimpin-nusantara: levelNum was a detached copy; transitions never persisted progress.currentLevel.
- clash-village: campaign position only persisted as nested campaign.mission; flat/audit fields ignored and restart wiped the campaign.
- Verified 2026-12-12: in-browser audit level 1/100/101 passes for all 9; full suite 784 files / 5335 tests passed; tsc clean.

## Next
Remaining after plan completion (2026-12-12):
1. BLOCKED BY ENVIRONMENT: Firestore rules emulator check (needs a JRE; @firebase/rules-unit-testing 6.0.0 already installed).
2. WATCH: mini-soccer transport flake under full-suite load (10/10 isolated runs pass, not reproducible).
Everything else is closed or explicitly decided (spectator out of scope).
Final verification: `npx tsc --noEmit` clean; full suite 784 files / 5335 tests passed.
