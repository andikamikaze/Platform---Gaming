/*
 * RT/RW Simulator session: message queue, field visits and meters.
 * Rules/data live in logic.ts; this file owns playable state and the
 * saved best-week score. No Phaser, no DOM beyond guarded storage.
 */
import {
  MESSAGES,
  START_TILE,
  applyOption,
  freshMeters,
  lifeScore,
  moveTile,
  type Direction,
  type RwMeters,
  type RwOption,
} from "./logic";

const STORAGE_KEY = "gamespace.v2.rt-rw-simulator";
const SCHEMA = 1;

export interface RwProgress {
  schema: number;
  bestScore: number;
  weeksDone: number;
}

export interface RwEvents {
  onHud?: () => void;
  onResult?: (score: number) => void;
}

function freshProgress(): RwProgress {
  return { schema: SCHEMA, bestScore: 0, weeksDone: 0 };
}

function saveProgress(progress: RwProgress): void {
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    /* session-only */
  }
}

function loadProgress(): RwProgress {
  try {
    const raw = JSON.parse(globalThis.localStorage?.getItem(STORAGE_KEY) ?? "null") as Partial<RwProgress> | null;
    if (raw && raw.schema === SCHEMA) {
      return {
        schema: SCHEMA,
        bestScore: Math.max(0, Math.floor(Number(raw.bestScore) || 0)),
        weeksDone: Math.max(0, Math.floor(Number(raw.weeksDone) || 0)),
      };
    }
  } catch {
    /* fresh */
  }
  return freshProgress();
}

export class RtRwSession {
  meters: RwMeters = freshMeters();
  week = 1;
  messageIndex = 0;
  pos: { x: number; y: number } = { ...START_TILE };
  visitedField = false;
  notice = "Buka pesan pertama: gunakan tombol 1–3 untuk membalas.";
  over = false;
  score = 0;

  private progress: RwProgress = loadProgress();
  private readonly events: RwEvents;

  constructor(events: RwEvents = {}) {
    this.events = events;
  }

  get message() {
    return MESSAGES[this.messageIndex] ?? null;
  }

  get bestScore(): number {
    return this.progress.bestScore;
  }

  get weeksDone(): number {
    return this.progress.weeksDone;
  }

  nextWeek(): void {
    if (!this.over) return;
    this.week += 1;
    this.messageIndex = 0;
    this.pos = { ...START_TILE };
    this.visitedField = false;
    this.over = false;
    this.score = 0;
    // Meters and cash carry over between weeks; trust/harmony cool slightly.
    this.meters = {
      ...this.meters,
      trust: Math.max(0, this.meters.trust - 3),
      harmony: Math.max(0, this.meters.harmony - 3),
    };
    this.notice = `Minggu ke-${this.week}: pesan warga baru masuk. Kas terbawa Rp${this.meters.cash}.`;
    this.events.onHud?.();
  }

  restart(): void {
    this.meters = freshMeters();
    this.week = 1;
    this.messageIndex = 0;
    this.pos = { ...START_TILE };
    this.visitedField = false;
    this.over = false;
    this.score = 0;
    this.notice = "Minggu baru: baca pesan warga pertama.";
    this.events.onHud?.();
  }

  /** Pause menu: wipes saved progress and starts a fresh run from week 1. */
  newGame(): void {
    this.progress = freshProgress();
    saveProgress(this.progress);
    this.restart();
  }

  move(dir: Direction): void {
    if (this.over) return;
    this.pos = moveTile(this.pos, dir);
    const msg = this.message;
    if (msg?.fieldRequired && msg.fieldTile && this.pos.x === msg.fieldTile.x && this.pos.y === msg.fieldTile.y) {
      if (!this.visitedField) this.notice = "Sudah di lokasi. Sekarang bisa membalas pesan ini.";
      this.visitedField = true;
    }
    this.events.onHud?.();
  }

  chooseOption(option: RwOption): boolean {
    const msg = this.message;
    if (!msg || this.over) return false;
    if (msg.fieldRequired && !this.visitedField) {
      this.notice = "Harus ke lokasi dulu (arah panah/WASD ke penanda !).";
      this.events.onHud?.();
      return false;
    }
    this.meters = applyOption(this.meters, option);
    this.notice = option.reply;
    this.messageIndex += 1;
    this.visitedField = false;
    if (this.messageIndex >= MESSAGES.length) {
      this.over = true;
      this.score = lifeScore(this.meters);
      this.progress = {
        schema: SCHEMA,
        bestScore: Math.max(this.progress.bestScore, this.score),
        weeksDone: this.progress.weeksDone + 1,
      };
      saveProgress(this.progress);
      this.events.onResult?.(this.score);
    }
    this.events.onHud?.();
    return true;
  }
}
