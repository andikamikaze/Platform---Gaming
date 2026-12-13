/*
 * Phaser view for Whack A Mole. All rules live in logic.ts/session.ts; this
 * file draws the 480x396 board (same coordinates as the legacy SVG), animates
 * the critters rising from their holes and turns pointer/keyboard/pad input
 * into whacks.
 */
import Phaser from "phaser";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import {
  DECOY_POINTS,
  HIT_POINTS,
  type CritterKind,
  eventRiseK,
} from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { WhackAMoleSession, levelLabel, type LevelResult } from "./session";

const FONT = "ui-monospace, SFMono-Regular, Menlo, monospace";
const BOARD_WIDTH = 480;
const BOARD_HEIGHT = 396;
const COL_X = [96, 240, 384] as const;
const ROW_Y = [92, 204, 316] as const;
const HOLE_RX = 52;
const HOLE_RY = 16;
/** Seconds a whacked critter stays visible while sinking away. */
const RESOLVE_FLASH = 0.32;
const HINT_MS = 2200;

const COLOR = {
  bgTop: 0xdff3c8,
  bgBottom: 0xb7d98a,
  pit: 0x5b3a29,
  lip: 0x7a5235,
  rim: 0x4a2f21,
  moleBody: 0x8b5e3c,
  moleStroke: 0x5c3a24,
  moleBelly: 0xc49a6c,
  eye: 0x2b2118,
  nose: 0xd9777c,
  noseStroke: 0x8b3a3a,
  dollBody: 0xf9a8d4,
  dollStroke: 0xbe185d,
  dollEarIn: 0xfbcfe8,
  dollEye: 0x1f2937,
  dollStitch: 0x831843,
  dollHeart: 0xfb7185,
  dollHeartStroke: 0xbe123c,
  tagMole: "#92400e",
  tagDoll: "#9d174d",
  hint: 0xf59e0b,
  cursor: 0xffffff,
} as const;

interface HoleNode {
  index: number;
  cx: number;
  cy: number;
  critter: Phaser.GameObjects.Container;
  mole: Phaser.GameObjects.Container;
  doll: Phaser.GameObjects.Container;
  moleNormal: Phaser.GameObjects.Container;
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
    this.cameras.main.setBackgroundColor(0x0b1120);
    this.board = this.add.container(0, 0);
    const background = this.add.graphics();
    this.drawBackground(background);
    const holeLayer = this.add.container(0, 0);
    this.buildHoles(holeLayer);
    this.cursor = this.add.graphics();
    this.fxLayer = this.add.container(0, 0);
    this.toastText = this.add
      .text(BOARD_WIDTH / 2, 14, "", {
        fontFamily: FONT,
        fontSize: "13px",
        fontStyle: "bold",
        color: "#ffffff",
        backgroundColor: "#111827",
        padding: { left: 12, right: 12, top: 5, bottom: 5 },
        align: "center",
      })
      .setOrigin(0.5, 0)
      .setVisible(false);
    this.board.add([background, holeLayer, this.cursor, this.fxLayer, this.toastText]);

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
      Math.min((width - padding * 2) / BOARD_WIDTH, (height - padding * 2) / BOARD_HEIGHT),
    );
    this.board.setScale(factor);
    this.board.setPosition(
      (width - BOARD_WIDTH * factor) / 2,
      (height - BOARD_HEIGHT * factor) / 2,
    );
  }

  private drawBackground(graphics: Phaser.GameObjects.Graphics): void {
    graphics.fillGradientStyle(COLOR.bgTop, COLOR.bgTop, COLOR.bgBottom, COLOR.bgBottom, 1);
    graphics.fillRoundedRect(0, 0, BOARD_WIDTH, BOARD_HEIGHT, 14);
  }

  /* --------------------------------- board ----------------------------------- */

  private buildHoles(layer: Phaser.GameObjects.Container): void {
    for (let row = 0; row < 3; row += 1) {
      for (let col = 0; col < 3; col += 1) {
        const index = row * 3 + col;
        const cx = COL_X[col] ?? 0;
        const cy = ROW_Y[row] ?? 0;

        const pit = this.add.graphics();
        pit.fillStyle(COLOR.pit, 1);
        pit.fillEllipse(cx, cy, HOLE_RX * 2, HOLE_RY * 2);
        layer.add(pit);

        const critter = this.add.container(cx, cy + 80);
        const mole = this.buildMole();
        const doll = this.buildDoll();
        critter.add([mole.node, doll]);
        critter.setVisible(false);
        layer.add(critter);

        const lip = this.add.graphics();
        this.drawLip(lip, cx, cy);
        layer.add(lip);

        const rim = this.add.graphics();
        rim.lineStyle(2.5, COLOR.rim, 1);
        rim.strokeEllipse(cx, cy, HOLE_RX * 2, HOLE_RY * 2);
        layer.add(rim);

        const key = this.add
          .text(cx, cy + 30, String(index + 1), {
            fontFamily: FONT,
            fontSize: "11px",
            fontStyle: "bold",
            color: "rgba(55,65,81,0.55)",
          })
          .setOrigin(0.5);
        layer.add(key);

        const tag = this.add
          .text(cx, cy - 62, "", {
            fontFamily: FONT,
            fontSize: "10px",
            fontStyle: "bold",
            color: COLOR.tagMole,
          })
          .setOrigin(0.5);
        layer.add(tag);

        const ring = this.add.graphics();
        ring.lineStyle(3, COLOR.hint, 0.95);
        ring.strokeEllipse(cx, cy - 20, HOLE_RX * 1.9, 78);
        ring.setVisible(false);
        layer.add(ring);

        const hit = this.add
          .zone(cx, cy - 12, HOLE_RX * 2 + 20, 92)
          .setOrigin(0.5)
          .setInteractive(
            new Phaser.Geom.Ellipse(HOLE_RX + 10, 46, HOLE_RX * 2 + 20, 92),
            Phaser.Geom.Ellipse.Contains,
          );
        hit.on("pointerdown", () => this.whackHole(index));
        layer.add(hit);

        this.holes.push({
          index,
          cx,
          cy,
          critter,
          mole: mole.node,
          doll,
          moleNormal: mole.normal,
          moleDizzy: mole.dizzy,
          tag,
          ring,
        });
      }
    }
  }

  /** Front lip of the hole: the bottom half of the pit ellipse. */
  private drawLip(graphics: Phaser.GameObjects.Graphics, cx: number, cy: number): void {
    const points: Phaser.Math.Vector2[] = [];
    const steps = 24;
    for (let i = 0; i <= steps; i += 1) {
      const angle = (i / steps) * Math.PI;
      points.push(
        new Phaser.Math.Vector2(cx + Math.cos(angle) * HOLE_RX, cy + Math.sin(angle) * HOLE_RY),
      );
    }
    graphics.fillStyle(COLOR.lip, 1);
    graphics.fillPoints(points, true);
  }

  private buildMole(): {
    node: Phaser.GameObjects.Container;
    normal: Phaser.GameObjects.Container;
    dizzy: Phaser.GameObjects.Container;
  } {
    const body = this.add.graphics();
    this.drawCritterBody(body, COLOR.moleBody, COLOR.moleStroke);
    body.fillStyle(COLOR.moleBelly, 1);
    body.fillEllipse(0, 6, 26, 32);

    const normal = this.add.container(0, 0);
    const face = this.add.graphics();
    face.fillStyle(COLOR.eye, 1);
    face.fillCircle(-9, -30, 2.6);
    face.fillCircle(9, -30, 2.6);
    face.fillStyle(COLOR.nose, 1);
    face.lineStyle(1.2, COLOR.noseStroke, 1);
    face.fillCircle(0, -22, 3);
    face.strokeCircle(0, -22, 3);
    normal.add(face);

    const dizzy = this.add.container(0, 0);
    const dizzyFace = this.add.graphics();
    dizzyFace.lineStyle(2.2, COLOR.eye, 1);
    dizzyFace.lineBetween(-12, -33, -6, -27);
    dizzyFace.lineBetween(-6, -33, -12, -27);
    dizzyFace.lineBetween(6, -33, 12, -27);
    dizzyFace.lineBetween(12, -33, 6, -27);
    dizzyFace.beginPath();
    dizzyFace.moveTo(-6, -20);
    dizzyFace.lineTo(-3, -23);
    dizzyFace.lineTo(0, -20);
    dizzyFace.lineTo(3, -23);
    dizzyFace.lineTo(6, -20);
    dizzyFace.strokePath();
    dizzy.add(dizzyFace);
    dizzy.setVisible(false);

    return { node: this.add.container(0, 0, [body, normal, dizzy]), normal, dizzy };
  }

  private buildDoll(): Phaser.GameObjects.Container {
    const graphics = this.add.graphics();
    graphics.lineStyle(2, COLOR.dollStroke, 1);
    graphics.fillStyle(COLOR.dollBody, 1);
    graphics.fillCircle(-16, -52, 9);
    graphics.strokeCircle(-16, -52, 9);
    graphics.fillCircle(16, -52, 9);
    graphics.strokeCircle(16, -52, 9);
    graphics.fillStyle(COLOR.dollEarIn, 1);
    graphics.fillCircle(-16, -52, 4);
    graphics.fillCircle(16, -52, 4);

    this.drawCritterBody(graphics, COLOR.dollBody, COLOR.dollStroke);

    graphics.fillStyle(COLOR.dollEye, 1);
    graphics.fillCircle(-9, -30, 3.5);
    graphics.fillCircle(9, -30, 3.5);

    graphics.lineStyle(1.8, COLOR.dollStitch, 1);
    graphics.lineBetween(-11, -32, -7, -28);
    graphics.lineBetween(-7, -32, -11, -28);
    graphics.lineBetween(7, -32, 11, -28);
    graphics.lineBetween(11, -32, 7, -28);
    graphics.beginPath();
    graphics.moveTo(-8, -20);
    graphics.lineTo(-4, -17);
    graphics.lineTo(0, -19);
    graphics.lineTo(4, -17);
    graphics.lineTo(8, -20);
    graphics.strokePath();

    graphics.fillStyle(COLOR.dollHeart, 1);
    graphics.lineStyle(1.2, COLOR.dollHeartStroke, 1);
    graphics.fillCircle(-3, 10, 4);
    graphics.fillCircle(3, 10, 4);
    graphics.fillTriangle(-6.5, 12, 6.5, 12, 0, 20);

    return this.add.container(0, 0, [graphics]);
  }

  private drawCritterBody(
    graphics: Phaser.GameObjects.Graphics,
    fill: number,
    stroke: number,
  ): void {
    graphics.fillStyle(fill, 1);
    graphics.lineStyle(2, stroke, 1);
    graphics.fillRoundedRect(-24, -34, 48, 68, { tl: 24, tr: 24, bl: 0, br: 0 });
    graphics.strokeRoundedRect(-24, -34, 48, 68, { tl: 24, tr: 24, bl: 0, br: 0 });
  }

  private moleY(hole: HoleNode, k: number): number {
    return hole.cy + 80 - 74 * k;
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
      if (kind === "m") {
        hole.moleNormal.setVisible(!dizzy);
        hole.moleDizzy.setVisible(dizzy);
      }
      const showTag = reveal || k > 0.25;
      hole.tag.setText(showTag ? (kind === "m" ? "MOLE" : "DOLL") : "");
      hole.tag.setColor(kind === "m" ? COLOR.tagMole : COLOR.tagDoll);
    }
  }

  private drawCursor(): void {
    const graphics = this.cursor;
    const hole = this.holes[this.selectedHole];
    if (!graphics || !hole) return;
    graphics.clear();
    graphics.lineStyle(2, COLOR.cursor, 0.85);
    graphics.strokeEllipse(hole.cx, hole.cy - 10, HOLE_RX * 2 + 14, 74);
  }

  /* ----------------------------------- FX ------------------------------------ */

  private popText(x: number, y: number, text: string, color: string): void {
    const layer = this.fxLayer;
    if (!layer) return;
    const label = this.add
      .text(x, y, text, { fontFamily: FONT, fontSize: "20px", fontStyle: "bold", color })
      .setOrigin(0.5);
    label.setStroke("#ffffff", 3);
    layer.add(label);
    this.tweens.add({
      targets: label,
      y: y - 32,
      alpha: 0,
      duration: 550,
      onComplete: () => label.destroy(),
    });
  }

  private popRing(x: number, y: number, color: number): void {
    const layer = this.fxLayer;
    if (!layer) return;
    const graphics = this.add.graphics();
    graphics.lineStyle(3, color, 1);
    graphics.strokeEllipse(0, 0, 12, 8);
    graphics.setPosition(x, y);
    layer.add(graphics);
    this.tweens.add({
      targets: graphics,
      scaleX: 4,
      scaleY: 4,
      alpha: 0,
      duration: 550,
      onComplete: () => graphics.destroy(),
    });
  }

  private toast(message: string): void {
    const text = this.toastText;
    if (!text) return;
    this.toastTimer?.remove(false);
    text.setText(message).setVisible(true).setAlpha(1);
    this.toastTimer = this.time.delayedCall(1600, () => {
      this.toastTimer = null;
      text.setVisible(false);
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
      if (node) this.popRing(node.cx, node.cy - 26, 0xf59e0b);
      return;
    }
    const outcome = this.session.whack(hole);
    if (!node) return;
    if (outcome.kind === "mole") {
      this.popText(node.cx, node.cy - 58, `+${HIT_POINTS}`, "#059669");
      this.popRing(node.cx, node.cy - 26, 0xd97706);
    } else if (outcome.kind === "decoy") {
      this.popText(node.cx, node.cy - 58, String(DECOY_POINTS), "#dc2626");
      this.popRing(node.cx, node.cy - 26, 0xdc2626);
      this.cameras.main.shake(120, 0.004);
    } else if (outcome.kind === "shield") {
      this.popText(node.cx, node.cy - 58, "SAFE", "#0284c7");
      this.popRing(node.cx, node.cy - 26, 0x0284c7);
    } else if (outcome.kind === "miss") {
      this.popText(node.cx, node.cy - 58, "MISS", "#a8a29e");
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
