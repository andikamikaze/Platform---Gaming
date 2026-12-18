/*
 * Phaser view for dice-roller. Rules and campaign state live in logic.ts and
 * session.ts; this file draws the table and turns pointer, keyboard and
 * touch-pad input into rolls.
 *
 * Visuals follow the retro OS 9x pixel kit: a teal dithered desktop, silver
 * seat panels, a chrome dice tray over green felt, beveled ivory dice with
 * pixel pips and an OS-button roll control. Game rules stay in the session.
 */
import Phaser from "phaser";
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
  pixelRect,
  pixelTextStyle,
  wellRect,
  type PixelTextSize,
} from "../../engine/pixel";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import { MAX_DICE, type CheatKind, type LastRoll, createSeededRandom } from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { DiceRollerSession, type DiceRollerResult } from "./session";

/* Dice has no cartridge entry yet: the fallback set supplies the accent roles. */
const C = cartridge("dice-roller");

/* Table, tray, chrome and ivory in discrete VGA steps - no tints, no gradients. */
const WALL = MIX.deepTeal;
const WALL_DEEP = MIX.night;
const FELT = VGA.green;
const FELT_DEEP = MIX.deepGreen;
const CHROME = VGA.silver;
const CHROME_LIGHT = VGA.white;
const CHROME_DARK = MIX.inkMuted;
const PAPER = VGA.white;
const INK = VGA.black;
const IVORY = VGA.white;
const NAVY = VGA.navy;
const NAVY_LIGHT = VGA.blue;
const NAVY_DARK = MIX.deepNavy;
const MAROON = VGA.maroon;
const GOLD = C.reward;

const TEXT = {
  white: hex(VGA.white),
  black: hex(VGA.black),
  muted: hex(MIX.inkMuted),
  navy: hex(VGA.navy),
  maroon: hex(VGA.maroon),
  gold: hex(VGA.yellow),
  lime: hex(VGA.lime),
  cyan: hex(VGA.cyan),
  silver: hex(MIX.silverLight),
} as const;

/**
 * Pip positions on a 3x3 grid (-1, 0, 1). The face size decides the actual
 * spacing, so the same table works for full dice and the mini dice.
 */
const PIP_LAYOUT: Readonly<Record<number, ReadonlyArray<readonly [number, number]>>> = {
  0: [],
  1: [[0, 0]],
  2: [
    [-1, -1],
    [1, 1],
  ],
  3: [
    [-1, -1],
    [0, 0],
    [1, 1],
  ],
  4: [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ],
  5: [
    [-1, -1],
    [1, -1],
    [0, 0],
    [-1, 1],
    [1, 1],
  ],
  6: [
    [-1, -1],
    [1, -1],
    [-1, 0],
    [1, 0],
    [-1, 1],
    [1, 1],
  ],
};

const BOT_DELAY_MS = 900;

export interface DiceRollerSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

interface SceneMetrics {
  width: number;
  height: number;
  compact: boolean;
  margin: number;
  seatW: number;
  seatH: number;
  seatY: number;
  seatGap: number;
  diceSize: number;
  diceY: number;
  resultY: number;
  pickY: number;
  chipW: number;
  chipH: number;
  pickGap: number;
  rollY: number;
  rollW: number;
  rollH: number;
  statusY: number;
}

interface Rect {
  left: number;
  top: number;
  width: number;
  height: number;
}

interface LabelOptions {
  bold?: boolean;
  family?: "ui" | "display";
  originX?: number;
  originY?: number;
}

interface HistoryEntry {
  id: number;
  seat: 0 | 1;
  dice: number[];
  total: number;
}

export class DiceRollerScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: DiceRollerSceneHooks;
  private readonly session: DiceRollerSession;

  private wall: Phaser.GameObjects.TileSprite | null = null;
  private uiLayer: Phaser.GameObjects.Container | null = null;
  private diceLayer: Phaser.GameObjects.Container | null = null;
  private metrics: SceneMetrics | null = null;
  private diceFaces: number[] = [0, 0, 0, 0, 0];
  private history: HistoryEntry[] = [];
  private status: string | null = null;
  private hintCount: number | null = null;

  private rolling = false;
  private botTimer: Phaser.Time.TimerEvent | null = null;
  private fxTimer: Phaser.Time.TimerEvent | null = null;
  private resultTimer: Phaser.Time.TimerEvent | null = null;
  private pendingResult: DiceRollerResult | null = null;

  constructor(shell: GameShell, hooks: DiceRollerSceneHooks) {
    super("dice-roller");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new DiceRollerSession({
      onHud: () => this.updateHud(),
      onResult: (result) => this.handleResult(result),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(WALL_DEEP);
    this.wall = this.add
      .tileSprite(
        0,
        0,
        this.scale.width,
        this.scale.height,
        patternTexture(this, "dice-wall", WALL, WALL_DEEP, DITHER.check25, 4),
      )
      .setOrigin(0)
      .setDepth(-1);
    this.diceLayer = this.add.container(0, 0);
    this.uiLayer = this.add.container(0, 0);
    this.layout();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.cancelTimers();
      this.input.keyboard?.off("keydown", this.handleKey, this);
    });
    this.updateHud();
  }

  update(): void {
    this.pollPad();
    this.updateBot();
  }

  /* ------------------------------- public API ------------------------------- */

  setPaused(paused: boolean): void {
    if (paused) {
      this.botTimer?.remove(false);
      this.botTimer = null;
      this.scene.pause();
    } else {
      this.scene.resume();
    }
  }

  restartLevel(): void {
    this.cancelTimers();
    this.shell.hideDialog("result");
    this.session.restart();
    this.resetView();
  }

  /** Pause menu: wipes progress and starts the campaign over at level 1. */
  newGame(): void {
    this.cancelTimers();
    this.shell.hideDialog("result");
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.session.newGame();
    this.resetView();
  }

  nextLevel(): void {
    this.cancelTimers();
    this.shell.hideDialog("result");
    this.session.next();
    this.resetView();
  }

  prevLevel(): void {
    this.cancelTimers();
    this.shell.hideDialog("result");
    this.session.previous();
    this.resetView();
  }

  /** Loads an arbitrary level for practice; progress is never saved. */
  loadLevel(index: number): void {
    this.cancelTimers();
    this.shell.hideDialog("result");
    this.session.cheatLoad(index);
    this.resetView();
  }

  /** Level block for the shared cheat menu. */
  cheatLevels(): CheatLevelNav {
    const session = this.session;
    return {
      level: session.levelIndex,
      hint: `Levels 1-${CAMPAIGN_LEVELS}, 101+ endless. Jumps are practice runs.`,
      select: (level) => this.loadLevel(level),
      next: () => this.loadLevel(session.levelIndex + 1),
      prev: () => this.loadLevel(session.levelIndex - 1),
    };
  }

  cheat(kind: CheatKind): void {
    if (this.isFrozen()) return;
    if (!this.session.cheat(kind)) return;
    this.render();
  }

  showHint(): void {
    if (this.isFrozen()) return;
    const hint = this.session.bestCount();
    if (!hint) {
      this.status = "No roll available right now.";
      this.render();
      return;
    }
    this.hintCount = hint.count;
    this.status = `Hint: roll ${hint.count} ${hint.count === 1 ? "die" : "dice"} for +${hint.total}${hint.bonusName ? ` (${hint.bonusName})` : ""}.`;
    this.render();
  }

  /* ------------------------------- lifecycle -------------------------------- */

  private isFrozen(): boolean {
    return this.shell.isPaused() || this.shell.isDialogOpen();
  }

  private resetView(): void {
    this.diceFaces = [0, 0, 0, 0, 0];
    this.history = [];
    this.status = null;
    this.hintCount = null;
    this.rolling = false;
    this.render();
  }

  private bindInput(): void {
    this.input.keyboard?.on("keydown", this.handleKey, this);
  }

  private cancelTimers(): void {
    this.botTimer?.remove(false);
    this.botTimer = null;
    this.fxTimer?.remove(false);
    this.fxTimer = null;
    this.resultTimer?.remove(false);
    this.resultTimer = null;
    this.pendingResult = null;
  }

  /* --------------------------------- input ---------------------------------- */

  private handleKey(event: KeyboardEvent): void {
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) return;
    if (event.ctrlKey || event.metaKey || event.altKey || event.repeat) return;

    if (event.code === "KeyH") {
      event.preventDefault();
      this.toggleHelp();
      return;
    }
    if (event.code === "KeyC") {
      event.preventDefault();
      this.toggleCheats();
      return;
    }
    if (event.code === "KeyI") {
      event.preventDefault();
      this.showHint();
      return;
    }
    if (event.code === "KeyR") {
      event.preventDefault();
      this.restartLevel();
      return;
    }
    if (event.code === "KeyN") {
      if (this.session.match.phase === "over" && this.session.match.winner === 0) {
        event.preventDefault();
        this.nextLevel();
      }
      return;
    }

    if (this.isFrozen()) return;
    if (event.code === "Space" || event.code === "Enter") {
      event.preventDefault();
      this.tryRoll();
      return;
    }
    const digit = /^(?:Digit|Numpad)([1-6])$/.exec(event.code);
    if (digit?.[1]) this.tryCount(Number(digit[1]));
  }

  private pollPad(): void {
    const fewer = this.shell.consumePress(0, "left") || this.shell.consumePress(0, "down");
    const more = this.shell.consumePress(0, "right") || this.shell.consumePress(0, "up");
    const roll = this.shell.consumePress(0, "roll");
    const hint = this.shell.consumePress(0, "hint");
    if (this.isFrozen()) return;
    if (fewer) this.tryCount(this.session.match.counts[0] - 1);
    if (more) this.tryCount(this.session.match.counts[0] + 1);
    if (roll) this.tryRoll();
    if (hint) this.showHint();
  }

  private tryCount(value: number): void {
    if (!this.session.canRoll || this.rolling) return;
    this.session.setCount(Math.max(1, Math.min(MAX_DICE, value)));
    this.render();
  }

  private tryRoll(): void {
    if (!this.session.canRoll || this.rolling || this.isFrozen()) return;
    const last = this.session.roll();
    if (!last) return;
    this.hintCount = null;
    this.status = null;
    this.animateRoll(last);
  }

  private updateBot(): void {
    if (this.botTimer) {
      if (this.isFrozen() || this.rolling || !this.session.needsBot()) {
        this.botTimer.remove(false);
        this.botTimer = null;
      }
      return;
    }
    if (this.isFrozen() || this.rolling || !this.session.needsBot()) return;
    this.botTimer = this.time.delayedCall(BOT_DELAY_MS, () => {
      this.botTimer = null;
      if (this.isFrozen() || this.rolling || !this.session.needsBot()) return;
      const last = this.session.botRoll();
      if (last) this.animateRoll(last);
    });
  }

  private animateRoll(last: LastRoll): void {
    this.fxTimer?.remove(false);
    this.rolling = true;
    this.render();

    const random = createSeededRandom(last.id * 2654435761 + last.total + 1);
    const faces = last.dice.length > 0 ? last.dice : [1];
    const shuffle = (): void => {
      this.diceFaces = faces.map(() => 1 + Math.floor(random() * 6));
      this.renderDice();
    };
    shuffle();

    let remaining = 3;
    const tick = (): void => {
      if (!this.rolling) return;
      if (remaining > 0) {
        remaining -= 1;
        shuffle();
        this.fxTimer = this.time.delayedCall(70, tick);
        return;
      }
      this.fxTimer = null;
      this.rolling = false;
      this.diceFaces = [...last.dice];
      if (this.history[0]?.id !== last.id) {
        this.history.unshift({ id: last.id, seat: last.seat, dice: [...last.dice], total: last.total });
        this.history = this.history.slice(0, 6);
      }
      this.render();
    };
    this.fxTimer = this.time.delayedCall(70, tick);
  }

  /* --------------------------------- layout --------------------------------- */

  private layout(): void {
    const width = this.scale.width;
    const height = this.scale.height;
    const compact = width < 620 || height < 430;
    const margin = compact ? 10 : 18;
    const seatGap = compact ? 8 : 12;
    const seatH = compact ? 72 : 90;
    const seatW = Math.min((width - margin * 2 - seatGap) / 2, 300);
    const seatY = margin;
    const diceSize = Phaser.Math.Clamp(Math.min(width / 12, height / 14), 24, 46);
    const diceY = seatY + seatH + (compact ? 32 : 46);
    const resultY = diceY + diceSize / 2 + (compact ? 18 : 26);
    const pickY = Math.min(height - 96, resultY + (compact ? 36 : 48));
    const chipH = compact ? 30 : 34;
    const pickGap = 6;
    const chipW = Math.min(46, (Math.min(width - margin * 2, 380) - pickGap * 5) / 6);
    const rollY = Math.min(height - 54, pickY + chipH / 2 + (compact ? 30 : 38));
    const rollW = Math.min(200, width - margin * 2);
    const rollH = compact ? 38 : 44;
    const statusY = Math.min(height - 14, rollY + rollH / 2 + (compact ? 24 : 30));

    this.metrics = {
      width,
      height,
      compact,
      margin,
      seatW,
      seatH,
      seatY,
      seatGap,
      diceSize,
      diceY,
      resultY,
      pickY,
      chipW,
      chipH,
      pickGap,
      rollY,
      rollW,
      rollH,
      statusY,
    };
    this.wall?.setSize(width, height);
    this.render();
  }

  /* --------------------------------- render --------------------------------- */

  private render(): void {
    const metrics = this.metrics;
    const layer = this.uiLayer;
    if (!metrics || !layer) return;
    layer.removeAll(true);

    this.drawSeat(0, metrics.width / 2 - metrics.seatW - metrics.seatGap / 2);
    this.drawSeat(1, metrics.width / 2 + metrics.seatGap / 2);
    this.drawResult(metrics);
    this.drawPicker(metrics);
    this.drawRollButton(metrics);
    this.drawStatus(metrics);
    this.drawHistory(metrics);
    this.renderDice();
    this.updateHud();
  }

  private label(
    x: number,
    y: number,
    text: string,
    size: PixelTextSize,
    color: string,
    options: LabelOptions = {},
  ): Phaser.GameObjects.Text {
    const node = this.add
      .text(
        Math.round(x),
        Math.round(y),
        text,
        pixelTextStyle(size, color, { bold: options.bold, family: options.family }),
      )
      .setOrigin(options.originX ?? 0, options.originY ?? 0);
    this.uiLayer?.add(node);
    return node;
  }

  /* --------------------------------- seats ---------------------------------- */

  private drawSeat(seat: 0 | 1, x: number): void {
    const metrics = this.metrics;
    const layer = this.uiLayer;
    if (!metrics || !layer) return;
    const match = this.session.match;
    const { seatY, seatW, seatH } = metrics;
    const active = match.phase === "play" && match.turn === seat;
    const left = Math.round(x);
    const top = Math.round(seatY);
    const width = Math.round(seatW);
    const height = Math.round(seatH);

    const panel = this.add.graphics();
    layer.add(panel);
    hardShadow(panel, left, top, width, height, 2);
    bevelRect(panel, left, top, width, height, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    if (active) {
      pixelRect(panel, left + 3, top + 3, width - 6, 2, GOLD);
      pixelRect(panel, left + 3, top + height - 5, width - 6, 2, GOLD);
      pixelRect(panel, left + 3, top + 3, 2, height - 6, GOLD);
      pixelRect(panel, left + width - 5, top + 3, 2, height - 6, GOLD);
    }

    // Navy nameplate strip with a cartridge marker and the rolls-left cell.
    const stripX = left + 4;
    const stripY = top + 4;
    const stripW = width - 8;
    pixelRect(panel, stripX, stripY, stripW, 20, NAVY);
    pixelRect(panel, stripX, stripY + 20, stripW, 1, NAVY_DARK);

    const markerX = stripX + 6;
    pixelRect(panel, markerX, stripY + 6, 8, 8, seat === 0 ? C.accent : C.rival);
    pixelRect(panel, markerX, stripY + 6, 8, 1, CHROME_LIGHT);
    pixelRect(panel, markerX, stripY + 6, 1, 8, CHROME_LIGHT);

    let nameX = markerX + 16;
    if (active) {
      fillPolygon(
        panel,
        [
          [nameX, stripY + 6],
          [nameX + 6, stripY + 10],
          [nameX, stripY + 14],
        ],
        GOLD,
      );
      nameX += 10;
    }
    this.label(nameX, stripY + 4, seat === 0 ? "YOU" : "BOT", 12, TEXT.white, { bold: true });

    const leftW = 60;
    const leftX = stripX + stripW - leftW - 4;
    wellRect(panel, leftX, stripY + 2, leftW, 16, PAPER, {
      thickness: 1,
      dark: CHROME_DARK,
      light: PAPER,
    });
    this.label(leftX + leftW / 2, stripY + 4, `${match.left[seat]} left`, 12, TEXT.black, {
      originX: 0.5,
    });

    const scoreSize: PixelTextSize = metrics.compact ? 24 : 32;
    const scoreY = top + (metrics.compact ? 28 : 30);
    this.label(left + 10, scoreY, String(match.scores[seat]), scoreSize, TEXT.black, {
      family: "display",
    });
    this.label(left + width - 10, scoreY + (scoreSize === 32 ? 18 : 12), `/ ${match.target}`, 12, TEXT.muted, {
      originX: 1,
    });

    // Segmented progress track: sunken paper well, navy (you) or maroon (bot).
    const barX = left + 10;
    const barY = top + height - 14;
    const barW = width - 20;
    wellRect(panel, barX, barY, barW, 8, PAPER, { thickness: 1, dark: CHROME_DARK, light: PAPER });
    const ratio = Phaser.Math.Clamp(match.scores[seat] / Math.max(1, match.target), 0, 1);
    const segment = 6;
    const step = segment + 2;
    const cells = Math.max(1, Math.floor((barW - 4) / step));
    const filled = Math.round(cells * ratio);
    const fillColor = ratio >= 1 ? GOLD : seat === 0 ? NAVY : MAROON;
    for (let index = 0; index < filled; index += 1) {
      pixelRect(panel, barX + 2 + index * step, barY + 2, segment, 4, fillColor);
    }
  }

  /* --------------------------------- result --------------------------------- */

  private drawResult(metrics: SceneMetrics): void {
    const last = this.session.match.last;
    const layer = this.uiLayer;
    if (!last || !layer) return;

    const tray = this.trayRect(metrics);
    const pickTop = Math.round(metrics.pickY - metrics.chipH / 2);
    const space = pickTop - (tray.top + tray.height);
    if (space < 18) return;
    const totalSize: PixelTextSize = space >= 40 ? 32 : space >= 32 ? 24 : 16;

    const total = this.label(0, 0, `+${last.total}`, totalSize, last.seat === 0 ? TEXT.lime : TEXT.gold, {
      family: "display",
    });
    const bonus =
      last.bonus > 0
        ? this.label(0, 0, `+${last.bonus} ${last.bonusName}`, 12, TEXT.cyan, { bold: true })
        : null;

    const totalW = total.width;
    const bonusW = bonus?.width ?? 0;
    const gap = bonus ? 10 : 0;
    const groupW = totalW + gap + bonusW;
    const groupLeft = Math.round(metrics.width / 2 - groupW / 2);
    const groupTop = Math.round(tray.top + tray.height + Math.max(0, Math.floor((space - totalSize) / 2)));

    total.setPosition(groupLeft, groupTop);
    if (bonus) bonus.setPosition(groupLeft + totalW + gap, groupTop + (totalSize >= 24 ? 8 : 4));

    const marker = this.add.graphics();
    layer.add(marker);
    pixelRect(
      marker,
      groupLeft - 12,
      groupTop + Math.round(totalSize / 2) - 4,
      8,
      8,
      last.seat === 0 ? C.accent : C.rival,
    );
  }

  /* --------------------------------- picker --------------------------------- */

  private drawPicker(metrics: SceneMetrics): void {
    const layer = this.uiLayer;
    if (!layer) return;
    const match = this.session.match;
    const enabled = this.session.canRoll && !this.rolling;
    const selected = match.counts[0];
    const totalW = metrics.chipW * 6 + metrics.pickGap * 5;
    const startX = metrics.width / 2 - totalW / 2;

    for (let face = 1; face <= 6; face += 1) {
      const x = startX + (face - 1) * (metrics.chipW + metrics.pickGap) + metrics.chipW / 2;
      const y = metrics.pickY;
      const cx = Math.round(x);
      const cy = Math.round(y);
      const on = face === selected;
      const hinted = face === this.hintCount;
      const chipW = Math.round(metrics.chipW);
      const chipH = Math.round(metrics.chipH);
      const left = cx - Math.floor(chipW / 2);
      const top = cy - Math.floor(chipH / 2);

      const chip = this.add.graphics();
      layer.add(chip);
      if (on) {
        bevelRect(chip, left, top, chipW, chipH, {
          raised: false,
          fill: NAVY,
          light: NAVY_LIGHT,
          dark: NAVY_DARK,
          thickness: 2,
        });
      } else {
        bevelRect(chip, left, top, chipW, chipH, {
          fill: enabled ? CHROME : MIX.silverLight,
          light: CHROME_LIGHT,
          dark: enabled ? CHROME_DARK : VGA.gray,
          thickness: 2,
        });
      }
      if (hinted) {
        pixelRect(chip, left + 2, top + 2, chipW - 4, 2, GOLD);
        pixelRect(chip, left + 2, top + chipH - 4, chipW - 4, 2, GOLD);
        pixelRect(chip, left + 2, top + 2, 2, chipH - 4, GOLD);
        pixelRect(chip, left + chipW - 4, top + 2, 2, chipH - 4, GOLD);
      }

      // Each chip is a miniature die face plus its count, so the row reads
      // as "how many dice", not as six anonymous numbers.
      const dieSize = Math.max(12, Math.round((chipH - 12) / 2) * 2);
      const dieCx = left + 5 + dieSize / 2;
      bevelRect(chip, Math.round(dieCx - dieSize / 2), cy - dieSize / 2, dieSize, dieSize, {
        fill: IVORY,
        light: CHROME_LIGHT,
        dark: VGA.gray,
        thickness: 2,
      });
      this.drawPips(chip, dieCx, cy, dieSize, face, INK);

      const numX = left + 5 + dieSize + (chipW - 5 - dieSize) / 2;
      this.label(numX, cy, String(face), 14, on ? TEXT.white : enabled ? TEXT.black : TEXT.muted, {
        bold: true,
        originX: 0.5,
        originY: 0.5,
      });

      const zone = this.add.zone(x, y, metrics.chipW, metrics.chipH).setInteractive({ useHandCursor: enabled });
      zone.on("pointerdown", () => this.tryCount(face));
      layer.add(zone);
    }
  }

  /* --------------------------------- button --------------------------------- */

  private drawRollButton(metrics: SceneMetrics): void {
    const layer = this.uiLayer;
    if (!layer) return;
    const enabled = this.session.canRoll && !this.rolling;
    const x = metrics.width / 2;
    const y = metrics.rollY;
    const left = Math.round(x - metrics.rollW / 2);
    const top = Math.round(y - metrics.rollH / 2);
    const width = Math.round(metrics.rollW);
    const height = Math.round(metrics.rollH);

    const button = this.add.graphics();
    layer.add(button);
    hardShadow(button, left, top, width, height, 2);
    if (enabled) {
      bevelRect(button, left, top, width, height, {
        fill: NAVY,
        light: NAVY_LIGHT,
        dark: NAVY_DARK,
        thickness: 3,
      });
    } else if (this.rolling) {
      bevelRect(button, left, top, width, height, {
        raised: false,
        fill: NAVY,
        light: NAVY_LIGHT,
        dark: NAVY_DARK,
        thickness: 3,
      });
    } else {
      bevelRect(button, left, top, width, height, {
        fill: CHROME,
        light: CHROME_LIGHT,
        dark: CHROME_DARK,
        thickness: 3,
      });
    }

    const count = this.session.match.counts[0];
    const caption = this.rolling ? "ROLLING..." : `ROLL ${count} ${count === 1 ? "DIE" : "DICE"}`;
    this.label(x, y, caption, 16, enabled || this.rolling ? TEXT.white : TEXT.muted, {
      bold: true,
      originX: 0.5,
      originY: 0.5,
    });

    const zone = this.add.zone(x, y, metrics.rollW, metrics.rollH).setInteractive({ useHandCursor: enabled });
    zone.on("pointerdown", () => this.tryRoll());
    layer.add(zone);
  }

  /* --------------------------------- status --------------------------------- */

  private drawStatus(metrics: SceneMetrics): void {
    const text = this.status ?? this.derivedStatus();
    const maxChars = Math.max(8, Math.floor((metrics.width - metrics.margin * 2) / 7));
    this.label(metrics.width / 2, metrics.statusY, fitText(text, maxChars), 12, this.hintCount ? TEXT.gold : TEXT.silver, {
      bold: true,
      originX: 0.5,
    });
  }

  private derivedStatus(): string {
    const match = this.session.match;
    if (match.phase === "over") {
      if (match.winner === "draw") return "Draw - nobody reached the target.";
      return match.winner === 0 ? "You win!" : "Bot wins";
    }
    if (this.rolling) return "Rolling...";
    return match.turn === 0 ? "Your turn - pick dice and roll" : "Bot's turn";
  }

  /* -------------------------------- history --------------------------------- */

  private drawHistory(metrics: SceneMetrics): void {
    const layer = this.uiLayer;
    if (!layer) return;
    const rows = metrics.compact ? 2 : 4;
    const entries = this.history.slice(0, rows);
    const panelW = Math.min(metrics.width - metrics.margin * 2, 430);
    const rowH = 16;
    const bodyH = Math.max(1, entries.length) * rowH + 6;
    const top = Math.round(metrics.statusY + 22);
    if (top + 15 + bodyH > metrics.height - 4) return;
    const left = Math.round((metrics.width - panelW) / 2);

    this.label(left + 2, top, "RECENT ROLLS", 12, TEXT.silver, { bold: true });

    const well = this.add.graphics();
    layer.add(well);
    wellRect(well, left, top + 15, panelW, bodyH, PAPER, {
      thickness: 2,
      light: PAPER,
      dark: CHROME_DARK,
    });

    if (entries.length === 0) {
      this.label(left + 8, top + 19, "No rolls yet.", 12, TEXT.muted);
      return;
    }

    const maxDice = Math.max(1, Math.floor((panelW - 110) / 14));
    entries.forEach((entry, index) => {
      const rowY = top + 18 + index * rowH;
      this.label(left + 8, rowY, entry.seat === 0 ? "YOU" : "BOT", 12, entry.seat === 0 ? TEXT.navy : TEXT.maroon, {
        bold: true,
      });
      let diceX = left + 42;
      for (const face of entry.dice.slice(0, maxDice)) {
        this.drawMiniDie(well, diceX, rowY + 2, face);
        diceX += 14;
      }
      this.label(left + panelW - 8, rowY, `+${entry.total}`, 12, TEXT.black, {
        bold: true,
        originX: 1,
      });
    });
  }

  /* ---------------------------------- dice ---------------------------------- */

  private trayRect(metrics: SceneMetrics): Rect {
    const size = Math.round(metrics.diceSize);
    const gap = Math.max(6, Math.round(size * 0.18));
    const width = Math.min(
      metrics.width - metrics.margin * 2,
      Math.max(200, 6 * size + 5 * gap + (metrics.compact ? 24 : 40)),
    );
    const height = size + (metrics.compact ? 16 : 28);
    return {
      left: Math.round((metrics.width - width) / 2),
      top: Math.round(metrics.diceY - height / 2),
      width: Math.round(width),
      height: Math.round(height),
    };
  }

  private renderDice(): void {
    const layer = this.diceLayer;
    const metrics = this.metrics;
    if (!layer || !metrics) return;
    layer.removeAll(true);

    this.drawTray(metrics);

    const idle = !this.rolling && !this.session.match.last;
    const faces = idle
      ? Array.from({ length: this.session.match.counts[0] }, () => 0)
      : this.diceFaces;
    const size = Math.round(metrics.diceSize);
    const gap = Math.max(6, Math.round(size * 0.18));
    const totalW = faces.length * size + (faces.length - 1) * gap;
    const startX = Math.round(metrics.width / 2 - totalW / 2);

    faces.forEach((face, index) => {
      const x = startX + index * (size + gap) + size / 2;
      const jitter = this.rolling ? (index % 2 === 0 ? -1 : 1) : 0;
      this.drawDie(layer, x, Math.round(metrics.diceY) + jitter, size, face);
    });
  }

  private drawTray(metrics: SceneMetrics): void {
    const layer = this.diceLayer;
    if (!layer) return;
    const tray = this.trayRect(metrics);
    const g = this.add.graphics();
    layer.add(g);

    hardShadow(g, tray.left, tray.top, tray.width, tray.height, 3);
    bevelRect(g, tray.left, tray.top, tray.width, tray.height, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    wellRect(g, tray.left + 6, tray.top + 6, tray.width - 12, tray.height - 12, FELT, {
      thickness: 2,
      light: MIX.silverLight,
      dark: FELT_DEEP,
    });
    ditherFill(
      g,
      tray.left + 8,
      tray.top + 8,
      tray.width - 16,
      tray.height - 16,
      FELT,
      FELT_DEEP,
      DITHER.check25,
      4,
    );
  }

  private drawDie(
    layer: Phaser.GameObjects.Container,
    x: number,
    y: number,
    size: number,
    face: number,
  ): void {
    const die = this.add.graphics();
    layer.add(die);
    const s = Math.max(12, Math.round(size));
    const left = Math.round(x - s / 2);
    const top = Math.round(y - s / 2);
    const bevel = Math.max(2, Math.round(s * 0.12));

    hardShadow(die, left, top, s, s, Math.max(1, Math.round(s * 0.06)));
    bevelRect(die, left, top, s, s, {
      fill: face === 0 ? MIX.silverLight : IVORY,
      light: CHROME_LIGHT,
      dark: VGA.gray,
      thickness: bevel,
    });
    this.drawPips(die, x, y, s, face, INK);
  }

  private drawMiniDie(g: Phaser.GameObjects.Graphics, x: number, y: number, face: number): void {
    const size = 12;
    pixelRect(g, x, y, size, size, IVORY);
    pixelRect(g, x, y, size, 1, CHROME_LIGHT);
    pixelRect(g, x, y, 1, size, CHROME_LIGHT);
    pixelRect(g, x, y + size - 1, size, 1, VGA.gray);
    pixelRect(g, x + size - 1, y, 1, size, VGA.gray);
    this.drawPips(g, x + size / 2, y + size / 2, size, face, INK);
  }

  private drawPips(
    g: Phaser.GameObjects.Graphics,
    cx: number,
    cy: number,
    size: number,
    face: number,
    color: number,
  ): void {
    const spread = Math.max(2, Math.round(size * 0.24));
    const pip = size >= 20 ? Math.max(2, Math.round(size * 0.1)) : 2;
    for (const [gx, gy] of PIP_LAYOUT[face] ?? []) {
      pixelRect(
        g,
        Math.round(cx + gx * spread - pip / 2),
        Math.round(cy + gy * spread - pip / 2),
        pip,
        pip,
        color,
      );
    }
  }

  /* ---------------------------------- HUD ----------------------------------- */

  private updateHud(): void {
    const session = this.session;
    const match = session.match;
    this.shell.setChip("level", session.label);
    this.shell.setChip("you", `${match.scores[0]}/${match.target}`);
    this.shell.setChip("bot", `${match.scores[1]}/${match.target}`);
    this.shell.setChip("left", String(match.left[0]));
    this.shell.setChip("best", session.bestLabel);
    this.shell.setChip("status", this.status ?? this.derivedStatus());
  }

  /* --------------------------------- dialogs -------------------------------- */

  private toggleHelp(): void {
    if (this.shell.isDialogOpen("help")) {
      this.shell.hideDialog("help");
      return;
    }
    this.shell.hideDialog("cheats");
    this.hooks.onHelp();
  }

  private toggleCheats(): void {
    if (this.shell.isDialogOpen("cheats")) {
      this.shell.hideDialog("cheats");
      return;
    }
    if (this.shell.isDialogOpen("help")) return;
    this.hooks.onCheats();
  }

  private handleResult(result: DiceRollerResult): void {
    this.pendingResult = result;
    this.updateHud();
    this.scheduleResult();
  }

  private scheduleResult(): void {
    if (this.resultTimer || !this.pendingResult) return;
    this.resultTimer = this.time.delayedCall(600, () => {
      this.resultTimer = null;
      const result = this.pendingResult;
      if (!result) return;
      this.pendingResult = null;
      this.showResult(result);
    });
  }

  private showResult(result: DiceRollerResult): void {
    const title = result.draw ? "Draw" : result.won ? "You win!" : "Bot wins";
    const parts = [`You ${result.scores[0]} - ${result.scores[1]} Bot (target ${result.target}).`];
    if (result.assisted) parts.push("Assisted round - the campaign did not advance.");
    else if (result.won) parts.push(result.best ? "New best score!" : "Campaign advanced.");
    else if (result.draw) parts.push("Tie - retry to clear this level.");
    else parts.push("Try this level again.");

    const actions: DialogAction[] = [{ label: "Replay", onClick: () => this.restartLevel() }];
    if (result.won) {
      actions.push({
        label: result.level >= CAMPAIGN_LEVELS ? "Next endless" : "Next level",
        variant: "primary",
        onClick: () => this.nextLevel(),
      });
    } else {
      actions.push({ label: "Try again", variant: "primary", onClick: () => this.restartLevel() });
    }
    this.shell.showDialog("result", { title, body: parts.join(" "), actions });
  }
}

/** Trims a line to the well it has to live in; "..." keeps it honest. */
function fitText(value: string, maxChars: number): string {
  if (maxChars <= 3) return "";
  return value.length <= maxChars ? value : `${value.slice(0, maxChars - 3)}...`;
}
