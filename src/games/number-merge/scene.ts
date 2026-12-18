/*
 * Phaser view for number-merge. Rules, scoring and campaign state live in
 * logic.ts/session.ts; this file draws the OS 9x puzzle window - a silver
 * frame on a dithered teal desktop, a sunken block tray with cell wells,
 * beveled VGA tile slabs, HUD wells and stepped merge effects - and wires
 * pointer, keyboard and touch-pad input into the session.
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
  stampSprite,
  wellRect,
  type PixelTextSize,
} from "../../engine/pixel";
import { cheatAction, cheatSection, type CheatLevelNav } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import { COLS, ROWS, height, resolveDrop } from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { type GameMode, NumberMergeSession } from "./session";

const C = cartridge("number-merge");

/* OS 9x chrome roles: teal desktop, silver window, navy title, paper wells. */
const COL = {
  desktop: VGA.teal,
  desktopDeep: MIX.deepTeal,
  chrome: VGA.silver,
  chromeLight: VGA.white,
  chromeDark: MIX.inkMuted,
  paper: VGA.white,
  ink: VGA.black,
  muted: MIX.inkMuted,
  title: VGA.navy,
  titleDeep: MIX.deepNavy,
  titleInk: VGA.white,
  tray: MIX.deepNavy,
  trayDeep: MIX.night,
  socket: VGA.black,
  socketEdge: MIX.deepGray,
  socketLight: MIX.inkMuted,
  accent: C.accent,
  reward: C.reward,
  danger: VGA.red,
  dangerDeep: VGA.maroon,
  warn: VGA.yellow,
  warnDeep: MIX.deepOlive,
} as const;

const TITLE_H = 22;
const DESKTOP_KEY = "number-merge-desktop";
const HUD_LABELS = ["SCORE", "BEST", "NEXT"] as const;

/** Two block clusters joined by a diamond: the merge mark. */
const TITLE_ICON: readonly string[] = [
  "XX...XX",
  "XXX.XXX",
  ".XX.XX.",
  "..XXX..",
  ".XX.XX.",
  "XXX.XXX",
  "XX...XX",
];

/** Per-value VGA slab: face, bevel light, bevel shade and number ink. */
interface TileSkin {
  fill: number;
  light: number;
  dark: number;
  ink: number;
}

/* A hue ramp from paper to purple, so tile value reads at a glance. */
const TILE_SKINS: Record<number, TileSkin> = {
  2: { fill: VGA.white, light: VGA.white, dark: VGA.silver, ink: VGA.black },
  4: { fill: MIX.silverLight, light: VGA.white, dark: VGA.gray, ink: VGA.black },
  8: { fill: VGA.yellow, light: VGA.white, dark: VGA.olive, ink: VGA.black },
  16: { fill: MIX.brownLight, light: VGA.white, dark: MIX.brown, ink: VGA.black },
  32: { fill: MIX.brown, light: MIX.brownLight, dark: MIX.deepMaroon, ink: VGA.white },
  64: { fill: VGA.olive, light: VGA.yellow, dark: MIX.deepOlive, ink: VGA.white },
  128: { fill: VGA.green, light: VGA.lime, dark: MIX.deepGreen, ink: VGA.white },
  256: { fill: VGA.teal, light: VGA.cyan, dark: MIX.deepTeal, ink: VGA.white },
  512: { fill: VGA.cyan, light: VGA.white, dark: VGA.teal, ink: VGA.black },
  1024: { fill: VGA.blue, light: VGA.cyan, dark: VGA.navy, ink: VGA.white },
  2048: { fill: VGA.magenta, light: VGA.white, dark: VGA.purple, ink: VGA.black },
};

const TILE_FALLBACK: TileSkin = {
  fill: VGA.purple,
  light: VGA.magenta,
  dark: MIX.deepPurple,
  ink: VGA.white,
};

function tileSkin(value: number): TileSkin {
  return TILE_SKINS[value] ?? TILE_FALLBACK;
}

const TILE_TEXT_STEPS: readonly PixelTextSize[] = [32, 24, 16, 14, 12];

/** Largest tested pixel-font step that fits the tile at this cell size. */
function tileTextSize(value: number, size: number): PixelTextSize {
  const digits = String(value).length;
  const factor = digits >= 5 ? 0.3 : digits === 4 ? 0.38 : digits === 3 ? 0.46 : 0.55;
  const fit = Math.floor(size * factor);
  for (const step of TILE_TEXT_STEPS) if (step <= fit) return step;
  return 12;
}

/** Four-frame stepped ease; the design system has no smooth curves. */
const steppedEase = (t: number): number => Math.floor(t * 4) / 4;

interface WellBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface Layout {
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
  hudY: number;
  hudH: number;
  wells: WellBox[];
  spawnY: number;
  spawnSize: number;
  trayX: number;
  trayY: number;
  trayW: number;
  trayH: number;
  statusY: number;
  statusH: number;
  left: number;
  top: number;
  cell: number;
  gap: number;
}

function defaultLayout(): Layout {
  return {
    width: 800,
    height: 600,
    winX: 0,
    winY: 0,
    winW: 800,
    winH: 600,
    titleX: 4,
    titleY: 4,
    titleW: 792,
    innerX: 10,
    innerY: 36,
    innerW: 780,
    innerH: 554,
    hudY: 36,
    hudH: 40,
    wells: [],
    spawnY: 100,
    spawnSize: 32,
    trayX: 0,
    trayY: 120,
    trayW: 400,
    trayH: 400,
    statusY: 570,
    statusH: 20,
    left: 100,
    top: 140,
    cell: 48,
    gap: 6,
  };
}

interface Cell {
  c: number;
  r: number;
}

/** Phaser view for number-merge; rules live in logic.ts and session.ts. */
export class NumberMergeScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly session: NumberMergeSession;
  private desktop: Phaser.GameObjects.TileSprite | null = null;
  private chromeGfx: Phaser.GameObjects.Graphics | null = null;
  private boardGfx: Phaser.GameObjects.Graphics | null = null;
  private fxGfx: Phaser.GameObjects.Graphics | null = null;
  private tileLayer: Phaser.GameObjects.Container | null = null;
  private fxLayer: Phaser.GameObjects.Container | null = null;
  private titleText: Phaser.GameObjects.Text | null = null;
  private titleMeta: Phaser.GameObjects.Text | null = null;
  private statusText: Phaser.GameObjects.Text | null = null;
  private readonly hudLabels: Phaser.GameObjects.Text[] = [];
  private readonly hudValues: Phaser.GameObjects.Text[] = [];
  private layoutInfo: Layout = defaultLayout();
  private padsVisible = false;
  private aim = 2;
  private eraseMode = false;
  private hoverCell: Cell | null = null;
  private hintColumn = -1;
  private hintTimer: Phaser.Time.TimerEvent | null = null;
  private toast: Phaser.GameObjects.Container | null = null;
  private toastTween: Phaser.Tweens.Tween | null = null;
  private fxTweens: Phaser.Tweens.Tween[] = [];
  private seenMove = -1;
  private resultShown = false;

  constructor(shell: GameShell) {
    super("number-merge");
    this.shell = shell;
    this.session = new NumberMergeSession({
      onChange: () => this.refresh(),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(COL.desktop);
    this.desktop = this.add
      .tileSprite(
        0,
        0,
        10,
        10,
        patternTexture(this, DESKTOP_KEY, COL.desktop, COL.desktopDeep, DITHER.check50, 2),
      )
      .setOrigin(0, 0)
      .setDepth(-1);

    this.chromeGfx = this.add.graphics().setDepth(0);
    this.boardGfx = this.add.graphics().setDepth(1);
    this.tileLayer = this.add.container(0, 0).setDepth(2);
    this.fxGfx = this.add.graphics().setDepth(3);
    this.fxLayer = this.add.container(0, 0).setDepth(4);

    this.titleText = this.add
      .text(0, 0, "NUMBER MERGE.EXE", pixelTextStyle(12, hex(COL.titleInk), { bold: true }))
      .setOrigin(0, 0.5)
      .setDepth(5);
    this.titleMeta = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(COL.titleInk)))
      .setOrigin(1, 0.5)
      .setDepth(5);

    for (const label of HUD_LABELS) {
      this.hudLabels.push(
        this.add
          .text(0, 0, label, pixelTextStyle(12, hex(COL.muted), { bold: true }))
          .setOrigin(0, 0)
          .setDepth(5),
      );
      this.hudValues.push(
        this.add
          .text(0, 0, "", pixelTextStyle(24, hex(COL.ink), { family: "display" }))
          .setOrigin(0, 0)
          .setDepth(5),
      );
    }

    this.statusText = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(COL.muted), { bold: true }))
      .setOrigin(0, 0.5)
      .setDepth(5);

    this.bindInput();
    this.scale.on("resize", this.handleResize, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.handleResize, this);
      this.input.keyboard?.removeAllListeners();
      this.hintTimer?.remove(false);
    });

    this.updateHud();
    this.renderBoard(false);
    this.showModes();
  }

  update(): void {
    const pressedLeft = this.shell.consumePress(0, "left");
    const pressedRight = this.shell.consumePress(0, "right");
    const pressedDrop = this.shell.consumePress(0, "drop");
    const pressedDown = this.shell.consumePress(0, "down");
    const pressedModes = this.shell.consumePress(0, "modes");
    this.shell.consumePress(0, "up");
    if (pressedModes && !this.shell.isDialogOpen()) {
      this.showModes();
      return;
    }
    if (!this.canAim()) return;
    if (pressedLeft) this.aimBy(-1);
    if (pressedRight) this.aimBy(1);
    if (pressedDrop || pressedDown) this.drop(this.aim);
  }

  /* ------------------------------------------------------------ public API */

  showHelp(): void {
    this.shell.showDialog("help", {
      title: "How to play",
      wide: true,
      body: helpBody(),
      actions: [{ label: "Got it", variant: "primary" }],
    });
  }

  showCheats(): void {
    const close = (run: () => void): void => {
      this.shell.hideDialog("cheats");
      run();
    };
    const values = [2, 4, 8, 16, 32, 64, 128, 256, 512, 1024];
    this.shell.showCheats(() => ({
      note: "Casual helpers for offline play. Using one marks the run and disables best-score saving.",
      sections: [
        cheatSection("actions", "Actions", [
          cheatAction("undo", "Undo last move", () => close(() => this.undoCheat())),
          cheatAction("hint", "Hint: best column", () => close(() => this.doHint())),
          cheatAction("erase", "Erase a block", () => close(() => this.enterErase())),
        ]),
        cheatSection(
          "next",
          "Set the next block",
          values.map((value) =>
            cheatAction(`next-${value}`, String(value), () => this.session.setNext(value), {
              variant: this.session.currentBlock === value ? "primary" : undefined,
            }),
          ),
        ),
      ],
    }));
  }

  setPaused(paused: boolean): void {
    if (paused) {
      this.eraseMode = false;
      this.hoverCell = null;
      this.scene.pause();
    } else {
      this.scene.resume();
    }
    this.updateStatus();
  }

  restartRun(): void {
    this.resetView();
    this.session.restart();
    this.refresh();
  }

  /** Pause menu: wipes progress and starts the campaign over at level 1. */
  newGame(): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.shell.hideDialog("modes");
    this.resetView();
    this.session.newGame();
    this.refresh();
  }

  /** Loads an arbitrary campaign level for practice; progress is never saved. */
  loadLevel(index: number): void {
    this.shell.hideDialog("result");
    this.resetView();
    this.session.cheatJump(Math.max(1, Math.floor(index)));
    this.refresh();
  }

  /** Level block for the shared cheat menu. */
  cheatLevels(): CheatLevelNav {
    const session = this.session;
    const level = session.mode === "campaign" ? session.level : 1;
    return {
      level,
      hint: `Campaign levels 1-${CAMPAIGN_LEVELS}, endless 101+. Jumps are practice runs.`,
      select: (value) => this.loadLevel(value),
      next: () => this.loadLevel(level + 1),
      prev: () => this.loadLevel(level - 1),
    };
  }

  /* --------------------------------------------------------------- rendering */

  private handleResize(): void {
    this.renderBoard(false);
  }

  private refresh(): void {
    const last = this.session.lastMove;
    const animate = last !== null && last.moves !== this.seenMove;
    this.renderBoard(animate);
    if (last) this.seenMove = last.moves;
    this.updateHud();
    this.updateResult();
  }

  private updateHud(): void {
    const session = this.session;
    const level =
      session.mode === "campaign"
        ? session.level <= CAMPAIGN_LEVELS
          ? `${session.level}/${CAMPAIGN_LEVELS}`
          : `Endless ${session.level}`
        : "Endless";
    this.shell.setChip("level", level);
    this.shell.setChip("score", String(session.score));
    this.shell.setChip("best", String(Math.max(session.bestScore, session.score)));
    this.shell.setChip("goal", String(session.target));
    this.shell.setChip("next", String(session.currentBlock));

    this.hudValues[0]?.setText(String(session.score));
    this.hudValues[1]?.setText(String(Math.max(session.bestScore, session.score)));
    this.hudValues[2]?.setText(String(session.currentBlock));
    this.titleMeta?.setText(
      session.mode === "campaign"
        ? `LV ${session.level} \u00b7 GOAL ${session.target}`
        : `ENDLESS \u00b7 GOAL ${session.target}`,
    );
  }

  private updateResult(): void {
    if (this.session.status === "playing") {
      this.resultShown = false;
      return;
    }
    if (this.resultShown) return;
    this.resultShown = true;
    this.time.delayedCall(350, () => {
      if (this.session.status === "over" && !this.shell.isDialogOpen()) this.showResult();
    });
  }

  private showResult(): void {
    const session = this.session;
    const won = session.outcome === "target";
    const title = won ? (session.mode === "campaign" ? "Level clear!" : "You win!") : "Game over";
    const reason = won
      ? `You built the ${session.target} tile.`
      : session.outcome === "overflow"
        ? "A block overflowed above the top row."
        : "The tower is completely full.";
    const suffix = session.cheated ? " Cheats were used this run." : "";
    const body = `${reason} Score ${session.score} \u00b7 Best tile ${session.bestTile}.${suffix}`;

    const actions: Array<{ label: string; variant?: "primary"; onClick: () => void }> = [];
    if (won) {
      actions.push({
        label: session.mode === "campaign" ? "Next level" : "Play again",
        variant: "primary",
        onClick: () => {
          this.resetView();
          if (session.mode === "campaign") session.nextLevel();
          else session.startEndless();
          this.refresh();
        },
      });
    } else {
      actions.push({
        label: "Retry",
        variant: "primary",
        onClick: () => {
          this.resetView();
          session.restart();
          this.refresh();
        },
      });
    }
    if (won && session.mode === "campaign") {
      actions.push({
        label: "Replay",
        onClick: () => {
          this.resetView();
          session.restart();
          this.refresh();
        },
      });
    }
    actions.push({ label: "Modes", onClick: () => this.showModes() });

    this.shell.showDialog("result", { title, body, actions });
  }

  private renderBoard(animate: boolean): void {
    const tiles = this.tileLayer;
    const fx = this.fxLayer;
    const board = this.boardGfx;
    const fxg = this.fxGfx;
    if (!tiles || !fx || !board || !fxg) return;

    for (const tween of this.fxTweens) tween.stop();
    this.fxTweens = [];
    tiles.removeAll(true);
    fx.removeAll(true);

    const layout = this.computeLayout();
    this.layoutInfo = layout;

    this.drawChrome(layout);
    this.drawBoard(layout);
    fxg.clear();
    this.drawSpawn(layout);
    this.drawTiles(layout, animate);
    this.drawGhost(layout);
    this.drawEraseHover(layout);
    if (animate) this.playOverflow(layout);
    this.layoutTexts(layout);
    this.updateStatus();
  }

  /* ----------------------------------------------------------------- layout */

  private computeLayout(): Layout {
    const width = this.scale.width;
    const heightPx = this.scale.height;
    const padVisible =
      typeof matchMedia === "function" &&
      (matchMedia("(pointer: coarse)").matches ||
        matchMedia("(max-width: 639px)").matches ||
        matchMedia("(max-height: 480px)").matches);
    if (this.padsVisible !== padVisible) {
      this.padsVisible = padVisible;
      this.shell.setPadsVisible(padVisible);
    }
    // The shared touch pad sits below the stage on coarse pointers.
    const padBand = padVisible ? Math.min(150, Math.max(84, Math.round(heightPx * 0.18))) : 8;

    const margin = Math.max(4, Math.min(12, Math.round(width * 0.015)));
    const availH = Math.max(180, heightPx - padBand - margin * 2);
    const winW = Math.max(240, Math.min(width - margin * 2, 440));
    const winH = Math.max(180, Math.min(availH, 700));
    const winX = Math.round((width - winW) / 2);
    const winY = Math.round(margin + (availH - winH) / 2);

    const titleX = winX + 4;
    const titleY = winY + 4;
    const titleW = winW - 8;
    const innerX = winX + 10;
    const innerY = titleY + TITLE_H + 8;
    const innerW = winW - 20;
    const innerH = Math.max(80, winY + winH - 10 - innerY);

    const compact = innerH < 340;
    const hudH = compact ? 32 : 40;
    const statusH = compact ? 18 : 22;
    const gap = Math.max(4, Math.min(8, Math.round(innerH * 0.018)));
    const hudY = innerY;
    const statusY = innerY + innerH - statusH;

    const wellGap = 6;
    const wellW = Math.floor((innerW - wellGap * (HUD_LABELS.length - 1)) / HUD_LABELS.length);
    const wells: WellBox[] = [];
    for (let index = 0; index < HUD_LABELS.length; index += 1) {
      wells.push({ x: innerX + index * (wellW + wellGap), y: hudY, w: wellW, h: hudH });
    }

    const hudBottom = hudY + hudH;
    const spawnZone = Math.max(24, Math.min(56, Math.round(innerH * 0.09)));
    const spawnY = hudBottom + gap + Math.floor(spawnZone / 2);
    const trayTop = hudBottom + gap + spawnZone;
    const trayBottom = statusY - gap;
    const trayAvailH = Math.max(60, trayBottom - trayTop);
    const trayAvailW = innerW;
    const trayPad = 8;

    const fitCell = (cellGap: number): number =>
      Math.floor(
        Math.min(
          (trayAvailW - trayPad * 2 - cellGap * (COLS - 1)) / COLS,
          (trayAvailH - trayPad * 2 - cellGap * (ROWS - 1)) / ROWS,
          88,
        ),
      );
    let cellGap = 4;
    let cell = Math.max(4, fitCell(cellGap));
    cellGap = Math.max(3, Math.min(6, Math.round(cell * 0.1)));
    cell = Math.max(4, fitCell(cellGap));

    const gridW = COLS * cell + (COLS - 1) * cellGap;
    const gridH = ROWS * cell + (ROWS - 1) * cellGap;
    const left = Math.round(innerX + (innerW - gridW) / 2);
    const top = Math.round(trayTop + (trayAvailH - gridH) / 2);
    const spawnSize = Math.max(14, Math.min(Math.round(cell * 0.72), spawnZone - 6));

    return {
      width,
      height: heightPx,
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
      hudY,
      hudH,
      wells,
      spawnY,
      spawnSize,
      trayX: left - trayPad,
      trayY: top - trayPad,
      trayW: gridW + trayPad * 2,
      trayH: gridH + trayPad * 2,
      statusY,
      statusH,
      left,
      top,
      cell,
      gap: cellGap,
    };
  }

  private layoutTexts(layout: Layout): void {
    this.titleText?.setPosition(layout.titleX + 18, layout.titleY + Math.floor(TITLE_H / 2));
    this.titleMeta?.setPosition(layout.titleX + layout.titleW - 6, layout.titleY + Math.floor(TITLE_H / 2));

    this.hudLabels.forEach((text, index) => {
      const well = layout.wells[index];
      text.setVisible(Boolean(well));
      if (well) text.setPosition(well.x + 6, well.y + 4);
    });
    this.hudValues.forEach((text, index) => {
      const well = layout.wells[index];
      text.setVisible(Boolean(well));
      if (!well) return;
      text.setFontSize(layout.hudH >= 38 ? 24 : 16);
      text.setPosition(well.x + 6, well.y + (layout.hudH >= 38 ? 15 : 13));
    });

    this.statusText?.setPosition(layout.innerX + 8, layout.statusY + Math.floor(layout.statusH / 2));
  }

  /* ----------------------------------------------------------------- chrome */

  private drawChrome(layout: Layout): void {
    const g = this.chromeGfx;
    if (!g) return;
    g.clear();
    this.desktop?.setPosition(0, 0).setSize(layout.width, layout.height);

    // Silver application window: hard shadow, raised frame, inner highlight.
    hardShadow(g, layout.winX, layout.winY, layout.winW, layout.winH, 3);
    bevelRect(g, layout.winX, layout.winY, layout.winW, layout.winH, {
      fill: COL.chrome,
      light: COL.chromeLight,
      dark: COL.chromeDark,
      thickness: 2,
    });
    bevelRect(g, layout.winX + 2, layout.winY + 2, layout.winW - 4, layout.winH - 4, {
      fill: COL.chrome,
      light: COL.chromeLight,
      dark: COL.chromeDark,
      thickness: 1,
    });

    // Navy title bar with a stamped merge mark and a groove underneath.
    pixelRect(g, layout.titleX, layout.titleY, layout.titleW, TITLE_H, COL.title);
    pixelRect(g, layout.titleX, layout.titleY + TITLE_H - 1, layout.titleW, 1, COL.titleDeep);
    pixelRect(g, layout.titleX, layout.titleY + TITLE_H, layout.titleW, 1, COL.chromeDark);
    pixelRect(g, layout.titleX, layout.titleY + TITLE_H + 1, layout.titleW, 1, COL.chromeLight);
    stampSprite(
      g,
      TITLE_ICON,
      { X: COL.titleInk },
      layout.titleX + 9,
      layout.titleY + Math.floor(TITLE_H / 2),
      1,
    );

    // Sunken HUD wells: score, best and next block.
    for (const well of layout.wells) {
      wellRect(g, well.x, well.y, well.w, well.h, COL.paper, {
        light: COL.chromeLight,
        dark: COL.chromeDark,
        thickness: 2,
      });
    }

    // Status line under the board.
    wellRect(g, layout.innerX, layout.statusY, layout.innerW, layout.statusH, COL.paper, {
      light: COL.chromeLight,
      dark: COL.chromeDark,
      thickness: 2,
    });
  }

  private drawBoard(layout: Layout): void {
    const g = this.boardGfx;
    if (!g) return;
    g.clear();

    const { left, top, cell, gap, trayX, trayY, trayW, trayH } = layout;
    const board = this.session.board;
    const playing = this.session.status === "playing";
    const aiming = this.canAim();

    // Raised silver bezel around a sunken, dithered screen tray.
    bevelRect(g, trayX, trayY, trayW, trayH, {
      fill: COL.chrome,
      light: COL.chromeLight,
      dark: COL.chromeDark,
      thickness: 2,
    });
    wellRect(g, trayX + 4, trayY + 4, trayW - 8, trayH - 8, COL.tray, {
      light: COL.chromeLight,
      dark: COL.chromeDark,
      thickness: 2,
    });
    ditherFill(g, trayX + 6, trayY + 6, trayW - 12, trayH - 12, COL.tray, COL.trayDeep, DITHER.check25, 4);

    for (let c = 0; c < COLS; c += 1) {
      const stack = height(board, c);
      const full = stack >= ROWS;
      const near = !full && stack >= ROWS - 1;
      const aim = playing && aiming && c === this.aim;
      const hint = c === this.hintColumn;
      const x = left + c * (cell + gap);

      for (let r = 0; r < ROWS; r += 1) {
        const y = top + (ROWS - 1 - r) * (cell + gap);
        let frame: number = COL.socketEdge;
        let fill: number = COL.socket;
        let lip: number = COL.socketLight;
        if (aim) {
          frame = COL.accent;
          fill = COL.title;
          lip = COL.accent;
        }
        if (near) {
          frame = COL.warn;
          fill = COL.warnDeep;
          lip = COL.warn;
        }
        if (full) {
          frame = COL.danger;
          fill = COL.dangerDeep;
          lip = COL.danger;
        }
        if (hint) frame = COL.reward;

        // Coloured 1px frame doubles as the column state stripe.
        pixelRect(g, x, y, cell, cell, frame);
        bevelRect(g, x + 1, y + 1, Math.max(1, cell - 2), Math.max(1, cell - 2), {
          raised: false,
          fill,
          light: lip,
          dark: VGA.black,
          thickness: 1,
        });
      }
    }

    // Aim caret riding the tray bezel; the hint overrides it in yellow.
    const caretColor = this.hintColumn >= 0 ? COL.reward : COL.accent;
    const caretCol = this.hintColumn >= 0 ? this.hintColumn : this.aim;
    if (playing && (aiming || this.hintColumn >= 0)) {
      const cx = left + caretCol * (cell + gap) + Math.floor(cell / 2);
      fillPolygon(
        g,
        [
          [cx - 4, trayY - 6],
          [cx + 4, trayY - 6],
          [cx, trayY - 1],
        ],
        caretColor,
      );
    }
  }

  /* -------------------------------------------------------------- tile layer */

  private drawTiles(layout: Layout, animate: boolean): void {
    const tiles = this.tileLayer;
    if (!tiles) return;
    const board = this.session.board;
    const last = animate ? this.session.lastMove : null;
    let fallNode: Phaser.GameObjects.Container | null = null;
    let popNode: Phaser.GameObjects.Container | null = null;

    for (let c = 0; c < COLS; c += 1) {
      for (let r = 0; r < ROWS; r += 1) {
        const value = board[c]?.[r] ?? 0;
        if (!value) continue;
        const x = layout.left + c * (layout.cell + layout.gap) + Math.floor(layout.cell / 2);
        const y = layout.top + (ROWS - 1 - r) * (layout.cell + layout.gap) + Math.floor(layout.cell / 2);
        const node = this.addTile(tiles, x, y, layout.cell - 2, value);
        if (!last || last.overflow) continue;
        if (last.merges.length) {
          const merge = last.merges[last.merges.length - 1];
          if (merge && merge.c === c && merge.r === r) popNode = node;
        } else if (last.c === c && last.r === r) {
          fallNode = node;
        }
      }
    }

    if (!last || last.overflow) return;
    if (popNode) {
      const node: Phaser.GameObjects.Container = popNode;
      const popX = node.x;
      const popY = node.y;
      node.setScale(0.4);
      this.fxTweens.push(
        this.tweens.add({
          targets: node,
          scaleX: 1,
          scaleY: 1,
          duration: 260,
          ease: steppedEase,
        }),
      );
      this.floatScore(popX, popY - Math.round(layout.cell * 0.35), last.gained, last.chain);
    } else if (fallNode) {
      const node: Phaser.GameObjects.Container = fallNode;
      const finalY = node.y;
      node.y = layout.spawnY;
      this.fxTweens.push(
        this.tweens.add({ targets: node, y: finalY, duration: 180, ease: steppedEase }),
      );
    }
  }

  private addTile(
    parent: Phaser.GameObjects.Container,
    x: number,
    y: number,
    size: number,
    value: number,
    alpha = 1,
  ): Phaser.GameObjects.Container {
    const w = Math.max(8, Math.round(size));
    const skin = tileSkin(value);
    const thickness = w >= 28 ? 2 : 1;
    const half = Math.floor(w / 2);
    const graphic = this.add.graphics();
    bevelRect(graphic, -half, -half, w, w, {
      fill: skin.fill,
      light: skin.light,
      dark: skin.dark,
      thickness,
    });
    if (w >= 34) {
      // Single VGA glint on the face, like a stamped plastic slab.
      pixelRect(graphic, -half + thickness + 2, -half + thickness + 2, 2, 2, skin.light);
    }

    const children: Phaser.GameObjects.GameObject[] = [graphic];
    if (w >= 14) {
      const label = this.add
        .text(0, 0, String(value), pixelTextStyle(tileTextSize(value, w), hex(skin.ink), { family: "display" }))
        .setOrigin(0.5);
      children.push(label);
    }

    const node = this.add.container(x, y, children);
    node.setAlpha(alpha);
    parent.add(node);
    return node;
  }

  private floatScore(x: number, y: number, gained: number, chain: number): void {
    const fx = this.fxLayer;
    if (!fx || gained <= 0) return;
    const size: PixelTextSize = gained >= 1000 ? 24 : 16;
    const label = this.add
      .text(x, y, `+${gained}`, pixelTextStyle(size, hex(COL.reward), { family: "display" }))
      .setOrigin(0.5);
    fx.add(label);
    this.fxTweens.push(
      this.tweens.add({
        targets: label,
        y: y - 28,
        alpha: 0,
        duration: 620,
        ease: steppedEase,
        onComplete: () => label.destroy(),
      }),
    );
    if (chain > 1) {
      const chainLabel = this.add
        .text(x, y + 12, `CHAIN x${chain}`, pixelTextStyle(12, hex(COL.accent), { bold: true }))
        .setOrigin(0.5);
      fx.add(chainLabel);
      this.fxTweens.push(
        this.tweens.add({
          targets: chainLabel,
          y: y - 12,
          alpha: 0,
          duration: 720,
          ease: steppedEase,
          onComplete: () => chainLabel.destroy(),
        }),
      );
    }
  }

  private drawSpawn(layout: Layout): void {
    if (this.session.status !== "playing") return;
    const fx = this.fxLayer;
    const g = this.fxGfx;
    if (!fx || !g) return;

    const size = layout.spawnSize;
    const x = layout.left + this.aim * (layout.cell + layout.gap) + Math.floor(layout.cell / 2);
    const y = layout.spawnY;
    const full = height(this.session.board, this.aim) >= ROWS;
    this.addTile(fx, x, y, size, this.session.currentBlock, full ? 0.55 : 1);

    if (full) {
      const half = Math.floor(size / 2);
      bevelRect(g, x - half - 2, y - half - 2, size + 4, size + 4, {
        raised: false,
        light: COL.danger,
        dark: COL.danger,
        thickness: 2,
      });
    }
  }

  private drawGhost(layout: Layout): void {
    const g = this.fxGfx;
    if (!g || !this.canAim()) return;
    if (height(this.session.board, this.aim) >= ROWS) return;

    const result = resolveDrop(this.session.board, this.aim, this.session.currentBlock);
    const preview = result.merges[0]?.v ?? this.session.currentBlock;
    const skin = tileSkin(preview);
    const x = layout.left + this.aim * (layout.cell + layout.gap);
    const y = layout.top + (ROWS - 1 - result.landing) * (layout.cell + layout.gap);
    const cell = layout.cell;

    ditherFill(g, x + 2, y + 2, Math.max(1, cell - 4), Math.max(1, cell - 4), skin.fill, COL.tray, DITHER.check25, 2);
    bevelRect(g, x + 1, y + 1, Math.max(1, cell - 2), Math.max(1, cell - 2), {
      raised: false,
      light: COL.accent,
      dark: COL.accent,
      thickness: 2,
    });
    if (cell >= 36 && this.fxLayer) {
      const label = this.add
        .text(x + Math.floor(cell / 2), y + Math.floor(cell / 2), String(preview), pixelTextStyle(14, hex(VGA.white), { family: "display" }))
        .setOrigin(0.5);
      this.fxLayer.add(label);
    }
  }

  private drawEraseHover(layout: Layout): void {
    const g = this.fxGfx;
    if (!g || !this.eraseMode || !this.hoverCell) return;
    const { c, r } = this.hoverCell;
    if (!this.session.board[c]?.[r]) return;
    const x = layout.left + c * (layout.cell + layout.gap);
    const y = layout.top + (ROWS - 1 - r) * (layout.cell + layout.gap);
    const cell = layout.cell;
    bevelRect(g, x, y, cell, cell, {
      raised: true,
      light: COL.danger,
      dark: MIX.deepMaroon,
      thickness: 2,
    });
    pixelLine(g, x + 5, y + 5, x + cell - 6, y + cell - 6, COL.danger, 2);
    pixelLine(g, x + cell - 6, y + 5, x + 5, y + cell - 6, COL.danger, 2);
  }

  private playOverflow(layout: Layout): void {
    const last = this.session.lastMove;
    const fx = this.fxLayer;
    if (!last?.overflow || !fx) return;
    const x = layout.left + last.c * (layout.cell + layout.gap) + Math.floor(layout.cell / 2);
    const y = layout.spawnY;
    const half = Math.floor(layout.spawnSize / 2);
    this.addTile(fx, x, y, layout.spawnSize, last.v, 0.9);
    const g = this.add.graphics();
    bevelRect(g, x - half - 2, y - half - 2, layout.spawnSize + 4, layout.spawnSize + 4, {
      raised: true,
      light: COL.danger,
      dark: MIX.deepMaroon,
      thickness: 2,
    });
    pixelLine(g, x - 4, y - 4, x + 4, y + 4, COL.danger, 2);
    pixelLine(g, x + 4, y - 4, x - 4, y + 4, COL.danger, 2);
    fx.add(g);
    this.fxTweens.push(
      this.tweens.add({
        targets: g,
        alpha: 0.25,
        duration: 140,
        yoyo: true,
        repeat: 3,
        ease: steppedEase,
      }),
    );
  }

  private updateStatus(): void {
    const text = this.statusText;
    if (!text) return;
    let message = this.padsVisible ? "TAP A COLUMN \u00b7 PAD DROPS" : "ARROWS AIM \u00b7 SPACE DROPS";
    let color: number = COL.muted;
    if (this.eraseMode) {
      message = "ERASE: TAP A BLOCK \u00b7 ESC CANCELS";
      color = COL.danger;
    } else if (this.hintColumn >= 0) {
      message = `HINT: COLUMN ${this.hintColumn + 1}`;
      color = COL.warnDeep;
    } else if (this.session.status === "over") {
      message =
        this.session.outcome === "target"
          ? "TARGET REACHED"
          : this.session.outcome === "overflow"
            ? "COLUMN OVERFLOW"
            : "TOWER FULL";
      color = COL.danger;
    } else if (this.shell.isPaused()) {
      message = "PAUSED";
    } else if (this.shell.isDialogOpen()) {
      message = "DIALOG OPEN";
    }
    text.setText(message).setColor(hex(color));
  }

  /* ------------------------------------------------------------------ toast */

  private showToast(message: string): void {
    this.toastTween?.stop();
    this.toast?.destroy(true);
    this.toast = null;
    this.toastTween = null;

    const label = this.add
      .text(0, 0, message, pixelTextStyle(12, hex(COL.ink), { bold: true }))
      .setOrigin(0.5);
    const w = Math.max(40, Math.ceil(label.width) + 20);
    const panelH = 22;
    const g = this.add.graphics();
    hardShadow(g, -Math.floor(w / 2) + 2, -Math.floor(panelH / 2) + 2, w, panelH, 2);
    bevelRect(g, -Math.floor(w / 2), -Math.floor(panelH / 2), w, panelH, {
      fill: COL.chrome,
      light: COL.chromeLight,
      dark: COL.chromeDark,
      thickness: 2,
    });

    const toast = this.add.container(
      this.scale.width / 2,
      this.layoutInfo.statusY - 10,
      [g, label],
    );
    toast.setDepth(20);
    this.toast = toast;
    this.toastTween = this.tweens.add({
      targets: toast,
      alpha: 0,
      delay: 1400,
      duration: 400,
      ease: steppedEase,
      onComplete: () => {
        toast.destroy(true);
        if (this.toast === toast) this.toast = null;
      },
    });
  }

  /* ------------------------------------------------------------------ input */

  private bindInput(): void {
    this.input.on("pointermove", (pointer: Phaser.Input.Pointer) => this.onPointerMove(pointer));
    this.input.on("pointerdown", (pointer: Phaser.Input.Pointer) => this.onPointerDown(pointer));
    this.input.on(
      "wheel",
      (_pointer: Phaser.Input.Pointer, _over: unknown, _dx: number, dy: number) => {
        if (!this.canAim() || dy === 0) return;
        this.aimBy(dy > 0 ? 1 : -1);
      },
    );
    this.input.keyboard?.on("keydown", (event: KeyboardEvent) => this.onKey(event));
  }

  private onPointerMove(pointer: Phaser.Input.Pointer): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    if (this.eraseMode) {
      const next = this.cellAt(pointer.x, pointer.y);
      const changed = next?.c !== this.hoverCell?.c || next?.r !== this.hoverCell?.r;
      this.hoverCell = next;
      if (changed) this.renderBoard(false);
      return;
    }
    const column = this.columnAt(pointer.x);
    if (!this.canAim() || column === null || column === this.aim) return;
    this.aim = column;
    this.renderBoard(false);
  }

  private onPointerDown(pointer: Phaser.Input.Pointer): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    if (this.eraseMode) {
      const cell = this.cellAt(pointer.x, pointer.y);
      if (!cell) return;
      if (this.session.erase(cell.c, cell.r)) {
        this.eraseMode = false;
        this.hoverCell = null;
        this.showToast("Block erased");
      }
      return;
    }
    if (!this.canAim()) return;
    const column = this.columnAt(pointer.x);
    if (column !== null) this.drop(column);
  }

  private onKey(event: KeyboardEvent): void {
    const key = event.key;
    if (this.shell.isDialogOpen()) return;

    if (key === "Escape") {
      if (this.eraseMode) {
        this.eraseMode = false;
        this.hoverCell = null;
        this.renderBoard(false);
      }
      return;
    }
    if (this.shell.isPaused()) return;

    if (key === "h" || key === "H" || key === "?") {
      event.preventDefault();
      this.showHelp();
      return;
    }
    if (key === "c" || key === "C") {
      event.preventDefault();
      this.showCheats();
      return;
    }
    if (key === "r" || key === "R") {
      event.preventDefault();
      this.restartRun();
      return;
    }
    if (key === "m" || key === "M") {
      event.preventDefault();
      this.showModes();
      return;
    }
    if (key === "ArrowLeft") {
      event.preventDefault();
      this.aimBy(-1);
      return;
    }
    if (key === "ArrowRight") {
      event.preventDefault();
      this.aimBy(1);
      return;
    }
    if (key === " " || key === "Spacebar" || key === "ArrowDown") {
      event.preventDefault();
      if (!event.repeat) this.drop(this.aim);
      return;
    }
    if (key >= "1" && key <= "5") {
      if (!event.repeat) this.drop(Number(key) - 1);
      return;
    }
    if ((key === "g" || key === "G") && !event.repeat) {
      this.doHint();
      return;
    }
    if ((key === "u" || key === "U") && !event.repeat) {
      this.undoCheat();
      return;
    }
    if ((key === "e" || key === "E") && !event.repeat) {
      this.enterErase();
    }
  }

  private columnAt(x: number): number | null {
    const { left, cell, gap } = this.layoutInfo;
    const c = Math.floor((x - left) / (cell + gap));
    return c >= 0 && c < COLS ? c : null;
  }

  private cellAt(x: number, y: number): Cell | null {
    const { top, cell, gap } = this.layoutInfo;
    const c = this.columnAt(x);
    if (c === null) return null;
    const rowFromTop = Math.floor((y - top) / (cell + gap));
    if (rowFromTop < 0 || rowFromTop >= ROWS) return null;
    return { c, r: ROWS - 1 - rowFromTop };
  }

  private canAim(): boolean {
    return (
      this.session.status === "playing" &&
      !this.eraseMode &&
      !this.shell.isPaused() &&
      !this.shell.isDialogOpen()
    );
  }

  private aimBy(delta: number): void {
    if (!this.canAim()) return;
    const next = Math.max(0, Math.min(COLS - 1, this.aim + delta));
    if (next === this.aim) return;
    this.aim = next;
    this.renderBoard(false);
  }

  private drop(column: number): void {
    if (!this.canAim()) return;
    this.aim = Math.max(0, Math.min(COLS - 1, column));
    this.hintColumn = -1;
    this.session.drop(this.aim);
  }

  private doHint(): void {
    if (this.shell.isDialogOpen() || this.shell.isPaused()) return;
    const column = this.session.hint();
    if (column === null) {
      this.showToast("No hint available");
      return;
    }
    this.hintColumn = column;
    this.aim = column;
    this.renderBoard(false);
    this.hintTimer?.remove(false);
    this.hintTimer = this.time.delayedCall(1800, () => {
      this.hintColumn = -1;
      this.renderBoard(false);
    });
    this.showToast(`Try column ${column + 1}`);
  }

  private enterErase(): void {
    if (this.session.status !== "playing") return;
    this.eraseMode = true;
    this.hoverCell = null;
    this.renderBoard(false);
    this.showToast("Tap a block to erase it");
  }

  private undoCheat(): void {
    if (!this.session.undo()) {
      this.showToast("Nothing to undo");
      return;
    }
    this.showToast("Move undone");
  }

  private resetView(): void {
    this.aim = 2;
    this.eraseMode = false;
    this.hoverCell = null;
    this.hintColumn = -1;
    this.seenMove = -1;
    this.resultShown = false;
    this.hintTimer?.remove(false);
    this.hintTimer = null;
  }

  /* ---------------------------------------------------------------- dialogs */

  private showModes(): void {
    this.shell.showDialog("modes", {
      title: "Number Merge",
      body: "Merge equal numbers from every side. Pick a mode.",
      actions: [
        { label: "Campaign", variant: "primary", onClick: () => this.startMode("campaign") },
        { label: "Endless", onClick: () => this.startMode("endless") },
        { label: "How to play", onClick: () => this.showHelp() },
      ],
    });
  }

  private startMode(mode: GameMode): void {
    this.resetView();
    if (mode === "campaign") this.session.startCampaign();
    else this.session.startEndless();
    this.refresh();
  }
}

function helpBody(): HTMLElement {
  const section = (title: string, items: string[]): HTMLElement =>
    h(
      "div",
      {},
      h("h3", { text: title }),
      h(
        "ul",
        {},
        items.map((item) => h("li", { text: item })),
      ),
    );

  return h(
    "div",
    {},
    section("Goal", [
      "Build the target tile: 2048 in endless mode, a per-level goal in the campaign.",
      "Campaign levels 1-100 are handcrafted; 101+ is a deterministic endless generator.",
    ]),
    section("Drop & merge", [
      "Drop the current block into any column; it lands on top of that stack.",
      "The new block joins all connected equal blocks in every direction and each match doubles the value.",
      "The merged block falls, and a new neighbour can merge again for a chain bonus.",
      "Blocks that already touch only merge when a new block joins their group.",
    ]),
    section("Losing", [
      "Dropping into a full column overflows and ends the run.",
      "Filling the whole tower also ends the run.",
    ]),
    section("Controls", [
      "Arrows aim, Space drops, 1-5 pick a column.",
      "G hint, U undo, E erase, H help, C cheats, P pause, R restart, M modes.",
      "Touch: tap a column, or use the pad arrows and Drop button.",
    ]),
  );
}
