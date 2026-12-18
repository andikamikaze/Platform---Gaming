/*
 * Phaser view for Number Hunt. All rules live in logic.ts/session.ts; this
 * file draws the secret-range console and turns keypad/keyboard/pad input
 * into guesses.
 *
 * Visuals follow the retro OS 9x system: a silver application panel floating
 * on the teal desktop dither, paper wells for the number display, range and
 * keypad, and bevel direction (raised keys, sunken cells) carrying depth.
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
  wellRect,
} from "../../engine/pixel";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import { CAMPAIGN_LEVELS } from "./logic";
import { NumberHuntSession, type HuntResult, levelLabel } from "./session";

const C = cartridge("number-hunt");

/** Console colours: silver OS chrome around paper wells, navy/yellow hunt. */
const COL = {
  desktop: VGA.teal,
  desktopDeep: MIX.deepTeal,
  frame: VGA.silver,
  frameLight: VGA.white,
  frameDark: MIX.inkMuted,
  paper: C.paper,
  ink: C.ink,
  muted: MIX.inkMuted,
  brand: C.field,
  brandDeep: C.fieldDeep,
  accent: C.reward,
  ok: VGA.green,
  warn: VGA.olive,
  danger: C.danger,
  maroon: VGA.maroon,
  silverLight: MIX.silverLight,
  gray: VGA.gray,
} as const;

type Tone = "neutral" | "up" | "down" | "ok" | "bad";

interface KeyNode {
  /** Invisible interactive rectangle; the face is drawn in the graphics layer. */
  hit: Phaser.GameObjects.Rectangle;
  label: Phaser.GameObjects.Text;
  key: string;
}

interface HistoryNode {
  label: Phaser.GameObjects.Text;
}

interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface NumberHuntSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

const KEYPAD: ReadonlyArray<readonly [string, string]> = [
  ["1", "1"],
  ["2", "2"],
  ["3", "3"],
  ["4", "4"],
  ["5", "5"],
  ["6", "6"],
  ["7", "7"],
  ["8", "8"],
  ["9", "9"],
  ["del", "DEL"],
  ["0", "0"],
  ["ok", "OK"],
];

const MAX_DOTS = 16;
const KEY_FLASH_MS = 140;

/** Phaser view for Number Hunt; rules and campaign state live elsewhere. */
export class NumberHuntScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: NumberHuntSceneHooks;
  private readonly session: NumberHuntSession;

  private backdrop: Phaser.GameObjects.TileSprite | null = null;
  private chrome: Phaser.GameObjects.Graphics | null = null;
  private faces: Phaser.GameObjects.Graphics | null = null;
  private titleText: Phaser.GameObjects.Text | null = null;
  private displayText: Phaser.GameObjects.Text | null = null;
  private hintText: Phaser.GameObjects.Text | null = null;
  private loText: Phaser.GameObjects.Text | null = null;
  private hiText: Phaser.GameObjects.Text | null = null;
  private readonly historyNodes: HistoryNode[] = [];
  private readonly keys: KeyNode[] = [];

  private entry = "";
  private lastGuess: number | null = null;
  private pausedView = false;
  private hoverKey: string | null = null;
  private lastKey: string | null = null;
  private flashTimer: Phaser.Time.TimerEvent | null = null;

  private centerX = 0;
  private compact = false;
  private gap = 8;
  private panelBox: Box = { left: 0, top: 0, width: 0, height: 0 };
  private headerBox: Box = { left: 0, top: 0, width: 0, height: 0 };
  private displayBox: Box = { left: 0, top: 0, width: 0, height: 0 };
  private hintBox: Box = { left: 0, top: 0, width: 0, height: 0 };
  private barLeft = 0;
  private barWidth = 0;
  private barY = 0;
  private barTrackH = 16;
  private dotsY = 0;
  private histY = 0;
  private historyVisible = true;
  private keyTop = 0;
  private keypadH = 0;
  private keyW = 0;
  private keyH = 0;

  constructor(shell: GameShell, hooks: NumberHuntSceneHooks) {
    super("number-hunt");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new NumberHuntSession({
      onHud: () => this.updateHud(),
      onResult: (result) => this.handleResult(result),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(COL.desktop);
    this.backdrop = this.add
      .tileSprite(
        0,
        0,
        10,
        10,
        patternTexture(this, "number-hunt-desktop", COL.desktop, COL.desktopDeep, DITHER.check50, 2),
      )
      .setOrigin(0, 0);
    this.chrome = this.add.graphics();
    this.faces = this.add.graphics();

    this.titleText = this.add
      .text(0, 0, "NUMBER HUNT", pixelTextStyle(12, hex(VGA.white), { bold: true }))
      .setOrigin(0, 0.5);
    this.displayText = this.add
      .text(0, 0, "--", pixelTextStyle(32, hex(COL.brand), { family: "display" }))
      .setOrigin(0.5);
    this.hintText = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(COL.muted), { bold: true }))
      .setOrigin(0, 0.5);
    this.loText = this.add
      .text(0, 0, "1", pixelTextStyle(12, hex(COL.accent), { bold: true }))
      .setOrigin(0, 0.5)
      .setShadow(1, 1, "#000000", 0, true, true);
    this.hiText = this.add
      .text(0, 0, "100", pixelTextStyle(12, hex(COL.accent), { bold: true }))
      .setOrigin(1, 0.5)
      .setShadow(1, 1, "#000000", 0, true, true);

    this.buildKeypad();
    this.layout();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.flashTimer?.remove(false);
      this.flashTimer = null;
      this.input.keyboard?.removeAllListeners();
    });
    this.resetHint();
  }

  update(): void {
    if (this.shell.consumePress(0, "erase")) this.backspace();
    if (this.shell.consumePress(0, "hint")) this.hintCheat();
    if (this.shell.consumePress(0, "enter")) this.submit();
  }

  /* ------------------------------ public actions ----------------------------- */

  restartLevel(): void {
    this.closeDialogs();
    this.session.restart();
    this.resetRound();
  }

  /** Pause menu: wipes progress and starts the campaign over at level 1. */
  newGame(): void {
    this.closeDialogs();
    this.session.newGame();
    this.resetRound();
  }

  nextLevel(): void {
    this.closeDialogs();
    this.session.next();
    this.resetRound();
  }

  /** Loads an arbitrary level for practice; progress is never saved. */
  loadLevel(index: number): void {
    this.closeDialogs();
    this.session.cheatJump(Math.max(1, Math.floor(index)));
    this.resetRound();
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

  setPaused(paused: boolean): void {
    this.pausedView = paused;
    if (paused) {
      this.scene.pause();
      this.updateHud();
      return;
    }
    for (const control of ["erase", "hint", "enter"]) this.shell.consumePress(0, control);
    this.scene.resume();
    this.updateHud();
  }

  get revealOn(): boolean {
    return this.session.reveal;
  }

  get quickNarrowOn(): boolean {
    return this.session.quickNarrow;
  }

  toggleRevealCheat(): void {
    const on = this.session.toggleReveal();
    this.updateHud();
    this.setHint(on ? `Secret revealed: ${this.session.state.secret}` : "Secret hidden again", on ? "ok" : "neutral");
  }

  toggleQuickNarrowCheat(): void {
    const on = this.session.toggleQuickNarrow();
    this.setHint(on ? "Auto-narrow on - ranges snap around the secret" : "Auto-narrow off", on ? "ok" : "neutral");
  }

  hintCheat(): void {
    if (this.isFrozen()) return;
    const mid = this.session.hint();
    if (mid === null) return;
    this.setHint(`Try ${mid} - it splits the remaining range`, "neutral");
  }

  refillTriesCheat(): void {
    if (!this.session.refillTries()) return;
    this.render();
    this.setHint("Tries refilled - keep guessing", "neutral");
  }

  /* -------------------------------- lifecycle -------------------------------- */

  private isFrozen(): boolean {
    return this.pausedView || this.shell.isPaused() || this.shell.isDialogOpen() || this.session.over;
  }

  private resetRound(): void {
    this.entry = "";
    this.lastGuess = null;
    this.resetHint();
    this.render();
  }

  private resetHint(): void {
    const { min, max, attempts } = this.session.state;
    this.setHint(`Find ${min}-${max} in ${attempts} tries`, "neutral");
  }

  /* --------------------------------- layout ---------------------------------- */

  private layout(): void {
    const { width, height } = this.scale;
    const margin = 12;
    // The shared touch pad overlays the bottom of the stage.
    const padBand = Math.min(150, Math.max(92, height * 0.18));
    const usable = Math.max(200, height - padBand - 8);
    const contentW = Math.max(220, Math.min(width - margin * 2, 460));
    const left = Math.floor(width / 2 - contentW / 2);
    // Short landscape stages drop the title bar and the history row.
    const compact = usable < 420;
    const gap = compact ? 5 : 8;
    const headerH = compact ? 0 : 20;

    const displayH = Math.round(
      compact ? Math.max(30, Math.min(44, usable * 0.12)) : Math.max(40, Math.min(72, usable * 0.13)),
    );
    const hintH = compact ? 20 : 24;
    const barH = compact ? 22 : 30;
    const dotsH = compact ? 10 : 16;
    const histH = compact ? 0 : 28;
    const fixed = displayH + hintH + barH + dotsH + histH + gap * 5;
    const keypadH = Math.min(compact ? 220 : 260, Math.max(88, Math.floor(usable - fixed - headerH - 12)));
    const keyH = Math.max(compact ? 18 : 24, Math.floor((keypadH - gap * 3) / 4));
    const keyW = Math.floor((contentW - gap * 2) / 3);
    const totalH = headerH + fixed + keypadH;
    const top = Math.max(10, Math.floor((usable - totalH) / 2));

    this.compact = compact;
    this.gap = gap;
    this.centerX = Math.floor(width / 2);
    this.panelBox = { left: left - 10, top: top - 10, width: contentW + 20, height: totalH + 20 };
    this.headerBox =
      headerH > 0 ? { left: left - 6, top: top - 6, width: contentW + 12, height: 16 } : { left, top, width: 0, height: 0 };

    let y = top + headerH;
    this.displayBox = { left, top: y, width: contentW, height: displayH };
    y += displayH + gap;
    this.hintBox = { left, top: y, width: contentW, height: hintH };
    y += hintH + gap;
    this.barLeft = left + 8;
    this.barWidth = contentW - 16;
    this.barY = y + Math.floor(barH / 2);
    this.barTrackH = Math.min(20, barH);
    y += barH + gap;
    this.dotsY = y + Math.floor(dotsH / 2);
    y += dotsH + gap;
    this.histY = y + Math.floor(histH / 2);
    this.historyVisible = histH > 0;
    y += histH + gap;
    this.keyTop = y;
    this.keypadH = keypadH;
    this.keyW = keyW;
    this.keyH = keyH;

    this.backdrop?.setPosition(0, 0).setSize(width, height);
    this.titleText
      ?.setVisible(!compact)
      .setPosition(this.headerBox.left + 20, this.headerBox.top + Math.floor(this.headerBox.height / 2));
    this.displayText
      ?.setFontSize(compact ? 24 : 32)
      .setPosition(this.centerX, this.displayBox.top + Math.floor(this.displayBox.height / 2));
    this.hintText
      ?.setFontSize(12)
      .setPosition(this.hintBox.left + 8, this.hintBox.top + Math.floor(this.hintBox.height / 2))
      .setWordWrapWidth(this.hintBox.width - 16);
    this.loText?.setPosition(this.barLeft + 6, this.barY);
    this.hiText?.setPosition(this.barLeft + this.barWidth - 6, this.barY);

    for (let index = 0; index < this.keys.length; index += 1) {
      const node = this.keys[index];
      if (!node) continue;
      const row = Math.floor(index / 3);
      const col = index % 3;
      const cx = left + col * (keyW + gap) + Math.floor(keyW / 2);
      const cy = this.keyTop + row * (keyH + gap) + Math.floor(keyH / 2);
      node.hit.setPosition(cx, cy).setSize(keyW, keyH);
      // Shape.setSize does not resize the interactive hit area, so sync it.
      const input = node.hit.input;
      if (input?.hitArea instanceof Phaser.Geom.Rectangle) input.hitArea.setSize(keyW, keyH);
      node.label.setPosition(cx, cy).setFontSize(compact ? 12 : 16);
    }

    this.drawChrome();
    this.render();
  }

  /* --------------------------------- chrome ---------------------------------- */

  private drawChrome(): void {
    const g = this.chrome;
    if (!g) return;
    g.clear();

    const panel = this.panelBox;
    hardShadow(g, panel.left + 2, panel.top + 2, panel.width, panel.height, 2);
    bevelRect(g, panel.left, panel.top, panel.width, panel.height, {
      fill: COL.frame,
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 2,
    });
    bevelRect(g, panel.left + 2, panel.top + 2, panel.width - 4, panel.height - 4, {
      fill: COL.frame,
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 1,
    });

    const header = this.headerBox;
    if (header.height > 0) {
      pixelRect(g, header.left, header.top, header.width, header.height, COL.brand);
      pixelRect(g, header.left, header.top + header.height - 1, header.width, 1, COL.brandDeep);
      // 8x8 target mark: yellow ring over the navy strip.
      const ix = header.left + 6;
      const iy = header.top + Math.floor((header.height - 8) / 2);
      pixelRect(g, ix, iy, 8, 8, COL.accent);
      pixelRect(g, ix + 2, iy + 2, 4, 4, COL.brand);
      pixelRect(g, ix + 3, iy + 3, 2, 2, COL.accent);
    }

    // Paper wells: number display, hint line, range track and keypad tray.
    wellRect(g, this.displayBox.left, this.displayBox.top, this.displayBox.width, this.displayBox.height, COL.paper);
    pixelRect(
      g,
      this.displayBox.left + 2,
      this.displayBox.top + this.displayBox.height - 3,
      this.displayBox.width - 4,
      1,
      COL.silverLight,
    );
    wellRect(g, this.hintBox.left, this.hintBox.top, this.hintBox.width, this.hintBox.height, COL.paper);
    wellRect(
      g,
      this.barLeft,
      this.barY - Math.floor(this.barTrackH / 2),
      this.barWidth,
      this.barTrackH,
      COL.paper,
    );
    wellRect(g, this.displayBox.left - 4, this.keyTop - 4, this.displayBox.width + 8, this.keypadH + 8, COL.paper);
  }

  /* --------------------------------- render ---------------------------------- */

  private render(): void {
    this.faces?.clear();
    this.renderDisplay();
    this.renderBar();
    this.renderDots();
    this.renderHistory();
    this.renderKeys();
    this.updateHud();
  }

  private renderDisplay(): void {
    const shown = this.entry || (this.lastGuess === null ? "--" : String(this.lastGuess));
    const color = this.entry ? COL.brand : this.lastGuess === null ? COL.gray : COL.muted;
    this.displayText?.setText(shown).setColor(hex(color));

    // Terminal-style caret under the typed digits, drawn as a pixel run.
    const text = this.displayText;
    const g = this.faces;
    if (!text || !g || !this.entry) return;
    const caretX = Math.round(text.x + text.width / 2 + 6);
    const caretY = Math.round(text.y + text.height / 2 - 4);
    pixelRect(g, caretX, caretY, 10, 3, COL.accent);
  }

  private renderBar(): void {
    const g = this.faces;
    if (!g) return;
    const { min, max, range } = this.session.state;
    const span = Math.max(1, max - min);
    const innerX = this.barLeft + 2;
    const innerY = this.barY - Math.floor(this.barTrackH / 2) + 2;
    const innerW = this.barWidth - 4;
    const innerH = this.barTrackH - 4;
    if (innerW <= 0 || innerH <= 0) return;

    // Ruled-out numbers stay as a paper dither; the live range is solid navy.
    ditherFill(g, innerX, innerY, innerW, innerH, COL.paper, COL.silverLight, DITHER.check25, 2);
    const x0 = innerX + Math.round(((range[0] - min) / span) * innerW);
    const rawW = Math.round(((range[1] - range[0] + 1) / span) * innerW);
    const offset = Math.max(0, Math.min(innerW - 4, x0 - innerX));
    const fillW = Math.max(4, Math.min(innerW - offset, rawW));
    pixelRect(g, innerX + offset, innerY, fillW, innerH, COL.brand);
    pixelRect(g, innerX + offset, innerY + innerH - 1, fillW, 1, COL.brandDeep);

    if (this.lastGuess !== null && this.lastGuess >= min && this.lastGuess <= max) {
      const tickX = innerX + Math.round(((this.lastGuess - min) / span) * (innerW - 2));
      pixelRect(g, Math.max(innerX, Math.min(innerX + innerW - 2, tickX)), innerY, 2, innerH, COL.accent);
    }

    // One centred label once the live range is too narrow for two end labels.
    const narrow = range[1] - range[0] <= 0 || fillW < 48;
    if (narrow) {
      this.loText
        ?.setText(range[0] === range[1] ? String(range[0]) : `${range[0]}-${range[1]}`)
        .setOrigin(0.5, 0.5)
        .setX(Math.min(this.barLeft + this.barWidth - 20, Math.max(this.barLeft + 20, x0 + Math.floor(fillW / 2))));
      this.hiText?.setVisible(false).setText(String(range[1]));
    } else {
      this.loText
        ?.setText(String(range[0]))
        .setOrigin(0, 0.5)
        .setX(Math.min(this.barLeft + this.barWidth - 8, Math.max(this.barLeft + 8, x0 + 4)));
      this.hiText
        ?.setVisible(true)
        .setText(String(range[1]))
        .setX(Math.max(this.barLeft + 8, Math.min(this.barLeft + this.barWidth - 8, x0 + fillW - 4)));
    }
  }

  private renderDots(): void {
    const g = this.faces;
    if (!g) return;
    const attempts = Math.min(MAX_DOTS, this.session.state.attempts);
    const tries = this.session.state.tries;
    const cell = this.compact ? 8 : 10;
    const spacing = this.compact ? 12 : 16;
    const startX = this.centerX - Math.floor(((attempts - 1) * spacing) / 2);
    for (let index = 0; index < attempts; index += 1) {
      const x = startX + index * spacing - Math.floor(cell / 2);
      const y = this.dotsY - Math.floor(cell / 2);
      const used = index < tries;
      bevelRect(g, x, y, cell, cell, {
        raised: false,
        fill: used ? COL.accent : COL.paper,
        light: COL.frameLight,
        dark: COL.frameDark,
        thickness: 1,
      });
    }
  }

  private renderHistory(): void {
    for (const node of this.historyNodes) node.label.destroy();
    this.historyNodes.length = 0;
    if (!this.historyVisible) return;
    const history = this.session.state.history;
    if (history.length === 0) return;
    const g = this.faces;
    if (!g) return;

    const chipH = 20;
    const chipW = Math.max(48, 34 + String(this.session.state.max).length * 7);
    const spacing = 6;
    const maxChips = Math.max(1, Math.floor((this.barWidth + spacing) / (chipW + spacing)));
    const shown = history.slice(-maxChips);
    const total = shown.length * (chipW + spacing) - spacing;
    let x = this.centerX - Math.floor(total / 2) + Math.floor(chipW / 2);

    for (const item of shown) {
      const fill = item.hint === "correct" ? COL.ok : item.hint === "higher" ? COL.brand : COL.maroon;
      const light = item.hint === "correct" ? VGA.lime : item.hint === "higher" ? VGA.blue : VGA.red;
      bevelRect(g, x - Math.floor(chipW / 2), this.histY - Math.floor(chipH / 2), chipW, chipH, {
        fill,
        light,
        dark: MIX.deepGray,
        thickness: 2,
      });
      const symbol = item.hint === "higher" ? "\u25b2" : item.hint === "lower" ? "\u25bc" : "\u2713";
      const label = this.add
        .text(
          x,
          this.histY,
          `${item.n} ${symbol}`,
          pixelTextStyle(12, hex(item.hint === "higher" ? COL.accent : VGA.white), { bold: true }),
        )
        .setOrigin(0.5);
      this.historyNodes.push({ label });
      x += chipW + spacing;
    }
  }

  private renderKeys(): void {
    const g = this.faces;
    if (!g) return;
    for (let index = 0; index < this.keys.length; index += 1) {
      const node = this.keys[index];
      if (!node) continue;
      const row = Math.floor(index / 3);
      const col = index % 3;
      const x = this.displayBox.left + col * (this.keyW + this.gap);
      const y = this.keyTop + row * (this.keyH + this.gap);

      const isOk = node.key === "ok";
      const isDel = node.key === "del";
      const okArmed = isOk && this.entry.length > 0;
      const pressed = this.lastKey === node.key;
      const hover = this.hoverKey === node.key;

      let fill: number = COL.frame;
      let light: number = COL.frameLight;
      let dark: number = COL.frameDark;
      let raised = true;
      let labelColor: number = COL.ink;

      if (pressed) {
        fill = COL.accent;
        light = COL.frameLight;
        dark = COL.frameDark;
        raised = false;
        labelColor = COL.ink;
      } else if (isOk) {
        if (okArmed) {
          fill = COL.brand;
          light = VGA.blue;
          dark = COL.brandDeep;
          labelColor = VGA.white;
        } else {
          fill = COL.silverLight;
          labelColor = COL.muted;
        }
      } else if (hover) {
        fill = COL.silverLight;
      } else if (isDel) {
        labelColor = COL.maroon;
      }

      bevelRect(g, x, y, this.keyW, this.keyH, { fill, light, dark, raised, thickness: 2 });
      node.label.setColor(hex(labelColor));
    }
  }

  /* ---------------------------------- HUD ------------------------------------ */

  private updateHud(): void {
    const session = this.session;
    this.shell.setChip("level", levelLabel(session.levelIndex));
    this.shell.setChip("tries", `${session.state.tries}/${session.state.attempts}`);
    this.shell.setChip("left", String(Math.max(0, session.state.attempts - session.state.tries)));
    this.shell.setChip("range", `${session.state.range[0]}-${session.state.range[1]}`);
    this.shell.setChip("secret", session.reveal ? String(session.state.secret) : "?");
    this.shell.setChip("best", session.bestTries === null ? "\u2014" : String(session.bestTries));
    this.shell.setChip("status", this.pausedView ? "PAUSED" : session.over ? (session.win ? "WON" : "LOST") : "PLAY");
  }

  private setHint(text: string, tone: Tone): void {
    this.hintText?.setText(text).setColor(hex(toneColor(tone)));
  }

  /* --------------------------------- input ----------------------------------- */

  private bindInput(): void {
    const keyboard = this.input.keyboard;
    if (!keyboard) return;
    keyboard.on("keydown", (event: KeyboardEvent) => this.handleKey(event));
  }

  private handleKey(event: KeyboardEvent): void {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) return;
    const key = event.key;
    const lower = key.length === 1 ? key.toLowerCase() : key;

    if (key === "?") {
      event.preventDefault();
      this.hintCheat();
      return;
    }
    if (lower === "h") {
      event.preventDefault();
      this.toggleHelp();
      return;
    }
    if (lower === "c") {
      event.preventDefault();
      this.toggleCheats();
      return;
    }
    if (lower === "t") {
      event.preventDefault();
      this.hintCheat();
      return;
    }
    if (lower === "r") {
      event.preventDefault();
      this.restartLevel();
      return;
    }
    if (key === "Enter") {
      event.preventDefault();
      if (this.shell.isDialogOpen("help")) {
        this.shell.hideDialog("help");
        return;
      }
      if (this.shell.isDialogOpen("cheats")) {
        this.shell.hideDialog("cheats");
        return;
      }
      if (this.shell.isDialogOpen()) return;
      if (this.session.over) {
        if (this.session.win) this.nextLevel();
        else this.restartLevel();
        return;
      }
      this.submit();
      return;
    }

    if (this.isFrozen()) return;
    if (/^[0-9]$/.test(key)) {
      event.preventDefault();
      this.appendDigit(key);
      return;
    }
    if (key === "Backspace" || key === "Delete") {
      event.preventDefault();
      this.backspace();
    }
  }

  private toggleHelp(): void {
    if (this.shell.isDialogOpen("help")) {
      this.shell.hideDialog("help");
      return;
    }
    if (this.shell.isDialogOpen("cheats")) this.shell.hideDialog("cheats");
    else if (this.shell.isDialogOpen()) return;
    this.hooks.onHelp();
  }

  private toggleCheats(): void {
    if (this.shell.isDialogOpen("cheats")) {
      this.shell.hideDialog("cheats");
      return;
    }
    if (this.shell.isDialogOpen("help")) this.shell.hideDialog("help");
    else if (this.shell.isDialogOpen()) return;
    this.hooks.onCheats();
  }

  private closeDialogs(): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
  }

  private pressKey(key: string): void {
    if (this.isFrozen()) return;
    if (key === "ok") {
      this.submit();
      return;
    }
    if (key === "del") {
      this.backspace();
      return;
    }
    this.appendDigit(key);
  }

  private appendDigit(digit: string): void {
    const limit = Math.max(3, String(this.session.state.max).length);
    if (this.entry.length >= limit) return;
    this.entry += digit;
    this.flashKey(digit);
    this.render();
  }

  private backspace(): void {
    if (this.isFrozen()) return;
    if (this.entry.length === 0) return;
    this.entry = this.entry.slice(0, -1);
    this.flashKey("del");
    this.render();
  }

  private submit(): void {
    if (this.isFrozen() || !this.entry) return;
    const n = Number.parseInt(this.entry, 10);
    const ev = this.session.submit(n);
    this.flashKey("ok");
    if (ev === "bad") {
      this.setHint(`Pick a whole number from ${this.session.state.min} to ${this.session.state.max}`, "bad");
      this.cameras.main.shake(140, 0.004);
      this.render();
      return;
    }

    this.entry = "";
    this.lastGuess = n;
    this.render();
    if (ev === "correct") {
      this.popDisplay();
      this.setHint(`\u2713 ${n} is the secret number!`, "ok");
      return;
    }
    if (ev === "out") {
      const last = this.session.state.history[this.session.state.history.length - 1];
      if (last && last.hint !== "correct") {
        this.setHint(
          `${last.hint === "higher" ? "\u25b2" : "\u25bc"} The secret is ${last.hint} than ${n}`,
          last.hint === "higher" ? "up" : "down",
        );
      } else {
        this.setHint(`Out of tries - the secret was ${this.session.state.secret}`, "bad");
      }
      return;
    }
    this.setHint(`${ev === "higher" ? "\u25b2" : "\u25bc"} The secret is ${ev} than ${n}`, ev === "higher" ? "up" : "down");
  }

  /** Short stepped pop on the big number; no easing curves, just 3 frames. */
  private popDisplay(): void {
    const text = this.displayText;
    if (!text) return;
    this.tweens.add({
      targets: text,
      scale: { from: 1, to: 1.12 },
      duration: 160,
      yoyo: true,
      ease: (t: number) => Math.floor(t * 3) / 3,
    });
  }

  /** Lights a key for a moment after it is pressed (visual feedback only). */
  private flashKey(key: string): void {
    this.lastKey = key;
    this.flashTimer?.remove(false);
    this.flashTimer = this.time.delayedCall(KEY_FLASH_MS, () => {
      this.flashTimer = null;
      this.lastKey = null;
      this.renderKeys();
    });
  }

  /* --------------------------------- result ---------------------------------- */

  private handleResult(result: HuntResult): void {
    this.updateHud();
    this.time.delayedCall(450, () => {
      if (!this.session.over || this.session.levelIndex !== result.level) return;
      const milestone = result.win && result.level === CAMPAIGN_LEVELS;
      const title = result.win ? (milestone ? "Level 100 complete!" : "You got it!") : "Out of tries";
      const detail = result.win
        ? `Found ${result.secret} in ${result.tries} ${result.tries === 1 ? "try" : "tries"}.${result.best ? " New best!" : ""}`
        : `The secret number was ${result.secret}. A first guess near the middle narrows fastest.`;
      const actions: DialogAction[] = result.win
        ? [
            { label: "View board" },
            { label: "Replay", onClick: () => this.restartLevel() },
            {
              label: milestone ? "Start Endless" : "Next level",
              variant: "primary",
              onClick: () => this.nextLevel(),
            },
          ]
        : [
            { label: "View board" },
            { label: "Retry level", variant: "primary", onClick: () => this.restartLevel() },
          ];
      this.shell.showDialog("result", { title, body: detail, actions });
    });
  }

  private buildKeypad(): void {
    for (const [key, label] of KEYPAD) {
      const hit = this.add
        .rectangle(0, 0, 10, 10, VGA.black, 0)
        .setInteractive({ useHandCursor: true });
      const text = this.add.text(0, 0, label, pixelTextStyle(16, hex(COL.ink), { bold: true })).setOrigin(0.5);
      hit.on("pointerdown", () => this.pressKey(key));
      hit.on("pointerover", () => {
        this.hoverKey = key;
        this.renderKeys();
      });
      hit.on("pointerout", () => {
        if (this.hoverKey !== key) return;
        this.hoverKey = null;
        this.renderKeys();
      });
      this.keys.push({ hit, label: text, key });
    }
  }
}

function toneColor(tone: Tone): number {
  switch (tone) {
    case "up":
      return COL.brand;
    case "down":
      return COL.maroon;
    case "ok":
      return COL.ok;
    case "bad":
      return COL.warn;
    default:
      return COL.muted;
  }
}
