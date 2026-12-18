/*
 * Nusantara RPG session: exploration, elder dialog, herb pickup and
 * the turn-based battle around it. Rules live in logic.ts.
 */
import {
  CREATURE,
  ELDER,
  HERB,
  SHRINE,
  START,
  adjacent,
  battleScore,
  createBattle,
  mulberry32,
  stepBattle,
  stepPos,
  type BattleAction,
  type BattleState,
  type Direction,
} from "./logic";

const STORAGE_KEY = "gamespace.v2.nusantara-rpg";
const SCHEMA = 1;

export type Mode = "explore" | "dialog" | "battle" | "done";

export interface NusProgress {
  schema: number;
  bestScore: number;
  victories: number;
}

export interface NusEvents {
  onHud?: () => void;
  onResult?: (score: number, won: boolean) => void;
}

function freshProgress(): NusProgress {
  return { schema: SCHEMA, bestScore: 0, victories: 0 };
}

function loadProgress(): NusProgress {
  try {
    const raw = JSON.parse(globalThis.localStorage?.getItem(STORAGE_KEY) ?? "null") as Partial<NusProgress> | null;
    if (raw && raw.schema === SCHEMA) {
      return {
        schema: SCHEMA,
        bestScore: Math.max(0, Math.floor(Number(raw.bestScore) || 0)),
        victories: Math.max(0, Math.floor(Number(raw.victories) || 0)),
      };
    }
  } catch {
    /* fresh */
  }
  return freshProgress();
}

function saveProgress(progress: NusProgress): void {
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    /* session-only */
  }
}

export class NusantaraSession {
  stage = 1;
  firstScore = 0;
  mode: Mode = "explore";
  pos: { x: number; y: number } = { ...START };
  clueKnown = false;
  herbs = 1;
  herbTaken = false;
  battle: BattleState | null = null;
  notice = "Desa di barat, hutan kabut di timur. Bicara dengan Tetua (Spasi di dekatnya).";
  score = 0;

  private progress: NusProgress = loadProgress();
  private seed = 11;
  private readonly events: NusEvents;

  constructor(events: NusEvents = {}) {
    this.events = events;
  }

  get bestScore(): number {
    return this.progress.bestScore;
  }

  restart(): void {
    this.stage = 1;
    this.firstScore = 0;
    this.mode = "explore";
    this.pos = { ...START };
    this.clueKnown = false;
    this.herbs = 1;
    this.herbTaken = false;
    this.battle = null;
    this.score = 0;
    this.notice = "Desa di barat, hutan kabut di timur. Bicara dengan Tetua (Spasi di dekatnya).";
    this.events.onHud?.();
  }

  /** Pause menu: wipes saved progress and starts the story over at level 1. */
  newGame(): void {
    this.progress = freshProgress();
    saveProgress(this.progress);
    this.seed = 11;
    this.restart();
  }

  move(dir: Direction): void {
    if (this.mode !== "explore") return;
    this.pos = stepPos(this.pos, dir);
    if (this.pos.x === HERB.x && this.pos.y === HERB.y && !this.herbTaken) {
      this.herbTaken = true;
      this.herbs += 1;
      this.notice = "Daun obat dipetik (+1 untuk pertempuran).";
    }
    if (adjacent(this.pos, ELDER)) {
      this.notice = "Tetua menunggu. Tekan Spasi untuk berbicara.";
    }
    if (this.stage === 1 && this.pos.x === CREATURE.x && this.pos.y === CREATURE.y) {
      this.startBattle();
      return;
    }
    if (this.stage === 2 && this.pos.x === SHRINE.x && this.pos.y === SHRINE.y) {
      this.startBattle();
      return;
    }
    this.events.onHud?.();
  }

  interact(): void {
    if (this.mode === "explore" && adjacent(this.pos, ELDER)) {
      this.mode = "dialog";
      this.notice = this.clueKnown
        ? "Tetua: 'Ingat, hutan adalah rumahnya. Sampaikan itu.'"
        : "Tetua: 'Makhluk kabut menjaga hutan. Apa keluhannya?'";
    }
    this.events.onHud?.();
  }

  chooseDialog(option: number): void {
    if (this.mode !== "dialog") return;
    if (option === 1) {
      this.clueKnown = true;
      this.mode = "explore";
      this.notice = "Tetua tersenyum. Kamu tahu keluhannya: hutan adalah rumahnya, bukan lahan kosong.";
    } else {
      this.notice = "Tetua menggeleng: 'Bukan itu. Pikirkan dari sudut makhluk hutan.'";
    }
    this.events.onHud?.();
  }

  startBattle(): void {
    this.battle = createBattle(this.herbs, this.clueKnown, this.stage);
    this.mode = "battle";
    this.events.onHud?.();
  }

  act(action: BattleAction): void {
    if (this.mode !== "battle" || !this.battle) return;
    const rng = mulberry32(this.seed * 31 + this.battle.turnIndex * 7 + this.battle.party[0]!.hp);
    this.seed += 1;
    this.battle = stepBattle(this.battle, action, rng);
    this.herbs = this.battle.herbs;
    if (this.battle.over && this.battle.won && this.stage === 1) {
      this.firstScore = battleScore(this.battle);
      this.herbs = this.battle.herbs;
      this.stage = 2;
      this.mode = "explore";
      this.battle = null;
      this.notice = "Pusaka pertama diperoleh! Kuil Kabut menanti di timur laut (petak emas). Daun obat tersisa: " + this.herbs + ".";
      this.events.onHud?.();
      return;
    }
    if (this.battle.over) {
      this.mode = "done";
      this.score = this.firstScore + battleScore(this.battle);
      if (this.battle.won) {
        this.progress = {
          schema: SCHEMA,
          bestScore: Math.max(this.progress.bestScore, this.score),
          victories: this.progress.victories + 1,
        };
        saveProgress(this.progress);
        this.notice = this.battle.peaceful
          ? "Perdamaian di Kuil Kabut: pusaka kuil diserahkan sebagai tanda terima kasih."
          : "Penjaga Kuil Kabut tumbang. Kedua pusaka kini milikmu — desa aman selamanya.";
      } else {
        this.notice = "Pasukan mundur ke desa untuk beristirahat... lalu coba lagi.";
      }
      this.events.onResult?.(this.score, this.battle.won);
    }
    this.events.onHud?.();
  }

  retryBattle(): void {
    this.mode = "battle";
    this.battle = createBattle(Math.max(1, this.herbs), this.clueKnown, this.stage);
    this.events.onHud?.();
  }
}
