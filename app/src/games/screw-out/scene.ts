/*
 * Phaser view for Screw Out. All rules live in logic.ts/session.ts; this
 * file draws the stacked panels, the tray and the selection ring, and turns
 * pointer/keyboard/pad input into session picks.
 */
import Phaser from "phaser";
import { tokenColor, tokenValue } from "../../assets/tokens";
import type { GameShell } from "../../shell/GameShell";
import {
  BOARD_H,
  BOARD_W,
  CAMPAIGN_LEVELS,
  SCREW_HEX,
  type AccessibleScrew,
  type LevelPanel,
  type ScrewRef,
  accessibleScrews,
  isAccessible,
  isStuck,
  shapePoints,
} from "./logic";
import { type LoseResult, ScrewOutSession, type WinResult, formatClock } from "./session";

const BACKGROUND = tokenColor("color-bg", "dark") ?? 0x0f1218;
const PANEL_BG = tokenColor("color-surface", "dark") ?? 0x171b23;
const EDGE = tokenColor("color-border", "dark") ?? 0x2b3340;
const ACCENT = tokenColor("color-primary", "dark") ?? 0x38bdf8;
const WARNING = tokenColor("color-warning", "dark") ?? 0xf0b357;
const DANGER = tokenColor("color-danger", "dark") ?? 0xef4444;
const TEXT = tokenValue("color-text", "dark") || "#e5e7eb";

const TRAY_HEIGHT = 52;
const PAD_SPACE = 86;
const MESSAGE_SPACE = 24;

interface ScrewNode {
  container: Phaser.GameObjects.Container;
  cross: Phaser.GameObjects.Graphics;
  hit: Phaser.GameObjects.Zone;
  si: number;
  outPlayed: boolean;
  looseShown: boolean;
}

interface PanelNode {
  container: Phaser.GameObjects.Container;
  shape: Phaser.GameObjects.Graphics;
  screws: ScrewNode[];
  faded: boolean;
}

interface SlotRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface ScrewOutSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
  onMenu: () => void;
}

function hexColor(value: string, fallback: number): number {
  const match = /^#([0-9a-f]{6})$/i.exec(value.trim());
  return match?.[1] ? Number.parseInt(match[1], 16) : fallback;
}

/** Phaser view for Screw Out; rules and campaign state live in logic/session. */
export class ScrewOutScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: ScrewOutSceneHooks;
  readonly session: ScrewOutSession;

  private boardRoot: Phaser.GameObjects.Container | null = null;
  private trayRoot: Phaser.GameObjects.Container | null = null;
  private selectRing: Phaser.GameObjects.Graphics | null = null;
  private messageText: Phaser.GameObjects.Text | null = null;
  private readonly panelNodes = new Map<number, PanelNode>();
  private slotLayout: SlotRect[] = [];

  private boardLeft = 0;
  private boardTop = 0;
  private boardScale = 1;
  private selected: ScrewRef | null = null;

  private botDelay = 0;
  private autoDelay = 0;
  private hintTween: Phaser.Tweens.Tween | null = null;
  private hintNode: ScrewNode | null = null;

  constructor(shell: GameShell, hooks: ScrewOutSceneHooks) {
    super("screw-out");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new ScrewOutSession({
      onWin: (result) => this.handleWin(result),
      onLose: (result) => this.handleLose(result),
      onHud: () => this.updateHud(),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(BACKGROUND);

    this.boardRoot = this.add.container(0, 0);
    this.trayRoot = this.add.container(0, 0);
    this.selectRing = this.add.graphics().setDepth(20);
    this.messageText = this.add
      .text(0, 0, "", {
        fontFamily: "monospace",
        fontSize: "12px",
        color: TEXT,
        align: "center",
        wordWrap: { width: Math.max(240, this.scale.width - 32) },
      })
      .setOrigin(0.5, 0)
      .setDepth(30);

    this.buildBoard();
    this.layout();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.stopHint();
      this.input.keyboard?.removeAllListeners();
    });
    this.updateHud();
  }

  update(_time: number, delta: number): void {
    const frozen = this.shell.isPaused() || this.shell.isDialogOpen();
    this.session.pause(frozen);
    this.session.tick(delta);

    const presses: Array<[string, number]> = [
      ["left", -1],
      ["up", -1],
      ["right", 1],
      ["down", 1],
    ];
    for (const [control, direction] of presses) {
      if (this.shell.consumePress(0, control)) this.cycleSelection(direction);
    }
    if (this.shell.consumePress(0, "pick")) this.pickSelected();
    if (this.shell.consumePress(0, "hint")) this.showHint();

    if (frozen || this.session.phase !== "playing") {
      this.botDelay = 0;
      this.autoDelay = 0;
      return;
    }

    if (this.session.versus && this.session.turn === 1) {
      this.botDelay += delta;
      if (this.botDelay >= 720) {
        this.botDelay = 0;
        const move = this.session.botMove();
        if (move) this.performPick(move.pi, move.si);
      }
      return;
    }
    this.botDelay = 0;

    if (this.session.autoPlay) {
      this.autoDelay += delta;
      if (this.autoDelay >= 420) {
        this.autoDelay = 0;
        const move = this.session.botMove();
        if (move) this.performPick(move.pi, move.si);
      }
    } else {
      this.autoDelay = 0;
    }
  }

  /* ------------------------------ public actions ---------------------------- */

  startGame(mode: "solo" | "bot", level?: number): void {
    this.shell.hideDialog("start");
    this.shell.hideDialog("result");
    this.resetLocal();
    this.session.start(mode, level);
    this.rebuild();
  }

  openMenu(): void {
    this.hooks.onMenu();
  }

  restartLevel(): void {
    this.shell.hideDialog("result");
    this.resetLocal();
    this.session.restart();
    this.rebuild();
  }

  nextLevel(): void {
    this.shell.hideDialog("result");
    this.resetLocal();
    this.session.next();
    this.rebuild();
  }

  setPaused(paused: boolean): void {
    this.session.pause(paused);
    if (!this.scene) return;
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  hintCheat(): void {
    this.showHint();
  }

  toggleFreezeCheat(): void {
    this.session.toggleFreeze();
    this.updateHud();
  }

  toggleAutoCheat(): void {
    this.session.toggleAuto();
    this.updateHud();
  }

  toggleXrayCheat(): void {
    this.session.toggleXray();
    this.applyXray();
    this.updateHud();
  }

  addTimeCheat(): void {
    this.session.addTime();
    this.updateHud();
  }

  emptyTrayCheat(): void {
    this.session.emptyTray();
    this.renderTray();
    this.syncBoard();
    this.updateHud();
  }

  solveOneCheat(): void {
    const move = this.session.solveOne();
    if (move) this.syncBoard();
    this.renderTray();
    this.updateHud();
  }

  popTopCheat(): void {
    if (this.session.popTop()) {
      this.syncBoard();
      this.updateHud();
    }
  }

  skipLevelCheat(): void {
    this.resetLocal();
    this.session.skipLevel();
    this.rebuild();
  }

  /* -------------------------------- rendering ------------------------------- */

  private rebuild(): void {
    this.buildBoard();
    this.layout();
    this.updateHud();
  }

  private buildBoard(): void {
    this.stopHint();
    this.panelNodes.clear();
    this.boardRoot?.removeAll(true);
    if (!this.boardRoot) return;
    this.tweens.killAll();

    const sorted = this.session.panels
      .map((panel, pi) => ({ panel, pi }))
      .sort((a, b) => a.panel.z - b.panel.z);

    for (const { panel, pi } of sorted) {
      const shape = this.add.graphics();
      this.drawPanelShape(shape, panel);
      const container = this.add.container(0, 0, [shape]);
      this.boardRoot.add(container);
      const screws: ScrewNode[] = [];
      panel.screws.forEach((screw, si) => {
        screws.push(this.createScrewNode(container, pi, si, screw.x, screw.y, screw.c, screw.tight));
      });
      this.panelNodes.set(pi, { container, shape, screws, faded: false });
    }
    this.applyXray();
  }

  private createScrewNode(
    parent: Phaser.GameObjects.Container,
    pi: number,
    si: number,
    x: number,
    y: number,
    color: keyof typeof SCREW_HEX,
    tight: boolean,
  ): ScrewNode {
    const fill = hexColor(SCREW_HEX[color], 0x94a3b8);
    const children: Phaser.GameObjects.GameObject[] = [];

    if (tight) {
      const ring = this.add.graphics();
      this.drawDashedCircle(ring, 12, 0x0f172a, 0.55);
      children.push(ring);
    }

    const head = this.add.circle(0, 0, 9, fill).setStrokeStyle(1.5, 0x0f172a, 0.35);
    const cross = this.add.graphics();
    this.drawCross(cross, 5);
    const hit = this.add.zone(0, 0, 34, 34).setInteractive({ useHandCursor: true });
    hit.on("pointerdown", () => this.humanPick(pi, si));
    children.push(head, cross, hit);

    const container = this.add.container(x, y, children);
    parent.add(container);
    return { container, cross, hit, si, outPlayed: false, looseShown: false };
  }

  private drawPanelShape(graphics: Phaser.GameObjects.Graphics, panel: LevelPanel): void {
    const fill = hexColor(panel.color, 0x818cf8);
    graphics.fillStyle(fill, 0.92);
    graphics.lineStyle(1.5, 0xffffff, 0.35);

    if (panel.shape === "ellipse") {
      graphics.fillEllipse(panel.x + panel.w / 2, panel.y + panel.h / 2, panel.w, panel.h);
      graphics.strokeEllipse(panel.x + panel.w / 2, panel.y + panel.h / 2, panel.w, panel.h);
      return;
    }
    const points = shapePoints(panel);
    if (points) {
      const geom = points.map(([x, y]) => new Phaser.Math.Vector2(x, y));
      graphics.fillPoints(geom, true);
      graphics.strokePoints(geom, true);
      return;
    }
    graphics.fillRoundedRect(panel.x, panel.y, panel.w, panel.h, 10);
    graphics.strokeRoundedRect(panel.x, panel.y, panel.w, panel.h, 10);
  }

  private drawCross(graphics: Phaser.GameObjects.Graphics, half: number): void {
    graphics.lineStyle(2.2, 0x0f172a, 1);
    graphics.beginPath();
    graphics.moveTo(-half, 0);
    graphics.lineTo(half, 0);
    graphics.moveTo(0, -half);
    graphics.lineTo(0, half);
    graphics.strokePath();
  }

  private drawDashedCircle(
    graphics: Phaser.GameObjects.Graphics,
    radius: number,
    color: number,
    alpha: number,
  ): void {
    graphics.lineStyle(1.4, color, alpha);
    const segments = 18;
    for (let i = 0; i < segments; i += 2) {
      const start = (i / segments) * Math.PI * 2;
      const end = ((i + 1) / segments) * Math.PI * 2;
      graphics.beginPath();
      graphics.arc(0, 0, radius, start, end);
      graphics.strokePath();
    }
  }

  private layout(): void {
    if (!this.boardRoot) return;
    const { width, height } = this.scale;
    const availableH = Math.max(120, height - PAD_SPACE - TRAY_HEIGHT - MESSAGE_SPACE - 16);
    const scale = Math.max(0.35, Math.min((width - 24) / BOARD_W, availableH / BOARD_H));
    this.boardScale = scale;
    const boardW = BOARD_W * scale;
    const boardH = BOARD_H * scale;
    this.boardLeft = (width - boardW) / 2;
    this.boardTop = Math.max(10, (height - PAD_SPACE - TRAY_HEIGHT - MESSAGE_SPACE - boardH) / 2);

    this.boardRoot?.setPosition(this.boardLeft, this.boardTop).setScale(scale);

    const trayY = this.boardTop + boardH + 14;
    this.trayRoot?.setPosition(0, trayY);
    const slotW = Math.min(84, (width - 48) / 3 - 8);
    const gap = 10;
    const totalW = slotW * 3 + gap * 2;
    const startX = width / 2 - totalW / 2;
    this.slotLayout = [0, 1, 2].map((i) => ({ x: startX + i * (slotW + gap), y: 0, w: slotW, h: 40 }));
    this.messageText?.setPosition(width / 2, trayY + 48);
    this.messageText?.setWordWrapWidth(Math.max(240, width - 32));

    this.renderTray();
    this.updateSelection();
  }

  private renderTray(): void {
    if (!this.trayRoot) return;
    this.trayRoot.removeAll(true);
    this.slotLayout.forEach((rect, index) => {
      const slot = this.session.slots[index];
      const box = this.add.graphics();
      const slotStroke = slot ? (slot.n >= 2 ? WARNING : EDGE) : 0x475569;
      const trayFull = isStuck(this.session.boardState);
      box.fillStyle(PANEL_BG, 1);
      box.fillRoundedRect(rect.x, rect.y, rect.w, rect.h, 10);
      box.lineStyle(1.5, trayFull ? DANGER : slotStroke, slot ? 1 : 0.6);
      box.strokeRoundedRect(rect.x, rect.y, rect.w, rect.h, 10);
      this.trayRoot?.add(box);
      if (!slot) return;
      const color = hexColor(SCREW_HEX[slot.c], 0x94a3b8);
      const dotGap = 16;
      const startX = rect.x + rect.w / 2 - ((slot.n - 1) * dotGap) / 2;
      for (let k = 0; k < slot.n; k += 1) {
        const dot = this.add
          .circle(startX + k * dotGap, rect.y + rect.h / 2, 7, color)
          .setStrokeStyle(1.5, 0x0f172a, 0.35);
        this.trayRoot?.add(dot);
      }
    });
  }

  private syncBoard(): void {
    const state = this.session.boardState;
    for (const [pi, node] of this.panelNodes) {
      const panel = state.panels[pi];
      if (!panel) continue;
      if (!panel.alive && !node.faded) {
        node.faded = true;
        this.tweens.add({
          targets: node.container,
          alpha: 0,
          duration: 300,
          delay: 140,
          onComplete: () => node.container.setVisible(false),
        });
      }
      node.screws.forEach((screwNode) => {
        const screw = panel.screws[screwNode.si];
        if (!screw) return;
        if (screw.out && !screwNode.outPlayed) {
          screwNode.outPlayed = true;
          this.tweens.add({
            targets: screwNode.container,
            angle: 540,
            scale: 0.15,
            alpha: 0,
            duration: 380,
            ease: "Cubic.easeIn",
            onComplete: () => screwNode.container.setVisible(false),
          });
        }
        if (!screw.out && screw.loose && !screwNode.looseShown) {
          screwNode.looseShown = true;
          this.tweens.add({ targets: screwNode.cross, angle: 45, duration: 180 });
        }
        const input = screwNode.hit.input;
        const canAct =
          this.session.phase === "playing" && (!this.session.versus || this.session.turn === 0);
        if (input) input.enabled = canAct && isAccessible(state, pi, screwNode.si);
      });
    }
    this.applyXray();
    this.updateSelection();
  }

  private applyXray(): void {
    for (const node of this.panelNodes.values()) {
      node.shape.setAlpha(this.session.xray ? 0.42 : 1);
    }
  }

  private updateSelection(): void {
    const ring = this.selectRing;
    if (!ring) return;
    ring.clear();
    ring.setPosition(0, 0);
    if (this.session.phase !== "playing") return;

    const accessible = this.orderedAccessible();
    if (this.selected && !accessible.some((a) => a.pi === this.selected?.pi && a.si === this.selected?.si)) {
      this.selected = null;
    }
    if (!this.selected) {
      const first = accessible[0];
      if (first) this.selected = { pi: first.pi, si: first.si };
    }
    if (!this.selected) return;
    const screw = this.session.boardState.panels[this.selected.pi]?.screws[this.selected.si];
    if (!screw) return;
    ring.setPosition(this.boardLeft + screw.x * this.boardScale, this.boardTop + screw.y * this.boardScale);
    this.drawDashedCircle(ring, Math.max(10, 14 * this.boardScale), ACCENT, 0.9);
  }

  private orderedAccessible(): AccessibleScrew[] {
    const state = this.session.boardState;
    return accessibleScrews(state).sort((a, b) => {
      const pa = state.panels[a.pi];
      const pb = state.panels[b.pi];
      return (pb?.z ?? 0) - (pa?.z ?? 0) || a.screw.y - b.screw.y || a.screw.x - b.screw.x;
    });
  }

  /* ---------------------------------- input --------------------------------- */

  private bindInput(): void {
    const keyboard = this.input.keyboard;
    keyboard?.on("keydown-LEFT", () => this.cycleSelection(-1));
    keyboard?.on("keydown-UP", () => this.cycleSelection(-1));
    keyboard?.on("keydown-RIGHT", () => this.cycleSelection(1));
    keyboard?.on("keydown-DOWN", () => this.cycleSelection(1));
    keyboard?.on("keydown-ENTER", (event: KeyboardEvent) => {
      if (this.isUiTarget(event)) return;
      this.pickSelected();
    });
    keyboard?.on("keydown-SPACE", (event: KeyboardEvent) => {
      if (this.isUiTarget(event)) return;
      event.preventDefault();
      this.pickSelected();
    });
    keyboard?.on("keydown", (event: KeyboardEvent) => {
      if (!/^[1-9]$/.test(event.key) || !this.guardInput()) return;
      const accessible = this.orderedAccessible();
      const target = accessible[Number(event.key) - 1];
      if (target) this.humanPick(target.pi, target.si);
    });
    keyboard?.on("keydown-N", () => this.showHint());
    keyboard?.on("keydown-R", () => {
      if (!this.shell.isPaused() && (!this.shell.isDialogOpen() || this.shell.isDialogOpen("result"))) {
        this.restartLevel();
      }
    });
    keyboard?.on("keydown-H", () => this.toggleHelp());
    keyboard?.on("keydown-C", () => this.toggleCheats());
    keyboard?.addCapture("UP,DOWN,LEFT,RIGHT,SPACE");

    this.input.on(
      "wheel",
      (_pointer: Phaser.Input.Pointer, _over: Phaser.GameObjects.GameObject[], _dx: number, dy: number) => {
        if (!this.guardInput() || this.session.phase !== "playing") return;
        this.cycleSelection(dy > 0 ? 1 : -1);
      },
    );
  }

  private isUiTarget(event: KeyboardEvent): boolean {
    const target = event.target;
    if (!(target instanceof HTMLElement)) return false;
    if (target.closest("input, textarea, select, [contenteditable]")) return true;
    return target.tagName === "BUTTON" && (event.key === "Enter" || event.key === " ");
  }

  private guardInput(): boolean {
    return !this.shell.isPaused() && !this.shell.isDialogOpen();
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

  private cycleSelection(direction: number): void {
    if (!this.guardInput() || this.session.phase !== "playing") return;
    const accessible = this.orderedAccessible();
    if (!accessible.length) return;
    let index = accessible.findIndex(
      (a) => this.selected && a.pi === this.selected.pi && a.si === this.selected.si,
    );
    index = (index + direction + accessible.length) % accessible.length;
    const target = accessible[index];
    if (!target) return;
    this.selected = { pi: target.pi, si: target.si };
    this.updateSelection();
  }

  private pickSelected(): void {
    if (!this.guardInput() || this.session.phase !== "playing") return;
    if (this.session.versus && this.session.turn !== 0) return;
    const accessible = this.orderedAccessible();
    if (!this.selected) {
      const first = accessible[0];
      if (first) this.selected = { pi: first.pi, si: first.si };
    }
    if (!this.selected) return;
    this.humanPick(this.selected.pi, this.selected.si);
  }

  private humanPick(pi: number, si: number): void {
    if (!this.guardInput() || this.session.phase !== "playing") return;
    if (this.session.versus && this.session.turn !== 0) return;
    this.performPick(pi, si);
  }

  private performPick(pi: number, si: number): void {
    this.stopHint();
    const result = this.session.pick(pi, si);
    if (!result.ok) {
      this.shakeScrew(pi, si);
      this.updateHud();
      return;
    }
    this.selected = { pi, si };
    this.syncBoard();
    this.renderTray();
    if (result.cleared) this.popTray();
    this.updateHud();
  }

  private shakeScrew(pi: number, si: number): void {
    const node = this.panelNodes.get(pi)?.screws[si];
    if (!node) return;
    this.tweens.killTweensOf(node.container);
    const baseX = node.container.x;
    this.tweens.add({
      targets: node.container,
      x: baseX + 4,
      duration: 50,
      yoyo: true,
      repeat: 2,
      onComplete: () => node.container.setX(baseX),
    });
  }

  private popTray(): void {
    if (!this.trayRoot) return;
    this.tweens.killTweensOf(this.trayRoot);
    this.trayRoot.setScale(1);
    this.tweens.add({
      targets: this.trayRoot,
      scale: 1.06,
      duration: 110,
      yoyo: true,
      onComplete: () => this.trayRoot?.setScale(1),
    });
  }

  /* --------------------------------- hints --------------------------------- */

  private showHint(): void {
    if (!this.guardInput() || this.session.phase !== "playing") return;
    if (this.session.versus && this.session.turn !== 0) return;
    const move = this.session.hint();
    if (!move) return;
    this.selected = move;
    this.updateSelection();
    this.updateHud();

    this.stopHint();
    const node = this.panelNodes.get(move.pi)?.screws[move.si];
    if (!node) return;
    this.hintNode = node;
    this.hintTween = this.tweens.add({
      targets: node.container,
      scale: 1.35,
      duration: 220,
      yoyo: true,
      repeat: 3,
      onComplete: () => {
        node.container.setScale(1);
        this.hintTween = null;
        this.hintNode = null;
      },
    });
  }

  private stopHint(): void {
    this.hintTween?.stop();
    this.hintTween = null;
    this.hintNode?.container.setScale(1);
    this.hintNode = null;
  }

  /* ------------------------------- HUD / menus ------------------------------ */

  private updateHud(): void {
    const session = this.session;
    this.shell.setChip("level", session.levelLabel);
    this.shell.setChip("time", formatClock(session.timeLeft));
    this.shell.setChip("status", session.statusText);
    this.shell.setChip("hints", String(session.hintsLeft));
    this.shell.setChip(
      "score",
      session.versus ? `${session.scores[0]} : ${session.scores[1]}` : String(session.score),
    );
    this.shell.setChip("best", session.bestLevel > 0 ? String(session.bestLevel) : "\u2014");
    this.messageText?.setText(session.message);
  }

  private handleWin(result: WinResult): void {
    this.stopHint();
    this.updateHud();
    const level = result.level;
    this.time?.delayedCall(420, () => {
      if (this.session.phase !== "between" || this.session.levelIndex !== level) return;
      const title = result.cheated
        ? "Level cleared (cheat)"
        : result.best
          ? "New best!"
          : level >= CAMPAIGN_LEVELS
            ? "Campaign complete!"
            : "Level clear!";
      const scoreLine = result.versus
        ? `You ${result.scores[0]} - ${result.scores[1]} Bot`
        : `Score ${result.score}`;
      const suffix = result.cheated ? " Cheat run: best score not saved." : "";
      this.shell.showDialog("result", {
        title,
        body: `Level ${level} - ${scoreLine} - ${result.hintsUsed} hint(s) used.${suffix}`,
        actions: [
          { label: "Replay", onClick: () => this.restartLevel() },
          { label: "Next level", variant: "primary", onClick: () => this.nextLevel() },
        ],
      });
    });
  }

  private handleLose(result: LoseResult): void {
    this.stopHint();
    this.updateHud();
    const level = result.level;
    this.time?.delayedCall(420, () => {
      if (this.session.phase !== "over" || this.session.levelIndex !== level) return;
      this.shell.showDialog("result", {
        title: result.reason === "stuck" ? "Stuck!" : "Time's up",
        body:
          result.reason === "stuck"
            ? `The tray is full and only fresh colours are reachable on level ${level}.`
            : `The clock ran out on level ${level} with ${this.session.alivePanels} panel(s) still screwed down.`,
        actions: [
          { label: "Retry level", variant: "primary", onClick: () => this.restartLevel() },
          { label: "Change mode", onClick: () => this.openMenu() },
        ],
      });
    });
  }

  private resetLocal(): void {
    this.selected = null;
    this.botDelay = 0;
    this.autoDelay = 0;
    this.stopHint();
  }
}
