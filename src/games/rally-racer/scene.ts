/*
 * Phaser view for Rally Racer. Track generation, physics, AI and race state
 * live in logic.ts/session.ts; this file draws the world (track, surfaces,
 * skid marks, cars, ghost) and the in-arena overlays (countdown, pace notes,
 * wrong-way and flash messages), and turns keyboard, pointer and pad input
 * into rally controls.
 */
import Phaser from "phaser";
import { h } from "../../app/dom";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import {
  SAMPLE_SPACING,
  SURFACES,
  TRACK_WIDTH,
  type RallyCar,
  type RallyCheatKey,
  type RallyInput,
  type RallyTrack,
  clamp,
  formatTime,
  ghostAt,
  pointAt,
  wrapAngle,
} from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { MODE_LIST, RallySession, type RallyResult } from "./session";

const BACKGROUND = 0x0f1218;
const TRACK_EDGE = 0x9aa5ae;
const TRACK_WHITE = 0xffffff;
const START_DARK = 0x111827;
const GHOST_FILL = "#475569";
const TEXT_INK = "#f5f7fa";

const HUD_INTERVAL_MS = 100;
const RESULT_DELAY_MS = 650;

export interface RallyRacerSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

interface CarNode {
  container: Phaser.GameObjects.Container;
  damage: Phaser.GameObjects.Rectangle;
  flame: Phaser.GameObjects.Rectangle;
}

interface PointerState {
  down: boolean;
  right: boolean;
  x: number;
  y: number;
}

const DRIVING_KEYS = new Set([
  "ArrowUp",
  "ArrowDown",
  "ArrowLeft",
  "ArrowRight",
  "KeyW",
  "KeyA",
  "KeyS",
  "KeyD",
  "Space",
  "ShiftLeft",
  "ShiftRight",
]);

export class RallyRacerScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: RallyRacerSceneHooks;
  private readonly session: RallySession;

  private trackGraphics: Phaser.GameObjects.Graphics | null = null;
  private marksGraphics: Phaser.GameObjects.Graphics | null = null;
  private carLayer: Phaser.GameObjects.Container | null = null;
  private ghostContainer: Phaser.GameObjects.Container | null = null;
  private followTarget: Phaser.GameObjects.Zone | null = null;
  private uiCamera: Phaser.Cameras.Scene2D.Camera | null = null;
  private notesText: Phaser.GameObjects.Text | null = null;
  private wrongText: Phaser.GameObjects.Text | null = null;
  private flashText: Phaser.GameObjects.Text | null = null;
  private countText: Phaser.GameObjects.Text | null = null;

  private readonly carNodes = new Map<RallyCar, CarNode>();
  private trackKey = "";
  private marksVersion = -1;
  private padVisible = false;
  private hudAccumulator = 0;
  private readonly keys = new Set<string>();
  private pointer: PointerState = { down: false, right: false, x: 0, y: 0 };
  private resultPending: RallyResult | null = null;
  private resultScheduled = false;
  private resultTimer: Phaser.Time.TimerEvent | null = null;

  constructor(shell: GameShell, hooks: RallyRacerSceneHooks) {
    super("rally-racer");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new RallySession({
      onHud: () => this.updateHud(),
      onResult: (result) => this.handleResult(result),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(BACKGROUND);
    this.trackGraphics = this.add.graphics();
    this.marksGraphics = this.add.graphics();
    this.ghostContainer = this.add.container(0, 0).setAlpha(0.38).setVisible(false);
    const ghostBody = this.add.graphics();
    this.drawCarBody(ghostBody, GHOST_FILL, false);
    this.ghostContainer.add(ghostBody);
    this.carLayer = this.add.container(0, 0);
    this.followTarget = this.add.zone(0, 0, 1, 1);

    this.notesText = this.makeText(0, 0, "", {
      fontFamily: "monospace",
      fontSize: "15px",
      fontStyle: "bold",
      color: TEXT_INK,
      align: "center",
      backgroundColor: "rgba(2,6,23,0.78)",
      padding: { x: 10, y: 6 },
    }).setOrigin(0.5, 0);
    this.wrongText = this.makeText(0, 0, "Wrong way", {
      fontFamily: "system-ui, sans-serif",
      fontSize: "20px",
      fontStyle: "bold",
      color: "#ffffff",
      backgroundColor: "#ef4444",
      padding: { x: 12, y: 6 },
    })
      .setOrigin(0.5)
      .setVisible(false);
    this.flashText = this.makeText(0, 0, "", {
      fontFamily: "monospace",
      fontSize: "14px",
      fontStyle: "bold",
      color: "#ffffff",
      backgroundColor: "rgba(17,24,39,0.85)",
      padding: { x: 10, y: 5 },
    })
      .setOrigin(0.5)
      .setVisible(false);
    this.countText = this.makeText(0, 0, "", {
      fontFamily: "monospace",
      fontSize: "86px",
      fontStyle: "bold",
      color: TEXT_INK,
      stroke: "#0b0d10",
      strokeThickness: 8,
    })
      .setOrigin(0.5)
      .setVisible(false);

    this.uiCamera = this.cameras.add(0, 0, this.scale.width, this.scale.height);
    this.uiCamera.setZoom(1);
    this.uiCamera.setScroll(0, 0);
    this.cameras.main.ignore([
      this.notesText,
      this.wrongText,
      this.flashText,
      this.countText,
    ]);
    this.uiCamera.ignore([this.trackGraphics, this.marksGraphics, this.ghostContainer]);

    this.padVisible = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
    this.shell.setPadsVisible(this.padVisible);

    this.layout();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.updateHud();

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.input.keyboard?.off("keydown", this.handleKeyDown, this);
      this.input.keyboard?.off("keyup", this.handleKeyUp, this);
      this.input.off("pointerdown", this.handlePointerDown, this);
      this.input.off("pointermove", this.handlePointerMove, this);
      this.input.off("pointerup", this.handlePointerUp, this);
      this.input.off("pointerupoutside", this.handlePointerUp, this);
      window.removeEventListener("blur", this.handleBlur);
      this.cancelResult();
    });
  }

  update(_time: number, delta: number): void {
    this.pollPad();
    if (!this.frozen()) {
      this.session.setControls(this.readControls());
      this.session.advance(Math.min(100, delta));
    }
    this.render();
    this.hudAccumulator += delta;
    if (this.hudAccumulator >= HUD_INTERVAL_MS) {
      this.hudAccumulator = 0;
      this.updateHud();
    }
  }

  /* ------------------------------- public API ------------------------------ */

  setPaused(paused: boolean): void {
    if (paused) {
      this.clearInput();
      this.scene.pause();
    } else {
      this.scene.resume();
    }
  }

  restartLevel(): void {
    this.closeDialogs();
    this.cancelResult();
    this.shell.setPaused(false);
    this.session.restart();
    this.resetView();
  }

  nextLevel(): void {
    this.closeDialogs();
    this.cancelResult();
    this.shell.setPaused(false);
    this.session.next();
    this.resetView();
  }

  goLevel(delta: number): void {
    const target = this.session.levelIndex + delta;
    if (!this.session.canNavigate(target)) return;
    this.closeDialogs();
    this.cancelResult();
    this.session.goTo(target);
    this.resetView();
  }

  cheatEnabled(key: RallyCheatKey): boolean {
    return this.session.cheatEnabled(key);
  }

  toggleCheat(key: RallyCheatKey): boolean {
    const on = this.session.toggleCheat(key);
    this.updateHud();
    return on;
  }

  cheatAction(action: "repair" | "nitro" | "checkpoint"): void {
    this.session.cheatAction(action);
    this.updateHud();
  }

  openLevels(): void {
    if (this.shell.isDialogOpen("levels")) {
      this.shell.hideDialog("levels");
      return;
    }
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.shell.hideDialog("modes");
    const session = this.session;
    const level = session.level;
    const body = h(
      "div",
      {},
      h("p", { text: `Stage ${session.levelIndex}${session.endless ? " (endless)" : ""} \u00b7 ${level.name}` }),
      h("p", {
        text: `${level.surface} surface \u00b7 ${session.laps} lap \u00b7 ${level.rivals} rivals \u00b7 skill ${level.skill.toFixed(2)}`,
      }),
      h("p", { text: `Mode: ${session.modeInfo.label}` }),
      h("p", { text: `Par (bot): ${formatTime(session.par)} \u00b7 Target: ${session.targetLabel}` }),
      h("p", {
        text: session.bestForMode === null ? "Best: \u2013" : `Best: ${formatTime(session.bestForMode)}`,
      }),
      h("p", { text: `Highest unlocked stage: ${session.unlocked}` }),
    );
    const actions: DialogAction[] = [
      {
        label: "\u25c0 Previous",
        close: false,
        onClick: () => {
          if (session.levelIndex > 1) session.previous();
          this.resetView();
          this.openLevels();
        },
      },
      {
        label: "Next \u25b6",
        close: false,
        onClick: () => {
          if (session.canNavigate(session.levelIndex + 1)) session.next();
          this.resetView();
          this.openLevels();
        },
      },
      { label: "Start stage", variant: "primary", onClick: () => this.restartLevel() },
      { label: "Modes", close: false, onClick: () => { this.shell.hideDialog("levels"); this.openModes(); } },
    ];
    this.shell.showDialog("levels", { title: "Levels", body, actions, wide: true });
  }

  openModes(): void {
    if (this.shell.isPaused()) return;
    if (this.shell.isDialogOpen("modes")) {
      this.shell.hideDialog("modes");
      return;
    }
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.shell.hideDialog("levels");
    const grid = h("div", { class: "shell-cheats" });
    for (const mode of MODE_LIST) {
      const active = this.session.mode === mode.id;
      const button = h(
        "button",
        { class: "shell-button", type: "button" },
        `${mode.label}${active ? " \u00b7 active" : ""}`,
      );
      button.addEventListener("click", () => {
        this.shell.hideDialog("modes");
        this.session.setMode(mode.id);
        this.resetView();
      });
      grid.append(button);
    }
    this.shell.showDialog("modes", {
      title: "Mode",
      body: h(
        "div",
        {},
        h("p", {
          class: "shell-cheat-note",
          text: "Campaign clears stages and unlocks the next one. Trial, rally and daily save best times and ghosts but do not advance the campaign.",
        }),
        ...MODE_LIST.map((mode) => h("p", { text: `${mode.label}: ${mode.description}` })),
        grid,
      ),
      wide: true,
    });
  }

  /* ------------------------------- lifecycle ------------------------------- */

  private frozen(): boolean {
    return this.shell.isPaused() || this.shell.isDialogOpen();
  }

  private resetView(): void {
    this.trackKey = "";
    this.marksVersion = -1;
    this.updateHud();
  }

  private makeText(
    x: number,
    y: number,
    text: string,
    style: Phaser.Types.GameObjects.Text.TextStyle,
  ): Phaser.GameObjects.Text {
    return this.add.text(x, y, text, style);
  }

  /* --------------------------------- input --------------------------------- */

  private bindInput(): void {
    this.input.keyboard?.on("keydown", this.handleKeyDown, this);
    this.input.keyboard?.on("keyup", this.handleKeyUp, this);
    this.input.on("pointerdown", this.handlePointerDown, this);
    this.input.on("pointermove", this.handlePointerMove, this);
    this.input.on("pointerup", this.handlePointerUp, this);
    this.input.on("pointerupoutside", this.handlePointerUp, this);
    this.input.mouse?.disableContextMenu();
    window.addEventListener("blur", this.handleBlur);
  }

  private readonly handleBlur = (): void => {
    this.clearInput();
  };

  private clearInput(): void {
    this.keys.clear();
    this.pointer = { down: false, right: false, x: this.pointer.x, y: this.pointer.y };
  }

  private handleKeyDown(event: KeyboardEvent): void {
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;

    if (DRIVING_KEYS.has(event.code)) {
      if (this.frozen()) return;
      this.keys.add(event.code);
      if (event.code.startsWith("Arrow") || event.code === "Space") event.preventDefault();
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
      case "KeyM":
        event.preventDefault();
        this.openModes();
        break;
      case "KeyL":
        event.preventDefault();
        this.openLevels();
        break;
      case "KeyB":
        event.preventDefault();
        this.togglePad();
        break;
      case "KeyR":
        event.preventDefault();
        this.restartLevel();
        break;
      case "BracketLeft":
        event.preventDefault();
        this.goLevel(-1);
        break;
      case "BracketRight":
        event.preventDefault();
        this.goLevel(1);
        break;
      default:
        break;
    }
  }

  private handleKeyUp(event: KeyboardEvent): void {
    this.keys.delete(event.code);
  }

  private handlePointerDown(pointer: Phaser.Input.Pointer): void {
    if (this.frozen()) return;
    if (pointer.rightButtonDown()) this.pointer.right = true;
    else this.pointer.down = true;
    this.pointer.x = pointer.x;
    this.pointer.y = pointer.y;
  }

  private handlePointerMove(pointer: Phaser.Input.Pointer): void {
    this.pointer.x = pointer.x;
    this.pointer.y = pointer.y;
  }

  private handlePointerUp(): void {
    this.pointer.down = false;
    this.pointer.right = false;
  }

  private togglePad(): void {
    this.padVisible = !this.padVisible;
    this.shell.setPadsVisible(this.padVisible);
    this.layout();
  }

  private pollPad(): void {
    if (this.frozen()) {
      this.shell.consumePress(0, "mode");
      return;
    }
    if (this.shell.consumePress(0, "mode")) this.openModes();
  }

  private readControls(): RallyInput {
    const left =
      this.keys.has("ArrowLeft") || this.keys.has("KeyA") || this.shell.isControlDown(0, "left");
    const right =
      this.keys.has("ArrowRight") || this.keys.has("KeyD") || this.shell.isControlDown(0, "right");
    let steer = (right ? 1 : 0) - (left ? 1 : 0);

    const player = this.session.player;
    if (steer === 0 && this.pointer.down && player) {
      const world = this.cameras.main.getWorldPoint(this.pointer.x, this.pointer.y);
      const delta = wrapAngle(Math.atan2(world.y - player.y, world.x - player.x) - player.a);
      steer = Math.abs(delta) < 0.05 ? 0 : clamp(delta * 2.5, -1, 1);
    }

    return {
      steer,
      gas:
        this.keys.has("ArrowUp") ||
        this.keys.has("KeyW") ||
        this.shell.isControlDown(0, "up") ||
        this.pointer.down,
      brake:
        this.keys.has("ArrowDown") ||
        this.keys.has("KeyS") ||
        this.shell.isControlDown(0, "down") ||
        this.pointer.right,
      nitro:
        this.keys.has("ShiftLeft") ||
        this.keys.has("ShiftRight") ||
        this.shell.isControlDown(0, "nitro"),
      hand: this.keys.has("Space") || this.shell.isControlDown(0, "drift"),
    };
  }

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
    this.shell.hideDialog("help");
    this.hooks.onCheats();
  }

  private closeDialogs(): void {
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.shell.hideDialog("levels");
    this.shell.hideDialog("modes");
    this.shell.hideDialog("result");
  }

  /* --------------------------------- layout -------------------------------- */

  private layout(): void {
    const { width, height } = this.scale;
    const padReserve = this.padVisible ? Math.min(150, height * 0.22) : 0;
    const usableHeight = Math.max(180, height - padReserve);
    const zoom = clamp(Math.min(width / 1200, usableHeight / 800), 0.35, 1.8);
    this.cameras.main.setZoom(zoom);
    this.uiCamera?.setSize(width, height);
    this.notesText?.setPosition(width / 2, 14);
    this.wrongText?.setPosition(width / 2, usableHeight * 0.4);
    this.flashText?.setPosition(width / 2, usableHeight - 42);
    this.countText?.setPosition(width / 2, usableHeight / 2);
  }

  private followPlayer(): void {
    const camera = this.cameras.main;
    const track = this.session.track;
    const [minX, minY, maxX, maxY] = track.bounds;
    camera.setBounds(minX - 800, minY - 800, maxX - minX + 1600, maxY - minY + 1600);
    camera.setBackgroundColor(Phaser.Display.Color.HexStringToColor(track.bg).color);
    if (this.followTarget) camera.startFollow(this.followTarget, true, 0.12, 0.12);
  }

  /* -------------------------------- rendering ------------------------------- */

  private render(): void {
    const session = this.session;
    const key = `${session.version}`;
    if (key !== this.trackKey) {
      this.trackKey = key;
      this.drawTrack(session.track);
      this.buildCarNodes();
      this.marksVersion = -1;
      this.followPlayer();
    }
    this.followTarget?.setPosition(session.player.x, session.player.y);
    this.updateCars();
    this.updateGhost();
    this.updateMarks();
    this.updateOverlayTexts();
  }

  private drawTrack(track: RallyTrack): void {
    const g = this.trackGraphics;
    if (!g) return;
    g.clear();
    const runColor = Phaser.Display.Color.HexStringToColor(track.run).color;
    const trace = (): void => {
      const first = track.pts[0];
      if (!first) return;
      g.beginPath();
      g.moveTo(first[0], first[1]);
      for (let i = 1; i < track.N; i += 1) {
        const point = track.pts[i];
        if (point) g.lineTo(point[0], point[1]);
      }
      g.closePath();
    };

    trace();
    g.lineStyle(TRACK_WIDTH + 104, TRACK_EDGE, 1);
    g.strokePath();
    trace();
    g.lineStyle(TRACK_WIDTH + 100, runColor, 1);
    g.strokePath();
    trace();
    g.lineStyle(TRACK_WIDTH + 6, TRACK_WHITE, 0.8);
    g.strokePath();

    let i = 0;
    while (i < track.N) {
      const surface = track.surf[i] ?? "asphalt";
      let j = i;
      while (j < track.N && (track.surf[j] ?? "asphalt") === surface) j += 1;
      const first = track.pts[i];
      if (first) {
        g.beginPath();
        g.moveTo(first[0], first[1]);
        for (let k = i + 1; k <= j; k += 1) {
          const point = track.pts[k % track.N];
          if (point) g.lineTo(point[0], point[1]);
        }
        g.lineStyle(
          TRACK_WIDTH,
          Phaser.Display.Color.HexStringToColor(SURFACES[surface].color).color,
          1,
        );
        g.strokePath();
      }
      i = j;
    }

    g.lineStyle(3, TRACK_WHITE, 0.45);
    const dashCycle = 34 / SAMPLE_SPACING;
    const dashLength = 14 / SAMPLE_SPACING;
    for (let s = 0; s < track.N; s += dashCycle) {
      const a = pointAt(track, s);
      const b = pointAt(track, s + dashLength);
      g.lineBetween(a[0], a[1], b[0], b[1]);
    }

    const start = pointAt(track, 0);
    const angle = track.ang[0] ?? 0;
    const cell = TRACK_WIDTH / 8;
    g.save();
    g.translateCanvas(start[0], start[1]);
    g.rotateCanvas(angle);
    for (let row = 0; row < 8; row += 1) {
      for (let col = 0; col < 2; col += 1) {
        g.fillStyle((row + col) % 2 ? START_DARK : TRACK_WHITE, 1);
        g.fillRect(-10 + col * 10, -TRACK_WIDTH / 2 + row * cell, 10, cell);
      }
    }
    g.restore();
  }

  private buildCarNodes(): void {
    for (const node of this.carNodes.values()) node.container.destroy();
    this.carNodes.clear();
    for (const car of this.session.cars) {
      const container = this.add.container(car.x, car.y);
      const body = this.add.graphics();
      this.drawCarBody(body, car.color, car.human !== null);
      const damage = this.add.rectangle(0, 0, 38, 18, 0x000000, 0);
      const flame = this.add.rectangle(-25, 0, 12, 8, 0xf97316).setVisible(false);
      container.add([body, damage, flame]);
      this.carLayer?.add(container);
      // Camera.ignore only walks existing children, so filter each new node.
      this.uiCamera?.ignore(container);
      this.carNodes.set(car, { container, damage, flame });
    }
  }

  private drawCarBody(g: Phaser.GameObjects.Graphics, color: string, mine: boolean): void {
    const parsed = color.startsWith("#") ? Number.parseInt(color.slice(1), 16) : 0x94a3b8;
    const fill = Number.isFinite(parsed) ? parsed : 0x94a3b8;
    g.fillStyle(0x000000, 0.2);
    g.fillRect(-17, -6, 38, 20);
    g.fillStyle(fill, 1);
    g.fillRect(-19, -9, 38, 18);
    g.fillStyle(0xffffff, 0.88);
    g.fillRect(1, -6, 9, 12);
    g.fillStyle(0x111827, 0.35);
    g.fillRect(-19, -9, 5, 18);
    if (mine) {
      g.lineStyle(2, 0xe8f1ff, 1);
      g.strokeRect(-19, -9, 38, 18);
    }
  }

  private updateCars(): void {
    for (const [car, node] of this.carNodes) {
      node.container.setPosition(car.x, car.y).setRotation(car.a);
      node.damage.setFillStyle(0x000000, (car.dmg / 100) * 0.5);
      node.flame.setVisible(car.nitroOn);
    }
  }

  private updateGhost(): void {
    const container = this.ghostContainer;
    if (!container) return;
    const frames = this.session.ghostFrames;
    const pose = frames && this.session.phase !== "countdown" ? ghostAt(frames, this.session.t) : null;
    if (!pose) {
      container.setVisible(false);
      return;
    }
    container.setVisible(true).setPosition(pose.x, pose.y).setRotation(pose.a);
  }

  private updateMarks(): void {
    if (this.marksVersion === this.session.markVersion) return;
    this.marksVersion = this.session.markVersion;
    const g = this.marksGraphics;
    if (!g) return;
    g.clear();
    g.fillStyle(0x000000, 0.22);
    for (const mark of this.session.marks) {
      if (mark) g.fillRect(mark[0] - 2, mark[1] - 2, 4, 4);
    }
  }

  private updateOverlayTexts(): void {
    const session = this.session;
    const count = this.countText;
    if (count) {
      if (session.phase === "countdown") {
        count
          .setVisible(true)
          .setAlpha(1)
          .setText(session.countdown > 3 ? "Ready" : String(Math.ceil(session.countdown)))
          .setColor(TEXT_INK);
      } else if (session.phase === "race" && session.t < 0.8) {
        count.setVisible(true).setText("GO").setColor("#4ade80").setAlpha(1 - session.t / 0.8);
      } else {
        count.setVisible(false);
      }
    }

    const notes = this.notesText;
    if (notes) {
      if (!session.notes || session.phase === "countdown") {
        notes.setVisible(false);
      } else {
        const car = session.player;
        const N = session.track.N;
        const upcoming = session.track.notes
          .map((note) => ({ note, d: (((note.i - car.idx) % N) + N) % N }))
          .filter((entry) => entry.d < 30 && entry.d > 1)
          .sort((a, b) => a.d - b.d)
          .slice(0, 2);
        if (upcoming.length === 0) {
          notes.setVisible(false);
        } else {
          notes
            .setVisible(true)
            .setText(
              upcoming
                .map((entry) => `${entry.note.txt}  ${Math.round((entry.d * SAMPLE_SPACING) / 2)}m`)
                .join("\n"),
            );
        }
      }
    }

    this.wrongText?.setVisible(session.phase === "race" && session.player.wrong);
    const flash = session.player.flash;
    const visible = flash && session.t < flash.u ? flash : null;
    this.flashText?.setVisible(Boolean(visible)).setText(visible?.t ?? "");
  }

  /* ---------------------------------- HUD ----------------------------------- */

  private updateHud(): void {
    const session = this.session;
    const car = session.player;
    this.shell.setChip(
      "level",
      session.endless ? `E${session.levelIndex - CAMPAIGN_LEVELS}` : `${session.levelIndex}/${CAMPAIGN_LEVELS}`,
    );
    this.shell.setChip("mode", session.modeInfo.short);
    this.shell.setChip(
      "time",
      formatTime(session.phase === "countdown" ? 0 : car.finished ? car.finishTime : session.t),
    );
    const best = session.bestForMode;
    this.shell.setChip("best", best === null ? "--:--.--" : formatTime(best));
    this.shell.setChip("pos", `P${session.position}/${Math.max(1, session.cars.length)}`);
    this.shell.setChip("spd", String(Math.round(Math.hypot(car.vx, car.vy) * 0.5)));
    this.shell.setChip("surf", SURFACES[car.sid].name);
    this.shell.setChip("nitro", `${Math.round(car.nitro)}%`);
    this.shell.setChip("target", session.targetLabel);
    this.shell.setChip("dmg", `${Math.round(car.dmg)}%`);
    this.shell.setChip("status", this.statusText());
  }

  private statusText(): string {
    const session = this.session;
    if (session.phase === "done") return "Finished";
    if (session.phase === "countdown") return "Ready";
    if (this.shell.isPaused()) return "Paused";
    return session.notes ? "Racing \u00b7 notes" : "Racing";
  }

  /* --------------------------------- results -------------------------------- */

  private handleResult(result: RallyResult): void {
    this.updateHud();
    this.resultPending = result;
    if (this.resultScheduled) return;
    this.resultScheduled = true;
    this.resultTimer = this.time.delayedCall(RESULT_DELAY_MS, () => {
      this.resultTimer = null;
      this.resultScheduled = false;
      const pending = this.resultPending;
      this.resultPending = null;
      if (pending) this.showResult(pending);
    });
  }

  private showResult(result: RallyResult): void {
    const lines: string[] = [];
    if (result.mode === "campaign") {
      lines.push(`Stage ${result.level}${result.endless ? " \u00b7 Endless" : ""} \u00b7 ${result.name}`);
      lines.push(
        `Time ${formatTime(result.time)} \u00b7 target ${formatTime(result.targetTime)} \u00b7 par ${formatTime(result.par)}`,
      );
      if (result.cleared) {
        lines.push(
          result.campaignComplete
            ? "Campaign complete - endless 101+ unlocked."
            : `Stage ${result.level + 1} unlocked.`,
        );
      } else {
        lines.push("Target not reached - retry the stage to unlock the next one.");
      }
    } else {
      lines.push(`${result.name} \u00b7 ${result.mode === "daily" ? "Daily challenge" : result.mode === "trial" ? "Time trial" : "Rally stage"}`);
      lines.push(`Time ${formatTime(result.time)} \u00b7 par ${formatTime(result.par)}`);
      if (result.mode === "daily" && result.dailyBest !== null) {
        lines.push(`Daily best: ${formatTime(result.dailyBest)}`);
      }
    }
    if (result.finished) lines.push(`Finished P${result.position} of ${result.fieldSize}.`);
    if (result.damage > 0) lines.push(`Damage ${Math.round(result.damage)}%.`);
    if (result.best) lines.push("New best time!");
    if (result.cheated) lines.push("Cheat used - records and progress were not saved.");

    const actions: DialogAction[] = [{ label: "Replay", onClick: () => this.restartLevel() }];
    if (result.mode === "campaign" && result.cleared) {
      actions.push({
        label: result.level >= CAMPAIGN_LEVELS ? "Endless 101" : "Next stage",
        variant: "primary",
        onClick: () => this.nextLevel(),
      });
    } else {
      actions.push({ label: "Try again", variant: "primary", onClick: () => this.restartLevel() });
    }
    actions.push({ label: "Levels", onClick: () => this.openLevels() });

    const title =
      result.mode === "campaign"
        ? result.cleared
          ? "Stage clear"
          : "Target missed"
        : result.finished
          ? "Run complete"
          : "Run over";
    this.shell.showDialog("result", {
      title,
      wide: true,
      body: h("div", {}, ...lines.map((line) => h("p", { text: line }))),
      actions,
    });
  }

  private cancelResult(): void {
    this.resultTimer?.remove(false);
    this.resultTimer = null;
    this.resultScheduled = false;
    this.resultPending = null;
  }
}
