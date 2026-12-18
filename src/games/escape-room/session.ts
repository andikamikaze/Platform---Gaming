/*
 * Escape Room session: AP, rounds, clues, inventory, containers, progress
 * and cheats. Pure TypeScript (no Phaser, no DOM), so it is unit-testable.
 * Ported from the state machine in Gaming/escape-room.js.
 */
import {
  AP_PER_TURN,
  CONTAINER_REQ,
  ITEM_IDS,
  ITEM_LABEL,
  MAX_ROUNDS,
  NAV_ORDER,
  OBJECT_LABEL,
  emptyItems,
  isCarrier,
  isContainer,
  isFreeCarrier,
  isFreeSource,
  orderText,
  type CarrierId,
  type ContainerId,
  type EscapeRoomLevel,
  type FreeSourceId,
  type ItemId,
  type RoomObjectId,
} from "./logic";
import { CAMPAIGN_LEVELS, levelConfig } from "./levels";
import type { PuzzleDef } from "./puzzles";
import { roomTheme } from "./rooms";

const STORAGE_KEY = "gamespace.v2.escape-room";
const SCHEMA = 3;
const MAX_LEVEL = CAMPAIGN_LEVELS + 9999;

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface EscapeProgress {
  schema: number;
  unlocked: number;
  bestLevel: number;
  bestTurns: number;
}

export type EscapePhase = "ready" | "play" | "over";

export type CheatKey = "clues" | "order" | "items" | "unlock" | "code" | "ap" | "win";

export type FeedbackKind =
  | "info"
  | "clue"
  | "item"
  | "unlock"
  | "deny"
  | "uv"
  | "puzzle"
  | "win"
  | "badcode"
  | "lose";

export interface EscapeFeedback {
  kind: FeedbackKind;
  message: string;
  detail?: string;
  target?: RoomObjectId;
}

function defaultStorage(): StorageLike | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

function freshProgress(): EscapeProgress {
  return { schema: SCHEMA, unlocked: 1, bestLevel: 0, bestTurns: 0 };
}

function clampLevel(value: number): number {
  if (!Number.isFinite(value)) return 1;
  return Math.max(1, Math.min(MAX_LEVEL, Math.floor(value)));
}

export function loadProgress(storage: StorageLike | null): EscapeProgress {
  try {
    const raw = JSON.parse(storage?.getItem(STORAGE_KEY) ?? "null") as Partial<EscapeProgress> | null;
    if (!raw || raw.schema !== SCHEMA) return freshProgress();
    return {
      schema: SCHEMA,
      unlocked: clampLevel(Number(raw.unlocked) || 1),
      bestLevel: Math.max(0, Math.floor(Number(raw.bestLevel) || 0)),
      bestTurns: Math.max(0, Math.floor(Number(raw.bestTurns) || 0)),
    };
  } catch {
    return freshProgress();
  }
}

export function saveProgress(storage: StorageLike | null, progress: EscapeProgress): void {
  try {
    storage?.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    /* storage blocked: progress stays in memory for this session */
  }
}

/** One room run: state machine, scoring and saved campaign progress. */
export class EscapeRoomSession {
  levelIndex: number;
  level: EscapeRoomLevel;
  phase: EscapePhase = "ready";
  winner: 0 | -1 | null = null;
  ap = AP_PER_TURN;
  turnsTaken = 0;
  known: Partial<Record<CarrierId, boolean>> = {};
  orderKnown = false;
  items: Record<ItemId, boolean> = emptyItems();
  keyFound = false;
  open: Record<ContainerId, boolean> = { desk: false, vent: false, safe: false };
  looted: Record<FreeSourceId, boolean> = { rug: false, sofa: false, bin: false };
  posterRevealed = false;
  solvedPuzzles: Record<string, boolean> = {};
  cheated = false;
  paused = false;

  private progress: EscapeProgress;
  private practice = false;
  private startedAt: number | null = null;
  private elapsedMs = 0;
  private pausedAt: number | null = null;
  private readonly storage: StorageLike | null;
  private readonly now: () => number;

  constructor(storage: StorageLike | null = defaultStorage(), now: () => number = () => Date.now()) {
    this.storage = storage;
    this.now = now;
    this.progress = loadProgress(storage);
    this.levelIndex = clampLevel(this.progress.unlocked);
    this.level = levelConfig(this.levelIndex);
  }

  /* ------------------------------- getters ------------------------------- */

  get unlocked(): number {
    return this.progress.unlocked;
  }

  get bestLevel(): number {
    return this.progress.bestLevel;
  }

  get bestTurns(): number {
    return this.progress.bestTurns;
  }

  get progressData(): EscapeProgress {
    return this.progress;
  }

  get round(): number {
    return Math.min(MAX_ROUNDS, this.turnsTaken + 1);
  }

  get timeSec(): number {
    return Math.floor(this.elapsedMs / 1000);
  }

  get code(): string {
    return this.level.code;
  }

  get levelName(): string {
    return this.level.name;
  }

  get isWin(): boolean {
    return this.phase === "over" && this.winner === 0;
  }

  get isLose(): boolean {
    return this.phase === "over" && this.winner === -1;
  }

  /** Legacy presentIds(): objects that exist in this room. */
  presentIds(): RoomObjectId[] {
    const roles = roomTheme(this.levelIndex)?.objects
      ?.map((object) => object.role)
      .filter((role): role is RoomObjectId => Boolean(role));
    return NAV_ORDER.filter((id) => {
      if (id === "door") return true;
      if (roles) return roles.includes(id);
      if (id === "vent" || id === "safe") return this.level.containers.includes(id);
      if (id === "poster") return this.level.poster;
      return true;
    });
  }

  ownedItems(): ItemId[] {
    return ITEM_IDS.filter((item) => this.items[item]);
  }

  /** Theme-aware label for a room object. */
  objectLabel(id: RoomObjectId): string {
    const theme = roomTheme(this.levelIndex);
    const placed = theme?.objects?.find((object) => object.role === id);
    return placed?.label ?? theme?.labels?.[id] ?? OBJECT_LABEL[id];
  }

  /** Bespoke puzzle gating an object's clue, if this room has one. */
  puzzleFor(id: RoomObjectId): PuzzleDef | null {
    const theme = roomTheme(this.levelIndex);
    if (!theme?.puzzles || !isCarrier(id)) return null;
    return theme.puzzles[id] ?? null;
  }

  /** Theme-aware clue sentence with the digit filled in. */
  clueText(carrier: CarrierId): string {
    const clue = this.level.clues[carrier];
    if (!clue) return "";
    const themed = roomTheme(this.levelIndex)?.clueText?.[carrier];
    return themed ? themed.split("{d}").join(String(clue.digit)) : clue.text;
  }

  foundClueCount(): number {
    return this.level.carriers.filter((carrier) => this.known[carrier]).length;
  }

  /* ------------------------------- campaign ------------------------------ */

  selectLevel(index: number): boolean {
    if (this.phase === "play") return false;
    this.levelIndex = Math.min(this.unlocked, clampLevel(index));
    this.level = levelConfig(this.levelIndex);
    return true;
  }

  stepLevel(direction: number): void {
    this.selectLevel(this.levelIndex + direction);
  }

  start(index: number = this.levelIndex, practice = false): void {
    this.levelIndex = practice ? clampLevel(index) : Math.min(this.unlocked, clampLevel(index));
    this.level = levelConfig(this.levelIndex);
    this.phase = "play";
    this.winner = null;
    this.ap = AP_PER_TURN;
    this.turnsTaken = 0;
    this.known = {};
    this.orderKnown = false;
    this.items = emptyItems();
    this.keyFound = false;
    this.open = { desk: false, vent: false, safe: false };
    this.looted = { rug: false, sofa: false, bin: false };
    this.posterRevealed = false;
    this.solvedPuzzles = {};
    this.cheated = practice;
    this.practice = practice;
    this.paused = false;
    this.pausedAt = null;
    this.elapsedMs = 0;
    this.startedAt = this.now();
  }

  restart(): void {
    this.start(this.levelIndex);
  }

  /** Pause menu: wipes saved progress and starts the campaign over at level 1. */
  newGame(): void {
    this.progress = freshProgress();
    saveProgress(this.storage, this.progress);
    this.start(1);
  }

  next(): void {
    this.start(this.levelIndex + 1);
  }

  /** Loads any level for practice; wins never save progress or bests. */
  cheatGoTo(index: number): void {
    this.start(index, true);
  }

  /* --------------------------------- clock -------------------------------- */

  tick(): void {
    if (this.phase !== "play" || this.paused || this.startedAt === null || this.pausedAt !== null) return;
    this.elapsedMs = Math.max(0, this.now() - this.startedAt);
  }

  pause(paused: boolean): void {
    if (paused === this.paused) return;
    if (paused) {
      this.paused = true;
      if (this.pausedAt === null) this.pausedAt = this.now();
      return;
    }
    this.paused = false;
    if (this.pausedAt !== null) {
      if (this.startedAt !== null) this.startedAt += this.now() - this.pausedAt;
      this.pausedAt = null;
    }
  }

  private finishClock(): void {
    if (this.startedAt === null) return;
    this.elapsedMs = Math.max(0, (this.pausedAt ?? this.now()) - this.startedAt);
    this.startedAt = null;
    this.pausedAt = null;
  }

  /* -------------------------------- actions ------------------------------- */

  inspect(id: RoomObjectId): EscapeFeedback | null {
    if (this.phase !== "play" || this.ap <= 0) return null;
    if (!NAV_ORDER.includes(id) || id === "door") return null;
    this.ap -= 1;
    const puzzle = this.puzzleFor(id);
    let feedback: EscapeFeedback | null =
      puzzle && !this.solvedPuzzles[id]
        ? { kind: "puzzle", target: id, message: puzzle.prompt }
        : this.applyInspect(id);
    if (!feedback) return null;
    if (this.afterAction()) feedback = this.loseFeedback();
    return feedback;
  }

  /** Resolve a bespoke puzzle without spending another AP. */
  solvePuzzle(id: RoomObjectId): EscapeFeedback | null {
    if (this.phase !== "play" || this.solvedPuzzles[id]) return null;
    if (!this.puzzleFor(id)) return null;
    this.solvedPuzzles[id] = true;
    return (
      this.applyInspect(id) ?? {
        kind: "info",
        target: id,
        message: "Teka-teki terpecahkan, tetapi tidak ada yang berubah.",
      }
    );
  }

  private applyInspect(id: RoomObjectId): EscapeFeedback | null {
    let feedback: EscapeFeedback;

    if (isFreeSource(id)) {
      this.looted[id] = true;
      if (this.level.keySource === id && !this.keyFound) {
        this.keyFound = true;
        this.items.key = true;
        feedback = {
          kind: "item",
          target: id,
          message: `Kamu menemukan kunci kecil di ${this.objectLabel(id)}!`,
          detail: "Kunci kuningan masuk inventaris.",
        };
      } else {
        feedback = { kind: "info", target: id, message: `Kamu memeriksa ${this.objectLabel(id)} — kosong.` };
      }
    } else if (isFreeCarrier(id)) {
      if (this.level.carriers.includes(id)) {
        this.known[id] = true;
        feedback = {
          kind: "clue",
          target: id,
          message: `Kamu mencatat sesuatu dari ${this.objectLabel(id)}.`,
          detail: this.clueText(id),
        };
      } else {
        feedback = { kind: "info", target: id, message: `Tidak ada yang istimewa di ${this.objectLabel(id)}.` };
      }
    } else if (isContainer(id)) {
      if (this.open[id]) {
        const detail = this.revealContainer(id);
        feedback = {
          kind: "clue",
          target: id,
          message: `Kamu membaca isi ${this.objectLabel(id)}.`,
          detail: detail || "Wadah itu kosong.",
        };
      } else {
        feedback = { kind: "info", target: id, message: `${this.objectLabel(id)} terkunci.` };
      }
    } else if (id === "poster" && this.level.poster) {
      if (this.posterRevealed) {
        this.known.poster = true;
        feedback = { kind: "clue", target: id, message: "Kamu membaca poster.", detail: this.level.clues.poster?.text ?? "" };
      } else {
        feedback = { kind: "info", target: id, message: "Poster itu tampak kosong." };
      }
    } else if (id === "painting") {
      if (this.level.orderLoc === "painting") {
        this.orderKnown = true;
        feedback = {
          kind: "clue",
          target: id,
          message: "Kamu menemukan goresan di balik lukisan.",
          detail: orderText(this.level),
        };
      } else {
        feedback = { kind: "info", target: id, message: "Hanya lukisan pantai biasa." };
      }
    } else {
      return null;
    }

    return feedback;
  }

  useItem(item: ItemId, id: RoomObjectId): EscapeFeedback | null {
    if (this.phase !== "play" || this.ap <= 0) return null;
    if (!ITEM_IDS.includes(item) || !this.items[item] || !NAV_ORDER.includes(id)) return null;
    this.ap -= 1;
    let feedback: EscapeFeedback;

    if (id === "poster" && item === "uv" && this.level.poster && !this.posterRevealed) {
      this.posterRevealed = true;
      this.known.poster = true;
      feedback = {
        kind: "uv",
        target: id,
        message: "Sinar UV menyapu poster — tulisan tersembunyi muncul!",
        detail: this.level.clues.poster?.text ?? "",
      };
    } else if (isContainer(id) && CONTAINER_REQ[id] === item && !this.open[id]) {
      this.open[id] = true;
      this.items[item] = false;
      const contents = this.level.contents[id];
      if (contents.item) this.items[contents.item] = true;
      const detail = this.revealContainer(id);
      feedback = {
        kind: "unlock",
        target: id,
        message: `Kamu membuka ${this.objectLabel(id)}${contents.item ? ` — ada ${ITEM_LABEL[contents.item]} di dalam!` : "!"}`,
        detail: detail || (contents.item ? `${ITEM_LABEL[contents.item]} masuk inventaris.` : ""),
      };
    } else {
      feedback = {
        kind: "deny",
        target: id,
        message: `${ITEM_LABEL[item]} tidak cocok dengan ${this.objectLabel(id)}.`,
      };
    }

    if (this.afterAction()) feedback = this.loseFeedback();
    return feedback;
  }

  enterCode(value: string): EscapeFeedback | null {
    if (this.phase !== "play" || !/^\d{4}$/.test(value)) return null;
    if (value === this.level.code) {
      this.winner = 0;
      this.phase = "over";
      this.turnsTaken += 1;
      this.finishClock();
      this.recordWin();
      return { kind: "win", target: "door", message: "Kode benar — kunci terbuka. Kamu lolos!" };
    }
    this.ap = Math.max(0, this.ap - this.level.hazard.wrongCodeApPenalty);
    let feedback: EscapeFeedback = {
      kind: "badcode",
      message: `Kode salah. Keypad menolak (−${this.level.hazard.wrongCodeApPenalty} AP).`,
    };
    if (this.ap <= 0 && this.passTurn()) feedback = this.loseFeedback();
    return feedback;
  }

  endTurn(): EscapeFeedback {
    if (this.phase !== "play") return { kind: "info", message: "Tidak ada giliran aktif." };
    if (this.passTurn()) return this.loseFeedback();
    return { kind: "info", message: "Kamu mengakhiri giliran." };
  }

  private revealContainer(container: ContainerId): string {
    const bits: string[] = [];
    const contents = this.level.contents[container];
    if (contents.clue) {
      this.known[container] = true;
      bits.push(this.clueText(container));
    }
    if (contents.order) {
      this.orderKnown = true;
      bits.push(orderText(this.level));
    }
    return bits.filter(Boolean).join(" ");
  }

  /** Port of the legacy passTurn(); true when the room was lost. */
  private passTurn(): boolean {
    this.turnsTaken += 1;
    if (this.turnsTaken >= MAX_ROUNDS) {
      this.phase = "over";
      this.winner = -1;
      this.finishClock();
      return true;
    }
    this.ap = AP_PER_TURN;
    return false;
  }

  private afterAction(): boolean {
    if (this.phase === "play" && this.ap <= 0) return this.passTurn();
    return false;
  }

  private loseFeedback(): EscapeFeedback {
    return { kind: "lose", message: "Giliran habis — kunci macet. Coba level ini lagi." };
  }

  private recordWin(): void {
    if (this.practice) return;
    if (!this.cheated) {
      if (this.levelIndex > this.progress.bestLevel) this.progress.bestLevel = this.levelIndex;
      if (!this.progress.bestTurns || this.turnsTaken < this.progress.bestTurns) {
        this.progress.bestTurns = this.turnsTaken;
      }
    }
    this.progress.unlocked = Math.min(MAX_LEVEL, Math.max(this.progress.unlocked, this.levelIndex + 1));
    saveProgress(this.storage, this.progress);
  }

  /* --------------------------------- cheats -------------------------------- */

  applyCheat(key: CheatKey): EscapeFeedback | null {
    if (this.phase !== "play") return null;
    this.cheated = true;
    switch (key) {
      case "clues":
        for (const carrier of this.level.carriers) this.known[carrier] = true;
        return { kind: "clue", message: "Cheat: semua petunjuk terbuka." };
      case "order":
        this.orderKnown = true;
        return { kind: "clue", message: "Cheat: urutan terbuka.", detail: orderText(this.level) };
      case "items":
        for (const item of ITEM_IDS) this.items[item] = true;
        this.keyFound = true;
        return { kind: "item", message: "Cheat: semua item didapatkan." };
      case "unlock":
        for (const container of this.level.containers) {
          this.open[container] = true;
          const item = this.level.contents[container].item;
          if (item) this.items[item] = true;
        }
        return { kind: "unlock", message: "Cheat: semua wadah terbuka." };
      case "code":
        return { kind: "info", message: "Cheat: kode ditampilkan.", detail: `Kode: ${this.level.code}` };
      case "ap":
        this.ap = 9;
        return { kind: "info", message: "Cheat: AP diisi penuh." };
      case "win":
        this.winner = 0;
        this.phase = "over";
        this.finishClock();
        this.recordWin();
        return { kind: "win", target: "door", message: "Cheat: pintu terbuka paksa." };
    }
  }

  /* ---------------------------------- hint --------------------------------- */

  /** Contextual hint: the next useful action without giving the code away. */
  hint(): string {
    if (this.phase === "ready") return "Pilih level lalu tekan Mulai.";
    if (this.phase === "over") return this.isWin ? "Level selesai. Lanjut ke level berikutnya!" : "Coba ulangi level ini.";

    if (!this.keyFound) return `Cari kunci di ${this.objectLabel(this.level.keySource)}.`;
    for (const container of this.level.containers) {
      if (!this.open[container] && this.items[CONTAINER_REQ[container]]) {
        return `Buka ${this.objectLabel(container)} dengan ${ITEM_LABEL[CONTAINER_REQ[container]]}.`;
      }
    }
    if (this.level.poster && !this.posterRevealed && this.items.uv) {
      return "Gunakan Senter UV pada poster.";
    }
    if (!this.orderKnown) {
      if (this.level.orderLoc === "painting") {
        return `Periksa ${this.objectLabel("painting")} untuk menemukan urutan.`;
      }
      if (this.open[this.level.orderLoc]) return `Baca isi ${this.objectLabel(this.level.orderLoc)} untuk urutan.`;
      return `Buka ${this.objectLabel(this.level.orderLoc)} untuk menemukan urutan.`;
    }
    const gated = this.level.carriers.find(
      (carrier) => this.puzzleFor(carrier) && !this.solvedPuzzles[carrier],
    );
    if (gated) return `Selesaikan teka-teki di ${this.objectLabel(gated)}.`;
    const unknown = this.level.carriers.find((carrier) => !this.known[carrier]);
    if (unknown) {
      if (isContainer(unknown) && !this.open[unknown]) {
        return `Buka ${this.objectLabel(unknown)} untuk petunjuk.`;
      }
      return `Periksa ${this.objectLabel(unknown)} untuk petunjuk.`;
    }
    return "Semua petunjuk lengkap. Masukkan kode di pintu!";
  }

  /** One-line clue list used by the notes dialog. */
  notes(): string[] {
    const rows: string[] = [];
    const intro = roomTheme(this.levelIndex)?.intro;
    if (intro) rows.push(intro);
    for (const carrier of ["clock", "books", "blooms", "desk", "vent", "safe", "poster"] as CarrierId[]) {
      if (!this.level.carriers.includes(carrier)) continue;
      const gated = Boolean(this.puzzleFor(carrier)) && !this.solvedPuzzles[carrier];
      rows.push(
        this.known[carrier]
          ? `${this.objectLabel(carrier)}: ${this.clueText(carrier)}`
          : `${this.objectLabel(carrier)}: ${gated ? "teka-teki belum dipecahkan" : "belum ditemukan"}`,
      );
    }
    rows.push(this.orderKnown ? orderText(this.level) : "Urutan: belum diketahui");
    const owned = this.ownedItems().map((item) => ITEM_LABEL[item]);
    rows.push(`Inventaris: ${owned.length > 0 ? owned.join(", ") : "kosong"}`);
    return rows;
  }
}
