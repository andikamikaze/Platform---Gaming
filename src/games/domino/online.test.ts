import { describe, expect, it, vi } from "vitest";
import { dealRound, mulberry32, playable } from "./logic";
import { mergeOwnHand, redactRound, type DominoOnlineBridge } from "./online";
import { DominoSession } from "./session";

function bridge(overrides: Partial<DominoOnlineBridge> = {}): DominoOnlineBridge {
  return {
    seat: 0,
    isHost: true,
    code: "ABC123",
    names: ["Ana", "Budi"],
    send: vi.fn(),
    publish: vi.fn(),
    ...overrides,
  };
}

describe("domino online data", () => {
  it("keeps sizes but hides hands and the boneyard", () => {
    const deal = dealRound("draw", { seed: 42 });
    const publicRound = redactRound(deal);
    expect(publicRound.hands.map((hand) => hand.length)).toEqual(deal.hands.map((hand) => hand.length));
    expect(publicRound.boneyard).toHaveLength(deal.boneyard.length);
    expect(publicRound.hands[0].every((tile) => tile.a === -1)).toBe(true);
    expect(publicRound.boneyard.every((tile) => tile.a === -1)).toBe(true);
    expect(publicRound.chain).toEqual(deal.chain);
  });

  it("restores only the viewer's hand", () => {
    const deal = dealRound("draw", { seed: 7 });
    const merged = mergeOwnHand(redactRound(deal), 1, deal.hands[1]);
    expect(merged.hands[1]).toEqual(deal.hands[1]);
    expect(merged.hands[0].every((tile) => tile.a === -1)).toBe(true);
  });
});

describe("domino online session", () => {
  it("lets the host deal and apply a guest action", () => {
    const online = bridge();
    const session = new DominoSession({}, mulberry32(3));
    session.setOnline(online);
    session.startOnlineRound();
    expect(online.publish).toHaveBeenCalledTimes(1);

    const published = (online.publish as ReturnType<typeof vi.fn>).mock.calls[0]?.[0] as ReturnType<
      typeof dealRound
    >;
    const seat = published.turn;
    const move = playable(published, seat)[0];
    if (move) {
      session.applyOnlineAction({ type: "play", tileIdx: move.tileIdx, side: move.side }, seat);
    } else {
      session.applyOnlineAction({ type: "draw" }, seat);
    }
    expect(online.publish).toHaveBeenCalledTimes(2);
  });

  it("shows a guest only its own hand", () => {
    const deal = dealRound("draw", { seed: 9 });
    const guest = new DominoSession({}, mulberry32(5));
    guest.setOnline(bridge({ seat: 1, isHost: false }));
    guest.applyPublishedRound(mergeOwnHand(redactRound(deal), 1, deal.hands[1]));

    expect(guest.hand).toEqual(deal.hands[1]);
    expect(guest.state.hands[0].every((tile) => tile.a === -1)).toBe(true);
  });
});
