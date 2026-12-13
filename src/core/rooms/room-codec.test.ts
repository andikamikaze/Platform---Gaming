import { describe, expect, it } from "vitest";
import { decodeRoomValue, encodeRoomValue } from "./room-codec";

describe("room codec", () => {
  it("round-trips nested arrays that Firestore rejects", () => {
    const board = { grid: [[1, 2], [3, 4]], turn: 0, last: { row: 1, col: 0 } };
    const encoded = encodeRoomValue(board);
    expect(typeof encoded).toBe("string");
    expect(decodeRoomValue(encoded)).toEqual(board);
  });

  it("keeps primitives and null", () => {
    expect(decodeRoomValue(encodeRoomValue(null))).toBeNull();
    expect(decodeRoomValue(encodeRoomValue(7))).toBe(7);
    expect(decodeRoomValue(encodeRoomValue("x"))).toBe("x");
  });

  it("accepts legacy plain-object payloads", () => {
    expect(decodeRoomValue({ score: 3 })).toEqual({ score: 3 });
  });

  it("returns null for corrupt JSON", () => {
    expect(decodeRoomValue("{broken")).toBeNull();
  });
});
