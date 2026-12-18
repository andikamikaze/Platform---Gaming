/*
 * Phaser view for Whack A Mole. All rules live in logic.ts/session.ts; this
 * file draws the 480x396 board (same coordinates as the legacy SVG), animates
 * the critters rising from their holes and turns pointer/keyboard/pad input
 * into whacks.
 */
import Phaser from "phaser";
import {
  DITHER,
  MIX,
  VGA,
  bevelRect,
  bitmapTexture,
  cartridge,
  hardShadow,
  hex,
  integerScale,
  patternTexture,
  pixelEllipse,
  pixelEllipseOutline,
  pixelLine,
  pixelTextStyle,
} from "../../engine/pixel";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import {
  DECOY_POINTS,
  HIT_POINTS,
  type CritterKind,
  eventRiseK,
} from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { WhackAMoleSession, levelLabel, type LevelResult } from "./session";

const C = cartridge("whack-a-mole");

/** Scene-local prop colours; the cartridge covers the game's identity. */
const ART = {
  frame: VGA.silver,
  frameLight: VGA.white,
  frameDark: MIX.inkMuted,
  dirt: MIX.deepOlive,
  dirtLip: VGA.olive,
  dirtRim: VGA.black,
  mole: MIX.brown,
  moleFace: MIX.brownLight,
  eye: VGA.black,
  nose: VGA.red,
  doll: VGA.magenta,
  dollFace: VGA.white,
  dollEye: VGA.black,
  stitch: VGA.maroon,
  cursor: VGA.white,
  hint: VGA.yellow,
  score: VGA.yellow,
  decoy: VGA.red,
  safe: VGA.cyan,
  miss: VGA.silver,
} as const;

const MOLE_ROWS = [
  "......BBBBBBBBBB......",
  "....BBBBBBBBBBBBBB....",
  "...BBBBBBBBBBBBBBBB...",
  "..BBBBBBBBBBBBBBBBBB..",
  "..BBBBBBBBBBBBBBBBBB..",
  ".BBBBBBBBBBBBBBBBBBBB.",
  ".BBBBBBBBBBBBBBBBBBBB.",
  ".BBBEEBBBBBBBBBBEEBBB.",
  ".BBBEEBBBBBBBBBBEEBBB.",
  ".BBBBBBBBBBBBBBBBBBBB.",
  ".BBBBBBBBBLLLLBBBBBBB.",
  ".BBBBBBBBLLLLLLBBBBBB.",
  ".BBBBBBBBLLNNLLBBBBBB.",
  ".BBBBBBBBLLLLLLBBBBBB.",
  "..BBBBBBBBLLLLBBBBBB..",
  "..BBBBBBBBBBBBBBBBBB..",
  "...BBBBBBBBBBBBBBBB...",
  "....BBBBBBBBBBBBBB....",
  ".....BBBBBBBBBBBB.....",
  "......BBBBBBBBBB......",
] as const;

const DOLL_ROWS = [
  "...PP............PP...",
  "..PPPP..........PPPP..",
  "..PPPP..........PPPP..",
  "...PP............PP...",
  "......PPPPPPPPPP......",
  ".....PPPPPPPPPPPP.....",
  "....PPPPPPPPPPPPPP....",
  "....PPWWPPPPPPWWPP....",
  "....PPWEPPPPPPEWPP....",
  "....PPPPPPPPPPPPPP....",
  ".....PPPPPPPPPPPP.....",
  "......PPRRRRRRPP......",
  "......PPPPPPPPPP......",
  ".......PPPPPPPP.......",
  ".......PPPPPPPP.......",
  ".......PPPPPPPP.......",
  "......PPPPPPPPPP......",
  "......PPPPPPPPPP......",
  ".......PPPPPPPP.......",
  "........PPPPPP........",
] as const;

const BOARD_WIDTH = 480;
const BOARD_HEIGHT = 396;
const COL_X = [96, 240, 384] as const;
const ROW_Y = [92, 204, 316] as const;
const HOLE_RX = 52;
const HOLE_RY = 16;
/** Integer art scale for critters; keeps every sprite pixel square. */
const CRITTER_SCALE = 2;
/** Seconds a whacked critter stays visible while sinking away. */
const RESOLVE_FLASH = 0.32;
const HINT_MS = 2200;


interface HoleNode {
  index: number;
  cx: number;
  cy: number;
  critter: Phaser.GameObjects.Container;
  mole: Phaser.GameObjects.Container;
  doll: Phaser.GameObjects.Container;
  /** X-eyes overlay shown for a moment after a hit. */
  moleDizzy: Phaser.GameObjects.Container;
  tag: Phaser.GameObjects.Text;
  ring: Phaser.GameObjects.Graphics;
}

export interface WhackAMoleSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

/** Phaser view for Whack A Mole; rules and campaign state live in logic/session. */
export class WhackAMoleScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: WhackAMoleSceneHooks;
  readonly session: WhackAMoleSession;
  private readonly holes: HoleNode[] = [];

  private board: Phaser.GameObjects.Container | null = null;
  private fxLayer: Phaser.GameObjects.Container | null = null;
  private cursor: Phaser.GameObjects.Graphics | null = null;
  private toastBox: Phaser.GameObjects.Graphics | null = null;
  private toastText: Phaser.GameObjects.Text | null = null;
  private toastTimer: Phaser.Time.TimerEvent | null = null;
  private resultTimer: Phaser.Time.TimerEvent | null = null;
  private selectedHole = 0;
  private hintHole = -1;
  private hintUntil = 0;
  private shownSeconds = -1;
  private onlineResultShown = false;

  constructor(shell: GameShell, hooks: WhackAMoleSceneHooks) {
    super("whack-a-mole");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new WhackAMoleSession({
      onHud: () => this.updateHud(),
      onResult: (result) => this.handleResult(result),
    });
  }

  get level(): number {
    return this.session.levelIndex;
  }

  get cheatFlags(): Record<string, boolean> {
    return { ...this.session.cheats };
  }

  create(): void {
    this.cameras.main.setBackgroundColor(MIX.night);
    this.board = this.add.container(0, 0);
    const background = this.add.graphics();
    this.drawBackground(background);
    const field = this.add
      .tileSprite(
        6,
        6,
        BOARD_WIDTH - 12,
        BOARD_HEIGHT - 12,
        patternTexture(this, "wam-field", C.field, C.fieldDeep, DITHER.check50, 2),
      )
      .setOrigin(0, 0);
    const holeLayer = this.add.container(0, 0);
    this.buildHoles(holeLayer);
    this.cursor = this.add.graphics();
    this.fxLayer = this.add.container(0, 0);
    this.toastBox = this.add.graphics();
    this.toastText = this.add
      .text(BOARD_WIDTH / 2, 25, "", pixelTextStyle(12, hex(VGA.black), { bold: true }))
      .setOrigin(0.5, 0.5)
      .setVisible(false);
    this.board.add([background, field, holeLayer, this.cursor, this.fxLayer, this.toastBox, this.toastText]);

    this.layout();
    this.drawCursor();
    this.drawCritters();
    this.updateHud();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.handleShutdown, this);

    if (!this.session.seenHelp) {
      this.session.markHelpSeen();
      this.hooks.onHelp();
    }
  }

  update(_time: number, delta: number): void {
    this.pollPad();
    if (this.session.online) {
      if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
      this.session.online.update();
      this.drawCritters();
      this.updateTimer();
      this.showOnlineResult();
      return;
    }
    if (this.isFrozen()) return;
    const dt = (Math.min(delta, 100) / 1000) * this.session.slowFactor;
    this.session.tick(this.session.waveState.elapsed + dt);
    this.session.autoStep();
    this.drawCritters();
    this.updateTimer();
  }

  /* ------------------------------ public actions ----------------------------- */

  restartRun(): void {
    if (this.session.online) {
      this.toast("Restart is disabled in online rooms");
      return;
    }
    this.hideResult();
    this.shell.hideDialog("cheats");
    this.session.restartRun();
    this.shownSeconds = -1;
    this.hintHole = -1;
    this.drawCritters();
    this.updateHud();
    this.toast("Run restarted");
  }

  /** Pause menu: wipes progress and starts the run over at level 1. */
  newGame(): void {
    if (this.session.online) return;
    this.hideResult();
    this.shell.hideDialog("cheats");
    this.shell.hideDialog("help");
    this.session.newGame();
    this.shownSeconds = -1;
    this.hintHole = -1;
    this.drawCritters();
    this.updateHud();
    this.toast("New game");
  }

  nextLevel(): void {
    if (this.session.online) return;
    this.hideResult();
    this.shell.hideDialog("cheats");
    this.session.nextLevel();
    this.shownSeconds = -1;
    this.hintHole = -1;
    this.drawCritters();
    this.updateHud();
    this.toast(this.session.levelIndex > CAMPAIGN_LEVELS ? `Endless ${this.session.levelIndex}` : `Level ${this.session.levelIndex}`);
  }

  /** Loads an arbitrary level for practice; progress and best score are never saved. */
  loadLevel(index: number): void {
    if (this.session.online) return;
    this.hideResult();
    this.shell.hideDialog("cheats");
    this.session.cheatJump(Math.max(1, Math.floor(index)));
    this.shownSeconds = -1;
    this.hintHole = -1;
    this.drawCritters();
    this.updateHud();
    this.toast(
      this.session.levelIndex > CAMPAIGN_LEVELS
        ? `Endless ${this.session.levelIndex} (practice)`
        : `Level ${this.session.levelIndex} (practice)`,
    );
  }

  /** Level block for the shared cheat menu. */
  cheatLevels(): CheatLevelNav {
    const session = this.session;
    if (session.online) {
      return {
        level: 1,
        disabled: true,
        hint: "Level jumps are unavailable in online rooms.",
        select: () => {},
        next: () => {},
        prev: () => {},
      };
    }
    return {
      level: session.levelIndex,
      hint: `Levels 1-${CAMPAIGN_LEVELS} campaign, 101+ endless. Jumps are practice runs.`,
      select: (level) => this.loadLevel(level),
      next: () => this.loadLevel(session.levelIndex + 1),
      prev: () => this.loadLevel(session.levelIndex - 1),
    };
  }

  setPaused(paused: boolean): void {
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  toggleCheat(key: "slowmo" | "longup" | "auto" | "shield" | "reveal"): void {
    const on = this.session.toggleCheat(key);
    this.toast(`${key}: ${on ? "ON" : "OFF"}`);
  }

  cheatScore(): void {
    this.session.addScore(100);
    this.toast("+100 (cheat)");
  }

  cheatWin(): void {
    this.session.instantWin();
  }

  resetCheats(): void {
    this.session.resetCheats();
    this.toast("Cheats reset");
  }

  hint(): void {
    if (this.isFrozen()) return;
    const event = this.session.hint();
    if (!event) {
      this.toast("No mole left to whack");
      return;
    }
    this.hintHole = event.hole;
    this.hintUntil = this.session.waveState.elapsed + HINT_MS / 1000;
    this.selectedHole = event.hole;
    this.drawCursor();
    this.toast(`Hint: hole ${event.hole + 1}`);
  }

  /* -------------------------------- lifecycle -------------------------------- */

  private isFrozen(): boolean {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return true;
    if (this.session.online) return this.session.onlineOver;
    return this.session.ended;
  }

  private handleShutdown(): void {
    this.scale.off("resize", this.layout, this);
    this.input.keyboard?.off("keydown", this.handleKey, this);
    this.toastTimer?.remove(false);
    this.toastTimer = null;
    this.resultTimer?.remove(false);
    this.resultTimer = null;
  }

  /* --------------------------------- layout ---------------------------------- */

  private layout(): void {
    if (!this.board) return;
    const { width, height } = this.scale;
    const padding = 8;
    const factor = Math.max(
      0.05,
      integerScale(
        Math.min((width - padding * 2) / BOARD_WIDTH, (height - padding * 2) / BOARD_HEIGHT),
      ),
    );
    this.board.setScale(factor);
    this.board.setPosition(
      (width - BOARD_WIDTH * factor) / 2,
      (height - BOARD_HEIGHT * factor) / 2,
    );
  }

  private drawBackground(graphics: Phaser.GameObjects.Graphics): void {
    // Raised silver frame around a sunken playfield well.
    bevelRect(graphics, 0, 0, BOARD_WIDTH, BOARD_HEIGHT, {
      fill: ART.frame,
      light: ART.frameLight,
      dark: ART.frameDark,
      thickness: 4,
    });
    bevelRect(graphics, 4, 4, BOARD_WIDTH - 8, BOARD_HEIGHT - 8, {
      raised: false,
      fill: VGA.black,
      light: ART.frameLight,
      dark: ART.frameDark,
      thickness: 2,
    });
  }

  /* --------------------------------- board ----------------------------------- */

  private buildHoles(layer: Phaser.GameObjects.Container): void {
    for (let row = 0; row < 3; row += 1) {
      for (let col = 0; col < 3; col += 1) {
        const index = row * 3 + col;
        const cx = COL_X[col] ?? 0;
        const cy = ROW_Y[row] ?? 0;

        const pit = this.add.graphics();
        pixelEllipse(pit, cx, cy, HOLE_RX, HOLE_RY, ART.dirt);
        pixelEllipse(pit, cx, cy + 2, HOLE_RX - 8, HOLE_RY - 5, VGA.black);
        layer.add(pit);

        // Back rim first: the critter must cover it, not the other way round.
        const rim = this.add.graphics();
        pixelEllipseOutline(rim, cx, cy, HOLE_RX, HOLE_RY, ART.dirtRim, 2);
        layer.add(rim);

        const critter = this.add.container(cx, cy + 80);
        const mole = this.buildMole();
        const doll = this.buildDoll();
        critter.add([mole.node, doll]);
        critter.setVisible(false);
        layer.add(critter);

        const front = this.add.graphics();
        this.drawHoleFront(front, cx, cy);
        layer.add(front);

        const key = this.add
          .text(cx, cy + 28, String(index + 1), pixelTextStyle(12, hex(VGA.silver), { bold: true }))
          .setOrigin(0.5)
          .setShadow(1, 1, "#000000", 0, true, true);
        layer.add(key);

        const tag = this.add
          .text(cx, cy - 50, "", pixelTextStyle(12, hex(ART.hint), { bold: true }))
          .setOrigin(0.5)
          .setShadow(1, 1, "#000000", 0, true, true);
        layer.add(tag);

        const ring = this.add.graphics();
        pixelEllipseOutline(ring, cx, cy - 14, 40, 26, ART.hint, 2);
        ring.setVisible(false);
        layer.add(ring);

        const hit = this.add
          .zone(cx, cy - 16, HOLE_RX * 2 + 20, 92)
          .setOrigin(0.5)
          .setInteractive(
            new Phaser.Geom.Ellipse(HOLE_RX + 10, 46, HOLE_RX * 2 + 20, 92),
            Phaser.Geom.Ellipse.Contains,
          );
        hit.on("pointerdown", () => this.whackHole(index));
        hit.on("pointerover", () => {
          this.selectedHole = index;
          this.drawCursor();
        });
        layer.add(hit);

        this.holes.push({
          index,
          cx,
          cy,
          critter,
          mole: mole.node,
          doll,
          moleDizzy: mole.dizzy,
          tag,
          ring,
        });
      }
    }
  }

  /** Front wall of the hole: filled lower half plus its rim, over the critter. */
  private drawHoleFront(graphics: Phaser.GameObjects.Graphics, cx: number, cy: number): void {
    const spans: number[] = [];
    for (let dy = 0; dy <= HOLE_RY; dy += 1) {
      spans.push(
        Math.floor(HOLE_RX * Math.sqrt(Math.max(0, 1 - (dy * dy) / (HOLE_RY * HOLE_RY)))),
      );
    }
    graphics.fillStyle(ART.dirtLip, 1);
    for (let dy = 0; dy < spans.length; dy += 1) {
      const span = spans[dy] ?? 0;
      graphics.fillRect(cx - span, cy + dy, span * 2 + 1, 1);
    }
    graphics.fillStyle(ART.dirtRim, 1);
    for (let dy = 0; dy < spans.length; dy += 1) {
      const span = spans[dy] ?? 0;
      graphics.fillRect(cx - span, cy + dy, 2, 2);
      graphics.fillRect(cx + span - 1, cy + dy, 2, 2);
    }
  }

  private buildMole(): {
    node: Phaser.GameObjects.Container;
    dizzy: Phaser.GameObjects.Container;
  } {
    const sprite = this.add
      .image(
        0,
        0,
        bitmapTexture(this, "wam-mole", {
          palette: { B: ART.mole, L: ART.moleFace, E: ART.eye, N: ART.nose },
          rows: MOLE_ROWS,
        }),
      )
      .setOrigin(0.5, 1)
      .setScale(CRITTER_SCALE);

    const dizzy = this.add.container(0, 0);
    const cross = this.add.graphics();
    const s = CRITTER_SCALE;
    pixelLine(cross, -9 * s, -15 * s, -4 * s, -10 * s, ART.eye, 2);
    pixelLine(cross, -4 * s, -15 * s, -9 * s, -10 * s, ART.eye, 2);
    pixelLine(cross, 4 * s, -15 * s, 9 * s, -10 * s, ART.eye, 2);
    pixelLine(cross, 9 * s, -15 * s, 4 * s, -10 * s, ART.eye, 2);
    dizzy.add(cross);
    dizzy.setVisible(false);

    return { node: this.add.container(0, 0, [sprite, dizzy]), dizzy };
  }

  private buildDoll(): Phaser.GameObjects.Container {
    const sprite = this.add
      .image(
        0,
        0,
        bitmapTexture(this, "wam-doll", {
          palette: { P: ART.doll, W: ART.dollFace, E: ART.dollEye, R: ART.stitch },
          rows: DOLL_ROWS,
        }),
      )
      .setOrigin(0.5, 1)
      .setScale(CRITTER_SCALE);
    return this.add.container(0, 0, [sprite]);
  }

  private moleY(hole: HoleNode, k: number): number {
    // Sprite origin is its bottom edge. Full rise clears the hole lip; at
    // k = 0 the whole sprite is tucked below it.
    const height = MOLE_ROWS.length * CRITTER_SCALE;
    const lip = HOLE_RY;
    return hole.cy + lip + height - (lip + height - 6) * k;
  }

  private drawCritters(): void {
    const state = this.session.waveState;
    const upScale = this.session.upScale;
    const elapsed = state.elapsed;
    const reveal = this.session.cheats.reveal;
    for (const hole of this.holes) {
      let kind: CritterKind | null = null;
      let k = 0;
      let dizzy = false;
      let shakeX = 0;
      for (const event of state.wave.events) {
        if (event.hole !== hole.index) continue;
        const resolved = state.resolved[event.id];
        if (resolved) {
          const age = elapsed - resolved.at;
          if (age >= 0 && age < RESOLVE_FLASH) {
            kind = event.kind;
            k = 1 - age / RESOLVE_FLASH;
            dizzy = resolved.result === "hit";
            if (resolved.result === "decoy") {
              shakeX = Math.sin(age * 45) * 3 * (1 - age / RESOLVE_FLASH);
            }
          }
          continue;
        }
        const rise = eventRiseK(event, elapsed, upScale);
        if (rise > 0) {
          kind = event.kind;
          k = rise;
        }
      }

      hole.ring.setVisible(hole.index === this.hintHole && elapsed < this.hintUntil);

      if (!kind) {
        hole.critter.setVisible(false);
        hole.tag.setText("");
        continue;
      }
      hole.critter.setVisible(true);
      hole.critter.setPosition(hole.cx + shakeX, this.moleY(hole, k));
      hole.mole.setVisible(kind === "m");
      hole.doll.setVisible(kind === "d");
      hole.moleDizzy.setVisible(kind === "m" && dizzy);
      const showTag = reveal || k > 0.25;
      hole.tag.setText(showTag ? (kind === "m" ? "MOLE" : "DOLL") : "");
      hole.tag.setColor(kind === "m" ? hex(ART.hint) : hex(ART.doll));
    }
  }

  private drawCursor(): void {
    const graphics = this.cursor;
    const hole = this.holes[this.selectedHole];
    if (!graphics || !hole) return;
    graphics.clear();
    // White ring sits on the hole the keyboard or d-pad has selected.
    pixelEllipseOutline(graphics, hole.cx, hole.cy, HOLE_RX + 8, HOLE_RY + 8, ART.cursor, 2);
  }

  /* ----------------------------------- FX ------------------------------------ */

  private popText(x: number, y: number, text: string, color: string): void {
    const layer = this.fxLayer;
    if (!layer) return;
    const label = this.add
      .text(x, y, text, pixelTextStyle(24, color, { family: "display", bold: true }))
      .setOrigin(0.5)
      .setShadow(2, 2, "#000000", 0, true, true);
    layer.add(label);
    this.tweens.add({
      targets: label,
      y: y - 24,
      alpha: 0,
      duration: 480,
      ease: (t: number) => Phaser.Math.Easing.Stepped(t, 4),
      onComplete: () => label.destroy(),
    });
  }

  private popRing(x: number, y: number, color: number): void {
    const layer = this.fxLayer;
    if (!layer) return;
    const graphics = this.add.graphics();
    pixelEllipseOutline(graphics, 0, 0, 7, 5, color, 2);
    graphics.setPosition(x, y);
    layer.add(graphics);
    this.tweens.add({
      targets: graphics,
      scaleX: 4,
      scaleY: 4,
      alpha: 0,
      duration: 480,
      ease: (t: number) => Phaser.Math.Easing.Stepped(t, 4),
      onComplete: () => graphics.destroy(),
    });
  }

  private toast(message: string): void {
    const text = this.toastText;
    const box = this.toastBox;
    if (!text || !box) return;
    this.toastTimer?.remove(false);
    text.setText(message).setVisible(true).setAlpha(1);
    const width = Math.max(220, Math.round(text.width) + 28);
    const height = 26;
    const x = Math.round((BOARD_WIDTH - width) / 2);
    const y = 12;
    box.clear();
    hardShadow(box, x, y, width, height, 2);
    bevelRect(box, x, y, width, height, {
      fill: ART.frame,
      light: ART.frameLight,
      dark: ART.frameDark,
    });
    text.setPosition(BOARD_WIDTH / 2, y + height / 2);
    this.toastTimer = this.time.delayedCall(1600, () => {
      this.toastTimer = null;
      text.setVisible(false);
      box.clear();
    });
  }

  /* ---------------------------------- input ---------------------------------- */

  private bindInput(): void {
    this.input.keyboard?.on("keydown", this.handleKey, this);
  }

  private handleKey(event: KeyboardEvent): void {
    if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) {
      return;
    }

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
    if (event.code === "KeyR") {
      event.preventDefault();
      this.restartRun();
      return;
    }
    if (this.shell.isDialogOpen() || this.shell.isPaused()) return;

    if (event.code === "KeyK") {
      event.preventDefault();
      this.hint();
      return;
    }
    const digit = KEY_HOLES[event.code];
    if (digit !== undefined) {
      event.preventDefault();
      this.whackHole(digit);
      return;
    }
    if (event.code === "ArrowUp" || event.code === "KeyW") this.moveSelection(-1, 0);
    else if (event.code === "ArrowDown" || event.code === "KeyS") this.moveSelection(1, 0);
    else if (event.code === "ArrowLeft" || event.code === "KeyA") this.moveSelection(0, -1);
    else if (event.code === "ArrowRight" || event.code === "KeyD") this.moveSelection(0, 1);
    else if (event.code === "Space" || event.code === "Enter") {
      if (target instanceof HTMLElement && target.closest("button")) return;
      this.whackHole(this.selectedHole);
    } else {
      return;
    }
    event.preventDefault();
  }

  private pollPad(): void {
    const up = this.shell.consumePress(0, "up");
    const down = this.shell.consumePress(0, "down");
    const left = this.shell.consumePress(0, "left");
    const right = this.shell.consumePress(0, "right");
    const whack = this.shell.consumePress(0, "whack");
    const hint = this.shell.consumePress(0, "hint");
    if (this.isFrozen()) return;
    if (up) this.moveSelection(-1, 0);
    if (down) this.moveSelection(1, 0);
    if (left) this.moveSelection(0, -1);
    if (right) this.moveSelection(0, 1);
    if (whack) this.whackHole(this.selectedHole);
    if (hint) this.hint();
  }

  private moveSelection(dRow: number, dCol: number): void {
    const row = Math.max(0, Math.min(2, Math.floor(this.selectedHole / 3) + dRow));
    const col = Math.max(0, Math.min(2, (this.selectedHole % 3) + dCol));
    this.selectedHole = row * 3 + col;
    this.drawCursor();
  }

  private whackHole(hole: number): void {
    if (this.isFrozen()) return;
    this.selectedHole = hole;
    this.drawCursor();
    const node = this.holes[hole];
    if (this.session.online) {
      this.session.online.sendLocalInput({ hole });
      if (node) this.popRing(node.cx, node.cy - 8, ART.hint);
      return;
    }
    const outcome = this.session.whack(hole);
    if (!node) return;
    if (outcome.kind === "mole") {
      this.popText(node.cx, node.cy - 6, `+${HIT_POINTS}`, hex(ART.score));
      this.popRing(node.cx, node.cy - 8, ART.hint);
    } else if (outcome.kind === "decoy") {
      this.popText(node.cx, node.cy - 6, String(DECOY_POINTS), hex(ART.decoy));
      this.popRing(node.cx, node.cy - 8, ART.decoy);
    } else if (outcome.kind === "shield") {
      this.popText(node.cx, node.cy - 6, "SAFE", hex(ART.safe));
      this.popRing(node.cx, node.cy - 8, ART.safe);
    } else if (outcome.kind === "miss") {
      this.popText(node.cx, node.cy - 6, "MISS", hex(ART.miss));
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

  /* ----------------------------------- HUD ----------------------------------- */

  private updateHud(): void {
    const state = this.session.waveState;
    const online = this.session.online;
    if (online) {
      const scores = online.state.scores;
      this.shell.setChip("level", `ROOM ${scores.length}P`);
      this.shell.setChip("score", String(scores[online.seat] ?? 0));
      this.shell.setChip(
        "misses",
        `${"\u25cf".repeat(Math.min(state.waveMisses, state.missLimit))}${"\u25cb".repeat(
          Math.max(0, state.missLimit - state.waveMisses),
        )}`,
      );
      this.shell.setChip("best", String(scores.reduce((max, score) => Math.max(max, score), 0)));
      this.updateTimer();
      return;
    }
    this.shell.setChip("level", levelLabel(this.session.levelIndex));
    this.shell.setChip("score", String(this.session.score));
    this.shell.setChip(
      "misses",
      `${"\u25cf".repeat(Math.min(state.waveMisses, state.missLimit))}${"\u25cb".repeat(
        Math.max(0, state.missLimit - state.waveMisses),
      )}`,
    );
    this.shell.setChip("best", String(this.session.bestScore));
    this.updateTimer();
  }

  private updateTimer(): void {
    const online = this.session.online;
    const remaining = online
      ? Math.max(0, online.state.roundMs - online.state.elapsedMs) / 1000
      : this.session.timeRemaining;
    const seconds = Math.ceil(remaining);
    if (seconds === this.shownSeconds) return;
    this.shownSeconds = seconds;
    this.shell.setChip("time", `${seconds}s`);
  }

  /* --------------------------------- result ---------------------------------- */

  private hideResult(): void {
    this.resultTimer?.remove(false);
    this.resultTimer = null;
    this.shell.hideDialog("result");
  }

  private showOnlineResult(): void {
    const online = this.session.online;
    if (!online || !online.state.over || this.onlineResultShown) return;
    this.onlineResultShown = true;
    const scores = online.state.scores;
    const winner = online.state.winner;
    const title =
      winner === null
        ? "Round over - draw"
        : winner === online.seat
          ? "You win!"
          : `Seat ${winner + 1} wins`;
    this.shell.showDialog("result", {
      title,
      body: scores.map((score, seat) => `Seat ${seat + 1}: ${score}`).join(" \u00b7 "),
      actions: [{ label: "Close" }],
    });
  }

  private handleResult(result: LevelResult): void {
    this.updateHud();
    this.resultTimer?.remove(false);
    this.resultTimer = this.time.delayedCall(420, () => {
      this.resultTimer = null;
      const actions: DialogAction[] = [];
      let title: string;
      const parts: string[] = [];
      if (!result.won) {
        title = "Run complete";
        parts.push(
          `${result.reason} Level ${result.level} (${result.name}): ${result.gain} / ${result.need} points.`,
        );
        parts.push(`Final score ${result.score}. Best ${result.bestScore}.`);
        parts.push(
          `${result.totals.hits} moles \u00b7 ${result.totals.decoys} dolls hit \u00b7 ${result.totals.misses} misses.`,
        );
        actions.push({ label: "Play again", variant: "primary", onClick: () => this.restartRun() });
      } else if (result.final) {
        title = "Cheat victory";
        parts.push(`Score ${result.score}. Cheat run - progress and best score were not saved.`);
        actions.push({ label: "Play again", variant: "primary", onClick: () => this.restartRun() });
      } else {
        title = result.campaignComplete ? "Campaign complete!" : "Wave complete";
        parts.push(`${result.gain} / ${result.need} points. Score ${result.score}.`);
        if (result.cheated) parts.push("Cheat run - progress was not saved.");
        if (result.campaignComplete) parts.push("Endless levels 101+ are now open.");
        actions.push({
          label: result.level >= CAMPAIGN_LEVELS ? "Endless 101+" : "Next level",
          variant: "primary",
          onClick: () => this.nextLevel(),
        });
      }
      if (result.newBest) parts.push("New best score!");
      this.shell.showDialog("result", { title, body: parts.join(" "), actions });
    });
  }
}

const KEY_HOLES: Record<string, number> = {
  Digit1: 0,
  Digit2: 1,
  Digit3: 2,
  Digit4: 3,
  Digit5: 4,
  Digit6: 5,
  Digit7: 6,
  Digit8: 7,
  Digit9: 8,
  Numpad7: 0,
  Numpad8: 1,
  Numpad9: 2,
  Numpad4: 3,
  Numpad5: 4,
  Numpad6: 5,
  Numpad1: 6,
  Numpad2: 7,
  Numpad3: 8,
};
