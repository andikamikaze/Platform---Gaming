/*
 * Pure Salah Sambung rules. No Phaser, no DOM: the campaign validator, the
 * session state machine, the scene and the tests share these definitions.
 */

export type EndingType = "safe" | "neutral" | "bad";

export const ENDING_TYPES: readonly EndingType[] = ["safe", "neutral", "bad"];

export interface EndingMeta {
  label: string;
  title: string;
  color: string;
}

/** Ported from the legacy ENDING_META table. */
export const ENDING_META: Record<EndingType, EndingMeta> = {
  safe: { label: "SELAMAT", title: "ENDING SELAMAT", color: "#22c55e" },
  neutral: { label: "NETRAL", title: "ENDING NETRAL", color: "#f59e0b" },
  bad: { label: "BURUK", title: "GAME OVER", color: "#ef4444" },
};

export interface ChatChoice {
  text: string;
  next: string;
}

export interface ChatNode {
  msg: string;
  choices?: ChatChoice[];
  ending?: EndingType;
}

/** One conversation case: the legacy LEVELS entry shape. */
export interface ChatLevel {
  id: number;
  name: string;
  startNode: string;
  targetEndings: EndingType[];
  hint: string;
  note: string;
  nodes: Record<string, ChatNode>;
  endless?: boolean;
}

export function isEndingType(value: unknown): value is EndingType {
  return typeof value === "string" && (ENDING_TYPES as readonly string[]).includes(value);
}

/* --------------------------- seeded randomness --------------------------- */

/** mulberry32: small, fast, deterministic across runs and platforms. */
export function createSeededRandom(seed: number): () => number {
  let value = seed >>> 0;
  return () => {
    value = (value + 0x6d2b79f5) >>> 0;
    let t = value;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function endingMeta(ending: EndingType): EndingMeta {
  return ENDING_META[ending];
}

export function nodeAt(level: ChatLevel, nodeId: string): ChatNode | null {
  return level.nodes[nodeId] ?? null;
}

export function choicesOf(node: ChatNode): readonly ChatChoice[] {
  return node.choices ?? [];
}

/** A level is won only when the reached ending is one of its targets. */
export function levelIsWin(level: ChatLevel, ending: EndingType | null): boolean {
  return ending !== null && level.targetEndings.includes(ending);
}

export function targetLabel(level: ChatLevel): string {
  return level.targetEndings.map((target) => ENDING_META[target].label).join(" / ");
}

/** Every ending type reachable from the start node, in canonical order. */
export function reachableEndings(level: ChatLevel): EndingType[] {
  const seen = new Set<string>();
  const found = new Set<EndingType>();
  const queue: string[] = [level.startNode];

  while (queue.length > 0) {
    const id = queue.shift();
    if (id === undefined || seen.has(id)) continue;
    seen.add(id);
    const node = level.nodes[id];
    if (!node) continue;
    if (node.ending) {
      found.add(node.ending);
      continue;
    }
    for (const choice of node.choices ?? []) {
      if (!seen.has(choice.next)) queue.push(choice.next);
    }
  }

  return ENDING_TYPES.filter((ending) => found.has(ending));
}

/**
 * Structural audit for one case, ported from the legacy validateLevel():
 * every node resolves, every choice points at a real node and every target
 * ending is reachable from the start node.
 */
export function validateChatLevel(level: ChatLevel): string[] {
  const errors: string[] = [];
  if (!level || typeof level !== "object") return ["level bukan object"];
  if (!Number.isInteger(level.id) || level.id < 1) errors.push("id level tidak valid");
  if (!level.name) errors.push("nama level kosong");

  const nodes = level.nodes;
  if (!nodes || typeof nodes !== "object") return [...errors, "nodes kosong"];
  if (!nodes[level.startNode]) errors.push(`startNode tidak ada: ${level.startNode}`);

  if (!Array.isArray(level.targetEndings) || level.targetEndings.length === 0) {
    errors.push("targetEndings kosong");
  } else {
    for (const target of level.targetEndings) {
      if (!isEndingType(target) || target === "bad") {
        errors.push(`targetEnding tidak valid: ${String(target)}`);
      }
    }
  }

  for (const [id, node] of Object.entries(nodes)) {
    if (!node || typeof node !== "object") {
      errors.push(`node rusak: ${id}`);
      continue;
    }
    if (node.ending !== undefined) {
      if (!isEndingType(node.ending)) errors.push(`ending tidak dikenal di ${id}: ${String(node.ending)}`);
      if (!node.msg) errors.push(`ending tanpa pesan: ${id}`);
      if (node.choices && node.choices.length > 0) errors.push(`ending punya choices: ${id}`);
      if (node.ending !== "bad" && !level.targetEndings.includes(node.ending)) {
        errors.push(`ending ${node.ending} di ${id} bukan target dan bukan bad`);
      }
      continue;
    }
    if (!Array.isArray(node.choices) || node.choices.length === 0) {
      errors.push(`dead end tanpa resolusi: ${id}`);
      continue;
    }
    if (node.choices.length > 2) errors.push(`terlalu banyak choice (${node.choices.length}) di ${id}`);
    for (const choice of node.choices) {
      if (!choice || typeof choice.text !== "string" || !choice.text) {
        errors.push(`choice tanpa teks di ${id}`);
      }
      if (!choice || !choice.next || !nodes[choice.next]) {
        errors.push(`target choice tidak ada: ${id} -> ${String(choice?.next)}`);
      }
    }
  }

  const seen = new Set<string>();
  const reachedTargets = new Set<EndingType>();
  const queue: string[] = [level.startNode];
  while (queue.length > 0) {
    const id = queue.shift();
    if (id === undefined || seen.has(id)) continue;
    seen.add(id);
    const node = nodes[id];
    if (!node) continue;
    if (node.ending) {
      if (level.targetEndings.includes(node.ending)) reachedTargets.add(node.ending);
      continue;
    }
    for (const choice of node.choices ?? []) {
      if (nodes[choice.next]) queue.push(choice.next);
    }
  }
  if (reachedTargets.size === 0) errors.push("tidak ada jalur dari startNode ke target ending");
  for (const target of Array.isArray(level.targetEndings) ? level.targetEndings : []) {
    if (!reachedTargets.has(target)) errors.push(`target ending tidak tercapai: ${target}`);
  }
  return errors;
}
