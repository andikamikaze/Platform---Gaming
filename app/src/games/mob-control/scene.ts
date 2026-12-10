/*
 * Phaser view for Mob Control. The legacy SVG battlefield is rebuilt here
 * with Graphics: two bases, sliding gates, mobs, bullets and the cannons.
 * All rules live in logic.ts/session.ts; this file only renders, reads
 * keyboard/pointer/touch-pad input and hosts the result dialog.
 */
import Phaser from "phaser";
import { tokenColor } from "../../assets/tokens";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import {
  GATE_HW,
  GATE_LABEL,
  GATE_WEIGHT,
  GATE_Y,
  RAIL,
  TURRET_X,
  VIEW_H,
  VIEW_W,
  clamp,
} from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import type { MobResult } from "./session";
import { MobSession } from "./session";

const BACKGROUND = tokenColor("color-bg", "dark") ?? 0x0b1120;

const FIELD = 0x0b1526;
const BASE_PANEL = 0x152238;
const BASE_TRACK = 0x1e293b;
const TURRET = 0x334155;
const BLUE = 0x38bdf8;
const RED = 0xfb7185;
const GREEN = 0x34d399;
const GOLD = 0xfbbf24;

interface WorldMetrics {
  originX: number;
  originY: number;
  scale: number;
}

export interface MobSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

function sideColor(side: number): number {
  return side === 0 ? BLUE : RED;
}

export class MobControlScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: MobSceneHooks;
  private readonly session: MobSession;

  private world: Phaser.GameObjects.Container | null = null;
  private staticG: Phaser.GameObjects.Graphics | null = null;
  private dynG: Phaser.GameObjects.Graphics | null = null;
  private topLabel: Phaser.GameObjects.Text | null = null;
  private bottomLabel: Phaser.GameObjects.Text | null = null;
  private gateTexts: Phaser.GameObjects.Text[] = [];
  private youLabel: Phaser.GameObjects.Text | null = null;
  private metrics: WorldMetrics = { originX: 0, originY: 0, scale: 1 };

  private resultTimer: Phaser.Time.TimerEvent | null = null;
  private hintUntil = 0;
  private hudT = 0;

  /* input state (desktop + mobile merged) */
  private localAim = 0;
  private keyLeft = false;
  private keyRight = false;
  private keyAimLeft = false;
  private keyAimRight = false;
  private keyFire = false;
  private pointerFire = false;

  constructor(shell: GameShell, hooks: MobSceneHooks) {
    super("mob-control");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new MobSession({
      onHud: () => this.updateHud(),
      onResult: (result) => this.handleResult(result),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(BACKGROUND);
    this.staticG = this.add.graphics();
    this.dynG = this.add.graphics();

    this.topLabel = this.add
      .text(VIEW_W / 2, 29, "", { fontFamily: "monospace", fontStyle: "bold", fontSize: "11px", color: "#fb7185" })
      .setOrigin(0.5, 0.5);
    this.bottomLabel = this.add
      .text(VIEW_W / 2, 531, "", { fontFamily: "monospace", fontStyle: "bold", fontSize: "11px", color: "#38bdf8" })
      .setOrigin(0.5, 0.5);
    this.youLabel = this.add
      .text(0, 0, "YOU", { fontFamily: "monospace", fontStyle: "bold", fontSize: "9px", color: "#38bdf8" })
      .setOrigin(0.5, 0.5);
    this.gateTexts = [];
    for (let index = 0; index < 3; index += 1) {
      this.gateTexts.push(
        this.add
          .text(0, 0, "", { fontFamily: "monospace", fontStyle: "bold", fontSize: "13px", color: "#052e16" })
          .setOrigin(0.5, 0.5),
      );
    }
    this.world = this.add.container(0, 0, [
      this.staticG,
      this.dynG,
      ...this.gateTexts,
      this.topLabel,
      this.bottomLabel,
      this.youLabel,
    ]);

    this.layout();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.updateHud();
    this.showStartDialog();

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.cancelResult();
      this.input.keyboard?.off("keydown", this.handleKeyDown, this);
      this.input.keyboard?.off("keyup", this.handleKeyUp, this);
      this.input.off("pointerdown", this.handlePointerDown, this);
      this.input.off("pointermove", this.handlePointerMove, this);
      window.removeEventListener("pointerup", this.releasePointer);
      window.removeEventListener("blur", this.clearKeys);
    });
  }

  update(_time: number, delta: number): void {
    const dt = Math.min(0.05, delta / 1000);
    const frozen = this.shell.isPaused() || this.shell.isDialogOpen();
    this.session.setFrozen(frozen);
    if (!frozen) {
      if (this.keyAimLeft) this.localAim -= 1.5 * dt;
      if (this.keyAimRight) this.localAim += 1.5 * dt;
      this.localAim = clamp(this.localAim, -1.05, 1.05);
      this.pollPad();
      const move = clamp(
        (this.keyRight ? 1 : 0) -
          (this.keyLeft ? 1 : 0) +
          (this.shell.isControlDown(0, "right") ? 1 : 0) -
          (this.shell.isControlDown(0, "left") ? 1 : 0),
        -1,
        1,
      );
      this.session.update(dt, {
        move,
        aim: Number(this.localAim.toFixed(3)),
        firing: this.keyFire || this.pointerFire || this.shell.isControlDown(0, "fire"),
      });
    }
    this.renderDynamic();
    this.hudT += dt;
    if (this.hudT >= 0.1) {
      this.hudT = 0;
      this.updateHud();
    }
  }

  /* ------------------------------ public actions ----------------------------- */

  restartLevel(): void {
    this.shell.setPaused(false);
    this.shell.hideDialog("result");
    this.cancelResult();
    this.session.restart();
    this.updateHud();
  }

  retryLevel(): void {
    this.shell.setPaused(false);
    this.shell.hideDialog("result");
    this.cancelResult();
    this.session.retry();
    this.updateHud();
  }

  nextLevel(): void {
    this.shell.setPaused(false);
    this.shell.hideDialog("result");
    this.cancelResult();
    this.session.next();
    this.updateHud();
  }

  newRun(): void {
    this.shell.setPaused(false);
    this.shell.hideDialog("result");
    this.cancelResult();
    this.session.newRun();
    this.updateHud();
  }

  goLevel(delta: number): void {
    const target = this.session.levelIndex + delta;
    if (!this.session.canNavigate(target)) return;
    this.shell.setPaused(false);
    this.shell.hideDialog("result");
    this.cancelResult();
    this.session.goTo(target);
    this.updateHud();
  }

  setPaused(paused: boolean): void {
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  cheatEnabled(key: Parameters<MobSession["toggleCheat"]>[0]): boolean {
    return this.session.cheatEnabled(key);
  }

  toggleCheat(key: Parameters<MobSession["toggleCheat"]>[0]): boolean {
    return this.session.toggleCheat(key);
  }

  applyCheatAction(action: Parameters<MobSession["applyCheatAction"]>[0]): void {
    this.session.applyCheatAction(action);
    this.updateHud();
  }

  /** Highlights the best positive gate for a few seconds. */
  hint(): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    this.hintUntil = this.time.now + 3000;
    this.updateHud();
  }

  /* --------------------------------- input ---------------------------------- */

  private bindInput(): void {
    this.input.keyboard?.on("keydown", this.handleKeyDown, this);
    this.input.keyboard?.on("keyup", this.handleKeyUp, this);
    this.input.on("pointerdown", this.handlePointerDown, this);
    this.input.on("pointermove", this.handlePointerMove, this);
    window.addEventListener("pointerup", this.releasePointer);
    window.addEventListener("blur", this.clearKeys);
  }

  private readonly releasePointer = (): void => {
    this.pointerFire = false;
  };

  private readonly clearKeys = (): void => {
    this.keyLeft = false;
    this.keyRight = false;
    this.keyAimLeft = false;
    this.keyAimRight = false;
    this.keyFire = false;
    this.pointerFire = false;
  };

  private handleKeyDown(event: KeyboardEvent): void {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target;
    if (target instanceof HTMLElement) {
      if (target.closest("input, textarea, select, [contenteditable]")) return;
      if (target.closest("button") && (event.code === "Space" || event.code === "Enter")) return;
    }

    if (event.code === "KeyH") {
      if (event.repeat) return;
      event.preventDefault();
      if (this.shell.isDialogOpen("help")) this.shell.hideDialog("help");
      else this.hooks.onHelp();
      return;
    }
    if (event.code === "KeyC") {
      if (event.repeat || this.shell.isDialogOpen("help")) return;
      event.preventDefault();
      if (this.shell.isDialogOpen("cheats")) this.shell.hideDialog("cheats");
      else this.hooks.onCheats();
      return;
    }
    if (this.shell.isDialogOpen()) return;

    switch (event.code) {
      case "ArrowLeft":
      case "KeyA":
        event.preventDefault();
        this.keyLeft = true;
        break;
      case "ArrowRight":
      case "KeyD":
        event.preventDefault();
        this.keyRight = true;
        break;
      case "KeyQ":
        event.preventDefault();
        this.keyAimLeft = true;
        break;
      case "KeyE":
        event.preventDefault();
        this.keyAimRight = true;
        break;
      case "KeyX":
        if (!event.repeat) {
          event.preventDefault();
          this.deployChampion();
        }
        break;
      case "KeyG":
        if (!event.repeat) {
          event.preventDefault();
          this.hint();
        }
        break;
      case "KeyR":
        if (!event.repeat) {
          event.preventDefault();
          this.restartLevel();
        }
        break;
      case "BracketLeft":
        if (!event.repeat) this.goLevel(-1);
        break;
      case "BracketRight":
        if (!event.repeat) this.goLevel(1);
        break;
      case "Space":
        event.preventDefault();
        if (this.session.phase === "ready") this.session.begin();
        this.keyFire = true;
        break;
      case "Enter":
        event.preventDefault();
        if (this.session.phase === "ready") this.session.begin();
        break;
      default:
        break;
    }
  }

  private handleKeyUp(event: KeyboardEvent): void {
    switch (event.code) {
      case "ArrowLeft":
      case "KeyA":
        this.keyLeft = false;
        break;
      case "ArrowRight":
      case "KeyD":
        this.keyRight = false;
        break;
      case "KeyQ":
        this.keyAimLeft = false;
        break;
      case "KeyE":
        this.keyAimRight = false;
        break;
      case "Space":
        this.keyFire = false;
        break;
      default:
        break;
    }
  }

  private handlePointerDown(pointer: Phaser.Input.Pointer): void {
    if (!pointer.leftButtonDown()) return;
    const point = this.pointerToWorld(pointer);
    if (!point) return;
    this.aimAt(point);
    this.pointerFire = true;
  }

  private handlePointerMove(pointer: Phaser.Input.Pointer): void {
    const point = this.pointerToWorld(pointer);
    if (!point) return;
    this.aimAt(point);
  }

  private pollPad(): void {
    if (this.shell.consumePress(0, "champ")) this.deployChampion();
    if (this.shell.consumePress(0, "hint")) this.hint();
  }

  private deployChampion(): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    if (this.session.fireChampion()) this.updateHud();
  }

  private pointerToWorld(pointer: Phaser.Input.Pointer): { x: number; y: number } | null {
    const { originX, originY, scale } = this.metrics;
    const x = (pointer.x - originX) / scale;
    const y = (pointer.y - originY) / scale;
    if (x < 0 || x > VIEW_W || y < 0 || y > VIEW_H) return null;
    return { x, y };
  }

  private aimAt(point: { x: number; y: number }): void {
    const cannon = this.session.sim.cannons[0];
    const forward = (point.y - RAIL[0]) * -1;
    this.localAim = clamp(Math.atan2(point.x - cannon.x, forward), -1.05, 1.05);
  }

  /* --------------------------------- layout ---------------------------------- */

  private readonly layout = (): void => {
    const { width, height } = this.scale;
    const margin = 10;
    const availableW = Math.max(120, width - margin * 2);
    const availableH = Math.max(160, height - margin * 2);
    const scale = clamp(Math.min(availableW / VIEW_W, availableH / VIEW_H), 0.15, 2.4);
    this.metrics = {
      originX: (width - VIEW_W * scale) / 2,
      originY: (height - VIEW_H * scale) / 2,
      scale,
    };
    this.world?.setPosition(this.metrics.originX, this.metrics.originY);
    this.world?.setScale(scale);
    this.drawStatic();
    this.renderDynamic();
  };

  /* -------------------------------- rendering -------------------------------- */

  private drawStatic(): void {
    const graphics = this.staticG;
    if (!graphics) return;
    graphics.clear();

    graphics.fillStyle(FIELD, 1);
    graphics.fillRoundedRect(-4, -4, VIEW_W + 8, VIEW_H + 8, 12);
    graphics.lineStyle(1, BASE_TRACK, 0.9);
    graphics.strokeRoundedRect(-4, -4, VIEW_W + 8, VIEW_H + 8, 12);

    /* enemy (top, red) and player (bottom, blue) bases */
    for (const side of [1, 0] as const) {
      const baseY = side === 1 ? 12 : 514;
      const barY = side === 1 ? 50 : 506;
      const turretY = side === 1 ? 56 : 497;
      const color = sideColor(side);
      graphics.fillStyle(BASE_PANEL, 1);
      graphics.fillRoundedRect(100, baseY, 200, 34, 9);
      graphics.lineStyle(1.5, color, 0.55);
      graphics.strokeRoundedRect(100, baseY, 200, 34, 9);
      graphics.fillStyle(BASE_TRACK, 1);
      graphics.fillRoundedRect(100, barY, 200, 4, 2);
      for (const tx of TURRET_X) {
        graphics.fillStyle(TURRET, 1);
        graphics.fillRoundedRect(tx - 6, turretY, 12, 7, 2);
      }
      /* cannon rail */
      graphics.lineStyle(1, BASE_TRACK, 0.8);
      graphics.lineBetween(46, RAIL[side], 354, RAIL[side]);
    }
    graphics.lineStyle(1, BASE_TRACK, 0.5);
    graphics.lineBetween(0, GATE_Y, VIEW_W, GATE_Y);

    this.topLabel?.setText("BOT BASE");
    this.bottomLabel?.setText("YOU BASE");
  }

  private renderDynamic(): void {
    const graphics = this.dynG;
    if (!graphics) return;
    const sim = this.session.sim;
    graphics.clear();

    /* base HP bars */
    for (const side of [0, 1] as const) {
      const barY = side === 1 ? 50 : 506;
      const ratio = clamp(sim.hp[side] / sim.cfg.hp, 0, 1);
      if (ratio <= 0) continue;
      graphics.fillStyle(sideColor(side), 1);
      graphics.fillRoundedRect(100, barY, 200 * ratio, 4, 2);
    }

    /* gates */
    sim.gates.forEach((gate, index) => {
      const bad = gate.op === "sub3";
      const alpha = bad ? 0.35 + 0.57 * clamp(gate.budget / 3, 0, 1) : 0.92;
      graphics.fillStyle(bad ? RED : GREEN, alpha);
      graphics.fillRoundedRect(gate.x - GATE_HW, GATE_Y - 11, GATE_HW * 2, 22, 7);
      const label = this.gateTexts[index];
      if (label) {
        label.setVisible(true).setPosition(gate.x, GATE_Y).setText(GATE_LABEL[gate.op]);
        label.setColor(bad ? "#450a0a" : "#052e16");
      }
    });
    for (let index = sim.gates.length; index < this.gateTexts.length; index += 1) {
      this.gateTexts[index]?.setVisible(false);
    }

    /* bullets */
    for (const bullet of sim.bullets) {
      graphics.fillStyle(bullet.owner === 0 ? 0x7dd3fc : 0xfda4af, 0.85);
      graphics.fillCircle(bullet.x, bullet.y, 3);
    }

    /* mobs */
    for (const unit of sim.units) {
      if (unit.champ) {
        graphics.fillStyle(GOLD, 1);
        graphics.fillCircle(unit.x, unit.y, 12);
        graphics.lineStyle(2, 0x92400e, 0.9);
        graphics.strokeCircle(unit.x, unit.y, 12);
      } else {
        graphics.fillStyle(sideColor(unit.side), 1);
        graphics.fillCircle(unit.x, unit.y, 6.5);
      }
    }

    /* cannons */
    for (const side of [0, 1] as const) {
      const cannon = sim.cannons[side];
      const color = sideColor(side);
      const tipX = cannon.x + Math.sin(cannon.aim) * 26;
      const tipY = RAIL[side] + (side === 0 ? -1 : 1) * Math.cos(cannon.aim) * 26;
      graphics.lineStyle(7, color, 1);
      graphics.lineBetween(cannon.x, RAIL[side], tipX, tipY);
      graphics.fillStyle(FIELD, 1);
      graphics.fillCircle(cannon.x, RAIL[side], 13);
      graphics.lineStyle(2.5, color, 1);
      graphics.strokeCircle(cannon.x, RAIL[side], 13);
      graphics.fillStyle(color, 1);
      graphics.fillCircle(cannon.x, RAIL[side], 4.5);
    }
    const myCannon = sim.cannons[0];
    this.youLabel?.setPosition(myCannon.x, RAIL[0] + 30);

    /* hint ring around the best positive gate */
    if (this.time.now < this.hintUntil) {
      let best = -1;
      let bestWeight = -1e9;
      sim.gates.forEach((gate, index) => {
        const weight = GATE_WEIGHT[gate.op];
        if (weight > bestWeight) {
          bestWeight = weight;
          best = index;
        }
      });
      const gate = sim.gates[best];
      if (gate && bestWeight > 0) {
        const pulse = 0.5 + 0.5 * Math.sin(this.time.now / 120);
        graphics.lineStyle(2, GOLD, 0.5 + pulse * 0.4);
        graphics.strokeCircle(gate.x, GATE_Y, 22 + pulse * 8);
      }
    }
  }

  /* ----------------------------------- HUD ----------------------------------- */

  private statusText(): string {
    const sim = this.session.sim;
    if (this.shell.isPaused()) return "Paused";
    if (this.shell.isDialogOpen()) return "Menu";
    if (sim.phase === "ready") return "Ready";
    if (sim.phase === "opening") {
      return `${sim.first === 0 ? "You" : "Bot"} fire first · ${Math.ceil(sim.openT)}s`;
    }
    if (sim.phase === "battle") return sim.t > sim.mods.sudden ? "Sudden death!" : "vs Bot";
    return sim.winner === 0 ? "Victory!" : "Defeat";
  }

  private updateHud(): void {
    const sim = this.session.sim;
    const level = this.session.levelIndex;
    this.shell.setChip("level", level > CAMPAIGN_LEVELS ? `${level} \u221e` : String(level));
    this.shell.setChip("score", String(sim.score[0]));
    this.shell.setChip("best", String(this.session.bestScore));
    let army = 0;
    for (const unit of sim.units) if (unit.side === 0) army += 1;
    this.shell.setChip("army", String(army));
    const cannon = sim.cannons[0];
    this.shell.setChip(
      "champ",
      this.session.cheats.infchamp ? "\u221e" : cannon.cd > 0 ? `${Math.ceil(cannon.cd)}s` : `\u00d7${cannon.left}`,
    );
    this.shell.setChip("side", "YOU \u00b7 BLUE");
    this.shell.setChip("status", this.statusText());
  }

  /* --------------------------------- dialogs --------------------------------- */

  private showStartDialog(): void {
    const level = this.session.levelIndex;
    const tag = level > CAMPAIGN_LEVELS ? `Endless ${level}` : `Level ${level} \u00b7 ${this.session.level.name}`;
    const first =
      this.session.level.first === 0 ? "You fire first." : "The bot fires first (opening head start).";
    this.shell.showDialog("start", {
      title: "Mob Control",
      body: `${tag}. ${first} Slide the cannon, aim through the gates and flatten the enemy base.`,
      actions: [
        {
          label: "Start battle",
          variant: "primary",
          onClick: () => {
            this.session.begin();
            this.updateHud();
          },
        },
      ],
    });
  }

  private handleResult(result: MobResult): void {
    this.updateHud();
    this.cancelResult();
    this.resultTimer = this.time.delayedCall(450, () => {
      this.resultTimer = null;
      const lines: string[] = [];
      if (result.won) {
        lines.push(`Level ${result.level} cleared \u00b7 score ${result.score}.`);
        lines.push(
          result.level >= CAMPAIGN_LEVELS
            ? `Endless generator unlocked: level ${result.level + 1}+.`
            : `Next: level ${result.level + 1}.`,
        );
      } else {
        lines.push(`The bot base still had ${Math.max(0, Math.ceil(result.hp[1]))} HP.`);
        lines.push(`Retry level ${result.level}.`);
      }
      if (result.cheated) lines.push("Assisted run: best score and campaign progress were not saved.");
      else if (result.best) lines.push("New best score!");
      if (result.campaignComplete) lines.push("Campaign complete!");

      const actions: DialogAction[] = [];
      if (result.won) {
        actions.push({ label: "Replay", onClick: () => this.retryLevel() });
        actions.push({
          label: result.level >= CAMPAIGN_LEVELS ? "Enter endless" : "Next level",
          variant: "primary",
          onClick: () => this.nextLevel(),
        });
      } else {
        actions.push({ label: "New run", onClick: () => this.newRun() });
        actions.push({ label: "Try again", variant: "primary", onClick: () => this.retryLevel() });
      }
      this.shell.showDialog("result", {
        title: result.won ? "Base destroyed!" : "Your base fell",
        body: lines.join(" "),
        actions,
      });
    });
  }

  private cancelResult(): void {
    this.resultTimer?.remove(false);
    this.resultTimer = null;
  }
}
