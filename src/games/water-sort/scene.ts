/*
 * Phaser view for water-sort, styled after the OS 9x desktop: a silver
 * application window on a dithered teal wallpaper, sunken HUD wells, beveled
 * glass tubes and flat VGA liquid bands. Rules, scoring and the solver live in
 * logic.ts/session.ts; this file draws the board and wires pointer, keyboard
 * and touch-pad input into the session.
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
import { CAP, type PourMove } from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { WaterSortSession, formatTime, type WinResult } from "./session";

const C = cartridge("water-sort");
const DESKTOP_KEY = "water-sort-desktop";
const TITLE_H = 22;
const STATUS_READY = "TAP A TUBE, THEN TAP ANOTHER";
const WELL_LABELS = ["MOVES", "DONE", "PAR"] as const;

/* Flat VGA liquid ramps: one solid band colour plus a 1px shade seam. */
const LIQUIDS: ReadonlyArray<{ base: number; shade: number }> = [
  { base: VGA.red, shade: VGA.maroon },
  { base: VGA.blue, shade: VGA.navy },
  { base: VGA.yellow, shade: VGA.olive },
  { base: VGA.magenta, shade: VGA.purple },
  { base: VGA.cyan, shade: VGA.teal },
  { base: VGA.lime, shade: VGA.green },
  { base: MIX.brown, shade: MIX.deepMaroon },
];

/* Stamped completion mark crowned over a finished tube. */
const CHECK = [
  ".......##",
  "......##.",
  ".....##..",
  "##..##...",
  "##.##....",
  ".####....",
  "..##.....",
] as const;

const TITLE_ICON = {
  rows: [
    "..######..",
    "..#....#..",
    "..#....#..",
    "..#.YY.#..",
    "..#.YY.#..",
    "..#.BB.#..",
    "..#.BB.#..",
    "..#.BB.#..",
    "..######..",
  ],
  palette: { "#": VGA.white, Y: VGA.yellow, B: VGA.cyan } as Record<string, number>,
};

/** Four discrete frames; no easing curve. */
const steppedEase = (t: number): number => Math.floor(t * 4) / 4;

interface BottleNode {
  container: Phaser.GameObjects.Container;
  glass: Phaser.GameObjects.Graphics;
  liquid: Phaser.GameObjects.Container;
  layers: Phaser.GameObjects.Graphics[];
  label: Phaser.GameObjects.Text;
  hit: Phaser.GameObjects.Zone;
  baseX: number;
  baseY: number;
}

interface WellBox {
  x: number;
  y: number;
  w: number;
  h: number;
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
  hudY: number;
  hudH: number;
  wells: WellBox[];
  trayX: number;
  trayY: number;
  trayW: number;
  trayH: number;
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
    hudY: 0,
    hudH: 42,
    wells: [],
    trayX: 0,
    trayY: 0,
    trayW: 800,
    trayH: 400,
    statusX: 0,
    statusY: 0,
    statusW: 800,
    statusH: 22,
  };
}

export interface WaterSortSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

/** Phaser view for water-sort; all rules live in logic.ts/session.ts. */
export class WaterSortScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: WaterSortSceneHooks;
  private readonly session: WaterSortSession;
  private readonly bottleNodes: BottleNode[] = [];
  private bottlesLayer: Phaser.GameObjects.Container | null = null;
  private desktop: Phaser.GameObjects.TileSprite | null = null;
  private chrome: Phaser.GameObjects.Graphics | null = null;
  private titleText: Phaser.GameObjects.Text | null = null;
  private titleMeta: Phaser.GameObjects.Text | null = null;
  private readonly wellLabels: Phaser.GameObjects.Text[] = [];
  private readonly wellValues: Phaser.GameObjects.Text[] = [];
  private statusText: Phaser.GameObjects.Text | null = null;
  private metrics: Metrics = defaultMetrics();
  private selected = -1;
  private cursor = 0;
  private showCursor = false;
  private hint: PourMove | null = null;
  private badIndex = -1;
  private hintTween: Phaser.Tweens.Tween | null = null;
  private hintTimer: Phaser.Time.TimerEvent | null = null;
  private badTimer: Phaser.Time.TimerEvent | null = null;
  private toastTimer: Phaser.Time.TimerEvent | null = null;
  private autoTimer: Phaser.Time.TimerEvent | null = null;
  private columns = 1;
  private bottleWidth = 56;
  private bottleHeight = 180;
  private layerHeight = 40;

  constructor(shell: GameShell, hooks: WaterSortSceneHooks) {
    super("water-sort");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new WaterSortSession({
      onWin: (result) => this.handleWin(result),
      onStuck: () => this.handleStuck(),
      onHud: () => this.updateHud(),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(VGA.teal);
    this.buildStage();
    this.bottlesLayer = this.add.container(0, 0);
    this.buildBottles();
    this.layout();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.stopAuto();
      this.stopHint();
      this.badTimer?.remove(false);
      this.toastTimer?.remove(false);
      this.input.keyboard?.removeAllListeners();
    });
    this.updateHud();
    this.setStatus(STATUS_READY, "info");
  }

  update(): void {
    this.session.tick();
    const presses: Array<[string, number]> = [
      ["left", -1],
      ["right", 1],
      ["up", -this.columns],
      ["down", this.columns],
    ];
    for (const [control, delta] of presses) {
      if (this.shell.consumePress(0, control)) this.moveCursor(delta);
    }
    if (this.shell.consumePress(0, "act")) this.activateCursor();
    if (this.shell.consumePress(0, "undo")) this.undoMove();
  }

  /* ------------------------------ session cheats ------------------------------ */

  hintCheat(): void {
    this.showHint();
  }

  stepCheat(): void {
    if (!this.guardInput()) return;
    const move = this.session.solveStep();
    if (!move) {
      this.toast("No solution from here - try Undo");
      return;
    }
    this.selected = -1;
    this.syncBottles(move);
    this.updateHud();
  }

  toggleAutoCheat(): void {
    this.toggleAuto();
  }

  extraBottleCheat(): void {
    if (!this.guardInput()) return;
    if (!this.session.addEmptyBottle()) {
      this.toast("Extra empty bottles are maxed out");
      return;
    }
    this.rebuild();
  }

  tidyColorCheat(): void {
    if (!this.guardInput()) return;
    const message = this.session.tidyColor();
    this.toast(message);
    this.selected = -1;
    this.syncBottles();
    this.updateHud();
  }

  skipLevelCheat(): void {
    if (this.shell.isPaused()) return;
    this.session.skipLevel();
  }

  /* ------------------------------ lifecycle ---------------------------------- */

  restartLevel(): void {
    this.shell.hideDialog("result");
    this.stopAuto();
    this.stopHint();
    this.resetLocal();
    this.session.restart();
    this.rebuild();
  }

  /** Pause menu: wipe progress and start over at level 1. */
  newGame(): void {
    this.shell.hideDialog("result");
    this.stopAuto();
    this.stopHint();
    this.resetLocal();
    this.session.newGame();
    this.rebuild();
  }

  nextLevel(): void {
    this.shell.hideDialog("result");
    this.stopAuto();
    this.stopHint();
    this.resetLocal();
    this.session.next();
    this.rebuild();
  }

  /** Loads an arbitrary level for practice; progress and bests are never saved. */
  loadLevel(index: number): void {
    this.shell.hideDialog("result");
    this.stopAuto();
    this.stopHint();
    this.resetLocal();
    this.session.cheatJump(Math.max(1, Math.floor(index)));
    this.rebuild();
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

  undoMove(): void {
    if (this.shell.isPaused()) return;
    if (this.shell.isDialogOpen("result")) this.shell.hideDialog("result");
    if (this.shell.isDialogOpen()) return;
    this.stopAuto();
    this.stopHint();
    this.selected = -1;
    if (this.session.undo()) {
      this.syncBottles();
      this.updateHud();
    }
  }

  setPaused(paused: boolean): void {
    this.session.pause(paused);
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  /* ------------------------------ rendering ---------------------------------- */

  private buildStage(): void {
    this.desktop = this.add
      .tileSprite(
        0,
        0,
        10,
        10,
        patternTexture(this, DESKTOP_KEY, VGA.teal, MIX.deepTeal, DITHER.check50, 2),
      )
      .setOrigin(0, 0)
      .setDepth(-1);
    this.chrome = this.add.graphics();

    this.titleText = this.add
      .text(0, 0, "WATER.EXE", pixelTextStyle(12, hex(VGA.white), { bold: true }))
      .setOrigin(0, 0.5);
    this.titleMeta = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(VGA.white)))
      .setOrigin(1, 0.5);

    for (const label of WELL_LABELS) {
      this.wellLabels.push(
        this.add
          .text(0, 0, label, pixelTextStyle(12, hex(MIX.inkMuted), { bold: true }))
          .setOrigin(0, 0),
      );
      this.wellValues.push(
        this.add
          .text(0, 0, "", pixelTextStyle(24, hex(VGA.black), { family: "display" }))
          .setOrigin(0, 0),
      );
    }

    this.statusText = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(MIX.inkMuted), { bold: true }))
      .setOrigin(0, 0.5);
  }

  private buildBottles(): void {
    this.stopHint();
    this.tweens.killAll();
    this.bottlesLayer?.removeAll(true);
    this.bottleNodes.length = 0;
    for (let index = 0; index < this.session.bottles.length; index += 1) {
      const glass = this.add.graphics();
      const liquid = this.add.container(0, 0);
      const label = this.add
        .text(0, 0, String(index + 1), pixelTextStyle(12, hex(MIX.inkMuted)))
        .setOrigin(0.5);
      const hit = this.add
        .zone(0, 0, 10, 10)
        .setOrigin(0.5)
        .setInteractive({ useHandCursor: true });
      hit.on("pointerdown", () => this.handleTap(index));
      const container = this.add.container(0, 0, [glass, liquid, label, hit]);
      this.bottlesLayer?.add(container);
      this.bottleNodes.push({ container, glass, liquid, layers: [], label, hit, baseX: 0, baseY: 0 });
    }
  }

  private layout(): void {
    const width = this.scale.width;
    const height = this.scale.height;
    const count = this.session.bottles.length;

    const margin = Math.max(6, Math.min(14, Math.round(width * 0.015)));
    const winW = Math.max(240, Math.min(width - margin * 2, 760));
    const winH = Math.max(220, Math.min(height - margin * 2, 640));
    const winX = Math.round((width - winW) / 2);
    const winY = Math.round((height - winH) / 2);

    const titleX = winX + 4;
    const titleY = winY + 4;
    const titleW = winW - 8;
    const innerX = winX + 10;
    const innerY = titleY + TITLE_H + 10;
    const innerW = winW - 20;
    const innerH = Math.max(100, winY + winH - 10 - innerY);

    const compact = innerH < 300;
    const hudH = compact ? 34 : 42;
    const statusH = compact ? 18 : 22;
    const gap = Math.max(6, Math.min(10, Math.round(innerH * 0.02)));
    const hudY = innerY;
    const statusY = innerY + innerH - statusH;
    const trayX = innerX;
    const trayY = hudY + hudH + gap;
    const trayW = innerW;
    const trayH = Math.max(60, statusY - gap - trayY);

    const wellGap = 6;
    const wellW = Math.floor((innerW - wellGap * (WELL_LABELS.length - 1)) / WELL_LABELS.length);
    const wells: WellBox[] = [];
    for (let index = 0; index < WELL_LABELS.length; index += 1) {
      wells.push({ x: innerX + index * (wellW + wellGap), y: hudY, w: wellW, h: hudH });
    }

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
      hudY,
      hudH,
      wells,
      trayX,
      trayY,
      trayW,
      trayH,
      statusX: innerX,
      statusY,
      statusW: innerW,
      statusH,
    };

    if (count > 0) {
      const bottleGap = Math.max(6, Math.min(14, Math.round(trayW * 0.014)));
      const minBottle = 30;
      let columns = count;
      const maxColumns = Math.max(
        1,
        Math.floor((trayW - 16 + bottleGap) / (minBottle + bottleGap)),
      );
      if (maxColumns < count) columns = Math.ceil(count / Math.ceil(count / maxColumns));

      const rows = Math.ceil(count / columns);
      const labelSpace = rows > 2 ? 16 : 22;
      const rowGap = 10;
      const bottleWidth = Math.max(
        24,
        Math.min(78, (trayW - 16 - bottleGap * (columns - 1)) / columns),
      );
      const availableHeight = trayH - 16 - rows * labelSpace - (rows - 1) * rowGap;
      const bottleHeight = Math.max(
        24,
        Math.min(bottleWidth * 3.3, availableHeight / rows),
      );

      this.columns = columns;
      this.bottleWidth = bottleWidth;
      this.bottleHeight = bottleHeight;
      this.layerHeight = (bottleHeight - 10) / CAP;

      const totalHeight = rows * (bottleHeight + labelSpace) + (rows - 1) * rowGap;
      const top = trayY + Math.max(12, (trayH - totalHeight) / 2);

      this.cursor = Math.max(0, Math.min(this.cursor, count - 1));
      for (let index = 0; index < count; index += 1) {
        const node = this.bottleNodes[index];
        if (!node) continue;
        const row = Math.floor(index / columns);
        const col = index % columns;
        const inRow = Math.min(columns, count - row * columns);
        const rowWidth = inRow * bottleWidth + (inRow - 1) * bottleGap;
        const x = Math.round(
          trayX + trayW / 2 - rowWidth / 2 + bottleWidth / 2 + col * (bottleWidth + bottleGap),
        );
        const y = Math.round(
          top + row * (bottleHeight + labelSpace + rowGap) + bottleHeight / 2,
        );
        node.baseX = x;
        node.baseY = y;
        node.container.setPosition(x, y);
        node.hit.setSize(bottleWidth + 10, bottleHeight + labelSpace + 8);
        node.label.setPosition(0, Math.round(bottleHeight / 2 + labelSpace / 2 + 2));
        node.label.setFontSize(bottleWidth >= 60 ? 14 : 12);
      }
    }

    this.titleText?.setPosition(titleX + 18, titleY + Math.floor(TITLE_H / 2));
    this.titleMeta?.setPosition(titleX + titleW - 6, titleY + Math.floor(TITLE_H / 2));

    this.wellLabels.forEach((text, index) => {
      const well = wells[index];
      if (!well) return;
      text.setPosition(well.x + 6, well.y + 4);
    });
    this.wellValues.forEach((text, index) => {
      const well = wells[index];
      if (!well) return;
      text.setFontSize(hudH >= 40 ? 24 : 16);
      text.setPosition(well.x + 6, well.y + (hudH >= 40 ? 16 : 14));
    });

    this.positionToast();
    this.drawChrome();
    this.syncBottles();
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
      fill: VGA.silver,
      light: VGA.white,
      dark: MIX.inkMuted,
      thickness: 2,
    });
    bevelRect(g, m.winX + 2, m.winY + 2, m.winW - 4, m.winH - 4, {
      fill: VGA.silver,
      light: VGA.white,
      dark: MIX.inkMuted,
      thickness: 1,
    });

    // Navy title bar with a stamped tube mark and a groove underneath.
    pixelRect(g, m.titleX, m.titleY, m.titleW, TITLE_H, VGA.navy);
    pixelRect(g, m.titleX, m.titleY + TITLE_H - 1, m.titleW, 1, MIX.deepNavy);
    pixelRect(g, m.titleX, m.titleY + TITLE_H, m.titleW, 1, MIX.inkMuted);
    pixelRect(g, m.titleX, m.titleY + TITLE_H + 1, m.titleW, 1, VGA.white);
    stampSprite(
      g,
      TITLE_ICON.rows,
      TITLE_ICON.palette,
      m.titleX + 9,
      m.titleY + Math.floor(TITLE_H / 2),
      1,
    );

    // HUD wells: moves, done and par.
    for (const well of m.wells) {
      wellRect(g, well.x, well.y, well.w, well.h, VGA.white, {
        light: VGA.white,
        dark: MIX.inkMuted,
        thickness: 2,
      });
    }

    // Tube tray: sunken silver well with a light dither weave.
    wellRect(g, m.trayX, m.trayY, m.trayW, m.trayH, MIX.silverLight, {
      light: VGA.white,
      dark: MIX.inkMuted,
      thickness: 2,
    });
    ditherFill(
      g,
      m.trayX + 2,
      m.trayY + 2,
      m.trayW - 4,
      m.trayH - 4,
      MIX.silverLight,
      VGA.silver,
      DITHER.check25,
      4,
    );

    // Status line under the tray.
    wellRect(g, m.statusX, m.statusY, m.statusW, m.statusH, VGA.white, {
      light: VGA.white,
      dark: MIX.inkMuted,
      thickness: 2,
    });
  }

  private layerCenter(index: number): number {
    return this.bottleHeight / 2 - 5 - (index + 0.5) * this.layerHeight;
  }

  private syncBottles(animate: PourMove | null = null): void {
    for (let index = 0; index < this.bottleNodes.length; index += 1) {
      const node = this.bottleNodes[index];
      const bottle = this.session.bottles[index];
      if (!node || !bottle) continue;

      const width = Math.round(this.bottleWidth);
      const height = Math.round(this.bottleHeight);
      const halfW = Math.floor(width / 2);
      const halfH = Math.floor(height / 2);
      const done = bottle.length === CAP && bottle.every((value) => value === bottle[0]);
      const isSelected = this.selected === index;
      const isHint = this.hint?.s === index || this.hint?.d === index;
      const isBad = this.badIndex === index;

      node.container.setPosition(node.baseX, node.baseY - (isSelected ? 6 : 0));

      // Beveled glass: raised silver rim, sunken well, white glint and grey edge.
      const g = node.glass;
      g.clear();
      bevelRect(g, -halfW, -halfH, width, height, {
        fill: VGA.silver,
        light: done ? VGA.lime : VGA.white,
        dark: done ? VGA.green : MIX.inkMuted,
        thickness: 2,
      });
      wellRect(g, -halfW + 2, -halfH + 2, width - 4, height - 4, MIX.silverLight, {
        light: VGA.white,
        dark: MIX.inkMuted,
        thickness: 2,
      });
      pixelRect(g, -halfW + 4, -halfH + 4, 1, height - 9, VGA.white);
      pixelRect(g, halfW - 5, -halfH + 4, 1, height - 9, VGA.gray);
      pixelRect(g, -halfW + 4, -halfH + 4, width - 8, 1, VGA.white);

      if (done) {
        const scale = Math.max(1, Math.min(2, Math.floor(width / 30)));
        stampSprite(g, CHECK, { "#": VGA.green }, 0, -halfH - 4, scale);
      }

      const bracketLen = Math.max(6, Math.min(12, Math.floor(width / 4)));
      if (isSelected) {
        this.drawBrackets(g, halfW + 3, halfH + 3, C.reward, bracketLen);
      } else if (isHint) {
        this.drawBrackets(g, halfW + 3, halfH + 3, VGA.lime, bracketLen);
      } else if (isBad) {
        this.drawBrackets(g, halfW + 3, halfH + 3, C.danger, bracketLen);
      }
      if (this.showCursor && this.cursor === index) this.drawFocus(g, halfW + 6, halfH + 6);

      while (node.layers.length > bottle.length) {
        node.layers.pop()?.destroy();
      }
      while (node.layers.length < bottle.length) {
        const layer = this.add.graphics();
        node.liquid.add(layer);
        node.layers.push(layer);
      }

      const layerWidth = Math.max(6, width - 8);
      const left = -Math.floor(layerWidth / 2);
      const right = Math.min(left + layerWidth - 1, halfW - 5);
      for (let slot = 0; slot < bottle.length; slot += 1) {
        const layer = node.layers[slot];
        const value = bottle[slot];
        if (!layer || value === undefined) continue;
        const liquid = LIQUIDS[value] ?? LIQUIDS[0];
        if (!liquid) continue;
        const targetY = this.layerCenter(slot);

        // Solid band with a 1px shade seam on top and a shade edge on the right.
        const top = Math.round(-this.layerHeight / 2);
        const bandHeight = Math.max(2, Math.round(this.layerHeight / 2) - top + 1);
        layer.clear();
        pixelRect(layer, left, top, layerWidth, bandHeight, liquid.base);
        pixelRect(layer, left, top, layerWidth, 1, liquid.shade);
        pixelRect(layer, right, top + 1, 1, bandHeight - 1, liquid.shade);

        const isNew = animate !== null && animate.d === index && slot >= bottle.length - animate.n;
        this.tweens.killTweensOf(layer);
        if (isNew && animate) {
          layer.setPosition(0, targetY - 16);
          this.tweens.add({
            targets: layer,
            y: targetY,
            duration: 200,
            delay: (slot - (bottle.length - animate.n)) * 45,
            ease: steppedEase,
          });
        } else {
          layer.setPosition(0, targetY);
        }
      }

      node.label.setText(String(index + 1));
      node.label.setColor(hex(done ? VGA.green : MIX.inkMuted));
    }
  }

  /** Yellow corner brackets marking the picked-up tube. */
  private drawBrackets(
    g: Phaser.GameObjects.Graphics,
    halfW: number,
    halfH: number,
    color: number,
    len = 8,
  ): void {
    const t = 2;
    const corners: ReadonlyArray<readonly [number, number, number, number]> = [
      [-halfW, -halfH, 1, 1],
      [halfW, -halfH, -1, 1],
      [-halfW, halfH, 1, -1],
      [halfW, halfH, -1, -1],
    ];
    for (const [x, y, sx, sy] of corners) {
      pixelRect(g, sx > 0 ? x : x - len, sy > 0 ? y : y - t, len, t, color);
      pixelRect(g, sx > 0 ? x : x - t, sy > 0 ? y : y - len, t, len, color);
    }
  }

  /** Dotted OS focus rectangle around the keyboard cursor. */
  private drawFocus(g: Phaser.GameObjects.Graphics, halfW: number, halfH: number): void {
    const step = 4;
    for (let x = -halfW; x < halfW; x += step) {
      const w = Math.min(2, halfW - x);
      pixelRect(g, x, -halfH, w, 1, VGA.black);
      pixelRect(g, x, halfH - 1, w, 1, VGA.black);
    }
    for (let y = -halfH; y < halfH; y += step) {
      const h = Math.min(2, halfH - y);
      pixelRect(g, -halfW, y, 1, h, VGA.black);
      pixelRect(g, halfW - 1, y, 1, h, VGA.black);
    }
  }

  private updateHud(): void {
    const session = this.session;
    this.shell.setChip("level", String(session.levelIndex));
    this.shell.setChip("moves", String(session.moves));
    this.shell.setChip("done", `${session.solvedBottles}/${session.level.colors}`);
    this.shell.setChip("par", String(session.level.par));
    this.shell.setChip("best", `Lv ${session.bestLevel}`);

    const values = [
      String(session.moves),
      `${session.solvedBottles}/${session.level.colors}`,
      String(session.level.par),
    ];
    this.wellValues.forEach((text, index) => text.setText(values[index] ?? ""));
    this.titleMeta?.setText(`LV ${session.levelIndex} \u00b7 ${session.bottles.length} TUBES`);
  }

  /* ------------------------------ input -------------------------------------- */

  private bindInput(): void {
    const keyboard = this.input.keyboard;
    if (!keyboard) return;
    keyboard.on("keydown-LEFT", () => this.moveCursor(-1));
    keyboard.on("keydown-A", () => this.moveCursor(-1));
    keyboard.on("keydown-RIGHT", () => this.moveCursor(1));
    keyboard.on("keydown-D", () => this.moveCursor(1));
    keyboard.on("keydown-UP", () => this.moveCursor(-this.columns));
    keyboard.on("keydown-W", () => this.moveCursor(-this.columns));
    keyboard.on("keydown-DOWN", () => this.moveCursor(this.columns));
    keyboard.on("keydown-S", () => this.moveCursor(this.columns));
    keyboard.on("keydown-ENTER", (event: KeyboardEvent) => {
      if (this.isUiTarget(event)) return;
      this.activateCursor();
    });
    keyboard.on("keydown-SPACE", (event: KeyboardEvent) => {
      if (this.isUiTarget(event)) return;
      event.preventDefault();
      this.activateCursor();
    });
    keyboard.addCapture("UP,DOWN,LEFT,RIGHT");
    keyboard.on("keydown-U", () => this.undoMove());
    keyboard.on("keydown-I", () => this.showHint());
    keyboard.on("keydown-R", () => {
      if (!this.shell.isPaused() && (!this.shell.isDialogOpen() || this.shell.isDialogOpen("result"))) {
        this.restartLevel();
      }
    });
    keyboard.on("keydown-N", () => {
      if (this.session.phase === "won") this.nextLevel();
    });
    keyboard.on("keydown-H", () => this.toggleHelp());
    keyboard.on("keydown-C", () => this.toggleCheats());
    keyboard.on("keydown", (event: KeyboardEvent) => {
      if (!/^[1-9]$/.test(event.key) || !this.guardInput()) return;
      const index = Number(event.key) - 1;
      if (index >= this.session.bottles.length) return;
      this.cursor = index;
      this.showCursor = true;
      this.handleTap(index);
    });
  }

  private guardInput(): boolean {
    return !this.shell.isPaused() && !this.shell.isDialogOpen();
  }

  /** True when the key event belongs to a focused shell control, not the game. */
  private isUiTarget(event: KeyboardEvent): boolean {
    const target = event.target;
    if (!(target instanceof HTMLElement)) return false;
    if (target.closest("input, textarea, select, [contenteditable]")) return true;
    return target.tagName === "BUTTON" && (event.key === "Enter" || event.key === " ");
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

  private moveCursor(delta: number): void {
    if (!this.guardInput()) return;
    const count = this.session.bottles.length;
    if (count === 0) return;
    this.cursor = (((this.cursor + delta) % count) + count) % count;
    this.showCursor = true;
    this.syncBottles();
  }

  private activateCursor(): void {
    if (!this.guardInput()) return;
    this.showCursor = true;
    this.handleTap(this.cursor);
  }

  private handleTap(index: number): void {
    if (!this.guardInput() || this.session.phase !== "playing") return;
    const bottle = this.session.bottles[index];
    if (!bottle) return;
    this.stopAuto();
    this.stopHint();

    if (this.selected < 0) {
      if (bottle.length > 0) {
        this.selected = index;
        this.cursor = index;
        this.showCursor = true;
        this.setStatus(`TUBE ${index + 1} PICKED - TAP A TARGET`, "info");
      }
      this.syncBottles();
      return;
    }
    if (this.selected === index) {
      this.selected = -1;
      this.setStatus(STATUS_READY, "info");
      this.syncBottles();
      return;
    }

    const move = this.session.pour(this.selected, index);
    if (move) {
      this.selected = -1;
      this.setStatus(STATUS_READY, "info");
      this.syncBottles(move);
      this.updateHud();
    } else {
      this.flashBad(index);
      this.selected = bottle.length > 0 && bottle.length < CAP ? index : -1;
      this.syncBottles();
    }
  }

  private flashBad(index: number): void {
    this.badIndex = index;
    this.badTimer?.remove(false);
    this.badTimer = this.time.delayedCall(340, () => {
      this.badIndex = -1;
      this.badTimer = null;
      this.syncBottles();
    });
    const node = this.bottleNodes[index];
    if (node) {
      this.tweens.killTweensOf(node.container);
      this.tweens.add({
        targets: node.container,
        x: node.container.x + 4,
        duration: 55,
        yoyo: true,
        repeat: 3,
        ease: steppedEase,
      });
    }
  }

  /* ------------------------------ hint / auto -------------------------------- */

  private showHint(): void {
    if (!this.guardInput() || this.session.phase !== "playing") {
      this.toast("Hint is only available while playing");
      return;
    }
    const move = this.session.hint();
    if (!move) {
      this.toast("No solution from here - try Undo");
      return;
    }
    this.stopHint();
    this.hint = move;
    this.selected = -1;
    this.updateHud();
    this.syncBottles();
    const node = this.bottleNodes[move.d];
    if (node) {
      this.hintTween = this.tweens.add({
        targets: node.container,
        alpha: 0.35,
        duration: 320,
        yoyo: true,
        repeat: 3,
        ease: steppedEase,
        onComplete: () => {
          node.container.setAlpha(1);
          this.hintTween = null;
        },
      });
    }
    this.hintTimer = this.time.delayedCall(2600, () => {
      this.hint = null;
      this.hintTimer = null;
      this.syncBottles();
    });
  }

  private stopHint(): void {
    this.hintTimer?.remove(false);
    this.hintTimer = null;
    this.hintTween?.stop();
    this.hintTween = null;
    this.hint = null;
    for (const node of this.bottleNodes) node.container.setAlpha(1);
  }

  private toggleAuto(): void {
    if (this.autoTimer) {
      this.stopAuto();
      this.toast("Auto-solve stopped");
      return;
    }
    if (!this.guardInput() || this.session.phase !== "playing") {
      this.toast("Auto-solve is only available while playing");
      return;
    }
    this.session.markCheated();
    this.updateHud();
    this.autoStep();
  }

  private autoStep(): void {
    this.autoTimer = null;
    if (!this.guardInput() || this.session.phase !== "playing") return;
    const move = this.session.solveStep();
    if (!move) {
      this.toast("No solution from here - try Undo");
      return;
    }
    this.selected = -1;
    this.syncBottles(move);
    this.updateHud();
    if (this.session.phase === "playing" && !this.shell.isPaused()) {
      this.autoTimer = this.time.delayedCall(380, () => this.autoStep());
    }
  }

  private stopAuto(): void {
    this.autoTimer?.remove(false);
    this.autoTimer = null;
  }

  /* ------------------------------ result / toast ----------------------------- */

  private handleWin(result: WinResult): void {
    this.stopAuto();
    this.updateHud();
    this.time.delayedCall(420, () => {
      if (this.session.phase !== "won" || this.session.levelIndex !== result.level) return;
      const title = result.cheated ? "Level cleared (cheat)" : result.best ? "New best!" : "Level complete";
      const suffix = result.cheated ? " Cheat run: no record saved." : "";
      this.shell.showDialog("result", {
        title,
        body:
          `Level ${result.level} - ${result.moves} moves - par ${result.par} - ` +
          `${formatTime(result.timeSec)} - score ${result.score}.${suffix}`,
        actions: [
          { label: "Replay", onClick: () => this.restartLevel() },
          { label: "Next level", variant: "primary", onClick: () => this.nextLevel() },
        ],
      });
    });
  }

  private handleStuck(): void {
    this.stopAuto();
    this.updateHud();
    this.time.delayedCall(420, () => {
      if (this.session.phase !== "stuck") return;
      this.shell.showDialog("result", {
        title: "Out of moves",
        body: "No legal pour is left. Undo a few moves or replay the level.",
        actions: [
          { label: "Undo", variant: "primary", onClick: () => this.undoMove() },
          { label: "Replay", onClick: () => this.restartLevel() },
        ],
      });
    });
  }

  private setStatus(message: string, kind: "info" | "good" | "bad"): void {
    const color = kind === "good" ? VGA.green : kind === "bad" ? VGA.maroon : MIX.inkMuted;
    this.statusText?.setText(message).setColor(hex(color));
  }

  private toast(message: string): void {
    this.toastTimer?.remove(false);
    this.setStatus(message, "info");
    this.toastTimer = this.time.delayedCall(2600, () => {
      this.toastTimer = null;
      this.setStatus(STATUS_READY, "info");
    });
  }

  private positionToast(): void {
    const m = this.metrics;
    this.statusText?.setPosition(m.statusX + 8, m.statusY + Math.floor(m.statusH / 2));
  }

  private resetLocal(): void {
    this.selected = -1;
    this.cursor = 0;
    this.showCursor = false;
    this.badIndex = -1;
    this.badTimer?.remove(false);
    this.badTimer = null;
  }

  private rebuild(): void {
    this.buildBottles();
    this.layout();
    this.updateHud();
  }
}
