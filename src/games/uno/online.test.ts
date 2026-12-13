import { describe, expect, it, vi } from "vitest";
import {
  canPlay,
  createRound,
  isWild,
  mulberry32,
  topCard,
  type UnoCard,
  type UnoState,
} from "./logic";
import { mergeOwnHand, redactState, type UnoOnlineBridge } from "./online";
import { UnoSession } from "./session";

function bridge(overrides: Partial<UnoOnlineBridge> = {}): UnoOnlineBridge {
  return {
    seat: 0,
    isHost: true,
    code: "ABC123",
    names: ["Ana", "Budi", "Cici", "Dodi"],
    playerCount: 4,
    send: vi.fn(),
    publish: vi.fn(),
    ...overrides,
  };
}

describe("uno online data", () => {
  it("keeps hand and deck sizes but hides every face", () => {
    const state = createRound({ seed: 123, nPlayers: 4, skill: 1 });
    const publicState = redactState(state);

    expect(publicState.players.map((player) => player.hand.length)).toEqual(
      state.players.map((player) => player.hand.length),
    );
    expect(publicState.deck).toHaveLength(state.deck.length);
    expect(publicState.players.every((player) => player.hand.every((card) => card.rank === -1))).toBe(
      true,
    );
    expect(publicState.deck.every((card) => card.rank === -1)).toBe(true);
    expect(publicState.discard).toEqual(state.discard);
  });

  it("restores only the viewer's hand", () => {
    const state = createRound({ seed: 123, nPlayers: 3, skill: 1 });
    const publicState = redactState(state);
    const hand = state.players[2]?.hand ?? [];
    const merged = mergeOwnHand(publicState, 2, hand);

    expect(merged.players[2]?.hand).toEqual(hand);
    expect(merged.players[0]?.hand).toEqual(publicState.players[0]?.hand);
  });
});

describe("uno online session", () => {
  it("lets the host publish a round and validate actions", () => {
    const online = bridge();
    const session = new UnoSession({}, mulberry32(7));
    session.setOnline(online);
    session.startOnlineRound();

    expect(online.publish).toHaveBeenCalledTimes(1);
    const published = (online.publish as ReturnType<typeof vi.fn>).mock.calls[0]?.[0] as UnoState;
    expect(published.nPlayers).toBe(4);

    const seat = published.turn;
    const player = published.players[seat];
    const index = player?.hand.findIndex((card) => canPlay(card, topCard(published), published.currentColor)) ?? -1;
    if (index >= 0) {
      const card = player?.hand[index] as UnoCard;
      session.applyOnlineAction(
        { type: "play", index, ...(isWild(card) ? { color: "red" as const } : {}) },
        seat,
      );
    } else {
      session.applyOnlineAction({ type: "draw" }, seat);
    }

    expect(online.publish).toHaveBeenCalledTimes(2);
  });

  it("sends guest intents without mutating the local state", () => {
    const online = bridge({ seat: 1, isHost: false, names: ["Ana", "Budi"], playerCount: 2 });
    const session = new UnoSession({}, mulberry32(11));
    session.setOnline(online);

    const deal = createRound({ seed: 5, nPlayers: 2, skill: 1 });
    const publicState = redactState({ ...deal, turn: 1 });
    const ownHand = deal.players[1]?.hand ?? [];
    session.applyPublishedState(publicState, ownHand);

    expect(session.hand).toEqual(ownHand);
    const before = session.state;
    const index = ownHand.findIndex((card) =>
      canPlay(card, topCard(publicState), publicState.currentColor),
    );
    if (index >= 0) {
      expect(session.playCard(index)).toBe(true);
      expect(online.send).toHaveBeenCalledWith({ type: "play", index });
    } else {
      expect(session.drawCard()).toBe(true);
      expect(online.send).toHaveBeenCalledWith({ type: "draw" });
    }
    expect(session.state).toBe(before);
  });
});
