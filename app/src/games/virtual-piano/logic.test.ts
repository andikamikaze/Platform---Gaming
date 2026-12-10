import { describe, expect, it } from "vitest";
import {
  BASE_MAX,
  BASE_MIN,
  CODE,
  HIGH,
  KEYMAP,
  LABEL,
  LOW,
  MISTAKES,
  allowedMistakes,
  buildKeys,
  challengeAccuracy,
  challengeKeyMap,
  classicSong,
  countLevelSolutions,
  generateEndlessLevel,
  getLevelDef,
  hslToColor,
  isBlack,
  isBlackMidi,
  isWellFormedLevel,
  midiToName,
  nameOf,
  noteFreq,
  noteToMidi,
  normalizeLevelDef,
  parseMelody,
  parseRef,
  pc,
  PUBLIC_SONGS,
  vpSeeded,
} from "./logic";

describe("virtual-piano rules", () => {
  it("parses note names into midi like the legacy game", () => {
    expect(noteToMidi("C4")).toBe(60);
    expect(noteToMidi("A#3")).toBe(58);
    expect(noteToMidi("C6")).toBe(84);
    expect(noteToMidi("H4")).toBeNull();
    expect(noteToMidi("C")).toBeNull();
    expect(midiToName(60)).toBe("C4");
    expect(midiToName(58)).toBe("A#3");
    expect(nameOf(61)).toBe("C\u266f4");
    expect(pc(61)).toBe(1);
    expect(isBlackMidi(61)).toBe(true);
    expect(isBlackMidi(60)).toBe(false);
    expect(isBlack("C#4")).toBe(true);
    expect(isBlack("C4")).toBe(false);
  });

  it("keeps the legacy frequency formula", () => {
    expect(noteFreq(69)).toBe(440);
    expect(noteFreq("A4")).toBe(440);
    expect(noteFreq("C4")).toBeCloseTo(261.63, 1);
    expect(noteFreq("bad")).toBeNull();
  });

  it("builds the 24-key classic keyboard", () => {
    const keys = buildKeys(4);
    expect(keys).toHaveLength(24);
    expect(keys[0]).toEqual({ note: "C4", black: false });
    expect(keys[1]).toEqual({ note: "C#4", black: true });
    expect(keys[23]?.note).toBe("B5");
    expect(keys[23]?.black).toBe(false);
    expect(buildKeys(BASE_MIN)[0]?.note).toBe("C3");
    expect(buildKeys(BASE_MAX)[0]?.note).toBe("C5");
    const letters = challengeKeyMap();
    expect(letters.get("a")).toBe(60);
    expect(letters.get("p")).toBe(77);
  });

  it("parses legacy melody notation", () => {
    expect(parseRef("C4")).toBe(60);
    expect(parseRef("Bb3")).toBe(58);
    expect(parseRef("-")).toBeNull();
    expect(parseRef(undefined)).toBeNull();
    expect(parseMelody("C4:1 -:0.5 E4:1.5")).toEqual([
      ["C4", 1],
      [null, 0.5],
      ["E4", 1.5],
    ]);
  });

  it("keeps the public melody data", () => {
    expect(PUBLIC_SONGS).toHaveLength(4);
    expect(PUBLIC_SONGS[0]?.title).toBe("Ode to Joy");
    expect(PUBLIC_SONGS[1]?.title).toBe("F\u00fcr Elise");
    expect(PUBLIC_SONGS[2]?.title).toBe("Twinkle, Twinkle, Little Star");
    expect(PUBLIC_SONGS[3]?.title).toBe("Gymnop\u00e9die No. 1");
    for (const song of PUBLIC_SONGS) {
      expect(song.ev.length).toBeGreaterThan(0);
      expect(song.len).toBeGreaterThan(0);
      expect(
        song.ev.every((event) => Number.isFinite(event.t) && event.n >= 24 && event.n <= 96),
      ).toBe(true);
    }
    const classic = classicSong("First Keys", ["C4", "D4"]);
    expect(classic.title).toBe("First Keys (Classic)");
    expect(classic.ev).toHaveLength(2);
    expect(classic.len).toBe(2);
  });

  it("seeds deterministically", () => {
    const first = vpSeeded(123);
    const second = vpSeeded(123);
    const values = [first(), first(), first()];
    expect([second(), second(), second()]).toEqual(values);
    expect(vpSeeded(124)()).not.toBe(values[0]);
  });

  it("generates deterministic endless levels inside the keyboard range", () => {
    for (const n of [101, 102, 150, 250, 999]) {
      const a = generateEndlessLevel(n);
      const b = generateEndlessLevel(n);
      expect(a).toEqual(b);
      expect(isWellFormedLevel(a)).toBe(true);
      expect(a.endless).toBe(true);
      expect(a.notes.length).toBeGreaterThanOrEqual(24);
      expect(a.notes.length).toBeLessThanOrEqual(40);
      for (const note of a.notes) {
        const midi = noteToMidi(note) ?? -1;
        expect(midi).toBeGreaterThanOrEqual(LOW);
        expect(midi).toBeLessThanOrEqual(HIGH);
      }
    }
    expect(generateEndlessLevel(101)).not.toEqual(generateEndlessLevel(102));
  });

  it("reads static levels and falls through to the generator", () => {
    const raw = [{ name: "One", bpm: 60, windowMs: 400, targetScore: 60, notes: ["C4"] }];
    expect(getLevelDef(1, raw).name).toBe("One");
    expect(getLevelDef(101, raw).endless).toBe(true);
    expect(getLevelDef(0, raw).name).toBe("One");
  });

  it("normalizes and validates levels", () => {
    const level = normalizeLevelDef(
      { name: "", bpm: 999, windowMs: 10, targetScore: 200, notes: ["C4", "nope", "C6"] },
      7,
    );
    expect(level.notes).toEqual(["C4", "C6"]);
    expect(level.bpm).toBe(240);
    expect(level.windowMs).toBe(60);
    expect(level.targetScore).toBe(100);
    expect(level.name).toBe("Level 7");
    expect(level.endless).toBe(false);
    expect(isWellFormedLevel(level)).toBe(true);
    expect(countLevelSolutions(level)).toBe(1);

    const empty = normalizeLevelDef({}, 5);
    expect(empty.notes).toEqual(["C4", "D4", "E4"]);
    expect(normalizeLevelDef({}, 105).endless).toBe(true);

    expect(isWellFormedLevel({ ...level, notes: [] })).toBe(false);
    expect(isWellFormedLevel({ ...level, notes: ["C7"] })).toBe(false);
    expect(isWellFormedLevel({ ...level, bpm: 10 })).toBe(false);
    expect(isWellFormedLevel({ ...level, windowMs: 5000 })).toBe(false);
    expect(isWellFormedLevel({ ...level, targetScore: 0 })).toBe(false);
    expect(isWellFormedLevel({ ...level, name: " " })).toBe(false);
    expect(countLevelSolutions({ ...level, notes: [] })).toBe(0);
  });

  it("keeps the legacy miss allowance and accuracy math", () => {
    expect(MISTAKES).toBe(3);
    expect(allowedMistakes(4, 55)).toBe(2);
    expect(allowedMistakes(4, 100)).toBe(1);
    expect(allowedMistakes(4, 0)).toBe(4);
    expect(allowedMistakes(0, 55)).toBe(1);
    expect(challengeAccuracy(0, 4)).toBe(0);
    expect(challengeAccuracy(2, 4)).toBe(50);
    expect(challengeAccuracy(4, 4)).toBe(100);
    expect(challengeAccuracy(2, 0)).toBe(0);
  });

  it("maps pitch hues to stable phaser colours", () => {
    expect(CODE.KeyZ).toBe(48);
    expect(KEYMAP.a).toBe(0);
    expect(LABEL[60]).toBe("Q");
    expect(hslToColor(0, 100, 50)).toBe(0xff0000);
    expect(hslToColor(120, 100, 50)).toBe(0x00ff00);
    expect(hslToColor(240, 100, 50)).toBe(0x0000ff);
  });
});
