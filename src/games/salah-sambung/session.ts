/*
 * One Salah Sambung run: the chat state machine and saved campaign progress,
 * ported from the legacy mount() state in Gaming/salah-sambung.js.
 *
 * Progress lives in the new namespace only: gamespace.v2.salah-sambung.
 * The legacy salahSambungCampaignV1 key is intentionally ignored.
 */
import { levelIsWin, type ChatChoice, type ChatLevel, type EndingType } from "./logic";
import { levelFor } from "./levels";

const STORAGE_KEY = "gamespace.v2.salah-sambung";
const SCHEMA = 1;
const TYPING_MS = 900;
const TYPING_JITTER_MS = 400;

export interface ChatMessage {
  sender: "unknown" | "player";
  text: string;
}

export interface CampaignProgress {
  schema: number;
  unlocked: number;
  completed: Record<string, EndingType>;
  bestLevel: number;
}

export interface EndingResult {
  level: number;
  ending: EndingType;
  win: boolean;
  text: string;
  unlocked: number;
}

export interface SalahSambungEvents {
  onHud?: () => void;
  onChange?: () => void;
  onEnding?: (result: EndingResult) => void;
}

function freshProgress(): CampaignProgress {
  return { schema: SCHEMA, unlocked: 1, completed: {}, bestLevel: 1 };
}

export function loadProgress(): CampaignProgress {
  try {
    const raw = JSON.parse(globalThis.localStorage?.getItem(STORAGE_KEY) ?? "{}") as Partial<CampaignProgress>;
    if (raw.schema !== SCHEMA) return freshProgress();
    const progress = freshProgress();
    progress.unlocked = Math.max(1, Math.floor(Number(raw.unlocked) || 1));
    progress.bestLevel = Math.max(1, Math.floor(Number(raw.bestLevel) || 1));
    for (const [key, value] of Object.entries(raw.completed ?? {})) {
      if (value === "safe" || value === "neutral" || value === "bad") progress.completed[key] = value;
    }
    return progress;
  } catch {
    return freshProgress();
  }
}

export function saveProgress(progress: CampaignProgress): void {
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    /* storage blocked: progress stays in memory for this session */
  }
}

/** Campaign state: current case, visible chat, choices, ending and progress. */
export class SalahSambungSession {
  levelIndex: number;
  chat: ChatLevel;
  messages: ChatMessage[] = [];
  choices: ChatChoice[] = [];
  ending: EndingType | null = null;
  endingText = "";
  isTyping = false;

  private currentNode = "";
  private typingLeftMs = 0;
  private progress: CampaignProgress;
  private practice = false;
  private readonly events: SalahSambungEvents;

  constructor(events: SalahSambungEvents = {}) {
    this.events = events;
    this.progress = loadProgress();
    this.chat = levelFor(this.progress.unlocked);
    this.levelIndex = this.progress.unlocked;
    this.start(this.progress.unlocked);
  }

  get unlocked(): number {
    return this.progress.unlocked;
  }

  get completed(): Record<string, EndingType> {
    return this.progress.completed;
  }

  get over(): boolean {
    return this.ending !== null;
  }

  get win(): boolean {
    return levelIsWin(this.chat, this.ending);
  }

  start(index: number): void {
    this.practice = false;
    this.levelIndex = Math.max(1, Math.floor(index));
    this.chat = levelFor(this.levelIndex);
    this.messages = [];
    this.choices = [];
    this.ending = null;
    this.endingText = "";
    this.currentNode = this.chat.startNode;
    this.isTyping = true;
    this.typingLeftMs = TYPING_MS;
  }

  /** Loads any level for practice; endings never save progress. */
  cheatJump(index: number): void {
    this.start(index);
    this.practice = true;
  }

  restart(): void {
    this.start(this.levelIndex);
  }

  /** Pause menu: wipes saved campaign progress and starts over at level 1. */
  newGame(): void {
    this.progress = freshProgress();
    saveProgress(this.progress);
    this.start(1);
    this.events.onHud?.();
    this.events.onChange?.();
  }

  next(): void {
    this.start(this.levelIndex + 1);
  }

  /** Picks one of the visible choices and starts the reply's typing delay. */
  choose(index: number): boolean {
    if (this.ending || this.isTyping) return false;
    const choice = this.choices[index];
    if (!choice) return false;
    const nextNode = this.chat.nodes[choice.next];
    if (!nextNode) return false;

    this.messages.push({ sender: "player", text: choice.text });
    this.currentNode = choice.next;
    this.choices = [];
    this.isTyping = true;
    this.typingLeftMs = TYPING_MS + ((this.messages.length * 137) % TYPING_JITTER_MS);
    this.events.onChange?.();
    return true;
  }

  /**
   * Advances the reply typing delay by `deltaMs` (the scene's frame delta).
   * Returns true when a message was revealed.
   */
  tick(deltaMs = 16): boolean {
    if (!this.isTyping) return false;
    this.typingLeftMs -= Math.max(0, deltaMs);
    if (this.typingLeftMs > 0) return false;
    this.reveal();
    return true;
  }

  /** Skips the typing delay (used by the pad's confirm action / tests). */
  revealNow(): boolean {
    if (!this.isTyping) return false;
    this.typingLeftMs = 0;
    this.reveal();
    return true;
  }

  private reveal(): void {
    this.isTyping = false;
    const node = this.chat.nodes[this.currentNode];
    if (!node) return;
    this.messages.push({ sender: "unknown", text: node.msg });

    if (node.ending) {
      this.ending = node.ending;
      this.endingText = node.msg;
      const win = levelIsWin(this.chat, node.ending);
      if (win) this.record(this.levelIndex, node.ending);
      this.events.onHud?.();
      this.events.onChange?.();
      this.events.onEnding?.({
        level: this.levelIndex,
        ending: node.ending,
        win,
        text: node.msg,
        unlocked: this.progress.unlocked,
      });
      return;
    }

    this.choices = node.choices ? [...node.choices] : [];
    this.events.onChange?.();
  }

  private record(levelNum: number, ending: EndingType): void {
    if (this.practice) return;
    if (levelNum >= this.progress.unlocked) this.progress.unlocked = levelNum + 1;
    this.progress.completed[String(levelNum)] = ending;
    this.progress.bestLevel = Math.max(this.progress.bestLevel, levelNum);
    saveProgress(this.progress);
  }
}
