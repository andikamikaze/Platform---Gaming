import { describe, expect, it } from "vitest";
import { SalahSambungSession, type EndingResult } from "./session";

function play(session: SalahSambungSession, indexes: readonly number[]): void {
  session.revealNow();
  for (const index of indexes) {
    expect(session.choose(index)).toBe(true);
    session.revealNow();
  }
}

/* Level 1: start -> salah_nomor -> kamu_siapa -> jangan_bicara -> maaf (safe). */
const SAFE_PATH = [0, 0, 1, 0] as const;
/* Level 1: start -> salah_nomor -> kamu_siapa -> kecelakaan (bad). */
const BAD_PATH = [0, 0, 0] as const;

describe("salah-sambung session", () => {
  it("starts level 1 in the typing state and reveals the opener", () => {
    const session = new SalahSambungSession();
    expect(session.levelIndex).toBe(1);
    expect(session.isTyping).toBe(true);
    expect(session.messages).toHaveLength(0);
    expect(session.tick(899)).toBe(false);
    expect(session.tick(1)).toBe(true);
    expect(session.messages).toHaveLength(1);
    expect(session.messages[0]?.sender).toBe("unknown");
    expect(session.choices).toHaveLength(2);
  });

  it("locks choices while the reply is typing", () => {
    const session = new SalahSambungSession();
    session.revealNow();
    expect(session.choose(0)).toBe(true);
    expect(session.messages[1]?.sender).toBe("player");
    expect(session.isTyping).toBe(true);
    expect(session.choose(0)).toBe(false);
    expect(session.tick(5000)).toBe(true);
    expect(session.messages).toHaveLength(3);
    expect(session.choices.length).toBeGreaterThan(0);
  });

  it("records a win on a target ending and unlocks the next level", () => {
    const results: EndingResult[] = [];
    const session = new SalahSambungSession({ onEnding: (result) => results.push(result) });
    play(session, SAFE_PATH);
    expect(session.ending).toBe("safe");
    expect(session.win).toBe(true);
    expect(session.unlocked).toBe(2);
    expect(results.at(-1)).toMatchObject({ level: 1, ending: "safe", win: true, unlocked: 2 });
  });

  it("does not unlock on a bad ending", () => {
    const session = new SalahSambungSession();
    play(session, BAD_PATH);
    expect(session.ending).toBe("bad");
    expect(session.win).toBe(false);
    expect(session.unlocked).toBe(1);
  });

  it("restarts the same level and advances to the next", () => {
    const session = new SalahSambungSession();
    session.revealNow();
    session.restart();
    expect(session.levelIndex).toBe(1);
    expect(session.messages).toHaveLength(0);
    expect(session.isTyping).toBe(true);

    session.next();
    expect(session.levelIndex).toBe(2);
    expect(session.chat.name).toBe("Pesan Tengah Malam");
  });
});
