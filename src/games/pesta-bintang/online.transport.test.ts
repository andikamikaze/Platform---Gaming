/*
 * Transport-level test: four RoomContexts drive the real PestaOnline
 * controller, so host authority, four-seat intents, replay determinism and
 * reconnect are exercised on top of the campaign session rules.
 */
import { describe, expect, it } from "vitest";
import { createTestRoomPair } from "../../core/rooms/testing-room";
import { miniGameDef } from "./logic";
import type { PestaOnlineAction, PestaOnlineState } from "./online";
import { PestaOnline } from "./online-controller";

const PLAYERS = [
  { uid: "p1", name: "Ana", seat: 0 },
  { uid: "p2", name: "Budi", seat: 1 },
  { uid: "p3", name: "Cici", seat: 2 },
  { uid: "p4", name: "Dodi", seat: 3 },
];

const SEED = 0x2f6e2b1;

const tick = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

function setup(seed = SEED) {
  const pair = createTestRoomPair<PestaOnlineState, PestaOnlineAction>({
    gameId: "pesta-bintang",
    maxPlayers: 4,
    players: PLAYERS,
  });
  const controllers = pair.peers.map(
    (peer) => new PestaOnline(peer.context, { seed }),
  );
  const host = controllers[0];
  if (!host) throw new Error("missing host controller");
  host.start();
  return { pair, controllers, host };
}

function expectSynced(controllers: readonly PestaOnline[]): void {
  const host = controllers[0];
  if (!host) throw new Error("missing host controller");
  controllers.forEach((controller, seat) => {
    expect(controller.state, `seat ${seat}`).toEqual(host.state);
  });
}

function sendAs(
  controllers: readonly PestaOnline[],
  seat: number,
  action: PestaOnlineAction,
): void {
  const controller = controllers[seat];
  if (!controller) throw new Error(`missing controller for seat ${seat}`);
  controller.send(action);
}

function answerPrompt(
  controllers: readonly PestaOnline[],
  host: PestaOnline,
): boolean {
  const match = host.state.match;
  const prompt = match.prompt;
  if (!prompt) return false;
  const seat = match.current ?? 0;
  if (prompt.kind === "fork") {
    sendAs(controllers, seat, { t: "fork", v: prompt.opts[0] ?? 0 });
  } else if (prompt.kind === "shop" || prompt.kind === "shopPass") {
    sendAs(controllers, seat, { t: "shop", v: "skip" });
  } else {
    const target = Array.from({ length: match.count }, (_, index) => index).find(
      (index) => index !== seat,
    );
    sendAs(controllers, seat, { t: "itemTarget", v: target ?? 0 });
  }
  return true;
}

/** Plays the current seat's whole board turn (roll plus every prompt). */
function playTurn(controllers: readonly PestaOnline[]): number {
  const host = controllers[0];
  if (!host) throw new Error("missing host controller");
  const seat = host.state.match.current;
  if (seat === null) throw new Error("no current seat");
  for (let guard = 0; guard < 40; guard += 1) {
    const match = host.state.match;
    if (match.phase !== "board" || match.current !== seat) return seat;
    if (answerPrompt(controllers, host)) continue;
    if (match.sub === "pre") {
      sendAs(controllers, seat, { t: "roll" });
      continue;
    }
    throw new Error(`unexpected board position: ${match.sub}`);
  }
  throw new Error(`seat ${seat} turn did not finish`);
}

function driveToMinigame(controllers: readonly PestaOnline[]): void {
  const host = controllers[0];
  if (!host) throw new Error("missing host controller");
  for (let guard = 0; guard < 60; guard += 1) {
    if (host.state.match.phase === "mg") return;
    if (host.state.match.phase === "results") throw new Error("match ended early");
    playTurn(controllers);
    expectSynced(controllers);
  }
  throw new Error("minigame never started");
}

function hostTick(controllers: readonly PestaOnline[], ms: number): void {
  sendAs(controllers, 0, { t: "tick", ms });
}

/** Runs intro -> play -> results -> back to the board. */
function driveMinigame(controllers: readonly PestaOnline[]): void {
  const host = controllers[0];
  if (!host) throw new Error("missing host controller");
  let guard = 0;
  while (host.state.match.mg?.phase === "intro" && guard < 20) {
    hostTick(controllers, 1000);
    guard += 1;
  }
  expect(host.state.match.mg?.phase).toBe("play");

  guard = 0;
  while (host.state.match.mg?.phase === "play" && guard < 400) {
    hostTick(controllers, 2000);
    guard += 1;
  }
  expect(host.state.match.mg?.phase).toBe("done");
  expect(host.state.match.mg?.results).not.toBeNull();

  guard = 0;
  while (host.state.match.mg && guard < 20) {
    hostTick(controllers, 2000);
    guard += 1;
  }
  expect(host.state.match.mg).toBeNull();
  expect(host.state.match.phase).toBe("board");
}

describe("pesta-bintang online transport", () => {
  it("applies each of the four seats' intents and keeps every view in sync", () => {
    const { controllers, host } = setup();
    const acted = new Set<number>();
    for (let guard = 0; guard < 40 && acted.size < 4; guard += 1) {
      acted.add(playTurn(controllers));
      expectSynced(controllers);
    }
    expect([...acted].sort()).toEqual([0, 1, 2, 3]);
    expect(host.state.match.order).toHaveLength(4);
    expect(host.state.names).toEqual(["Ana", "Budi", "Cici", "Dodi"]);
  });

  it("rejects out-of-turn and illegal intents without changing the host state", () => {
    const { pair, controllers, host } = setup();
    const turn = host.state.turn;
    expect(turn).toBeGreaterThanOrEqual(0);
    const wrongSeat = (turn + 1) % 4;
    const before = JSON.stringify(pair.state());

    sendAs(controllers, wrongSeat, { t: "roll" });
    expect(JSON.stringify(pair.state())).toBe(before);

    sendAs(controllers, turn, { t: "roll" });
    const afterRoll = JSON.stringify(pair.state());
    expect(afterRoll).not.toBe(before);

    sendAs(controllers, turn, { t: "roll" });
    expect(JSON.stringify(pair.state())).toBe(afterRoll);

    sendAs(controllers, wrongSeat, { t: "tick", ms: 1000 });
    expect(JSON.stringify(pair.state())).toBe(afterRoll);
  });

  it("keeps the host running while a peer is away, then catches it up on reconnect", async () => {
    const { pair, controllers, host } = setup();
    const order = [...host.state.match.order];
    const victim = order[0];
    if (victim === undefined) throw new Error("missing turn order");

    playTurn(controllers);
    const uid = pair.peers[victim]?.uid;
    if (!uid) throw new Error("missing victim peer");
    pair.disconnectPeer(uid);

    for (let index = 1; index < order.length; index += 1) {
      playTurn(controllers);
      expectSynced(controllers.filter((_, seat) => seat !== victim));
    }
    driveMinigame(controllers);

    const room = pair.reconnectPeer(uid);
    const fresh = new PestaOnline(room, { seed: SEED });
    await tick();
    expect(fresh.state).toEqual(host.state);
    controllers[victim] = fresh;

    expect(host.state.match.current).toBe(victim);
    const before = JSON.stringify(host.state);
    fresh.send({ t: "roll" });
    expect(JSON.stringify(host.state)).not.toBe(before);
    expectSynced(controllers);
  });

  it("drives a minigame from intro to play to results through the host state", () => {
    const { controllers, host } = setup();
    driveToMinigame(controllers);
    const started = host.state.match.mg;
    expect(started?.phase).toBe("intro");

    const guest = 1;
    const frozen = JSON.stringify(host.state);
    sendAs(controllers, guest, { t: "tick", ms: 1000 });
    expect(JSON.stringify(host.state)).toBe(frozen);

    let guard = 0;
    while (host.state.match.mg?.phase === "intro" && guard < 20) {
      hostTick(controllers, 1000);
      guard += 1;
    }
    expect(host.state.match.mg?.phase).toBe("play");
    expectSynced(controllers);

    const mg = host.state.match.mg;
    if (!mg) throw new Error("minigame missing");
    const def = miniGameDef(mg.id);
    const local = controllers[0]?.seat ?? 0;
    const before = JSON.stringify(host.state);
    if (def?.engine === "memory") sendAs(controllers, local, { t: "seq", v: mg.seq[0] ?? 0 });
    else if (def?.engine === "lane") sendAs(controllers, local, { t: "lane", v: 1 });
    else if (def?.engine === "bomb") {
      if (mg.solo === local) sendAs(controllers, local, { t: "guess", v: mg.group[0] ?? 0 });
      else sendAs(controllers, local, { t: "press" });
    } else sendAs(controllers, local, { t: "press" });
    expect(JSON.stringify(host.state)).not.toBe(before);

    guard = 0;
    while (host.state.match.mg?.phase === "play" && guard < 400) {
      hostTick(controllers, 2000);
      guard += 1;
    }
    expect(host.state.match.mg?.phase).toBe("done");
    expect(host.state.match.mg?.results).not.toBeNull();
    expect(host.state.match.mg?.headline.length).toBeGreaterThan(0);
    expectSynced(controllers);
  });
});
