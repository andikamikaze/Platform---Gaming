import { describe, expect, it } from "vitest";
import { isSignalMessage } from "./webrtc-signal";

describe("isSignalMessage", () => {
  it("accepts the three signaling kinds", () => {
    for (const kind of ["offer", "answer", "ice"] as const) {
      expect(isSignalMessage({ from: "a", to: "b", kind, payload: {}, at: 1 })).toBe(true);
    }
  });

  it("rejects malformed entries from RTDB", () => {
    expect(isSignalMessage(null)).toBe(false);
    expect(isSignalMessage({ from: "a", to: "b", kind: "candidate", at: 1 })).toBe(false);
    expect(isSignalMessage({ from: "a", kind: "offer", at: 1 })).toBe(false);
    expect(isSignalMessage({ from: "a", to: "b", kind: "offer" })).toBe(false);
  });
});
