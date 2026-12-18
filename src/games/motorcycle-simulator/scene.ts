/*
 * Phaser view for Motorcycle Simulator. Rules, spawning, collisions and
 * mission state live in logic.ts/session.ts; this file draws the 960x540
 * road, the bike, traffic, coins and HUD hints, and forwards keyboard,
 * pointer and touch-pad input to the session.
 *
 * Visuals follow the Game Space design system: VGA-dithered terrain, a
 * silver-bezelled playfield, chunky stamped sprites and sunken instrument
 * wells for speed, time and target progress.
 */
import Phaser from "phaser";
import { h } from "../../app/dom";
import {
  DITHER,
  MIX,
  VGA,
  bevelRect,
  cartridge,
  ditherFill,
  ditherPolygon,
  fillPolygon,
  hardShadow,
  hex,
  patternTexture,
  pixelEllipse,
  pixelRect,
  pixelTextStyle,
  stampSprite,
  wellRect,
} from "../../engine/pixel";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import {
  FRAME_MS,
  MAX_SPEED,
  PLAYER_H,
  PLAYER_MAX,
  PLAYER_MIN,
  PLAYER_W,
  PLAYER_Y,
  ROAD_LEFT,
  ROAD_RIGHT,
  VIEW_H,
  VIEW_W,
  clamp,
} from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { MotorcycleSession, type CheatKey, type MotorcycleResult } from "./session";

const HUD_INTERVAL_MS = 120;
const RESULT_DELAY_MS = 500;

/** Per-game cartridge roles: rider accent and reward come from the shared family. */
const C = cartridge("motorcycle-simulator");

/* -------------------------------- VGA roles -------------------------------- */

const DESK = VGA.teal;
const DESK_DEEP = MIX.deepTeal;
const TERRAIN = VGA.green;
const TERRAIN_DEEP = MIX.deepGreen;
const VERGE = MIX.brown;
const VERGE_DEEP = MIX.deepOlive;
const ASPHALT = MIX.inkMuted;
const ASPHALT_LIGHT = VGA.gray;
const SHOULDER = MIX.deepGray;
const LINE = VGA.white;
const DASH = VGA.silver;
const CHROME = VGA.silver;
const CHROME_LIGHT = VGA.white;
const CHROME_DARK = MIX.inkMuted;
const TITLE = VGA.navy;
const WELL = VGA.black;

/* --------------------------------- HUD ---------------------------------- */

const HUD_BAR_X = 8;
const HUD_BAR_Y = 8;
const HUD_BAR_H = 66;
const HUD_TITLE_H = 14;
const HUD_WELL_H = 46;
const HUD_GAP = 4;
const HUD_PLATE_H = 22;

interface WellBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

/* -------------------------------- sprites --------------------------------- */

/*
 * Rider + bike seen from above, 16x25 stamped at 2x: front wheel at the top,
 * handlebars, cyan rider, white helmet and rear wheel at the bottom.
 * K outline, T/t tyre, Y headlight, R/r body, J/j rider, H/V helmet + visor.
 */
const BIKE_ROWS = [
  "......KKKK......",
  ".....KTTTTK.....",
  ".....KTttTK.....",
  "....KKKYYKKK....",
  "...KKRRRRRRKK...",
  "..KKRRRRRRRRKK..",
  "..KRRRRRRRRRRK..",
  "..KRrrRRRRrrRK..",
  "..KJJJJJJJJJJK..",
  ".KJJjjJJJJjjJJK.",
  ".KJJJJJJJJJJJJK.",
  ".KJJJHHHHHHJJJK.",
  ".KJJJHHVVHHJJJK.",
  ".KJJJHHVVHHJJJK.",
  ".KJJJHHHHHHJJJK.",
  ".KJJJJJJJJJJJJK.",
  ".KJjJJJJJJJJjJK.",
  "..KJJJJJJJJJJK..",
  "...KKJJJJJJKK...",
  "....KKRRRRKK....",
  ".....KRRRRK.....",
  ".....KrRRrK.....",
  ".....KTTTTK.....",
  ".....KTttTK.....",
  "......KKKK......",
] as const;

const BIKE_PALETTE: Record<string, number> = {
  K: VGA.black,
  T: MIX.deepGray,
  t: VGA.gray,
  Y: VGA.yellow,
  R: VGA.red,
  r: VGA.maroon,
  J: C.accent,
  j: VGA.teal,
  H: VGA.white,
  V: VGA.navy,
};

/** Top-down traffic car, 20x18 stamped at 2x inside the 40x40 hit box. */
const CAR_ROWS = [
  "......KKKKKKKK......",
  ".....KWWWWWWWWK.....",
  "....KKRRRRRRRRKK....",
  "....KRRRRRRRRRRK....",
  "....KRSSSSSSSSRK....",
  "....KRSSSSSSSSRK....",
  "....KRSSSSSSSSRK....",
  "....KRSSSSSSSSRK....",
  "....KRRRRRRRRRRK....",
  "....KrRRRRRRRRrK....",
  "....KKTTTTTTTTKK....",
  ".....KTTTTTTTTK.....",
  ".....KTtTTTTtTK.....",
  "......KKKKKKKK......",
  ".......KTTTTK.......",
  ".......KTTTTK.......",
  ".......KTTTTK.......",
  "........KKKK........",
] as const;

/** Top-down tree canopy, 15x14 stamped at 2x. */
const TREE_ROWS = [
  ".....KKKKK.....",
  "...KKGGGGGKK...",
  "..KGGGGGGGGGK..",
  ".KGGGGLLLGGGGK.",
  ".KGGGLLLLLGGGK.",
  "KGGGLLLLLLLGGGK",
  "KGGGLLLLLLLGGGK",
  "KGGGLLLLLLLGGGK",
  "KGGGGLLLLLGGGGK",
  ".KGGGGLLLGGGGK.",
  ".KGGGGGGGGGGGK.",
  "..KGGGGGGGGGK..",
  "...KKGGGGGKK...",
  ".....KKKKK.....",
] as const;

/** Coin face with a baked $ mark, 15x15 stamped at 2x: matches the 15px pickup radius. */
const COIN_ROWS = [
  ".....KKKKK.....",
  "...KKYYYYYKK...",
  "..KYYYYYYYYYK..",
  ".KYYWYYYYYYYYK.",
  ".KYYYYYDYYYYYK.",
  "KYYYYYDDDYYYYYK",
  "KYYYYDYYYYYYYYK",
  "KYYYYYDDDYYYYYK",
  "KYYYYYYDYYYYYYK",
  "KYYYYYDDDYYYYYK",
  ".KYYYYYDYYYYYK.",
  ".KYYYYYYYYYYYK.",
  "..KYYYYYYYYYK..",
  "...KKYYYYYKK...",
  ".....KKKKK.....",
] as const;

interface SceneryRow {
  side: -1 | 1;
  lane: number;
  kind: number;
}

/** Repeating roadside pattern; the block scrolls as one unit so nothing pops. */
const SCENERY: readonly SceneryRow[] = [
  { side: -1, lane: 1, kind: 0 },
  { side: 1, lane: 2, kind: 1 },
  { side: -1, lane: 2, kind: 1 },
  { side: 1, lane: 0, kind: 0 },
  { side: -1, lane: 0, kind: 0 },
  { side: 1, lane: 1, kind: 1 },
];
const SCENERY_SPACING = 92;
const SCENERY_TOTAL = SCENERY.length * SCENERY_SPACING;

function mod(value: number, span: number): number {
  return ((value % span) + span) % span;
}

interface WorldMetrics {
  scale: number;
  ox: number;
  oy: number;
}

export interface MotorcycleSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

export class MotorcycleSimulatorScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: MotorcycleSceneHooks;
  private readonly session: MotorcycleSession;

  private world: Phaser.GameObjects.Container | null = null;
  private desk: Phaser.GameObjects.TileSprite | null = null;
  private terrain: Phaser.GameObjects.TileSprite | null = null;
  private roadG: Phaser.GameObjects.Graphics | null = null;
  private objectG: Phaser.GameObjects.Graphics | null = null;
  private riderG: Phaser.GameObjects.Graphics | null = null;
  private uiG: Phaser.GameObjects.Graphics | null = null;
  private hudG: Phaser.GameObjects.Graphics | null = null;

  private titleText: Phaser.GameObjects.Text | null = null;
  private speedLabel: Phaser.GameObjects.Text | null = null;
  private timeLabel: Phaser.GameObjects.Text | null = null;
  private targetLabel: Phaser.GameObjects.Text | null = null;
  private speedText: Phaser.GameObjects.Text | null = null;
  private timeText: Phaser.GameObjects.Text | null = null;
  private targetText: Phaser.GameObjects.Text | null = null;
  private levelText: Phaser.GameObjects.Text | null = null;

  private hudBox: WellBox = { x: 0, y: 0, w: 0, h: 0 };
  private hudWells: WellBox[] = [];
  private plateBox: WellBox = { x: 0, y: 0, w: 0, h: 0 };

  private metrics: WorldMetrics = { scale: 1, ox: 0, oy: 0 };
  private roomy = true;
  private padVisible = false;
  private readonly keys = new Set<string>();
  private pointerTarget: number | null = null;
  private scroll = 0;
  private lean = 0;
  private previousX = 480;
  private hudAccumulator = 0;

  private resultPending: MotorcycleResult | null = null;
  private resultScheduled = false;
  private resultTimer: Phaser.Time.TimerEvent | null = null;

  constructor(shell: GameShell, hooks: MotorcycleSceneHooks) {
    super("motorcycle-simulator");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new MotorcycleSession({
      onHud: () => this.updateHud(),
      onResult: (result) => this.handleResult(result),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(DESK);

    this.desk = this.add
      .tileSprite(
        0,
        0,
        this.scale.width,
        this.scale.height,
        patternTexture(this, "motorcycle-desk", DESK, DESK_DEEP, DITHER.check50, 4),
      )
      .setOrigin(0, 0)
      .setDepth(-1);

    this.world = this.add.container(0, 0);
    this.terrain = this.add
      .tileSprite(
        0,
        0,
        VIEW_W,
        VIEW_H,
        patternTexture(this, "motorcycle-terrain", TERRAIN, TERRAIN_DEEP, DITHER.check50, 4),
      )
      .setOrigin(0, 0);
    this.roadG = this.add.graphics();
    this.objectG = this.add.graphics();
    this.riderG = this.add.graphics();
    this.uiG = this.add.graphics();

    this.hudG = this.add.graphics();
    this.titleText = this.add.text(0, 0, "INSTRUMENTS", pixelTextStyle(12, hex(VGA.white), { bold: true }));
    this.speedLabel = this.add.text(0, 0, "SPEED", pixelTextStyle(12, hex(MIX.silverLight), { bold: true }));
    this.timeLabel = this.add.text(0, 0, "TIME", pixelTextStyle(12, hex(MIX.silverLight), { bold: true }));
    this.targetLabel = this.add.text(0, 0, "TARGET", pixelTextStyle(12, hex(MIX.silverLight), { bold: true }));
    this.speedText = this.add.text(
      0,
      0,
      "",
      pixelTextStyle(16, hex(VGA.lime), { family: "display", bold: true }),
    );
    this.timeText = this.add.text(
      0,
      0,
      "",
      pixelTextStyle(16, hex(VGA.white), { family: "display", bold: true }),
    );
    this.targetText = this.add.text(
      0,
      0,
      "",
      pixelTextStyle(16, hex(VGA.yellow), { family: "display", bold: true }),
    );
    this.levelText = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(VGA.black), { bold: true }))
      .setOrigin(0.5);

    this.world.add([this.terrain, this.roadG, this.uiG, this.objectG, this.riderG]);

    this.padVisible = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
    this.shell.setPadsVisible(this.padVisible);

    this.drawRoad();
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
    const frozen = this.frozen();
    this.pollPad(frozen);
    if (!frozen) {
      this.session.setDirection(this.readDirection());
      this.session.setThrottle(this.readThrottle());
      this.session.advance(Math.min(100, delta));
      this.scroll += (this.session.run.speed * delta) / FRAME_MS;
    }
    this.render();
    this.hudAccumulator += delta;
    if (this.hudAccumulator >= HUD_INTERVAL_MS) {
      this.hudAccumulator = 0;
      this.updateHud();
    }
  }

  /* ------------------------------- public API ------------------------------- */

  setPaused(paused: boolean): void {
    if (paused) {
      this.keys.clear();
      this.pointerTarget = null;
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
    this.shell.setPaused(false);
    this.session.goTo(target);
    this.resetView();
  }

  /** Loads an arbitrary level for practice; progress is never saved. */
  loadLevel(index: number): void {
    this.closeDialogs();
    this.cancelResult();
    this.shell.setPaused(false);
    this.session.cheatJump(Math.max(1, Math.floor(index)));
    this.resetView();
  }

  /** Pause menu: wipe progress and start the campaign over. */
  newGame(): void {
    this.closeDialogs();
    this.cancelResult();
    this.shell.setPaused(false);
    this.session.newGame();
    this.resetView();
  }

  /** Level block for the shared cheat menu. */
  cheatLevels(): CheatLevelNav {
    const level = this.session.levelIndex;
    return {
      level,
      hint: `Levels 1-${CAMPAIGN_LEVELS} campaign, 101+ endless. Jumps are practice runs.`,
      select: (value) => this.loadLevel(value),
      next: () => this.loadLevel(level + 1),
      prev: () => this.loadLevel(level - 1),
    };
  }

  hint(): void {
    if (this.frozen()) return;
    this.session.toggleHint();
    this.updateHud();
  }

  cheatEnabled(key: CheatKey): boolean {
    return this.session.cheatEnabled(key);
  }

  toggleCheat(key: CheatKey): boolean {
    const on = this.session.toggleCheat(key);
    this.updateHud();
    return on;
  }

  toggleHelp(): void {
    if (this.shell.isDialogOpen("help")) {
      this.shell.hideDialog("help");
      return;
    }
    this.shell.hideDialog("cheats");
    this.shell.hideDialog("levels");
    this.hooks.onHelp();
  }

  toggleCheats(): void {
    if (this.shell.isDialogOpen("cheats")) {
      this.shell.hideDialog("cheats");
      return;
    }
    this.shell.hideDialog("help");
    this.shell.hideDialog("levels");
    this.hooks.onCheats();
  }

  openLevels(): void {
    const session = this.session;
    const level = session.level;
    const body = h("div", {});
    body.append(
      h("p", {
        text: `Level ${session.levelIndex} · ${level.name}${session.endless ? " (endless)" : ""}`,
      }),
    );
    body.append(
      h("p", {
        text:
          `Target ${level.target.score} · ${level.timeLimitSec}s · traffic ${level.traffic.toFixed(2)}x` +
          ` · speed ${level.speedMul.toFixed(2)}x`,
      }),
    );
    if (level.note) body.append(h("p", { text: level.note }));
    body.append(h("p", { text: `Best score: ${session.bestScore}` }));
    body.append(h("p", { text: `Highest unlocked level: ${session.unlocked}` }));

    const actions: DialogAction[] = [
      {
        label: "◀ Previous",
        close: false,
        onClick: () => {
          this.goLevel(-1);
          this.openLevels();
        },
      },
      {
        label: "Next ▶",
        close: false,
        onClick: () => {
          this.goLevel(1);
          this.openLevels();
        },
      },
      { label: "Start mission", variant: "primary", onClick: () => this.restartLevel() },
    ];
    this.shell.showDialog("levels", { title: "Missions", body, actions });
  }

  /* -------------------------------- lifecycle ------------------------------- */

  private frozen(): boolean {
    return this.shell.isPaused() || this.shell.isDialogOpen();
  }

  private resetView(): void {
    this.lean = 0;
    this.previousX = this.session.run.x;
    this.pointerTarget = null;
    this.updateHud();
  }

  private closeDialogs(): void {
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.shell.hideDialog("levels");
    this.shell.hideDialog("result");
  }

  /* ---------------------------------- input --------------------------------- */

  private bindInput(): void {
    this.input.keyboard?.on("keydown", this.handleKeyDown, this);
    this.input.keyboard?.on("keyup", this.handleKeyUp, this);
    this.input.on("pointerdown", this.handlePointerDown, this);
    this.input.on("pointermove", this.handlePointerMove, this);
    this.input.on("pointerup", this.handlePointerUp, this);
    this.input.on("pointerupoutside", this.handlePointerUp, this);
    window.addEventListener("blur", this.handleBlur);
  }

  private readonly handleBlur = (): void => {
    this.keys.clear();
    this.pointerTarget = null;
  };

  private handleKeyDown(event: KeyboardEvent): void {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target;
    if (target instanceof HTMLElement) {
      if (target.closest("input, textarea, select, [contenteditable]")) return;
      if (target.closest("button") && (event.code === "Space" || event.code === "Enter")) return;
    }

    const driving = ["ArrowLeft", "ArrowRight", "KeyA", "KeyD", "ArrowUp", "ArrowDown", "KeyW", "KeyS"];
    if (driving.includes(event.code)) {
      if (event.code.startsWith("Arrow")) event.preventDefault();
      this.keys.add(event.code);
      return;
    }

    switch (event.code) {
      case "KeyH":
        event.preventDefault();
        this.toggleHelp();
        break;
      case "KeyC":
        event.preventDefault();
        this.toggleCheats();
        break;
      case "KeyI":
        if (this.frozen()) return;
        event.preventDefault();
        this.hint();
        break;
      case "KeyL":
        if (this.frozen()) return;
        event.preventDefault();
        this.openLevels();
        break;
      case "KeyR":
        event.preventDefault();
        if (!this.shell.isDialogOpen()) this.restartLevel();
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

  private toWorld(pointer: Phaser.Input.Pointer): { x: number; y: number } {
    return {
      x: (pointer.x - this.metrics.ox) / this.metrics.scale,
      y: (pointer.y - this.metrics.oy) / this.metrics.scale,
    };
  }

  private handlePointerDown(pointer: Phaser.Input.Pointer): void {
    if (this.frozen()) return;
    this.pointerTarget = clamp(this.toWorld(pointer).x, PLAYER_MIN, PLAYER_MAX);
  }

  private handlePointerMove(pointer: Phaser.Input.Pointer): void {
    if (this.pointerTarget === null || this.frozen()) return;
    this.pointerTarget = clamp(this.toWorld(pointer).x, PLAYER_MIN, PLAYER_MAX);
  }

  private handlePointerUp(): void {
    this.pointerTarget = null;
  }

  private readDirection(): number {
    const left =
      this.keys.has("ArrowLeft") || this.keys.has("KeyA") || this.shell.isControlDown(0, "left");
    const right =
      this.keys.has("ArrowRight") || this.keys.has("KeyD") || this.shell.isControlDown(0, "right");
    if (left !== right) return right ? 1 : -1;
    if (this.pointerTarget !== null) {
      const delta = this.pointerTarget - this.session.run.x;
      if (Math.abs(delta) > 4) return delta > 0 ? 1 : -1;
    }
    return 0;
  }

  /** -1 brake (Down/S), 1 throttle (Up/W), 0 cruise. */
  private readThrottle(): number {
    const up =
      this.keys.has("ArrowUp") || this.keys.has("KeyW") || this.shell.isControlDown(0, "up");
    const down =
      this.keys.has("ArrowDown") || this.keys.has("KeyS") || this.shell.isControlDown(0, "down");
    if (up === down) return 0;
    return up ? 1 : -1;
  }

  private pollPad(frozen: boolean): void {
    if (frozen) {
      this.shell.consumePress(0, "hint");
      this.shell.consumePress(0, "levels");
      return;
    }
    if (this.shell.consumePress(0, "hint")) this.hint();
    if (this.shell.consumePress(0, "levels")) this.openLevels();
  }

  /* --------------------------------- layout --------------------------------- */

  private layout(): void {
    const { width, height } = this.scale;
    const margin = 8;
    const padReserve = this.padVisible ? Math.min(160, height * 0.28) : 0;
    const usableHeight = Math.max(120, height - padReserve);

    this.desk?.setPosition(0, 0).setSize(width, height);

    // Leave room for the instrument bar above and the mission plate below so
    // the HUD never covers approaching traffic. On short screens the HUD
    // floats over the playfield instead, keeping the road as large as before.
    this.roomy = usableHeight >= 500;
    const top = this.roomy ? HUD_BAR_Y + HUD_BAR_H + 6 : 4;
    const bottom = this.roomy ? usableHeight - HUD_PLATE_H - 6 : usableHeight - 4;
    const availableH = Math.max(80, bottom - top);
    const scale = clamp(
      Math.min((width - margin * 2) / VIEW_W, availableH / VIEW_H),
      0.1,
      2.4,
    );
    this.metrics = {
      scale,
      ox: Math.round((width - VIEW_W * scale) / 2),
      oy: Math.round(top + (availableH - VIEW_H * scale) / 2),
    };
    this.world?.setPosition(this.metrics.ox, this.metrics.oy).setScale(scale);

    this.layoutHud(width, usableHeight);
  }

  private layoutHud(width: number, usableHeight: number): void {
    const barW = Math.round(Math.min(520, width - 16));
    this.hudBox = { x: HUD_BAR_X, y: HUD_BAR_Y, w: barW, h: HUD_BAR_H };

    const innerX = HUD_BAR_X + 4;
    const innerY = HUD_BAR_Y + 18;
    const innerW = barW - 8;
    const wellW = Math.floor((innerW - HUD_GAP * 2) / 3);
    this.hudWells = [
      { x: innerX, y: innerY, w: wellW, h: HUD_WELL_H },
      { x: innerX + wellW + HUD_GAP, y: innerY, w: wellW, h: HUD_WELL_H },
      {
        x: innerX + (wellW + HUD_GAP) * 2,
        y: innerY,
        w: innerW - (wellW + HUD_GAP) * 2,
        h: HUD_WELL_H,
      },
    ];

    this.titleText?.setPosition(HUD_BAR_X + 6, HUD_BAR_Y + 2);
    const [speedWell, timeWell, targetWell] = this.hudWells;
    if (speedWell) {
      this.speedLabel?.setPosition(speedWell.x + 5, speedWell.y + 4);
      this.speedText?.setPosition(speedWell.x + 5, speedWell.y + 16);
    }
    if (timeWell) {
      this.timeLabel?.setPosition(timeWell.x + 5, timeWell.y + 4);
      this.timeText?.setPosition(timeWell.x + 5, timeWell.y + 16);
    }
    if (targetWell) {
      this.targetLabel?.setPosition(targetWell.x + 5, targetWell.y + 4);
      this.targetText?.setPosition(targetWell.x + 5, targetWell.y + 16);
    }

    const plateW = Math.round(Math.min(420, width - 16));
    const plateY = usableHeight - HUD_PLATE_H - 4;
    this.plateBox = {
      x: Math.round((width - plateW) / 2),
      y: plateY,
      w: this.roomy ? plateW : 0,
      h: HUD_PLATE_H,
    };
    this.levelText
      ?.setPosition(width / 2, plateY + Math.floor(HUD_PLATE_H / 2))
      .setVisible(this.roomy);

    this.drawHud();
  }

  /* ------------------------------- rendering -------------------------------- */

  private drawRoad(): void {
    const g = this.roadG;
    if (!g) return;
    g.clear();

    // Dirt verges either side of the asphalt, dithered toward the grass.
    pixelRect(g, ROAD_LEFT - 34, 0, 34, VIEW_H, VERGE);
    pixelRect(g, ROAD_RIGHT, 0, 34, VIEW_H, VERGE);
    ditherFill(g, ROAD_LEFT - 34, 0, 12, VIEW_H, VERGE, VERGE_DEEP, DITHER.check50, 4);
    ditherFill(g, ROAD_RIGHT + 22, 0, 12, VIEW_H, VERGE, VERGE_DEEP, DITHER.check50, 4);

    // Shoulder shadow, then the asphalt itself.
    pixelRect(g, ROAD_LEFT - 8, 0, 8, VIEW_H, SHOULDER);
    pixelRect(g, ROAD_RIGHT, 0, 8, VIEW_H, SHOULDER);
    pixelRect(g, ROAD_LEFT, 0, ROAD_RIGHT - ROAD_LEFT, VIEW_H, ASPHALT);

    // Dithered wear seams instead of a gradient.
    ditherFill(g, ROAD_LEFT, 0, 18, VIEW_H, ASPHALT, ASPHALT_LIGHT, DITHER.check25, 4);
    ditherFill(g, ROAD_RIGHT - 18, 0, 18, VIEW_H, ASPHALT, ASPHALT_LIGHT, DITHER.check25, 4);
    ditherFill(
      g,
      ROAD_LEFT + (ROAD_RIGHT - ROAD_LEFT) / 2 - 30,
      0,
      60,
      VIEW_H,
      ASPHALT,
      MIX.deepGray,
      DITHER.check25,
      4,
    );

    // Solid edge lines with a dark curb just outside.
    pixelRect(g, ROAD_LEFT - 2, 0, 2, VIEW_H, VGA.black);
    pixelRect(g, ROAD_LEFT, 0, 3, VIEW_H, LINE);
    pixelRect(g, ROAD_RIGHT - 3, 0, 3, VIEW_H, LINE);
    pixelRect(g, ROAD_RIGHT + 1, 0, 2, VIEW_H, VGA.black);
  }

  private render(): void {
    const run = this.session.run;
    const delta = run.x - this.previousX;
    this.previousX = run.x;
    this.lean += (clamp(delta / 6, -1, 1) - this.lean) * 0.25;

    this.drawObjects();
    this.drawRider();
    this.drawUi();
    this.drawHud();
  }

  private drawObjects(): void {
    const g = this.objectG;
    if (!g) return;
    const run = this.session.run;
    g.clear();

    // Roadside scenery: one repeating block scrolled as a unit.
    const sceneryOffset = mod(this.scroll * 0.55, SCENERY_TOTAL);
    for (let base = sceneryOffset - SCENERY_TOTAL; base < VIEW_H + SCENERY_TOTAL; base += SCENERY_TOTAL) {
      for (let index = 0; index < SCENERY.length; index += 1) {
        const entry = SCENERY[index];
        if (!entry) continue;
        const y = base + index * SCENERY_SPACING;
        if (y < -40 || y > VIEW_H + 40) continue;
        const x = entry.side < 0 ? 236 - entry.lane * 82 : 724 + entry.lane * 82;
        this.drawTree(g, x, y, entry.kind);
      }
    }

    // Checkered roadside posts.
    const postOffset = mod(this.scroll, 140);
    for (let y = -140 + postOffset; y < VIEW_H + 10; y += 140) {
      this.drawPost(g, ROAD_LEFT - 36, y);
      this.drawPost(g, ROAD_RIGHT + 30, y + 70);
    }

    // Centre dashes.
    const dashOffset = mod(this.scroll, 48);
    for (let y = -48 + dashOffset; y < VIEW_H; y += 48) {
      pixelRect(g, VIEW_W / 2 - 2, y, 4, 24, DASH);
    }

    // Traffic: hard silhouette shadow, then the beveled car.
    for (const obstacle of run.obstacles) {
      const cx = obstacle.x + obstacle.w / 2;
      const cy = obstacle.y + obstacle.h / 2;
      const warm = Math.floor(obstacle.x) % 2 === 0;
      const shadow = { K: VGA.black, W: VGA.black, R: VGA.black, r: VGA.black, S: VGA.black, T: VGA.black, t: VGA.black };
      const palette = {
        K: VGA.black,
        W: VGA.white,
        R: warm ? VGA.red : VGA.yellow,
        r: warm ? VGA.maroon : VGA.olive,
        S: VGA.navy,
        T: MIX.deepGray,
        t: VGA.gray,
      };
      stampSprite(g, CAR_ROWS, shadow, cx + 2, cy + 3, 2);
      stampSprite(g, CAR_ROWS, palette, cx, cy, 2);
    }

    // Coins: stamped face with a hard shadow.
    for (const coin of run.coins) {
      stampSprite(
        g,
        COIN_ROWS,
        { K: MIX.deepGray, Y: MIX.deepGray, W: MIX.deepGray, D: MIX.deepGray },
        coin.x + 2,
        coin.y + 3,
        2,
      );
      stampSprite(
        g,
        COIN_ROWS,
        { K: MIX.deepOlive, Y: VGA.yellow, W: VGA.white, D: MIX.deepOlive },
        coin.x,
        coin.y,
        2,
      );
    }

    this.drawFrame(g);
  }

  private drawTree(g: Phaser.GameObjects.Graphics, x: number, y: number, kind: number): void {
    const palette =
      kind === 0 ? { K: MIX.deepGreen, G: VGA.green, L: VGA.lime } : { K: MIX.deepGreen, G: MIX.deepGreen, L: VGA.green };
    stampSprite(g, TREE_ROWS, { K: MIX.deepGreen, G: MIX.deepGreen, L: MIX.deepGreen }, x + 3, y + 4, 2);
    stampSprite(g, TREE_ROWS, palette, x, y, 2);
  }

  private drawPost(g: Phaser.GameObjects.Graphics, x: number, y: number): void {
    pixelRect(g, x - 4, y - 4, 8, 8, VGA.black);
    pixelRect(g, x - 3, y - 3, 6, 6, VGA.white);
    pixelRect(g, x - 3, y - 3, 3, 3, VGA.red);
    pixelRect(g, x, y, 3, 3, VGA.red);
  }

  private drawRider(): void {
    const g = this.riderG;
    if (!g) return;
    g.clear();
    const run = this.session.run;
    const cx = run.x + PLAYER_W / 2;
    const cy = PLAYER_Y + PLAYER_H / 2;

    // Hard ground shadow, then the leaning bike.
    pixelEllipse(g, cx + 3, cy + 24, 16, 6, MIX.deepGray);

    g.save();
    g.translateCanvas(cx, cy);
    g.rotateCanvas(this.lean * 0.22);
    stampSprite(
      g,
      BIKE_ROWS,
      { K: VGA.black, T: VGA.black, t: VGA.black, Y: VGA.black, R: VGA.black, r: VGA.black, J: VGA.black, j: VGA.black, H: VGA.black, V: VGA.black },
      2,
      3,
      2,
    );
    stampSprite(g, BIKE_ROWS, BIKE_PALETTE, 0, 0, 2);
    g.restore();
  }

  private drawUi(): void {
    const g = this.uiG;
    if (!g) return;
    g.clear();
    if (!this.session.hintOn) return;
    const safeX = Math.round(this.session.run.safeX);
    const half = 45;

    const corridor: ReadonlyArray<readonly [number, number]> = [
      [safeX - half, 0],
      [safeX + half, 0],
      [safeX + half, VIEW_H],
      [safeX - half, VIEW_H],
    ];
    ditherPolygon(g, corridor, VGA.lime, { rowStep: 8, period: 12, duty: 2 });

    for (let y = -12; y < VIEW_H; y += 24) {
      pixelRect(g, safeX - half, y, 2, 12, VGA.lime);
      pixelRect(g, safeX + half - 2, y + 12, 2, 12, VGA.lime);
    }

    const ay = VIEW_H - 40;
    const arrow: ReadonlyArray<readonly [number, number]> = [
      [safeX - 14, ay],
      [safeX + 14, ay],
      [safeX + 14, ay + 6],
      [safeX + 8, ay + 6],
      [safeX + 8, ay + 12],
      [safeX + 4, ay + 12],
      [safeX + 4, ay + 18],
      [safeX - 4, ay + 18],
      [safeX - 4, ay + 12],
      [safeX - 8, ay + 12],
      [safeX - 8, ay + 6],
      [safeX - 14, ay + 6],
    ];
    fillPolygon(g, arrow, VGA.lime);
  }

  private drawFrame(g: Phaser.GameObjects.Graphics): void {
    bevelRect(g, 0, 0, VIEW_W, VIEW_H, {
      raised: true,
      light: VGA.white,
      dark: MIX.inkMuted,
      thickness: 3,
    });
  }

  /* --------------------------------- HUD ----------------------------------- */

  private timeFraction(): number {
    return clamp(
      this.session.run.timeLeftMs / Math.max(1, this.session.level.timeLimitSec * 1000),
      0,
      1,
    );
  }

  private drawHud(): void {
    const g = this.hudG;
    if (!g) return;
    g.clear();
    const { x, y, w, h } = this.hudBox;
    if (w <= 0 || h <= 0) return;

    // Silver instrument panel with a navy title strip.
    hardShadow(g, x, y, w, h, 3, VGA.black);
    bevelRect(g, x, y, w, h, { fill: CHROME, light: CHROME_LIGHT, dark: CHROME_DARK, thickness: 2 });
    pixelRect(g, x + 2, y + 2, w - 4, HUD_TITLE_H, TITLE);
    pixelRect(g, x + 2, y + 2 + HUD_TITLE_H - 1, w - 4, 1, MIX.deepNavy);

    // Hint lamp in the title strip.
    const lamp = this.session.hintOn ? VGA.lime : MIX.deepNavy;
    pixelRect(g, x + w - 14, y + 6, 7, 7, lamp);
    pixelRect(g, x + w - 13, y + 7, 3, 3, this.session.hintOn ? VGA.white : VGA.navy);

    for (const well of this.hudWells) {
      wellRect(g, well.x, well.y, well.w, well.h, WELL, {
        light: CHROME,
        dark: CHROME_DARK,
        thickness: 2,
      });
    }

    const run = this.session.run;
    const time = this.timeFraction();
    const [speedWell, timeWell, targetWell] = this.hudWells;
    if (speedWell) this.drawMeter(g, speedWell, run.speed / MAX_SPEED, VGA.lime);
    if (timeWell) this.drawMeter(g, timeWell, time, time > 0.3 ? VGA.white : VGA.red);
    if (targetWell) this.drawMeter(g, targetWell, run.progress, run.progress >= 1 ? VGA.lime : VGA.yellow);

    // Mission plate: a silver bar with a paper well for the level name.
    const plate = this.plateBox;
    if (plate.w > 0) {
      hardShadow(g, plate.x, plate.y, plate.w, plate.h, 2, VGA.black);
      bevelRect(g, plate.x, plate.y, plate.w, plate.h, {
        fill: CHROME,
        light: CHROME_LIGHT,
        dark: CHROME_DARK,
        thickness: 2,
      });
      wellRect(g, plate.x + 3, plate.y + 3, plate.w - 6, plate.h - 6, VGA.white, {
        light: CHROME_LIGHT,
        dark: CHROME_DARK,
        thickness: 1,
      });
    }
  }

  private drawMeter(
    g: Phaser.GameObjects.Graphics,
    well: WellBox,
    fraction: number,
    color: number,
  ): void {
    const inner = well.w - 10;
    const gap = 2;
    const count = Math.max(4, Math.floor(inner / 10));
    const segW = Math.max(2, Math.floor((inner - (count - 1) * gap) / count));
    const filled = Math.round(clamp(fraction, 0, 1) * count);
    const y = well.y + well.h - 8;
    for (let index = 0; index < count; index += 1) {
      pixelRect(g, well.x + 5 + index * (segW + gap), y, segW, 4, index < filled ? color : MIX.deepGray);
    }
  }

  /* ----------------------------------- HUD ---------------------------------- */

  private missionLabel(): string {
    const session = this.session;
    const full = session.endless
      ? session.level.name
      : `LEVEL ${session.levelIndex} · ${session.level.name}`;
    const plateW = this.plateBox.w > 0 ? this.plateBox.w : 420;
    const max = Math.max(8, Math.floor((plateW - 14) / 7.4));
    return full.length > max ? `${full.slice(0, Math.max(1, max - 2))}..` : full;
  }

  private updateHud(): void {
    const session = this.session;
    const run = session.run;
    this.shell.setChip("level", session.levelLabel());
    this.shell.setChip("score", String(Math.floor(run.score)));
    this.shell.setChip("best", String(session.bestScore));
    this.shell.setChip("target", String(run.target));
    this.shell.setChip("time", `${run.timeLeftSec}s`);
    this.shell.setChip("status", session.statusText(this.shell.isPaused()));
    this.shell.setChip("lvlname", `${session.levelIndex} · ${session.level.name}`);

    this.speedText?.setText(`${run.speed.toFixed(1)}x`);
    const time = this.timeText;
    if (time) {
      time.setText(`${run.timeLeftSec}s`);
      time.setColor(this.timeFraction() > 0.3 ? hex(VGA.white) : hex(VGA.red));
    }
    this.targetText?.setText(`${Math.floor(run.score)}/${run.target}`);
    this.levelText?.setText(this.missionLabel());
  }

  /* --------------------------------- results -------------------------------- */

  private handleResult(result: MotorcycleResult): void {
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

  private showResult(result: MotorcycleResult): void {
    const title = result.won ? "Mission Clear!" : result.reason === "time" ? "Time Up" : "Crashed";
    const lines: string[] = [
      `Level ${result.level} · ${result.name}`,
      `Score ${result.score} / target ${result.target} · ${result.timeLeftSec}s left`,
    ];
    if (result.cheated) lines.push("Cheat run: best score and campaign progress were not saved.");
    else if (result.best) lines.push("New best score!");
    if (result.campaignComplete) lines.push("Campaign complete - endless levels 101+ are unlocked.");
    else if (result.won && result.endless) lines.push(`Endless ${result.level} cleared.`);

    const actions: DialogAction[] = [{ label: "Retry", onClick: () => this.restartLevel() }];
    if (result.won) {
      actions.push({
        label: result.level >= CAMPAIGN_LEVELS ? "Endless 101+" : "Next level",
        variant: "primary",
        onClick: () => this.nextLevel(),
      });
    } else {
      actions.push({ label: "Try again", variant: "primary", onClick: () => this.restartLevel() });
    }
    actions.push({ label: "Missions", onClick: () => this.openLevels() });

    this.shell.showDialog("result", {
      title,
      body: h(
        "div",
        {},
        ...lines.map((line) => h("p", { text: line })),
      ),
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
