import { describe, expect, it } from "vitest";
import { classifyResultText } from "./outcome";

describe("result classifier", () => {
  it("recognizes wins in Indonesian and English", () => {
    expect(classifyResultText("Victory!")).toBe("win");
    expect(classifyResultText("Kamu menang!")).toBe("win");
    expect(classifyResultText("You win - score 1200")).toBe("win");
  });

  it("recognizes losses", () => {
    expect(classifyResultText("Game over")).toBe("lose");
    expect(classifyResultText("Kalah. Coba lagi.")).toBe("lose");
    expect(classifyResultText("Defeat")).toBe("lose");
    expect(classifyResultText("You crashed into the wall. Try again")).toBe("lose");
  });

  it("returns null when the text is ambiguous", () => {
    expect(classifyResultText("")).toBeNull();
    expect(classifyResultText("Selesai")).toBeNull();
    expect(classifyResultText("Skor akhir: 100")).toBeNull();
    expect(classifyResultText("Kamu bisa menang atau kalah")).toBeNull();
  });
});
