/*
 * Phaser view for Border Desk: the border gate desk drawn as a retro OS 9x
 * application - dithered teal desktop, silver chrome, navy title bars, ivory
 * documents resting in sunken wells, green/maroon decision stamps and VT323
 * counters. All rules and campaign state live in logic.ts / levels.ts /
 * session.ts; this file only draws and wires input.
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
  pixelEllipse,
  pixelLine,
  pixelRect,
  pixelTextStyle,
  snapToPalette,
  stampSprite,
  wellRect,
  type PixelTextSize,
} from "../../engine/pixel";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import {
  DOC_ORDER,
  DOC_TYPES,
  clamp,
  docFields,
  formatSigned,
  makeFace,
  presentDocs,
  refKey,
  type DocKind,
} from "./logic";
import { BorderDeskSession } from "./session";
import { CAMPAIGN_LEVELS } from "./levels";

const C = cartridge("border-desk");

/* OS 9x chrome roles: teal desktop, silver window, navy title, paper wells. */
const COL = {
  desktop: VGA.teal,
  desktopDeep: MIX.deepTeal,
  blotter: MIX.deepTeal,
  blotterDeep: MIX.deepNavy,
  chrome: VGA.silver,
  chromeLight: VGA.white,
  chromeDark: MIX.inkMuted,
  paper: C.paper,
  paperShade: MIX.silverLight,
  ink: C.ink,
  muted: MIX.inkMuted,
  title: VGA.navy,
  titleDeep: MIX.deepNavy,
  titleInk: VGA.white,
  navy: VGA.navy,
  green: VGA.green,
  greenLight: VGA.lime,
  greenDeep: MIX.deepGreen,
  maroon: VGA.maroon,
  maroonLight: VGA.red,
  maroonDeep: MIX.deepMaroon,
  olive: VGA.olive,
  oliveDeep: MIX.deepOlive,
  yellow: VGA.yellow,
} as const;

const DESKTOP_KEY = "border-desk-desktop";
const TITLE_H = 22;

/** Short tray labels so 12px text fits the narrowest card. */
const DOC_SHORT: Record<DocKind, string> = { passport: "Paspor", permit: "Izin", workcard: "Kartu" };
const DOC_TAB: Record<DocKind, number> = { passport: VGA.navy, permit: VGA.olive, workcard: VGA.maroon };

/* Tiny stamped icons; character grids keep them crisp at any scale. */
const BOOK_ICON: readonly string[] = ["#####", "#...#", "#.#.#", "#...#", "#####"];
const DOC_ICON: readonly string[] = ["#####", "#...#", "#.#.#", "#...#", "#####"];
const CHECK_ICON: readonly string[] = ["....#", "...#.", "..#..", "#.#..", ".#..."];
const CROSS_ICON: readonly string[] = ["#...#", ".#.#.", "..#..", ".#.#.", "#...#"];
const INFO_ICON: readonly string[] = [".###.", "#...#", "..#..", ".....", "..#.."];

/** Canvas text style plus the pixel kit's font-family role. */
type LabelStyle = Phaser.Types.GameObjects.Text.TextStyle & { family?: "ui" | "display" };

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface DeskLayout {
  width: number;
  height: number;
  compact: boolean;
  rules: Rect | null;
  desk: Rect;
  top: Rect;
  table: Rect;
  feedback: Rect;
  actions: Rect;
  padInset: number;
}

interface DocPlacement {
  x: number;
  y: number;
}

interface DragState {
  kind: DocKind;
  startX: number;
  startY: number;
  offsetX: number;
  offsetY: number;
  moved: boolean;
  node: Phaser.GameObjects.Container;
  width: number;
  height: number;
}

export interface BorderDeskSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

export class BorderDeskScene extends Phaser.Scene {
  readonly session: BorderDeskSession;

  private readonly shell: GameShell;
  private readonly hooks: BorderDeskSceneHooks;
  private root: Phaser.GameObjects.Container | null = null;
  private desktop: Phaser.GameObjects.TileSprite | null = null;
  private timerGfx: Phaser.GameObjects.Graphics | null = null;
  private timerText: Phaser.GameObjects.Text | null = null;
  private stripTimeText: Phaser.GameObjects.Text | null = null;
  private timerRect: Rect | null = null;

  private readonly openDocs = new Map<DocKind, DocPlacement>();
  private readonly marks = new Set<string>();
  private readonly docNodes = new Map<DocKind, Phaser.GameObjects.Container>();
  private drag: DragState | null = null;

  private tableRect: Rect = { x: 0, y: 0, w: 0, h: 0 };
  private docWidth = 240;
  private rulesOpen = false;
  private focusIndex = 0;
  private lastApplicantKey = "";
  private lastFeedbackText = "";
  private lastTimeSec = -1;
  private padsVisible = false;
  private busy = false;

  constructor(shell: GameShell, hooks: BorderDeskSceneHooks) {
    super("border-desk");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new BorderDeskSession();
  }

  create(): void {
    this.cameras.main.setBackgroundColor(COL.desktop);
    this.input.mouse?.disableContextMenu();
    this.padsVisible = window.matchMedia?.("(pointer: coarse)").matches ?? false;
    this.shell.setPadsVisible(this.padsVisible);
    this.desktop = this.add
      .tileSprite(
        0,
        0,
        this.scale.width,
        this.scale.height,
        patternTexture(this, DESKTOP_KEY, COL.desktop, COL.desktopDeep, DITHER.check50, 4),
      )
      .setOrigin(0, 0)
      .setDepth(-1);
    this.bindInput();
    this.scale.on("resize", this.build, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.build, this);
      this.input.keyboard?.off("keydown", this.handleKey, this);
      this.input.off("pointermove", this.onPointerMove, this);
      this.input.off("pointerup", this.onPointerUp, this);
    });
    this.build();
  }

  update(_time: number, delta: number): void {
    this.readPadControls();
    if (this.shell.isPaused() || this.shell.isDialogOpen()) {
      this.drawTimer();
      return;
    }
    const timedOut = this.session.tick(Math.min(delta, 250));
    if (timedOut) this.afterDecision();
    this.drawTimer();
    if (this.session.timeSec !== this.lastTimeSec) {
      this.lastTimeSec = this.session.timeSec;
      this.updateHud();
    }
  }

  /* ------------------------------ lifecycle ------------------------------ */

  setPaused(paused: boolean): void {
    this.session.pause(paused);
    this.updateHud();
  }

  restartLevel(): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.session.restart();
    this.resetDesk();
    this.build();
  }

  /** Pause menu: wipes progress and starts the campaign over at day 1. */
  newGame(): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.session.newGame();
    this.resetDesk();
    this.build();
  }

  /** Loads an arbitrary day for practice; progress is never saved. */
  loadLevel(index: number): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.session.cheatGoTo(Math.max(1, Math.floor(index)));
    this.resetDesk();
    this.build();
  }

  /** Level block for the shared cheat menu. */
  cheatLevels(): CheatLevelNav {
    const session = this.session;
    return {
      level: session.day,
      hint: `Days 1-${CAMPAIGN_LEVELS} campaign, 101+ endless. Jumps are practice runs.`,
      select: (level) => this.loadLevel(level),
      next: () => this.loadLevel(session.day + 1),
      prev: () => this.loadLevel(session.day - 1),
    };
  }

  /* -------------------------------- cheats ------------------------------- */

  addTimeCheat(): void {
    this.session.addTime();
    this.build();
  }

  toggleFreezeCheat(): boolean {
    const on = this.session.toggleFreeze();
    this.build();
    return on;
  }

  toggleHintCheat(): boolean {
    const on = this.session.toggleHint();
    this.build();
    return on;
  }

  toggleAdviceCheat(): boolean {
    const on = this.session.toggleAdvice();
    this.build();
    return on;
  }

  toggleNoPenaltyCheat(): boolean {
    const on = this.session.toggleNoPenalty();
    this.build();
    return on;
  }

  addMoneyCheat(): void {
    this.session.addMoney();
    this.build();
  }

  autoDecideCheat(): void {
    const outcome = this.session.autoDecide();
    if (outcome) this.afterDecision();
    else this.build();
  }

  skipDayCheat(): void {
    this.session.skipDay();
    this.afterDecision();
  }

  /* ------------------------------ rendering ------------------------------ */

  private build(): void {
    if (!this.sys.isActive()) return;
    this.busy = true;
    this.root?.destroy(true);
    this.root = this.add.container(0, 0);
    this.desktop?.setPosition(0, 0).setSize(this.scale.width, this.scale.height);
    this.drag = null;
    this.timerGfx = null;
    this.timerText = null;
    this.stripTimeText = null;
    this.timerRect = null;
    this.docNodes.clear();

    const applicantKey = `${this.session.day}:${this.session.idx}`;
    if (this.lastApplicantKey && applicantKey !== this.lastApplicantKey) {
      this.openDocs.clear();
      this.marks.clear();
      this.focusIndex = 0;
      this.lastFeedbackText = "";
    }
    this.lastApplicantKey = applicantKey;

    if (this.session.phase === "brief") this.buildBrief();
    else if (this.session.phase === "work") this.buildWork();
    else this.buildSummary();

    this.updateHud();
    this.busy = false;
  }

  private computeLayout(): DeskLayout {
    const width = this.scale.width;
    const height = this.scale.height;
    const pad = 10;
    const padInset = this.padsVisible ? Math.min(150, height * 0.28) : 10;
    const bottom = height - padInset;
    const wide = width >= 720;
    const rulesW = wide ? clamp(width * 0.25, 220, 280) : 0;
    const deskX = pad + (wide ? rulesW + 8 : 0);
    const deskW = width - deskX - pad;
    const deskH = Math.max(180, bottom - pad * 2);
    const compact = deskH < 460;
    const topH = compact ? 56 : 72;
    const feedbackH = compact ? 30 : 34;
    const actionsH = compact ? 42 : 50;
    const gap = 4;
    const tableY = pad + topH + gap;
    const tableH = Math.max(70, deskH - topH - feedbackH - actionsH - gap * 3);
    return {
      width,
      height,
      compact,
      rules: wide ? { x: pad, y: pad, w: rulesW, h: deskH } : null,
      desk: { x: deskX, y: pad, w: deskW, h: deskH },
      top: { x: deskX, y: pad, w: deskW, h: topH },
      table: { x: deskX, y: tableY, w: deskW, h: tableH },
      feedback: { x: deskX, y: tableY + tableH + gap, w: deskW, h: feedbackH },
      actions: { x: deskX, y: tableY + tableH + gap + feedbackH + gap, w: deskW, h: actionsH },
      padInset,
    };
  }

  private buildWork(): void {
    const L = this.computeLayout();
    this.tableRect = L.table;
    if (L.rules) this.buildRulesPanel(L.rules);
    this.buildTopStrip(L.top);
    this.buildTable(L.table);
    this.buildFeedback(L.feedback);
    this.buildDecisionButtons(L.actions);
    // The overlay is drawn last so it actually sits above the table.
    if (!L.rules && this.rulesOpen) this.buildRulesOverlay(L);
  }

  /* ------------------------------- top strip ------------------------------ */

  private buildTopStrip(rect: Rect): void {
    const app = this.session.current;
    if (!app) return;
    const g = this.add.graphics();
    bevelRect(g, rect.x, rect.y, rect.w, rect.h, {
      fill: COL.chrome,
      light: COL.chromeLight,
      dark: COL.chromeDark,
      thickness: 2,
    });
    this.root?.add(g);

    const faceSize = Math.max(32, rect.h - 24);
    const faceX = rect.x + 4;
    const faceY = rect.y + 4;
    this.drawFacePanel(faceX, faceY, faceSize, app.person.face, "person:face");

    const tagText = faceSize >= 40 ? `PELAMAR ${this.session.idx + 1}/${this.session.plan.apps.length}` : `${this.session.idx + 1}/${this.session.plan.apps.length}`;
    const tag = this.label(faceX + Math.floor(faceSize / 2), faceY + faceSize + 2, tagText, 12, COL.muted, {}, true).setOrigin(
      0.5,
      0,
    );
    this.root?.add(tag);

    const kinds = presentDocs(app.docs);
    const trayX = faceX + faceSize + 8;
    const avail = rect.x + rect.w - trayX - 4;
    const gap = 4;
    const cardW = clamp(Math.floor((avail - gap * (kinds.length - 1)) / Math.max(1, kinds.length)), 64, 132);
    kinds.forEach((kind, index) => {
      const x = trayX + index * (cardW + gap);
      if (x + cardW > rect.x + rect.w) return;
      const open = this.openDocs.has(kind);
      const focused = index === this.focusIndex % Math.max(1, kinds.length);
      this.buildTrayCard(kind, x, rect.y + 4, cardW, rect.h - 8, open, focused);
    });

    // VT323 counter well in the spare right-hand chrome on wide strips.
    const usedRight = trayX + kinds.length * (cardW + gap);
    if (rect.x + rect.w - usedRight >= 124 && rect.h >= 44) {
      const wellW = 108;
      const well = { x: rect.x + rect.w - wellW - 4, y: rect.y + 4, w: wellW, h: rect.h - 8 };
      const hg = this.add.graphics();
      wellRect(hg, well.x, well.y, well.w, well.h, COL.paper, {
        light: COL.chromeLight,
        dark: COL.chromeDark,
        thickness: 2,
      });
      this.root?.add(hg);
      this.root?.add(this.label(well.x + 6, well.y + 4, "WAKTU", 12, COL.muted, {}, true));
      this.stripTimeText = this.label(well.x + 6, well.y + well.h - 27, `${this.session.timeSec}s`, 24, COL.ink, {
        family: "display",
      });
      this.root?.add(this.stripTimeText);
    }
  }

  private buildTrayCard(
    kind: DocKind,
    x: number,
    y: number,
    w: number,
    h: number,
    open: boolean,
    focused: boolean,
  ): void {
    const g = this.add.graphics();
    if (open) {
      wellRect(g, x, y, w, h, COL.paper, { light: COL.chromeLight, dark: COL.chromeDark, thickness: 2 });
      ditherFill(g, x + 2, y + 2, w - 4, h - 4, COL.paper, COL.paperShade, DITHER.check25, 4);
    } else {
      bevelRect(g, x, y, w, h, {
        fill: COL.chrome,
        light: COL.chromeLight,
        dark: COL.chromeDark,
        thickness: 2,
      });
    }
    pixelRect(g, x + 2, y + 2, 4, h - 4, DOC_TAB[kind]);
    if (focused) this.dashedRect(g, x + 2, y + 2, w - 4, h - 4, COL.title, 3, 2, 1);
    this.root?.add(g);

    const key = DOC_ORDER.indexOf(kind) + 1;
    const title = this.label(x + 10, y + 6, DOC_SHORT[kind], 12, COL.ink, {}, true);
    const keyTag = w >= 88 ? this.label(x + w - 5, y + 6, String(key), 12, COL.muted).setOrigin(1, 0) : null;
    const state = this.label(x + 10, y + Math.max(22, h - 18), open ? "DI MEJA" : "BUKA", 12, open ? COL.green : COL.muted);
    this.root?.add(title);
    if (keyTag) this.root?.add(keyTag);
    this.root?.add(state);

    const hit = this.add
      .rectangle(x, y, w, h, 0xffffff, 0.001)
      .setOrigin(0, 0)
      .setInteractive({ useHandCursor: true });
    hit.on("pointerdown", () => this.toggleDoc(kind));
    this.root?.add(hit);
  }

  /* --------------------------------- rules -------------------------------- */

  private buildRulesPanel(rect: Rect): void {
    const g = this.add.graphics();
    bevelRect(g, rect.x, rect.y, rect.w, rect.h, {
      fill: COL.chrome,
      light: COL.chromeLight,
      dark: COL.chromeDark,
      thickness: 2,
    });
    this.paintTitleBar(g, rect.x + 3, rect.y + 3, rect.w - 6, BOOK_ICON);
    this.root?.add(g);

    const header = this.label(rect.x + 18, rect.y + 8, "BUKU ATURAN", 12, COL.titleInk, {}, true);
    this.root?.add(header);

    const dateWell = { x: rect.x + 8, y: rect.y + TITLE_H + 10, w: rect.w - 16, h: 30 };
    const dateG = this.add.graphics();
    wellRect(dateG, dateWell.x, dateWell.y, dateWell.w, dateWell.h, COL.paper, {
      light: COL.chromeLight,
      dark: COL.chromeDark,
      thickness: 2,
    });
    this.root?.add(dateG);
    this.root?.add(
      this.label(dateWell.x + 6, dateWell.y + 3, this.session.plan.today, 24, COL.ink, { family: "display" }),
    );
    this.root?.add(this.label(rect.x + 8, dateWell.y + dateWell.h + 4, "TANGGAL HARI INI", 12, COL.muted, {}, true));

    const dayWell = { x: rect.x + 8, y: rect.y + rect.h - 34, w: rect.w - 16, h: 26 };
    const dayG = this.add.graphics();
    wellRect(dayG, dayWell.x, dayWell.y, dayWell.w, dayWell.h, COL.paper, {
      light: COL.chromeLight,
      dark: COL.chromeDark,
      thickness: 2,
    });
    this.root?.add(dayG);
    this.root?.add(
      this.label(dayWell.x + 6, dayWell.y + 3, `HARI ${this.session.day}`, 16, COL.ink, { family: "display" }),
    );
    this.root?.add(
      this.label(dayWell.x + dayWell.w - 6, dayWell.y + 6, "SHIFT", 12, COL.muted, {}, true).setOrigin(1, 0),
    );

    this.layoutRules(rect.x + 10, dateWell.y + dateWell.h + 24, rect.w - 20, dayWell.y - (dateWell.y + dateWell.h + 28));
  }

  private buildRulesOverlay(L: DeskLayout): void {
    const rect: Rect = {
      x: L.desk.x,
      y: L.top.y + L.top.h + 4,
      w: L.desk.w,
      h: L.desk.y + L.desk.h - (L.top.y + L.top.h + 4),
    };
    const g = this.add.graphics();
    hardShadow(g, rect.x + 2, rect.y + 2, rect.w, rect.h, 3);
    bevelRect(g, rect.x, rect.y, rect.w, rect.h, {
      fill: COL.chrome,
      light: COL.chromeLight,
      dark: COL.chromeDark,
      thickness: 2,
    });
    this.paintTitleBar(g, rect.x + 3, rect.y + 3, rect.w - 6, BOOK_ICON);
    this.root?.add(g);

    // Click blocker: the overlay owns the desk area while it is open.
    const blocker = this.add
      .rectangle(rect.x, rect.y, rect.w, rect.h, 0xffffff, 0.001)
      .setOrigin(0, 0)
      .setInteractive();
    this.root?.add(blocker);

    this.root?.add(
      this.label(rect.x + 18, rect.y + 8, `BUKU ATURAN · ${this.session.plan.today}`, 12, COL.titleInk, {}, true),
    );

    const top = rect.y + TITLE_H + 14;
    const buttonY = rect.y + rect.h - 48;
    this.layoutRules(rect.x + 12, top, rect.w - 24, buttonY - top - 4);

    this.buildSmallButton(rect.x + 8, buttonY, rect.w - 16, 38, "TUTUP BUKU", () => {
      this.rulesOpen = false;
      this.build();
    });
  }

  private layoutRules(x: number, y: number, w: number, h: number): void {
    const rules = this.session.plan.rules;
    if (rules.length === 0 || h <= 0) return;
    let cursor = y;
    rules.forEach((rule, index) => {
      const text = this.label(x + 10, cursor, rule.text, 12, COL.ink, {
        wordWrap: { width: Math.max(60, w - 14) },
      });
      if (cursor + text.height > y + h - 2) {
        text.destroy();
        return;
      }
      const bullet = this.add.rectangle(x + 3, cursor + 7, 4, 4, index % 2 === 0 ? COL.navy : COL.maroon);
      this.root?.add(bullet);
      this.root?.add(text);
      cursor += text.height + 6;
    });
  }

  /* --------------------------------- table -------------------------------- */

  private buildTable(rect: Rect): void {
    const g = this.add.graphics();
    bevelRect(g, rect.x, rect.y, rect.w, rect.h, {
      fill: COL.chrome,
      light: COL.chromeLight,
      dark: COL.chromeDark,
      thickness: 2,
    });
    wellRect(g, rect.x + 3, rect.y + 3, rect.w - 6, rect.h - 6, COL.blotter, {
      light: COL.chromeLight,
      dark: COL.chromeDark,
      thickness: 2,
    });
    ditherFill(g, rect.x + 5, rect.y + 5, rect.w - 10, rect.h - 10, COL.blotter, COL.blotterDeep, DITHER.check25, 8);
    this.root?.add(g);

    let docTop = 8;
    if (this.session.phase === "work") {
      const well = { x: rect.x + 8, y: rect.y + 6, w: rect.w - 16, h: 24 };
      const tg = this.add.graphics();
      wellRect(tg, well.x, well.y, well.w, well.h, COL.paper, {
        light: COL.chromeLight,
        dark: COL.chromeDark,
        thickness: 2,
      });
      this.root?.add(tg);
      this.root?.add(this.label(well.x + 6, well.y + 4, "WAKTU", 12, COL.muted, {}, true));
      this.timerText = this.label(well.x + well.w - 6, well.y + 1, "", 16, COL.ink, { family: "display" }).setOrigin(1, 0);
      this.root?.add(this.timerText);
      this.timerGfx = this.add.graphics();
      this.root?.add(this.timerGfx);
      this.timerRect = { x: well.x + 43, y: well.y + 15, w: Math.max(20, well.w - 95), h: 4 };
      this.drawTimer();
      docTop = 36;
    }

    const app = this.session.current;
    if (!app) return;
    const kinds = [...this.openDocs.keys()];
    if (kinds.length === 0) {
      const hint = this.label(
        rect.x + Math.floor(rect.w / 2),
        rect.y + Math.floor(rect.h / 2) + 8,
        "Ketuk dokumen di atas untuk membukanya",
        12,
        COL.paperShade,
        { wordWrap: { width: Math.max(80, rect.w - 40) }, align: "center" },
      ).setOrigin(0.5);
      this.root?.add(hint);
      const icon = this.add.graphics();
      stampSprite(icon, DOC_ICON, { "#": COL.paperShade }, rect.x + Math.floor(rect.w / 2), rect.y + Math.floor(rect.h / 2) - 14, 3);
      this.root?.add(icon);
    } else {
      this.docWidth = Math.min(rect.w - 16, Math.max(220, Math.floor(rect.w * 0.64)));
      kinds.forEach((kind, index) => {
        const place = this.openDocs.get(kind);
        if (!place) return;
        const x = clamp(place.x, 0, Math.max(0, rect.w - this.docWidth));
        const y = clamp(place.y, docTop, Math.max(docTop, rect.h - 140));
        place.x = x;
        place.y = y;
        const node = this.buildDoc(kind, rect.x + x, rect.y + y, this.docWidth, index);
        this.docNodes.set(kind, node);
      });
    }

    if (this.session.advice && this.session.phase === "work") {
      const advice = this.add.graphics();
      const box = { x: rect.x + 6, y: rect.y + rect.h - 36, w: rect.w - 12, h: 30 };
      wellRect(advice, box.x, box.y, box.w, box.h, COL.paper, {
        light: COL.chromeLight,
        dark: COL.chromeDark,
        thickness: 2,
      });
      pixelRect(advice, box.x + 2, box.y + 2, 4, box.h - 4, COL.olive);
      this.root?.add(advice);
      const label = this.label(box.x + 12, box.y + 2, this.adviceText(), 12, COL.ink, {
        wordWrap: { width: box.w - 20 },
        maxLines: 2,
      });
      this.root?.add(label);
    }

    if (this.session.freeze && this.session.phase === "work") {
      const badge = this.add.graphics();
      const text = "BEKU";
      const bw = 58;
      const bx = rect.x + rect.w - bw - 10;
      const by = rect.y + 38;
      bevelRect(badge, bx, by, bw, 22, { fill: COL.navy, light: VGA.blue, dark: COL.titleDeep, thickness: 2 });
      this.root?.add(badge);
      this.root?.add(this.label(bx + bw / 2, by + 4, text, 12, COL.titleInk, {}, true).setOrigin(0.5, 0));
    }
  }

  private buildDoc(kind: DocKind, x: number, y: number, width: number, depth: number): Phaser.GameObjects.Container {
    const app = this.session.current;
    const meta = DOC_TYPES[kind];
    const doc = app?.docs[kind];
    const compact = this.scale.height < 560;
    const headerH = 22;
    const padding = 8;
    const rowH = 18;
    const photoSize = compact ? 40 : 46;
    const fields = doc ? docFields(kind, doc) : [];
    const bodyH = Math.max(meta.photo ? photoSize : 0, fields.length * rowH);
    const height = headerH + bodyH + padding * 2 + 2;

    const container = this.add.container(x, y).setDepth(depth);
    const g = this.add.graphics();
    hardShadow(g, 2, 3, width, height, 3);
    bevelRect(g, 0, 0, width, height, {
      fill: COL.paper,
      light: COL.chromeLight,
      dark: COL.chromeDark,
      thickness: 2,
    });
    pixelRect(g, 2, 2, width - 4, headerH - 2, COL.title);
    pixelRect(g, 2, headerH - 1, width - 4, 1, COL.titleDeep);
    pixelRect(g, 2, headerH, width - 4, 1, COL.chromeDark);
    pixelRect(g, 2, headerH + 1, width - 4, 1, COL.chromeLight);
    pixelRect(g, 2, 2, 4, headerH - 2, DOC_TAB[kind]);
    container.add(g);

    const title = this.label(10, 5, meta.title, 12, COL.titleInk, {}, true);
    container.add(title);
    if (width >= 280) {
      const issuer = this.label(width - 28, 5, meta.issuer, 12, COL.paperShade).setOrigin(1, 0);
      container.add(issuer);
    }

    const closeX = width - 18;
    const closeG = this.add.graphics();
    bevelRect(closeG, closeX, 4, 14, 14, {
      fill: COL.chrome,
      light: COL.chromeLight,
      dark: COL.chromeDark,
      thickness: 1,
    });
    pixelLine(closeG, closeX + 4, 8, closeX + 9, 13, COL.ink, 1);
    pixelLine(closeG, closeX + 9, 8, closeX + 4, 13, COL.ink, 1);
    container.add(closeG);
    const closeHit = this.add
      .rectangle(closeX - 2, 2, 18, 18, 0xffffff, 0.001)
      .setOrigin(0, 0)
      .setInteractive({ useHandCursor: true });
    closeHit.on("pointerdown", () => this.closeDoc(kind));
    container.add(closeHit);

    const bodyY = headerH + padding;
    let fieldX = 10;
    const refs = this.hintRefs();
    if (meta.photo) {
      const seed = doc && "face" in doc && typeof doc.face === "number" ? doc.face : (app?.person.face ?? 1);
      this.drawFace(g, 10, bodyY, photoSize, seed);
      const key = `${kind}:face`;
      if (this.marks.has(key)) {
        stampSprite(g, CROSS_ICON, { "#": COL.olive }, 10 + photoSize - 7, bodyY + 6, 2);
        pixelRect(g, 8, bodyY - 2, photoSize + 4, 2, COL.olive);
        pixelRect(g, 8, bodyY + photoSize, photoSize + 4, 2, COL.olive);
        pixelRect(g, 8, bodyY - 2, 2, photoSize + 4, COL.olive);
        pixelRect(g, 8 + photoSize + 2, bodyY - 2, 2, photoSize + 4, COL.olive);
      }
      if (refs.has(key)) this.dashedRect(g, 7, bodyY - 3, photoSize + 6, photoSize + 6, COL.maroon, 3, 2, 2);
      const photoHit = this.add
        .rectangle(10, bodyY, photoSize, photoSize, 0xffffff, 0.001)
        .setOrigin(0, 0)
        .setInteractive({ useHandCursor: true });
      photoHit.on("pointerdown", () => this.toggleMark(key));
      container.add(photoHit);
      fieldX += photoSize + 8;
    }

    const fieldW = width - fieldX - 8;
    fields.forEach((field, index) => {
      const rowY = bodyY + index * rowH;
      const key = `${kind}:${field.key}`;
      const marked = this.marks.has(key);
      const hinted = refs.has(key);
      if (marked) {
        ditherFill(g, fieldX - 2, rowY - 1, fieldW + 4, rowH - 1, COL.paper, VGA.lime, DITHER.check25, 2);
        pixelRect(g, fieldX - 2, rowY - 1, 2, rowH - 1, COL.olive);
      }
      if (hinted) this.dashedRect(g, fieldX - 3, rowY - 2, fieldW + 6, rowH, COL.maroon, 3, 2, 2);
      const label = this.label(fieldX, rowY + 2, field.label, 12, COL.muted);
      const value = this.label(fieldX + fieldW, rowY + 2, field.value, 12, COL.ink, {}, true).setOrigin(1, 0);
      container.add(label);
      container.add(value);
      const hit = this.add
        .rectangle(fieldX, rowY, fieldW, rowH - 1, 0xffffff, 0.001)
        .setOrigin(0, 0)
        .setInteractive({ useHandCursor: true });
      hit.on("pointerdown", () => this.toggleMark(key));
      container.add(hit);
    });

    const grip = this.add.graphics();
    for (let row = 0; row < 3; row += 1) {
      pixelRect(grip, width - 34, 9 + row * 3, 9, 1, COL.paperShade);
    }
    container.add(grip);

    const headerHit = this.add
      .rectangle(0, 0, width - 24, headerH, 0xffffff, 0.001)
      .setOrigin(0, 0)
      .setInteractive({ useHandCursor: true });
    headerHit.on("pointerdown", () => this.beginDrag(kind, container, width, height));
    container.add(headerHit);

    const maxHeight = this.tableRect.h - (this.session.phase === "work" ? 44 : 8);
    if (maxHeight > 30 && height > maxHeight) {
      container.setScale(Math.max(0.3, maxHeight / height));
    }

    this.root?.add(container);
    return container;
  }

  /* -------------------------------- feedback ------------------------------- */

  private buildFeedback(rect: Rect): void {
    const g = this.add.graphics();
    bevelRect(g, rect.x, rect.y, rect.w, rect.h, {
      fill: COL.chrome,
      light: COL.chromeLight,
      dark: COL.chromeDark,
      thickness: 1,
    });
    wellRect(g, rect.x + 2, rect.y + 2, rect.w - 4, rect.h - 4, COL.paper, {
      light: COL.chromeLight,
      dark: COL.chromeDark,
      thickness: 1,
    });
    const feedback = this.session.feedback;
    const icon = feedback ? (feedback.ok ? CHECK_ICON : CROSS_ICON) : INFO_ICON;
    const iconColor = feedback ? (feedback.ok ? COL.green : COL.maroon) : COL.muted;
    stampSprite(g, icon, { "#": iconColor }, rect.x + 12, rect.y + Math.floor(rect.h / 2), 2);
    this.root?.add(g);

    const text = feedback?.text ?? "Periksa dokumen, cocokkan dengan aturan, lalu putuskan.";
    const color = feedback ? (feedback.ok ? COL.green : COL.maroon) : COL.muted;
    const label = this.label(rect.x + 24, rect.y + Math.floor(rect.h / 2), text, 12, color, {
      wordWrap: { width: rect.w - 106 },
      maxLines: 2,
    }).setOrigin(0, 0.5);
    this.root?.add(label);
    if (feedback && feedback.text !== this.lastFeedbackText) {
      // Fresh verdict: stamp it in with a stepped pop, never a smooth curve.
      this.lastFeedbackText = feedback.text;
      label.setScale(1.2);
      this.tweens.add({
        targets: label,
        scaleX: 1,
        scaleY: 1,
        duration: 180,
        ease: (t: number) => Math.floor(t * 3) / 3,
      });
    }

    if (!this.computeLayout().rules) {
      this.buildSmallButton(rect.x + rect.w - 78, rect.y + 4, 74, rect.h - 8, "ATURAN", () => {
        this.rulesOpen = !this.rulesOpen;
        this.build();
      });
    }
  }

  private adviceText(): string {
    const app = this.session.current;
    if (!app) return "";
    return app.truth.bad
      ? `Saran: TOLAK - ${app.truth.reasons.join(", ")}`
      : "Saran: SETUJUI - semua aturan terpenuhi";
  }

  private buildDecisionButtons(rect: Rect): void {
    const gap = 8;
    const w = Math.floor((rect.w - gap) / 2);
    this.buildActionButton(rect.x, rect.y, w, rect.h, "Tolak  (D)", "deny", () => this.decide("deny"));
    this.buildActionButton(rect.x + w + gap, rect.y, w, rect.h, "Setujui  (A)", "approve", () =>
      this.decide("approve"),
    );
  }

  /* -------------------------------- buttons -------------------------------- */

  private buildActionButton(
    x: number,
    y: number,
    w: number,
    h: number,
    text: string,
    kind: "approve" | "deny",
    onClick: () => void,
  ): void {
    const fill = kind === "approve" ? COL.green : COL.maroon;
    const light = kind === "approve" ? COL.greenLight : COL.maroonLight;
    const dark = kind === "approve" ? COL.greenDeep : COL.maroonDeep;
    const g = this.add.graphics();
    hardShadow(g, x, y, w, h, 2);
    bevelRect(g, x, y, w, h, { fill, light, dark, thickness: 2 });
    stampSprite(g, kind === "approve" ? CHECK_ICON : CROSS_ICON, { "#": COL.titleInk }, x + 14, y + Math.floor(h / 2), 2);
    this.root?.add(g);
    const label = this.label(x + Math.floor(w / 2) + 6, y + Math.floor(h / 2), text, h < 44 ? 12 : 14, COL.titleInk, {}, true).setOrigin(0.5);
    this.root?.add(label);
    const hit = this.add
      .rectangle(x, y, w, h, 0xffffff, 0.001)
      .setOrigin(0, 0)
      .setInteractive({ useHandCursor: true });
    hit.on("pointerdown", onClick);
    this.root?.add(hit);
  }

  private buildSmallButton(x: number, y: number, w: number, h: number, text: string, onClick: () => void): void {
    const g = this.add.graphics();
    bevelRect(g, x, y, w, h, {
      fill: COL.chrome,
      light: COL.chromeLight,
      dark: COL.chromeDark,
      thickness: 2,
    });
    this.root?.add(g);
    const label = this.label(x + Math.floor(w / 2), y + Math.floor(h / 2), text, 12, COL.ink, {}, true).setOrigin(0.5);
    this.root?.add(label);
    const hit = this.add
      .rectangle(x, y, w, h, 0xffffff, 0.001)
      .setOrigin(0, 0)
      .setInteractive({ useHandCursor: true });
    hit.on("pointerdown", onClick);
    this.root?.add(hit);
  }

  /* ------------------------------- brief/summary ---------------------------- */

  private buildBrief(): void {
    const L = this.computeLayout();
    const plan = this.session.plan;
    const day = this.session.day;
    const cardW = Math.min(560, Math.max(240, L.width - 24));
    const x = Math.floor((L.width - cardW) / 2);
    const y = 16;
    const maxH = L.height - (this.padsVisible ? L.padInset : 12) - 24;

    const container = this.add.container(x, y);
    const g = this.add.graphics();
    container.add(g);
    container.add(this.label(18, 8, `HARI ${day} · SHIFT BARU`, 12, COL.titleInk, {}, true));

    let cursor = 38;
    container.add(this.label(16, cursor, `Hari ${day}`, 32, COL.ink, { family: "display" }));
    cursor += 36;
    container.add(this.label(16, cursor, plan.today, 14, COL.muted));
    cursor += 22;
    container.add(this.label(16, cursor, "ATURAN HARI INI", 12, COL.ink, {}, true));
    cursor += 18;

    for (const rule of plan.rules) {
      container.add(this.add.rectangle(20, cursor + 7, 4, 4, COL.navy));
      const text = this.label(28, cursor, rule.text, 12, COL.ink, { wordWrap: { width: cardW - 48 } });
      container.add(text);
      cursor += Math.max(14, text.height) + 5;
    }
    cursor += 6;

    const stats: [string, string][] = [
      ["Pelamar", String(plan.apps.length)],
      ["Waktu per pelamar", `${plan.timeLimit} detik`],
      ["Upah per keputusan benar", String(plan.pay)],
      ["Denda per kesalahan", "5"],
      ["Biaya hidup hari ini", String(plan.expenses)],
    ];
    for (const [key, value] of stats) {
      container.add(this.label(16, cursor, key, 12, COL.muted));
      container.add(this.label(cardW - 16, cursor, value, 16, COL.ink, { family: "display" }).setOrigin(1, 0));
      cursor += 20;
    }

    cursor += 10;
    const buttonW = cardW - 32;
    const button = this.add.graphics();
    hardShadow(button, 16, cursor, buttonW, 40, 2);
    bevelRect(button, 16, cursor, buttonW, 40, {
      fill: COL.title,
      light: VGA.blue,
      dark: COL.titleDeep,
      thickness: 2,
    });
    container.add(button);
    container.add(
      this.label(16 + Math.floor(buttonW / 2), cursor + 20, "MULAI SHIFT  (SPASI)", 14, COL.titleInk, {}, true).setOrigin(0.5),
    );
    const hit = this.add
      .rectangle(16, cursor, buttonW, 40, 0xffffff, 0.001)
      .setOrigin(0, 0)
      .setInteractive({ useHandCursor: true });
    hit.on("pointerdown", () => this.beginDay());
    container.add(hit);
    cursor += 54;

    g.clear();
    hardShadow(g, 2, 2, cardW, cursor, 3);
    bevelRect(g, 0, 0, cardW, cursor, {
      fill: COL.chrome,
      light: COL.chromeLight,
      dark: COL.chromeDark,
      thickness: 2,
    });
    this.paintTitleBar(g, 3, 3, cardW - 6, DOC_ICON);
    wellRect(g, 5, TITLE_H + 8, cardW - 10, cursor - TITLE_H - 13, COL.paper, {
      light: COL.chromeLight,
      dark: COL.chromeDark,
      thickness: 2,
    });

    container.setScale(Math.min(1, maxH / cursor));
    this.root?.add(container);
  }

  private buildSummary(): void {
    const L = this.computeLayout();
    const over = this.session.phase === "over";
    const report = this.session.report;
    const cardW = Math.min(540, Math.max(240, L.width - 24));
    const x = Math.floor((L.width - cardW) / 2);
    const y = 16;
    const maxH = L.height - (this.padsVisible ? L.padInset : 12) - 24;

    const container = this.add.container(x, y);
    const g = this.add.graphics();
    container.add(g);
    container.add(this.label(18, 8, over ? "KREDIT HABIS" : "LAPORAN SHIFT", 12, COL.titleInk, {}, true));

    let cursor = 38;
    container.add(
      this.label(16, cursor, over ? "Kredit habis" : `Hari ${this.session.day} selesai`, 32, COL.ink, {
        family: "display",
      }),
    );
    cursor += 36;
    container.add(
      this.label(
        16,
        cursor,
        over ? "Permainan berakhir. Mulai shift baru dari hari 1." : "Laporan shift",
        14,
        COL.muted,
      ),
    );
    cursor += 24;

    const rows: [string, string][] = [
      ["Keputusan benar", String(this.session.correct)],
      ["Kesalahan", String(this.session.mistakes)],
    ];
    if (report) {
      rows.push(
        ["Upah", formatSigned(report.wage)],
        ["Denda", formatSigned(-report.penalty)],
        ["Bonus tanpa salah", formatSigned(report.bonus)],
        ["Biaya hidup", formatSigned(-report.expenses)],
        ["Saldo", `${this.session.money} (${formatSigned(report.net)})`],
      );
    }
    rows.push(["Skor", String(this.session.score)]);
    rows.push(["Skor terbaik", String(this.session.best)]);

    for (const [key, value] of rows) {
      container.add(this.label(16, cursor, key, 12, COL.muted));
      container.add(this.label(cardW - 16, cursor, value, 16, COL.ink, { family: "display" }).setOrigin(1, 0));
      cursor += 20;
    }
    if (this.session.cheated) {
      container.add(this.label(16, cursor, "Cheat aktif: skor terbaik tidak disimpan.", 12, COL.olive));
      cursor += 20;
    }

    cursor += 8;
    const buttonW = cardW - 32;
    const button = this.add.graphics();
    hardShadow(button, 16, cursor, buttonW, 40, 2);
    bevelRect(button, 16, cursor, buttonW, 40, {
      fill: COL.title,
      light: VGA.blue,
      dark: COL.titleDeep,
      thickness: 2,
    });
    container.add(button);
    container.add(
      this.label(
        16 + Math.floor(buttonW / 2),
        cursor + 20,
        over ? "SHIFT BARU" : "HARI BERIKUTNYA  (SPASI)",
        14,
        COL.titleInk,
        {},
        true,
      ).setOrigin(0.5),
    );
    const hit = this.add
      .rectangle(16, cursor, buttonW, 40, 0xffffff, 0.001)
      .setOrigin(0, 0)
      .setInteractive({ useHandCursor: true });
    hit.on("pointerdown", () => this.summaryPrimary());
    container.add(hit);
    cursor += 54;

    g.clear();
    hardShadow(g, 2, 2, cardW, cursor, 3);
    bevelRect(g, 0, 0, cardW, cursor, {
      fill: COL.chrome,
      light: COL.chromeLight,
      dark: COL.chromeDark,
      thickness: 2,
    });
    this.paintTitleBar(g, 3, 3, cardW - 6, DOC_ICON);
    wellRect(g, 5, TITLE_H + 8, cardW - 10, cursor - TITLE_H - 13, COL.paper, {
      light: COL.chromeLight,
      dark: COL.chromeDark,
      thickness: 2,
    });

    container.setScale(Math.min(1, maxH / cursor));
    this.root?.add(container);
  }

  /* ---------------------------------- faces --------------------------------- */

  private drawFacePanel(x: number, y: number, size: number, seed: number, key: string): void {
    const g = this.add.graphics();
    this.drawFace(g, x, y, size, seed);
    if (this.marks.has(key)) {
      stampSprite(g, CROSS_ICON, { "#": COL.olive }, x + size - 6, y + 6, 2);
      pixelRect(g, x - 1, y - 1, size + 2, 2, COL.olive);
      pixelRect(g, x - 1, y + size - 1, size + 2, 2, COL.olive);
      pixelRect(g, x - 1, y - 1, 2, size + 2, COL.olive);
      pixelRect(g, x + size - 1, y - 1, 2, size + 2, COL.olive);
    }
    if (this.hintRefs().has(key)) {
      this.dashedRect(g, x - 3, y - 3, size + 6, size + 6, COL.maroon, 3, 2, 2);
    }
    this.root?.add(g);
    const hit = this.add
      .rectangle(x, y, size, size, 0xffffff, 0.001)
      .setOrigin(0, 0)
      .setInteractive({ useHandCursor: true });
    hit.on("pointerdown", () => this.toggleMark(key));
    this.root?.add(hit);
  }

  private drawFace(g: Phaser.GameObjects.Graphics, x: number, y: number, size: number, seed: number): void {
    const face = makeFace(seed);
    const skin = snapToPalette(face.skin);
    const hair = snapToPalette(face.hair);
    const eye = snapToPalette(face.eye);
    const s = Math.max(16, Math.round(size));

    wellRect(g, x, y, s, s, COL.paper, { light: COL.chromeLight, dark: COL.chromeDark, thickness: 2 });

    const cx = Math.round(x + s / 2);
    const headY = Math.round(y + s * 0.54);
    const rx = Math.max(4, Math.round(s * 0.28));
    const ry = Math.max(5, Math.round(s * 0.32));
    const shoulderY = y + s - Math.max(5, Math.round(s * 0.16));

    // Gate uniform shoulders and neck.
    pixelRect(g, x + 3, shoulderY, s - 6, Math.max(5, y + s - 2 - shoulderY), COL.navy);
    pixelRect(g, cx - 4, shoulderY - 2, 8, 2, COL.olive);
    pixelRect(g, cx - Math.max(2, Math.round(s * 0.08)), headY + ry - 2, Math.max(4, Math.round(s * 0.16)), Math.max(3, Math.round(s * 0.14)), skin);

    // Ears then head.
    pixelRect(g, cx - rx - 1, headY - 1, 2, Math.max(3, Math.round(s * 0.12)), skin);
    pixelRect(g, cx + rx - 1, headY - 1, 2, Math.max(3, Math.round(s * 0.12)), skin);
    pixelEllipse(g, cx, headY, rx, ry, skin);

    // Hair: a cap plus one style accent per seed.
    pixelEllipse(g, cx, headY - ry + Math.max(2, Math.round(ry * 0.3)), rx + 1, Math.max(3, Math.round(ry * 0.5)), hair);
    if (face.hairStyle === 1) {
      pixelRect(g, cx - rx, headY - ry + 2, 3, Math.max(4, Math.round(ry * 0.8)), hair);
      pixelRect(g, cx + rx - 3, headY - ry + 2, 3, Math.max(4, Math.round(ry * 0.8)), hair);
    } else if (face.hairStyle === 2) {
      pixelRect(g, cx - rx, headY - ry + 1, 2, Math.max(5, Math.round(ry * 1.1)), hair);
      pixelRect(g, cx + rx - 2, headY - ry + 1, 2, Math.max(5, Math.round(ry * 1.1)), hair);
      pixelRect(g, cx + 1, headY - ry, 2, 4, skin);
    } else if (face.hairStyle === 3) {
      pixelRect(g, cx - rx + 1, headY - ry, rx * 2 - 2, 2, hair);
      pixelRect(g, cx - 1, headY - ry - 1, 3, 3, hair);
    }

    // Brows, eyes, nose.
    const eyeDx = Math.max(3, Math.round(s * 0.1));
    const eyeY = headY - Math.round(ry * 0.12);
    pixelRect(g, cx - eyeDx - 2, eyeY - 3, 4, 1, hair);
    pixelRect(g, cx + eyeDx - 2, eyeY - 3, 4, 1, hair);
    pixelRect(g, cx - eyeDx - 1, eyeY, 2, 2, eye);
    pixelRect(g, cx + eyeDx - 1, eyeY, 2, 2, eye);
    pixelRect(g, cx - 1, eyeY + 2, 3, 1, MIX.brown);
    pixelRect(g, cx - 1, eyeY + 3, 2, 1, MIX.brownLight);

    // Mouth.
    const mouthY = headY + Math.round(ry * 0.45);
    if (face.mouth === 0) {
      pixelRect(g, cx - 3, mouthY, 6, 1, COL.maroon);
      pixelRect(g, cx - 4, mouthY - 1, 1, 1, COL.maroon);
      pixelRect(g, cx + 3, mouthY - 1, 1, 1, COL.maroon);
    } else if (face.mouth === 1) {
      pixelRect(g, cx - 3, mouthY, 6, 1, COL.maroon);
    } else {
      pixelRect(g, cx - 3, mouthY, 2, 1, COL.maroon);
      pixelRect(g, cx + 1, mouthY, 2, 1, COL.maroon);
      pixelRect(g, cx - 1, mouthY + 1, 2, 1, COL.maroon);
    }
  }

  /* --------------------------------- helpers -------------------------------- */

  private paintTitleBar(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, icon: readonly string[]): void {
    pixelRect(g, x, y, w, TITLE_H, COL.title);
    pixelRect(g, x, y + TITLE_H - 1, w, 1, COL.titleDeep);
    stampSprite(g, icon, { "#": COL.titleInk }, x + 9, y + Math.floor(TITLE_H / 2), 2);
  }

  private dashedRect(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    w: number,
    h: number,
    color: number,
    dash = 3,
    gap = 2,
    thickness = 1,
  ): void {
    if (w <= 0 || h <= 0) return;
    for (let dx = 0; dx < w; dx += dash + gap) {
      const len = Math.min(dash, w - dx);
      pixelRect(g, x + dx, y, len, thickness, color);
      pixelRect(g, x + dx, y + h - thickness, len, thickness, color);
    }
    for (let dy = 0; dy < h; dy += dash + gap) {
      const len = Math.min(dash, h - dy);
      pixelRect(g, x, y + dy, thickness, len, color);
      pixelRect(g, x + w - thickness, y + dy, thickness, len, color);
    }
  }

  private label(
    x: number,
    y: number,
    value: string,
    size: PixelTextSize,
    color: number,
    style: LabelStyle = {},
    bold = false,
  ): Phaser.GameObjects.Text {
    const { family, ...rest } = style;
    return this.add.text(x, y, value, {
      ...pixelTextStyle(size, hex(color), { bold, family }),
      ...rest,
    });
  }

  private hintRefs(): Set<string> {
    const app = this.session.current;
    if (!this.session.hint || !app) return new Set();
    return new Set(app.truth.refs.map(refKey));
  }

  private drawTimer(): void {
    const g = this.timerGfx;
    const rect = this.timerRect;
    if (!g || !rect) return;
    g.clear();
    const total = this.session.totalMs || 1;
    const ratio = clamp(this.session.remainingMs / total, 0, 1);
    const color = ratio < 0.25 ? COL.maroon : ratio < 0.5 ? COL.olive : COL.navy;
    const segments = Math.max(1, Math.floor(rect.w / 5));
    const filled = Math.round(ratio * segments);
    for (let index = 0; index < segments; index += 1) {
      pixelRect(g, rect.x + index * 5, rect.y, 4, rect.h, index < filled ? color : COL.paperShade);
    }
    this.timerText?.setText(`${this.session.timeSec}s`);
    this.timerText?.setColor(hex(ratio < 0.25 ? COL.maroon : COL.ink));
    this.stripTimeText?.setText(`${this.session.timeSec}s`);
    this.stripTimeText?.setColor(hex(ratio < 0.25 ? COL.maroon : COL.ink));
  }

  private updateHud(): void {
    const s = this.session;
    const shell = this.shell;
    shell.setChip("day", String(s.day));
    shell.setChip("money", String(s.money));
    shell.setChip("score", String(s.score));
    shell.setChip("best", s.best > 0 ? String(s.best) : "—");
    shell.setChip("time", s.phase === "work" ? `${s.timeSec}s` : "—");
    shell.setChip("apps", s.phase === "work" ? `${s.idx + 1}/${s.plan.apps.length}` : `${s.idx}/${s.plan.apps.length}`);
    shell.setChip("status", this.statusLabel());
  }

  private statusLabel(): string {
    if (this.shell.isPaused()) return "JEDA";
    if (this.session.phase === "over") return "SELESAI";
    if (this.session.phase === "dayEnd") return "REHAT";
    if (this.session.phase === "brief") return "SIAP";
    const flags: string[] = [];
    if (this.session.cheated) flags.push("CHEAT");
    if (this.session.freeze) flags.push("BEKU");
    return flags.length > 0 ? `KERJA·${flags.join("·")}` : "KERJA";
  }

  /* --------------------------------- actions -------------------------------- */

  private beginDay(): void {
    this.shell.hideDialog("result");
    this.session.beginDay();
    this.resetDesk();
    this.build();
  }

  private decide(kind: "approve" | "deny"): void {
    if (this.busy || this.shell.isPaused() || this.shell.isDialogOpen()) return;
    const outcome = this.session.decide(kind);
    if (!outcome) return;
    this.afterDecision();
  }

  private afterDecision(): void {
    this.build();
    if (this.session.phase === "dayEnd") this.showDayEndDialog();
    else if (this.session.phase === "over") this.showGameOverDialog();
  }

  private summaryPrimary(): void {
    if (this.session.phase === "dayEnd") this.goNextDay();
    else if (this.session.phase === "over") this.newShift();
  }

  private goNextDay(): void {
    this.shell.hideDialog("result");
    this.session.nextDay();
    this.resetDesk();
    this.build();
  }

  private newShift(): void {
    this.shell.hideDialog("result");
    this.session.newShift();
    this.resetDesk();
    this.build();
  }

  private resetDesk(): void {
    this.openDocs.clear();
    this.marks.clear();
    this.focusIndex = 0;
    this.lastApplicantKey = "";
    this.lastFeedbackText = "";
  }

  private toggleDoc(kind: DocKind): void {
    if (this.session.phase !== "work") return;
    if (this.openDocs.has(kind)) {
      this.openDocs.delete(kind);
    } else {
      const count = this.openDocs.size;
      const table = this.tableRect;
      this.openDocs.set(kind, {
        x: clamp(8 + count * 26, 0, Math.max(0, table.w - this.docWidth)),
        y: clamp(38 + count * 24, 36, Math.max(36, table.h - 140)),
      });
    }
    this.build();
  }

  private closeDoc(kind: DocKind): void {
    this.openDocs.delete(kind);
    this.build();
  }

  private toggleMark(key: string): void {
    if (this.marks.has(key)) this.marks.delete(key);
    else this.marks.add(key);
    this.build();
  }

  private beginDrag(kind: DocKind, node: Phaser.GameObjects.Container, width: number, height: number): void {
    this.bringToFront(kind);
    const pointer = this.input.activePointer;
    const place = this.openDocs.get(kind);
    if (!place) return;
    this.drag = {
      kind,
      startX: pointer.x,
      startY: pointer.y,
      offsetX: pointer.x - (this.tableRect.x + place.x),
      offsetY: pointer.y - (this.tableRect.y + place.y),
      moved: false,
      node,
      width,
      height,
    };
  }

  private bringToFront(kind: DocKind): void {
    const place = this.openDocs.get(kind);
    if (!place) return;
    this.openDocs.delete(kind);
    this.openDocs.set(kind, place);
    const node = this.docNodes.get(kind);
    if (node) this.root?.bringToTop(node);
  }

  private onPointerMove(pointer: Phaser.Input.Pointer): void {
    const drag = this.drag;
    if (!drag) return;
    const dx = pointer.x - drag.startX;
    const dy = pointer.y - drag.startY;
    if (!drag.moved && Math.hypot(dx, dy) < 5) return;
    drag.moved = true;
    const place = this.openDocs.get(drag.kind);
    if (!place) return;
    const table = this.tableRect;
    const docTop = this.session.phase === "work" ? 36 : 0;
    place.x = clamp(pointer.x - drag.offsetX - table.x, 0, Math.max(0, table.w - drag.width));
    place.y = clamp(pointer.y - drag.offsetY - table.y, docTop, Math.max(docTop, table.h - drag.height));
    drag.node.setPosition(table.x + place.x, table.y + place.y);
  }

  private onPointerUp(): void {
    this.drag = null;
  }

  /* ------------------------------ result dialogs ----------------------------- */

  private showDayEndDialog(): void {
    const report = this.session.report;
    if (!report) return;
    const parts = [
      `Keputusan benar ${this.session.correct}, kesalahan ${this.session.mistakes}.`,
      `Upah ${formatSigned(report.wage)}, denda ${formatSigned(-report.penalty)}, bonus ${formatSigned(report.bonus)}, biaya hidup ${formatSigned(-report.expenses)}.`,
      `Kredit sekarang ${this.session.money}. Skor ${this.session.score}.`,
    ];
    if (this.session.cheated) parts.push("Cheat aktif: skor terbaik tidak disimpan.");
    const actions: DialogAction[] = [{ label: "Hari berikutnya", variant: "primary", onClick: () => this.goNextDay() }];
    this.shell.showDialog("result", { title: `Hari ${this.session.day} selesai`, body: parts.join(" "), actions });
  }

  private showGameOverDialog(): void {
    const actions: DialogAction[] = [{ label: "Shift baru", variant: "primary", onClick: () => this.newShift() }];
    this.shell.showDialog("result", {
      title: "Kredit habis",
      body: `Bertahan ${this.session.day - 1} hari. Skor ${this.session.score}, terbaik ${this.session.best}.`,
      actions,
    });
  }

  /* ---------------------------------- input --------------------------------- */

  private bindInput(): void {
    const keyboard = this.input.keyboard;
    if (keyboard) {
      keyboard.on("keydown", this.handleKey, this);
      keyboard.addCapture("UP,DOWN,LEFT,RIGHT,SPACE");
    }
    this.input.on("pointermove", this.onPointerMove, this);
    this.input.on("pointerup", this.onPointerUp, this);
  }

  private handleKey(event: KeyboardEvent): void {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) return;
    const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;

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
    if (key === "b") {
      event.preventDefault();
      this.rulesOpen = !this.rulesOpen;
      this.build();
      return;
    }
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;

    if (event.code === "Space" || event.code === "Enter") {
      if (this.session.phase === "brief") {
        event.preventDefault();
        this.beginDay();
        return;
      }
      if (this.session.phase === "dayEnd" || this.session.phase === "over") {
        event.preventDefault();
        this.summaryPrimary();
        return;
      }
    }
    if (this.session.phase !== "work") return;

    if (key === "a") this.decide("approve");
    else if (key === "d") this.decide("deny");
    else if (key === "1" || key === "2" || key === "3") {
      const kind = DOC_ORDER[Number(key) - 1];
      if (kind) this.toggleDoc(kind);
    } else if (event.code === "ArrowLeft") {
      this.cycleDocs(-1);
      event.preventDefault();
    } else if (event.code === "ArrowRight") {
      this.cycleDocs(1);
      event.preventDefault();
    }
  }

  private cycleDocs(direction: number): void {
    const app = this.session.current;
    if (!app) return;
    const kinds = presentDocs(app.docs);
    if (kinds.length === 0) return;
    this.focusIndex = (this.focusIndex + direction + kinds.length) % kinds.length;
    this.build();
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
      approve: shell.consumePress(0, "approve"),
      deny: shell.consumePress(0, "deny"),
      passport: shell.consumePress(0, "passport"),
      permit: shell.consumePress(0, "permit"),
      workcard: shell.consumePress(0, "workcard"),
      rules: shell.consumePress(0, "rules"),
      hint: shell.consumePress(0, "hint"),
      up: shell.consumePress(0, "up"),
      down: shell.consumePress(0, "down"),
      left: shell.consumePress(0, "left"),
      right: shell.consumePress(0, "right"),
    };
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    if (this.session.phase !== "work") {
      if (pressed.approve) this.summaryPrimary();
      return;
    }

    if (pressed.approve) this.decide("approve");
    if (pressed.deny) this.decide("deny");
    if (pressed.passport) this.toggleDoc("passport");
    if (pressed.permit) this.toggleDoc("permit");
    if (pressed.workcard) this.toggleDoc("workcard");
    if (pressed.rules) {
      this.rulesOpen = !this.rulesOpen;
      this.build();
    }
    if (pressed.hint) {
      this.session.toggleHint();
      this.build();
    }
    if (pressed.left) this.cycleDocs(-1);
    if (pressed.right) this.cycleDocs(1);
    if (pressed.up || pressed.down) {
      const app = this.session.current;
      if (!app) return;
      const kinds = presentDocs(app.docs);
      const kind = kinds[this.focusIndex % Math.max(1, kinds.length)];
      if (!kind) return;
      if (pressed.up) this.toggleDoc(kind);
      else if (this.openDocs.has(kind)) this.closeDoc(kind);
    }
  }
}
