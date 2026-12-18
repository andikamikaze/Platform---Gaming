/*
 * Phaser view for Pemimpin Nusantara: the leader's desk, citizen reports,
 * staff cabinet and the campaign flow. All rules and state live in logic.ts,
 * levels.ts and session.ts.
 *
 * Visuals follow the shared pixel kit as an "archipelago council table": a
 * brown council desktop, an OS 9x document well for the working paper, island
 * and faction stamps, influence/treasury wells for the five indicators, and
 * decision cards raised with key caps. Cartridge colours come from
 * `cartridge("pemimpin-nusantara")`.
 */
import Phaser from "phaser";
import {
  DITHER,
  MIX,
  VGA,
  bevelRect,
  cartridge,
  ditherFill,
  hardShadow,
  hex,
  patternTexture,
  pixelRect,
  pixelTextStyle,
  stampSprite,
  wellRect,
  type PixelTextSize,
} from "../../engine/pixel";
import type { GameShell } from "../../shell/GameShell";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import {
  JANJI,
  NEIGHBORS,
  PRES_DOMAINS,
  SECT,
  ST,
  TIER_CFG,
  allocVec,
  clamp,
  computeApbn,
  rebalanceBudget,
  teamVec,
  vecText,
  visitSites,
  type GameOption,
} from "./logic";
import { PemimpinSession } from "./session";

const C = cartridge("pemimpin-nusantara");

/* Council table: brown desktop, white paper, navy chrome, yellow seal. */
const DESKTOP = C.field;
const DESKTOP_DEEP = C.fieldDeep;
const CHROME = VGA.silver;
const CHROME_LIGHT = VGA.white;
const CHROME_DARK = MIX.inkMuted;
const PAPER = C.paper;
const INK = C.ink;
const MUTED = MIX.inkMuted;
const TITLE = VGA.navy;
const ACCENT = C.accent;
const DANGER = C.danger;
const DANGER_BRIGHT = VGA.red;
const REWARD = C.reward;
const WARNING = VGA.yellow;
const WATER_LIGHT = VGA.cyan;

/* ------------------------------ stamped art ------------------------------- */

const ISLAND_ART = [
  "....G...",
  "...GGG..",
  "..GGGGG.",
  "WWWWWWWW",
  ".WWWWWW.",
] as const;
const ISLAND_PALETTE = { G: VGA.green, W: WATER_LIGHT };

const CROWN_ART = [
  "Y..Y..Y",
  "YY.Y.YY",
  "YYYYYYY",
  "YYYYYYY",
] as const;
const CROSS_ART = [
  "KK.KK",
  "KK.KK",
  ".KKK.",
  "..K..",
  ".KKK.",
  "KK.KK",
] as const;

const STAFF_STAMP: Record<string, readonly string[]> = {
  Teknokrat: ["G.G.G", ".GGG.", "GGGGG", ".GGG.", "G.G.G"],
  Penjilat: ["MMMMM", "M.M.M", "MMMMM", ".MMM.", "..M.."],
  Populis: ["...PP", "..PPP", ".PPPP", "..PPP", "...PP"],
};

/** One shared letter palette so every stamp reads as the same ink set. */
const STAMP_PALETTE: Record<string, number> = {
  G: VGA.green,
  g: MIX.deepGreen,
  M: VGA.maroon,
  m: MIX.deepMaroon,
  P: VGA.purple,
  p: MIX.deepPurple,
  Y: VGA.yellow,
  y: VGA.olive,
  W: VGA.white,
  K: VGA.black,
};

/* --------------------------------- types ---------------------------------- */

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
  keycap?: string;
  stamp?: readonly string[];
  note?: string;
  onClick?: () => void;
}

interface LabelOptions {
  bold?: boolean;
  display?: boolean;
  wrap?: number;
  maxLines?: number;
  originX?: number;
  originY?: number;
}

export interface PemimpinSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
  onLevel: () => void;
}

type Tab = "desk" | "aspirasi" | "tim" | "kenegaraan";

export class PemimpinScene extends Phaser.Scene {
  readonly session: PemimpinSession;

  private readonly shell: GameShell;
  private readonly hooks: PemimpinSceneHooks;
  private root: Phaser.GameObjects.Container | null = null;
  private wallpaper: Phaser.GameObjects.TileSprite | null = null;

  private tab: Tab = "desk";
  private visitActive = false;
  private visitPos = { x: 7, y: 3 };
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
    this.cameras.main.setBackgroundColor(DESKTOP_DEEP);
    this.wallpaper = this.add
      .tileSprite(
        0,
        0,
        this.scale.width,
        this.scale.height,
        patternTexture(this, "pemimpin-nusantara-desktop", DESKTOP, DESKTOP_DEEP, DITHER.check50, 4),
      )
      .setOrigin(0, 0)
      .setDepth(-10);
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

  /** Pause menu: wipe saved progress and start the campaign over. */
  newGame(): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.shell.hideDialog("level");
    this.session.resetCampaign();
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

  /** Loads any level for practice; progress is never saved. */
  loadLevel(level: number): void {
    this.shell.hideDialog("level");
    this.shell.hideDialog("result");
    this.session.cheatJump(Math.max(1, Math.floor(level)));
    this.resetView();
    this.build();
  }

  /** Level block for the shared cheat menu. */
  cheatLevels(): CheatLevelNav {
    const session = this.session;
    return {
      level: session.levelNum,
      hint: "Level 1-100 terkurasi, 101+ endless. Lompatan adalah mode latihan.",
      select: (level) => this.loadLevel(level),
      next: () => this.loadLevel(session.levelNum + 1),
      prev: () => this.loadLevel(session.levelNum - 1),
    };
  }

  private resetView(): void {
    this.tab = "desk";
    this.visitActive = false;
    this.visitPos = { x: 7, y: 3 };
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
    this.wallpaper?.setSize(width, height);
    const padInset = this.padsVisible ? Math.min(160, height * 0.26) : 8;
    const margin = 8;
    const availH = height - padInset - margin;
    const compact = height < 430;

    const headerH = compact ? 44 : 60;
    const statsH = compact ? 30 : 38;
    const tabsH = state.phase === "play" && !state.over ? (compact ? 24 : 30) : compact ? 18 : 24;
    const footerH = compact ? 18 : 36;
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
    this.root?.add(g);

    // Raised silver console with a navy document title bar.
    hardShadow(g, x, y, w, h, 2, INK);
    bevelRect(g, x, y, w, h, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });

    const barH = 16;
    const barX = x + 2;
    const barY = y + 2;
    const barW = w - 4;
    pixelRect(g, barX, barY, barW, barH, TITLE);
    pixelRect(g, barX, barY + barH, barW, 2, ACCENT);
    stampSprite(g, ISLAND_ART, ISLAND_PALETTE, barX + 8, barY + 8, 1);
    this.label(this.root!, barX + 18, barY, lv.tierName, 12, PAPER, {
      maxLines: 1,
      wrap: barW - 92,
    });
    this.label(this.root!, barX + barW - 4, barY, `L${s.levelNum}${endless ? "+" : "/100"}`, 12, PAPER, {
      originX: 1,
      maxLines: 1,
    });

    const titleY = barY + barH + 4;
    this.label(this.root!, x + 8, titleY, lv.title, 16, INK, {
      bold: true,
      wrap: w - 16,
      maxLines: 1,
    });
    if (h >= 52) {
      const objective = lv.objective && lv.objective !== lv.title ? ` · ${lv.objective}` : "";
      const missions = lv.missions.map((m) => `${ST[m.i]?.short ?? ""} ≥ ${m.v}`).join(" · ");
      this.label(
        this.root!,
        x + 8,
        titleY + 21,
        `${lv.reg} · ${missions} · ${lv.paths} jalur${objective}`,
        12,
        MUTED,
        { wrap: w - 16, maxLines: 1 },
      );
    }
  }

  private buildStats(x: number, y: number, w: number, h: number): void {
    const p = this.session.state.p;
    const gap = 4;
    const chipW = (w - gap * 4) / 5;
    ST.forEach((stat, i) => {
      const value = p.s[i] ?? 0;
      const cx = x + i * (chipW + gap);
      const g = this.add.graphics();
      this.root?.add(g);
      // Influence / treasury well: sunken paper readout with a segmented meter.
      wellRect(g, cx, y, chipW, h, PAPER, {
        light: CHROME_LIGHT,
        dark: CHROME_DARK,
        thickness: 2,
      });
      const tone = value < 25 ? DANGER_BRIGHT : value < 50 ? WARNING : REWARD;
      pixelRect(g, cx + 4, y + 5, 6, 6, tone);
      this.label(this.root!, cx + 13, y + 1, chipW >= 120 ? stat.n : stat.short, 12, INK, {
        maxLines: 1,
      });
      this.label(this.root!, cx + chipW - 4, y + 1, String(value), 12, INK, {
        bold: true,
        originX: 1,
        maxLines: 1,
      });
      this.meter(g, cx + 4, y + h - 9, chipW - 8, 5, value, tone);
    });
  }

  private buildTabs(x: number, y: number, w: number, h: number): void {
    const state = this.session.state;
    if (state.over || state.phase !== "play") {
      const g = this.add.graphics();
      this.root?.add(g);
      wellRect(g, x, y, w, h, PAPER, { thickness: 2 });
      pixelRect(g, x + 5, y + Math.round(h / 2) - 3, 6, 6, ACCENT);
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
      this.label(this.root!, x + 15, y + Math.round((h - 15) / 2), label, 12, MUTED, {
        maxLines: 1,
        wrap: w - 24,
      });
      return;
    }
    const tabs: [Tab, string][] = [
      ["desk", "Meja Kerja"],
      ["aspirasi", `Aspirasi (${state.reports.filter((r) => r.p == null).length})`],
      ["tim", "Bawahan"],
    ];
    if (state.lv.tier >= 6) tabs.push(["kenegaraan", "Kenegaraan"]);
    const gap = 4;
    const tabW = (w - gap * (tabs.length - 1)) / tabs.length;
    tabs.forEach(([id, text], i) => {
      const tx = x + i * (tabW + gap);
      const active = this.tab === id;
      const g = this.add.graphics();
      this.root?.add(g);
      if (active) {
        wellRect(g, tx, y, tabW, h, TITLE, { thickness: 2 });
        pixelRect(g, tx + 3, y + h - 5, tabW - 6, 3, ACCENT);
      } else {
        bevelRect(g, tx, y, tabW, h, {
          fill: CHROME,
          light: CHROME_LIGHT,
          dark: CHROME_DARK,
          thickness: 2,
        });
      }
      this.label(
        this.root!,
        tx + tabW / 2,
        y + Math.round((h - 15) / 2),
        text,
        12,
        active ? PAPER : INK,
        { originX: 0.5, bold: active, maxLines: 1 },
      );
      this.hit(this.root!, tx, y, tabW, h, () => {
        this.tab = id;
        this.sel = 0;
        this.build();
      });
    });
  }

  private buildContentPanel(rect: Rect): void {
    const g = this.add.graphics();
    this.root?.add(g);
    // OS 9x document: raised silver frame, sunken paper page, corner ticks.
    hardShadow(g, rect.x, rect.y, rect.w, rect.h, 2, INK);
    bevelRect(g, rect.x, rect.y, rect.w, rect.h, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    wellRect(g, rect.x + 4, rect.y + 4, rect.w - 8, rect.h - 8, PAPER, {
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    const tick = 4;
    for (const [cx, cy] of [
      [rect.x + 10, rect.y + 10],
      [rect.x + rect.w - 10 - tick, rect.y + 10],
      [rect.x + 10, rect.y + rect.h - 10 - tick],
      [rect.x + rect.w - 10 - tick, rect.y + rect.h - 10 - tick],
    ] as const) {
      pixelRect(g, cx, cy, tick, 1, CHROME_DARK);
      pixelRect(g, cx, cy, 1, tick, CHROME_DARK);
    }

    const content = this.add.container(rect.x + 6, rect.y + 6);
    this.root?.add(content);
    const innerW = rect.w - 28;
    const cursor = this.buildContent(content, 8, 8, innerW);
    const bounds = content.getBounds();
    const naturalH = Math.max(bounds.height, cursor, 12);
    const maxH = rect.h - 20;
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
    if (this.visitActive && state.phase === "play" && state.lv.tier >= 6) return this.buildVisit(parent, x, y, w);
    if (this.tab === "kenegaraan" && state.lv.tier >= 6) return this.buildKenegaraan(parent, x, y, w);
    if (this.tab === "aspirasi") return this.buildReports(parent, x, y, w);
    if (this.tab === "tim") return this.buildTeam(parent, x, y, w);
    return this.buildDesk(parent, x, y, w);
  }

  private buildFooter(x: number, y: number, w: number, h: number): void {
    const log = this.session.state.log.slice(-2);
    const lines = log.length ? log : ["Pilih opsi di meja kerja untuk memulai."];
    const g = this.add.graphics();
    this.root?.add(g);
    wellRect(g, x, y, w, h, PAPER, { thickness: 2 });
    const lineH = 15;
    const top = y + Math.max(1, Math.round((h - lines.length * lineH) / 2));
    lines.forEach((line, i) => {
      pixelRect(g, x + 5, top + i * lineH + 6, 3, 3, i === 0 ? ACCENT : MUTED);
      this.label(this.root!, x + 13, top + i * lineH, line, 12, i === 0 ? INK : MUTED, {
        wrap: w - 20,
        maxLines: 1,
      });
    });
  }

  /* -------------------------------- content -------------------------------- */

  private buildStaff(parent: Phaser.GameObjects.Container, x: number, y: number, w: number): number {
    const state = this.session.state;
    const need = TIER_CFG[state.lv.tier]?.staff ?? 0;
    const used = new Set(state.p.staff.map((g) => g.n));
    const options = state.staffOpts.filter((g) => !used.has(g.n));
    let cursor = this.docHead(
      parent,
      x,
      y,
      w,
      state.p.staff.length >= need
        ? "KABINET LENGKAP"
        : `AWAL JABATAN · PILIH ${need - state.p.staff.length} BAWAHAN LAGI`,
      "Siapa yang kamu angkat?",
    );
    const cardH = 58;
    options.forEach((g, i) => {
      const fx = g.d
        .map((v, j) => (j === 4 ? (g.int <= 3 ? -3 : 0) : v))
        .map((v, j) => (v ? `${ST[j]?.short ?? ""} ${v > 0 ? "+" : ""}${v}` : ""))
        .filter(Boolean)
        .join(" · ");
      this.card(parent, x, cursor, w, cardH, `${g.n} · ${g.ty} · ${g.pos}`, `Kom ${g.kom} · Loy ${g.loy} · Itg ${g.int}`, fx, {
        active: this.sel === i,
        keycap: String(i + 1),
        stamp: STAFF_STAMP[g.ty],
        note: g.info,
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
    let cursor = this.docHead(
      parent,
      x,
      y,
      w,
      done ? "JANJI SUDAH DIUMUMKAN" : "PILIH 3 JANJI · DITAGIH DI AKHIR MASA JABATAN",
      "Janji kampanye",
    );
    const gap = 4;
    const cardW = (w - gap) / 2;
    const cardH = 52;
    JANJI.forEach((j, i) => {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const cx = x + col * (cardW + gap);
      const cy = cursor + row * (cardH + 4);
      const active = picks.includes(i);
      const g = this.add.graphics();
      parent.add(g);
      if (active) {
        wellRect(g, cx, cy, cardW, cardH, PAPER, { thickness: 2 });
        this.frameRect(g, cx, cy, cardW, cardH, ACCENT, 2);
      } else {
        bevelRect(g, cx, cy, cardW, cardH, {
          fill: CHROME,
          light: CHROME_LIGHT,
          dark: CHROME_DARK,
          thickness: 2,
        });
      }
      pixelRect(g, cx + 6, cy + 5, 14, 14, active ? TITLE : MIX.deepNavy);
      this.label(parent, cx + 13, cy + 5, String(i + 1), 12, PAPER, { originX: 0.5, bold: true });
      this.label(parent, cx + 24, cy + 4, j.l, 12, INK, { wrap: cardW - 30, maxLines: 2 });
      this.label(parent, cx + 6, cy + 34, `${ST[j.i]?.short ?? ""} ≥ ${state.lv.jn[i] ?? 50}`, 12, MUTED, {
        maxLines: 1,
      });
      this.label(parent, cx + cardW - 6, cy + 34, `+${j.g} / -${j.b}`, 12, active ? INK : MUTED, {
        originX: 1,
        maxLines: 1,
      });
      if (!done) this.hit(parent, cx, cy, cardW, cardH, () => this.togglePromise(i));
    });
    const rows = Math.ceil(JANJI.length / 2);
    let next = cursor + rows * (cardH + 4) + 4;
    if (!done) {
      this.primaryButton(parent, x, next, w, 32, `Umumkan janji (${picks.length}/3)`, picks.length === 3, () => {
        this.session.announcePromises([...this.janjiPick]);
        this.build();
      });
      next += 36;
    }
    return next - y;
  }

  private buildBudget(parent: Phaser.GameObjects.Container, x: number, y: number, w: number): number {
    const state = this.session.state;
    const done = state.bd;
    let cursor = this.docHead(
      parent,
      x,
      y,
      w,
      done ? "ANGGARAN SUDAH DITETAPKAN" : "MUSRENBANG · BAGI 100% ANGGARAN ANTAR SEKTOR",
      "Alokasi anggaran",
    );
    const rowH = 32;
    SECT.forEach((name, i) => {
      const value = this.budget[i] ?? 0;
      const active = this.sel === i;
      const g = this.add.graphics();
      parent.add(g);
      if (active) {
        wellRect(g, x, cursor, w, rowH - 4, PAPER, { thickness: 2 });
        this.frameRect(g, x, cursor, w, rowH - 4, ACCENT, 2);
      } else {
        bevelRect(g, x, cursor, w, rowH - 4, {
          fill: CHROME,
          light: CHROME_LIGHT,
          dark: CHROME_DARK,
          thickness: 2,
        });
      }
      this.label(parent, x + 8, cursor + 3, name, 12, INK, { maxLines: 1 });
      this.meter(g, x + 8, cursor + rowH - 12, w - 96, 5, value, ACCENT);
      this.label(parent, x + w - 64, cursor + 3, `${value}%`, 12, INK, {
        bold: true,
        originX: 1,
        maxLines: 1,
      });
      this.smallButton(parent, x + w - 60, cursor + 3, 26, 20, "\u2212", done ? undefined : () => this.budgetStep(i, -5));
      this.smallButton(parent, x + w - 30, cursor + 3, 26, 20, "+", done ? undefined : () => this.budgetStep(i, 5));
      cursor += rowH;
    });
    const effect = vecText(allocVec(this.budget)) || "netral";
    this.label(parent, x, cursor + 2, `Efek per giliran: ${effect}`, 12, INK, { maxLines: 1, wrap: w });
    cursor += 18;
    this.label(
      parent,
      x,
      cursor,
      `Loyalitas bawahan: ${state.p.loyal}% · efek tim: ${vecText(teamVec(state.p)) || "netral"}`,
      12,
      MUTED,
      { maxLines: 1, wrap: w },
    );
    cursor += 20;
    if (!done) {
      this.primaryButton(parent, x, cursor, w, 32, "Tetapkan anggaran", true, () => {
        this.session.setBudget([...this.budget]);
        this.build();
      });
      cursor += 36;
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
    let cursor = this.docHead(
      parent,
      x,
      y,
      w,
      isInstr ? "INSTRUKSI ATASAN" : `GILIRAN ${state.round + 1}/${state.lv.term} · INISIATIF +2 KEPERCAYAAN`,
      head,
      2,
    );
    const hint = this.hintOn ? this.session.hintIndex() : -1;
    options.forEach((option, i) => {
      const inc = isInstr ? (state.instr?.o[i]?.sup ?? 0) : 0;
      const sub = isInstr ? `Dukungan Pusat ${inc > 0 ? "+" : ""}${inc}` : undefined;
      const cardH = 56;
      this.card(parent, x, cursor, w, cardH, option.l, sub, this.fx(option.e), {
        active: this.sel === i,
        hint: hint === i,
        keycap: String(i + 1),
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
    let cursor = this.docHead(parent, x, y, w, "KELUHAN MASUK · URGENSI & BOLA SALJU VIRAL", "Aspirasi & Medsos");
    if (!state.reports.length) {
      this.emptyNote(parent, x, cursor, w, "Belum ada laporan warga masuk.");
      cursor += 28;
    }
    const staff = state.p.staff;
    state.reports.forEach((report) => {
      const open = report.p == null;
      const cardH = open ? (staff.length ? 112 : 88) : 64;
      const g = this.add.graphics();
      parent.add(g);
      bevelRect(g, x, cursor, w, cardH, {
        fill: CHROME,
        light: CHROME_LIGHT,
        dark: CHROME_DARK,
        thickness: 2,
      });
      if (report.viral) this.frameRect(g, x, cursor, w, cardH, DANGER_BRIGHT, 2);
      this.label(parent, x + 8, cursor + 4, report.h, 14, INK, {
        bold: true,
        wrap: w - 74,
        maxLines: 1,
      });
      if (report.viral) {
        pixelRect(g, x + w - 56, cursor + 4, 48, 16, DANGER);
        this.label(parent, x + w - 32, cursor + 5, "VIRAL", 12, PAPER, {
          originX: 0.5,
          bold: true,
          maxLines: 1,
        });
      } else {
        wellRect(g, x + w - 32, cursor + 4, 24, 16, PAPER, { thickness: 1 });
        this.label(parent, x + w - 20, cursor + 5, String(report.timer), 12, INK, {
          originX: 0.5,
          bold: true,
          maxLines: 1,
        });
      }
      this.label(parent, x + 8, cursor + 22, report.b, 12, MUTED, { wrap: w - 16, maxLines: 1 });
      this.label(
        parent,
        x + 8,
        cursor + 38,
        `Urgensi ${"\u25b2".repeat(report.u)} · Butuh: ${report.need}${open && !report.viral ? ` · sisa ${report.timer} giliran` : ""}`,
        12,
        INK,
        { wrap: w - 16, maxLines: 1 },
      );
      if (open) {
        const canQuick = state.p.sidak > 0 && (state.p.s[1] ?? 0) > 5;
        const rowY = cursor + 56;
        const half = Math.floor((w - 20) / 2);
        this.smallButton(parent, x + 8, rowY, half, 22, "Respon Cepat", canQuick
          ? () => {
              this.session.respond(report.id, 0);
              this.afterAction();
            }
          : undefined);
        if (staff.length) {
          const member = staff[this.assignIndex % staff.length];
          this.smallButton(parent, x + 16 + half, rowY, half, 22, `Disposisi: ${member?.n ?? ""}`, () => {
            this.session.respond(report.id, 1, this.assignIndex % staff.length);
            this.afterAction();
          });
          const third = Math.floor((w - 20) / 3);
          this.smallButton(parent, x + 8, rowY + 26, third, 22, "Ganti", () => {
            this.assignIndex = (this.assignIndex + 1) % Math.max(1, staff.length);
            this.build();
          });
          this.smallButton(parent, x + 16 + third, rowY + 26, third, 22, "Abaikan", () => {
            this.session.respond(report.id, 2);
            this.afterAction();
          });
        } else {
          this.smallButton(parent, x + 16 + half, rowY, half, 22, "Abaikan", () => {
            this.session.respond(report.id, 2);
            this.afterAction();
          });
        }
      } else {
        const status =
          report.p === 0
            ? "respon cepat"
            : report.p === 1
              ? `disposisi (${report.eta && report.eta > 0 ? `${report.eta} giliran lagi` : "selesai"})`
              : "diabaikan";
        this.label(parent, x + 8, cursor + 44, `Status: ${status}.`, 12, INK, { maxLines: 1 });
      }
      cursor += cardH + 6;
    });
    this.label(
      parent,
      x,
      cursor + 2,
      "Respon Cepat: Per +4, Stb −3, Kas −2. Disposisi: selesai 2–4 giliran; cocokkan pos & kompetensi staf.",
      12,
      MUTED,
      { wrap: w, maxLines: 2 },
    );
    return cursor + 38 - y;
  }

  private buildKenegaraan(parent: Phaser.GameObjects.Container, x: number, y: number, w: number): number {
    const state = this.session.state;
    const pres = state.pres;
    const p = state.p;
    const ekonomi = Math.round(p.ekonomi ?? 55);
    const apbn = computeApbn(ekonomi, pres.subsidy);
    let cursor = this.docHead(parent, x, y, w, "KENEGARAAN · APBN, KABINET & DIPLOMASI", "Presiden Nusantara Raya");
    this.label(
      parent,
      x,
      cursor,
      `Ekonomi ${ekonomi} · Utang ${p.debt} · APBN per giliran: masuk ${apbn.revenue}, keluar ${apbn.spending} (subsidi ${pres.subsidy ? "aktif" : "mati"})`,
      12,
      INK,
      { maxLines: 1, wrap: w },
    );
    cursor += 20;
    this.label(
      parent,
      x,
      cursor,
      pres.crisis
        ? `KRISIS AKTIF: ${pres.crisis.name} · parah ${pres.crisis.severity} · sisa ${pres.crisis.turnsLeft} giliran`
        : "Tidak ada krisis aktif.",
      12,
      pres.crisis ? DANGER : MUTED,
      { maxLines: 1, wrap: w },
    );
    cursor += 20;

    PRES_DOMAINS.forEach((name, i) => {
      const value = pres.allocPres[i] ?? 20;
      const active = this.sel === i;
      const g = this.add.graphics();
      parent.add(g);
      if (active) {
        wellRect(g, x, cursor, w, 26, PAPER, { thickness: 2 });
        this.frameRect(g, x, cursor, w, 26, ACCENT, 2);
      } else {
        bevelRect(g, x, cursor, w, 26, { fill: CHROME, light: CHROME_LIGHT, dark: CHROME_DARK, thickness: 2 });
      }
      this.label(parent, x + 8, cursor + 3, name, 12, INK, { maxLines: 1 });
      this.meter(g, x + 110, cursor + 9, w - 230, 6, value, ACCENT);
      this.label(parent, x + w - 86, cursor + 3, `${value}%`, 12, INK, { bold: true, originX: 1, maxLines: 1 });
      this.smallButton(parent, x + w - 60, cursor + 3, 26, 20, "\u2212", () => this.presStep(i, -5));
      this.smallButton(parent, x + w - 30, cursor + 3, 26, 20, "+", () => this.presStep(i, 5));
      cursor += 30;
    });

    this.label(parent, x, cursor, `Subsidi: ${pres.subsidy ? "AKTIF" : "MATI"} (belanja ${pres.subsidy ? "+18" : "normal"})`, 12, INK, { maxLines: 1 });
    this.smallButton(parent, x + w - 110, cursor - 2, 102, 22, pres.subsidy ? "Cabut subsidi" : "Aktifkan subsidi", () => {
      this.session.toggleSubsidy();
      this.build();
    });
    cursor += 28;

    this.label(parent, x, cursor, "KABINET", 12, MUTED, { maxLines: 1 });
    cursor += 18;
    if (!p.staff.length) {
      this.label(parent, x, cursor, "Belum ada menteri.", 12, MUTED, { maxLines: 1 });
      cursor += 18;
    }
    p.staff.forEach((m) => {
      this.label(parent, x, cursor, `${m.pos} — ${m.n} (${m.ty}) · Kom ${m.kom} · Loy ${m.loy} · Itg ${m.int}`, 12, INK, {
        maxLines: 1,
        wrap: w,
      });
      cursor += 18;
    });
    cursor += 4;

    this.label(parent, x, cursor, "DIPLOMASI", 12, MUTED, { maxLines: 1 });
    cursor += 18;
    NEIGHBORS.forEach((n, ni) => {
      const d = pres.diplomacy[n.id] ?? { rel: 50, agreement: false };
      this.label(parent, x, cursor + 3, `${n.name}: relasi ${Math.round(d.rel)}${d.agreement ? " · perjanjian aktif" : ""}`, 12, INK, {
        maxLines: 1,
        wrap: w - 220,
      });
      const baseSel = 6 + ni * 2;
      if (this.sel === baseSel) {
        const frame = this.add.graphics();
        parent.add(frame);
        this.frameRect(frame, x - 2, cursor, w + 4, 24, ACCENT, 1);
      }
      this.smallButton(parent, x + w - 190, cursor, 58, 22, "Janji", () => {
        this.session.diplomacyAction(n.id, "agreement");
        this.afterAction();
      });
      this.smallButton(parent, x + w - 126, cursor, 58, 22, "Protes", () => {
        this.session.diplomacyAction(n.id, "protest");
        this.afterAction();
      });
      this.smallButton(parent, x + w - 62, cursor, 58, 22, "Mediasi", () => {
        this.session.diplomacyAction(n.id, "mediate");
        this.afterAction();
      });
      cursor += 28;
    });
    this.label(parent, x, cursor, "Sidak/V: kunjungan lapangan top-down. Proyek dari alokasi APBN muncul di peta.", 12, MUTED, {
      maxLines: 1,
      wrap: w,
    });
    return cursor + 20 - y;
  }

  private buildVisit(parent: Phaser.GameObjects.Container, x: number, y: number, w: number): number {
    const state = this.session.state;
    const pres = state.pres;
    let cursor = this.docHead(parent, x, y, w, "KUNJUNGAN LAPANGAN · SIDAK PRESIDEN", "Blusukan: proyek nyata, warga nyata");
    const tile = 24;
    const mapW = tile * 15;
    const mapH = tile * 7;
    const mapX = x + Math.max(0, Math.floor((w - mapW) / 2));
    const g = this.add.graphics();
    parent.add(g);
    for (let ty = 0; ty < 7; ty += 1) {
      for (let tx = 0; tx < 15; tx += 1) {
        pixelRect(g, mapX + tx * tile, cursor + ty * tile, tile - 1, tile - 1, ty === 3 ? MIX.brown : (tx + ty) % 2 === 0 ? MIX.deepGreen : VGA.green);
      }
    }
    // Ibu kota marker row label area is implicit; sites:
    const sites = visitSites(pres.allocPres, pres.crisis?.id ?? null);
    for (const site of sites) {
      const sx = mapX + site.x * tile;
      const sy = cursor + site.y * tile;
      const done = pres.visitedSites.includes(site.id);
      const color = site.kind === "project" ? WARNING : site.kind === "citizen" ? VGA.blue : site.kind === "crisis" ? DANGER_BRIGHT : VGA.purple;
      pixelRect(g, sx + 3, sy + 3, tile - 6, tile - 6, done ? VGA.silver : color);
      if (done) this.label(parent, sx + tile / 2, sy + 3, "✓", 12, INK, { originX: 0.5, bold: true });
    }
    // Player avatar
    pixelRect(g, mapX + this.visitPos.x * tile + 5, cursor + this.visitPos.y * tile + 4, 14, 16, ACCENT);
    pixelRect(g, mapX + this.visitPos.x * tile + 9, cursor + this.visitPos.y * tile + 1, 6, 5, PAPER);
    cursor += mapH + 8;

    const here = sites.find((s) => s.x === this.visitPos.x && s.y === this.visitPos.y);
    const visitedHere = here ? pres.visitedSites.includes(here.id) : false;
    this.label(
      parent,
      x,
      cursor,
      here
        ? visitedHere
          ? `${here.name} — sudah dikunjungi giliran ini.`
          : `${here.name} — Spasi/Enter untuk ${here.kind === "project" ? "meresmikan" : here.kind === "hidden" ? "menyelidiki masalah tersembunyi" : here.kind === "crisis" ? "menangani krisis" : "mendengar warga"}.`
        : "Berjalan ke titik berwarna (proyek/warga/kuil). Masalah tersembunyi hanya terlihat di lapangan.",
      12,
      INK,
      { wrap: w, maxLines: 2 },
    );
    cursor += 38;
    this.label(parent, x, cursor, `Sidak tersisa: ${state.p.sidak} · V keluar kunjungan · Panah/WASD bergerak`, 12, MUTED, {
      maxLines: 1,
      wrap: w,
    });
    return cursor + 20 - y;
  }

  private visitInteract(): void {
    const state = this.session.state;
    const sites = visitSites(state.pres.allocPres, state.pres.crisis?.id ?? null);
    const site = sites.find((s) => s.x === this.visitPos.x && s.y === this.visitPos.y);
    if (!site) {
      this.build();
      return;
    }
    this.session.visitField(site.id);
    if (this.session.state.over) this.visitActive = false;
    this.afterAction();
  }

  private presStep(index: number, delta: number): void {
    const alloc = [...this.session.state.pres.allocPres];
    const cur = alloc[index] ?? 20;
    const next = clamp(cur + delta, 0, 100);
    const d = next - cur;
    if (d === 0) return;
    const others = alloc.map((v, j) => ({ v, j })).filter((o) => o.j !== index).sort((a, b) => b.v - a.v);
    const biggest = others[0]!;
    if (d > 0) {
      const take = Math.min(d, biggest.v);
      if (take <= 0) return;
      alloc[biggest.j] = biggest.v - take;
      alloc[index] = cur + take;
    } else {
      alloc[index] = cur + d;
      alloc[biggest.j] = biggest.v - d;
    }
    if (this.session.setPresidentialBudget(alloc)) this.build();
  }

  private buildTeam(parent: Phaser.GameObjects.Container, x: number, y: number, w: number): number {
    const state = this.session.state;
    const staff = state.p.staff;
    let cursor = this.docHead(parent, x, y, w, "MANAJEMEN BAWAHAN", "Jajaran Bawahan");
    const avg = staff.length ? Math.round(staff.reduce((a, g) => a + g.int, 0) / staff.length) : 0;
    this.label(parent, x, cursor, `Loyalitas ${state.p.loyal}% · Integritas rata-rata ${staff.length ? avg : "—"}`, 12, INK, {
      maxLines: 1,
      wrap: w,
    });
    cursor += 20;
    if (!staff.length) {
      this.emptyNote(parent, x, cursor, w, "Jabatan ini tidak punya bawahan. Kelola lingkungan sendiri.");
      cursor += 28;
    }
    staff.forEach((member, i) => {
      const cardH = 48;
      const g = this.add.graphics();
      parent.add(g);
      if (this.sel === i) {
        wellRect(g, x, cursor, w, cardH, PAPER, { thickness: 2 });
        this.frameRect(g, x, cursor, w, cardH, ACCENT, 2);
      } else {
        bevelRect(g, x, cursor, w, cardH, {
          fill: CHROME,
          light: CHROME_LIGHT,
          dark: CHROME_DARK,
          thickness: 2,
        });
      }
      stampSprite(g, STAFF_STAMP[member.ty] ?? STAFF_STAMP.Teknokrat ?? [], STAMP_PALETTE, x + 16, cursor + 14, 2);
      this.label(parent, x + 30, cursor + 4, `${member.n} · ${member.ty}`, 14, INK, {
        bold: true,
        wrap: w - 110,
        maxLines: 1,
      });
      this.label(parent, x + 30, cursor + 22, `${member.pos} · Kom ${member.kom} · Loy ${member.loy} · Itg ${member.int}`, 12, MUTED, {
        wrap: w - 110,
        maxLines: 1,
      });
      this.smallButton(parent, x + w - 72, cursor + 8, 64, 26, "Mutasi", staff.length > 1
        ? () => {
            this.session.mutateStaff(i);
            this.afterAction();
          }
        : undefined);
      cursor += cardH + 5;
    });
    this.label(
      parent,
      x,
      cursor + 2,
      "Loyalitas dipengaruhi porsi Gaji pegawai. Di bawah 35% pelayanan melambat dan efek tim melemah.",
      12,
      MUTED,
      { wrap: w, maxLines: 2 },
    );
    return cursor + 36 - y;
  }

  private buildEnd(parent: Phaser.GameObjects.Container, x: number, y: number, w: number): number {
    const s = this.session;
    const over = s.state.over;
    if (!over) return 0;
    const p = s.state.p;
    const g = this.add.graphics();
    parent.add(g);

    // Ruler seal: crown for a successful term, a struck cross otherwise.
    pixelRect(g, x, y + 4, 20, 20, over.win ? REWARD : DANGER);
    stampSprite(g, over.win ? CROWN_ART : CROSS_ART, over.win ? { Y: INK } : { K: INK }, x + 10, y + 14, 2);
    this.label(parent, x + 28, y, over.win ? "Masa jabatan berhasil" : "Masa jabatan berakhir", 24, INK, {
      display: true,
      maxLines: 1,
    });
    this.label(
      parent,
      x,
      y + 30,
      `Level ${over.levelNum}${over.levelNum > 100 ? " (Endless)" : " / 100"} · ${s.level.title}`,
      12,
      MUTED,
      { wrap: w, maxLines: 1 },
    );
    this.label(parent, x, y + 48, over.why, 12, INK, { wrap: w, maxLines: 2 });

    const scoreY = y + 84;
    wellRect(g, x, scoreY, w, 36, PAPER, { thickness: 2 });
    this.label(parent, x + 8, scoreY + 2, "SKOR", 12, MUTED);
    this.label(parent, x + 8, scoreY + 17, String(over.sc), 16, INK, { bold: true });
    this.label(parent, x + w / 2, scoreY + 2, "PERINGKAT", 12, MUTED, { originX: 0.5 });
    this.label(parent, x + w / 2, scoreY + 17, String(s.rank), 16, INK, { bold: true, originX: 0.5 });
    this.label(parent, x + w - 8, scoreY + 2, "TERBAIK", 12, MUTED, { originX: 1 });
    this.label(parent, x + w - 8, scoreY + 17, String(Math.max(s.best, over.sc)), 16, INK, {
      bold: true,
      originX: 1,
    });

    this.label(
      parent,
      x,
      scoreY + 42,
      `Janji: ${s.promiseText || "—"} (${s.promisePoints >= 0 ? "+" : ""}${s.promisePoints} poin)`,
      12,
      MUTED,
      { wrap: w, maxLines: 2 },
    );
    this.label(
      parent,
      x,
      scoreY + 58,
      `Modal: Sosial ${p.assets.sosial} · Jaringan ${p.assets.jaringan.length} · Logistik ${p.assets.logistik} · Prestasi ${p.assets.prestasi.length} · Skandal ${p.assets.skandal.length}`,
      12,
      MUTED,
      { wrap: w, maxLines: 2 },
    );

    let cursor = scoreY + 80;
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

  /** Page head: eyebrow, title and a groove rule. Returns the next content y. */
  private docHead(
    parent: Phaser.GameObjects.Container,
    x: number,
    y: number,
    w: number,
    eyebrow: string,
    title: string,
    titleLines = 1,
  ): number {
    this.label(parent, x, y, eyebrow, 12, MUTED, { maxLines: 1, wrap: w });
    this.label(parent, x, y + 15, title, 16, INK, { bold: true, wrap: w, maxLines: titleLines });
    const gy = y + 15 + titleLines * 19 + 5;
    const g = this.add.graphics();
    parent.add(g);
    this.groove(g, x, gy, w);
    return gy + 8;
  }

  private groove(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number): void {
    pixelRect(g, x, y, w, 1, CHROME_DARK);
    pixelRect(g, x, y + 1, w, 1, CHROME_LIGHT);
  }

  private frameRect(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    w: number,
    h: number,
    color: number,
    thickness = 2,
  ): void {
    pixelRect(g, x, y, w, thickness, color);
    pixelRect(g, x, y + h - thickness, w, thickness, color);
    pixelRect(g, x, y, thickness, h, color);
    pixelRect(g, x + w - thickness, y, thickness, h, color);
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
    parent.add(g);
    if (options.active) {
      wellRect(g, x, y, w, h, PAPER, { thickness: 2 });
      this.frameRect(g, x, y, w, h, ACCENT, 2);
    } else {
      bevelRect(g, x, y, w, h, {
        fill: CHROME,
        light: CHROME_LIGHT,
        dark: CHROME_DARK,
        thickness: 2,
      });
    }
    if (options.hint) {
      pixelRect(g, x + w - 12, y + 4, 8, 8, WARNING);
    }
    const left = x + (options.keycap ? 30 : 9);
    if (options.keycap) {
      pixelRect(g, x + 8, y + 6, 16, 16, options.hint ? WARNING : options.active ? TITLE : MIX.deepNavy);
      this.label(parent, x + 16, y + 7, options.keycap, 12, options.hint ? INK : PAPER, { originX: 0.5, bold: true });
    }
    if (options.stamp) stampSprite(g, options.stamp, STAMP_PALETTE, x + w - 14, y + 13, 2);
    const hasNote = Boolean(options.note);
    const fxY = hasNote ? y + 22 : y + h - 17;
    this.label(parent, left, y + 5, title, 14, INK, {
      bold: true,
      wrap: w - (left - x) - (options.stamp ? 30 : 10),
      maxLines: hasNote ? 1 : 2,
    });
    if (sub) {
      this.label(parent, left, hasNote ? y + 22 : y + h - 17, sub, 12, MUTED, {
        wrap: w - (left - x) - (fx ? 110 : 10),
        maxLines: 1,
      });
    }
    if (fx) {
      this.label(parent, x + w - 8, fxY, fx, 12, INK, {
        originX: 1,
        maxLines: 1,
      });
    }
    if (options.note) {
      this.label(parent, left, y + 39, options.note, 12, MUTED, {
        wrap: w - (left - x) - 10,
        maxLines: 1,
      });
    }
    if (options.onClick && !options.disabled) this.hit(parent, x, y, w, h, options.onClick);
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
    parent.add(g);
    if (enabled) {
      bevelRect(g, x, y, w, h, {
        fill: TITLE,
        light: WATER_LIGHT,
        dark: MIX.deepNavy,
        thickness: 2,
      });
    } else {
      wellRect(g, x, y, w, h, PAPER, { thickness: 2 });
      ditherFill(g, x + 2, y + 2, w - 4, h - 4, PAPER, VGA.silver, DITHER.check25, 2);
    }
    this.label(parent, x + w / 2, y + Math.round((h - 17) / 2), text, 14, enabled ? PAPER : MUTED, {
      originX: 0.5,
      bold: true,
      wrap: w - 12,
      maxLines: 1,
    });
    if (!enabled) return;
    this.hit(parent, x, y, w, h, onClick);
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
    parent.add(g);
    if (enabled) {
      bevelRect(g, x, y, w, h, {
        fill: CHROME,
        light: CHROME_LIGHT,
        dark: CHROME_DARK,
        thickness: 2,
      });
    } else {
      wellRect(g, x, y, w, h, PAPER, { thickness: 1 });
      ditherFill(g, x + 1, y + 1, w - 2, h - 2, PAPER, VGA.silver, DITHER.check25, 2);
    }
    this.label(parent, x + w / 2, y + Math.round((h - 15) / 2), text, 12, enabled ? INK : MUTED, {
      originX: 0.5,
      wrap: w - 10,
      maxLines: 1,
    });
    if (!enabled) return;
    this.hit(parent, x, y, w, h, onClick);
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
    parent.add(g);
    if (onClick) {
      bevelRect(g, x, y, w, h, {
        fill: CHROME,
        light: CHROME_LIGHT,
        dark: CHROME_DARK,
        thickness: 2,
      });
    } else {
      wellRect(g, x, y, w, h, PAPER, { thickness: 1 });
      ditherFill(g, x + 1, y + 1, w - 2, h - 2, PAPER, VGA.silver, DITHER.check25, 2);
    }
    this.label(parent, x + w / 2, y + Math.round((h - 15) / 2), text, 12, onClick ? INK : MUTED, {
      originX: 0.5,
      wrap: w - 8,
      maxLines: 1,
    });
    if (!onClick) return;
    this.hit(parent, x, y, w, h, onClick);
  }

  private emptyNote(
    parent: Phaser.GameObjects.Container,
    x: number,
    y: number,
    w: number,
    text: string,
  ): void {
    const g = this.add.graphics();
    parent.add(g);
    wellRect(g, x, y, w, 24, PAPER, { thickness: 1 });
    this.label(parent, x + 8, y + 4, text, 12, MUTED, { maxLines: 1, wrap: w - 16 });
  }

  private hit(
    parent: Phaser.GameObjects.Container,
    x: number,
    y: number,
    w: number,
    h: number,
    onClick: () => void,
  ): void {
    const zone = this.add.zone(x + w / 2, y + h / 2, w, h).setInteractive({ useHandCursor: true });
    zone.on("pointerdown", onClick);
    parent.add(zone);
  }

  /** Segmented meter in a sunken track: whole 2px on/off blocks, no tint. */
  private meter(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    w: number,
    h: number,
    value: number,
    color: number,
  ): void {
    const px = Math.round(x);
    const py = Math.round(y);
    const pw = Math.max(8, Math.round(w));
    const ph = Math.max(4, Math.round(h));
    wellRect(g, px, py, pw, ph, MIX.deepNavy, { thickness: 1 });
    const inner = pw - 4;
    const filled = Math.round((inner * clamp(value, 0, 100)) / 100);
    for (let sx = 0; sx < filled; sx += 4) {
      pixelRect(g, px + 2 + sx, py + 1, Math.min(2, filled - sx), ph - 2, color);
    }
  }

  private label(
    parent: Phaser.GameObjects.Container,
    x: number,
    y: number,
    value: string,
    size: PixelTextSize,
    color: number,
    options: LabelOptions = {},
  ): Phaser.GameObjects.Text {
    const style = pixelTextStyle(size, hex(color), {
      bold: options.bold ?? false,
      family: options.display ? "display" : "ui",
    });
    if (options.wrap) style.wordWrap = { width: Math.max(8, Math.round(options.wrap)) };
    const node = this.add
      .text(x, y, value, style)
      .setOrigin(options.originX ?? 0, options.originY ?? 0);
    if (options.maxLines) node.setMaxLines(options.maxLines);
    parent.add(node);
    return node;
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
    this.shell.setChip("level", s.levelLabel);
    this.shell.setChip("tier", lv.tierName);
    this.shell.setChip("round", `${Math.min(s.state.round + 1, lv.term)}/${lv.term}`);
    this.shell.setChip("score", String(s.score));
    this.shell.setChip("eko", lv.tier >= 6 ? String(Math.round(s.state.p.ekonomi ?? 55)) : "-");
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
        const order: Tab[] = state.lv.tier >= 6 ? ["desk", "aspirasi", "tim", "kenegaraan"] : ["desk", "aspirasi", "tim"];
        const at = order.indexOf(this.tab);
        this.tab = order[(at + 1) % order.length] ?? "desk";
        this.visitActive = false;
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
    if (key === "k" && state.lv.tier >= 6) {
      this.tab = "kenegaraan";
      this.visitActive = false;
      this.sel = 0;
      this.build();
      return;
    }
    if (key === "v" && state.phase === "play" && state.lv.tier >= 6) {
      this.visitActive = !this.visitActive;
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
    if (this.visitActive && state.lv.tier >= 6) {
      if (event.code === "ArrowUp" || key === "w") this.visitPos.y = Math.max(0, this.visitPos.y - 1);
      else if (event.code === "ArrowDown" || key === "s" && false) this.visitPos.y = Math.min(6, this.visitPos.y + 1);
      else if (event.code === "ArrowLeft" || key === "a") this.visitPos.x = Math.max(0, this.visitPos.x - 1);
      else if (event.code === "ArrowRight" || key === "d") this.visitPos.x = Math.min(14, this.visitPos.x + 1);
      else if (key === "s") this.visitPos.y = Math.min(6, this.visitPos.y + 1);
      else if (event.code === "Enter" || event.code === "Space") {
        event.preventDefault();
        this.visitInteract();
        return;
      } else {
        return;
      }
      event.preventDefault();
      this.build();
      return;
    }
    if (this.tab === "kenegaraan" && state.lv.tier >= 6 && this.sel < 5 && (key === "-" || key === "_" || key === "+" || key === "=")) {
      this.presStep(this.sel, key === "-" || key === "_" ? -5 : 5);
      return;
    }
    if (key === "s") {
      if (state.lv.tier >= 6) {
        this.visitActive = true;
        this.build();
      } else {
        this.session.fieldInspection();
        this.afterAction();
      }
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
    if (this.tab === "kenegaraan" && state.lv.tier >= 6) return 12;
    if (this.tab === "aspirasi") return Math.max(1, state.reports.length);
    if (this.tab === "tim") return Math.max(1, state.p.staff.length);
    return state.sub === "instr" ? state.instr?.o.length ?? 1 : state.lv.deck[state.round]?.o.length ?? 1;
  }

  private confirmSelection(index: number): void {
    const state = this.session.state;
    if (state.phase !== "play") return;
    if (this.tab === "kenegaraan" && state.lv.tier >= 6) {
      if (index < 5) this.presStep(index, 5);
      else if (index === 5) {
        this.session.toggleSubsidy();
        this.afterAction();
      } else {
        const rel = index - 6;
        const neighbor = NEIGHBORS[Math.floor(rel / 2)];
        if (neighbor) {
          this.session.diplomacyAction(neighbor.id, rel % 2 === 0 ? "agreement" : "protest");
          this.afterAction();
        }
      }
      return;
    }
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
      kenegaraan: shell.consumePress(0, "kenegaraan"),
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
    if (pressed.tim && !this.visitActive) {
      this.tab = "tim";
      this.sel = 0;
      this.build();
    }
    const padState = this.session.state;
    if (this.visitActive && padState.lv.tier >= 6) {
      let moved = false;
      if (pressed.up) { this.visitPos.y = Math.max(0, this.visitPos.y - 1); moved = true; }
      if (pressed.down) { this.visitPos.y = Math.min(6, this.visitPos.y + 1); moved = true; }
      if (pressed.left) { this.visitPos.x = Math.max(0, this.visitPos.x - 1); moved = true; }
      if (pressed.right) { this.visitPos.x = Math.min(14, this.visitPos.x + 1); moved = true; }
      if (pressed.ok) { this.visitInteract(); return; }
      if (pressed.sidak) { this.visitActive = false; this.build(); return; }
      if (moved) this.build();
      return;
    }
    if (pressed.kenegaraan && padState.lv.tier >= 6) {
      this.tab = "kenegaraan";
      this.sel = 0;
      this.build();
    }
    if (pressed.sidak) {
      if (padState.lv.tier >= 6) {
        this.visitActive = true;
        this.build();
      } else {
        this.session.fieldInspection();
        this.afterAction();
      }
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
