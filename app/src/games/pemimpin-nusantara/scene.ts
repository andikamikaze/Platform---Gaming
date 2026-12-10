/*
 * Phaser view for Pemimpin Nusantara: the leader's desk, citizen reports,
 * staff cabinet and the campaign flow. All rules and state live in logic.ts,
 * levels.ts and session.ts.
 */
import Phaser from "phaser";
import { tokenColor, tokenValue } from "../../assets/tokens";
import type { GameShell } from "../../shell/GameShell";
import {
  JANJI,
  SECT,
  ST,
  TIER_CFG,
  allocVec,
  clamp,
  rebalanceBudget,
  teamVec,
  vecText,
  type GameOption,
} from "./logic";
import { PemimpinSession } from "./session";

const FONT = "Segoe UI, system-ui, -apple-system, sans-serif";

const BACKGROUND = tokenColor("color-bg", "dark") ?? 0x0b1120;
const PANEL = tokenColor("color-surface", "dark") ?? 0x111a2e;
const PANEL_ALT = tokenColor("color-surface-muted", "dark") ?? 0x16213a;
const BORDER = tokenColor("color-border", "dark") ?? 0x243149;
const ACCENT = tokenColor("color-primary", "dark") ?? 0x818cf8;
const SUCCESS = tokenColor("color-success", "dark") ?? 0x34d399;
const DANGER = tokenColor("color-danger", "dark") ?? 0xf87171;
const WARNING = tokenColor("color-warning", "dark") ?? 0xfbbf24;

const TEXT_CSS = tokenValue("color-text", "dark") || "#e2e8f0";
const MUTED_CSS = tokenValue("color-text-muted", "dark") || "#94a3b8";
const ACCENT_CSS = tokenValue("color-primary", "dark") || "#818cf8";
const SUCCESS_CSS = tokenValue("color-success", "dark") || "#34d399";
const DANGER_CSS = tokenValue("color-danger", "dark") || "#f87171";
const WARNING_CSS = tokenValue("color-warning", "dark") || "#fbbf24";

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface CardOptions {
  active?: boolean;
  hint?: boolean;
  disabled?: boolean;
  accent?: number;
  onClick?: () => void;
}

export interface PemimpinSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
  onLevel: () => void;
}

type Tab = "desk" | "aspirasi" | "tim";

export class PemimpinScene extends Phaser.Scene {
  readonly session: PemimpinSession;

  private readonly shell: GameShell;
  private readonly hooks: PemimpinSceneHooks;
  private root: Phaser.GameObjects.Container | null = null;

  private tab: Tab = "desk";
  private sel = 0;
  private janjiPick: number[] = [];
  private budget: number[] = [25, 25, 25, 25];
  private assignIndex = 0;
  private hintOn = false;
  private numsOn = false;
  private paused = false;
  private padsVisible = false;
  private lastKey = "";

  constructor(shell: GameShell, hooks: PemimpinSceneHooks) {
    super("pemimpin-nusantara");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new PemimpinSession();
  }

  create(): void {
    this.cameras.main.setBackgroundColor(BACKGROUND);
    this.padsVisible = window.matchMedia?.("(pointer: coarse)").matches ?? false;
    this.shell.setPadsVisible(this.padsVisible);
    this.bindInput();
    this.scale.on("resize", this.build, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.build, this);
      this.input.keyboard?.off("keydown", this.handleKey, this);
    });
    this.build();
  }

  update(): void {
    this.readPadControls();
  }

  /* ------------------------------- lifecycle ------------------------------- */

  setPaused(paused: boolean): void {
    this.paused = paused;
    this.session.setPaused(paused);
    this.updateHud();
  }

  restartLevel(): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.shell.hideDialog("level");
    this.session.restart();
    this.resetView();
    this.build();
  }

  nextLevel(): void {
    this.shell.hideDialog("result");
    this.session.continueAfterEnd();
    this.resetView();
    this.build();
  }

  /** Legacy "Main dari Level Saat Ini": resumes the saved campaign level. */
  playSavedLevel(): void {
    this.shell.hideDialog("result");
    this.session.newGame(this.session.progress.currentLevel);
    this.resetView();
    this.build();
  }

  jumpToLevel(level: number): void {
    this.shell.hideDialog("level");
    this.shell.hideDialog("result");
    this.session.newGame(level);
    this.resetView();
    this.build();
  }

  private resetView(): void {
    this.tab = "desk";
    this.sel = 0;
    this.janjiPick = [];
    this.budget = [25, 25, 25, 25];
    this.assignIndex = 0;
    this.lastKey = "";
  }

  /* --------------------------------- cheats -------------------------------- */

  boostCheat(): void {
    this.session.boostCheat();
    this.build();
  }

  moneyCheat(): void {
    this.session.moneyCheat();
    this.build();
  }

  shieldCheat(): void {
    this.session.shieldCheat();
    this.build();
  }

  toggleHintCheat(): boolean {
    this.hintOn = !this.hintOn;
    this.build();
    return this.hintOn;
  }

  toggleNumbersCheat(): boolean {
    this.numsOn = !this.numsOn;
    this.build();
    return this.numsOn;
  }

  get hinting(): boolean {
    return this.hintOn;
  }

  get numbersOn(): boolean {
    return this.numsOn;
  }

  /* -------------------------------- rendering ------------------------------ */

  private build(): void {
    if (!this.sys.isActive()) return;
    this.root?.destroy(true);
    this.root = this.add.container(0, 0);

    const state = this.session.state;
    const key = `${state.phase}:${state.sub}:${state.round}:${this.tab}:${state.over ? 1 : 0}:${state.p.staff.length}`;
    if (key !== this.lastKey) {
      this.lastKey = key;
      this.sel = 0;
    }
    if (state.phase === "budget" && this.budget.reduce((a, b) => a + b, 0) !== 100) {
      this.budget = [...state.p.alloc];
    }

    const width = this.scale.width;
    const height = this.scale.height;
    const padInset = this.padsVisible ? Math.min(160, height * 0.26) : 8;
    const margin = 8;
    const availH = height - padInset - margin;
    const compact = height < 430;

    const headerH = compact ? 38 : 46;
    const statsH = compact ? 28 : 34;
    const tabsH = state.phase === "play" && !state.over ? (compact ? 24 : 30) : compact ? 20 : 24;
    const footerH = compact ? 20 : 30;
    const contentY = margin + headerH + statsH + tabsH + 6;
    const contentH = Math.max(120, availH - contentY - footerH - 4);

    this.buildHeader(margin, margin, width - margin * 2, headerH);
    this.buildStats(margin, margin + headerH + 2, width - margin * 2, statsH);
    this.buildTabs(margin, margin + headerH + statsH + 4, width - margin * 2, tabsH);

    const contentRect: Rect = { x: margin, y: contentY, w: width - margin * 2, h: contentH };
    this.buildContentPanel(contentRect);
    this.buildFooter(margin, contentY + contentH + 4, width - margin * 2, footerH);

    this.updateHud();
  }

  private buildHeader(x: number, y: number, w: number, h: number): void {
    const s = this.session;
    const lv = s.level;
    const endless = s.levelNum > 100;
    const g = this.add.graphics();
    g.fillStyle(PANEL, 1);
    g.fillRoundedRect(x, y, w, h, 8);
    g.lineStyle(1, BORDER, 1);
    g.strokeRoundedRect(x, y, w, h, 8);
    this.root?.add(g);

    const meta = `L${s.levelNum}${endless ? " · Endless" : "/100"} · ${lv.tierName} · ${lv.reg}`;
    this.label(this.root!, x + 8, y + 4, meta, 10, ACCENT_CSS, { fontStyle: "bold" });
    const title = this.label(this.root!, x + 8, y + (h < 42 ? 15 : 19), lv.title, 11, TEXT_CSS, {
      fontStyle: "bold",
      wordWrap: { width: w - 16 },
    });
    title.setMaxLines(1);
    const objective = lv.objective && lv.objective !== lv.title ? ` · ${lv.objective}` : "";
    const missions = lv.missions.map((m) => `${ST[m.i]?.short ?? ""} ≥ ${m.v}`).join(" · ");
    this.label(
      this.root!,
      x + 8,
      y + (h < 42 ? 27 : 33),
      `${missions} · ${lv.paths} jalur${objective}`,
      8,
      MUTED_CSS,
      { wordWrap: { width: w - 16 } },
    ).setMaxLines(1);
  }

  private buildStats(x: number, y: number, w: number, h: number): void {
    const p = this.session.state.p;
    const gap = 4;
    const chipW = (w - gap * 4) / 5;
    ST.forEach((stat, i) => {
      const value = p.s[i] ?? 0;
      const cx = x + i * (chipW + gap);
      const g = this.add.graphics();
      g.fillStyle(PANEL, 1);
      g.fillRoundedRect(cx, y, chipW, h, 6);
      g.lineStyle(1, BORDER, 0.9);
      g.strokeRoundedRect(cx, y, chipW, h, 6);
      const color = value < 25 ? DANGER : value < 50 ? WARNING : SUCCESS;
      g.fillStyle(BORDER, 1);
      g.fillRoundedRect(cx + 5, y + h - 9, chipW - 10, 4, 2);
      g.fillStyle(color, 1);
      g.fillRoundedRect(cx + 5, y + h - 9, Math.max(2, ((chipW - 10) * clamp(value, 0, 100)) / 100), 4, 2);
      this.root?.add(g);
      this.label(this.root!, cx + 5, y + 4, stat.short, 8, MUTED_CSS);
      this.label(this.root!, cx + chipW - 5, y + 4, String(value), 9, value < 25 ? DANGER_CSS : TEXT_CSS, {
        fontStyle: "bold",
      }).setOrigin(1, 0);
    });
  }

  private buildTabs(x: number, y: number, w: number, h: number): void {
    const state = this.session.state;
    if (state.over || state.phase !== "play") {
      const label =
        state.phase === "staff"
          ? "AWAL JABATAN · PILIH TIM"
          : state.phase === "janji"
            ? "KAMPANYE · PILIH 3 JANJI"
            : state.phase === "budget"
              ? "MUSRENBANG · ALOKASI ANGGARAN"
              : state.phase === "end"
                ? "MASA JABATAN SELESAI"
                : state.sub === "instr"
                  ? "INSTRUKSI ATASAN"
                  : "MEJA KERJA";
      this.label(this.root!, x, y + 4, label, 9, MUTED_CSS).setLetterSpacing(1);
      return;
    }
    const tabs: [Tab, string][] = [
      ["desk", "Meja Kerja"],
      ["aspirasi", `Aspirasi (${state.reports.filter((r) => r.p == null).length})`],
      ["tim", "Bawahan"],
    ];
    const gap = 4;
    const tabW = (w - gap * 2) / 3;
    tabs.forEach(([id, text], i) => {
      const tx = x + i * (tabW + gap);
      const active = this.tab === id;
      const g = this.add.graphics();
      g.fillStyle(active ? ACCENT : PANEL, active ? 0.22 : 1);
      g.fillRoundedRect(tx, y, tabW, h, 6);
      g.lineStyle(1, active ? ACCENT : BORDER, 1);
      g.strokeRoundedRect(tx, y, tabW, h, 6);
      this.root?.add(g);
      this.label(this.root!, tx + tabW / 2, y + h / 2, text, 9, active ? TEXT_CSS : MUTED_CSS, {
        fontStyle: active ? "bold" : "normal",
      }).setOrigin(0.5);
      const hit = this.add
        .rectangle(tx, y, tabW, h, 0xffffff, 0.001)
        .setOrigin(0, 0)
        .setInteractive({ useHandCursor: true });
      hit.on("pointerdown", () => {
        this.tab = id;
        this.sel = 0;
        this.build();
      });
      this.root?.add(hit);
    });
  }

  private buildContentPanel(rect: Rect): void {
    const g = this.add.graphics();
    g.fillStyle(PANEL_ALT, 0.45);
    g.fillRoundedRect(rect.x, rect.y, rect.w, rect.h, 8);
    g.lineStyle(1, BORDER, 0.9);
    g.strokeRoundedRect(rect.x, rect.y, rect.w, rect.h, 8);
    this.root?.add(g);

    const content = this.add.container(rect.x, rect.y);
    this.root?.add(content);
    const innerW = rect.w - 16;
    const cursor = this.buildContent(content, 8, 8, innerW);
    const bounds = content.getBounds();
    const naturalH = Math.max(bounds.height, cursor, 12);
    const maxH = rect.h - 10;
    if (naturalH > maxH && naturalH > 0) {
      content.setScale(Math.max(0.45, maxH / naturalH));
    }
  }

  private buildContent(parent: Phaser.GameObjects.Container, x: number, y: number, w: number): number {
    const state = this.session.state;
    if (state.over) return this.buildEnd(parent, x, y, w);
    if (state.phase === "staff") return this.buildStaff(parent, x, y, w);
    if (state.phase === "janji") return this.buildJanji(parent, x, y, w);
    if (state.phase === "budget") return this.buildBudget(parent, x, y, w);
    if (this.tab === "aspirasi") return this.buildReports(parent, x, y, w);
    if (this.tab === "tim") return this.buildTeam(parent, x, y, w);
    return this.buildDesk(parent, x, y, w);
  }

  private buildFooter(x: number, y: number, w: number, h: number): void {
    const log = this.session.state.log.slice(-2);
    const lines = log.length ? log : ["Pilih opsi di meja kerja untuk memulai."];
    lines.forEach((line, i) => {
      this.label(this.root!, x, y + i * 10, line, 8, MUTED_CSS, { wordWrap: { width: w } }).setMaxLines(1);
    });
    if (h > 24 && this.scale.width > 520) {
      this.label(
        this.root!,
        x,
        y + 21,
        "← → pilih · Enter konfirmasi · Tab ganti tab · S sidak · A aspirasi · T tim · H bantuan · C cheat · R ulang",
        8,
        MUTED_CSS,
      ).setAlpha(0.8);
    }
  }

  /* -------------------------------- content -------------------------------- */

  private buildStaff(parent: Phaser.GameObjects.Container, x: number, y: number, w: number): number {
    const state = this.session.state;
    const need = TIER_CFG[state.lv.tier]?.staff ?? 0;
    const used = new Set(state.p.staff.map((g) => g.n));
    const options = state.staffOpts.filter((g) => !used.has(g.n));
    this.label(parent, x, y, state.p.staff.length >= need ? "Tim sudah lengkap." : `Awal jabatan · pilih ${need - state.p.staff.length} bawahan lagi`, 9, MUTED_CSS);
    this.label(parent, x, y + 16, "Siapa yang kamu angkat?", 13, TEXT_CSS, { fontStyle: "bold" });
    let cursor = y + 38;
    const cardH = 50;
    options.forEach((g, i) => {
      const fx = g.d
        .map((v, j) => (j === 4 ? (g.int <= 3 ? -3 : 0) : v))
        .map((v, j) => (v ? `${ST[j]?.short ?? ""} ${v > 0 ? "+" : ""}${v}` : ""))
        .filter(Boolean)
        .join(" · ");
      this.card(parent, x, cursor, w, cardH, `${g.n} · ${g.ty} · ${g.pos}`, `Kom ${g.kom} · Loy ${g.loy} · Itg ${g.int} · ${g.info}`, fx, {
        active: this.sel === i,
        accent: ACCENT,
        onClick: () => {
          this.session.appointStaff(state.staffOpts.indexOf(g));
          this.build();
        },
      });
      cursor += cardH + 4;
    });
    return cursor - y;
  }

  private buildJanji(parent: Phaser.GameObjects.Container, x: number, y: number, w: number): number {
    const state = this.session.state;
    const done = state.p.janji != null;
    const picks = done ? state.p.janji ?? [] : this.janjiPick;
    this.label(parent, x, y, done ? "Janji sudah diumumkan." : "Pilih 3 janji kampanye, ditagih di akhir masa jabatan", 9, MUTED_CSS);
    this.label(parent, x, y + 16, "Janji kampanye", 13, TEXT_CSS, { fontStyle: "bold" });
    const gap = 4;
    const cardW = (w - gap) / 2;
    const cardH = 30;
    JANJI.forEach((j, i) => {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const cx = x + col * (cardW + gap);
      const cy = y + 38 + row * (cardH + 4);
      const active = picks.includes(i);
      const g = this.add.graphics();
      g.fillStyle(active ? ACCENT : PANEL, active ? 0.24 : 1);
      g.fillRoundedRect(cx, cy, cardW, cardH, 6);
      g.lineStyle(1, active ? ACCENT : BORDER, 1);
      g.strokeRoundedRect(cx, cy, cardW, cardH, 6);
      parent.add(g);
      this.label(parent, cx + 6, cy + 3, `${i + 1}. ${j.l}`, 9, TEXT_CSS, {
        fontStyle: active ? "bold" : "normal",
        wordWrap: { width: cardW - 12 },
      }).setMaxLines(1);
      this.label(parent, cx + 6, cy + 17, `${ST[j.i]?.n ?? ""} ≥ ${state.lv.jn[i] ?? 50}`, 8, MUTED_CSS);
      this.label(parent, cx + cardW - 6, cy + 17, `+${j.g}/${-j.b}`, 8, active ? SUCCESS_CSS : MUTED_CSS).setOrigin(1, 0);
      if (!done) {
        const hit = this.add
          .rectangle(cx, cy, cardW, cardH, 0xffffff, 0.001)
          .setOrigin(0, 0)
          .setInteractive({ useHandCursor: true });
        hit.on("pointerdown", () => this.togglePromise(i));
        parent.add(hit);
      }
    });
    const rows = Math.ceil(JANJI.length / 2);
    let cursor = y + 38 + rows * (cardH + 4) + 4;
    if (!done) {
      this.primaryButton(parent, x, cursor, w, 34, `Umumkan janji (${picks.length}/3)`, picks.length === 3, () => {
        this.session.announcePromises([...this.janjiPick]);
        this.build();
      });
      cursor += 38;
    }
    return cursor - y;
  }

  private buildBudget(parent: Phaser.GameObjects.Container, x: number, y: number, w: number): number {
    const state = this.session.state;
    const done = state.bd;
    this.label(parent, x, y, done ? "Anggaran sudah ditetapkan." : "Musrenbang · bagi 100% anggaran antar sektor", 9, MUTED_CSS);
    this.label(parent, x, y + 16, "Alokasi anggaran", 13, TEXT_CSS, { fontStyle: "bold" });
    let cursor = y + 38;
    const rowH = 32;
    SECT.forEach((name, i) => {
      const value = this.budget[i] ?? 0;
      const active = this.sel === i;
      const g = this.add.graphics();
      g.fillStyle(active ? ACCENT : PANEL, active ? 0.2 : 1);
      g.fillRoundedRect(x, cursor, w, rowH - 4, 6);
      g.lineStyle(1, active ? ACCENT : BORDER, 1);
      g.strokeRoundedRect(x, cursor, w, rowH - 4, 6);
      g.fillStyle(BORDER, 1);
      g.fillRoundedRect(x + 92, cursor + 12, w - 168, 5, 2);
      g.fillStyle(ACCENT, 1);
      g.fillRoundedRect(x + 92, cursor + 12, Math.max(2, ((w - 168) * value) / 100), 5, 2);
      parent.add(g);
      this.label(parent, x + 8, cursor + 5, name, 9, TEXT_CSS);
      this.label(parent, x + w - 72, cursor + 5, `${value}%`, 9, TEXT_CSS, { fontStyle: "bold" }).setOrigin(1, 0);
      this.smallButton(parent, x + w - 66, cursor + 4, 28, 20, "\u2212", done ? undefined : () => this.budgetStep(i, -5));
      this.smallButton(parent, x + w - 34, cursor + 4, 28, 20, "+", done ? undefined : () => this.budgetStep(i, 5));
      cursor += rowH;
    });
    const effect = vecText(allocVec(this.budget)) || "netral";
    this.label(parent, x, cursor + 2, `Efek per giliran: ${effect}`, 9, ACCENT_CSS);
    cursor += 16;
    this.label(
      parent,
      x,
      cursor,
      `Loyalitas bawahan: ${state.p.loyal}% · efek tim: ${vecText(teamVec(state.p)) || "netral"}`,
      8,
      MUTED_CSS,
    );
    cursor += 18;
    if (!done) {
      this.primaryButton(parent, x, cursor, w, 34, "Tetapkan anggaran", true, () => {
        this.session.setBudget([...this.budget]);
        this.build();
      });
      cursor += 38;
    }
    return cursor - y;
  }

  private buildDesk(parent: Phaser.GameObjects.Container, x: number, y: number, w: number): number {
    const state = this.session.state;
    const isInstr = state.sub === "instr";
    const options: readonly GameOption[] = isInstr
      ? state.instr?.o.map((o) => ({ l: o.l, e: o.e })) ?? []
      : state.lv.deck[state.round]?.o ?? [];
    const head = isInstr ? state.instr?.h ?? "" : state.lv.deck[state.round]?.h ?? "";
    this.label(
      parent,
      x,
      y,
      isInstr
        ? "Instruksi atasan"
        : `Giliran ${state.round + 1}/${state.lv.term} · Inisiatif +2 Kepercayaan`,
      9,
      isInstr ? WARNING_CSS : MUTED_CSS,
    );
    this.label(parent, x, y + 16, head, 13, TEXT_CSS, { fontStyle: "bold", wordWrap: { width: w } });
    let cursor = y + 44;
    const hint = this.hintOn ? this.session.hintIndex() : -1;
    options.forEach((option, i) => {
      const inc = isInstr ? (state.instr?.o[i]?.sup ?? 0) : 0;
      const sub = isInstr ? `Dukungan Pusat ${inc > 0 ? "+" : ""}${inc}` : undefined;
      const cardH = sub ? 46 : 44;
      this.card(parent, x, cursor, w, cardH, option.l, sub, this.fx(option.e), {
        active: this.sel === i,
        hint: hint === i,
        onClick: () => {
          this.session.chooseOption(i);
          this.afterAction();
        },
      });
      cursor += cardH + 4;
    });
    if (!isInstr) {
      const p = state.p;
      const canSidak = p.sidak > 0 && (p.s[1] ?? 0) > 5;
      this.secondaryButton(
        parent,
        x,
        cursor + 2,
        w,
        28,
        `Sidak lapangan (sisa ${p.sidak}) · Per +4, Stb −3, Kas −2, padamkan viral`,
        canSidak,
        () => {
          this.session.fieldInspection();
          this.afterAction();
        },
      );
      cursor += 34;
    }
    return cursor - y;
  }

  private buildReports(parent: Phaser.GameObjects.Container, x: number, y: number, w: number): number {
    const state = this.session.state;
    this.label(parent, x, y, "Keluhan masuk, urgensi & bola salju viral", 9, MUTED_CSS);
    this.label(parent, x, y + 16, "Aspirasi & Medsos", 13, TEXT_CSS, { fontStyle: "bold" });
    let cursor = y + 38;
    if (!state.reports.length) {
      this.label(parent, x, cursor, "Belum ada laporan warga masuk.", 10, MUTED_CSS);
      cursor += 20;
    }
    const staff = state.p.staff;
    state.reports.forEach((report, i) => {
      const open = report.p == null;
      const cardH = open ? 92 : 62;
      const g = this.add.graphics();
      g.fillStyle(report.viral ? DANGER : PANEL, report.viral ? 0.15 : 1);
      g.fillRoundedRect(x, cursor, w, cardH, 8);
      g.lineStyle(1, report.viral ? DANGER : this.sel === i ? ACCENT : BORDER, 1);
      g.strokeRoundedRect(x, cursor, w, cardH, 8);
      parent.add(g);
      this.label(parent, x + 8, cursor + 5, report.h, 10, TEXT_CSS, {
        fontStyle: "bold",
        wordWrap: { width: w - 80 },
      }).setMaxLines(1);
      const tag = report.viral ? "#VIRAL" : `\u23f3${report.timer}`;
      this.label(parent, x + w - 8, cursor + 5, tag, 9, report.viral ? DANGER_CSS : MUTED_CSS, {
        fontStyle: "bold",
      }).setOrigin(1, 0);
      this.label(parent, x + 8, cursor + 20, report.b, 8, MUTED_CSS, { wordWrap: { width: w - 16 } }).setMaxLines(2);
      this.label(
        parent,
        x + 8,
        cursor + 46,
        `Urgensi ${"\u25b2".repeat(report.u)} · Butuh: ${report.need}${open && !report.viral ? ` · sisa ${report.timer} giliran` : ""}`,
        8,
        MUTED_CSS,
      );
      if (open) {
        const canQuick = state.p.sidak > 0 && (state.p.s[1] ?? 0) > 5;
        const by = cursor + 62;
        this.smallButton(parent, x + 8, by, 96, 22, "Respon Cepat", canQuick ? () => {
          this.session.respond(report.id, 0);
          this.afterAction();
        } : undefined);
        if (staff.length) {
          const member = staff[this.assignIndex % staff.length];
          this.smallButton(parent, x + 110, by, 110, 22, `Disposisi: ${member?.n ?? ""}`, () => {
            this.session.respond(report.id, 1, this.assignIndex % staff.length);
            this.afterAction();
          });
          this.smallButton(parent, x + 226, by, 54, 22, "Ganti", () => {
            this.assignIndex = (this.assignIndex + 1) % Math.max(1, staff.length);
            this.build();
          });
        }
        this.smallButton(parent, x + w - 74, by, 66, 22, "Abaikan", () => {
          this.session.respond(report.id, 2);
          this.afterAction();
        });
      } else {
        const status =
          report.p === 0
            ? "respon cepat"
            : report.p === 1
              ? `disposisi (${report.eta && report.eta > 0 ? `${report.eta} giliran lagi` : "selesai"})`
              : "diabaikan";
        this.label(parent, x + 8, cursor + 62, `Status: ${status}.`, 8, ACCENT_CSS);
      }
      cursor += cardH + 6;
    });
    this.label(
      parent,
      x,
      cursor + 2,
      "Respon Cepat: Per +4, Stb −3, Kas −2. Disposisi: selesai 2–4 giliran; cocokkan pos & kompetensi staf.",
      8,
      MUTED_CSS,
      { wordWrap: { width: w } },
    );
    return cursor + 20 - y;
  }

  private buildTeam(parent: Phaser.GameObjects.Container, x: number, y: number, w: number): number {
    const state = this.session.state;
    const staff = state.p.staff;
    this.label(parent, x, y, "Manajemen bawahan", 9, MUTED_CSS);
    this.label(parent, x, y + 16, "Jajaran Bawahan", 13, TEXT_CSS, { fontStyle: "bold" });
    const avg = staff.length ? Math.round(staff.reduce((a, g) => a + g.int, 0) / staff.length) : 0;
    this.label(parent, x, y + 36, `Loyalitas: ${state.p.loyal}% · Integritas rata-rata: ${staff.length ? avg : "—"}`, 9, ACCENT_CSS);
    let cursor = y + 54;
    if (!staff.length) {
      this.label(parent, x, cursor, "Jabatan ini tidak punya bawahan. Kelola lingkungan sendiri.", 10, MUTED_CSS, {
        wordWrap: { width: w },
      });
      cursor += 20;
    }
    staff.forEach((member, i) => {
      const cardH = 44;
      const g = this.add.graphics();
      g.fillStyle(PANEL, 1);
      g.fillRoundedRect(x, cursor, w, cardH, 8);
      g.lineStyle(1, this.sel === i ? ACCENT : BORDER, 1);
      g.strokeRoundedRect(x, cursor, w, cardH, 8);
      parent.add(g);
      this.label(parent, x + 8, cursor + 5, `${member.n} · ${member.ty}`, 10, TEXT_CSS, { fontStyle: "bold" });
      this.label(parent, x + 8, cursor + 20, `${member.pos} · Kom ${member.kom} · Loy ${member.loy} · Itg ${member.int}`, 8, MUTED_CSS);
      this.smallButton(parent, x + w - 72, cursor + 8, 64, 26, "Mutasi", staff.length > 1 ? () => {
        this.session.mutateStaff(i);
        this.afterAction();
      } : undefined);
      cursor += cardH + 5;
    });
    this.label(
      parent,
      x,
      cursor + 2,
      "Loyalitas dipengaruhi porsi Gaji pegawai. Di bawah 35% pelayanan melambat dan efek tim melemah.",
      8,
      MUTED_CSS,
      { wordWrap: { width: w } },
    );
    return cursor + 20 - y;
  }

  private buildEnd(parent: Phaser.GameObjects.Container, x: number, y: number, w: number): number {
    const s = this.session;
    const over = s.state.over;
    if (!over) return 0;
    const p = s.state.p;
    this.label(parent, x, y, over.win ? "Masa jabatan berhasil" : "Masa jabatan berakhir", 15, over.win ? SUCCESS_CSS : DANGER_CSS, {
      fontStyle: "bold",
    });
    this.label(parent, x, y + 22, `Level ${over.levelNum}${over.levelNum > 100 ? " (Endless)" : " / 100"} · ${s.level.title}`, 9, MUTED_CSS, {
      wordWrap: { width: w },
    });
    this.label(parent, x, y + 38, over.why, 9, TEXT_CSS, { wordWrap: { width: w } });
    this.label(parent, x, y + 58, `Skor: ${over.sc} · Peringkat: ${s.rank} · Terbaik: ${Math.max(s.best, over.sc)}`, 10, ACCENT_CSS);
    this.label(parent, x, y + 74, `Janji: ${s.promiseText || "—"} (${s.promisePoints >= 0 ? "+" : ""}${s.promisePoints} poin)`, 8, MUTED_CSS, {
      wordWrap: { width: w },
    });
    this.label(
      parent,
      x,
      y + 88,
      `Modal: Sosial ${p.assets.sosial} · Jaringan ${p.assets.jaringan.length} · Logistik ${p.assets.logistik} · Prestasi ${p.assets.prestasi.length} · Skandal ${p.assets.skandal.length}`,
      8,
      MUTED_CSS,
      { wordWrap: { width: w } },
    );
    let cursor = y + 106;
    this.primaryButton(parent, x, cursor, w, 32, over.win ? `Lanjut Level ${over.nextLevel}` : `Coba Lagi Level ${over.levelNum}`, true, () => {
      this.nextLevel();
    });
    cursor += 36;
    this.secondaryButton(parent, x, cursor, w, 28, "Main dari Level Saat Ini", true, () => {
      this.playSavedLevel();
    });
    return cursor + 30 - y;
  }

  /* --------------------------------- pieces -------------------------------- */

  private fx(e: readonly number[]): string {
    return e
      .map((v, j) => {
        if (!v) return "";
        const magnitude = Math.abs(v) >= 8 ? 2 : 1;
        const glyph = this.numsOn ? `${v > 0 ? "+" : ""}${v}` : (v > 0 ? "\u25b2" : "\u25bc").repeat(magnitude);
        return `${ST[j]?.short ?? ""} ${glyph}`;
      })
      .filter(Boolean)
      .join(" · ");
  }

  private card(
    parent: Phaser.GameObjects.Container,
    x: number,
    y: number,
    w: number,
    h: number,
    title: string,
    sub: string | undefined,
    fx: string,
    options: CardOptions,
  ): void {
    const g = this.add.graphics();
    g.fillStyle(options.active ? ACCENT : PANEL, options.active ? 0.22 : 1);
    g.fillRoundedRect(x, y, w, h, 7);
    g.lineStyle(1, options.active ? ACCENT : BORDER, 1);
    g.strokeRoundedRect(x, y, w, h, 7);
    if (options.hint) {
      g.fillStyle(WARNING, 1);
      g.fillRoundedRect(x, y + 6, 3, h - 12, 1.5);
    }
    parent.add(g);
    this.label(parent, x + 9, y + 5, title, 10, TEXT_CSS, {
      fontStyle: "bold",
      wordWrap: { width: w - (fx ? 108 : 18) },
    }).setMaxLines(1);
    if (sub) this.label(parent, x + 9, y + 20, sub, 8, MUTED_CSS, { wordWrap: { width: w - 18 } }).setMaxLines(1);
    if (fx) {
      this.label(parent, x + w - 8, y + h - 15, fx, 8, options.hint ? WARNING_CSS : MUTED_CSS).setOrigin(1, 0);
    }
    if (options.onClick && !options.disabled) {
      const hit = this.add
        .rectangle(x, y, w, h, 0xffffff, 0.001)
        .setOrigin(0, 0)
        .setInteractive({ useHandCursor: true });
      hit.on("pointerdown", options.onClick);
      parent.add(hit);
    }
  }

  private primaryButton(
    parent: Phaser.GameObjects.Container,
    x: number,
    y: number,
    w: number,
    h: number,
    text: string,
    enabled: boolean,
    onClick: () => void,
  ): void {
    const g = this.add.graphics();
    g.fillStyle(ACCENT, enabled ? 1 : 0.35);
    g.fillRoundedRect(x, y, w, h, 7);
    parent.add(g);
    this.label(parent, x + w / 2, y + h / 2, text, 10, "#ffffff", { fontStyle: "bold" }).setOrigin(0.5);
    if (!enabled) return;
    const hit = this.add
      .rectangle(x, y, w, h, 0xffffff, 0.001)
      .setOrigin(0, 0)
      .setInteractive({ useHandCursor: true });
    hit.on("pointerdown", onClick);
    parent.add(hit);
  }

  private secondaryButton(
    parent: Phaser.GameObjects.Container,
    x: number,
    y: number,
    w: number,
    h: number,
    text: string,
    enabled: boolean,
    onClick: () => void,
  ): void {
    const g = this.add.graphics();
    g.fillStyle(PANEL, 1);
    g.fillRoundedRect(x, y, w, h, 7);
    g.lineStyle(1, enabled ? BORDER : PANEL_ALT, 1);
    g.strokeRoundedRect(x, y, w, h, 7);
    parent.add(g);
    this.label(parent, x + w / 2, y + h / 2, text, 9, enabled ? TEXT_CSS : MUTED_CSS).setOrigin(0.5);
    if (!enabled) return;
    const hit = this.add
      .rectangle(x, y, w, h, 0xffffff, 0.001)
      .setOrigin(0, 0)
      .setInteractive({ useHandCursor: true });
    hit.on("pointerdown", onClick);
    parent.add(hit);
  }

  private smallButton(
    parent: Phaser.GameObjects.Container,
    x: number,
    y: number,
    w: number,
    h: number,
    text: string,
    onClick?: () => void,
  ): void {
    const g = this.add.graphics();
    g.fillStyle(PANEL, 1);
    g.fillRoundedRect(x, y, w, h, 5);
    g.lineStyle(1, onClick ? BORDER : PANEL_ALT, 1);
    g.strokeRoundedRect(x, y, w, h, 5);
    parent.add(g);
    this.label(parent, x + w / 2, y + h / 2, text, 8, onClick ? TEXT_CSS : MUTED_CSS).setOrigin(0.5);
    if (!onClick) return;
    const hit = this.add
      .rectangle(x, y, w, h, 0xffffff, 0.001)
      .setOrigin(0, 0)
      .setInteractive({ useHandCursor: true });
    hit.on("pointerdown", onClick);
    parent.add(hit);
  }

  private label(
    parent: Phaser.GameObjects.Container,
    x: number,
    y: number,
    value: string,
    size: number,
    color: string,
    style: Phaser.Types.GameObjects.Text.TextStyle = {},
  ): Phaser.GameObjects.Text {
    const text = this.add.text(x, y, value, {
      fontFamily: FONT,
      fontSize: `${size}px`,
      color,
      ...style,
    });
    parent.add(text);
    return text;
  }

  /* --------------------------------- actions -------------------------------- */

  private togglePromise(index: number): void {
    const at = this.janjiPick.indexOf(index);
    if (at >= 0) this.janjiPick.splice(at, 1);
    else {
      if (this.janjiPick.length >= 3) this.janjiPick.shift();
      this.janjiPick.push(index);
    }
    this.build();
  }

  private budgetStep(index: number, delta: number): void {
    const next = clamp((this.budget[index] ?? 0) + delta, 0, 100);
    this.budget = rebalanceBudget(this.budget, index, next);
    this.build();
  }

  private afterAction(): void {
    this.build();
    this.showResultIfOver();
  }

  private showResultIfOver(): void {
    const over = this.session.state.over;
    if (!over) return;
    const actions = [
      {
        label: over.win ? `Lanjut Level ${over.nextLevel}` : `Coba Lagi Level ${over.levelNum}`,
        variant: "primary" as const,
        onClick: () => this.nextLevel(),
      },
      { label: "Ulangi level ini", onClick: () => this.restartLevel() },
    ];
    this.shell.showDialog("result", {
      title: over.win ? "Masa jabatan berhasil" : "Masa jabatan berakhir",
      body:
        `${over.why} Skor ${over.sc}. Janji: ${this.session.promiseText || "—"}. ` +
        `Peringkat ${this.session.rank} · terbaik ${Math.max(this.session.best, over.sc)}.`,
      actions,
    });
  }

  /* ---------------------------------- hud ---------------------------------- */

  private updateHud(): void {
    const s = this.session;
    const lv = s.level;
    this.shell.setChip("status", this.statusLabel());
    this.shell.setChip("level", `L${s.levelNum}`);
    this.shell.setChip("tier", lv.tierName);
    this.shell.setChip("round", `${Math.min(s.state.round + 1, lv.term)}/${lv.term}`);
    this.shell.setChip("score", String(s.score));
    this.shell.setChip("mission", `${s.missionMet}/${lv.missions.length}`);
    this.shell.setChip("best", s.best ? String(s.best) : "—");
  }

  private statusLabel(): string {
    if (this.paused || this.shell.isPaused()) return "JEDA";
    const state = this.session.state;
    if (state.over) return "SELESAI";
    if (state.phase === "staff") return "PILIH TIM";
    if (state.phase === "janji") return "KAMPANYE";
    if (state.phase === "budget") return "MUSRENBANG";
    const flags: string[] = [];
    if (state.p.cheat) flags.push("CHEAT");
    if (state.p.viral) flags.push("VIRAL");
    return flags.length ? `GILIRAN·${flags.join("·")}` : "GILIRAN";
  }

  /* --------------------------------- input ---------------------------------- */

  private bindInput(): void {
    const keyboard = this.input.keyboard;
    if (keyboard) {
      keyboard.on("keydown", this.handleKey, this);
      keyboard.addCapture("UP,DOWN,LEFT,RIGHT,SPACE,TAB");
    }
  }

  private handleKey(event: KeyboardEvent): void {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) return;
    const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
    const state = this.session.state;

    if (key === "h" || key === "?") {
      event.preventDefault();
      this.toggleHelp();
      return;
    }
    if (key === "c") {
      event.preventDefault();
      this.toggleCheats();
      return;
    }
    if (key === "r") {
      event.preventDefault();
      this.restartLevel();
      return;
    }
    if (key === "l") {
      event.preventDefault();
      this.hooks.onLevel();
      return;
    }
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;

    if (key === "Tab") {
      event.preventDefault();
      if (state.phase === "play" && !state.over) {
        this.tab = this.tab === "desk" ? "aspirasi" : this.tab === "aspirasi" ? "tim" : "desk";
        this.sel = 0;
        this.build();
      }
      return;
    }
    if (key === "a") {
      this.tab = "aspirasi";
      this.sel = 0;
      this.build();
      return;
    }
    if (key === "t") {
      this.tab = "tim";
      this.sel = 0;
      this.build();
      return;
    }

    if (state.over) {
      if (event.code === "Enter" || event.code === "Space") {
        event.preventDefault();
        this.nextLevel();
      }
      return;
    }

    if (state.phase === "janji") {
      const num = Number(key);
      if (Number.isInteger(num) && num >= 1 && num <= JANJI.length) {
        event.preventDefault();
        this.togglePromise(num - 1);
      } else if (event.code === "Enter" && this.janjiPick.length === 3) {
        event.preventDefault();
        this.session.announcePromises([...this.janjiPick]);
        this.build();
      }
      return;
    }

    if (state.phase === "budget") {
      if (event.code === "ArrowUp" || event.code === "ArrowLeft") {
        event.preventDefault();
        this.sel = (this.sel + SECT.length - 1) % SECT.length;
        this.build();
      } else if (event.code === "ArrowDown" || event.code === "ArrowRight") {
        event.preventDefault();
        this.sel = (this.sel + 1) % SECT.length;
        this.build();
      } else if (key === "-" || key === "_") {
        this.budgetStep(this.sel, -5);
      } else if (key === "+" || key === "=") {
        this.budgetStep(this.sel, 5);
      } else if (event.code === "Enter") {
        event.preventDefault();
        this.session.setBudget([...this.budget]);
        this.build();
      }
      return;
    }

    if (state.phase === "staff") {
      const options = state.staffOpts.filter((g) => !state.p.staff.some((m) => m.n === g.n));
      const num = Number(key);
      if (Number.isInteger(num) && num >= 1 && num <= options.length) {
        const picked = options[num - 1];
        if (picked) {
          this.session.appointStaff(state.staffOpts.indexOf(picked));
          this.build();
        }
      }
      return;
    }

    if (state.phase !== "play") return;
    if (key === "s") {
      this.session.fieldInspection();
      this.afterAction();
      return;
    }
    const list = this.currentListLength();
    if (event.code === "ArrowLeft" || event.code === "ArrowUp") {
      event.preventDefault();
      this.sel = (this.sel + list - 1) % Math.max(1, list);
      this.build();
    } else if (event.code === "ArrowRight" || event.code === "ArrowDown") {
      event.preventDefault();
      this.sel = (this.sel + 1) % Math.max(1, list);
      this.build();
    } else if (/^[1-9]$/.test(key)) {
      event.preventDefault();
      this.confirmSelection(Number(key) - 1);
    } else if (event.code === "Enter" || event.code === "Space") {
      event.preventDefault();
      this.confirmSelection(this.sel);
    }
  }

  private currentListLength(): number {
    const state = this.session.state;
    if (state.phase !== "play") return 1;
    if (this.tab === "aspirasi") return Math.max(1, state.reports.length);
    if (this.tab === "tim") return Math.max(1, state.p.staff.length);
    return state.sub === "instr" ? state.instr?.o.length ?? 1 : state.lv.deck[state.round]?.o.length ?? 1;
  }

  private confirmSelection(index: number): void {
    const state = this.session.state;
    if (state.phase !== "play") return;
    if (this.tab === "aspirasi") {
      const report = state.reports[index];
      if (report && report.p == null) {
        this.session.respond(report.id, 0);
        this.afterAction();
      }
      return;
    }
    if (this.tab === "tim") {
      this.session.mutateStaff(index);
      this.afterAction();
      return;
    }
    this.session.chooseOption(index);
    this.afterAction();
  }

  private toggleHelp(): void {
    if (this.shell.isDialogOpen("help")) {
      this.shell.hideDialog("help");
      return;
    }
    if (this.shell.isDialogOpen()) return;
    this.hooks.onHelp();
  }

  private toggleCheats(): void {
    if (this.shell.isDialogOpen("cheats")) {
      this.shell.hideDialog("cheats");
      return;
    }
    if (this.shell.isDialogOpen()) return;
    this.hooks.onCheats();
  }

  private readPadControls(): void {
    const shell = this.shell;
    const pressed = {
      left: shell.consumePress(0, "left"),
      right: shell.consumePress(0, "right"),
      up: shell.consumePress(0, "up"),
      down: shell.consumePress(0, "down"),
      ok: shell.consumePress(0, "ok"),
      sidak: shell.consumePress(0, "sidak"),
      aspirasi: shell.consumePress(0, "aspirasi"),
      tim: shell.consumePress(0, "tim"),
      hint: shell.consumePress(0, "hint"),
      level: shell.consumePress(0, "level"),
    };
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    if (pressed.level) {
      this.hooks.onLevel();
      return;
    }
    if (pressed.hint) {
      this.hintOn = !this.hintOn;
      this.build();
    }
    if (pressed.aspirasi) {
      this.tab = "aspirasi";
      this.sel = 0;
      this.build();
    }
    if (pressed.tim) {
      this.tab = "tim";
      this.sel = 0;
      this.build();
    }
    if (pressed.sidak) {
      this.session.fieldInspection();
      this.afterAction();
    }
    const state = this.session.state;
    if (state.over) {
      if (pressed.ok) this.nextLevel();
      return;
    }
    if (state.phase === "janji") {
      if (pressed.ok && this.janjiPick.length === 3) {
        this.session.announcePromises([...this.janjiPick]);
        this.build();
      }
      return;
    }
    if (state.phase === "budget") {
      if (pressed.up || pressed.left) this.sel = (this.sel + SECT.length - 1) % SECT.length;
      if (pressed.down || pressed.right) this.sel = (this.sel + 1) % SECT.length;
      if (pressed.ok) this.session.setBudget([...this.budget]);
      this.build();
      return;
    }
    if (state.phase === "staff") {
      if (pressed.ok) {
        const options = state.staffOpts.filter((g) => !state.p.staff.some((m) => m.n === g.n));
        const picked = options[0];
        if (picked) this.session.appointStaff(state.staffOpts.indexOf(picked));
        this.build();
      }
      return;
    }
    if (state.phase !== "play") return;
    const list = this.currentListLength();
    if (pressed.left || pressed.up) {
      this.sel = (this.sel + list - 1) % Math.max(1, list);
      this.build();
    }
    if (pressed.right || pressed.down) {
      this.sel = (this.sel + 1) % Math.max(1, list);
      this.build();
    }
    if (pressed.ok) this.confirmSelection(this.sel);
  }
}
