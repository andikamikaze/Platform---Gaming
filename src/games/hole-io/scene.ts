/*
 * Phaser view for Hole.io. Rules, bots and campaign state live in
 * logic.ts/session.ts; this file draws the dark city arena (dithered VGA
 * floor, chunky props, sunken pixel holes) as a retro-OS panel and turns
 * keyboard, pointer and touch-pad input into session actions.
 */
import Phaser from "phaser";
import { h } from "../../app/dom";
import {
  DITHER,
  MIX,
  VGA,
  bevelRect,
  cartridge,
  ditherEllipse,
  ditherFill,
  hardShadow,
  hex,
  patternTexture,
  pixelEllipse,
  pixelEllipseOutline,
  pixelRect,
  pixelTextStyle,
  snapToPalette,
  stampSprite,
  wellRect,
} from "../../engine/pixel";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import { CAMPAIGN_LEVELS, levelLabel } from "./levels";
import {
  type CityObject,
  type Hole,
  SEAT_COLORS,
  VIEW_H,
  VIEW_W,
  WORLD_H,
  WORLD_W,
  clamp,
} from "./logic";
import { type CheatKey, HoleIoSession, type HoleIoResult, formatTime } from "./session";

const C = cartridge("hole-io");

/* ------------------------------- VGA roles ------------------------------- */

/** Dark city floor: the cartridge identity over the VGA set. */
const DESK = C.fieldDeep;
const FLOOR = C.fieldDeep;
const FLOOR_ALT = MIX.deepNavy;
const STREET = MIX.deepGray;
const STREET_EDGE = MIX.inkMuted;
const STREET_MARK = VGA.gray;
const CHROME = VGA.silver;
const CHROME_LIGHT = VGA.white;
const CHROME_DARK = MIX.inkMuted;
const INK = VGA.black;
const PAPER = VGA.white;
const HOLE_FILL = VGA.black;
const HOLE_DEEP = MIX.night;
const RIM_SHADOW = MIX.deepGray;
const MARKER = C.reward;

/** Data colours snapped onto the VGA palette once. */
const SEAT_FILL: readonly number[] = SEAT_COLORS.map((color) => snapToPalette(color));

/** Discrete shade of a palette colour: snapped back onto the VGA/MIX set. */
function tone(color: number, factor: number): number {
  const r = Math.min(255, Math.round(((color >> 16) & 0xff) * factor));
  const g = Math.min(255, Math.round(((color >> 8) & 0xff) * factor));
  const b = Math.min(255, Math.round((color & 0xff) * factor));
  return snapToPalette((r << 16) | (g << 8) | b);
}

/* --------------------------------- sprites -------------------------------- */

/** Character-grid city prop: rows, palette and the integer art scale. */
interface PropArt {
  rows: readonly string[];
  palette: Record<string, number>;
  scale: number;
}

const PROP_ART: Record<string, PropArt> = {
  hydrant: {
    scale: 2,
    palette: { R: VGA.red, W: VGA.white, D: VGA.maroon },
    rows: [
      "..RRRR..",
      ".RRRRRR.",
      ".RWRRWR.",
      ".RRRRRR.",
      "RRRRRRRR",
      "RRRRRRRR",
      ".RRRRRR.",
      ".RRRRRR.",
      "..DDDD..",
      "..DDDD..",
    ],
  },
  person: {
    scale: 2,
    palette: { H: VGA.yellow, K: VGA.black, B: VGA.cyan },
    rows: [
      "..HHH..",
      ".HHHHH.",
      ".HKHKH.",
      "..HHH..",
      ".BBBBB.",
      "BBBBBBB",
      ".BBBBB.",
      "..BBB..",
      "..B.B..",
      "..B.B..",
      "..K.K..",
    ],
  },
  tree: {
    scale: 2,
    palette: { G: VGA.green, L: VGA.lime, T: MIX.brown },
    rows: [
      "...GGGGG...",
      ".GGGGGGGGG.",
      "GGGGGLGGGGG",
      "GGGGLLLGGGG",
      "GGGGLGLGGGG",
      "GGGGGLGGGGG",
      ".GGGGGGGGG.",
      "..GGGGGGG..",
      "...GGGGG...",
      "....TTT....",
      "....TTT....",
      "...TTTTT...",
    ],
  },
  car: {
    scale: 2,
    palette: { R: VGA.magenta, W: VGA.white, K: VGA.black, D: VGA.maroon },
    rows: [
      "........RRRR.......",
      "......RRRRRRRR.....",
      ".....RWWWRRWWWR....",
      "....RRRRRRRRRRRR...",
      "..RRRRRRRRRRRRRRRR.",
      ".RRRRRRRRRRRRRRRRRR",
      "RRKKRRRRRRRRRRKKRRR",
      ".DDDDDDDDDDDDDDDDD.",
    ],
  },
  bus: {
    scale: 2,
    palette: { Y: VGA.yellow, W: VGA.white, K: VGA.black },
    rows: [
      "......YYYYYYYYYY......",
      "....YYYYYYYYYYYYYY....",
      "..YYYYYYYYYYYYYYYYYY..",
      ".YYYYYYYYYYYYYYYYYYYY.",
      "YYYYYYYYYYYYYYYYYYYYYY",
      "YYYWWWYYWWWYYWWWYYWWWYYY",
      "YYYWWWYYWWWYYWWWYYWWWYYY",
      "YYKKYYYYYYYYYYYYYYYYKKYY",
      "YYKKYYYYYYYYYYYYYYYYKKYY",
    ],
  },
  house: {
    scale: 4,
    palette: { R: VGA.maroon, W: VGA.silver, K: VGA.blue, D: MIX.brown },
    rows: [
      "..........R..........",
      ".........RRR.........",
      "........RRRRR........",
      ".......RRRRRRR.......",
      "......RRRRRRRRR......",
      ".....RRRRRRRRRRR.....",
      "....RRRRRRRRRRRRR....",
      "...RRRRRRRRRRRRRRR...",
      "..RRRRRRRRRRRRRRRRR..",
      ".RRRRRRRRRRRRRRRRRRR.",
      "RRRRRRRRRRRRRRRRRRRRR",
      ".WWWWWWWWWWWWWWWWWWW.",
      ".WWKKKWWWWWWWWWKKKWW.",
      ".WWKKKWWWWWWWWWKKKWW.",
      ".WWKKKWWWWWWWWWKKKWW.",
      ".WWWWWWWWWWWWWWWWWWW.",
      ".WWWWWWWWWDDDWWWWWWW.",
      ".WWWWWWWWWDDDWWWWWWW.",
      ".WWWWWWWWWDDDWWWWWWW.",
    ],
  },
};

const FALLBACK_PROP: PropArt = {
  scale: 2,
  palette: { K: VGA.black, W: VGA.silver },
  rows: ["KKKK", "KWWK", "KWWK", "KKKK"],
};

const MINI_COLORS: Record<string, number> = {
  hydrant: VGA.red,
  person: VGA.yellow,
  tree: VGA.green,
  car: VGA.magenta,
  bus: VGA.olive,
  house: VGA.silver,
};

/** All-black copy of a prop palette: the hard 2px drop shadow. */
function shadowPalette(palette: Record<string, number>): Record<string, number> {
  const shadow: Record<string, number> = {};
  for (const key of Object.keys(palette)) shadow[key] = VGA.black;
  return shadow;
}

/* -------------------------------- helpers -------------------------------- */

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

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** A swallowed prop shrinking into the hole that ate it. */
interface ShrinkFx {
  x: number;
  y: number;
  tx: number;
  ty: number;
  type: string;
  t: number;
}

const SHRINK_MS = 240;
const CAPTION_H = 22;
const PANEL_H = 88;

export interface HoleIoSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

export class HoleIoScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: HoleIoSceneHooks;
  private readonly session: HoleIoSession;

  private floorTile: Phaser.GameObjects.TileSprite | null = null;
  private bgLayer: Phaser.GameObjects.Graphics | null = null;
  private cityLayer: Phaser.GameObjects.Graphics | null = null;
  private shrinkLayer: Phaser.GameObjects.Graphics | null = null;
  private holeLayer: Phaser.GameObjects.Graphics | null = null;
  private markerLayer: Phaser.GameObjects.Graphics | null = null;
  private minimap: Phaser.GameObjects.Graphics | null = null;
  private hudG: Phaser.GameObjects.Graphics | null = null;
  private toastBox: Phaser.GameObjects.Graphics | null = null;
  private hudTitle: Phaser.GameObjects.Text | null = null;
  private sizeLabel: Phaser.GameObjects.Text | null = null;
  private sizeValue: Phaser.GameObjects.Text | null = null;
  private scoreLabel: Phaser.GameObjects.Text | null = null;
  private scoreValue: Phaser.GameObjects.Text | null = null;
  private youLabel: Phaser.GameObjects.Text | null = null;
  private captionText: Phaser.GameObjects.Text | null = null;
  private toastText: Phaser.GameObjects.Text | null = null;
  private uiCamera: Phaser.Cameras.Scene2D.Camera | null = null;

  private readonly held = new Set<Direction>();
  private dragging = false;
  private camReady = false;
  private drawnTaken = -1;
  private takenSeen: number[] = [];
  private shrinkFx: ShrinkFx[] = [];
  private minimapRect: MinimapRect = { x: 0, y: 0, w: 120, h: 75 };
  private hudPanel: Box = { x: 0, y: 0, w: 0, h: 0 };
  private sizeWell: Box = { x: 0, y: 0, w: 0, h: 0 };
  private scoreWell: Box = { x: 0, y: 0, w: 0, h: 0 };
  private meterWell: Box = { x: 0, y: 0, w: 0, h: 0 };
  private captionBox: Box = { x: 0, y: 0, w: 0, h: 0 };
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
        this.syncTaken();
        this.rebuildCity();
        this.showToast(`City cleared! Wave ${wave} \u00b7 +${Math.round(bonusMs / 1000)}s`);
      },
      onToast: (message) => this.showToast(message),
    });
  }

  create(): void {
    this.active = true;
    this.cameras.main.setBackgroundColor(DESK);

    this.floorTile = this.add
      .tileSprite(0, 0, 8, 8, patternTexture(this, "hole-io-floor", FLOOR, FLOOR_ALT, DITHER.check25, 4))
      .setOrigin(0, 0)
      .setDepth(-1);
    this.bgLayer = this.add.graphics().setDepth(0);
    this.cityLayer = this.add.graphics().setDepth(5);
    this.shrinkLayer = this.add.graphics().setDepth(8);
    this.holeLayer = this.add.graphics().setDepth(10);
    this.markerLayer = this.add.graphics().setDepth(11);

    this.minimap = this.add.graphics().setDepth(50).setScrollFactor(0);
    this.hudG = this.add.graphics().setDepth(53).setScrollFactor(0);
    this.toastBox = this.add.graphics().setDepth(52).setScrollFactor(0);

    this.hudTitle = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(VGA.white), { bold: true }))
      .setOrigin(0, 0)
      .setDepth(54)
      .setScrollFactor(0);
    this.sizeLabel = this.add
      .text(0, 0, "SIZE", pixelTextStyle(12, hex(MIX.inkMuted), { bold: true }))
      .setOrigin(0, 0)
      .setDepth(54)
      .setScrollFactor(0);
    this.sizeValue = this.add
      .text(0, 0, "16", pixelTextStyle(24, hex(INK), { family: "display" }))
      .setOrigin(0, 0)
      .setDepth(54)
      .setScrollFactor(0);
    this.scoreLabel = this.add
      .text(0, 0, "SCORE", pixelTextStyle(12, hex(MIX.inkMuted), { bold: true }))
      .setOrigin(0, 0)
      .setDepth(54)
      .setScrollFactor(0);
    this.scoreValue = this.add
      .text(0, 0, "0", pixelTextStyle(24, hex(INK), { family: "display" }))
      .setOrigin(0, 0)
      .setDepth(54)
      .setScrollFactor(0);

    this.captionText = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(INK)))
      .setOrigin(0, 0.5)
      .setDepth(51)
      .setScrollFactor(0);
    this.toastText = this.add
      .text(0, 0, "", pixelTextStyle(14, hex(INK), { bold: true }))
      .setOrigin(0.5)
      .setDepth(52)
      .setScrollFactor(0)
      .setAlpha(0);
    this.youLabel = this.add
      .text(0, 0, "YOU", {
        ...pixelTextStyle(12, hex(VGA.white), { bold: true }),
        backgroundColor: hex(SEAT_FILL[0] ?? VGA.cyan),
        padding: { x: 4, y: 2 },
      })
      .setOrigin(0.5, 1)
      .setDepth(12);

    this.bindInput();
    this.mountUiCamera();
    this.layout();
    this.drawWorld();
    this.rebuildCity();
    this.syncTaken();
    this.renderHoles();
    this.drawMinimap();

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
    this.detectSwallowed();
    this.stepShrinkFx(delta);

    const g = this.session.game;
    if (g) {
      const takenCount = g.taken.reduce((sum, value) => sum + value, 0);
      if (takenCount !== this.drawnTaken) this.rebuildCity();
    }
    this.renderHoles();
    this.renderShrinkFx();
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

  /** Pause menu: wipe progress and start the campaign over. */
  newGame(): void {
    this.hideDialogs();
    this.session.newGame();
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

  /** Loads an arbitrary level for practice; progress is never saved. */
  loadLevel(index: number): void {
    this.shell.hideDialog("result");
    this.session.cheatJump(Math.max(1, Math.floor(index)));
    this.resetView();
  }

  /** Level block for the shared cheat menu. */
  cheatLevels(): CheatLevelNav {
    const session = this.session;
    return {
      level: session.levelIndex,
      hint: `Levels 1-${CAMPAIGN_LEVELS} campaign, 101+ endless. Jumps are practice runs.`,
      select: (level) => this.loadLevel(level),
      next: () => this.loadLevel(session.levelIndex + 1),
      prev: () => this.loadLevel(session.levelIndex - 1),
    };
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
    this.shrinkFx = [];
    this.layout();
    this.drawWorld();
    this.rebuildCity();
    this.syncTaken();
    this.renderHoles();
    this.drawMinimap();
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
    const mmW = Math.round(clamp(width * 0.22, 96, 190));
    const mmH = Math.round(mmW * (worldH / worldW));
    this.minimapRect = { x: width - mmW - 12, y: height - mmH - 12, w: mmW, h: mmH };

    /* Silver HUD panel with sunken size/score wells and a target meter. */
    const panelW = Math.min(Math.round(clamp(width * 0.42, 190, 268)), Math.max(120, width - 24));
    const panelX = 12;
    const panelY = height - CAPTION_H - 8 - PANEL_H;
    this.hudPanel = { x: panelX, y: panelY, w: panelW, h: PANEL_H };
    const wellY = panelY + 22;
    const sizeW = 64;
    this.sizeWell = { x: panelX + 4, y: wellY, w: sizeW, h: 46 };
    this.scoreWell = { x: panelX + sizeW + 8, y: wellY, w: panelW - sizeW - 12, h: 46 };
    this.meterWell = { x: panelX + 4, y: wellY + 50, w: panelW - 8, h: 12 };

    /* Caption well along the bottom, clear of the minimap. */
    const captionW = Math.max(120, Math.min(420, this.minimapRect.x - 24));
    this.captionBox = { x: 12, y: height - CAPTION_H - 6, w: captionW, h: CAPTION_H };

    this.hudTitle?.setPosition(panelX + 8, panelY + 5);
    this.sizeLabel?.setPosition(this.sizeWell.x + 4, this.sizeWell.y + 3);
    this.sizeValue?.setPosition(this.sizeWell.x + 4, this.sizeWell.y + 16);
    this.scoreLabel?.setPosition(this.scoreWell.x + 4, this.scoreWell.y + 3);
    this.scoreValue?.setPosition(this.scoreWell.x + 4, this.scoreWell.y + 16);
    this.captionText?.setPosition(this.captionBox.x + 6, this.captionBox.y + Math.round(CAPTION_H / 2));
    this.toastText?.setPosition(Math.round(width / 2), 12 + 13);

    this.drawHud();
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

    this.floorTile?.setPosition(0, 0).setSize(g.worldW, g.worldH);

    /* Floor as VGA dither bands: flat palette steps, never a gradient. */
    for (let y = 80; y < g.worldH; y += 192) {
      ditherFill(layer, 0, y, g.worldW, 8, FLOOR, FLOOR_ALT, DITHER.check50, 4);
    }

    /* City streets on a 160px grid with dashed centre lines. */
    for (let x = 80; x < g.worldW; x += 160) {
      pixelRect(layer, x - 5, 0, 10, g.worldH, STREET);
      pixelRect(layer, x - 5, 0, 1, g.worldH, STREET_EDGE);
      pixelRect(layer, x + 4, 0, 1, g.worldH, STREET_EDGE);
      for (let y = 6; y < g.worldH; y += 24) pixelRect(layer, x - 1, y, 2, 10, STREET_MARK);
    }
    for (let y = 80; y < g.worldH; y += 160) {
      pixelRect(layer, 0, y - 5, g.worldW, 10, STREET);
      pixelRect(layer, 0, y - 5, g.worldW, 1, STREET_EDGE);
      pixelRect(layer, 0, y + 4, g.worldW, 1, STREET_EDGE);
      for (let x = 6; x < g.worldW; x += 24) pixelRect(layer, x, y - 1, 10, 2, STREET_MARK);
    }

    /* Arena rim: a sunken 3px bevel marks the playable field. */
    bevelRect(layer, 0, 0, g.worldW, g.worldH, {
      raised: false,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 3,
    });
  }

  private rebuildCity(): void {
    const g = this.session.game;
    const layer = this.cityLayer;
    if (!g || !layer) return;
    layer.clear();
    const visible: CityObject[] = [];
    for (let i = 0; i < g.objs.length; i += 1) {
      if (g.taken[i]) continue;
      const obj = g.objs[i];
      if (obj) visible.push(obj);
    }
    /* Painter order: lower props overlap the ones behind them. */
    visible.sort((a, b) => a.y - b.y);
    for (const obj of visible) this.drawObject(layer, obj);
    this.drawnTaken = g.taken.length - visible.length;
  }

  private drawObject(layer: Phaser.GameObjects.Graphics, obj: CityObject): void {
    const art = PROP_ART[obj.type] ?? FALLBACK_PROP;
    stampSprite(layer, art.rows, shadowPalette(art.palette), obj.x + 2, obj.y + 2, art.scale);
    stampSprite(layer, art.rows, art.palette, obj.x, obj.y, art.scale);
  }

  private renderHoles(): void {
    const g = this.session.game;
    const layer = this.holeLayer;
    if (!g || !layer) return;
    layer.clear();
    const frozenPhase = g.phase === "play" && g.headStart.ms > 0;
    /* Rivals first, player last, so the local hole always reads on top. */
    for (let pass = 0; pass < 2; pass += 1) {
      for (let i = 0; i < g.holes.length; i += 1) {
        if (pass === 0 ? i === 0 : i !== 0) continue;
        const hole = g.holes[i];
        if (!hole) continue;
        const frozen = frozenPhase && i !== g.headStart.first;
        this.drawHole(layer, hole, i, frozen);
      }
    }
    const me = g.holes[0];
    if (this.youLabel && me) {
      const frozen = frozenPhase && g.headStart.first !== 0;
      const ry = Math.max(5, Math.round(me.r * 0.8));
      this.youLabel.setVisible(!frozen).setPosition(Math.round(me.x), Math.round(me.y) - ry - 12);
    }
  }

  /** Sunken pixel ellipse: beveled rim, stepped funnel rings and growth pips. */
  private drawHole(
    g: Phaser.GameObjects.Graphics,
    hole: Hole,
    seat: number,
    frozen: boolean,
  ): void {
    const x = Math.round(hole.x);
    const y = Math.round(hole.y);
    const rx = Math.max(6, Math.round(hole.r));
    const ry = Math.max(5, Math.round(hole.r * 0.8));
    const color = SEAT_FILL[seat] ?? VGA.cyan;
    const light = tone(color, 1.6);
    const dark = tone(color, 0.4);
    const rim = frozen ? tone(color, 0.6) : color;

    /* Hard ground shadow, then the sunken rim: dark up-left, light down-right. */
    pixelEllipse(g, x + 2, y + 3, rx + 5, ry + 5, RIM_SHADOW);
    pixelEllipse(g, x - 1, y - 1, rx + 4, ry + 4, dark);
    pixelEllipse(g, x + 1, y + 1, rx + 4, ry + 4, light);
    pixelEllipse(g, x, y, rx + 2, ry + 2, rim);

    /* Funnel: concentric stepped rings down into the dark. */
    pixelEllipse(g, x, y, rx, ry, HOLE_DEEP);
    pixelEllipse(g, x, y, Math.max(2, Math.round(rx * 0.72)), Math.max(2, Math.round(ry * 0.72)), HOLE_FILL);
    pixelEllipseOutline(
      g,
      x,
      y,
      Math.max(2, Math.round(rx * 0.52)),
      Math.max(2, Math.round(ry * 0.52)),
      MIX.deepGray,
      2,
    );
    pixelEllipse(g, x, y, Math.max(1, Math.round(rx * 0.3)), Math.max(1, Math.round(ry * 0.3)), MIX.inkMuted);
    pixelEllipse(g, x, y, Math.max(1, Math.round(rx * 0.22)), Math.max(1, Math.round(ry * 0.22)), HOLE_FILL);

    /* Stepped growth ring: twelve pips, lit by the hole's radius tier. */
    const pips = 12;
    const lit = Math.max(1, Math.min(pips, Math.round((hole.r - 16) / 12) + 1));
    for (let p = 0; p < pips; p += 1) {
      const angle = (p / pips) * Math.PI * 2;
      const px = Math.round(x + Math.cos(angle) * (rx + 9));
      const py = Math.round(y + Math.sin(angle) * (ry + 9));
      pixelRect(g, px - 1, py - 1, 3, 3, p < lit ? light : MIX.deepGray);
    }

    if (seat === 0) {
      /* Player bracket corners instead of a smooth ring. */
      const bx = rx + 16;
      const by = ry + 16;
      const len = 8;
      pixelRect(g, x - bx, y - by, len, 2, MARKER);
      pixelRect(g, x - bx, y - by, 2, len, MARKER);
      pixelRect(g, x + bx - len, y - by, len, 2, MARKER);
      pixelRect(g, x + bx - 2, y - by, 2, len, MARKER);
      pixelRect(g, x - bx, y + by - 2, len, 2, MARKER);
      pixelRect(g, x - bx, y + by - len, 2, len, MARKER);
      pixelRect(g, x + bx - len, y + by - 2, len, 2, MARKER);
      pixelRect(g, x + bx - 2, y + by - len, 2, len, MARKER);
    }

    if (frozen) {
      /* Pause bars: chunky, centred in the well. */
      const bw = Math.max(3, Math.round(rx * 0.16));
      const bh = Math.max(8, Math.round(ry * 0.5));
      pixelRect(g, x - bw - 2, y - Math.round(bh / 2), bw, bh, VGA.white);
      pixelRect(g, x + 2, y - Math.round(bh / 2), bw, bh, VGA.white);
    }
  }

  private detectSwallowed(): void {
    const g = this.session.game;
    if (!g) return;
    if (this.takenSeen.length !== g.taken.length) {
      this.syncTaken();
      return;
    }
    for (let i = 0; i < g.taken.length; i += 1) {
      if (!g.taken[i] || this.takenSeen[i]) continue;
      this.takenSeen[i] = 1;
      const obj = g.objs[i];
      if (!obj) continue;
      const hole = this.nearestHole(obj.x, obj.y);
      this.shrinkFx.push({
        x: obj.x,
        y: obj.y,
        tx: hole?.x ?? obj.x,
        ty: hole?.y ?? obj.y,
        type: obj.type,
        t: 0,
      });
    }
    if (this.shrinkFx.length > 48) this.shrinkFx.splice(0, this.shrinkFx.length - 48);
  }

  private nearestHole(x: number, y: number): Hole | null {
    let best: Hole | null = null;
    let bestDistance = Number.POSITIVE_INFINITY;
    for (const hole of this.session.game?.holes ?? []) {
      const distance = Math.hypot(hole.x - x, hole.y - y);
      if (distance < bestDistance) {
        bestDistance = distance;
        best = hole;
      }
    }
    return best;
  }

  private syncTaken(): void {
    const g = this.session.game;
    this.takenSeen = g ? g.taken.slice() : [];
    this.shrinkFx = [];
  }

  private stepShrinkFx(delta: number): void {
    for (let i = this.shrinkFx.length - 1; i >= 0; i -= 1) {
      const fx = this.shrinkFx[i];
      if (!fx) continue;
      fx.t += delta;
      if (fx.t >= SHRINK_MS) this.shrinkFx.splice(i, 1);
    }
  }

  private renderShrinkFx(): void {
    const g = this.shrinkLayer;
    if (!g) return;
    g.clear();
    for (const fx of this.shrinkFx) {
      const k = clamp(fx.t / SHRINK_MS, 0, 1);
      const step = Math.min(3, Math.floor(k * 4));
      const art = PROP_ART[fx.type] ?? FALLBACK_PROP;
      const scale = Math.max(1, art.scale - step);
      const x = Math.round(fx.x + (fx.tx - fx.x) * k * 0.6);
      const y = Math.round(fx.y + (fx.ty - fx.y) * k * 0.6);
      stampSprite(g, art.rows, art.palette, x, y, scale);
    }
  }

  private renderMarker(): void {
    const layer = this.markerLayer;
    if (!layer) return;
    layer.clear();
    const target = this.session.targetPoint;
    const phase = this.session.phase;
    if (!target || phase !== "playing") return;
    const x = Math.round(target.x);
    const y = Math.round(target.y);
    ditherEllipse(layer, x, y, 8, 6, MARKER, { cellX: 2, cellY: 2 });
    pixelEllipseOutline(layer, x, y, 11, 8, MARKER, 2);
    pixelRect(layer, x - 1, y - 1, 3, 3, MARKER);
    pixelRect(layer, x - 16, y, 5, 2, MARKER);
    pixelRect(layer, x + 12, y, 5, 2, MARKER);
    pixelRect(layer, x, y - 13, 2, 5, MARKER);
    pixelRect(layer, x, y + 9, 2, 5, MARKER);
  }

  private drawMinimap(): void {
    const g = this.session.game;
    const layer = this.minimap;
    if (!g || !layer) return;
    const { x, y, w, h } = this.minimapRect;
    const sx = w / g.worldW;
    const sy = h / g.worldH;

    layer.clear();
    hardShadow(layer, x + 2, y + 2, w, h, 2);
    bevelRect(layer, x - 3, y - 3, w + 6, h + 6, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    wellRect(layer, x, y, w, h, VGA.black, {
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 1,
    });

    /* Street grid, one pixel per road. */
    for (let wx = 80; wx < g.worldW; wx += 160) {
      pixelRect(layer, x + Math.round(wx * sx), y + 1, 1, h - 2, MIX.deepGray);
    }
    for (let wy = 80; wy < g.worldH; wy += 160) {
      pixelRect(layer, x + 1, y + Math.round(wy * sy), w - 2, 1, MIX.deepGray);
    }

    /* Remaining props as map blocks, every other one to stay readable. */
    for (let i = 0; i < g.objs.length; i += 2) {
      if (g.taken[i]) continue;
      const obj = g.objs[i];
      if (!obj) continue;
      const size = obj.r >= 29 ? 2 : 1;
      pixelRect(
        layer,
        clamp(x + Math.round(obj.x * sx), x + 1, x + w - 2),
        clamp(y + Math.round(obj.y * sy), y + 1, y + h - 2),
        size,
        size,
        MINI_COLORS[obj.type] ?? VGA.gray,
      );
    }

    /* Holes, player first and largest. */
    for (let i = 0; i < g.holes.length; i += 1) {
      const hole = g.holes[i];
      if (!hole) continue;
      const hx = clamp(x + Math.round(hole.x * sx), x + 1, x + w - 2);
      const hy = clamp(y + Math.round(hole.y * sy), y + 1, y + h - 2);
      const size = i === 0 ? 4 : 3;
      pixelRect(layer, hx - 1, hy - 1, size, size, SEAT_FILL[i] ?? VGA.cyan);
      if (i === 0) pixelRect(layer, hx, hy, 2, 2, VGA.white);
    }

    /* Viewport rectangle, clamped inside the well. */
    const view = this.cameras.main.worldView;
    const vx = clamp(x + Math.round(view.x * sx), x + 1, x + w - 2);
    const vy = clamp(y + Math.round(view.y * sy), y + 1, y + h - 2);
    const vw = Math.max(2, Math.min(x + w - 1 - vx, Math.round(view.width * sx)));
    const vh = Math.max(2, Math.min(y + h - 1 - vy, Math.round(view.height * sy)));
    pixelRect(layer, vx, vy, vw, 1, PAPER);
    pixelRect(layer, vx, vy + vh - 1, vw, 1, PAPER);
    pixelRect(layer, vx, vy, 1, vh, PAPER);
    pixelRect(layer, vx + vw - 1, vy, 1, vh, PAPER);
  }

  private showToast(message: string): void {
    const text = this.toastText;
    const box = this.toastBox;
    if (!text || !box) return;
    this.toastTween?.stop();
    const width = Math.min(this.scale.width - 16, Math.max(180, message.length * 8 + 28));
    const height = 26;
    const x = Math.round((this.scale.width - width) / 2);
    const y = 12;
    box.clear().setAlpha(1);
    hardShadow(box, x, y, width, height, 2);
    bevelRect(box, x, y, width, height, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    text.setText(message).setPosition(Math.round(this.scale.width / 2), y + height / 2).setAlpha(1);
    this.toastTween = this.tweens.add({
      targets: [text, box],
      alpha: 0,
      delay: 1400,
      duration: 400,
      ease: (t: number) => Math.floor(t * 4) / 4,
      onComplete: () => {
        box.clear().setAlpha(1);
        text.setAlpha(0);
      },
    });
  }

  private mountUiCamera(): void {
    const world = [
      this.floorTile,
      this.bgLayer,
      this.cityLayer,
      this.shrinkLayer,
      this.holeLayer,
      this.markerLayer,
      this.youLabel,
    ].filter((object): object is NonNullable<typeof object> => object !== null);

    const ui = [
      this.minimap,
      this.hudG,
      this.toastBox,
      this.hudTitle,
      this.sizeLabel,
      this.sizeValue,
      this.scoreLabel,
      this.scoreValue,
      this.captionText,
      this.toastText,
    ].filter((object): object is NonNullable<typeof object> => object !== null);

    this.uiCamera = this.cameras.add(0, 0, this.scale.width, this.scale.height);
    this.uiCamera.setScroll(0, 0);
    this.cameras.main.ignore(ui);
    this.uiCamera.ignore(world);
  }

  /* ----------------------------------- HUD ----------------------------------- */

  /** Silver frame, sunken size/score wells and the segmented target meter. */
  private drawHud(): void {
    const g = this.hudG;
    if (!g) return;
    const p = this.hudPanel;
    if (p.w <= 0) return;
    g.clear();

    const cap = this.captionBox;
    if (cap.w > 0) {
      wellRect(g, cap.x, cap.y, cap.w, cap.h, PAPER, {
        light: CHROME_LIGHT,
        dark: CHROME_DARK,
        thickness: 1,
      });
    }

    hardShadow(g, p.x + 2, p.y + 2, p.w, p.h, 2);
    bevelRect(g, p.x, p.y, p.w, p.h, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    pixelRect(g, p.x + 4, p.y + 4, p.w - 8, 14, VGA.navy);
    pixelRect(g, p.x + 4, p.y + 17, p.w - 8, 1, MIX.deepNavy);

    for (const well of [this.sizeWell, this.scoreWell]) {
      wellRect(g, well.x, well.y, well.w, well.h, PAPER, {
        light: CHROME_LIGHT,
        dark: CHROME_DARK,
        thickness: 1,
      });
    }
    wellRect(g, this.meterWell.x, this.meterWell.y, this.meterWell.w, this.meterWell.h, VGA.black, {
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 1,
    });

    const target = Math.max(1, this.session.target);
    const fraction = clamp(this.session.score / target, 0, 1);
    const segments = Math.max(1, Math.floor((this.meterWell.w - 4) / 4));
    const filled = Math.round(fraction * segments);
    for (let i = 0; i < segments; i += 1) {
      const color = i >= filled ? MIX.deepGray : fraction >= 1 ? VGA.green : VGA.navy;
      pixelRect(g, this.meterWell.x + 2 + i * 4, this.meterWell.y + 2, 3, this.meterWell.h - 4, color);
    }
  }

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

    this.hudTitle
      ?.setText(`WAVE ${session.wave} \u00b7 ${formatTime(session.timeLeft)}`)
      .setColor(hex(session.timeLeft <= 15 ? C.reward : VGA.white));
    this.sizeValue?.setText(String(session.size));
    this.scoreValue?.setText(String(session.score));
    this.scoreValue?.setColor(hex(session.score >= session.target ? VGA.green : INK));

    const caption = `${levelLabel(session.levelIndex)} \u00b7 ${session.level.name} \u00b7 Goal ${session.target} points`;
    const maxChars = Math.max(8, Math.floor((this.captionBox.w - 12) / 7));
    this.captionText?.setText(
      caption.length > maxChars ? `${caption.slice(0, Math.max(1, maxChars - 2))}..` : caption,
    );

    this.drawHud();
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
