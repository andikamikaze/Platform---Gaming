/*
 * Phaser view for Hole.io. Rules, bots and campaign state live in
 * logic.ts/session.ts; this file draws the arena with a camera that follows
 * the player's hole and turns keyboard, pointer and touch-pad input into
 * session actions.
 */
import Phaser from "phaser";
import { h } from "../../app/dom";
import { tokenColor } from "../../assets/tokens";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import { levelLabel } from "./levels";
import { type CityObject, SEAT_COLORS, VIEW_H, VIEW_W, WORLD_H, WORLD_W, clamp } from "./logic";
import { type CheatKey, HoleIoSession, type HoleIoResult, formatTime } from "./session";

const BACKGROUND = tokenColor("color-bg", "dark") ?? 0x0b1220;
const ARENA = 0xfbfbfd;
const GRID = 0xeef0f4;
const ARENA_BORDER = 0xe6e8ee;
const HOLE_FILL = 0x0a0a12;
const MINI_BG = 0xffffff;
const MINI_EDGE = 0xe6e8ee;
const MINI_VIEW = 0x94a3b8;

const SEAT_FILL: readonly number[] = [0x6366f1, 0xef4444, 0xf59e0b, 0x10b981];

type Direction = "up" | "down" | "left" | "right";

const KEY_DIRS: Record<string, Direction | undefined> = {
  ArrowUp: "up",
  ArrowDown: "down",
  ArrowLeft: "left",
  ArrowRight: "right",
  KeyW: "up",
  KeyS: "down",
  KeyA: "left",
  KeyD: "right",
};

interface MinimapRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface HoleIoSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

export class HoleIoScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: HoleIoSceneHooks;
  private readonly session: HoleIoSession;

  private bgLayer: Phaser.GameObjects.Graphics | null = null;
  private cityLayer: Phaser.GameObjects.Graphics | null = null;
  private holeLayer: Phaser.GameObjects.Graphics | null = null;
  private markerLayer: Phaser.GameObjects.Graphics | null = null;
  private minimap: Phaser.GameObjects.Graphics | null = null;
  private youLabel: Phaser.GameObjects.Text | null = null;
  private captionText: Phaser.GameObjects.Text | null = null;
  private toastText: Phaser.GameObjects.Text | null = null;
  private uiCamera: Phaser.Cameras.Scene2D.Camera | null = null;

  private readonly held = new Set<Direction>();
  private dragging = false;
  private camReady = false;
  private drawnTaken = -1;
  private minimapRect: MinimapRect = { x: 0, y: 0, w: 120, h: 75 };
  private toastTween: Phaser.Tweens.Tween | null = null;
  private resultTimer: Phaser.Time.TimerEvent | null = null;
  private active = true;

  constructor(shell: GameShell, hooks: HoleIoSceneHooks) {
    super("hole-io");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new HoleIoSession({
      onHud: () => this.updateHud(),
      onResult: (result) => this.handleResult(result),
      onWave: (wave, bonusMs) => {
        this.rebuildCity();
        this.showToast(`City cleared! Wave ${wave} \u00b7 +${Math.round(bonusMs / 1000)}s`);
      },
      onToast: (message) => this.showToast(message),
    });
  }

  create(): void {
    this.active = true;
    this.cameras.main.setBackgroundColor(BACKGROUND);

    this.bgLayer = this.add.graphics().setDepth(0);
    this.cityLayer = this.add.graphics().setDepth(5);
    this.holeLayer = this.add.graphics().setDepth(10);
    this.markerLayer = this.add.graphics().setDepth(11);

    this.minimap = this.add.graphics().setDepth(50).setScrollFactor(0);
    this.captionText = this.add
      .text(0, 0, "", {
        fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
        fontSize: "11px",
        color: "#cbd5e1",
        backgroundColor: "#0f172a",
        padding: { x: 8, y: 4 },
      })
      .setDepth(51)
      .setScrollFactor(0);
    this.toastText = this.add
      .text(0, 0, "", {
        fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
        fontSize: "13px",
        fontStyle: "bold",
        color: "#f8fafc",
        backgroundColor: "#0f172a",
        padding: { x: 10, y: 6 },
      })
      .setOrigin(0.5, 0)
      .setDepth(52)
      .setScrollFactor(0)
      .setAlpha(0);
    this.youLabel = this.add
      .text(0, 0, "YOU", {
        fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
        fontSize: "11px",
        fontStyle: "bold",
        color: SEAT_COLORS[0] ?? "#6366f1",
      })
      .setOrigin(0.5, 1)
      .setDepth(12);

    this.bindInput();
    this.mountUiCamera();
    this.layout();
    this.drawWorld();
    this.rebuildCity();
    this.renderHoles();

    this.scale.on("resize", this.layout, this);
    this.events.once("shutdown", this.shutdown, this);
    this.updateHud();
  }

  update(_time: number, delta: number): void {
    if (!this.active) return;
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;

    const dt = Math.min(0.05, delta / 1000);
    this.pollMovement();
    this.session.update(dt);

    const g = this.session.game;
    if (g) {
      const takenCount = g.taken.reduce((sum, value) => sum + value, 0);
      if (takenCount !== this.drawnTaken) this.rebuildCity();
    }
    this.renderHoles();
    this.renderMarker();
    this.drawMinimap();
    this.followCamera(dt);
  }

  /* ------------------------------ public actions ----------------------------- */

  get levelIndex(): number {
    return this.session.levelIndex;
  }

  restartLevel(): void {
    this.shell.hideDialog("result");
    this.session.restart();
    this.resetView();
  }

  nextLevel(): void {
    this.shell.hideDialog("result");
    this.session.next();
    this.resetView();
  }

  previousLevel(): void {
    if (!this.session.canNavigate(this.session.levelIndex - 1)) return;
    this.shell.hideDialog("result");
    this.session.previous();
    this.resetView();
  }

  setPaused(paused: boolean): void {
    this.session.setFrozen(paused);
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  cheatEnabled(key: CheatKey): boolean {
    return this.session.cheatEnabled(key);
  }

  toggleCheat(key: CheatKey): boolean {
    const on = this.session.toggleCheat(key);
    this.updateHud();
    return on;
  }

  disableCheats(): void {
    this.session.disableCheats();
    this.updateHud();
  }

  cheatPoints(): void {
    this.session.addPoints();
    this.updateHud();
  }

  private resetView(): void {
    this.resultTimer?.remove(false);
    this.resultTimer = null;
    this.drawnTaken = -1;
    this.held.clear();
    this.dragging = false;
    this.camReady = false;
    this.layout();
    this.drawWorld();
    this.rebuildCity();
    this.renderHoles();
    this.updateHud();
  }

  /* --------------------------------- input ---------------------------------- */

  private bindInput(): void {
    this.input.keyboard?.on("keydown", this.handleKeyDown, this);
    this.input.keyboard?.on("keyup", this.handleKeyUp, this);
    this.input.on("pointerdown", this.handlePointerDown, this);
    this.input.on("pointermove", this.handlePointerMove, this);
    this.input.on("pointerup", this.handlePointerUp, this);
    this.input.on("pointerupoutside", this.handlePointerUp, this);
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
      else if ((event.code === "Enter" || event.code === "KeyR") && this.shell.isDialogOpen("result")) {
        event.preventDefault();
        const won = this.session.lastResult?.won ?? false;
        if (event.code === "Enter" && won) this.nextLevel();
        else this.restartLevel();
      }
      return;
    }

    const dir = KEY_DIRS[event.code];
    if (dir) {
      this.held.add(dir);
      event.preventDefault();
      return;
    }

    switch (event.code) {
      case "KeyR":
        this.restartLevel();
        event.preventDefault();
        break;
      case "KeyH":
        this.toggleHelp();
        break;
      case "KeyC":
        this.toggleCheats();
        break;
      case "BracketLeft":
        this.previousLevel();
        break;
      case "BracketRight":
        this.nextLevel();
        break;
      case "Enter":
        if (this.session.phase === "over") {
          event.preventDefault();
          if (this.session.lastResult?.won) this.nextLevel();
          else this.restartLevel();
        }
        break;
      default:
        break;
    }
  }

  private handleKeyUp(event: KeyboardEvent): void {
    const dir = KEY_DIRS[event.code];
    if (dir) this.held.delete(dir);
  }

  private pollMovement(): void {
    const dx =
      (this.held.has("right") ? 1 : 0) -
      (this.held.has("left") ? 1 : 0) +
      (this.shell.isControlDown(0, "right") ? 1 : 0) -
      (this.shell.isControlDown(0, "left") ? 1 : 0);
    const dy =
      (this.held.has("down") ? 1 : 0) -
      (this.held.has("up") ? 1 : 0) +
      (this.shell.isControlDown(0, "down") ? 1 : 0) -
      (this.shell.isControlDown(0, "up") ? 1 : 0);
    this.session.setDirection(clamp(dx, -1, 1), clamp(dy, -1, 1));
  }

  private handlePointerDown(pointer: Phaser.Input.Pointer): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    if (this.session.phase !== "playing") return;
    if (pointer.button > 0) return;
    this.dragging = true;
    this.sendTarget(pointer);
  }

  private handlePointerMove(pointer: Phaser.Input.Pointer): void {
    if (!this.dragging) return;
    this.sendTarget(pointer);
  }

  private handlePointerUp(): void {
    if (!this.dragging) return;
    this.dragging = false;
    this.session.clearTarget();
  }

  private sendTarget(pointer: Phaser.Input.Pointer): void {
    const world = this.cameras.main.getWorldPoint(pointer.x, pointer.y);
    this.session.setTarget(world.x, world.y);
  }

  private toggleHelp(): void {
    if (this.shell.isDialogOpen("help")) {
      this.shell.hideDialog("help");
      return;
    }
    if (this.shell.isDialogOpen()) this.hideDialogs();
    this.hooks.onHelp();
  }

  private toggleCheats(): void {
    if (this.shell.isDialogOpen("cheats")) {
      this.shell.hideDialog("cheats");
      return;
    }
    if (this.shell.isDialogOpen()) this.hideDialogs();
    this.hooks.onCheats();
  }

  private hideDialogs(): void {
    for (const name of ["help", "cheats", "result"]) this.shell.hideDialog(name);
  }

  /* --------------------------------- layout --------------------------------- */

  private layout(): void {
    const { width, height } = this.scale;
    const cam = this.cameras.main;
    const zoom = clamp(Math.min(width / VIEW_W, height / VIEW_H), 0.35, 2);
    cam.setZoom(zoom);

    const g = this.session.game;
    this.uiCamera?.setSize(width, height);

    const worldW = g?.worldW ?? WORLD_W;
    const worldH = g?.worldH ?? WORLD_H;
    const mmW = clamp(width * 0.22, 96, 190);
    const mmH = mmW * (worldH / worldW);
    this.minimapRect = { x: width - mmW - 12, y: height - mmH - 12, w: mmW, h: mmH };

    this.captionText?.setPosition(12, height - 22);
    this.toastText?.setPosition(width / 2, 26);
    this.camReady = false;
  }

  private followCamera(dt: number): void {
    const g = this.session.game;
    const me = g?.holes[0];
    const cam = this.cameras.main;
    if (!g || !me) return;

    const viewW = cam.width / cam.zoom;
    const viewH = cam.height / cam.zoom;
    const left = clamp(me.x - viewW / 2, 0, Math.max(0, g.worldW - viewW));
    const top = clamp(me.y - viewH / 2, 0, Math.max(0, g.worldH - viewH));
    const targetX = left - (cam.width - viewW) / 2;
    const targetY = top - (cam.height - viewH) / 2;
    const k = this.camReady ? 1 - Math.exp(-dt * 7) : 1;
    cam.scrollX += (targetX - cam.scrollX) * k;
    cam.scrollY += (targetY - cam.scrollY) * k;
    this.camReady = true;
  }

  /* -------------------------------- rendering -------------------------------- */

  private drawWorld(): void {
    const g = this.session.game;
    const layer = this.bgLayer;
    if (!g || !layer) return;
    layer.clear();
    layer.fillStyle(ARENA, 1);
    layer.fillRect(0, 0, g.worldW, g.worldH);
    layer.lineStyle(1, GRID, 1);
    for (let x = 0; x <= g.worldW; x += 80) layer.lineBetween(x, 0, x, g.worldH);
    for (let y = 0; y <= g.worldH; y += 80) layer.lineBetween(0, y, g.worldW, y);
    layer.lineStyle(2, ARENA_BORDER, 1);
    layer.strokeRect(1, 1, g.worldW - 2, g.worldH - 2);
  }

  private rebuildCity(): void {
    const g = this.session.game;
    const layer = this.cityLayer;
    if (!g || !layer) return;
    layer.clear();
    let drawn = 0;
    for (let i = 0; i < g.objs.length; i += 1) {
      if (g.taken[i]) continue;
      const obj = g.objs[i];
      if (obj) {
        this.drawObject(layer, obj);
        drawn += 1;
      }
    }
    this.drawnTaken = g.taken.length - drawn;
  }

  private drawObject(layer: Phaser.GameObjects.Graphics, obj: CityObject): void {
    switch (obj.type) {
      case "hydrant":
        layer.fillStyle(0xef4444, 1);
        layer.fillRoundedRect(obj.x - 5, obj.y - 8, 10, 14, 2);
        layer.fillCircle(obj.x, obj.y - 9, 2.5);
        break;
      case "person":
        layer.fillStyle(0xfbbf24, 1);
        layer.fillCircle(obj.x, obj.y - 6, 3);
        layer.fillStyle(0x38bdf8, 1);
        layer.fillRoundedRect(obj.x - 2.5, obj.y - 3, 5, 9, 2.5);
        break;
      case "tree":
        layer.fillStyle(0x92400e, 1);
        layer.fillRect(obj.x - 2, obj.y, 4, 9);
        layer.fillStyle(0x22c55e, 1);
        layer.fillCircle(obj.x, obj.y - 5, 10);
        layer.fillStyle(0x16a34a, 1);
        layer.fillCircle(obj.x - 5, obj.y - 1, 7);
        layer.fillCircle(obj.x + 5, obj.y - 1, 7);
        break;
      case "car":
        layer.fillStyle(0xf472b6, 1);
        layer.fillRoundedRect(obj.x - 17, obj.y - 7, 34, 12, 4);
        layer.fillStyle(0xf9a8d4, 1);
        layer.fillRoundedRect(obj.x - 9, obj.y - 12, 18, 8, 3);
        layer.fillStyle(0x1f2937, 1);
        layer.fillCircle(obj.x - 9, obj.y + 6, 4);
        layer.fillCircle(obj.x + 9, obj.y + 6, 4);
        break;
      case "bus":
        layer.fillStyle(0xfacc15, 1);
        layer.fillRoundedRect(obj.x - 26, obj.y - 12, 52, 20, 4);
        layer.fillStyle(0xfef9c3, 1);
        for (let k = -21; k <= 5; k += 13) layer.fillRoundedRect(obj.x + k, obj.y - 8, 10, 8, 1.5);
        layer.fillStyle(0x1f2937, 1);
        layer.fillCircle(obj.x - 15, obj.y + 10, 4.5);
        layer.fillCircle(obj.x + 15, obj.y + 10, 4.5);
        break;
      case "house":
      default:
        layer.fillStyle(0xf8fafc, 1);
        layer.fillRect(obj.x - 24, obj.y - 6, 48, 26);
        layer.fillStyle(0xef4444, 1);
        layer.fillTriangle(obj.x - 28, obj.y - 6, obj.x, obj.y - 26, obj.x + 28, obj.y - 6);
        layer.fillStyle(0x60a5fa, 1);
        layer.fillRect(obj.x - 14, obj.y, 9, 14);
        layer.fillRect(obj.x + 5, obj.y, 9, 14);
        break;
    }
  }

  private renderHoles(): void {
    const g = this.session.game;
    const layer = this.holeLayer;
    if (!g || !layer) return;
    layer.clear();
    const frozenPhase = g.phase === "play" && g.headStart.ms > 0;
    for (let i = 0; i < g.holes.length; i += 1) {
      const hole = g.holes[i];
      if (!hole) continue;
      const frozen = frozenPhase && i !== g.headStart.first;
      layer.fillStyle(0x0f172a, 0.1);
      layer.fillCircle(hole.x, hole.y, hole.r * 1.16);
      layer.fillStyle(HOLE_FILL, 1);
      layer.fillCircle(hole.x, hole.y, hole.r);
      layer.lineStyle(i === 0 ? 4 : 2.5, SEAT_FILL[i] ?? 0x6366f1, frozen ? 0.55 : 1);
      layer.strokeCircle(hole.x, hole.y, hole.r);
      if (frozen) {
        layer.fillStyle(0xffffff, 0.85);
        layer.fillRect(hole.x - 5, hole.y - 7, 3.6, 14);
        layer.fillRect(hole.x + 1.4, hole.y - 7, 3.6, 14);
      }
    }
    const me = g.holes[0];
    if (this.youLabel && me) {
      const frozen = frozenPhase && g.headStart.first !== 0;
      this.youLabel.setVisible(!frozen).setPosition(me.x, me.y - me.r - 9);
    }
  }

  private renderMarker(): void {
    const layer = this.markerLayer;
    if (!layer) return;
    layer.clear();
    const target = this.session.targetPoint;
    const phase = this.session.phase;
    if (!target || phase !== "playing") return;
    const color = SEAT_FILL[0] ?? 0x6366f1;
    layer.lineStyle(1.5, color, 0.75);
    layer.strokeCircle(target.x, target.y, 7);
    layer.fillStyle(color, 0.75);
    layer.fillCircle(target.x, target.y, 1.6);
  }

  private drawMinimap(): void {
    const g = this.session.game;
    const layer = this.minimap;
    if (!g || !layer) return;
    const { x, y, w, h } = this.minimapRect;
    const sx = w / g.worldW;
    const sy = h / g.worldH;

    layer.clear();
    layer.fillStyle(MINI_BG, 0.88);
    layer.fillRoundedRect(x, y, w, h, 7);
    layer.lineStyle(1, MINI_EDGE, 1);
    layer.strokeRoundedRect(x, y, w, h, 7);

    for (let i = 0; i < g.holes.length; i += 1) {
      const hole = g.holes[i];
      if (!hole) continue;
      layer.fillStyle(SEAT_FILL[i] ?? 0x6366f1, 1);
      layer.fillCircle(x + hole.x * sx, y + hole.y * sy, i === 0 ? 3 : 2.2);
    }

    const view = this.cameras.main.worldView;
    layer.lineStyle(1, MINI_VIEW, 1);
    layer.strokeRect(x + view.x * sx, y + view.y * sy, view.width * sx, view.height * sy);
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
      duration: 400,
      ease: "Power2",
    });
  }

  private mountUiCamera(): void {
    const world: Phaser.GameObjects.GameObject[] = [];
    if (this.bgLayer) world.push(this.bgLayer);
    if (this.cityLayer) world.push(this.cityLayer);
    if (this.holeLayer) world.push(this.holeLayer);
    if (this.markerLayer) world.push(this.markerLayer);
    if (this.youLabel) world.push(this.youLabel);

    const ui: Phaser.GameObjects.GameObject[] = [];
    if (this.minimap) ui.push(this.minimap);
    if (this.captionText) ui.push(this.captionText);
    if (this.toastText) ui.push(this.toastText);

    this.uiCamera = this.cameras.add(0, 0, this.scale.width, this.scale.height);
    this.uiCamera.setScroll(0, 0);
    this.cameras.main.ignore(ui);
    this.uiCamera.ignore(world);
  }

  /* ----------------------------------- HUD ----------------------------------- */

  private updateHud(): void {
    const session = this.session;
    this.shell.setChip("level", levelLabel(session.levelIndex));
    this.shell.setChip("score", String(session.score));
    this.shell.setChip("best", String(session.bestScore));
    this.shell.setChip("rank", `#${session.rank}`);
    this.shell.setChip("size", String(session.size));
    this.shell.setChip("target", String(session.target));
    this.shell.setChip("wave", String(session.wave));
    this.shell.setChip("time", formatTime(session.timeLeft));
    this.captionText?.setText(
      `${levelLabel(session.levelIndex)} \u00b7 ${session.level.name} \u00b7 Goal ${session.target} points`,
    );
  }

  private handleResult(result: HoleIoResult): void {
    this.updateHud();
    this.resultTimer?.remove(false);
    this.resultTimer = this.time.delayedCall(350, () => {
      this.resultTimer = null;
      const actions: DialogAction[] = [];
      if (result.won) {
        actions.push({
          label: result.campaignComplete ? "Start Endless 101" : "Next level",
          variant: "primary",
          onClick: () => this.nextLevel(),
        });
        actions.push({ label: "Replay", onClick: () => this.restartLevel() });
      } else {
        actions.push({ label: "Try again", variant: "primary", onClick: () => this.restartLevel() });
      }

      const lines = [result.reason];
      if (result.cheated) lines.push("Cheat run: best score and level unlocks were not saved.");
      else if (result.best) lines.push("New best score!");
      if (result.campaignComplete) lines.push("Campaign complete! Endless levels 101+ are next.");

      this.shell.showDialog("result", {
        title: result.title,
        body: h("div", {}, ...lines.map((line) => h("p", { text: line }))),
        actions,
      });
    });
  }

  private shutdown(): void {
    if (!this.active) return;
    this.active = false;
    this.held.clear();
    this.scale.off("resize", this.layout, this);
    this.input.keyboard?.off("keydown", this.handleKeyDown, this);
    this.input.keyboard?.off("keyup", this.handleKeyUp, this);
    this.input.off("pointerdown", this.handlePointerDown, this);
    this.input.off("pointermove", this.handlePointerMove, this);
    this.input.off("pointerup", this.handlePointerUp, this);
    this.input.off("pointerupoutside", this.handlePointerUp, this);
    this.toastTween?.stop();
    this.toastTween = null;
    this.resultTimer?.remove(false);
    this.resultTimer = null;
  }
}
