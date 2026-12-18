import { describe, expect, it } from "vitest";
import { START_MONEY } from "./logic";
import { BorderDeskSession, loadProgress, type StorageLike } from "./session";

class MemoryStorage implements StorageLike {
  private readonly data = new Map<string, string>();

  getItem(key: string): string | null {
    return this.data.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    this.data.set(key, value);
  }

  removeItem(key: string): void {
    this.data.delete(key);
  }
}

function correctDecision(session: BorderDeskSession): "approve" | "deny" {
  return session.current?.truth.bad ? "deny" : "approve";
}

function wrongDecision(session: BorderDeskSession): "approve" | "deny" {
  return session.current?.truth.bad ? "approve" : "deny";
}

describe("border-desk session", () => {
  it("starts a fresh campaign at day 1", () => {
    const session = new BorderDeskSession(new MemoryStorage());
    expect(session.day).toBe(1);
    expect(session.money).toBe(START_MONEY);
    expect(session.score).toBe(0);
    expect(session.phase).toBe("brief");
    expect(session.plan.apps).toHaveLength(3);
  });

  it("runs a full day and pays wages, penalties, bonus and living costs", () => {
    const storage = new MemoryStorage();
    const session = new BorderDeskSession(storage);
    session.beginDay();
    expect(session.phase).toBe("work");
    expect(session.remainingMs).toBe(session.plan.timeLimit * 1000);

    const apps = session.plan.apps.length;
    while (session.phase === "work") {
      const outcome = session.decide(correctDecision(session));
      expect(outcome?.ok).toBe(true);
    }
    expect(session.correct).toBe(apps);
    expect(session.mistakes).toBe(0);
    expect(session.phase).toBe("dayEnd");
    const report = session.report;
    expect(report).not.toBeNull();
    expect(report?.bonus).toBe(10);
    expect(report?.wage).toBe(apps * session.plan.pay);
    expect(session.money).toBe(START_MONEY + (report?.net ?? 0));

    const saved = loadProgress(storage);
    expect(saved.day).toBe(2);
    expect(saved.money).toBe(session.money);
    expect(saved.score).toBe(session.score);

    session.nextDay();
    expect(session.day).toBe(2);
    expect(session.phase).toBe("brief");
  });

  it("fines mistakes and can end the run when credits go negative", () => {
    const session = new BorderDeskSession(new MemoryStorage());
    session.money = 0;
    session.beginDay();
    while (session.phase === "work") session.decide(wrongDecision(session));
    expect(session.mistakes).toBe(session.plan.apps.length);
    expect(session.phase).toBe("over");
    expect(session.money).toBeLessThan(0);
  });

  it("times an applicant out when the clock hits zero", () => {
    const session = new BorderDeskSession(new MemoryStorage());
    session.beginDay();
    const first = session.current;
    const timedOut = session.tick(session.plan.timeLimit * 1000 + 10);
    expect(timedOut).toBe(true);
    expect(session.feedback?.text).toBe("Waktu habis.");
    expect(session.current).not.toBe(first);
    expect(session.remainingMs).toBe(session.plan.timeLimit * 1000);

    session.pause(true);
    expect(session.tick(5000)).toBe(false);
    expect(session.remainingMs).toBe(session.plan.timeLimit * 1000);
  });

  it("marks cheat runs and keeps the best score only for clean runs", () => {
    const storage = new MemoryStorage();
    const session = new BorderDeskSession(storage);
    session.beginDay();
    session.toggleHint();
    expect(session.hint).toBe(true);
    expect(session.cheated).toBe(true);
    while (session.phase === "work") session.decide(correctDecision(session));
    expect(session.best).toBe(0);

    const clean = new BorderDeskSession(new MemoryStorage());
    clean.beginDay();
    while (clean.phase === "work") clean.decide(correctDecision(clean));
    expect(clean.best).toBe(clean.score);
  });

  it("restarts the current day from its starting credits", () => {
    const session = new BorderDeskSession(new MemoryStorage());
    session.beginDay();
    const startMoney = session.money;
    const startScore = session.score;
    session.decide(wrongDecision(session));
    expect(session.score).toBeLessThan(startScore);
    session.restart();
    expect(session.phase).toBe("brief");
    expect(session.money).toBe(startMoney);
    expect(session.score).toBe(startScore);
    expect(session.mistakes).toBe(0);
  });

  it("wipes saved progress and starts over at day 1 on new game", () => {
    const storage = new MemoryStorage();
    storage.setItem(
      "gamespace.v2.border-desk",
      JSON.stringify({ schema: 1, day: 6, money: 120, score: 300, best: 300 }),
    );
    const session = new BorderDeskSession(storage);
    expect(session.day).toBe(6);
    expect(session.best).toBe(300);

    session.newGame();
    expect(session.day).toBe(1);
    expect(session.money).toBe(START_MONEY);
    expect(session.score).toBe(0);
    expect(session.best).toBe(0);
    expect(session.phase).toBe("brief");

    const saved = loadProgress(storage);
    expect(saved.day).toBe(1);
    expect(saved.money).toBe(START_MONEY);
    expect(saved.score).toBe(0);
    expect(saved.best).toBe(0);
  });
});
