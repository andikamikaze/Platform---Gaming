import { describe, expect, it } from "vitest";
import {
  ENDING_META,
  ENDING_TYPES,
  choicesOf,
  levelIsWin,
  nodeAt,
  reachableEndings,
  targetLabel,
  validateChatLevel,
  type ChatLevel,
} from "./logic";
import { LEGACY_LEVELS } from "./levels";

function cloneLevel(level: ChatLevel): ChatLevel {
  return JSON.parse(JSON.stringify(level)) as ChatLevel;
}

function firstLevel(): ChatLevel {
  const level = LEGACY_LEVELS[0];
  if (!level) throw new Error("missing first legacy level");
  return level;
}

describe("salah-sambung rules", () => {
  it("keeps all 100 legacy cases structurally valid", () => {
    expect(LEGACY_LEVELS).toHaveLength(100);
    for (const level of LEGACY_LEVELS) {
      expect(validateChatLevel(level), `level ${level.id}`).toEqual([]);
    }
  });

  it("resolves nodes and their choices", () => {
    const level = firstLevel();
    const start = nodeAt(level, level.startNode);
    if (!start) throw new Error("missing start node");
    expect(choicesOf(start)).toHaveLength(2);
    expect(choicesOf(start)[0]?.text).toBe("Salah nomor.");
    expect(nodeAt(level, "node-yang-tidak-ada")).toBeNull();
  });

  it("only counts target endings as wins", () => {
    const level = firstLevel();
    expect(levelIsWin(level, "safe")).toBe(true);
    expect(levelIsWin(level, "neutral")).toBe(false);
    expect(levelIsWin(level, "bad")).toBe(false);
    expect(levelIsWin(level, null)).toBe(false);
    expect(targetLabel(level)).toBe("SELAMAT");
    expect(ENDING_TYPES.map((ending) => ENDING_META[ending].label)).toEqual(["SELAMAT", "NETRAL", "BURUK"]);
  });

  it("reaches every declared target ending", () => {
    for (const level of LEGACY_LEVELS) {
      const reachable = reachableEndings(level);
      for (const target of level.targetEndings) {
        expect(reachable, `level ${level.id} target ${target}`).toContain(target);
      }
    }
  });

  it("walks level 1 down the safe path", () => {
    const level = firstLevel();
    const path = ["salah_nomor", "kamu_siapa", "jangan_bicara", "maaf"];
    let id = level.startNode;
    for (const next of path) {
      const current = nodeAt(level, id);
      if (!current) throw new Error(`missing node ${id}`);
      expect(choicesOf(current).some((choice) => choice.next === next), `${id} -> ${next}`).toBe(true);
      id = next;
    }
    const endingNode = nodeAt(level, id);
    expect(endingNode?.ending).toBe("safe");
    expect(levelIsWin(level, endingNode?.ending ?? null)).toBe(true);
  });

  it("rejects broken graphs", () => {
    const dangling = cloneLevel(firstLevel());
    const start = dangling.nodes[dangling.startNode];
    if (!start?.choices?.[0]) throw new Error("missing start choices");
    start.choices[0].next = "missing-node";
    expect(validateChatLevel(dangling).some((error) => error.includes("target choice tidak ada"))).toBe(true);

    const endingWithChoices = cloneLevel(firstLevel());
    const endingId = Object.keys(endingWithChoices.nodes).find((id) => endingWithChoices.nodes[id]?.ending);
    const endingNode = endingId ? endingWithChoices.nodes[endingId] : undefined;
    if (!endingId || !endingNode) throw new Error("missing ending node");
    endingNode.choices = [{ text: "Lagi", next: endingWithChoices.startNode }];
    expect(validateChatLevel(endingWithChoices).some((error) => error.includes("ending punya choices"))).toBe(true);

    const noTargets = cloneLevel(firstLevel());
    noTargets.targetEndings = [];
    expect(validateChatLevel(noTargets)).toContain("targetEndings kosong");
  });
});
