/*
 * Phaser view for Clash Tactic: the 7x6 clan war table (rival on the top two
 * rows, player on the bottom four), the bench, shop, trait ledger, log and the
 * deploy controls. All rules live in logic.ts/session.ts; this file only draws
 * through the shared pixel kit and routes input.
 */
import Phaser from "phaser";
import { h } from "../../app/dom";
import {
  DITHER,
  MIX,
  VGA,
  bevelRect,
  cartridge,
  ditherFill,
  ditherPolygon,
  fillPolygon,
  hardShadow,
  hex,
  patternTexture,
  pixelEllipse,
  pixelEllipseOutline,
  pixelLine,
  pixelRect,
  pixelTextStyle,
  stampSprite,
  wellRect,
} from "../../engine/pixel";
import type { DialogAction } from "../../shell/GameShell";
import type { GameShell } from "../../shell/GameShell";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import {
  BENCH_MAX,
  COLS,
  ENEMY_ROWS,
  LEVEL_TOTAL,
  ROWS,
  SHOP_SIZE,
  TRAIT_IDS,
  type TraitId,
  type Unit,
  countBoardUnits,
  traitBonuses,
  unitDef,
} from "./logic";
import { type ClashResult, ClashTacticSession } from "./session";

export interface ClashTacticHooks {
  onHelp: () => void;
  onCheats: () => void;
}

const C = cartridge("clash-tactic");

/* Cartridge identity plus the OS 9x chrome the war table is built from. */
const COL = {
  field: C.field,
  fieldDeep: C.fieldDeep,
  surface: C.surface,
  surfaceDeep: C.surfaceDeep,
  ink: C.ink,
  paper: C.paper,
  accent: C.accent,
  rival: C.rival,
  danger: C.danger,
  reward: C.reward,
  prop: C.prop,
  text: C.text,
  black: VGA.black,
  white: VGA.white,
  muted: MIX.inkMuted,
  silverLight: MIX.silverLight,
  deepGray: MIX.deepGray,
  deepMaroon: MIX.deepMaroon,
  brown: MIX.brown,
  navy: VGA.navy,
  cyan: VGA.cyan,
  lime: VGA.lime,
  magenta: VGA.magenta,
  red: VGA.red,
  yellow: VGA.yellow,
} as const;

/** Clan colours stay inside the VGA set; shape carries the real identity. */
const TRAIT_COLORS: Record<TraitId, number> = {
  goblin: VGA.red,
  thrower: MIX.brown,
  knight: VGA.magenta,
  beast: VGA.lime,
  mage: VGA.cyan,
};

/* Shape-coded clan stamps: one silhouette per trait, shared by every unit. */
const CLAN_ART: Record<TraitId, readonly string[]> = {
  goblin: ["X.....X", "XX...XX", ".XXXXX.", ".XKXKX.", ".XXXXX.", "..XXX..", "..X.X.."],
  thrower: ["...X...", "..XXX..", ".X.X.X.", "X..X..X", "...X...", "...X...", "...X..."],
  knight: ["XXXXXXX", "X.....X", "X.XXX.X", "X.XXX.X", "X.....X", ".X...X.", "..XXX.."],
  beast: ["..X.X..", ".X.X.X.", "..X.X..", "...X...", "..XXX..", ".XXXXX.", "..XXX.."],
  mage: ["...X...", "...X...", "..XXX..", "XXXXXXX", "..XXX..", "...X...", "...X..."],
};

type ActionId = "reroll" | "sell" | "deploy" | "hint";

interface CellNode {
  index: number;
  bg: Phaser.GameObjects.Rectangle;
  name: Phaser.GameObjects.Text;
}

interface BenchNode {
  slot: number;
  bg: Phaser.GameObjects.Rectangle;
  name: Phaser.GameObjects.Text;
}

interface ShopNode {
  index: number;
  bg: Phaser.GameObjects.Rectangle;
  name: Phaser.GameObjects.Text;
  meta: Phaser.GameObjects.Text;
  cost: Phaser.GameObjects.Text;
}

interface ActionNode {
  action: ActionId;
  bg: Phaser.GameObjects.Rectangle;
  label: Phaser.GameObjects.Text;
  enabled: boolean;
}

interface TraitSlot {
  x: number;
  y: number;
  width: number;
  color: number;
  active: boolean;
  on: boolean;
}

interface Metrics {
  width: number;
  height: number;
  margin: number;
  gap: number;
  wide: boolean;
  contentLeft: number;
  contentWidth: number;
  panelLeft: number;
  panelTop: number;
  panelWidth: number;
  panelHeight: number;
  bannerY: number;
  bannerH: number;
  statusY: number;
  statusH: number;
  plateTopY: number;
  plateH: number;
  boardTop: number;
  boardLeft: number;
  boardW: number;
  boardH: number;
  cell: number;
  plateBottomY: number;
  benchTop: number;
  benchH: number;
  benchLeft: number;
  benchSlotW: number;
  benchTotalW: number;
  shopTop: number;
  shopH: number;
  actionTop: number;
  actionH: number;
  traitsY: number;
  logY: number;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

/** Short board tag: first word if it fits, otherwise a squeezed 3+ letter code. */
function unitTag(name: string, width: number): string {
  const clean = name.replace(/[^A-Za-z ]/g, "").trim();
  const max = Math.max(3, Math.floor((width - 2) / 7));
  const first = clean.split(" ")[0] ?? clean;
  if (first.length <= max) return first;
  return clean.replace(/ /g, "").slice(0, max);
}

export class ClashTacticScene extends Phaser.Scene {
  readonly session: ClashTacticSession;

  private readonly shell: GameShell;
  private readonly hooks: ClashTacticHooks;

  private backdrop: Phaser.GameObjects.TileSprite | null = null;
  private chromeG: Phaser.GameObjects.Graphics | null = null;
  private boardG: Phaser.GameObjects.Graphics | null = null;
  private benchG: Phaser.GameObjects.Graphics | null = null;
  private shopG: Phaser.GameObjects.Graphics | null = null;
  private actionG: Phaser.GameObjects.Graphics | null = null;
  private infoG: Phaser.GameObjects.Graphics | null = null;

  private bannerText: Phaser.GameObjects.Text | null = null;
  private statusText: Phaser.GameObjects.Text | null = null;
  private readonly plateTexts: Phaser.GameObjects.Text[] = [];

  private readonly cells: CellNode[] = [];
  private readonly benchNodes: BenchNode[] = [];
  private readonly shopNodes: ShopNode[] = [];
  private readonly actionNodes: ActionNode[] = [];
  private readonly traitTexts: Phaser.GameObjects.Text[] = [];
  private readonly logTexts: Phaser.GameObjects.Text[] = [];
  private readonly traitSlots: TraitSlot[] = [];

  private metrics: Metrics = {
    width: 0,
    height: 0,
    margin: 8,
    gap: 4,
    wide: false,
    contentLeft: 8,
    contentWidth: 344,
    panelLeft: 2,
    panelTop: 2,
    panelWidth: 356,
    panelHeight: 636,
    bannerY: 8,
    bannerH: 18,
    statusY: 30,
    statusH: 32,
    plateTopY: 66,
    plateH: 14,
    boardTop: 82,
    boardLeft: 8,
    boardW: 344,
    boardH: 300,
    cell: 40,
    plateBottomY: 400,
    benchTop: 418,
    benchH: 40,
    benchLeft: 8,
    benchSlotW: 60,
    benchTotalW: 320,
    shopTop: 462,
    shopH: 48,
    actionTop: 514,
    actionH: 40,
    traitsY: 558,
    logY: 586,
  };

  private clockMs = 0;
  private noteMessage = "";
  private noteUntil = 0;
  private onlineVersion = -1;
  private onlineResultRound = 0;

  constructor(shell: GameShell, hooks: ClashTacticHooks) {
    super("clash-tactic");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new ClashTacticSession({
      onHud: () => this.updateHud(),
      onResult: (result) => this.showResult(result),
    });
  }

  /* -------------------------------- lifecycle ------------------------------ */

  create(): void {
    this.cameras.main.setBackgroundColor(COL.fieldDeep);
    this.backdrop = this.add
      .tileSprite(
        0,
        0,
        this.scale.width,
        this.scale.height,
        patternTexture(this, "clash-tactic-desk", COL.field, COL.fieldDeep, DITHER.check50, 4),
      )
      .setOrigin(0, 0);

    this.chromeG = this.add.graphics().setDepth(1);
    this.boardG = this.add.graphics().setDepth(1);
    this.benchG = this.add.graphics().setDepth(1);
    this.shopG = this.add.graphics().setDepth(1);
    this.actionG = this.add.graphics().setDepth(1);
    this.infoG = this.add.graphics().setDepth(1);

    this.bannerText = this.add
      .text(0, 0, "", pixelTextStyle(14, hex(COL.text), { bold: true }))
      .setOrigin(0, 0.5)
      .setDepth(2);
    this.statusText = this.add
      .text(0, 0, "", { ...pixelTextStyle(12, hex(COL.black)), lineSpacing: -3 })
      .setDepth(2);
    for (let index = 0; index < 2; index += 1) {
      this.plateTexts.push(
        this.add
          .text(0, 0, "", pixelTextStyle(12, hex(COL.white), { bold: true }))
          .setOrigin(0, 0.5)
          .setDepth(2),
      );
    }
    for (let index = 0; index < 5; index += 1) {
      this.traitTexts.push(
        this.add.text(0, 0, "", pixelTextStyle(12, hex(COL.muted))).setDepth(2),
      );
      this.traitSlots.push({ x: 0, y: 0, width: 0, color: COL.prop, active: false, on: false });
    }
    for (let index = 0; index < 2; index += 1) {
      this.logTexts.push(
        this.add.text(0, 0, "", pixelTextStyle(12, hex(COL.muted))).setDepth(2),
      );
    }

    this.buildBoard();
    this.buildBench();
    this.buildShop();
    this.buildActions();
    this.bindInput();
    this.layout();
    this.refresh();

    this.scale.on("resize", this.handleResize, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.handleResize, this);
      this.input.keyboard?.off("keydown", this.handleKey, this);
    });
  }

  update(_time: number, delta: number): void {
    this.clockMs += delta;
    if (this.noteUntil > 0 && this.clockMs > this.noteUntil) {
      this.noteUntil = 0;
      this.noteMessage = "";
      this.renderLog();
    }
    if (this.shell.isPaused() || this.shell.isDialogOpen()) {
      this.updateStatus();
      return;
    }
    this.pollPad();
    const changed = this.session.tick(delta / 1000);
    this.updateStatus();
    this.syncOnline();
    if (changed) this.refresh();
  }

  /** Redraws when the host publishes a new authoritative version. */
  private syncOnline(): void {
    const online = this.session.online;
    if (!online || online.version === this.onlineVersion) return;
    this.onlineVersion = online.version;
    this.refresh();
  }

  setPaused(paused: boolean): void {
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  restartLevel(): void {
    this.shell.hideDialog("result");
    this.session.restart();
    this.refresh();
  }

  /** Pause menu: wipes progress and starts the campaign over at level 1. */
  newGame(): void {
    if (this.session.onlineMode) return;
    this.shell.hideDialog("result");
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.session.newGame();
    this.refresh();
  }

  nextLevel(): void {
    this.shell.hideDialog("result");
    this.session.nextLevel();
    this.refresh();
  }

  prevLevel(): void {
    this.shell.hideDialog("result");
    this.session.prevLevel();
    this.refresh();
  }

  /** Loads an arbitrary stage for practice; progress and bests are never saved. */
  loadLevel(index: number): void {
    if (this.session.onlineMode) return;
    this.shell.hideDialog("result");
    this.session.cheatGoTo(index);
    this.refresh();
  }

  /** Level block for the shared cheat menu. */
  cheatLevels(): CheatLevelNav {
    const session = this.session;
    const online = session.onlineMode;
    return {
      level: session.levelIndex,
      max: 9999,
      hint: online
        ? "Cheats are disabled in online rooms."
        : `Levels 1-${LEVEL_TOTAL} campaign, ${LEVEL_TOTAL + 1}+ endless. Jumps are practice runs.`,
      disabled: online,
      select: (level) => this.loadLevel(level),
      next: () => this.loadLevel(session.levelIndex + 1),
      prev: () => this.loadLevel(session.levelIndex - 1),
    };
  }

  hint(): void {
    this.showNote(this.session.hint());
  }

  /* --------------------------------- layout -------------------------------- */

  private readonly handleResize = (): void => {
    this.layout();
    this.refresh();
  };

  private layout(): void {
    const width = this.scale.width;
    const height = this.scale.height;
    const margin = 8;
    const gap = 4;
    const contentWidth = Math.min(width - margin * 2, 760);
    const contentLeft = Math.round((width - contentWidth) / 2);
    const wide = contentWidth >= 620;

    const bannerH = 18;
    const statusH = 32;
    // Short canvases (phone portrait inside the shell) give the board more room
    // by folding the rival/player plates into the status line.
    const showPlates = height >= 500;
    const plateH = showPlates ? 14 : 0;
    const benchH = clamp(height * 0.065, wide ? 34 : 26, 44);
    const shopH = clamp(height * 0.08, wide ? 40 : 32, 56);
    const actionH = clamp(height * 0.065, wide ? 34 : 28, 44);
    const infoH = wide ? 42 : 58;

    const bannerY = margin;
    const statusY = bannerY + bannerH + gap;
    const plateTopY = statusY + statusH + gap;
    const boardTopMin = plateTopY + plateH + (showPlates ? 2 : 0);

    const infoY = height - margin - infoH;
    const logY = infoY + (wide ? 14 : 28);
    const actionTop = infoY - gap - actionH;
    const shopTop = actionTop - gap - shopH;
    const benchTop = shopTop - gap - benchH;
    const plateBottomY = showPlates ? benchTop - gap - plateH : benchTop - gap;
    const boardBottom = plateBottomY - 2;

    const boardAvail = boardBottom - boardTopMin;
    const cellW = (contentWidth - gap * (COLS - 1)) / COLS;
    const cellH = (boardAvail - gap * (ROWS - 1)) / ROWS;
    const cell = Math.max(10, Math.min(cellW, cellH, 72));
    const boardW = cell * COLS + gap * (COLS - 1);
    const boardH = cell * ROWS + gap * (ROWS - 1);
    const boardLeft = contentLeft + (contentWidth - boardW) / 2;
    const boardTop = boardTopMin + Math.max(0, (boardAvail - boardH) / 2);

    const benchSlotW = Math.min(88, (contentWidth - gap * (BENCH_MAX - 1)) / BENCH_MAX);
    const benchTotalW = benchSlotW * BENCH_MAX + gap * (BENCH_MAX - 1);
    const benchLeft = contentLeft + (contentWidth - benchTotalW) / 2;

    this.metrics = {
      width,
      height,
      margin,
      gap,
      wide,
      contentLeft,
      contentWidth,
      panelLeft: 2,
      panelTop: 2,
      panelWidth: width - 4,
      panelHeight: height - 4,
      bannerY,
      bannerH,
      statusY,
      statusH,
      plateTopY,
      plateH,
      boardTop,
      boardLeft,
      boardW,
      boardH,
      cell,
      plateBottomY,
      benchTop,
      benchH,
      benchLeft,
      benchSlotW,
      benchTotalW,
      shopTop,
      shopH,
      actionTop,
      actionH,
      traitsY: infoY,
      logY,
    };

    this.bannerText?.setPosition(contentLeft + 18, Math.round(bannerY + bannerH / 2));
    this.statusText?.setPosition(contentLeft + 4, statusY + 1);
    this.plateTexts[0]
      ?.setPosition(contentLeft + 5, Math.round(plateTopY + plateH / 2))
      .setVisible(plateH > 0);
    this.plateTexts[1]
      ?.setPosition(contentLeft + 5, Math.round(plateBottomY + plateH / 2))
      .setVisible(plateH > 0);
    this.backdrop?.setSize(width, height);

    this.layoutBoard();
    this.layoutBench();
    this.layoutShop();
    this.layoutActions();
    this.layoutInfo();
  }

  private layoutBoard(): void {
    const m = this.metrics;
    for (const node of this.cells) {
      const col = node.index % COLS;
      const row = Math.floor(node.index / COLS);
      const x = m.boardLeft + m.cell / 2 + col * (m.cell + m.gap);
      const y = m.boardTop + m.cell / 2 + row * (m.cell + m.gap);
      node.bg.setPosition(x, y).setSize(m.cell - 2, m.cell - 2);
      node.name.setPosition(Math.round(x), Math.round(y + m.cell / 2 - 7));
    }
  }

  private layoutBench(): void {
    const m = this.metrics;
    for (const node of this.benchNodes) {
      const x = m.benchLeft + m.benchSlotW / 2 + node.slot * (m.benchSlotW + m.gap);
      const y = m.benchTop + m.benchH / 2;
      node.bg.setPosition(x, y).setSize(m.benchSlotW - 2, m.benchH - 2);
      node.name.setPosition(Math.round(x), Math.round(m.benchTop + m.benchH - 6));
    }
  }

  private layoutShop(): void {
    const m = this.metrics;
    const cardW = (m.contentWidth - m.gap * (SHOP_SIZE - 1)) / SHOP_SIZE;
    for (const node of this.shopNodes) {
      const left = m.contentLeft + node.index * (cardW + m.gap);
      node.bg.setPosition(left + cardW / 2, m.shopTop + m.shopH / 2).setSize(cardW - 2, m.shopH - 2);
      node.name.setPosition(Math.round(left + 4), Math.round(m.shopTop + 4));
      node.meta.setPosition(Math.round(left + 4), Math.round(m.shopTop + 18));
      node.cost.setPosition(Math.round(left + cardW - 6), Math.round(m.shopTop + 4));
    }
  }

  private layoutActions(): void {
    const m = this.metrics;
    const actionW = (m.contentWidth - m.gap * 3) / 4;
    this.actionNodes.forEach((node, index) => {
      const left = Math.round(m.contentLeft + index * (actionW + m.gap));
      const w = Math.round(actionW) - 2;
      const h = Math.round(m.actionH) - 2;
      node.bg.setPosition(left + w / 2, m.actionTop + h / 2).setSize(w, h);
      node.label.setPosition(left + w / 2, m.actionTop + h / 2);
    });
  }

  private layoutInfo(): void {
    const m = this.metrics;
    const perRow = m.wide ? 5 : 3;
    let x = m.contentLeft + 9;
    let row = 0;
    let col = 0;
    for (let index = 0; index < this.traitTexts.length; index += 1) {
      const text = this.traitTexts[index];
      const slot = this.traitSlots[index];
      if (!text || !slot) continue;
      if (!text.visible) {
        slot.on = false;
        continue;
      }
      text.setPosition(x, m.traitsY + row * 14);
      const width = Math.max(28, text.text.length * 7);
      slot.x = x - 8;
      slot.y = m.traitsY + row * 14 + 3;
      slot.width = width;
      slot.on = true;
      col += 1;
      if (col >= perRow) {
        col = 0;
        row += 1;
        x = m.contentLeft + 9;
      } else {
        x += width + 14;
      }
    }
    this.logTexts[0]?.setPosition(m.contentLeft + 9, m.logY);
    this.logTexts[1]?.setPosition(m.contentLeft + 9, m.logY + 12);
  }

  /* -------------------------------- building ------------------------------- */

  private buildBoard(): void {
    for (let index = 0; index < COLS * ROWS; index += 1) {
      const bg = this.add
        .rectangle(0, 0, 10, 10, COL.fieldDeep)
        .setInteractive({ useHandCursor: true });
      bg.on("pointerdown", () => this.tapCell(index));
      const name = this.add
        .text(0, 0, "", pixelTextStyle(12, hex(COL.black), { bold: true }))
        .setOrigin(0.5, 1)
        .setDepth(2)
        .setVisible(false);
      this.cells.push({ index, bg, name });
    }
  }

  private buildBench(): void {
    for (let slot = 0; slot < BENCH_MAX; slot += 1) {
      const bg = this.add
        .rectangle(0, 0, 10, 10, COL.fieldDeep)
        .setInteractive({ useHandCursor: true });
      bg.on("pointerdown", () => this.tapBench(slot));
      const name = this.add
        .text(0, 0, "", pixelTextStyle(12, hex(COL.black), { bold: true }))
        .setOrigin(0.5, 1)
        .setDepth(2)
        .setVisible(false);
      this.benchNodes.push({ slot, bg, name });
    }
  }

  private buildShop(): void {
    for (let index = 0; index < SHOP_SIZE; index += 1) {
      const bg = this.add
        .rectangle(0, 0, 10, 10, COL.paper)
        .setInteractive({ useHandCursor: true });
      bg.on("pointerdown", () => this.tapShop(index));
      const name = this.add
        .text(0, 0, "", pixelTextStyle(12, hex(COL.black), { bold: true }))
        .setDepth(2);
      const meta = this.add.text(0, 0, "", pixelTextStyle(12, hex(COL.muted))).setDepth(2);
      const cost = this.add
        .text(0, 0, "", pixelTextStyle(12, hex(COL.black), { bold: true }))
        .setOrigin(1, 0)
        .setDepth(2);
      this.shopNodes.push({ index, bg, name, meta, cost });
    }
  }

  private buildActions(): void {
    const labels: Record<ActionId, string> = {
      reroll: "Reroll 1",
      sell: "Sell",
      deploy: "End Deploy",
      hint: "Hint",
    };
    for (const action of ["reroll", "sell", "deploy", "hint"] as const) {
      const bg = this.add
        .rectangle(0, 0, 10, 10, COL.paper)
        .setInteractive({ useHandCursor: true });
      bg.on("pointerdown", () => this.runAction(action));
      const label = this.add
        .text(0, 0, labels[action], pixelTextStyle(12, hex(COL.black), { bold: true }))
        .setOrigin(0.5)
        .setDepth(2);
      this.actionNodes.push({ action, bg, label, enabled: true });
    }
  }

  /* --------------------------------- input --------------------------------- */

  private bindInput(): void {
    this.input.keyboard?.on("keydown", this.handleKey, this);
  }

  private handleKey(event: KeyboardEvent): void {
    if (this.shell.isDialogOpen() || this.shell.isPaused()) return;
    let handled = true;
    if (event.code === "KeyR" && !event.ctrlKey && !event.metaKey) this.restartLevel();
    else if (event.code === "KeyN" && (event.ctrlKey || event.metaKey)) this.nextLevel();
    else if (event.code === "KeyH") this.hooks.onHelp();
    else if (event.code === "KeyC") this.hooks.onCheats();
    else if (event.code === "KeyI") this.hint();
    else if (event.code === "Space") this.session.endDeploy();
    else if (event.code === "KeyQ") this.reroll();
    else if (event.code === "KeyX") this.sell();
    else handled = false;
    if (handled) event.preventDefault();
  }

  private pollPad(): void {
    if (this.shell.consumePress(0, "reroll")) this.reroll();
    if (this.shell.consumePress(0, "sell")) this.sell();
    if (this.shell.consumePress(0, "deploy")) this.session.endDeploy();
    if (this.shell.consumePress(0, "hint")) this.hint();
  }

  private runAction(action: ActionId): void {
    if (action === "reroll") this.reroll();
    else if (action === "sell") this.sell();
    else if (action === "deploy") this.session.endDeploy();
    else this.hint();
  }

  private tapCell(index: number): void {
    const x = index % COLS;
    const y = Math.floor(index / COLS);
    const outcome = this.session.tapCell(x, y);
    if (outcome.message) this.showNote(outcome.message);
    this.refresh();
  }

  private tapBench(slot: number): void {
    const outcome = this.session.tapBench(slot);
    if (outcome.message) this.showNote(outcome.message);
    this.refresh();
  }

  private tapShop(index: number): void {
    const outcome = this.session.buyCard(index);
    if (outcome.message) this.showNote(outcome.message);
    this.refresh();
  }

  private reroll(): void {
    const outcome = this.session.rerollShop();
    if (outcome.message) this.showNote(outcome.message);
    this.refresh();
  }

  private sell(): void {
    const outcome = this.session.sellSelected();
    if (outcome.message) this.showNote(outcome.message);
    this.refresh();
  }

  /* ------------------------------- rendering ------------------------------- */

  private refresh(): void {
    this.renderChrome();
    this.renderBoard();
    this.renderBench();
    this.renderShop();
    this.renderTraits();
    this.renderActions();
    this.renderLog();
    this.updateBanner();
    this.updateStatus();
    this.updateHud();
    this.maybeShowOnlineResult();
  }

  private selectedUid(): string | null {
    return this.session.selected?.uid ?? null;
  }

  /* --------------------------------- chrome -------------------------------- */

  private renderChrome(): void {
    const g = this.chromeG;
    if (!g) return;
    g.clear();
    const m = this.metrics;
    if (m.panelWidth <= 0) return;

    // The OS 9x table window on a dithered desktop.
    bevelRect(g, m.panelLeft, m.panelTop, m.panelWidth, m.panelHeight, {
      fill: COL.surfaceDeep,
      light: COL.white,
      dark: COL.muted,
      thickness: 2,
    });

    // Turn / phase banner: a navy title bar with a shape mark.
    bevelRect(g, m.contentLeft, m.bannerY, m.contentWidth, m.bannerH, {
      fill: COL.navy,
      light: COL.cyan,
      dark: COL.black,
      thickness: 2,
    });
    this.drawPhaseMark(g, m.contentLeft + 7, Math.round(m.bannerY + m.bannerH / 2));

    // Status well: two text lines and the segmented elixir rail.
    wellRect(g, m.contentLeft, m.statusY, m.contentWidth, m.statusH, COL.paper, {
      thickness: 1,
      light: COL.silverLight,
      dark: COL.muted,
    });
    const coinX = m.contentLeft + m.contentWidth - 104;
    const coinY = m.statusY + 6;
    pixelEllipseOutline(g, coinX, coinY, 4, 4, COL.accent, 1);
    pixelRect(g, coinX - 1, coinY - 1, 2, 2, COL.accent);
    const pipX = coinX + 8;
    const pipW = 92;
    wellRect(g, pipX, coinY - 3, pipW, 7, COL.deepGray, {
      thickness: 1,
      light: COL.muted,
      dark: COL.black,
    });
    const lit = Math.min(10, Math.floor(this.session.elixir));
    const seg = Math.max(2, Math.floor((pipW - 2 - 9) / 10));
    for (let index = 0; index < 10; index += 1) {
      pixelRect(
        g,
        pipX + 1 + index * (seg + 1),
        coinY - 2,
        seg,
        5,
        index < lit ? COL.accent : COL.fieldDeep,
      );
    }

    if (m.plateH > 0) {
      this.drawPlate(g, m.plateTopY, false);
      this.drawPlate(g, m.plateBottomY, true);
    }

    // Groove above the ledger.
    pixelRect(g, m.contentLeft, m.logY - 4, m.contentWidth, 1, COL.muted);
    pixelRect(g, m.contentLeft, m.logY - 3, m.contentWidth, 1, COL.white);
  }

  private drawPhaseMark(g: Phaser.GameObjects.Graphics, x: number, cy: number): void {
    const phase = this.session.phase;
    if (phase === "deploy") {
      pixelRect(g, x, cy - 3, 6, 6, COL.accent);
      return;
    }
    if (phase === "battle") {
      fillPolygon(
        g,
        [
          [x + 3, cy - 4],
          [x + 7, cy],
          [x + 3, cy + 4],
          [x - 1, cy],
        ],
        COL.accent,
      );
      return;
    }
    if (phase === "won") {
      pixelRect(g, x, cy - 1, 7, 2, COL.reward);
      pixelRect(g, x + 3, cy - 4, 2, 7, COL.reward);
      return;
    }
    pixelLine(g, x, cy - 3, x + 6, cy + 3, COL.danger, 2);
    pixelLine(g, x + 6, cy - 3, x, cy + 3, COL.danger, 2);
  }

  private drawPlate(g: Phaser.GameObjects.Graphics, y: number, player: boolean): void {
    const m = this.metrics;
    const session = this.session;
    const plateH = m.plateH;
    bevelRect(g, m.contentLeft, y, m.contentWidth, plateH, {
      fill: player ? COL.fieldDeep : COL.deepMaroon,
      light: player ? COL.accent : COL.rival,
      dark: COL.black,
      thickness: 1,
    });

    const max = player ? session.playerHpMax : session.enemyHpMax;
    const hp = player ? session.playerHp : session.enemyHp;
    const frac = max > 0 ? clamp(hp / max, 0, 1) : 0;
    const barW = Math.min(72, Math.max(28, Math.round(m.contentWidth * 0.22)));
    const barX = m.contentLeft + m.contentWidth - barW - 12;
    const barY = y + Math.round(plateH / 2) - 2;
    wellRect(g, barX, barY, barW, 5, COL.black, {
      thickness: 1,
      light: COL.prop,
      dark: COL.deepGray,
    });
    const segments = 8;
    const segW = Math.floor((barW - 2) / segments);
    const lit = Math.round(frac * segments);
    for (let index = 0; index < segments; index += 1) {
      if (index >= lit) continue;
      pixelRect(
        g,
        barX + 1 + index * segW,
        barY + 1,
        Math.max(1, segW - 1),
        3,
        player ? COL.reward : COL.danger,
      );
    }

    const markX = m.contentLeft + m.contentWidth - 6;
    const markY = y + Math.round(plateH / 2);
    if (player) {
      pixelRect(g, markX - 2, markY - 2, 5, 5, COL.accent);
    } else {
      fillPolygon(
        g,
        [
          [markX, markY - 3],
          [markX + 3, markY],
          [markX, markY + 3],
          [markX - 3, markY],
        ],
        COL.rival,
      );
    }
  }

  /* --------------------------------- board --------------------------------- */

  private renderBoard(): void {
    const g = this.boardG;
    if (!g) return;
    g.clear();
    const m = this.metrics;
    const session = this.session;
    const selected = this.selectedUid();
    if (m.boardW <= 0 || m.boardH <= 0) return;

    bevelRect(g, m.boardLeft - 4, m.boardTop - 4, m.boardW + 8, m.boardH + 8, {
      fill: COL.surfaceDeep,
      light: COL.white,
      dark: COL.muted,
      thickness: 2,
    });

    const enemyH = m.cell * ENEMY_ROWS + m.gap * (ENEMY_ROWS - 1);
    const playerTop = m.boardTop + enemyH + m.gap;
    const playerH = m.boardH - enemyH - m.gap;
    pixelRect(g, m.boardLeft, m.boardTop, m.boardW, enemyH, COL.deepMaroon);
    pixelRect(g, m.boardLeft, playerTop, m.boardW, playerH, COL.fieldDeep);
    bevelRect(g, m.boardLeft, m.boardTop, m.boardW, m.boardH, {
      raised: false,
      light: COL.white,
      dark: COL.black,
      thickness: 1,
    });

    // Dithered edge bands read as felt under glass, not as a gradient.
    ditherFill(g, m.boardLeft + 1, m.boardTop + 1, m.boardW - 2, 5, COL.deepMaroon, COL.rival, DITHER.check50, 2);
    ditherFill(
      g,
      m.boardLeft + 1,
      m.boardTop + m.boardH - 6,
      m.boardW - 2,
      5,
      COL.fieldDeep,
      COL.field,
      DITHER.check50,
      2,
    );

    // Front line between the rival half and the player half.
    const lineY = m.boardTop + enemyH + 1;
    ditherPolygon(
      g,
      [
        [m.boardLeft, lineY],
        [m.boardLeft + m.boardW, lineY],
        [m.boardLeft + m.boardW, lineY + 3],
        [m.boardLeft, lineY + 3],
      ],
      COL.accent,
      { rowStep: 2, period: 8, duty: 4 },
    );

    for (const node of this.cells) {
      const col = node.index % COLS;
      const row = Math.floor(node.index / COLS);
      const x = m.boardLeft + m.cell / 2 + col * (m.cell + m.gap);
      const y = m.boardTop + m.cell / 2 + row * (m.cell + m.gap);
      const left = Math.round(x - m.cell / 2);
      const top = Math.round(y - m.cell / 2);
      const size = Math.round(m.cell);
      const enemyRow = row < ENEMY_ROWS;
      const base = enemyRow ? COL.deepMaroon : COL.fieldDeep;
      const entry = enemyRow
        ? session.enemy.board.find((cell) => cell.x === col && cell.y === row)
        : session.player.board.find((cell) => cell.x === col && cell.y === row);
      const isSelected = Boolean(entry && selected && entry.unit.uid === selected);

      node.bg.setFillStyle(base);
      bevelRect(g, left, top, size, size, {
        raised: false,
        light: enemyRow ? COL.rival : COL.field,
        dark: COL.black,
        thickness: 1,
      });
      if (isSelected) {
        ditherFill(g, left + 1, top + 1, size - 2, size - 2, base, COL.accent, DITHER.check25, 2);
        bevelRect(g, left + 1, top + 1, size - 2, size - 2, {
          raised: false,
          light: COL.accent,
          dark: COL.accent,
          thickness: 2,
        });
      }
      node.name
        .setVisible(Boolean(entry) && m.cell >= 30)
        .setText(entry ? unitTag(unitDef(entry.unit.defId).name, size - 6) : "");
      if (entry) this.drawUnitCard(g, left + 3, top + 3, size - 6, size - 6, entry.unit, enemyRow);
    }
  }

  private drawUnitCard(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    w: number,
    h: number,
    unit: Unit,
    enemy: boolean,
  ): void {
    if (w < 8 || h < 8) return;
    const def = unitDef(unit.defId);
    const clan = def.traits[0] ?? "knight";
    const color = TRAIT_COLORS[clan];

    bevelRect(g, x, y, w, h, {
      fill: COL.paper,
      light: COL.white,
      dark: COL.surfaceDeep,
      thickness: 1,
    });
    pixelRect(g, x + 1, y + 1, w - 2, 2, color);

    const cx = x + Math.floor(w / 2);
    if (h >= 20) {
      const scale = h >= 30 && w >= 20 ? 2 : 1;
      const stampH = 7 * scale;
      const stampY = y + 4 + Math.floor((h - 10 - stampH) / 2) + Math.floor(stampH / 2);
      pixelEllipse(g, cx, stampY + Math.floor(stampH / 2), Math.max(2, Math.floor(w / 3)), 1, COL.deepGray);
      stampSprite(g, CLAN_ART[clan], { W: COL.white, X: color, K: COL.black }, cx, stampY, scale);
    } else {
      // Too small for a stamp: a clan chip still tells the units apart.
      pixelRect(g, cx - 2, y + 5, 4, 4, color);
    }

    // Faction mark: square for the player, diamond for the rival.
    const markY = y + 6;
    if (enemy) {
      fillPolygon(
        g,
        [
          [x + 4, markY - 2],
          [x + 7, markY],
          [x + 4, markY + 2],
          [x + 1, markY],
        ],
        COL.rival,
      );
    } else {
      pixelRect(g, x + 2, markY - 1, 4, 3, COL.accent);
    }

    for (let pip = 0; pip < unit.level; pip += 1) {
      pixelRect(g, x + w - 3 - pip * 3, y + 4, 2, 2, COL.accent);
    }

    pixelRect(g, x + 1, y + h - 3, w - 2, 2, enemy ? COL.rival : COL.accent);
  }

  /* --------------------------------- bench --------------------------------- */

  private renderBench(): void {
    const g = this.benchG;
    if (!g) return;
    g.clear();
    const m = this.metrics;
    const selected = this.selectedUid();

    bevelRect(g, m.benchLeft - 4, m.benchTop - 2, m.benchTotalW + 8, m.benchH + 4, {
      fill: COL.surfaceDeep,
      light: COL.white,
      dark: COL.muted,
      thickness: 2,
    });

    for (const node of this.benchNodes) {
      const entry = this.session.player.bench.find((cell) => cell.slot === node.slot);
      const isSelected = Boolean(entry && selected && entry.unit.uid === selected);
      const left = Math.round(m.benchLeft + node.slot * (m.benchSlotW + m.gap));
      const top = m.benchTop;
      const w = Math.round(m.benchSlotW) - 2;
      const h = Math.round(m.benchH) - 2;
      node.bg.setFillStyle(COL.fieldDeep);
      bevelRect(g, left, top, w, h, {
        raised: false,
        light: isSelected ? COL.accent : COL.silverLight,
        dark: COL.black,
        thickness: 1,
      });
      if (isSelected) {
        ditherFill(g, left + 1, top + 1, w - 2, h - 2, COL.fieldDeep, COL.accent, DITHER.check25, 2);
      }
      node.name
        .setVisible(Boolean(entry) && m.benchH >= 30)
        .setText(entry ? unitTag(unitDef(entry.unit.defId).name, w - 4) : "");
      if (entry) this.drawUnitCard(g, left + 3, top + 2, w - 6, h - 4, entry.unit, false);
    }
  }

  /* --------------------------------- shop ---------------------------------- */

  private renderShop(): void {
    const g = this.shopG;
    if (!g) return;
    g.clear();
    const m = this.metrics;
    const session = this.session;
    const deploy = session.phase === "deploy";
    const cardW = (m.contentWidth - m.gap * (SHOP_SIZE - 1)) / SHOP_SIZE;

    bevelRect(g, m.contentLeft - 2, m.shopTop - 2, m.contentWidth + 4, m.shopH + 4, {
      fill: COL.surfaceDeep,
      light: COL.white,
      dark: COL.muted,
      thickness: 2,
    });

    for (const node of this.shopNodes) {
      const defId = session.player.shop[node.index] ?? null;
      const def = defId ? unitDef(defId) : null;
      const affordable = Boolean(def && session.elixir >= def.cost);
      const active = deploy && def !== null;
      const left = Math.round(m.contentLeft + node.index * (cardW + m.gap));
      const top = m.shopTop;
      const w = Math.round(cardW) - 2;
      const h = Math.round(m.shopH) - 2;
      const fill = active ? (affordable ? COL.paper : COL.silverLight) : COL.silverLight;

      node.bg.setFillStyle(fill);
      hardShadow(g, left, top, w, h, 2, COL.black);
      bevelRect(g, left, top, w, h, {
        raised: true,
        light: COL.white,
        dark: active ? COL.surfaceDeep : COL.muted,
        thickness: 1,
      });
      if (def) {
        pixelRect(g, left + 1, top + 1, w - 2, 2, TRAIT_COLORS[def.traits[0] ?? "knight"]);
        if (!active || !affordable) {
          ditherFill(g, left + 1, top + 3, w - 2, h - 4, fill, COL.prop, DITHER.check25, 2);
        }
        for (let pip = 0; pip < Math.min(def.cost, 5); pip += 1) {
          pixelRect(g, left + w - 4 - pip * 5, top + h - 5, 3, 3, affordable ? COL.accent : COL.muted);
        }
      } else {
        ditherFill(g, left + 1, top + 1, w - 2, h - 2, COL.silverLight, COL.prop, DITHER.check25, 2);
      }

      node.name.setText(def ? def.name : "Sold");
      node.name.setColor(hex(active && affordable ? COL.black : COL.muted));
      node.meta
        .setText(def ? `${def.hp}hp ${def.dmg}dmg` : "")
        .setVisible(Boolean(def) && m.shopH >= 36);
      node.cost.setText(def ? String(def.cost) : "-").setColor(hex(affordable ? COL.black : COL.muted));
    }
  }

  /* -------------------------------- ledger --------------------------------- */

  private renderTraits(): void {
    const g = this.infoG;
    if (!g) return;
    g.clear();
    const bonuses = traitBonuses(this.session.player);
    let shown = 0;
    for (const traitId of TRAIT_IDS) {
      const info = bonuses[traitId];
      const text = this.traitTexts[shown];
      const slot = this.traitSlots[shown];
      if (!text || !slot) continue;
      if (info.n <= 0) {
        text.setVisible(false);
        slot.on = false;
        continue;
      }
      const next = info.thresholds.find((threshold) => info.n < threshold.n);
      text
        .setVisible(true)
        .setText(`${info.label} ${info.n}/${next ? next.n : "max"}`)
        .setColor(hex(COL.black));
      slot.color = TRAIT_COLORS[traitId];
      slot.active = info.tier > 0;
      shown += 1;
    }
    for (let index = shown; index < this.traitTexts.length; index += 1) {
      this.traitTexts[index]?.setVisible(false);
      const slot = this.traitSlots[index];
      if (slot) slot.on = false;
    }
    this.layoutInfo();
    for (const slot of this.traitSlots) {
      if (!slot.on) continue;
      pixelRect(g, slot.x, slot.y, 4, 4, slot.color);
      if (slot.active) pixelRect(g, slot.x + 4, slot.y + 3, slot.width, 1, COL.accent);
    }
  }

  private renderActions(): void {
    const g = this.actionG;
    if (!g) return;
    g.clear();
    const m = this.metrics;
    const session = this.session;
    const deploy = session.phase === "deploy";
    const canAct = deploy && !session.onlineReady;
    const actionW = (m.contentWidth - m.gap * 3) / 4;

    this.actionNodes.forEach((node, index) => {
      let enabled = false;
      if (node.action === "reroll") enabled = canAct && session.elixir >= 1;
      else if (node.action === "sell") enabled = canAct && Boolean(session.selectedUnit());
      else if (node.action === "deploy") enabled = canAct;
      else enabled = true;
      node.enabled = enabled;

      const left = Math.round(m.contentLeft + index * (actionW + m.gap));
      const w = Math.round(actionW) - 2;
      const h = Math.round(m.actionH) - 2;
      const primary = node.action === "deploy";
      node.bg.setFillStyle(primary && enabled ? COL.accent : enabled ? COL.paper : COL.deepGray);
      bevelRect(g, left, m.actionTop, w, h, {
        raised: true,
        light: enabled ? COL.white : COL.muted,
        dark: enabled ? (primary ? COL.brown : COL.surfaceDeep) : COL.black,
        thickness: 2,
      });
      node.label.setColor(hex(enabled ? COL.black : COL.silverLight));
      if (node.action === "deploy") node.label.setText(session.onlineMode ? "Ready" : "End Deploy");
    });
  }

  private renderLog(): void {
    const note = this.noteUntil > this.clockMs ? this.noteMessage : "";
    this.logTexts[0]?.setText(this.session.log[0] ?? "").setColor(hex(COL.muted));
    this.logTexts[1]
      ?.setText(note || this.session.log[1] || "")
      .setColor(hex(note ? COL.black : COL.muted));
  }

  /* --------------------------------- texts --------------------------------- */

  private updateBanner(): void {
    if (!this.bannerText) return;
    if (this.session.onlineMode) {
      this.bannerText
        .setText(`Room ${this.session.online?.code ?? ""} · Round ${this.session.round}`)
        .setColor(hex(COL.text));
      return;
    }
    const level = this.session.level;
    this.bannerText
      .setText(`${this.session.label}: ${level.name}${level.endless ? " · ENDLESS" : ""}`)
      .setColor(hex(level.endless ? COL.accent : COL.text));
  }

  private updateStatus(): void {
    if (!this.statusText) return;
    const session = this.session;
    const timer = Math.ceil(session.timer);
    const phase =
      session.phase === "deploy"
        ? `Deploy ${timer}s`
        : session.phase === "battle"
          ? `Battle ${timer}s`
          : session.phaseLabel;
    const rival = session.onlineMode ? "Rival" : "Enemy";
    const line1 = `${phase} · Round ${session.round}/${session.maxRounds}`;
    const line2 = session.onlineMode
      ? `Seat ${session.onlineSeat + 1} · ${session.onlineStandings}`
      : `You ${session.playerHp}/${session.playerHpMax} · ${rival} ${session.enemyHp}/${session.enemyHpMax} · Cap ${countBoardUnits(session.player)}/${session.cap}`;
    this.statusText.setText(`${line1}\n${line2}`);
    this.plateTexts[0]?.setText(`${rival.toUpperCase()} ${session.enemyHp}/${session.enemyHpMax}`);
    this.plateTexts[1]?.setText(
      `YOU ${session.playerHp}/${session.playerHpMax} · CAP ${countBoardUnits(session.player)}/${session.cap}`,
    );
  }

  private updateHud(): void {
    const session = this.session;
    if (session.onlineMode) {
      this.shell.setChip("turn", `Room ${session.online?.code ?? ""}`);
      this.shell.setChip("gold", String(session.elixir));
      this.shell.setChip("score", String(session.playerHp));
      this.shell.setChip("best", `R${session.round}`);
      this.shell.setChip("cap", `${countBoardUnits(session.player)}/${session.cap}`);
      this.shell.setChip("phase", session.onlineReady ? "Ready" : session.phaseLabel);
      this.shell.setActiveSeat(session.onlineSeat as 0 | 1 | 2 | 3);
      return;
    }
    this.shell.setChip("turn", `${session.label} R${session.round}`);
    this.shell.setChip("gold", String(session.elixir));
    this.shell.setChip("score", String(session.playerHp));
    this.shell.setChip("best", String(session.unlocked));
    this.shell.setChip("cap", `${countBoardUnits(session.player)}/${session.cap}`);
    this.shell.setChip("phase", session.phaseLabel);
  }

  private showNote(message: string): void {
    this.noteMessage = message;
    this.noteUntil = this.clockMs + 1800;
    this.renderLog();
  }

  /* --------------------------------- result -------------------------------- */

  private maybeShowOnlineResult(): void {
    const session = this.session;
    const online = session.online;
    if (!online || !online.state.over) return;
    if (this.onlineResultRound === online.state.round) return;
    this.onlineResultRound = online.state.round;
    const winner = online.state.winner;
    const title = winner === null ? "Draw" : winner === online.seat ? "You win!" : "You lose";
    this.shell.showDialog("result", {
      title,
      body: `Room ${online.code}. ${session.onlineStandings}.`,
      actions: [
        {
          label: "Rematch",
          variant: "primary",
          onClick: () => this.restartLevel(),
        },
        { label: "Close" },
      ],
    });
  }

  private showResult(result: ClashResult): void {
    const body = h(
      "div",
      {},
      h("p", {
        text: `${result.win ? "Stage cleared" : "Stage failed"} on ${this.session.levelLabel(result.level)}: ${result.name}`,
      }),
      h("p", {
        text: `Rounds ${result.rounds}/${result.maxRounds} · Your HP ${result.playerHp}/${result.playerHpMax} · Enemy HP ${result.enemyHp}/${result.enemyHpMax}`,
      }),
      h("p", {
        text: `Score ${result.score} · Best stage ${result.best} · Cleared ${this.session.cleared}`,
      }),
    );
    const actions: DialogAction[] = [];
    if (result.win) {
      actions.push({ label: "Next Stage", variant: "primary", onClick: () => this.nextLevel() });
    } else {
      actions.push({ label: "Retry", variant: "primary", onClick: () => this.restartLevel() });
    }
    actions.push({ label: "Replay", onClick: () => this.restartLevel() });
    actions.push({ label: "Previous", onClick: () => this.prevLevel() });
    this.shell.showDialog("result", {
      title: result.win ? "Stage Cleared" : "Stage Failed",
      body,
      actions,
    });
  }
}
