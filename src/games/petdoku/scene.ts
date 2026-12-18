/*
 * Phaser view for petdoku. Rules, solver and campaign state live in
 * logic.ts/levels.ts/session.ts; this file draws the OS 9x board - a silver
 * window on a dithered teal desktop, a sunken 6x6 grid with 2px box seams,
 * raised silver givens, white editable wells, stamped VGA pets, a pet keypad
 * and a status well - and wires pointer, keyboard and touch-pad input.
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
} from "../../engine/pixel";
import type { GameShell } from "../../shell/GameShell";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import { PET_SPRITES, TITLE_MARK, petPalette } from "./art";
import { BOARD_SIZE, PETS, PET_COUNT, cellCol, cellIndex, cellRow, coordName, safeMoves } from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { PetdokuSession, formatTime, type WinResult } from "./session";

const C = cartridge("petdoku");

/* OS 9x chrome roles: teal desktop, silver window, navy title, paper wells. */
const COL = {
  desktop: VGA.teal,
  desktopDeep: MIX.deepTeal,
  frame: VGA.silver,
  frameLight: VGA.white,
  frameDark: MIX.inkMuted,
  paper: VGA.white,
  ink: VGA.black,
  muted: MIX.inkMuted,
  title: VGA.navy,
  titleDeep: MIX.deepNavy,
  titleInk: VGA.white,
  well: MIX.silverLight,
  given: VGA.silver,
  accent: C.accent,
  select: C.reward,
  hint: VGA.magenta,
  ok: VGA.lime,
  bad: VGA.maroon,
  badEdge: C.danger,
  gray: VGA.gray,
} as const;

const DESKTOP_KEY = "petdoku-desktop";
const TITLE_H = 22;
/** 6x6 sudoku boxes: two rows by three columns. */
const BOX_ROWS = 2;
const BOX_COLS = 3;
const TILE_GAP = 6;
const TRAY_PAD = 6;

function steppedEase(t: number): number {
  return Math.floor(t * 4) / 4;
}

interface Metrics {
  width: number;
  height: number;
  winX: number;
  winY: number;
  winW: number;
  winH: number;
  titleX: number;
  titleY: number;
  titleW: number;
  innerX: number;
  innerY: number;
  innerW: number;
  innerH: number;
  boardX: number;
  boardY: number;
  boardW: number;
  boardH: number;
  gridX: number;
  gridY: number;
  gridW: number;
  cell: number;
  pitch: number;
  trayX: number;
  trayY: number;
  trayW: number;
  trayH: number;
  tileW: number;
  tileH: number;
  tilesX: number;
  tilesY: number;
  statusX: number;
  statusY: number;
  statusW: number;
  statusH: number;
}

function defaultMetrics(): Metrics {
  return {
    width: 800,
    height: 600,
    winX: 0,
    winY: 0,
    winW: 800,
    winH: 600,
    titleX: 0,
    titleY: 0,
    titleW: 800,
    innerX: 0,
    innerY: 0,
    innerW: 800,
    innerH: 600,
    boardX: 0,
    boardY: 0,
    boardW: 400,
    boardH: 400,
    gridX: 0,
    gridY: 0,
    gridW: 388,
    cell: 60,
    pitch: 62,
    trayX: 0,
    trayY: 0,
    trayW: 800,
    trayH: 64,
    tileW: 100,
    tileH: 52,
    tilesX: 0,
    tilesY: 0,
    statusX: 0,
    statusY: 0,
    statusW: 800,
    statusH: 34,
  };
}

export interface PetdokuSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

/** Phaser view for petdoku; all rules live in logic.ts/session.ts. */
export class PetdokuScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: PetdokuSceneHooks;
  private readonly session: PetdokuSession;
  private readonly cellHits: Phaser.GameObjects.Rectangle[] = [];
  private readonly trayHits: Phaser.GameObjects.Rectangle[] = [];
  private readonly trayNames: Phaser.GameObjects.Text[] = [];
  private readonly trayKeys: Phaser.GameObjects.Text[] = [];
  private readonly colLabels: Phaser.GameObjects.Text[] = [];
  private readonly rowLabels: Phaser.GameObjects.Text[] = [];
  private desktop: Phaser.GameObjects.TileSprite | null = null;
  private chrome: Phaser.GameObjects.Graphics | null = null;
  private boardG: Phaser.GameObjects.Graphics | null = null;
  private trayG: Phaser.GameObjects.Graphics | null = null;
  private titleText: Phaser.GameObjects.Text | null = null;
  private titleMeta: Phaser.GameObjects.Text | null = null;
  private msgText: Phaser.GameObjects.Text | null = null;
  private metrics: Metrics = defaultMetrics();
  private cursor = 14;
  private selectedPet = -1;
  private msgTimer: Phaser.Time.TimerEvent | null = null;
  private readonly flashState = { phase: 0 };
  private flashCell = -1;
  private readonly hintState = { phase: 0 };
  private hintTween: Phaser.Tweens.Tween | null = null;
  private xrayKey = "";
  private readonly xraySet = new Set<number>();

  constructor(shell: GameShell, hooks: PetdokuSceneHooks) {
    super("petdoku");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new PetdokuSession({
      onWin: (result) => this.handleWin(result),
      onHud: () => this.updateHud(),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(COL.desktop);
    this.input.mouse?.disableContextMenu();
    this.desktop = this.add
      .tileSprite(
        0,
        0,
        10,
        10,
        patternTexture(this, DESKTOP_KEY, COL.desktop, COL.desktopDeep, DITHER.check50, 2),
      )
      .setOrigin(0, 0)
      .setDepth(-2);
    this.chrome = this.add.graphics().setDepth(-1);
    this.boardG = this.add.graphics().setDepth(0);
    this.trayG = this.add.graphics().setDepth(0);
    this.titleText = this.add
      .text(0, 0, "PETDOKU.EXE", pixelTextStyle(12, hex(COL.titleInk), { bold: true }))
      .setOrigin(0, 0.5)
      .setDepth(2);
    this.titleMeta = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(COL.titleInk)))
      .setOrigin(1, 0.5)
      .setDepth(2);
    this.msgText = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(COL.muted)))
      .setOrigin(0, 0)
      .setDepth(2);

    this.buildBoard();
    this.buildTray();
    this.layout();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.hintTween?.stop();
      this.msgTimer?.remove(false);
      this.input.keyboard?.removeAllListeners();
    });

    this.updateHud();
    this.announceLevel();
  }

  update(): void {
    this.session.tick();
    const directions: Array<[string, number, number]> = [
      ["up", -1, 0],
      ["down", 1, 0],
      ["left", 0, -1],
      ["right", 0, 1],
    ];
    for (const [control, dr, dc] of directions) {
      if (this.shell.consumePress(0, control)) this.moveCursor(dr, dc);
    }
    if (this.shell.consumePress(0, "place")) this.activateCell(this.cursor);
    if (this.shell.consumePress(0, "erase")) this.eraseAtCursor();
  }

  /* ------------------------------ lifecycle ------------------------------ */

  setPaused(paused: boolean): void {
    this.session.pause(paused);
    if (paused) {
      this.scene.pause();
      return;
    }
    for (const control of ["up", "down", "left", "right", "place", "erase"]) {
      this.shell.consumePress(0, control);
    }
    this.scene.resume();
  }

  restartLevel(): void {
    this.shell.hideDialog("result");
    this.selectedPet = -1;
    this.cursor = 14;
    this.session.restart();
    this.afterRebuild();
  }

  /** Pause menu: wipes progress and starts the campaign over at level 1. */
  newGame(): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.selectedPet = -1;
    this.cursor = 14;
    this.session.newGame();
    this.afterRebuild();
  }

  nextLevel(): void {
    this.shell.hideDialog("result");
    this.selectedPet = -1;
    this.cursor = 14;
    this.session.next();
    this.afterRebuild();
  }

  /** Loads an arbitrary level for practice; progress is never saved. */
  loadLevel(index: number): void {
    this.shell.hideDialog("result");
    this.selectedPet = -1;
    this.cursor = 14;
    this.session.cheatJump(Math.max(1, Math.floor(index)));
    this.afterRebuild();
  }

  /** Level block for the shared cheat menu. */
  cheatLevels(): CheatLevelNav {
    const session = this.session;
    return {
      level: session.levelIndex,
      hint: `Levels 1-${CAMPAIGN_LEVELS} campaign, 101+ endless. Jumps are practice runs.`,
      select: (level) => this.loadLevel(level),
      next: () => this.loadLevel(session.levelIndex + 1),
      prev: () => this.loadLevel(session.levelIndex - 1),
    };
  }

  /* -------------------------------- cheats ------------------------------- */

  hintCheat(): void {
    if (!this.guardInput() || this.session.over) {
      this.showMsg("Hint is only available while playing", true);
      return;
    }
    const move = this.session.hint(this.selectedPet);
    if (!move) {
      this.showMsg("No safe move from here - undo or restart", true);
      return;
    }
    this.selectedPet = move.pet;
    this.cursor = move.cell;
    this.render();
    this.flashHint();
    this.showMsg(`Hint: ${PETS[move.pet]?.name ?? "pet"} at ${coordName(move.cell)}`);
  }

  safeCheat(): void {
    if (!this.guardInput() || this.session.over) {
      this.showMsg("Safe place is only available while playing", true);
      return;
    }
    const move = this.session.safePlace(this.selectedPet);
    if (!move) {
      this.showMsg("No safe move from here - undo or restart", true);
      return;
    }
    if (this.session.board.includes(move.pet)) this.selectedPet = -1;
    this.render();
    this.showMsg(`Placed ${PETS[move.pet]?.name ?? "pet"} at ${coordName(move.cell)}`);
  }

  xrayCheat(): void {
    const on = this.session.toggleXray();
    this.render();
    this.showMsg(on ? "X-ray on - safe cells for the selected pet are highlighted" : "X-ray off");
  }

  undoCheat(): void {
    if (!this.session.undo()) {
      this.showMsg("Nothing to undo", true);
      return;
    }
    this.selectedPet = -1;
    this.render();
    this.showMsg("Last pet removed - run marked assisted");
  }

  solveCheat(): void {
    if (!this.guardInput()) return;
    if (!this.session.solve()) {
      this.showMsg("No solution from this board", true);
      return;
    }
    this.render();
  }

  /* ------------------------------ rendering ------------------------------ */

  private buildBoard(): void {
    for (let cell = 0; cell < BOARD_SIZE * BOARD_SIZE; cell += 1) {
      const hit = this.add
        .rectangle(0, 0, 10, 10, 0xffffff, 0.001)
        .setDepth(1)
        .setInteractive({ useHandCursor: true });
      hit.on("pointerdown", (pointer: Phaser.Input.Pointer) => this.handleCellPointer(cell, pointer));
      hit.on("pointerover", () => this.setCursor(cell));
      this.cellHits.push(hit);
    }
    for (let col = 0; col < BOARD_SIZE; col += 1) {
      const label = this.add
        .text(0, 0, "ABCDEF"[col] ?? "", pixelTextStyle(12, hex(COL.muted), { bold: true }))
        .setOrigin(0.5)
        .setDepth(2);
      this.colLabels.push(label);
    }
    for (let row = 0; row < BOARD_SIZE; row += 1) {
      const label = this.add
        .text(0, 0, String(row + 1), pixelTextStyle(12, hex(COL.muted), { bold: true }))
        .setOrigin(0.5)
        .setDepth(2);
      this.rowLabels.push(label);
    }
  }

  private buildTray(): void {
    for (let pet = 0; pet < PET_COUNT; pet += 1) {
      const hit = this.add
        .rectangle(0, 0, 10, 10, 0xffffff, 0.001)
        .setDepth(1)
        .setInteractive({ useHandCursor: true });
      hit.on("pointerdown", () => this.selectPet(pet));
      this.trayHits.push(hit);
      this.trayNames.push(
        this.add
          .text(0, 0, PETS[pet]?.name ?? "", pixelTextStyle(12, hex(COL.muted), { bold: true }))
          .setOrigin(0.5)
          .setDepth(2),
      );
      this.trayKeys.push(
        this.add
          .text(0, 0, String(pet + 1), pixelTextStyle(12, hex(COL.muted), { bold: true }))
          .setOrigin(0, 0)
          .setDepth(2),
      );
    }
  }

  private layout(): void {
    const width = this.scale.width;
    const height = this.scale.height;

    const padVisible =
      typeof matchMedia === "function" &&
      (matchMedia("(pointer: coarse)").matches ||
        matchMedia("(max-width: 639px)").matches ||
        matchMedia("(max-height: 480px)").matches);
    this.shell.setPadsVisible(padVisible);
    // The shared touch pad sits below the stage on coarse pointers.
    const padBand = padVisible ? Math.min(150, Math.max(84, Math.round(height * 0.18))) : 8;

    const margin = Math.max(6, Math.min(14, Math.round(width * 0.015)));
    const availH = Math.max(200, height - padBand - margin * 2);
    const winW = Math.max(240, Math.min(width - margin * 2, 760));
    const winH = Math.min(availH, 660);
    const winX = Math.round((width - winW) / 2);
    const winY = Math.round(margin + (availH - winH) / 2);

    const titleX = winX + 4;
    const titleY = winY + 4;
    const titleW = winW - 8;
    const innerX = winX + 10;
    const innerY = titleY + TITLE_H + 10;
    const innerW = winW - 20;
    const innerH = Math.max(100, winY + winH - 10 - innerY);

    const gap = Math.max(6, Math.min(10, Math.round(innerH * 0.02)));
    const statusH = 34;
    const statusY = innerY + innerH - statusH;
    const trayH = Math.max(52, Math.min(76, Math.round(innerH * 0.17)));
    const trayY = statusY - gap - trayH;

    const labelGap = 14;
    const wellPad = 6;
    const boardTop = innerY;
    const boardAvailH = Math.max(60, trayY - gap - boardTop);
    const cell = Math.max(
      16,
      2 *
        Math.floor(
          Math.min(
            (innerW - labelGap - wellPad * 2 - (BOARD_SIZE - 1) * 2) / BOARD_SIZE,
            (boardAvailH - labelGap - wellPad * 2 - (BOARD_SIZE - 1) * 2) / BOARD_SIZE,
            78,
          ) / 2,
        ),
    );
    const pitch = cell + 2;
    const gridW = BOARD_SIZE * cell + (BOARD_SIZE - 1) * 2;
    const boardW = gridW + wellPad * 2;
    const boardH = gridW + wellPad * 2;
    const boardX = Math.round(innerX + (innerW - boardW - labelGap) / 2 + labelGap);
    const boardY = boardTop + labelGap + Math.max(0, Math.floor((boardAvailH - labelGap - boardH) / 2));
    const gridX = boardX + wellPad;
    const gridY = boardY + wellPad;

    const trayX = innerX;
    const trayW = innerW;
    const tileW = Math.max(32, Math.floor((trayW - TRAY_PAD * 2 - TILE_GAP * (PET_COUNT - 1)) / PET_COUNT));
    const tileH = Math.max(24, trayH - TRAY_PAD * 2);
    const tilesW = PET_COUNT * tileW + (PET_COUNT - 1) * TILE_GAP;
    const tilesX = trayX + Math.floor((trayW - tilesW) / 2);
    const tilesY = trayY + TRAY_PAD;

    const statusX = innerX;
    const statusW = innerW;

    this.metrics = {
      width,
      height,
      winX,
      winY,
      winW,
      winH,
      titleX,
      titleY,
      titleW,
      innerX,
      innerY,
      innerW,
      innerH,
      boardX,
      boardY,
      boardW,
      boardH,
      gridX,
      gridY,
      gridW,
      cell,
      pitch,
      trayX,
      trayY,
      trayW,
      trayH,
      tileW,
      tileH,
      tilesX,
      tilesY,
      statusX,
      statusY,
      statusW,
      statusH,
    };

    this.titleText?.setPosition(titleX + 22, titleY + Math.floor(TITLE_H / 2));
    this.titleMeta?.setPosition(titleX + titleW - 6, titleY + Math.floor(TITLE_H / 2));

    for (let col = 0; col < BOARD_SIZE; col += 1) {
      this.colLabels[col]?.setPosition(gridX + col * pitch + Math.floor(cell / 2), boardY - 7);
    }
    for (let row = 0; row < BOARD_SIZE; row += 1) {
      this.rowLabels[row]?.setPosition(boardX - 7, gridY + row * pitch + Math.floor(cell / 2));
    }

    for (let cellIndexValue = 0; cellIndexValue < this.cellHits.length; cellIndexValue += 1) {
      const hit = this.cellHits[cellIndexValue];
      if (!hit) continue;
      hit.setPosition(
        gridX + cellCol(cellIndexValue) * pitch + Math.floor(cell / 2),
        gridY + cellRow(cellIndexValue) * pitch + Math.floor(cell / 2),
      );
      hit.setSize(cell, cell);
      this.syncHitArea(hit, cell, cell);
    }

    for (let pet = 0; pet < this.trayHits.length; pet += 1) {
      const hit = this.trayHits[pet];
      if (!hit) continue;
      hit.setPosition(tilesX + pet * (tileW + TILE_GAP) + Math.floor(tileW / 2), tilesY + Math.floor(tileH / 2));
      hit.setSize(tileW, tileH);
      this.syncHitArea(hit, tileW, tileH);
      this.trayNames[pet]?.setPosition(
        tilesX + pet * (tileW + TILE_GAP) + Math.floor(tileW / 2),
        tilesY + tileH - 9,
      );
      this.trayNames[pet]?.setVisible(tileW >= 56);
      this.trayKeys[pet]?.setPosition(tilesX + pet * (tileW + TILE_GAP) + 5, tilesY + 3);
    }

    this.msgText?.setPosition(statusX + 8, statusY + 4);
    this.msgText?.setWordWrapWidth(Math.max(160, statusW - 16));

    this.drawChrome();
    this.render();
  }

  /** Shape.setSize does not resize the interactive hit area, so sync it. */
  private syncHitArea(hit: Phaser.GameObjects.Rectangle, width: number, height: number): void {
    const input = hit.input;
    if (input?.hitArea instanceof Phaser.Geom.Rectangle) input.hitArea.setSize(width, height);
  }

  private drawChrome(): void {
    const g = this.chrome;
    if (!g) return;
    const m = this.metrics;
    g.clear();
    this.desktop?.setPosition(0, 0).setSize(m.width, m.height);

    // Silver application window: hard shadow, raised frame, inner highlight.
    hardShadow(g, m.winX, m.winY, m.winW, m.winH, 3);
    bevelRect(g, m.winX, m.winY, m.winW, m.winH, {
      fill: COL.frame,
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 2,
    });
    bevelRect(g, m.winX + 2, m.winY + 2, m.winW - 4, m.winH - 4, {
      fill: COL.frame,
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 1,
    });

    // Navy title bar with a stamped pet mark and a groove underneath.
    pixelRect(g, m.titleX, m.titleY, m.titleW, TITLE_H, COL.title);
    pixelRect(g, m.titleX, m.titleY + TITLE_H - 1, m.titleW, 1, COL.titleDeep);
    pixelRect(g, m.titleX, m.titleY + TITLE_H, m.titleW, 1, COL.frameDark);
    pixelRect(g, m.titleX, m.titleY + TITLE_H + 1, m.titleW, 1, COL.frameLight);
    stampSprite(
      g,
      TITLE_MARK.rows,
      TITLE_MARK.palette,
      m.titleX + 10,
      m.titleY + Math.floor(TITLE_H / 2),
      1,
    );

    // Board well: sunken silver with a light dither weave.
    wellRect(g, m.boardX, m.boardY, m.boardW, m.boardH, COL.well, {
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 2,
    });
    ditherFill(
      g,
      m.boardX + 2,
      m.boardY + 2,
      m.boardW - 4,
      m.boardH - 4,
      COL.well,
      COL.frame,
      DITHER.check25,
      4,
    );

    // Pet keypad tray: sunken silver with the same weave.
    wellRect(g, m.trayX, m.trayY, m.trayW, m.trayH, COL.well, {
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 2,
    });
    ditherFill(
      g,
      m.trayX + 2,
      m.trayY + 2,
      m.trayW - 4,
      m.trayH - 4,
      COL.well,
      COL.frame,
      DITHER.check25,
      4,
    );

    // Status line under the tray.
    wellRect(g, m.statusX, m.statusY, m.statusW, m.statusH, COL.paper, {
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 2,
    });
  }

  private render(): void {
    this.renderBoard();
    this.renderTray();
    this.updateHud();
  }

  private renderBoard(): void {
    const g = this.boardG;
    if (!g) return;
    if (this.selectedPet >= 0 && this.session.board.includes(this.selectedPet)) this.selectedPet = -1;
    this.recomputeXray();
    g.clear();

    const m = this.metrics;
    const cell = m.cell;
    const pitch = m.pitch;
    const scale = Math.max(1, Math.min(4, Math.round((cell - 14) / 12)));
    const flashOn = this.flashCell >= 0 && Math.floor(this.flashState.phase) % 2 === 1;
    const hintOn = this.hintTween === null || Math.floor(this.hintState.phase) % 2 === 0;

    for (let index = 0; index < this.cellHits.length; index += 1) {
      const x = m.gridX + cellCol(index) * pitch;
      const y = m.gridY + cellRow(index) * pitch;
      const pet = this.session.board[index] ?? -1;
      const given = this.session.isGiven(index);

      if (given) {
        bevelRect(g, x, y, cell, cell, {
          fill: COL.given,
          light: COL.frameLight,
          dark: COL.frameDark,
          thickness: 2,
        });
      } else {
        wellRect(g, x, y, cell, cell, COL.paper, {
          light: COL.frameLight,
          dark: COL.frameDark,
          thickness: 2,
        });
        if (pet < 0 && this.xraySet.has(index)) {
          ditherFill(g, x + 2, y + 2, cell - 4, cell - 4, COL.paper, COL.accent, DITHER.check25, 2);
        }
      }

      if (pet >= 0) {
        stampSprite(
          g,
          PET_SPRITES[pet]?.rows ?? [],
          petPalette(pet, given ? "given" : "normal"),
          x + Math.floor(cell / 2),
          y + Math.floor(cell / 2),
          scale,
        );
      }

      if (flashOn && this.flashCell === index) {
        pixelRect(g, x + 2, y + 2, cell - 4, cell - 4, COL.bad);
        if (pet >= 0) {
          stampSprite(
            g,
            PET_SPRITES[pet]?.rows ?? [],
            petPalette(pet, "flash"),
            x + Math.floor(cell / 2),
            y + Math.floor(cell / 2),
            scale,
          );
        }
        this.drawBrackets(g, x, y, cell, cell, COL.badEdge, 1);
      } else if (this.cursor === index && !this.session.over) {
        this.drawBrackets(g, x, y, cell, cell, COL.select, 1);
      } else if (this.session.hintCell === index && hintOn) {
        this.drawBrackets(g, x, y, cell, cell, COL.hint, 3);
      } else if (this.session.lastCell === index) {
        this.drawBrackets(g, x, y, cell, cell, COL.ok, 3);
      }
    }

    // 2px box seams over the gutters, extended into the well padding.
    for (let row = BOX_ROWS; row < BOARD_SIZE; row += BOX_ROWS) {
      pixelRect(g, m.gridX - 2, m.gridY + row * pitch - 2, m.gridW + 4, 2, COL.titleDeep);
    }
    for (let col = BOX_COLS; col < BOARD_SIZE; col += BOX_COLS) {
      pixelRect(g, m.gridX + col * pitch - 2, m.gridY - 2, 2, m.gridW + 4, COL.titleDeep);
    }
  }

  private renderTray(): void {
    const g = this.trayG;
    if (!g) return;
    g.clear();
    const m = this.metrics;
    const scale = Math.max(1, Math.min(3, Math.round(Math.min(m.tileW * 0.5, m.tileH * 0.5) / 12)));

    for (let pet = 0; pet < PET_COUNT; pet += 1) {
      const x = m.tilesX + pet * (m.tileW + TILE_GAP);
      const y = m.tilesY;
      const used = this.session.board.includes(pet);
      const selected = this.selectedPet === pet;

      if (selected) {
        wellRect(g, x, y, m.tileW, m.tileH, COL.title, {
          light: COL.frameLight,
          dark: COL.frameDark,
          thickness: 2,
        });
      } else if (used) {
        bevelRect(g, x, y, m.tileW, m.tileH, {
          fill: COL.well,
          light: COL.frameLight,
          dark: COL.frameDark,
          thickness: 2,
        });
        ditherFill(g, x + 2, y + 2, m.tileW - 4, m.tileH - 4, COL.well, COL.gray, DITHER.check25, 2);
      } else {
        bevelRect(g, x, y, m.tileW, m.tileH, {
          fill: COL.frame,
          light: COL.frameLight,
          dark: COL.frameDark,
          thickness: 2,
        });
      }

      stampSprite(
        g,
        PET_SPRITES[pet]?.rows ?? [],
        petPalette(pet, selected ? "selected" : used ? "used" : "normal"),
        x + Math.floor(m.tileW / 2),
        y + Math.floor(m.tileH * 0.4),
        scale,
      );
      if (selected) this.drawBrackets(g, x, y, m.tileW, m.tileH, COL.select, 1);

      this.trayNames[pet]?.setColor(hex(selected ? COL.titleInk : used ? COL.gray : COL.muted));
      this.trayKeys[pet]?.setColor(hex(selected ? COL.titleInk : COL.muted));
    }
  }

  private drawBrackets(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    width: number,
    height: number,
    color: number,
    inset = 1,
  ): void {
    const t = 2;
    const len = Math.max(4, Math.min(12, Math.floor(Math.min(width, height) * 0.3)));
    const x0 = x + inset;
    const y0 = y + inset;
    const x1 = x + width - inset;
    const y1 = y + height - inset;
    pixelRect(g, x0, y0, len, t, color);
    pixelRect(g, x0, y0, t, len, color);
    pixelRect(g, x1 - len, y0, len, t, color);
    pixelRect(g, x1 - t, y0, t, len, color);
    pixelRect(g, x0, y1 - t, len, t, color);
    pixelRect(g, x0, y1 - len, t, len, color);
    pixelRect(g, x1 - len, y1 - t, len, t, color);
    pixelRect(g, x1 - t, y1 - len, t, len, color);
  }

  private recomputeXray(): void {
    const key = `${this.session.board.join(",")}|${this.selectedPet}|${this.session.xray ? 1 : 0}|${this.session.over ? 1 : 0}`;
    if (key === this.xrayKey) return;
    this.xrayKey = key;
    this.xraySet.clear();
    if (!this.session.xray || this.session.over || this.selectedPet < 0) return;
    if (this.session.board.includes(this.selectedPet)) return;
    for (const move of safeMoves(this.session.board)) {
      if (move.pet === this.selectedPet) this.xraySet.add(move.cell);
    }
  }

  private updateHud(): void {
    const level = this.session.levelIndex;
    this.shell.setChip("level", level > CAMPAIGN_LEVELS ? `${level}+` : String(level));
    this.shell.setChip("placed", `${this.session.placed}/6`);
    this.shell.setChip("time", formatTime(this.session.timeSec));
    this.shell.setChip("best", this.session.bestTimeSec > 0 ? formatTime(this.session.bestTimeSec) : "—");
    this.shell.setChip("assist", this.session.cheated ? "assisted" : "clean");
    this.titleMeta?.setText(
      level > CAMPAIGN_LEVELS ? `E${level - CAMPAIGN_LEVELS} · 6x6` : `LV ${level} · 6x6`,
    );
  }

  private announceLevel(): void {
    const level = this.session.levelIndex;
    const remaining = PET_COUNT - this.session.placed;
    const pets = `${remaining} pet${remaining === 1 ? "" : "s"}`;
    if (level > CAMPAIGN_LEVELS) this.showMsg(`Endless ${level} - place ${pets}.`);
    else this.showMsg(`Level ${level}/${CAMPAIGN_LEVELS} - place ${pets}.`);
  }

  private showMsg(text: string, error = false): void {
    if (!this.msgText) return;
    this.msgTimer?.remove(false);
    this.msgTimer = null;
    this.msgText.setText(text);
    this.msgText.setColor(hex(error ? COL.bad : COL.muted));
    if (!text) return;
    this.msgTimer = this.time.delayedCall(3200, () => {
      this.msgTimer = null;
      this.msgText?.setText("");
    });
  }

  /** Error feedback: the cell blinks maroon for a moment. */
  private flash(cell: number): void {
    this.flashCell = cell;
    this.flashState.phase = 0;
    this.tweens.killTweensOf(this.flashState);
    this.tweens.add({
      targets: this.flashState,
      phase: 3,
      duration: 360,
      ease: steppedEase,
      onUpdate: () => this.renderBoard(),
      onComplete: () => {
        this.flashCell = -1;
        this.flashState.phase = 0;
        this.renderBoard();
      },
    });
  }

  /** Hint feedback: the magenta brackets blink a few times. */
  private flashHint(): void {
    this.hintTween?.stop();
    this.hintState.phase = 0;
    this.hintTween = this.tweens.add({
      targets: this.hintState,
      phase: 4,
      duration: 1000,
      ease: steppedEase,
      onUpdate: () => this.renderBoard(),
      onComplete: () => {
        this.hintTween = null;
      },
    });
  }

  private handleWin(result: WinResult): void {
    this.updateHud();
    this.time.delayedCall(380, () => {
      if (!this.session.over || this.session.levelIndex !== result.level) return;
      const campaignDone = result.level === CAMPAIGN_LEVELS;
      const title = result.cheated
        ? "Solved with a cheat"
        : campaignDone
          ? "Campaign complete!"
          : result.level > CAMPAIGN_LEVELS
            ? `Endless ${result.level} complete`
            : "Level complete";
      const parts = [`Level ${result.level}`, formatTime(result.timeSec)];
      if (result.cheated) parts.push("assisted run - no record saved");
      else if (result.best) parts.push("new best time");
      this.shell.showDialog("result", {
        title,
        body: `${parts.join(" · ")}.`,
        actions: [
          { label: "Replay", onClick: () => this.restartLevel() },
          {
            label: campaignDone ? "Start endless" : "Next level",
            variant: "primary",
            onClick: () => this.nextLevel(),
          },
        ],
      });
    });
  }

  /* -------------------------------- input -------------------------------- */

  private bindInput(): void {
    const keyboard = this.input.keyboard;
    if (!keyboard) return;
    keyboard.on("keydown", (event: KeyboardEvent) => this.handleKey(event));
    keyboard.addCapture("UP,DOWN,LEFT,RIGHT,SPACE");
  }

  private guardInput(): boolean {
    return !this.shell.isPaused() && !this.shell.isDialogOpen();
  }

  private handleKey(event: KeyboardEvent): void {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) return;

    const key = event.key;
    const lower = key.length === 1 ? key.toLowerCase() : key;
    if (target instanceof HTMLElement && target.closest("button") && (key === "Enter" || key === " ")) return;
    const hit = (code: string, letter: string): boolean => event.code === code || lower === letter;

    if (hit("KeyH", "h") || key === "?") {
      event.preventDefault();
      this.toggleHelp();
      return;
    }
    if (hit("KeyC", "c")) {
      event.preventDefault();
      this.toggleCheats();
      return;
    }
    if (hit("KeyR", "r") && this.guardInput()) {
      event.preventDefault();
      this.restartLevel();
      return;
    }
    if (key === "Escape") {
      this.selectedPet = -1;
      this.render();
      return;
    }
    if (!this.guardInput()) return;

    if (key === "Enter" || key === " ") {
      event.preventDefault();
      if (this.session.over) this.nextLevel();
      else this.activateCell(this.cursor);
      return;
    }
    if (key >= "1" && key <= "6") {
      event.preventDefault();
      this.selectPet(Number(key) - 1);
      return;
    }
    if (key === "ArrowUp" || lower === "w") {
      event.preventDefault();
      this.moveCursor(-1, 0);
      return;
    }
    if (key === "ArrowDown" || lower === "s") {
      event.preventDefault();
      this.moveCursor(1, 0);
      return;
    }
    if (key === "ArrowLeft" || lower === "a") {
      event.preventDefault();
      this.moveCursor(0, -1);
      return;
    }
    if (key === "ArrowRight" || lower === "d") {
      event.preventDefault();
      this.moveCursor(0, 1);
      return;
    }
    if (key === "Backspace" || key === "Delete") {
      event.preventDefault();
      this.eraseAtCursor();
    }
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

  private setCursor(cell: number): void {
    if (this.cursor === cell) return;
    this.cursor = cell;
    this.renderBoard();
  }

  private moveCursor(dr: number, dc: number): void {
    if (!this.guardInput()) return;
    const row = (cellRow(this.cursor) + dr + BOARD_SIZE) % BOARD_SIZE;
    const col = (cellCol(this.cursor) + dc + BOARD_SIZE) % BOARD_SIZE;
    this.cursor = cellIndex(row, col);
    this.renderBoard();
  }

  private selectPet(pet: number): void {
    if (!this.guardInput() || this.session.over) return;
    if (this.session.board.includes(pet)) {
      this.showMsg(`${PETS[pet]?.name ?? "That pet"} is already placed`);
      return;
    }
    this.selectedPet = this.selectedPet === pet ? -1 : pet;
    this.render();
  }

  private handleCellPointer(cell: number, pointer: Phaser.Input.Pointer): void {
    if (pointer.rightButtonDown()) {
      this.removeAt(cell);
      return;
    }
    this.activateCell(cell);
  }

  private activateCell(cell: number): void {
    if (!this.guardInput() || this.session.over) return;
    this.cursor = cell;

    if ((this.session.board[cell] ?? -1) >= 0) {
      this.removeAt(cell);
      return;
    }
    if (this.selectedPet < 0) {
      this.showMsg("Pick a pet from the tray first");
      this.render();
      return;
    }
    const check = this.session.place(cell, this.selectedPet);
    if (!check.ok) {
      this.flash(cell);
      this.showMsg(check.reason, true);
      this.render();
      return;
    }
    if (this.session.board.includes(this.selectedPet)) this.selectedPet = -1;
    this.render();
    if (this.session.deadEnd && !this.session.over) {
      this.showMsg("No valid moves left - remove a pet or restart.", true);
    }
  }

  private removeAt(cell: number): void {
    if (!this.guardInput()) return;
    if (this.session.isGiven(cell)) {
      this.showMsg("This pet is fixed for this level");
      return;
    }
    if ((this.session.board[cell] ?? -1) < 0) {
      this.showMsg("Nothing to remove here");
      return;
    }
    if (this.session.remove(cell)) {
      this.selectedPet = -1;
      this.render();
      this.showMsg("Pet removed");
    }
  }

  private eraseAtCursor(): void {
    if (!this.guardInput()) return;
    if ((this.session.board[this.cursor] ?? -1) >= 0) {
      this.removeAt(this.cursor);
      return;
    }
    const last = this.session.moves[this.session.moves.length - 1];
    if (last) this.removeAt(last.cell);
    else this.showMsg("Nothing to remove");
  }

  private afterRebuild(): void {
    this.xrayKey = "";
    this.render();
    this.announceLevel();
  }
}
