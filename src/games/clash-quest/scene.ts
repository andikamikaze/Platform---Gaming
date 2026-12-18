/*
 * Phaser view for Clash Quest: the 5x4 merge board, the army/enemy arena,
 * the campaign map and the deploy/battle controls. The screen is drawn as an
 * expedition war table through the shared pixel kit; all rules live in
 * logic.ts/session.ts and this file only draws and routes input.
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
  fillPolygon,
  hardShadow,
  hex,
  patternTexture,
  pixelLine,
  pixelRect,
  pixelTextStyle,
  snapToPalette,
  stampSprite,
  wellRect,
} from "../../engine/pixel";
import type { DialogAction } from "../../shell/GameShell";
import type { GameShell } from "../../shell/GameShell";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import {
  COLS,
  GRID_SIZE,
  ROWS,
  TROOPS,
  type BattleUnit,
  type TroopCard,
  type TroopType,
  cardsToUnits,
  comboMultiplier,
  wavesToUnits,
} from "./logic";
import { CAMPAIGN_LEVELS, MAX_PREDEFINED, WORLDS } from "./levels";
import { type CheatAction, ClashQuestSession, type ClashResult } from "./session";

export interface ClashQuestHooks {
  onHelp: () => void;
  onCheats: () => void;
}

const C = cartridge("clash-quest");
const DESK_KEY = "clash-quest-desk";
const MAX_CHIPS = 72;
const CELL_GAP = 6;
const CHIP_GAP = 4;

/** Cartridge identity plus the OS 9x chrome the war table is built from. */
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
  gray: VGA.gray,
  navy: VGA.navy,
  cyan: VGA.cyan,
  lime: VGA.lime,
  magenta: VGA.magenta,
  olive: VGA.olive,
  muted: MIX.inkMuted,
  silverLight: MIX.silverLight,
  deepGray: MIX.deepGray,
  deepNavy: MIX.deepNavy,
  deepPurple: MIX.deepPurple,
  night: MIX.night,
  brown: MIX.brown,
  brownLight: MIX.brownLight,
  deepMaroon: MIX.deepMaroon,
} as const;

type ActionId = "recruit" | "battle" | "map" | "hint";

/* ------------------------------- unit stamps ------------------------------ */

const TROOP_ART: Record<TroopType, readonly string[]> = {
  barbarian: [
    ".W...W.",
    "WW.W.WW",
    ".WXXXW.",
    "..XXX..",
    ".XXXXX.",
    "..XXX..",
    ".X.X.X.",
  ],
  archer: [
    "..WWW..",
    ".W...W.",
    "W..X..W",
    "W..X..W",
    "W..X..W",
    ".W...W.",
    "..WWW..",
  ],
  giant: [
    ".WWWWW.",
    "WWXXXWW",
    "WXXXXXW",
    "WXXXXXW",
    "WXXXXXW",
    "WWXXXWW",
    ".WW.WW.",
  ],
  wizard: [
    "...W...",
    "..WWW..",
    "W.WXW.W",
    ".WXXXW.",
    "W.WXW.W",
    "..WWW..",
    "...W...",
  ],
};

const ENEMY_GRUNT = [
  "..WW..",
  ".WXXW.",
  "WXXXXW",
  "WXXXXW",
  ".WXXW.",
  "..WW..",
] as const;

const ENEMY_ELITE = [
  "...W...",
  "..WWW..",
  ".WWXWW.",
  "WWXXXWW",
  "WWXXXWW",
] as const;

const ENEMY_BOSS = [
  "W..W..W",
  "WW.W.WW",
  "WWWWWWW",
  "WXXWXXW",
  "WWWWWWW",
] as const;

const CROWN_ART = [
  "W..W..W",
  "WW.W.WW",
  "WWWWWWW",
  "WXXWXXW",
  "WWWWWWW",
] as const;

/* -------------------------------- helpers -------------------------------- */

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function isCard(card: TroopCard | null): card is TroopCard {
  return card !== null;
}

function channel(value: number): number {
  const c = value / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

function luminance(color: number): number {
  return (
    0.2126 * channel((color >> 16) & 0xff) +
    0.7152 * channel((color >> 8) & 0xff) +
    0.0722 * channel(color & 0xff)
  );
}

/** Black or white ink, whichever keeps contrast on a filled pixel surface. */
function readable(fill: number): number {
  return luminance(fill) > 0.18 ? VGA.black : VGA.white;
}

function frameRect(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  width: number,
  height: number,
  thickness: number,
  color: number,
): void {
  pixelRect(g, x, y, width, thickness, color);
  pixelRect(g, x, y + height - thickness, width, thickness, color);
  pixelRect(g, x, y, thickness, height, color);
  pixelRect(g, x + width - thickness, y, thickness, height, color);
}

/** Corner ticks: the keyboard cursor, drawn without a full frame. */
function cornerTicks(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  width: number,
  height: number,
  length: number,
  thickness: number,
  color: number,
): void {
  pixelRect(g, x, y, length, thickness, color);
  pixelRect(g, x, y, thickness, length, color);
  pixelRect(g, x + width - length, y, length, thickness, color);
  pixelRect(g, x + width - thickness, y, thickness, length, color);
  pixelRect(g, x, y + height - thickness, length, thickness, color);
  pixelRect(g, x, y + height - length, thickness, length, color);
  pixelRect(g, x + width - length, y + height - thickness, length, thickness, color);
  pixelRect(g, x + width - thickness, y + height - length, thickness, length, color);
}

/* ------------------------------ node records ------------------------------ */

interface CellNode {
  index: number;
  name: Phaser.GameObjects.Text;
  tier: Phaser.GameObjects.Text;
}

interface ChipNode {
  label: Phaser.GameObjects.Text;
}

interface ActionNode {
  action: ActionId;
  label: Phaser.GameObjects.Text;
  enabled: boolean;
}

interface Metrics {
  width: number;
  height: number;
  margin: number;
  bannerY: number;
  statusY: number;
  statusH: number;
  arenaTop: number;
  arenaWellTop: number;
  arenaH: number;
  arenaLeft: number;
  arenaRight: number;
  arenaSideW: number;
  chip: number;
  chipCols: number;
  boardFirstX: number;
  boardFirstY: number;
  cell: number;
  gap: number;
  noteY: number;
  noteH: number;
  actionY: number;
  actionH: number;
  actionW: number;
  mapTop: number;
  mapCell: number;
  mapRowGap: number;
  mapLeft: number;
}

export class ClashQuestScene extends Phaser.Scene {
  readonly session: ClashQuestSession;

  private readonly shell: GameShell;
  private readonly hooks: ClashQuestHooks;

  private backdrop: Phaser.GameObjects.TileSprite | null = null;
  private headerG: Phaser.GameObjects.Graphics | null = null;
  private noteG: Phaser.GameObjects.Graphics | null = null;
  private boardG: Phaser.GameObjects.Graphics | null = null;
  private arenaFrameG: Phaser.GameObjects.Graphics | null = null;
  private chipsG: Phaser.GameObjects.Graphics | null = null;
  private actionsG: Phaser.GameObjects.Graphics | null = null;
  private mapG: Phaser.GameObjects.Graphics | null = null;

  private bannerText: Phaser.GameObjects.Text | null = null;
  private statusText: Phaser.GameObjects.Text | null = null;
  private noteText: Phaser.GameObjects.Text | null = null;
  private playerTitle: Phaser.GameObjects.Text | null = null;
  private enemyTitle: Phaser.GameObjects.Text | null = null;
  private overflowPlayer: Phaser.GameObjects.Text | null = null;
  private overflowEnemy: Phaser.GameObjects.Text | null = null;

  private boardLayer: Phaser.GameObjects.Container | null = null;
  private arenaLayer: Phaser.GameObjects.Container | null = null;
  private mapLayer: Phaser.GameObjects.Container | null = null;
  private actionLayer: Phaser.GameObjects.Container | null = null;

  private readonly cells: CellNode[] = [];
  private readonly playerChips: ChipNode[] = [];
  private readonly enemyChips: ChipNode[] = [];
  private readonly actionNodes: ActionNode[] = [];
  private readonly flashUntil = new Map<number, number>();

  private metrics: Metrics = {
    width: 0,
    height: 0,
    margin: 8,
    bannerY: 16,
    statusY: 42,
    statusH: 18,
    arenaTop: 72,
    arenaWellTop: 84,
    arenaH: 140,
    arenaLeft: 12,
    arenaRight: 300,
    arenaSideW: 140,
    chip: 28,
    chipCols: 4,
    boardFirstX: 0,
    boardFirstY: 0,
    cell: 60,
    gap: CELL_GAP,
    noteY: 0,
    noteH: 18,
    actionY: 0,
    actionH: 32,
    actionW: 80,
    mapTop: 74,
    mapCell: 28,
    mapRowGap: 4,
    mapLeft: 42,
  };

  private cursor = 0;
  private keyboardActive = false;
  private noteUntil = 0;
  private clockMs = 0;
  private onlineVersion = -1;

  constructor(shell: GameShell, hooks: ClashQuestHooks) {
    super("clash-quest");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new ClashQuestSession({
      onHud: () => this.updateHud(),
      onResult: (result) => this.showResult(result),
      onFloat: (message) => this.showNote(message),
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
        patternTexture(this, DESK_KEY, COL.field, COL.fieldDeep, DITHER.check50, 2),
      )
      .setOrigin(0, 0);

    this.headerG = this.add.graphics();
    this.noteG = this.add.graphics();

    this.bannerText = this.add.text(
      0,
      0,
      "",
      pixelTextStyle(16, hex(COL.ink), { family: "display" }),
    );
    this.statusText = this.add.text(0, 0, "", pixelTextStyle(12, hex(COL.silverLight)));
    this.noteText = this.add
      .text(0, 0, "", {
        ...pixelTextStyle(12, hex(COL.silverLight)),
        align: "center",
        wordWrap: { width: Math.max(120, this.scale.width - 24) },
      })
      .setOrigin(0.5, 1);
    this.playerTitle = this.add.text(
      0,
      0,
      "YOUR ARMY",
      pixelTextStyle(12, hex(COL.accent), { bold: true }),
    );
    this.enemyTitle = this.add.text(0, 0, "ENEMIES", pixelTextStyle(12, hex(COL.rival), { bold: true }));
    this.overflowPlayer = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(COL.silverLight)))
      .setOrigin(0, 0.5);
    this.overflowEnemy = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(COL.silverLight)))
      .setOrigin(0, 0.5);

    this.boardLayer = this.add.container(0, 0);
    this.arenaLayer = this.add.container(0, 0);
    this.mapLayer = this.add.container(0, 0);
    this.actionLayer = this.add.container(0, 0);

    this.boardG = this.add.graphics();
    this.boardLayer.add(this.boardG);
    this.arenaFrameG = this.add.graphics();
    this.chipsG = this.add.graphics();
    this.arenaLayer.add([
      this.arenaFrameG,
      this.chipsG,
      this.playerTitle,
      this.enemyTitle,
      this.overflowPlayer,
      this.overflowEnemy,
    ]);
    this.mapG = this.add.graphics();
    this.actionsG = this.add.graphics();
    this.actionLayer.add(this.actionsG);

    this.buildBoard();
    this.buildActions();
    this.bindInput();
    this.layout();
    this.refresh();
    this.updateHud();

    this.scale.on("resize", this.handleResize, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.handleResize, this);
      this.input.off("pointerdown", this.handlePointerDown, this);
      this.input.keyboard?.off("keydown", this.handleKey, this);
    });

    if (!this.session.tutorialSeen && !this.session.onlineMode) {
      this.session.markTutorialSeen();
      this.time.delayedCall(250, () => this.hooks.onHelp());
    }
  }

  update(_time: number, delta: number): void {
    this.clockMs += delta;
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    this.pollPad();
    this.tickFlashes();
    if (this.session.onlineMode) {
      this.session.tickOnline(delta);
      const version = this.session.onlineVersion;
      if (version !== this.onlineVersion) {
        this.onlineVersion = version;
        this.refreshPlay();
      }
    } else if (this.session.screen === "play" && this.session.phase === "battle") {
      if (this.session.tick(delta / 1000)) {
        this.renderArena();
        this.updateBanner();
      }
    }
    if (this.noteUntil > 0 && this.clockMs > this.noteUntil) {
      this.noteUntil = 0;
      this.updateNote();
    }
  }

  setPaused(paused: boolean): void {
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  restartLevel(): void {
    if (this.session.onlineMode) {
      this.session.restart();
      return;
    }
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

  /** Loads an arbitrary level for practice; progress and bests are never saved. */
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
      hint: online
        ? "Cheats are disabled in online rooms."
        : `Levels 1-${CAMPAIGN_LEVELS} campaign, 101+ endless. Jumps are practice runs.`,
      disabled: online,
      select: (level) => this.loadLevel(level),
      next: () => this.loadLevel(session.levelIndex + 1),
      prev: () => this.loadLevel(session.levelIndex - 1),
    };
  }

  openMap(): void {
    if (this.session.onlineMode) {
      this.showNote("Finish the room match first.");
      return;
    }
    this.shell.hideDialog("result");
    this.session.openMap();
    this.refresh();
  }

  hint(): void {
    if (this.session.screen !== "play") return;
    const hint = this.session.hint();
    if (hint.kind === "merge") {
      this.flashCell(hint.from);
      this.flashCell(hint.to);
      this.showNote("Merge the two highlighted troops!");
    } else if (hint.kind === "recruit") {
      this.showNote("Recruit more troops to fill the grid.");
    } else {
      this.showNote("Your army is ready - press Battle.");
    }
  }

  applyCheat(action: CheatAction): void {
    if (this.session.onlineMode) {
      this.showNote("Cheats are disabled online.");
      return;
    }
    const message = this.session.cheat(action);
    this.showNote(message);
    this.refresh();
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
    const bannerY = margin + 8;
    const statusY = bannerY + 26;
    const statusH = width < 520 ? 32 : 18;
    const actionH = clamp(height * 0.05, 30, 40);
    const actionY = height - margin - actionH / 2;
    const noteY = actionY - actionH / 2 - 8;
    const arenaTop = statusY + statusH + 12;
    const arenaWellTop = arenaTop;
    const arenaH = clamp(height * 0.22, 88, 190);
    const boardTop = arenaWellTop + arenaH + 8;
    const noteLines = width < 440 ? 3 : width < 680 ? 2 : 1;
    const noteH = noteLines * 14 + 4;
    const boardBottom = noteY - noteH - 6;
    const gap = CELL_GAP;

    const cellW = (width - margin * 2 - 8 - gap * (COLS - 1)) / COLS;
    const cellH = (boardBottom - boardTop - 8 - gap * (ROWS - 1)) / ROWS;
    const cell = Math.max(18, Math.min(88, cellW, cellH));
    const boardW = cell * COLS + gap * (COLS - 1);
    const boardFirstX = (width - boardW) / 2 + cell / 2;
    const boardFirstY = boardTop + cell / 2;

    const arenaSideW = (width - margin * 2 - 8) / 2;
    const chip = clamp(Math.min((arenaSideW - 8) / 6, (arenaH - 22) / 3), 24, 36);
    const chipCols = Math.max(1, Math.floor((arenaSideW - 6) / (chip + CHIP_GAP)));

    const mapTop = statusY + statusH + 10;
    const mapRowGap = 4;
    const mapCell = Math.min(
      (width - margin * 2 - 36 - mapRowGap * 9) / 10,
      Math.max(16, (height - mapTop - 110) / 10 - 4),
    );
    const mapWidth = mapCell * 10 + mapRowGap * 9;
    const mapLeft = Math.max(margin + 34, Math.round((width - mapWidth) / 2));

    this.metrics = {
      width,
      height,
      margin,
      bannerY,
      statusY,
      statusH,
      arenaTop,
      arenaWellTop,
      arenaH,
      arenaLeft: margin + 4,
      arenaRight: width - margin - arenaSideW + 4,
      arenaSideW,
      chip,
      chipCols,
      boardFirstX,
      boardFirstY,
      cell,
      gap,
      noteY,
      noteH,
      actionY,
      actionH,
      actionW: (width - margin * 2 - gap * 3) / 4,
      mapTop,
      mapCell,
      mapRowGap,
      mapLeft,
    };

    this.backdrop?.setSize(width, height);
    this.bannerText?.setPosition(margin + 10, bannerY - 2);
    this.statusText
      ?.setPosition(margin + 6, statusY + 2)
      .setWordWrapWidth(Math.max(120, width - margin * 2 - 26));
    this.noteText?.setPosition(width / 2, noteY - 2).setWordWrapWidth(Math.max(120, width - 24));
    this.playerTitle?.setPosition(margin + 12, arenaTop + 3);
    this.enemyTitle?.setPosition(this.metrics.arenaRight + 12, arenaTop + 3);
    this.overflowPlayer?.setPosition(margin + 4, arenaTop + arenaH - 6);
    this.overflowEnemy?.setPosition(this.metrics.arenaRight + 4, arenaTop + arenaH - 6);

    this.layoutBoard();
    this.layoutActions();
    this.drawArenaFrame();
    this.drawNotePlate();
  }

  private layoutBoard(): void {
    const { cell, gap, boardFirstX, boardFirstY } = this.metrics;
    for (const node of this.cells) {
      const row = Math.floor(node.index / COLS);
      const col = node.index % COLS;
      const x = boardFirstX + col * (cell + gap);
      const y = boardFirstY + row * (cell + gap);
      node.name.setPosition(x, y + cell * 0.28);
      node.tier.setPosition(x, y - cell * 0.3);
    }
  }

  private layoutActions(): void {
    const { margin, actionY, actionW } = this.metrics;
    this.actionNodes.forEach((node, index) => {
      const x = margin + actionW / 2 + index * (actionW + 6);
      node.label.setPosition(x + 4, actionY);
    });
  }

  /* ------------------------------- building -------------------------------- */

  private buildBoard(): void {
    if (!this.boardLayer) return;
    for (let index = 0; index < GRID_SIZE; index += 1) {
      const name = this.add
        .text(0, 0, "", pixelTextStyle(12, hex(COL.white), { bold: true }))
        .setOrigin(0.5)
        .setVisible(false);
      const tier = this.add
        .text(0, 0, "", pixelTextStyle(12, hex(COL.silverLight)))
        .setOrigin(0.5)
        .setVisible(false);
      this.boardLayer.add([name, tier]);
      this.cells.push({ index, name, tier });
    }
  }

  private buildActions(): void {
    if (!this.actionLayer) return;
    const labels: Record<ActionId, string> = {
      recruit: "Recruit",
      battle: "Battle",
      map: "Map",
      hint: "Hint",
    };
    for (const action of ["recruit", "battle", "map", "hint"] as const) {
      const label = this.add
        .text(0, 0, labels[action], pixelTextStyle(12, hex(COL.ink), { bold: true }))
        .setOrigin(0.5);
      this.actionLayer.add(label);
      this.actionNodes.push({ action, label, enabled: true });
    }
  }

  private createChipNode(): ChipNode {
    const label = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(COL.white), { bold: true }))
      .setOrigin(0.5);
    this.arenaLayer?.add(label);
    return { label };
  }

  /* --------------------------------- input ---------------------------------- */

  private bindInput(): void {
    this.input.on("pointerdown", this.handlePointerDown, this);
    this.input.keyboard?.on("keydown", this.handleKey, this);
  }

  private handlePointerDown(pointer: Phaser.Input.Pointer): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    if (this.session.screen === "map") {
      this.mapPointer(pointer.x, pointer.y);
      return;
    }
    const action = this.actionAt(pointer.x, pointer.y);
    if (action) {
      this.onAction(action);
      return;
    }
    const cell = this.cellAt(pointer.x, pointer.y);
    if (cell !== null) this.tapCell(cell);
  }

  private cellAt(x: number, y: number): number | null {
    const { cell, gap, boardFirstX, boardFirstY } = this.metrics;
    const left = boardFirstX - cell / 2;
    const top = boardFirstY - cell / 2;
    const col = Math.floor((x - left) / (cell + gap));
    const row = Math.floor((y - top) / (cell + gap));
    if (col < 0 || col >= COLS || row < 0 || row >= ROWS) return null;
    if (x > left + col * (cell + gap) + cell || y > top + row * (cell + gap) + cell) return null;
    return row * COLS + col;
  }

  private actionAt(x: number, y: number): ActionId | null {
    const { margin, actionW, actionY, actionH } = this.metrics;
    if (y < actionY - actionH / 2 || y > actionY + actionH / 2) return null;
    if (x < margin) return null;
    const index = Math.floor((x - margin) / (actionW + 6));
    const node = this.actionNodes[index];
    if (!node) return null;
    if (x > margin + index * (actionW + 6) + actionW) return null;
    return node.action;
  }

  private mapPointer(x: number, y: number): void {
    const { mapTop, mapCell, mapRowGap, mapLeft, margin } = this.metrics;
    const row = Math.floor((y - mapTop) / (mapCell + mapRowGap));
    if (row >= 0 && row < WORLDS.length) {
      const world = WORLDS[row];
      if (!world) return;
      const slot = Math.floor((x - mapLeft) / (mapCell + 4));
      if (slot < 0 || slot >= 10) return;
      const left = mapLeft + slot * (mapCell + 4);
      const top = mapTop + row * (mapCell + mapRowGap);
      if (x > left + mapCell || y > top + mapCell) return;
      const levelId = world.id * 10 - 9 + slot;
      if (levelId <= this.session.unlocked) this.startLevel(levelId);
      return;
    }
    const { levels } = this.endlessCandidates();
    const endlessY = this.endlessTop() + 26;
    const plateW = mapCell * 2.2;
    const plateH = mapCell * 1.15;
    if (y < endlessY - plateH / 2 || y > endlessY + plateH / 2) return;
    levels.forEach((levelId, index) => {
      const left = margin + index * (plateW + 6);
      if (x >= left && x <= left + plateW && levelId <= this.session.unlocked) this.startLevel(levelId);
    });
  }

  private handleKey(event: KeyboardEvent): void {
    if (this.shell.isDialogOpen() || this.shell.isPaused()) return;
    const code = event.code;
    let handled = true;
    if (code === "ArrowLeft" || code === "ArrowRight" || code === "ArrowUp" || code === "ArrowDown") {
      const delta =
        code === "ArrowLeft" ? -1 : code === "ArrowRight" ? 1 : code === "ArrowUp" ? -COLS : COLS;
      this.cursor = clamp(this.cursor + delta, 0, GRID_SIZE - 1);
      this.keyboardActive = true;
      this.renderBoard();
    } else if (code === "Enter" || code === "Space") {
      if (this.session.screen === "play") this.tapCell(this.cursor);
    } else if (code === "KeyE") {
      this.recruit();
    } else if (code === "KeyB") {
      this.battleNow();
    } else if (code === "KeyM") {
      this.openMap();
    } else if (code === "KeyI") {
      this.hint();
    } else if (code === "KeyR") {
      this.restartLevel();
    } else if (code === "KeyH") {
      this.hooks.onHelp();
    } else if (code === "KeyC") {
      this.hooks.onCheats();
    } else {
      handled = false;
    }
    if (handled) event.preventDefault();
  }

  private pollPad(): void {
    if (this.shell.consumePress(0, "recruit")) this.recruit();
    if (this.shell.consumePress(0, "battle")) this.battleNow();
    if (this.shell.consumePress(0, "map")) this.openMap();
    if (this.shell.consumePress(0, "hint")) this.hint();
  }

  private onAction(action: ActionId): void {
    if (action === "recruit") this.recruit();
    else if (action === "battle") this.battleNow();
    else if (action === "map") this.openMap();
    else this.hint();
  }

  private tapCell(index: number): void {
    const outcome = this.session.tapCell(index);
    if (outcome.action === "merge") {
      this.showNote(
        `Merged into tier ${outcome.tier ?? 1}! Combo x${comboMultiplier(this.session.combo).toFixed(1)}`,
      );
    } else if (outcome.action === "move") {
      this.showNote("Troop moved.");
    }
    this.refreshPlay();
  }

  private recruit(): void {
    if (this.session.screen !== "play") return;
    if (this.session.phase !== "deploy") {
      this.showNote("Recruit in deploy phase");
      return;
    }
    if (this.session.onlineMode) {
      this.session.recruit();
      this.showNote("Recruit sent");
      this.refreshPlay();
      return;
    }
    const added = this.session.recruit();
    this.showNote(added > 0 ? `+${added} troops` : "Grid is full");
    this.refreshPlay();
  }

  private battleNow(): void {
    if (this.session.screen !== "play") return;
    if (this.session.phase !== "deploy") return;
    if (!this.session.beginBattle()) {
      this.showNote("Add troops first");
      return;
    }
    this.showNote("Battle!");
    this.refreshPlay();
  }

  /* -------------------------------- rendering ------------------------------ */

  private refresh(): void {
    const onMap = this.session.screen === "map";
    this.mapLayer?.setVisible(onMap);
    this.mapG?.setVisible(onMap);
    this.boardLayer?.setVisible(!onMap);
    this.arenaLayer?.setVisible(!onMap);
    this.actionLayer?.setVisible(!onMap);
    if (onMap) this.renderMap();
    else this.refreshPlay();
    this.updateBanner();
    this.updateNote();
    this.updateHud();
  }

  private refreshPlay(): void {
    this.renderBoard();
    this.renderArena();
    this.updateActions();
    this.updateBanner();
    this.updateNote();
    this.updateHud();
  }

  /* --------------------------------- board --------------------------------- */

  private renderBoard(): void {
    const g = this.boardG;
    if (!g) return;
    g.clear();
    const { cell, gap, boardFirstX, boardFirstY } = this.metrics;
    const boardW = cell * COLS + gap * (COLS - 1);
    const boardH = cell * ROWS + gap * (ROWS - 1);
    const x0 = boardFirstX - cell / 2 - 4;
    const y0 = boardFirstY - cell / 2 - 4;

    bevelRect(g, x0, y0, boardW + 8, boardH + 8, {
      fill: COL.surface,
      light: COL.white,
      dark: COL.surfaceDeep,
      thickness: 2,
    });
    wellRect(g, x0 + 2, y0 + 2, boardW + 4, boardH + 4, COL.fieldDeep, {
      thickness: 1,
      light: COL.prop,
      dark: COL.black,
    });

    const showText = cell >= 40;
    const flashOn = Math.floor(this.clockMs / 110) % 2 === 0;

    for (const node of this.cells) {
      const row = Math.floor(node.index / COLS);
      const col = node.index % COLS;
      const x = boardFirstX + col * (cell + gap);
      const y = boardFirstY + row * (cell + gap);
      const size = cell - 4;
      const left = x - size / 2;
      const top = y - size / 2;
      const card = this.session.grid[node.index] ?? null;
      const selected = this.session.selected === node.index;
      const cursor = this.keyboardActive && this.cursor === node.index;
      const flashing = (this.flashUntil.get(node.index) ?? 0) > this.clockMs;

      if (!card) {
        wellRect(g, left, top, size, size, COL.deepPurple, {
          thickness: 1,
          light: COL.prop,
          dark: COL.black,
        });
        ditherFill(g, left + 1, top + 1, size - 2, size - 2, COL.deepPurple, COL.fieldDeep, DITHER.check25, 2);
        node.name.setVisible(false);
        node.tier.setVisible(false);
        if (cursor) cornerTicks(g, left, top, size, size, 6, 2, COL.cyan);
        continue;
      }

      const spec = TROOPS[card.type];
      const body = snapToPalette(spec.color);
      hardShadow(g, left, top, size, size, 2, COL.black);
      bevelRect(g, left, top, size, size, {
        fill: body,
        light: COL.white,
        dark: COL.surfaceDeep,
        thickness: 2,
      });
      wellRect(g, left + 3, top + 3, size - 6, size - 6, COL.night, {
        thickness: 1,
        light: COL.prop,
        dark: COL.black,
      });
      stampSprite(
        g,
        TROOP_ART[card.type],
        { W: COL.white, X: body, K: COL.black },
        x,
        y - 2,
        clamp(Math.floor(cell / 18), 1, 4),
      );

      if (size >= 20) {
        const pipW = Math.max(2, Math.floor((size - 10) / 4) - 1);
        for (let pip = 0; pip < 4; pip += 1) {
          pixelRect(
            g,
            left + 5 + pip * (pipW + 1),
            top + size - 5,
            pipW,
            2,
            pip < card.tier ? COL.accent : COL.deepGray,
          );
        }
      }

      if (selected) frameRect(g, left - 2, top - 2, size + 4, size + 4, 2, COL.accent);
      if (flashing && flashOn) frameRect(g, left - 2, top - 2, size + 4, size + 4, 2, COL.white);
      if (cursor) cornerTicks(g, left, top, size, size, 6, 2, COL.cyan);

      node.name.setVisible(showText).setText(spec.name.slice(0, 3).toUpperCase());
      node.tier.setVisible(showText).setText(`T${card.tier}`);
    }
  }

  /* --------------------------------- arena --------------------------------- */

  private drawArenaFrame(): void {
    const g = this.arenaFrameG;
    if (!g) return;
    g.clear();
    const { margin, width, arenaTop, arenaWellTop, arenaH, arenaRight } = this.metrics;
    const w = width - margin * 2;
    const top = arenaWellTop;
    if (w <= 16 || arenaH <= 16) return;

    bevelRect(g, margin, top, w, arenaH, {
      fill: COL.surface,
      light: COL.white,
      dark: COL.surfaceDeep,
      thickness: 2,
    });
    wellRect(g, margin + 2, top + 2, w - 4, arenaH - 4, COL.fieldDeep, {
      thickness: 1,
      light: COL.prop,
      dark: COL.black,
    });

    const innerLeft = margin + 3;
    const innerW = w - 6;
    const half = Math.floor((innerW - 10) / 2);
    ditherFill(g, innerLeft, top + 3, half, arenaH - 6, COL.field, COL.fieldDeep, DITHER.check75, 4);
    ditherFill(
      g,
      innerLeft + half + 10,
      top + 3,
      innerW - half - 10,
      arenaH - 6,
      COL.field,
      COL.fieldDeep,
      DITHER.check25,
      4,
    );

    // Central war path: a sunken trench with stepped accent markers.
    const cx = Math.round(width / 2);
    wellRect(g, cx - 5, top + 4, 10, arenaH - 8, COL.night, {
      thickness: 1,
      light: COL.prop,
      dark: COL.black,
    });
    for (let y = top + 10; y < top + arenaH - 8; y += 12) {
      pixelRect(g, cx - 1, y, 2, 6, COL.accent);
    }

    // Route lines along the bottom edge of each camp, arrows to the centre.
    const routeY = top + arenaH - 7;
    for (let x = innerLeft + 4; x < cx - 18; x += 10) pixelRect(g, x, routeY, 5, 2, COL.prop);
    pixelLine(g, cx - 16, routeY - 3, cx - 10, routeY, COL.accent, 1);
    pixelLine(g, cx - 16, routeY + 3, cx - 10, routeY, COL.accent, 1);
    for (let x = cx + 16; x < innerLeft + innerW - 6; x += 10) pixelRect(g, x, routeY, 5, 2, COL.prop);
    pixelLine(g, cx + 16, routeY - 3, cx + 10, routeY, COL.rival, 1);
    pixelLine(g, cx + 16, routeY + 3, cx + 10, routeY, COL.rival, 1);

    // Faction markers: square for your seat, diamond for the rival.
    pixelRect(g, margin, arenaTop + 3, 7, 7, COL.accent);
    fillPolygon(
      g,
      [
        [arenaRight + 3, arenaTop + 2],
        [arenaRight + 7, arenaTop + 6],
        [arenaRight + 3, arenaTop + 10],
        [arenaRight - 1, arenaTop + 6],
      ],
      COL.rival,
    );
  }

  private renderArena(): void {
    const g = this.chipsG;
    if (!g) return;
    g.clear();
    const battle = this.session.battle;
    const playerUnits = battle ? battle.player : cardsToUnits(this.session.grid.filter(isCard));
    const enemyUnits = battle ? battle.enemy : wavesToUnits(this.session.level.waves);
    this.renderChips(g, this.playerChips, playerUnits, "player");
    this.renderChips(g, this.enemyChips, enemyUnits, "enemy");
  }

  private renderChips(
    g: Phaser.GameObjects.Graphics,
    pool: ChipNode[],
    units: readonly BattleUnit[],
    side: "player" | "enemy",
  ): void {
    const { chip, chipCols, arenaTop, arenaLeft, arenaRight, arenaH } = this.metrics;
    const rows = Math.max(1, Math.floor((arenaH - 22) / (chip + 6)));
    const capacity = Math.min(MAX_CHIPS, chipCols * rows);
    const visible = Math.min(units.length, capacity);
    while (pool.length < visible) pool.push(this.createChipNode());

    const left = side === "player" ? arenaLeft : arenaRight;
    const stampScale = chip >= 32 ? 2 : 0;

    for (let index = 0; index < pool.length; index += 1) {
      const node = pool[index];
      if (!node) continue;
      const unit = units[index];
      if (!unit || index >= visible) {
        node.label.setVisible(false);
        continue;
      }
      const row = Math.floor(index / chipCols);
      const col = index % chipCols;
      const x = left + chip / 2 + col * (chip + CHIP_GAP);
      const y = arenaTop + 18 + chip / 2 + row * (chip + CHIP_GAP + 2);
      const dead = unit.hp <= 0;
      const base =
        side === "player"
          ? unit.type
            ? snapToPalette(TROOPS[unit.type].color)
            : COL.surface
          : unit.splash || unit.sub === "Boss"
            ? COL.danger
            : unit.name === "Elite"
              ? COL.deepMaroon
              : COL.rival;
      const chipLeft = x - chip / 2;
      const chipTop = y - chip / 2;

      hardShadow(g, chipLeft, chipTop, chip, chip, 1, COL.black);
      if (dead) {
        wellRect(g, chipLeft, chipTop, chip, chip, COL.deepGray, {
          thickness: 1,
          light: COL.prop,
          dark: COL.black,
        });
        ditherFill(g, chipLeft + 1, chipTop + 1, chip - 2, chip - 2, COL.deepGray, COL.night, DITHER.check50, 2);
        pixelLine(g, chipLeft + 2, chipTop + 2, chipLeft + chip - 3, chipTop + chip - 3, COL.gray, 1);
        pixelLine(g, chipLeft + chip - 3, chipTop + 2, chipLeft + 2, chipTop + chip - 3, COL.gray, 1);
      } else {
        bevelRect(g, chipLeft, chipTop, chip, chip, {
          fill: base,
          light: COL.white,
          dark: COL.surfaceDeep,
          thickness: 1,
        });
        if (stampScale > 0) {
          const art =
            side === "player"
              ? unit.type
                ? TROOP_ART[unit.type]
                : ENEMY_GRUNT
              : unit.splash || unit.sub === "Boss"
                ? ENEMY_BOSS
                : unit.name === "Elite"
                  ? ENEMY_ELITE
                  : ENEMY_GRUNT;
          stampSprite(g, art, { W: COL.white, X: base, K: COL.black }, x, y - 8, stampScale);
        }
      }

      const barW = chip - 6;
      const barX = x - barW / 2;
      const barY = chipTop + chip - 4;
      wellRect(g, barX, barY, barW, 4, COL.black, {
        thickness: 1,
        light: COL.prop,
        dark: COL.black,
      });
      if (!dead) {
        const frac = clamp(unit.hp / Math.max(1, unit.maxHp), 0, 1);
        const tone = frac > 0.5 ? COL.reward : frac > 0.25 ? COL.accent : COL.danger;
        const segments = 4;
        const segW = Math.max(1, Math.floor((barW - 2 - (segments - 1)) / segments));
        for (let seg = 0; seg < segments; seg += 1) {
          if (frac < (seg + 0.5) / segments) continue;
          pixelRect(g, barX + 1 + seg * (segW + 1), barY + 1, segW, 2, tone);
        }
      }

      const suffix = unit.tier > 1 && side === "player" ? `${unit.label}${unit.tier}` : unit.label;
      node.label
        .setVisible(true)
        .setPosition(x, stampScale > 0 ? y + 5 : y - 2)
        .setText(chip >= 32 ? suffix : suffix.slice(0, 2))
        .setColor(hex(dead ? COL.gray : readable(base)));
    }

    const overflow = units.length - visible;
    const text = overflow > 0 ? `+${overflow}` : "";
    if (side === "player") this.overflowPlayer?.setText(text);
    else this.overflowEnemy?.setText(text);
  }

  /* -------------------------------- actions -------------------------------- */

  private updateActions(): void {
    const g = this.actionsG;
    if (!g) return;
    g.clear();
    const play = this.session.screen === "play";
    const deploy = play && this.session.phase === "deploy";
    const { margin, actionY, actionH, actionW } = this.metrics;

    this.actionNodes.forEach((node, index) => {
      let enabled = false;
      if (node.action === "recruit") enabled = deploy;
      else if (node.action === "battle") enabled = deploy && this.session.hasArmy;
      else if (node.action === "map") enabled = play;
      else enabled = play;
      node.enabled = enabled;

      const left = margin + index * (actionW + 6);
      const top = actionY - actionH / 2;
      const primary = node.action === "battle";

      if (enabled) {
        hardShadow(g, left, top, actionW, actionH, 2, COL.black);
        bevelRect(g, left, top, actionW, actionH, {
          fill: primary ? COL.navy : COL.surface,
          light: primary ? COL.cyan : COL.white,
          dark: primary ? COL.black : COL.surfaceDeep,
          thickness: 2,
        });
      } else {
        wellRect(g, left, top, actionW, actionH, COL.surface, {
          thickness: 1,
          light: COL.surfaceDeep,
          dark: COL.white,
        });
      }

      const ink = enabled ? (primary ? COL.white : COL.ink) : COL.muted;
      this.drawActionMark(g, node.action, left + 9, actionY, ink);
      node.label.setColor(hex(ink));
    });
  }

  private drawActionMark(
    g: Phaser.GameObjects.Graphics,
    action: ActionId,
    x: number,
    y: number,
    color: number,
  ): void {
    if (action === "recruit") {
      pixelRect(g, x - 1, y - 5, 2, 10, color);
      pixelRect(g, x - 5, y - 1, 10, 2, color);
    } else if (action === "battle") {
      pixelLine(g, x - 4, y - 4, x + 4, y + 4, color, 2);
      pixelLine(g, x + 4, y - 4, x - 4, y + 4, color, 2);
    } else if (action === "map") {
      for (let ix = 0; ix < 3; ix += 1) {
        for (let iy = 0; iy < 3; iy += 1) pixelRect(g, x - 5 + ix * 4, y - 5 + iy * 4, 2, 2, color);
      }
    } else {
      fillPolygon(
        g,
        [
          [x, y - 5],
          [x + 5, y],
          [x, y + 5],
          [x - 5, y],
        ],
        color,
      );
    }
  }

  /* --------------------------------- header -------------------------------- */

  private drawHeader(): void {
    const g = this.headerG;
    if (!g) return;
    const { margin, width, bannerY, statusY, statusH } = this.metrics;
    const w = width - margin * 2;
    g.clear();

    hardShadow(g, margin, bannerY - 5, w, 24, 2, COL.black);
    bevelRect(g, margin, bannerY - 5, w, 24, {
      fill: COL.surface,
      light: COL.white,
      dark: COL.surfaceDeep,
      thickness: 2,
    });
    pixelRect(g, margin + 2, bannerY - 3, 5, 20, COL.accent);

    if (this.session.screen === "map") {
      pixelRect(g, width - margin - 16, bannerY + 1, 8, 8, COL.navy);
      pixelRect(g, width - margin - 14, bannerY + 3, 4, 4, COL.paper);
    } else if (this.session.level.boss) {
      stampSprite(g, CROWN_ART, { W: COL.danger, X: COL.accent }, width - margin - 12, bannerY + 5, 1);
    } else {
      pixelRect(g, width - margin - 14, bannerY + 1, 6, 9, COL.accent);
      fillPolygon(
        g,
        [
          [width - margin - 14, bannerY + 10],
          [width - margin - 8, bannerY + 10],
          [width - margin - 11, bannerY + 15],
        ],
        COL.accent,
      );
    }

    wellRect(g, margin, statusY, w, statusH, COL.fieldDeep, {
      thickness: 1,
      light: COL.prop,
      dark: COL.black,
    });

    const phase = this.session.screen === "map" ? null : this.session.phase;
    const sx = width - margin - 12;
    const sy = statusY + 9;
    if (phase === "battle") {
      fillPolygon(
        g,
        [
          [sx, sy - 5],
          [sx + 5, sy],
          [sx, sy + 5],
          [sx - 5, sy],
        ],
        COL.danger,
      );
    } else if (phase === "win") {
      fillPolygon(
        g,
        [
          [sx, sy - 6],
          [sx + 2, sy - 2],
          [sx + 6, sy],
          [sx + 2, sy + 2],
          [sx, sy + 6],
          [sx - 2, sy + 2],
          [sx - 6, sy],
          [sx - 2, sy - 2],
        ],
        COL.reward,
      );
    } else if (phase === "lose") {
      pixelLine(g, sx - 4, sy - 4, sx + 4, sy + 4, COL.danger, 2);
      pixelLine(g, sx + 4, sy - 4, sx - 4, sy + 4, COL.danger, 2);
    } else if (phase === "deploy") {
      pixelRect(g, sx - 4, sy - 4, 9, 9, COL.accent);
    } else {
      pixelRect(g, sx - 3, sy - 3, 7, 7, COL.accent);
    }
  }

  private drawNotePlate(): void {
    const g = this.noteG;
    if (!g) return;
    const { margin, width, noteY, noteH } = this.metrics;
    g.clear();
    wellRect(g, margin, noteY - noteH + 2, width - margin * 2, noteH - 2, COL.fieldDeep, {
      thickness: 1,
      light: COL.prop,
      dark: COL.black,
    });
  }

  /* ---------------------------------- map ----------------------------------- */

  private endlessTop(): number {
    const { mapTop, mapCell, mapRowGap } = this.metrics;
    return mapTop + WORLDS.length * (mapCell + mapRowGap) + 14;
  }

  private endlessCandidates(): { levels: number[]; unlocked: boolean } {
    const unlocked = this.session.unlocked > MAX_PREDEFINED;
    const start = unlocked ? this.session.unlocked : MAX_PREDEFINED + 1;
    return { levels: unlocked ? [start, start + 1, start + 2] : [MAX_PREDEFINED + 1], unlocked };
  }

  private renderMap(): void {
    const layer = this.mapLayer;
    const g = this.mapG;
    if (!layer || !g) return;
    layer.removeAll(true);
    g.clear();
    const { mapTop, mapCell, mapRowGap, mapLeft, margin, width } = this.metrics;

    WORLDS.forEach((world, worldIndex) => {
      const rowY = mapTop + worldIndex * (mapCell + mapRowGap) + mapCell / 2;
      const label = this.add
        .text(margin + 2, rowY, `W${world.id}`, pixelTextStyle(12, hex(COL.accent), { bold: true }))
        .setOrigin(0, 0.5);
      layer.add(label);

      // Route through the world's ten outposts.
      pixelLine(
        g,
        mapLeft - 8,
        rowY,
        mapLeft + 9 * (mapCell + 4) + mapCell + 4,
        rowY,
        COL.deepGray,
        1,
      );

      for (let slot = 0; slot < 10; slot += 1) {
        const levelId = world.id * 10 - 9 + slot;
        const unlocked = levelId <= this.session.unlocked;
        const stars = this.session.starCount(levelId);
        const boss = levelId % 10 === 0;
        const x = mapLeft + slot * (mapCell + 4) + mapCell / 2;
        const left = x - mapCell / 2;
        const top = rowY - mapCell / 2;

        if (!unlocked) {
          wellRect(g, left, top, mapCell, mapCell, COL.night, {
            thickness: 1,
            light: COL.prop,
            dark: COL.black,
          });
          ditherFill(g, left + 1, top + 1, mapCell - 2, mapCell - 2, COL.night, COL.deepPurple, DITHER.check50, 2);
        } else if (stars > 0) {
          hardShadow(g, left, top, mapCell, mapCell, 2, COL.black);
          bevelRect(g, left, top, mapCell, mapCell, {
            fill: COL.paper,
            light: COL.white,
            dark: COL.surfaceDeep,
            thickness: 2,
          });
          for (let star = 0; star < stars; star += 1) {
            pixelRect(g, x - 5 + star * 4, top + mapCell - 5, 3, 2, COL.reward);
          }
        } else {
          hardShadow(g, left, top, mapCell, mapCell, 2, COL.black);
          bevelRect(g, left, top, mapCell, mapCell, {
            fill: COL.surface,
            light: COL.white,
            dark: COL.surfaceDeep,
            thickness: 2,
          });
        }

        if (boss) {
          frameRect(g, left - 2, top - 2, mapCell + 4, mapCell + 4, 2, COL.accent);
        }
        if (levelId === this.session.unlocked && boss === false) {
          fillPolygon(
            g,
            [
              [x - 4, top - 8],
              [x + 4, top - 8],
              [x, top - 3],
            ],
            COL.accent,
          );
        }

        const ink = unlocked ? COL.ink : COL.silverLight;
        const text = this.add
          .text(x, rowY - 1, String(levelId), pixelTextStyle(12, hex(ink), { bold: unlocked }))
          .setOrigin(0.5);
        layer.add(text);
      }
    });

    const endlessY = this.endlessTop();
    const title = this.add
      .text(margin + 2, endlessY, "Endless 101+", pixelTextStyle(12, hex(COL.accent), { bold: true }))
      .setOrigin(0, 0);
    layer.add(title);

    const { levels, unlocked } = this.endlessCandidates();
    levels.forEach((levelId, index) => {
      const open = levelId <= this.session.unlocked;
      const plateW = mapCell * 2.2;
      const plateH = mapCell * 1.15;
      const x = margin + index * (plateW + 6) + plateW / 2;
      const y = endlessY + 26;
      const left = x - plateW / 2;
      const top = y - plateH / 2;
      if (open) {
        hardShadow(g, left, top, plateW, plateH, 2, COL.black);
        bevelRect(g, left, top, plateW, plateH, {
          fill: COL.surface,
          light: COL.white,
          dark: COL.surfaceDeep,
          thickness: 2,
        });
      } else {
        wellRect(g, left, top, plateW, plateH, COL.night, {
          thickness: 1,
          light: COL.prop,
          dark: COL.black,
        });
        // Lock stamp: shackle over a solid body.
        pixelRect(g, x - 4, y - 2, 8, 6, COL.prop);
        pixelRect(g, x - 2, y - 6, 4, 5, COL.night);
        pixelRect(g, x - 2, y - 6, 1, 5, COL.prop);
        pixelRect(g, x + 1, y - 6, 1, 5, COL.prop);
      }
      const text = this.add
        .text(x, y + 1, `Lv ${levelId}`, pixelTextStyle(12, hex(open ? COL.ink : COL.silverLight)))
        .setOrigin(0.5);
      layer.add(text);
    });

    const note = this.add.text(
      margin + 2,
      endlessY + 44,
      unlocked
        ? "Endless: deterministic seeded levels keep scaling after 100."
        : "Clear level 100 to unlock endless mode.",
      {
        ...pixelTextStyle(12, hex(COL.silverLight)),
        wordWrap: { width: Math.max(120, width - margin * 2 - 4) },
      },
    );
    layer.add(note);
  }

  private startLevel(index: number): void {
    this.shell.hideDialog("result");
    this.session.startLevel(index);
    this.refresh();
  }

  /* -------------------------------- banner --------------------------------- */

  private updateBanner(): void {
    if (!this.bannerText || !this.statusText) return;
    this.drawHeader();
    const level = this.session.level;
    if (this.session.screen === "map") {
      this.bannerText.setText("Clash Quest");
      this.statusText.setText(
        `Pick a level \u00b7 ${CAMPAIGN_LEVELS} handcrafted + endless \u00b7 coins ${this.session.coins} \u00b7 best ${this.session.best}`,
      );
      return;
    }
    const world = WORLDS[level.world - 1];
    const worldLabel = world ? `W${level.world} ${world.name}` : "Endless Rift";
    const phase =
      this.session.phase === "deploy"
        ? "Deploy"
        : this.session.phase === "battle"
          ? `Battle ${Math.ceil(this.session.battleTime)}s`
          : this.session.phase === "win"
            ? "Victory"
            : "Defeat";
    this.bannerText.setText(`Lv ${level.legacyId}: ${level.name}${level.boss ? " \u00b7 BOSS" : ""}`);
    this.statusText.setText(
      `${worldLabel} \u00b7 ${phase} \u00b7 Combo x${comboMultiplier(this.session.combo).toFixed(1)} \u00b7 Army ${this.session.power}`,
    );
  }

  private updateNote(): void {
    if (!this.noteText || this.noteUntil > 0) return;
    let text = "";
    if (this.session.screen === "map") {
      text = "Tap a level to play. Clear levels to unlock the next one; level 100 opens endless 101+.";
    } else if (this.session.phase === "deploy") {
      text = "Tap a troop, then a matching troop to merge (max T4) or another cell to move. Merges within 3s build combo.";
    } else if (this.session.phase === "battle") {
      text = "Auto-battle: troops hit the first living enemy; splash hits a second. Combo boosts your damage.";
    } else {
      text = this.session.lastResult?.message ?? "";
    }
    this.noteText.setText(text);
  }

  private showNote(message: string): void {
    this.noteUntil = this.clockMs + 1600;
    this.noteText?.setText(message);
  }

  private flashCell(index: number): void {
    this.flashUntil.set(index, this.clockMs + 700);
    this.renderBoard();
  }

  private tickFlashes(): void {
    if (this.flashUntil.size === 0) return;
    for (const [index, until] of this.flashUntil) {
      if (until <= this.clockMs) this.flashUntil.delete(index);
    }
    if (this.session.screen === "play") this.renderBoard();
  }

  /* --------------------------------- result -------------------------------- */

  private showResult(result: ClashResult): void {
    this.updateHud();
    const body = h(
      "div",
      {},
      h("p", {
        text: `${result.win ? "Victory" : "Defeat"} on level ${result.level} \u00b7 ${result.message}`,
      }),
      h("p", {
        text: `Stars ${result.stars}/3 \u00b7 +${result.coins} coins \u00b7 score ${result.score} \u00b7 max combo x${comboMultiplier(result.combo).toFixed(1)}`,
      }),
      h("p", {
        text: `Coins ${this.session.coins} \u00b7 best ${this.session.best}`,
      }),
    );
    const actions: DialogAction[] = [];
    if (result.win) {
      actions.push({
        label: result.level >= CAMPAIGN_LEVELS ? "Next Endless" : "Next Level",
        variant: "primary",
        onClick: () => this.nextLevel(),
      });
    } else {
      actions.push({ label: "Retry", variant: "primary", onClick: () => this.restartLevel() });
    }
    actions.push({ label: "Map", onClick: () => this.openMap() });
    this.shell.showDialog("result", {
      title: result.win ? "Victory" : "Defeat",
      body,
      actions,
    });
  }

  /* ---------------------------------- HUD ---------------------------------- */

  private updateHud(): void {
    const session = this.session;
    const onMap = session.screen === "map";
    this.shell.setChip("level", onMap ? "Map" : `${session.levelIndex}${session.isEndless ? " (E)" : "/100"}`);
    this.shell.setChip("coins", String(session.coins));
    this.shell.setChip("army", String(session.power));
    this.shell.setChip("best", String(session.best));
    this.shell.setChip("combo", `x${comboMultiplier(session.combo).toFixed(1)}`);
    this.shell.setChip("phase", onMap ? "Map" : session.phase.toUpperCase());
  }
}
