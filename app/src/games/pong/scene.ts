/*
 * Phaser view for Pong. All rules and match state live in logic.ts/session.ts;
 * this file draws the court, paddles, ball and pickups, and turns keyboard,
 * pointer and touch-pad input into session input.
 */
import Phaser from "phaser";
import { h } from "../../app/dom";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import {
  ABILITIES,
  H,
  PADX,
  PW,
  R,
  W,
  clamp,
  fxLabel,
  paddleHeight,
  piOfSide,
  predictTrajectory,
  type PongState,
} from "./logic";
import { CAMPAIGN_LEVELS, levelLabel } from "./levels";
import { type CheatKey, PongSession, type PongResult } from "./session";

const COURT_BG = 0x0b1120;
const COURT_FILL = 0x151b26;
const COURT_LINE = 0x334155;
const MID_LINE = 0x475569;
const BALL_COL = 0xf8fafc;
const ME_COL = 0x818cf8;
const FOE_COL = 0xe2e8f0;
const OBS_COL = 0x2b3444;
const OBS_EDGE = 0x64748b;
const HINT_COL = 0xfacc15;
const HUD_INTERVAL_MS = 100;
const MAX_PICKUP_TEXTS = 4;

interface WorldMetrics {
  originX: number;
  originY: number;
  scale: number;
}

export interface PongSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

function colorOf(hex: string): number {
  return Number.parseInt(hex.slice(1), 16);
}

export class PongScene extends Phaser.Scene {
  readonly session: PongSession;

  private readonly shell: GameShell;
  private readonly hooks: PongSceneHooks;

  private world: Phaser.GameObjects.Container | null = null;
  private courtG: Phaser.GameObjects.Graphics | null = null;
  private staticG: Phaser.GameObjects.Graphics | null = null;
  private dynamicG: Phaser.GameObjects.Graphics | null = null;
  private hintG: Phaser.GameObjects.Graphics | null = null;
  private bigL: Phaser.GameObjects.Text | null = null;
  private bigR: Phaser.GameObjects.Text | null = null;
  private serveText: Phaser.GameObjects.Text | null = null;
  private captionText: Phaser.GameObjects.Text | null = null;
  private toastText: Phaser.GameObjects.Text | null = null;
  private pickupTexts: Phaser.GameObjects.Text[] = [];

  private metrics: WorldMetrics = { originX: 0, originY: 0, scale: 1 };
  private readonly keys = { up: false, down: false };
  private pointerY: number | null = null;
  private padVisible = false;
  private hudAccumulator = 0;
  private clockMs = 0;
  private lastStaticKey = "";
  private toastTween: Phaser.Tweens.Tween | null = null;

  constructor(shell: GameShell, hooks: PongSceneHooks) {
    super("pong");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new PongSession({
      onHud: () => this.updateHud(),
      onResult: (result) => this.showResult(result),
      onToast: (message) => this.showToast(message),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(COURT_BG);
    this.world = this.add.container(0, 0);
    this.courtG = this.add.graphics();
    this.bigL = this.scoreText();
    this.bigR = this.scoreText();
    this.staticG = this.add.graphics();
    this.hintG = this.add.graphics();
    this.dynamicG = this.add.graphics();

    this.pickupTexts = Array.from({ length: MAX_PICKUP_TEXTS }, () =>
      this.add
        .text(0, 0, "", { fontFamily: "system-ui, sans-serif", fontSize: "14px", fontStyle: "bold" })
        .setOrigin(0.5)
        .setVisible(false),
    );
    this.serveText = this.add
      .text(0, 0, "", { fontFamily: "monospace", fontSize: "13px", color: "#cbd5e1" })
      .setOrigin(0.5);
    this.captionText = this.add
      .text(0, 0, "", { fontFamily: "monospace", fontSize: "12px", color: "#94a3b8" })
      .setOrigin(0.5, 1);
    this.toastText = this.add
      .text(0, 0, "", {
        fontFamily: "monospace",
        fontSize: "12px",
        fontStyle: "bold",
        color: "#f8fafc",
        backgroundColor: "rgba(2,6,23,0.8)",
        padding: { x: 8, y: 4 },
      })
      .setOrigin(0.5, 0)
      .setAlpha(0);

    this.world.add([
      this.courtG,
      this.bigL,
      this.bigR,
      this.staticG,
      this.hintG,
      this.dynamicG,
      ...this.pickupTexts,
      this.serveText,
      this.captionText,
      this.toastText,
    ]);

    this.padVisible =
      typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
    this.shell.setPadsVisible(this.padVisible);

    this.layout();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.updateHud();

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.input.off("pointerdown", this.handlePointerDown, this);
      this.input.off("pointermove", this.handlePointerMove, this);
      this.input.keyboard?.off("keydown", this.handleKeyDown, this);
      this.input.keyboard?.off("keyup", this.handleKeyUp, this);
      this.toastTween?.stop();
    });
  }

  update(_time: number, delta: number): void {
    this.clockMs += delta;
    const dt = Math.min(0.05, delta / 1000);
    this.pollPad();

    const frozen = this.shell.isPaused() || this.shell.isDialogOpen();
    if (!frozen) {
      if (this.session.online) {
        this.session.online.sendLocalInput(this.readInput());
        this.session.online.update();
      } else {
        this.session.advance(dt, this.readInput());
      }
    }

    this.render();
    this.hudAccumulator += delta;
    if (this.hudAccumulator >= HUD_INTERVAL_MS) {
      this.hudAccumulator = 0;
      this.updateHud();
    }
  }

  /* ------------------------------ public API ------------------------------ */

  setPaused(paused: boolean): void {
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  restartLevel(): void {
    this.closeDialogs();
    this.session.restart();
    this.resetView();
  }

  nextLevel(): void {
    this.closeDialogs();
    this.session.next();
    this.resetView();
  }

  previousLevel(): void {
    this.closeDialogs();
    this.session.previous();
    this.resetView();
  }

  hint(): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    const on = this.session.toggleHint();
    this.showToast(on ? "Hint on" : "Hint off");
  }

  cheatEnabled(key: CheatKey): boolean {
    return this.session.cheats[key];
  }

  toggleCheat(key: CheatKey): boolean {
    const on = this.session.toggleCheat(key);
    this.updateHud();
    return on;
  }

  cheatPoint(): void {
    this.session.cheatPoint();
    this.updateHud();
  }

  cheatWin(): void {
    this.session.cheatWin();
    this.updateHud();
  }

  private resetView(): void {
    this.lastStaticKey = "";
    this.pointerY = null;
    this.render(true);
    this.updateHud();
  }

  /* -------------------------------- input -------------------------------- */

  private bindInput(): void {
    this.input.on("pointerdown", this.handlePointerDown, this);
    this.input.on("pointermove", this.handlePointerMove, this);
    this.input.keyboard?.on("keydown", this.handleKeyDown, this);
    this.input.keyboard?.on("keyup", this.handleKeyUp, this);
  }

  private localY(pointer: Phaser.Input.Pointer): number {
    return (pointer.y - this.metrics.originY) / this.metrics.scale;
  }

  private pointerIsMouse(pointer: Phaser.Input.Pointer): boolean {
    return (
      ((pointer as unknown as { pointerType?: string }).pointerType ?? "mouse") === "mouse"
    );
  }

  private handlePointerDown(pointer: Phaser.Input.Pointer): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    if (pointer.rightButtonDown()) return;
    const y = this.localY(pointer);
    if (y < 0 || y > H) return;
    this.pointerY = clamp(y, 0, H);
  }

  private handlePointerMove(pointer: Phaser.Input.Pointer): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    if (!this.pointerIsMouse(pointer) && !pointer.isDown) return;
    const y = this.localY(pointer);
    if (y < 0 || y > H) return;
    this.pointerY = clamp(y, 0, H);
  }

  private handleKeyDown(event: KeyboardEvent): void {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target;
    if (target instanceof HTMLElement) {
      if (target.closest("input, textarea, select, [contenteditable]")) return;
      if (target.closest("button") && (event.code === "Space" || event.code === "Enter")) return;
    }

    if (this.shell.isDialogOpen()) {
      if (event.code === "KeyH") this.toggleHelp();
      else if (event.code === "KeyC") this.toggleCheats();
      return;
    }

    if (event.code === "ArrowUp" || event.code === "KeyW") {
      event.preventDefault();
      this.keys.up = true;
      this.pointerY = null;
      return;
    }
    if (event.code === "ArrowDown" || event.code === "KeyS") {
      event.preventDefault();
      this.keys.down = true;
      this.pointerY = null;
      return;
    }
    if (event.repeat) return;
    switch (event.code) {
      case "KeyH":
        event.preventDefault();
        this.toggleHelp();
        break;
      case "KeyC":
        event.preventDefault();
        this.toggleCheats();
        break;
      case "KeyR":
        event.preventDefault();
        this.restartLevel();
        break;
      case "KeyI":
        event.preventDefault();
        this.hint();
        break;
      case "BracketLeft":
        event.preventDefault();
        this.previousLevel();
        break;
      case "BracketRight":
        event.preventDefault();
        this.nextLevel();
        break;
      case "KeyB":
        event.preventDefault();
        this.togglePad();
        break;
      case "Space":
        event.preventDefault();
        if (this.session.over) this.restartLevel();
        else this.shell.togglePause();
        break;
      default:
        break;
    }
  }

  private handleKeyUp(event: KeyboardEvent): void {
    if (event.code === "ArrowUp" || event.code === "KeyW") this.keys.up = false;
    else if (event.code === "ArrowDown" || event.code === "KeyS") this.keys.down = false;
  }

  private readInput(): { dir: number; y: number | null } {
    const up = this.keys.up || this.shell.isControlDown(0, "up");
    const down = this.keys.down || this.shell.isControlDown(0, "down");
    const dir = (down ? 1 : 0) - (up ? 1 : 0);
    return { dir, y: dir !== 0 ? null : this.pointerY };
  }

  private pollPad(): void {
    if (this.shell.consumePress(0, "hint")) this.hint();
  }

  private togglePad(): void {
    this.padVisible = !this.padVisible;
    this.shell.setPadsVisible(this.padVisible);
    this.layout();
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

  private closeDialogs(): void {
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.shell.hideDialog("result");
  }

  /* -------------------------------- layout ------------------------------- */

  private layout(): void {
    const { width, height } = this.scale;
    const margin = 12;
    const captionSpace = 24;
    const padReserve = this.padVisible ? Math.min(140, height * 0.22) : 0;
    const availableW = Math.max(160, width - margin * 2);
    const availableH = Math.max(120, height - margin * 2 - padReserve - captionSpace);
    const scale = clamp(Math.min(availableW / W, availableH / H), 0.15, 2.4);
    this.metrics = {
      originX: (width - W * scale) / 2,
      originY: margin + captionSpace + Math.max(0, (availableH - H * scale) / 2),
      scale,
    };
    this.world?.setPosition(this.metrics.originX, this.metrics.originY);
    this.world?.setScale(scale);
    this.captionText?.setPosition(W / 2, -6);
    this.toastText?.setPosition(W / 2, 8);
    this.render(true);
  }

  /* ------------------------------ rendering ------------------------------ */

  private scoreText(): Phaser.GameObjects.Text {
    return this.add
      .text(0, 0, "0", {
        fontFamily: "system-ui, sans-serif",
        fontStyle: "bold",
        fontSize: "76px",
        color: "#334155",
      })
      .setOrigin(0.5);
  }

  private render(force = false): void {
    if (!this.world) return;
    const state = this.session.state;
    const staticKey = `${this.session.levelIndex}|${JSON.stringify(state.level.obstacles)}`;
    if (force || staticKey !== this.lastStaticKey) {
      this.lastStaticKey = staticKey;
      this.drawStatic();
    }
    this.drawDynamic(state);
    this.drawHint(state);

    this.bigL?.setPosition(165, 150).setText(String(state.score[0]));
    this.bigR?.setPosition(475, 150).setText(String(state.score[1]));
    this.captionText?.setText(
      `${levelLabel(this.session.levelIndex)} \u00b7 ${this.session.level.name} \u00b7 first to ${this.session.target}`,
    );
    if (state.phase === "serve") {
      this.serveText
        ?.setVisible(true)
        .setText(
          `${state.server === 0 ? "You" : "AI"} serve in ${Math.max(0.1, state.serveT).toFixed(1)}s`,
        )
        .setPosition(W / 2, H / 2 + 46);
    } else if (state.phase === "over") {
      this.serveText
        ?.setVisible(true)
        .setText(state.winner === 0 ? "You win!" : "AI wins")
        .setPosition(W / 2, H / 2 + 46);
    } else {
      this.serveText?.setVisible(false);
    }
  }

  private drawStatic(): void {
    const g = this.staticG;
    if (!g) return;
    g.clear();
    const g2 = this.courtG;
    if (g2) {
      g2.clear();
      g2.fillStyle(COURT_FILL, 1);
      g2.fillRoundedRect(0, 0, W, H, 14);
      g2.lineStyle(2, COURT_LINE, 1);
      g2.strokeRoundedRect(1, 1, W - 2, H - 2, 14);
      g2.lineStyle(3, MID_LINE, 0.7);
      for (let y = 14; y < H - 14; y += 20) {
        g2.lineBetween(W / 2, y, W / 2, Math.min(H - 14, y + 8));
      }
    }
    for (const o of this.session.state.level.obstacles) {
      g.fillStyle(OBS_COL, 1);
      g.fillRoundedRect(o.x, o.y, o.w, o.h, 5);
      g.lineStyle(1, OBS_EDGE, 0.9);
      g.strokeRoundedRect(o.x, o.y, o.w, o.h, 5);
    }
  }

  private drawDynamic(state: PongState): void {
    const g = this.dynamicG;
    if (!g) return;
    g.clear();
    const cheats = this.session.cheats;

    for (const side of ["left", "right"] as const) {
      const pi = piOfSide(state, side);
      const shield = state.fx[pi].shield;
      if (shield <= 0) continue;
      g.lineStyle(4, pi === 0 ? ME_COL : FOE_COL, 0.35 + 0.65 * Math.min(1, shield / 3));
      const x = side === "left" ? 8 : W - 8;
      for (let y = 18; y < H - 18; y += 11) g.lineBetween(x, y, x, Math.min(H - 18, y + 2));
    }

    for (const pi of [0, 1] as const) {
      const side = state.sides[pi];
      const height = paddleHeight(state, pi, cheats);
      const x = side === "left" ? PADX : W - PADX - PW;
      g.fillStyle(pi === 0 ? ME_COL : FOE_COL, 1);
      g.fillRoundedRect(x, state.pads[side] - height / 2, PW, height, PW / 2);
    }

    const blink =
      state.phase === "serve"
        ? 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(this.clockMs / 140))
        : 1;
    g.fillStyle(BALL_COL, blink);
    g.fillCircle(state.ball.x, state.ball.y, R);

    for (let index = 0; index < this.pickupTexts.length; index += 1) {
      const label = this.pickupTexts[index];
      if (!label) continue;
      const pickup = state.pickups[index];
      if (!pickup) {
        label.setVisible(false);
        continue;
      }
      const def = ABILITIES[pickup.type];
      const color = colorOf(def.color);
      g.fillStyle(COURT_FILL, 0.92);
      g.fillCircle(pickup.x, pickup.y, 13);
      g.lineStyle(2, color, Math.max(0.3, Math.min(1, pickup.t / 2)));
      g.strokeCircle(pickup.x, pickup.y, 13);
      label
        .setVisible(true)
        .setText(def.icon)
        .setColor(def.color)
        .setPosition(pickup.x, pickup.y + 1);
    }
  }

  private drawHint(state: PongState): void {
    const g = this.hintG;
    if (!g) return;
    g.clear();
    if (!this.session.hintOn) return;
    if (state.phase === "play") {
      const points = predictTrajectory(state, this.session.cheats, 1.5);
      g.fillStyle(HINT_COL, 0.75);
      for (const point of points) g.fillCircle(point.x, point.y, 2.5);
    } else if (state.phase === "serve") {
      g.lineStyle(1.5, HINT_COL, 0.45);
      const length = 150;
      for (const angle of [-0.22, 0, 0.22]) {
        g.lineBetween(
          W / 2,
          H / 2,
          W / 2 + Math.cos(angle) * length * state.serveDir,
          H / 2 + Math.sin(angle) * length,
        );
      }
    }
  }

  private showToast(message: string): void {
    const text = this.toastText;
    if (!text) return;
    text.setText(message).setAlpha(1);
    this.toastTween?.stop();
    this.toastTween = this.tweens.add({
      targets: text,
      alpha: 0,
      delay: 1400,
      duration: 350,
      ease: "Power2",
    });
  }

  /* --------------------------------- HUD --------------------------------- */

  private updateHud(): void {
    const session = this.session;
    this.shell.setChip(
      "level",
      session.endless ? `E${session.levelIndex}` : `${session.levelIndex}/${CAMPAIGN_LEVELS}`,
    );
    this.shell.setChip("score", String(session.scoreMe));
    this.shell.setChip("foe", String(session.scoreOpp));
    this.shell.setChip(
      "serve",
      session.over ? "\u2013" : session.state.server === 0 ? "YOU" : "AI",
    );
    this.shell.setChip("fx", fxLabel(session.state.fx[0]) || "\u2013");
    this.shell.setChip("best", session.best > CAMPAIGN_LEVELS ? "101+" : String(session.best));
    this.shell.setChip("status", this.statusText());
  }

  private statusText(): string {
    const session = this.session;
    if (session.over) return session.state.winner === 0 ? "You win" : "AI wins";
    if (session.state.phase === "serve") return "Serve";
    return session.hintOn ? "Hint on" : "Playing";
  }

  private showResult(result: PongResult): void {
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.updateHud();

    const lines: string[] = [
      `${levelLabel(result.level)} \u00b7 ${result.name}`,
      `Final ${result.score[0]} \u2013 ${result.score[1]} \u00b7 first to ${result.target}`,
    ];
    if (result.won) {
      if (result.cheated) lines.push("Cheats used \u2014 level not counted.");
      else if (result.campaignComplete && !result.endless)
        lines.push("Campaign complete! Endless levels 101+ are next.");
      else if (result.endless) lines.push("Endless level cleared.");
      else lines.push(`Level ${result.level + 1} unlocked.`);
      if (result.best) lines.push("New best level!");
    } else {
      lines.push("Retry the same level.");
    }

    const actions: DialogAction[] = [];
    if (result.won && !result.cheated) {
      actions.push({
        label: result.level >= CAMPAIGN_LEVELS ? "Next endless" : "Next level",
        variant: "primary",
        onClick: () => this.nextLevel(),
      });
    } else {
      actions.push({ label: "Try again", variant: "primary", onClick: () => this.restartLevel() });
    }
    actions.push({ label: "Replay", onClick: () => this.restartLevel() });

    this.shell.showDialog("result", {
      title: result.won ? "You win!" : "AI wins",
      body: h("div", {}, ...lines.map((line) => h("p", { text: line }))),
      actions,
    });
  }
}
