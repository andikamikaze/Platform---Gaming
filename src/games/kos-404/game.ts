/*
 * Kos 404 game host: campaign progress, autosave, and the phone UI lifecycle.
 * This game is DOM-first and mounts no Phaser scenes; the shell viewport is
 * the whole screen surface.
 */
import { h } from "../../app/dom";
import type { GameInstance } from "../../engine/types";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import { CAMPAIGN } from "./content";
import {
  createRuntime,
  restoreRuntime,
  serializeRuntime,
  type LevelRuntime,
  type SerializedRuntime,
} from "./engine/runtime";
import type { LevelDef } from "./engine/types";
import { PhoneUI } from "./ui/phone";

const SAVE_KEY = "gamespace.kos404.phone.v1";
const SAVE_LIMIT = 100;
const SCHEMA = 1;

interface SaveData {
  schema: number;
  unlocked: number;
  done: string[];
  current?: { levelId: string; runtime: SerializedRuntime };
}

function emptySave(): SaveData {
  return { schema: SCHEMA, unlocked: 1, done: [] };
}

function loadSave(): SaveData {
  try {
    const raw = JSON.parse(
      globalThis.localStorage?.getItem(SAVE_KEY) ?? "null",
    ) as Partial<SaveData> | null;
    return loadSaveFrom(raw);
  } catch {
    return emptySave();
  }
}

export class Kos404Game implements GameInstance {
  readonly scenes: GameInstance["scenes"] = [];
  private readonly shell: GameShell;
  private save: SaveData;
  private level: LevelDef;
  private runtime: LevelRuntime;
  private phone: PhoneUI | null = null;
  private practice = false;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.save = loadSave();
    const start = this.resolveStart();
    this.level = start.level;
    this.runtime = start.runtime;
    this.mount();
  }

  private resolveStart(): { level: LevelDef; runtime: LevelRuntime } {
    const current = this.save.current;
    if (current) {
      const level = CAMPAIGN.find((entry) => entry.id === current.levelId);
      if (level) return { level, runtime: restoreRuntime(level, current.runtime) };
    }
    const first = CAMPAIGN[0];
    if (!first) throw new Error("Kos 404 has no levels");
    const next =
      CAMPAIGN.find(
        (entry) => entry.number <= this.save.unlocked && !this.save.done.includes(entry.id),
      ) ?? first;
    return { level: next, runtime: createRuntime(next) };
  }

  private mount(): void {
    this.phone?.destroy();
    this.phone = new PhoneUI(this.shell.viewport, {
      levels: CAMPAIGN,
      level: this.level,
      runtime: this.runtime,
      progress: { unlocked: this.save.unlocked, done: new Set(this.save.done) },
      onSave: (runtime) => {
        this.runtime = runtime;
        if (this.practice) return;
        this.save = {
          ...this.save,
          current: { levelId: this.level.id, runtime: serializeRuntime(runtime) },
        };
        this.write();
      },
      onComplete: (level) => this.complete(level),
      onSelectLevel: (level) => this.select(level),
      onHud: (level, runtime) => this.updateHud(level, runtime),
    });
  }

  private complete(level: LevelDef): void {
    if (this.practice) return;
    const done = new Set(this.save.done);
    done.add(level.id);
    this.save = {
      schema: SCHEMA,
      unlocked: Math.max(this.save.unlocked, Math.min(SAVE_LIMIT, level.number + 1)),
      done: [...done],
      current: undefined,
    };
    this.write();
  }

  private select(level: LevelDef): void {
    if (level.number > this.save.unlocked) return;
    this.practice = false;
    const current = this.save.current;
    this.level = level;
    this.runtime =
      current?.levelId === level.id
        ? restoreRuntime(level, current.runtime)
        : createRuntime(level);
    this.mount();
  }

  private updateHud(level: LevelDef, runtime: LevelRuntime): void {
    this.shell.setChip("level", String(level.number));
    const evidence = level.evidence ?? [];
    const found = evidence.filter((entry) => runtime.flags.has(entry.flag)).length;
    this.shell.setChip("evidence", `${found}/${evidence.length}`);
  }

  private write(): void {
    try {
      globalThis.localStorage?.setItem(SAVE_KEY, JSON.stringify(this.save));
    } catch {
      /* session only */
    }
  }

  pause(paused: boolean): void {
    this.phone?.setPaused(paused);
  }

  restart(): void {
    this.practice = false;
    this.runtime = createRuntime(this.level);
    this.mount();
  }

  help(): void {
    this.shell.showDialog("help", {
      title: "Cara Bermain: Kos 404",
      wide: true,
      body: helpBody(),
      actions: [{ label: "Got it", variant: "primary" }],
    });
  }

  cheatLevels(): CheatLevelNav {
    const level = this.level.number;
    return {
      level,
      max: CAMPAIGN.length,
      hint: `${CAMPAIGN.length} levels. Cheat jumps are practice runs and are not saved.`,
      select: (index) => this.cheatSelect(index),
      next: () => this.cheatSelect(level + 1),
      prev: () => this.cheatSelect(level - 1),
    };
  }

  /** Loads any level for practice; progress and evidence are never saved. */
  private cheatSelect(index: number): void {
    const number = Math.max(1, Math.floor(index));
    const level = CAMPAIGN.find((entry) => entry.number === number);
    if (!level) return;
    this.practice = true;
    this.level = level;
    this.runtime = createRuntime(level);
    this.mount();
  }

  newGame(): void {
    this.practice = false;
    this.save = emptySave();
    this.write();
    const first = CAMPAIGN[0];
    if (!first) return;
    this.level = first;
    this.runtime = createRuntime(first);
    this.mount();
  }

  saveState(): unknown {
    return this.save;
  }

  loadState(state: unknown): void {
    if (!state || typeof state !== "object") return;
    this.practice = false;
    this.save = loadSaveFrom(state as Partial<SaveData>);
    this.write();
    const start = this.resolveStart();
    this.level = start.level;
    this.runtime = start.runtime;
    this.mount();
  }

  destroy(): void {
    this.phone?.destroy();
    this.phone = null;
  }
}

function loadSaveFrom(raw: Partial<SaveData> | null): SaveData {
  if (!raw || raw.schema !== SCHEMA) return emptySave();
  return {
    schema: SCHEMA,
    unlocked: Math.max(1, Math.min(SAVE_LIMIT, Math.trunc(Number(raw.unlocked) || 1))),
    done: Array.isArray(raw.done) ? raw.done.filter((id): id is string => typeof id === "string") : [],
    current:
      raw.current &&
      typeof raw.current.levelId === "string" &&
      raw.current.runtime &&
      typeof raw.current.runtime === "object"
        ? raw.current
        : undefined,
  };
}

function helpBody(): HTMLElement {
  const section = (title: string, items: string[]): HTMLElement =>
    h(
      "div",
      {},
      h("h3", { text: title }),
      h("ul", {}, items.map((item) => h("li", { text: item }))),
    );
  return h(
    "div",
    {},
    section("Tujuan", [
      "Kamu menerima pesan dari orang asing yang menemukan ponsel di kos tua. Selidiki isi ponsel itu dan bantu dia memahami apa yang terjadi.",
      "Setiap kasus punya pemilik ponsel, bukti yang saling bertentangan, dan satu rahasia. Buka Berkas Kasus untuk melihat tujuan.",
    ]),
    section("Kontrol", [
      "Ketuk atau klik aplikasi di layar ponsel: Chat, Kontak, Catatan, Galeri, Panggilan, File, Voicemail, Alarm, Kalender.",
      "Balas pesan orang asing lewat aplikasi Pesan. Beberapa balasan baru terbuka setelah kamu punya cukup bukti.",
      "Keyboard: Tab untuk berpindah, Enter/Space untuk memilih, Escape untuk kembali atau menutup dialog.",
    ]),
    section("Catatan", [
      "Ponsel ini dibagi dua: Pesan (orang asing) dan Arsip (isi ponsel temuan).",
      "Progres tersimpan otomatis. Kamu bisa memilih level dari Daftar Level.",
      "Tidak ada jumpscare paksa. Horornya dari jam 03:33, pesan yang berubah, dan hal yang tidak cocok.",
    ]),
  );
}
