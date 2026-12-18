/*
 * Phaser view for Rally Racer. Track generation, physics, AI and race state
 * live in logic.ts/session.ts; this file draws the world (dithered track,
 * surfaces, skid marks, pixel cars, ghost) and the in-arena overlays
 * (countdown, pace notes, wrong-way and flash messages), and turns keyboard,
 * pointer and pad input into rally controls.
 */
import Phaser from "phaser";
import { h } from "../../app/dom";
import {
  DITHER,
  MIX,
  VGA,
  bevelRect,
  cartridge,
  ditherPolygon,
  fillPolygon,
  hardShadow,
  hex,
  patternTexture,
  pixelLine,
  pixelRect,
  pixelTextStyle,
  snapToPalette,
  stampSprite,
  wellRect,
} from "../../engine/pixel";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import {
  SAMPLE_SPACING,
  SURFACES,
  TRACK_WIDTH,
  type RallyCar,
  type RallyCheatKey,
  type RallyInput,
  type RallyTheme,
  type RallyTrack,
  type SurfaceId,
  clamp,
  formatTime,
  ghostAt,
  hashString,
  mulberry32,
  pointAt,
  wrapAngle,
} from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { MODE_LIST, RallySession, type RallyResult } from "./session";

const C = cartridge("rally-racer");

/* ------------------------------- VGA roles ------------------------------- */

/** Field around the circuit, dithered in the background tile. */
const FIELD = VGA.green;
const FIELD_DEEP = MIX.deepGreen;
const FIELD_SNOW = VGA.white;
const FIELD_SNOW_DEEP = MIX.silverLight;
/** Dirt verge between the track edge and the field. */
const VERGE = MIX.brown;
const VERGE_DEEP = MIX.deepOlive;

/** Field base + dither step per scenery theme. */
const THEME_FIELDS: Record<RallyTheme, readonly [number, number]> = {
  fields: [FIELD, FIELD_DEEP],
  forest: [MIX.deepGreen, VGA.black],
  highway: [MIX.inkMuted, MIX.deepGray],
  mountain: [VGA.gray, MIX.inkMuted],
  desert: [MIX.brownLight, MIX.brown],
  village: [VGA.green, MIX.deepGreen],
};

/** Base + texture step per surface, all snapped onto the VGA set. */
const SURFACE_PAIRS: Record<SurfaceId, readonly [number, number]> = {
  asphalt: [MIX.inkMuted, VGA.gray],
  gravel: [VGA.gray, VGA.silver],
  dirt: [MIX.brown, MIX.brownLight],
  mud: [MIX.brown, MIX.deepOlive],
  snow: [VGA.white, MIX.silverLight],
  grass: [VGA.green, MIX.deepGreen],
};

/** Darker VGA partner for a car body colour, used as the sprite shade. */
const SHADES: Readonly<Record<number, number>> = {
  [VGA.red]: VGA.maroon,
  [VGA.maroon]: MIX.deepMaroon,
  [VGA.green]: MIX.deepGreen,
  [VGA.lime]: VGA.green,
  [VGA.purple]: MIX.deepPurple,
  [VGA.magenta]: VGA.purple,
  [VGA.yellow]: VGA.olive,
  [VGA.olive]: MIX.deepOlive,
  [VGA.cyan]: VGA.teal,
  [VGA.teal]: MIX.deepTeal,
  [VGA.blue]: VGA.navy,
  [VGA.navy]: MIX.deepNavy,
  [VGA.gray]: MIX.inkMuted,
  [VGA.silver]: VGA.gray,
  [VGA.white]: VGA.silver,
};

function shadeOf(color: number): number {
  return SHADES[color] ?? MIX.inkMuted;
}

/* -------------------------------- scenery -------------------------------- */

type DecorKind = "bush" | "pine" | "sign" | "rock" | "cactus" | "house";

/** How many roadside props to scatter outside the verge per theme. */
const THEME_DECOR: Record<RallyTheme, { kind: DecorKind; count: number }> = {
  fields: { kind: "bush", count: 16 },
  forest: { kind: "pine", count: 110 },
  highway: { kind: "sign", count: 22 },
  mountain: { kind: "rock", count: 64 },
  desert: { kind: "cactus", count: 44 },
  village: { kind: "house", count: 30 },
};

function drawDecor(g: Phaser.GameObjects.Graphics, kind: DecorKind, x: number, y: number, roll: number): void {
  switch (kind) {
    case "pine": {
      const tall = roll < 0.5 ? 0 : 3;
      pixelRect(g, x - 1, y - 2, 3, 8 + tall, MIX.brown);
      pixelRect(g, x - 6, y - 5 - tall, 13, 3, VGA.green);
      pixelRect(g, x - 4, y - 9 - tall, 9, 4, MIX.deepGreen);
      pixelRect(g, x - 2, y - 13 - tall, 5, 5, VGA.green);
      pixelRect(g, x - 1, y - 13 - tall, 2, 2, VGA.lime);
      break;
    }
    case "bush": {
      pixelRect(g, x - 3, y - 2, 7, 4, MIX.deepGreen);
      pixelRect(g, x - 2, y - 4, 4, 3, VGA.green);
      pixelRect(g, x - 1, y - 4, 2, 1, VGA.lime);
      break;
    }
    case "rock": {
      pixelRect(g, x - 5, y - 3, 11, 6, VGA.gray);
      pixelRect(g, x - 4, y - 5, 7, 3, VGA.silver);
      pixelRect(g, x - 3, y - 5, 3, 2, VGA.white);
      pixelRect(g, x + 2, y + 1, 3, 2, MIX.inkMuted);
      break;
    }
    case "cactus": {
      pixelRect(g, x - 1, y - 8, 3, 12, VGA.green);
      pixelRect(g, x - 5, y - 5, 3, 3, VGA.green);
      pixelRect(g, x - 5, y - 8, 2, 5, VGA.green);
      pixelRect(g, x + 3, y - 3, 3, 3, VGA.green);
      pixelRect(g, x + 4, y - 6, 2, 5, VGA.green);
      pixelRect(g, x, y - 8, 1, 3, VGA.lime);
      break;
    }
    case "house": {
      const roof = roll < 0.5 ? VGA.maroon : VGA.red;
      pixelRect(g, x - 8, y - 2, 17, 9, VGA.white);
      pixelRect(g, x - 8, y - 2, 17, 2, VGA.silver);
      pixelRect(g, x - 9, y - 5, 19, 4, roof);
      pixelRect(g, x - 5, y + 2, 4, 5, MIX.brown);
      pixelRect(g, x + 3, y + 1, 4, 4, VGA.yellow);
      pixelRect(g, x + 4, y + 2, 2, 2, VGA.olive);
      break;
    }
    case "sign": {
      pixelRect(g, x - 1, y - 2, 3, 12, VGA.silver);
      pixelRect(g, x - 9, y - 10, 19, 10, VGA.green);
      pixelRect(g, x - 8, y - 9, 17, 8, MIX.deepGreen);
      pixelRect(g, x - 6, y - 7, 10, 2, VGA.white);
      pixelRect(g, x - 6, y - 4, 7, 2, VGA.white);
      pixelRect(g, x + 6, y - 6, 2, 2, VGA.lime);
      break;
    }
  }
}

/** Scatters theme props in the field, never on the track or its verge. */
function scatterDecor(track: RallyTrack, g: Phaser.GameObjects.Graphics): void {
  const spec = THEME_DECOR[track.theme] ?? THEME_DECOR.fields;
  const random = mulberry32(hashString(`${track.seed}|${track.style}|${track.theme}|scenery`));
  const [minX, minY, maxX, maxY] = track.bounds;
  const width = Math.max(SAMPLE_SPACING, maxX - minX);
  const height = Math.max(SAMPLE_SPACING, maxY - minY);
  const clearance = TRACK_WIDTH / 2 + 72;
  const clearance2 = clearance * clearance;
  let placed = 0;
  for (let tries = 0; tries < spec.count * 40 && placed < spec.count; tries += 1) {
    const x = minX + random() * width;
    const y = minY + random() * height;
    let nearest = Infinity;
    for (let i = 0; i < track.N; i += 2) {
      const p = track.pts[i];
      if (!p) continue;
      const dx = p[0] - x;
      const dy = p[1] - y;
      const d2 = dx * dx + dy * dy;
      if (d2 < nearest) nearest = d2;
      if (nearest < clearance2) break;
    }
    if (nearest < clearance2) continue;
    drawDecor(g, spec.kind, Math.round(x), Math.round(y), random());
    placed += 1;
  }
}

/* -------------------------------- sprites -------------------------------- */

/** 20x11 top-down rally car pointing right; stamped at 2x in world units. */
const CAR_ROWS = [
  ".....KWWWWWWWWK.....",
  "....KRRRRRRRRRRK....",
  "...KRRRRRRRRRRRRK...",
  "..KKRRSSSSSSSSRRKK..",
  ".KTTKRSSSSSSSSRKTTK.",
  ".KTTKRSSSSSSSSRKTTK.",
  "..KKRRSSSSSSSSRRKK..",
  "...KRRRRRRRRRRRRK...",
  "....KRRRRRRRRRRK....",
  ".....KrrrrrrrrK.....",
  "......KKKKKKKK......",
] as const;

/** Nitro flame trailing off the rear of the car. */
const FLAME_ROWS = [
  "..O..",
  ".OOY.",
  "OOYYY",
  ".OOY.",
  "..O..",
] as const;

const GHOST_FILL = hex(VGA.gray);

const HUD_INTERVAL_MS = 100;
const RESULT_DELAY_MS = 650;

export interface RallyRacerSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

interface CarNode {
  container: Phaser.GameObjects.Container;
  damage: Phaser.GameObjects.Graphics;
  flame: Phaser.GameObjects.Graphics;
  dmgBucket: number;
}

interface PointerState {
  down: boolean;
  right: boolean;
  x: number;
  y: number;
}

interface WellBox {
  x: number;
  y: number;
  w: number;
  h: number;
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

  private fieldSprite: Phaser.GameObjects.TileSprite | null = null;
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

  private hudG: Phaser.GameObjects.Graphics | null = null;
  private hudSpeedText: Phaser.GameObjects.Text | null = null;
  private hudTimeText: Phaser.GameObjects.Text | null = null;
  private hudLapText: Phaser.GameObjects.Text | null = null;
  private hudNitroText: Phaser.GameObjects.Text | null = null;
  private hudBox: WellBox = { x: 0, y: 0, w: 0, h: 0 };
  private hudWells: WellBox[] = [];
  private hudNitro = 100;
  private hudDamage = 0;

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
  private countTween: Phaser.Tweens.Tween | null = null;
  private lastCount = "";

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
    this.cameras.main.setBackgroundColor(FIELD);
    this.fieldSprite = this.add
      .tileSprite(0, 0, 8, 8, patternKey(this, "fields", false))
      .setOrigin(0, 0);
    this.trackGraphics = this.add.graphics();
    this.marksGraphics = this.add.graphics();
    this.ghostContainer = this.add.container(0, 0).setAlpha(0.45).setVisible(false);
    const ghostBody = this.add.graphics();
    this.drawCarBody(ghostBody, GHOST_FILL, false);
    this.ghostContainer.add(ghostBody);
    this.carLayer = this.add.container(0, 0);
    this.followTarget = this.add.zone(0, 0, 1, 1);

    this.notesText = this.add
      .text(0, 0, "", {
        ...pixelTextStyle(14, hex(VGA.white), { bold: true }),
        align: "center",
        backgroundColor: hex(VGA.navy),
        padding: { x: 10, y: 6 },
      })
      .setOrigin(0.5, 0);
    this.wrongText = this.add
      .text(0, 0, "\u25c0 WRONG WAY", {
        ...pixelTextStyle(16, hex(VGA.white), { bold: true }),
        backgroundColor: hex(VGA.maroon),
        padding: { x: 12, y: 6 },
      })
      .setOrigin(0.5)
      .setVisible(false);
    this.flashText = this.add
      .text(0, 0, "", {
        ...pixelTextStyle(14, hex(VGA.black), { bold: true }),
        backgroundColor: hex(VGA.yellow),
        padding: { x: 10, y: 5 },
      })
      .setOrigin(0.5)
      .setVisible(false);
    this.countText = this.add
      .text(0, 0, "", {
        ...pixelTextStyle(32, hex(VGA.white), { family: "display", bold: true }),
        align: "center",
        backgroundColor: hex(VGA.navy),
        padding: { x: 14, y: 2 },
      })
      .setOrigin(0.5)
      .setVisible(false);

    this.hudG = this.add.graphics();
    this.hudSpeedText = this.add
      .text(0, 0, "SPD\n0", { ...pixelTextStyle(14, hex(VGA.lime), { bold: true }), align: "center", lineSpacing: -4 })
      .setOrigin(0.5);
    this.hudTimeText = this.add
      .text(0, 0, "TIME\n0:00.00", { ...pixelTextStyle(14, hex(VGA.white), { bold: true }), align: "center", lineSpacing: -4 })
      .setOrigin(0.5);
    this.hudLapText = this.add
      .text(0, 0, "LAP\n1/1", { ...pixelTextStyle(14, hex(VGA.yellow), { bold: true }), align: "center", lineSpacing: -4 })
      .setOrigin(0.5);
    this.hudNitroText = this.add
      .text(0, 0, "N2O", pixelTextStyle(12, hex(VGA.silver), { bold: true }))
      .setOrigin(0.5, 0);

    this.uiCamera = this.cameras.add(0, 0, this.scale.width, this.scale.height);
    this.uiCamera.setZoom(1);
    this.uiCamera.setScroll(0, 0);
    this.cameras.main.ignore([
      this.notesText,
      this.wrongText,
      this.flashText,
      this.countText,
      this.hudG,
      this.hudSpeedText,
      this.hudTimeText,
      this.hudLapText,
      this.hudNitroText,
    ]);
    this.uiCamera.ignore([this.fieldSprite, this.trackGraphics, this.marksGraphics, this.ghostContainer]);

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

  /** Pause menu: wipes progress and starts the campaign over at level 1. */
  newGame(): void {
    this.closeDialogs();
    this.cancelResult();
    this.shell.setPaused(false);
    this.session.newGame();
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

  /** Loads an arbitrary stage for practice; progress is never saved. */
  loadLevel(index: number): void {
    this.closeDialogs();
    this.cancelResult();
    this.shell.setPaused(false);
    this.session.cheatLoad(index);
    this.resetView();
  }

  /** Level block for the shared cheat menu. */
  cheatLevels(): CheatLevelNav {
    const session = this.session;
    return {
      level: session.levelIndex,
      hint: `Stages 1-${CAMPAIGN_LEVELS} campaign, 101+ endless. Jumps are practice runs.`,
      select: (level) => this.loadLevel(level),
      next: () => this.loadLevel(session.levelIndex + 1),
      prev: () => this.loadLevel(session.levelIndex - 1),
    };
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
        text: `${level.surface} surface \u00b7 ${level.style ?? "circuit"} layout \u00b7 ${level.theme ?? "fields"} scenery \u00b7 ${session.laps} lap \u00b7 ${level.rivals} rivals \u00b7 skill ${level.skill.toFixed(2)}`,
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
    this.lastCount = "";
    this.updateHud();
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
    this.flashText?.setPosition(width / 2, usableHeight - 96);
    this.countText?.setPosition(width / 2, usableHeight / 2);
    this.layoutHud(width, usableHeight);
  }

  /** Silver instrument bar with sunken wells for speed, time, lap and nitro. */
  private layoutHud(width: number, usableHeight: number): void {
    const barW = Math.round(Math.min(380, Math.max(180, width - 16)));
    const barH = 44;
    const x = Math.round((width - barW) / 2);
    const y = Math.round(usableHeight - barH - 8);
    this.hudBox = { x, y, w: barW, h: barH };

    const innerX = x + 4;
    const innerY = y + 4;
    const innerW = barW - 8;
    const innerH = barH - 8;
    const gap = 4;
    const wSpeed = Math.round(innerW * 0.22);
    const wTime = Math.round(innerW * 0.34);
    const wLap = Math.round(innerW * 0.16);
    const wNitro = innerW - wSpeed - wTime - wLap - gap * 3;
    this.hudWells = [
      { x: innerX, y: innerY, w: wSpeed, h: innerH },
      { x: innerX + wSpeed + gap, y: innerY, w: wTime, h: innerH },
      { x: innerX + wSpeed + wTime + gap * 2, y: innerY, w: wLap, h: innerH },
      { x: innerX + wSpeed + wTime + wLap + gap * 3, y: innerY, w: wNitro, h: innerH },
    ];
    const [speedWell, timeWell, lapWell, nitroWell] = this.hudWells;
    if (speedWell) this.hudSpeedText?.setPosition(speedWell.x + speedWell.w / 2, speedWell.y + speedWell.h / 2);
    if (timeWell) this.hudTimeText?.setPosition(timeWell.x + timeWell.w / 2, timeWell.y + timeWell.h / 2);
    if (lapWell) this.hudLapText?.setPosition(lapWell.x + lapWell.w / 2, lapWell.y + lapWell.h / 2);
    if (nitroWell) this.hudNitroText?.setPosition(nitroWell.x + nitroWell.w / 2, nitroWell.y + 5);
    this.drawHudFrame();
  }

  private followPlayer(): void {
    const camera = this.cameras.main;
    const track = this.session.track;
    const [minX, minY, maxX, maxY] = track.bounds;
    camera.setBounds(minX - 800, minY - 800, maxX - minX + 1600, maxY - minY + 1600);
    const snowy = this.isSnowy(track);
    const field = snowy ? FIELD_SNOW : (THEME_FIELDS[track.theme] ?? THEME_FIELDS.fields)[0];
    camera.setBackgroundColor(field);
    this.fieldSprite
      ?.setTexture(patternKey(this, track.theme, snowy))
      .setPosition(minX - 800, minY - 800)
      .setSize(maxX - minX + 1600, maxY - minY + 1600);
    if (this.followTarget) camera.startFollow(this.followTarget, true, 0.12, 0.12);
  }

  private isSnowy(track: RallyTrack): boolean {
    return track.surf[Math.floor(track.N / 2)] === "snow";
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
    const N = track.N;
    const half = TRACK_WIDTH / 2;

    const point = (i: number): readonly [number, number] =>
      track.pts[((i % N) + N) % N] ?? [0, 0];
    const normal = (i: number): readonly [number, number] => {
      const a = point(i);
      const b = point(i + 1);
      const dx = b[0] - a[0];
      const dy = b[1] - a[1];
      const len = Math.hypot(dx, dy) || 1;
      return [-dy / len, dx / len];
    };
    const tangent = (i: number): readonly [number, number] => {
      const a = point(i);
      const b = point(i + 1);
      const dx = b[0] - a[0];
      const dy = b[1] - a[1];
      const len = Math.hypot(dx, dy) || 1;
      return [dx / len, dy / len];
    };
    const ring = (from: number, to: number, offset: number): Array<[number, number]> => {
      const out: Array<[number, number]> = [];
      for (let i = from; i <= to; i += 1) {
        const p = point(i);
        const n = normal(i);
        out.push([p[0] + n[0] * offset, p[1] + n[1] * offset]);
      }
      return out;
    };
    const strip = (from: number, to: number, offset: number): Array<[number, number]> => [
      ...ring(from, to, offset),
      ...ring(from, to, -offset).reverse(),
    ];
    const band = (from: number, to: number, outer: number, inner: number): Array<[number, number]> => [
      ...ring(from, to, outer),
      ...ring(from, to, inner).reverse(),
    ];

    /* Dirt verge around the circuit. */
    fillPolygon(g, strip(0, N, half + 64), VERGE);
    ditherPolygon(g, band(0, N, half + 64, half + 32), VERGE_DEEP, {
      rowStep: 6,
      period: 8,
      duty: 3,
    });

    /* Stepped barrier posts along the verge. */
    for (let i = 0; i < N; i += 18) {
      const p = point(i);
      const n = normal(i);
      const x = Math.round(p[0] + n[0] * (half + 54));
      const y = Math.round(p[1] + n[1] * (half + 54));
      const light = Math.floor(i / 18) % 2 === 0;
      pixelRect(g, x - 3, y - 3, 6, 6, VGA.black);
      pixelRect(g, x - 2, y - 2, 4, 4, light ? VGA.white : VGA.red);
    }

    /* Dark outer rim then the white track edge. */
    fillPolygon(g, strip(0, N, half + 8), VGA.black);
    fillPolygon(g, strip(0, N, half + 2), VGA.white);

    /* Surface runs: flat VGA base with a dithered band on both edges. */
    let i = 0;
    while (i < N) {
      const surface = track.surf[i] ?? "asphalt";
      let j = i;
      while (j < N && (track.surf[j] ?? "asphalt") === surface) j += 1;
      const pair = SURFACE_PAIRS[surface] ?? SURFACE_PAIRS.asphalt;
      const [base, alt] = pair;
      fillPolygon(g, strip(i, j, half - 3), base);
      ditherPolygon(g, band(i, j, half - 3, half - 23), alt, { rowStep: 6, period: 8, duty: 4 });
      ditherPolygon(g, band(i, j, -half + 3, -half + 23), alt, { rowStep: 6, period: 8, duty: 4 });
      i = j;
    }

    /* Centre dashes: black under-stroke keeps them readable on every surface. */
    const dashCycle = 34 / SAMPLE_SPACING;
    const dashLength = 14 / SAMPLE_SPACING;
    for (let s = 0; s < N; s += dashCycle) {
      const a = pointAt(track, s);
      const b = pointAt(track, s + dashLength);
      pixelLine(g, a[0], a[1], b[0], b[1], VGA.black, 5);
      pixelLine(g, a[0], a[1], b[0], b[1], VGA.white, 3);
    }

    /* Start/finish checker, rasterised as rotated quads. */
    const cell = TRACK_WIDTH / 8;
    const at = (across: number, along: number): [number, number] => {
      const p = point(0);
      const n = normal(0);
      const t = tangent(0);
      return [p[0] + n[0] * across + t[0] * along, p[1] + n[1] * across + t[1] * along];
    };
    for (let row = 0; row < 8; row += 1) {
      for (let col = 0; col < 2; col += 1) {
        const across0 = -half + row * cell;
        const across1 = across0 + cell;
        const along0 = -8 + col * 8;
        const along1 = along0 + 8;
        fillPolygon(
          g,
          [at(across0, along0), at(across1, along0), at(across1, along1), at(across0, along1)],
          (row + col) % 2 === 0 ? VGA.white : VGA.black,
        );
      }
    }

    /* Checkpoint gates: stepped posts plus a dashed marker line. */
    for (const cp of track.cp) {
      const p = point(cp);
      const n = normal(cp);
      for (const side of [1, -1] as const) {
        const x = Math.round(p[0] + n[0] * side * (half + 10));
        const y = Math.round(p[1] + n[1] * side * (half + 10));
        pixelRect(g, x - 6, y - 6, 12, 12, VGA.black);
        pixelRect(g, x - 4, y - 4, 8, 8, C.reward);
        pixelRect(g, x - 4, y - 4, 4, 4, VGA.white);
      }
      for (let k = -2; k <= 2; k += 1) {
        const x = Math.round(p[0] + n[0] * k * (half / 2.5));
        const y = Math.round(p[1] + n[1] * k * (half / 2.5));
        pixelRect(g, x - 2, y - 2, 4, 4, C.reward);
      }
    }

    /* Highway barrier rails with reflector posts on both shoulders. */
    if (track.theme === "highway") {
      for (const side of [1, -1] as const) {
        fillPolygon(g, band(0, N, side * (half + 76), side * (half + 70)), VGA.silver);
        ditherPolygon(g, band(0, N, side * (half + 70), side * (half + 64)), MIX.inkMuted, {
          rowStep: 6,
          period: 8,
          duty: 3,
        });
      }
      for (let i = 0; i < N; i += 10) {
        const p = point(i);
        const n = normal(i);
        const reflector = i % 20 === 0 ? VGA.yellow : VGA.white;
        for (const side of [1, -1] as const) {
          const x = Math.round(p[0] + n[0] * side * (half + 73));
          const y = Math.round(p[1] + n[1] * side * (half + 73));
          pixelRect(g, x - 2, y - 2, 4, 4, reflector);
        }
      }
    }

    /* Theme scenery in the field: pines, cacti, rocks, houses or signs. */
    scatterDecor(track, g);
  }

  private buildCarNodes(): void {
    for (const node of this.carNodes.values()) node.container.destroy();
    this.carNodes.clear();
    for (const car of this.session.cars) {
      const container = this.add.container(car.x, car.y);
      const flame = this.add.graphics();
      stampSprite(flame, FLAME_ROWS, { Y: VGA.yellow, O: VGA.red }, -26, 0, 2);
      flame.setVisible(false);
      const body = this.add.graphics();
      this.drawCarBody(body, car.color, car.human !== null);
      const damage = this.add.graphics();
      container.add([flame, body, damage]);
      this.carLayer?.add(container);
      // Camera.ignore only walks existing children, so filter each new node.
      this.uiCamera?.ignore(container);
      this.carNodes.set(car, { container, damage, flame, dmgBucket: 0 });
    }
  }

  private drawCarBody(g: Phaser.GameObjects.Graphics, color: string, mine: boolean): void {
    const base = snapToPalette(color);
    const palette: Record<string, number> = {
      K: VGA.black,
      R: base,
      r: shadeOf(base),
      W: VGA.white,
      S: VGA.navy,
      T: VGA.black,
    };
    // Hard drop shadow, then the beveled body: light roof row, shaded skirt.
    stampSprite(
      g,
      CAR_ROWS,
      { K: VGA.black, R: VGA.black, r: VGA.black, W: VGA.black, S: VGA.black, T: VGA.black },
      2,
      3,
      2,
    );
    stampSprite(g, CAR_ROWS, palette, 0, 0, 2);
    if (mine) {
      pixelRect(g, 19, -6, 2, 12, VGA.white);
      pixelRect(g, -21, -6, 2, 12, VGA.cyan);
    }
  }

  private updateCars(): void {
    const flicker = Math.floor(this.session.t * 10) % 2 === 0;
    for (const [car, node] of this.carNodes) {
      node.container.setPosition(car.x, car.y).setRotation(car.a);
      const bucket = Math.min(4, Math.floor(car.dmg / 25));
      if (bucket !== node.dmgBucket) {
        node.dmgBucket = bucket;
        node.damage.clear();
        for (let i = 0; i < bucket; i += 1) {
          const px = -14 + (i % 2) * 10;
          const py = -8 + Math.floor(i / 2) * 9;
          pixelRect(node.damage, px, py, 7, 7, VGA.maroon);
          pixelRect(node.damage, px + 1, py + 1, 3, 3, VGA.red);
        }
      }
      node.flame.setVisible(car.nitroOn && flicker);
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
    for (const mark of this.session.marks) {
      if (!mark) continue;
      pixelRect(g, mark[0] - 2, mark[1] - 2, 3, 3, VGA.black);
      pixelRect(g, mark[0] + 1, mark[1] + 1, 2, 2, MIX.deepGray);
    }
  }

  private updateOverlayTexts(): void {
    const session = this.session;
    const count = this.countText;
    if (count) {
      if (session.phase === "countdown") {
        const label = session.countdown > 3 ? "Ready" : String(Math.ceil(session.countdown));
        if (label !== this.lastCount) {
          this.lastCount = label;
          count.setText(label).setColor(hex(VGA.white)).setBackgroundColor(hex(VGA.navy));
          this.pulseCount();
        }
        count.setVisible(true).setAlpha(1);
      } else if (session.phase === "race" && session.t < 0.8) {
        if (this.lastCount !== "GO") {
          this.lastCount = "GO";
          count.setText("GO").setColor(hex(VGA.lime)).setBackgroundColor(hex(VGA.navy));
          this.pulseCount();
        }
        count.setVisible(true).setAlpha(1 - Math.floor((session.t / 0.8) * 4) / 4);
      } else {
        count.setVisible(false);
        this.lastCount = "";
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

    const wrong = session.phase === "race" && session.player.wrong;
    this.wrongText
      ?.setVisible(wrong)
      .setBackgroundColor(Math.floor(session.t * 4) % 2 === 0 ? hex(VGA.maroon) : hex(VGA.black));
    const flash = session.player.flash;
    const visible = flash && session.t < flash.u ? flash : null;
    this.flashText?.setVisible(Boolean(visible)).setText(visible?.t ?? "");
  }

  private pulseCount(): void {
    const text = this.countText;
    if (!text) return;
    this.countTween?.stop();
    text.setScale(1.4);
    this.countTween = this.tweens.add({
      targets: text,
      scaleX: 1,
      scaleY: 1,
      duration: 180,
      ease: (t: number) => Math.floor(t * 3) / 3,
    });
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

    this.hudSpeedText?.setText(`SPD\n${Math.round(Math.hypot(car.vx, car.vy) * 0.5)}`);
    this.hudTimeText?.setText(
      `TIME\n${formatTime(session.phase === "countdown" ? 0 : car.finished ? car.finishTime : session.t)}`,
    );
    this.hudLapText?.setText(`LAP\n${Math.min(session.laps, car.lap + 1)}/${session.laps}`);
    this.hudNitro = Math.round(car.nitro);
    this.hudDamage = Math.round(car.dmg);
    this.drawHudFrame();
  }

  private drawHudFrame(): void {
    const g = this.hudG;
    if (!g) return;
    const { x, y, w, h } = this.hudBox;
    if (w <= 0 || h <= 0) return;
    g.clear();
    hardShadow(g, x, y, w, h, 3, VGA.black);
    bevelRect(g, x, y, w, h, {
      fill: VGA.silver,
      light: VGA.white,
      dark: MIX.inkMuted,
      thickness: 2,
    });
    for (const well of this.hudWells) {
      wellRect(g, well.x, well.y, well.w, well.h, VGA.black, {
        light: VGA.silver,
        dark: MIX.inkMuted,
        thickness: 2,
      });
    }
    const nitroWell = this.hudWells[3];
    if (!nitroWell) return;
    const count = 8;
    const inner = nitroWell.w - 10;
    const segW = Math.max(2, Math.floor((inner - (count - 1) * 2) / count));
    const filled = Math.round((this.hudNitro / 100) * count);
    const dmgFilled = Math.round((this.hudDamage / 100) * count);
    const barY = nitroWell.y + nitroWell.h - 15;
    const color = this.hudNitro < 25 ? VGA.red : C.accent;
    for (let i = 0; i < count; i += 1) {
      const sx = nitroWell.x + 5 + i * (segW + 2);
      pixelRect(g, sx, barY, segW, 6, i < filled ? color : MIX.deepGray);
      pixelRect(g, sx, barY + 8, segW, 3, i < dmgFilled ? VGA.maroon : MIX.deepGray);
    }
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

/** Field dither tile: grass checker normally, a light snow weave on snow stages. */
function patternKey(scene: Phaser.Scene, theme: RallyTheme, snowy: boolean): string {
  if (snowy) return patternTexture(scene, "rally-field-snow", FIELD_SNOW, FIELD_SNOW_DEEP, DITHER.check25, 4);
  const [field, deep] = THEME_FIELDS[theme] ?? THEME_FIELDS.fields;
  return patternTexture(scene, `rally-field-${theme}`, field, deep, DITHER.check50, 4);
}
