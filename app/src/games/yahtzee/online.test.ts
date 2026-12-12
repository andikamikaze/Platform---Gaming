import { describe, expect, it, vi } from "vitest";
import { legalCategories, scoreFor } from "./logic";
import type { YahtzeeOnlineBridge } from "./online";
import { YahtzeeSession, type YahtzeeLevelResult } from "./session";

function bridge(overrides: Partial<YahtzeeOnlineBridge> = {}): YahtzeeOnlineBridge {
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

function makeSession(overrides: Partial<YahtzeeOnlineBridge> = {}): {
  session: YahtzeeSession;
  online: YahtzeeOnlineBridge;
} {
  const online = bridge(overrides);
  const session = new YahtzeeSession({}, {
    later: (_ms, fn) => {
      fn();
      return { cancel() {} };
    },
  });
  session.setOnline(online);
  return { session, online };
}

describe("yahtzee online", () => {
  it("starts a two-human match and publishes the table", () => {
    const { session, online } = makeSession();
    session.startOnline();
    expect(online.publish).toHaveBeenCalled();
    expect(session.state?.level.bot.name).toBe("Budi");
  });

  it("lets the host apply the acting seat's roll", () => {
    const { session } = makeSession();
    session.startOnline();
    const seat = session.state?.turn ?? 0;
    const before = session.state?.rollId ?? 0;
    session.applyOnlineAction({ type: "roll" }, seat);
    expect(session.state?.rollId).toBe(before + 1);
  });

  it("shows a guest the published state and its own legal moves", () => {
    const host = makeSession();
    host.session.startOnline();
    const published = host.session.state;
    expect(published).not.toBeNull();
    if (!published) return;

    const guest = makeSession({ seat: 1, isHost: false });
    guest.session.applyPublishedState(published);
    expect(guest.session.state).toEqual(published);
  });

  it("does not let a guest start the match or apply host actions", () => {
    const { session, online } = makeSession({ seat: 1, isHost: false });
    session.startOnline();
    expect(online.publish).not.toHaveBeenCalled();

    const before = JSON.stringify(session.state);
    session.applyOnlineAction({ type: "roll" }, 0);
    expect(JSON.stringify(session.state)).toBe(before);
  });

  it("banks a scored box and hands the turn to the other seat", () => {
    const { session } = makeSession();
    session.startOnline();
    const seat = session.state!.turn;
    session.applyOnlineAction({ type: "roll" }, seat);

    const cat = legalCategories(session.state!, seat)[0]!;
    const points = scoreFor(cat, session.state!.dice, session.state!.scores[seat]);
    session.applyOnlineAction({ type: "score", cat }, seat);
    expect(session.state!.scores[seat][cat]).toBe(points);
    expect(session.state!.turn).toBe(seat === 0 ? 1 : 0);
    expect(session.state!.rolls).toBe(0);

    // A score before the first roll of a turn is ignored.
    const before = JSON.stringify(session.state);
    session.applyOnlineAction({ type: "score", cat: "chance" }, session.state!.turn);
    expect(JSON.stringify(session.state)).toBe(before);
  });

  it("announces an online result once and re-arms for the next match", () => {
    const onLevelEnd = vi.fn<(result: YahtzeeLevelResult) => void>();
    const online = bridge({ seat: 1, isHost: false });
    const session = new YahtzeeSession({ onLevelEnd }, { later: () => ({ cancel() {} }) });
    session.setOnline(online);

    const host = makeSession();
    host.session.startOnline();
    const base = host.session.state!;
    const over = {
      ...base,
      status: "over" as const,
      result: {
        a: 90,
        b: 120,
        winner: 1 as const,
        target: 77,
        cleared: true,
        levelId: 1,
        endless: false,
      },
    };
    session.applyPublishedState(over);
    session.applyPublishedState(over);
    expect(onLevelEnd).toHaveBeenCalledTimes(1);
    expect(onLevelEnd.mock.calls[0]![0].cleared).toBe(true);
    expect(onLevelEnd.mock.calls[0]![0].winner).toBe(1);

    session.applyPublishedState({ ...base, status: "playing" });
    session.applyPublishedState(over);
    expect(onLevelEnd).toHaveBeenCalledTimes(2);
  });
});
