import Phaser from "phaser";
import { tokenColor } from "../../assets/tokens";
import type { GameShell } from "../../shell/GameShell";
import {
  ARENA,
  DESIGN_HEIGHT,
  DESIGN_WIDTH,
  type Atom,
  clampAim,
  elementAt,
  labelSize,
} from "./logic";
import { AtomMergeSession, type AtomMergeResult } from "./session";
import { CAMPAIGN_LEVELS } from "./levels";

const BACKGROUND = tokenColor("color-bg", "dark") ?? 0x0b1120;
const SURFACE = tokenColor("color-surface", "dark") ?? 0x171b23;
const BORDER = tokenColor("color-border", "dark") ?? 0x2b3340;
const DANGER = tokenColor("color-danger", "dark") ?? 0xef4444;
const HINT = tokenColor("color-warning", "dark") ?? 0xfbbf24;

export interface AtomMergeSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

interface AtomNode {
  container: Phaser.GameObjects.Container;
  el: number;
}

function hexColor(hex: string): number {
  return Number.parseInt(hex.replace("#", ""), 16);
}

function hexString(value: number): string {
  return `#${value.toString(16).padStart(6, "0")}`;
}

/** Phaser view for atom-merge; all rules live in logic.ts/session.ts. */
export class AtomMergeScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: AtomMergeSceneHooks;
  private readonly session: AtomMergeSession;
  private root: Phaser.GameObjects.Container | null = null;
  private atomsLayer: Phaser.GameObjects.Container | null = null;
  private dropper: Phaser.GameObjects.Container | null = null;
  private dropperCircle: Phaser.GameObjects.Arc | null = null;
  private dropperLabel: Phaser.GameObjects.Text | null = null;
  private guide: Phaser.GameObjects.Rectangle | null = null;
  private hintMark: Phaser.GameObjects.Container | null = null;
  private hintTween: Phaser.Tweens.Tween | null = null;
  private hintTimer: Phaser.Time.TimerEvent | null = null;
  private readonly atomNodes = new Map<number, AtomNode>();
  private aimX = DESIGN_WIDTH / 2;
  private shownEl = -1;
  private pointerAiming = false;
  private scaleFactor = 1;
  private offX = 0;
  private offY = 0;

  constructor(shell: GameShell, hooks: AtomMergeSceneHooks) {
    super("atom-merge");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new AtomMergeSession({
      onEnd: (result) => this.handleEnd(result),
      onHud: () => this.updateHud(),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(BACKGROUND);

    this.root = this.add.container(0, 0);
    const arena = this.add.graphics();
    this.drawArena(arena);
    this.root.add(arena);

    this.guide = this.add.rectangle(0, 0, 2, 10, 0xffffff, 0.14).setOrigin(0.5, 0);
    this.root.add(this.guide);

    this.atomsLayer = this.add.container(0, 0);
    this.root.add(this.atomsLayer);

    this.buildDropper();
    this.buildHintMark();
    this.layout();
    this.bindInput();
    this.scale.on("resize", this.layout, this);

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.stopHint();
      this.input.keyboard?.removeAllListeners();
      this.input.removeAllListeners();
    });

    this.updateHud();
  }

  update(time: number, delta: number): void {
    const dt = Math.min(delta / 1000, 0.032);
    const blocked = this.shell.isPaused() || this.shell.isDialogOpen();
    if (!blocked) this.session.tick(dt);
    this.pollPad(blocked);
    this.syncAtoms(time);
    this.syncDropper();
  }

  /* ------------------------------ lifecycle -------------------------------- */

  setPaused(paused: boolean): void {
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  restartLevel(): void {
    this.shell.hideDialog("result");
    this.stopHint();
    this.session.restart();
    this.resetVisuals();
  }

  nextLevel(): void {
    this.shell.hideDialog("result");
    this.stopHint();
    this.session.next();
    this.resetVisuals();
  }

  /* ------------------------------ cheats ----------------------------------- */

  cheatState(): { override: number | null; lowGrav: boolean; shield: boolean } {
    return { override: this.session.override, lowGrav: this.session.lowGrav, shield: this.session.shield };
  }

  setNextElement(el: number): void {
    this.session.setOverride(el);
  }

  toggleLowGravity(): void {
    this.session.toggleLowGravity();
  }

  toggleShield(): void {
    this.session.toggleShield();
  }

  clearAboveLine(): void {
    this.session.clearAboveLine();
  }

  clearArena(): void {
    this.session.clearArena();
  }

  winNow(): void {
    this.session.winNow();
  }

  showHint(): void {
    if (!this.guardInput() || !this.session.playing) return;
    const x = this.session.hintX();
    this.stopHint();
    if (x === null) {
      this.pulseDropper();
      return;
    }
    this.session.markHint();
    const mark = this.hintMark;
    if (!mark) return;
    const radius = elementAt(this.session.currentEl).radius;
    mark.setVisible(true).setAlpha(1).setPosition(clampAim(x, radius), ARENA.dropY + 30);
    this.hintTween = this.tweens.add({
      targets: mark,
      alpha: 0.3,
      duration: 260,
      yoyo: true,
      repeat: 5,
    });
    this.hintTimer = this.time.delayedCall(3200, () => this.stopHint());
  }

  /* ------------------------------ rendering -------------------------------- */

  private drawArena(graphics: Phaser.GameObjects.Graphics): void {
    graphics.clear();
    graphics.fillStyle(SURFACE, 0.32);
    graphics.fillRoundedRect(ARENA.left, 1, ARENA.right - ARENA.left, ARENA.floor - 1, 8);
    graphics.lineStyle(1.5, BORDER, 0.9);
    graphics.strokeRoundedRect(ARENA.left, 1, ARENA.right - ARENA.left, ARENA.floor - 1, 8);
    graphics.lineStyle(2, BORDER, 0.8);
    graphics.lineBetween(ARENA.left, ARENA.floor, ARENA.right, ARENA.floor);
    graphics.lineStyle(2, DANGER, 0.65);
    for (let x = ARENA.left; x < ARENA.right; x += 14) {
      graphics.lineBetween(x, ARENA.dangerY, Math.min(x + 8, ARENA.right), ARENA.dangerY);
    }
  }

  private buildDropper(): void {
    this.dropperCircle = this.add.circle(0, 0, 14, 0xf2a0a0);
    this.dropperLabel = this.add
      .text(0, 0, "H", { fontFamily: "monospace", fontSize: "14px", fontStyle: "bold", color: "#20263b" })
      .setOrigin(0.5);
    this.dropper = this.add.container(0, ARENA.dropY, [this.dropperCircle, this.dropperLabel]);
    this.root?.add(this.dropper);
  }

  private buildHintMark(): void {
    const triangle = this.add.triangle(0, 0, 0, 0, 18, 0, 9, 11, HINT).setOrigin(0.5, 0);
    const label = this.add
      .text(0, 14, "merge", { fontFamily: "monospace", fontSize: "10px", color: hexString(HINT) })
      .setOrigin(0.5, 0);
    this.hintMark = this.add.container(0, ARENA.dropY + 30, [triangle, label]).setVisible(false);
    this.root?.add(this.hintMark);
  }

  private layout(): void {
    const { width, height } = this.scale;
    const scale = Math.min(width / DESIGN_WIDTH, height / DESIGN_HEIGHT);
    this.scaleFactor = scale > 0 ? scale : 1;
    this.offX = (width - DESIGN_WIDTH * this.scaleFactor) / 2;
    this.offY = (height - DESIGN_HEIGHT * this.scaleFactor) / 2;
    this.root?.setPosition(this.offX, this.offY).setScale(this.scaleFactor);
    this.syncDropper();
  }

  private syncAtoms(time: number): void {
    const alive = new Set<number>();
    for (const atom of this.session.atoms) {
      alive.add(atom.id);
      let node = this.atomNodes.get(atom.id);
      if (node && node.el !== atom.el) {
        node.container.destroy(true);
        this.atomNodes.delete(atom.id);
        node = undefined;
      }
      if (!node) {
        node = this.createAtomNode(atom);
        this.atomNodes.set(atom.id, node);
      }
      node.container.setPosition(atom.x, atom.y);
      node.container.setAlpha(atom.aboveT > 0.05 ? 0.55 + 0.35 * Math.sin(time * 0.006) : 1);
    }
    for (const [id, node] of this.atomNodes) {
      if (alive.has(id)) continue;
      node.container.destroy(true);
      this.atomNodes.delete(id);
    }
  }

  private createAtomNode(atom: Atom): AtomNode {
    const spec = elementAt(atom.el);
    const circle = this.add.circle(0, 0, spec.radius, hexColor(spec.color));
    const label = this.add
      .text(0, 0, spec.symbol, {
        fontFamily: "monospace",
        fontSize: `${labelSize(spec)}px`,
        fontStyle: "bold",
        color: spec.ink,
      })
      .setOrigin(0.5);
    const container = this.add.container(atom.x, atom.y, [circle, label]);
    container.setScale(0.4);
    this.tweens.add({ targets: container, scale: 1, duration: 280, ease: "Back.easeOut" });
    this.atomsLayer?.add(container);
    return { container, el: atom.el };
  }

  private syncDropper(): void {
    if (!this.dropper || !this.dropperCircle || !this.dropperLabel || !this.guide) return;
    if (!this.session.playing || this.shell.isDialogOpen()) {
      this.dropper.setVisible(false);
      this.guide.setVisible(false);
      return;
    }
    const spec = elementAt(this.session.currentEl);
    const x = clampAim(this.aimX, spec.radius);
    this.aimX = x;
    this.dropper.setVisible(true).setPosition(x, ARENA.dropY);
    this.dropper.setAlpha(this.session.resolving ? 0.25 : 1);
    if (this.shownEl !== this.session.currentEl) {
      this.shownEl = this.session.currentEl;
      this.dropperCircle.setRadius(spec.radius).setFillStyle(hexColor(spec.color));
      this.dropperLabel.setText(spec.symbol).setFontSize(labelSize(spec)).setColor(spec.ink);
    }
    this.guide.setVisible(true).setPosition(x, ARENA.dropY + spec.radius + 4);
    this.guide.setSize(2, Math.max(0, ARENA.floor - (ARENA.dropY + spec.radius + 4)));
    this.guide.setAlpha(this.session.resolving ? 0.05 : 0.14);
  }

  private updateHud(): void {
    const session = this.session;
    this.shell.setChip("level", session.endless ? `${session.levelIndex}+` : `${session.levelIndex}/${CAMPAIGN_LEVELS}`);
    this.shell.setChip("goal", elementAt(session.goalEl).symbol);
    this.shell.setChip("score", String(session.score));
    this.shell.setChip("best", String(Math.max(session.bestScore, session.score)));
    this.shell.setChip("drop", elementAt(session.currentEl).symbol);
    this.shell.setChip("next", elementAt(session.nextEl).symbol);
  }

  private handleEnd(result: AtomMergeResult): void {
    this.updateHud();
    this.time.delayedCall(450, () => {
      if (this.session.playing) return;
      const goal = elementAt(this.session.goalEl).symbol;
      const title = result.won ? "Level cleared!" : "Game over";
      const body = result.won
        ? `Reached ${goal} - score ${result.score}.${result.cheated ? " Cheat run: best score not saved." : ""}`
        : `Arena overflowed before ${goal} - score ${result.score}.`;
      const actions = result.won
        ? [
            { label: "Replay", onClick: () => this.restartLevel() },
            { label: "Next level", variant: "primary" as const, onClick: () => this.nextLevel() },
          ]
        : [{ label: "Replay", variant: "primary" as const, onClick: () => this.restartLevel() }];
      this.shell.showDialog("result", { title, body, actions });
    });
  }

  private resetVisuals(): void {
    for (const node of this.atomNodes.values()) node.container.destroy(true);
    this.atomNodes.clear();
    this.aimX = DESIGN_WIDTH / 2;
    this.shownEl = -1;
    this.pointerAiming = false;
    this.updateHud();
  }

  /* ------------------------------ input ------------------------------------ */

  private bindInput(): void {
    this.input.on("pointermove", (pointer: Phaser.Input.Pointer) => this.onPointerMove(pointer));
    this.input.on("pointerdown", (pointer: Phaser.Input.Pointer) => this.onPointerDown(pointer));
    this.input.on("pointerup", (pointer: Phaser.Input.Pointer) => this.onPointerUp(pointer));

    const keyboard = this.input.keyboard;
    if (!keyboard) return;
    keyboard.on("keydown-LEFT", () => this.aimBy(-16));
    keyboard.on("keydown-RIGHT", () => this.aimBy(16));
    keyboard.on("keydown-SPACE", (event: KeyboardEvent) => {
      if (this.isUiTarget(event)) return;
      event.preventDefault();
      this.drop();
    });
    keyboard.on("keydown-ENTER", (event: KeyboardEvent) => {
      if (this.isUiTarget(event)) return;
      this.drop();
    });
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
    keyboard.on("keydown-I", () => this.showHint());
    keyboard.addCapture("LEFT,RIGHT,SPACE");
  }

  private pollPad(blocked: boolean): void {
    const left = this.shell.consumePress(0, "left");
    const right = this.shell.consumePress(0, "right");
    const drop = this.shell.consumePress(0, "drop");
    const hint = this.shell.consumePress(0, "hint");
    if (blocked) return;
    if (left) this.aimBy(-16);
    if (right) this.aimBy(16);
    if (drop) this.drop();
    if (hint) this.showHint();
  }

  private onPointerMove(pointer: Phaser.Input.Pointer): void {
    if (!this.canAim()) return;
    this.aimX = clampAim(this.designX(pointer), elementAt(this.session.currentEl).radius);
  }

  private onPointerDown(pointer: Phaser.Input.Pointer): void {
    if (!this.canAim()) return;
    this.pointerAiming = true;
    this.aimX = clampAim(this.designX(pointer), elementAt(this.session.currentEl).radius);
  }

  private onPointerUp(pointer: Phaser.Input.Pointer): void {
    if (!this.pointerAiming) return;
    this.pointerAiming = false;
    if (!this.canAim()) return;
    this.aimX = clampAim(this.designX(pointer), elementAt(this.session.currentEl).radius);
    this.drop();
  }

  private designX(pointer: Phaser.Input.Pointer): number {
    return (pointer.x - this.offX) / this.scaleFactor;
  }

  private canAim(): boolean {
    return (
      this.session.playing &&
      !this.session.resolving &&
      !this.shell.isPaused() &&
      !this.shell.isDialogOpen()
    );
  }

  private guardInput(): boolean {
    return !this.shell.isPaused() && !this.shell.isDialogOpen();
  }

  private aimBy(delta: number): void {
    if (!this.canAim()) return;
    this.aimX = clampAim(this.aimX + delta, elementAt(this.session.currentEl).radius);
  }

  private drop(): void {
    if (!this.canAim()) return;
    this.stopHint();
    this.session.dropAt(this.aimX);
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

  /* ------------------------------ hint fx ---------------------------------- */

  private pulseDropper(): void {
    const dropper = this.dropper;
    if (!dropper) return;
    this.tweens.add({ targets: dropper, scale: 1.25, duration: 160, yoyo: true, repeat: 2 });
  }

  private stopHint(): void {
    this.hintTimer?.remove(false);
    this.hintTimer = null;
    this.hintTween?.stop();
    this.hintTween = null;
    this.hintMark?.setVisible(false);
  }
}
