/*
 * Phaser view for Stickman War. Rules, combat and campaign math live in
 * logic.ts/session.ts; this file draws the side-scrolling battlefield, the
 * stickman armies and effects, and turns keyboard, pointer and touch-pad input
 * into purchases and camera moves.
 *
 * Every surface goes through the shared pixel kit: flat VGA steps, 2px bevels,
 * stamped sprites and pixel type. Effects fade by discrete palette steps and
 * dithering, never by transparency.
 */
import Phaser from "phaser";
import {
  DITHER,
  MIX,
  VGA,
  bevelRect,
  cartridge,
  ditherFill,
  fillPolygon,
  hardShadow,
  hex,
  patternTexture,
  pixelEllipse,
  pixelEllipseOutline,
  pixelLine,
  pixelRect,
  pixelTextStyle,
  snapToPalette,
  stampSprite,
  wellRect,
} from "../../engine/pixel";
import { h } from "../../app/dom";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import {
  BASE_X,
  CAP,
  GROUND,
  SPAWN_X,
  UNITS,
  type Army,
  type SimArrow,
  type SimFx,
  type SimState,
  type SimUnit,
  type UnitKey,
  clamp,
  countArmy,
  hash,
  laneY,
  rng,
} from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { type StickmanResult, MAX_LEVEL, StickmanSession, hintLine } from "./session";

const HUD_INTERVAL_MS = 120;

const C = cartridge("stickman-war");

/** Both armies are shape-coded as well as coloured: never colour alone. */
const SIDE: readonly [number, number] = [C.accent, C.rival];
const SIDE_DEEP: readonly [number, number] = [MIX.deepNavy, MIX.deepMaroon];
const BASE_FILL: readonly [number, number] = [C.surface, MIX.deepMaroon];
const BASE_DEEP: readonly [number, number] = [C.surfaceDeep, MIX.deepGray];

/** Cartridge roles plus the fixed VGA steps the battlefield shades with. */
const ART = {
  sky: C.field,
  skyDeep: C.fieldDeep,
  horizon: MIX.deepNavy,
  ground: C.surface,
  groundDeep: C.surfaceDeep,
  groundEdge: VGA.gray,
  groundScratch: MIX.inkMuted,
  hillFar: MIX.deepNavy,
  hillNear: VGA.black,
  tree: MIX.deepGray,
  treeDeep: VGA.black,
  star: MIX.silverLight,
  starDim: VGA.gray,
  moon: VGA.silver,
  crater: VGA.gray,
  ink: VGA.black,
  white: VGA.white,
  silver: VGA.silver,
  silverLight: MIX.silverLight,
  paper: C.paper,
  text: C.text,
  reward: C.reward,
  danger: C.danger,
  prop: C.prop,
  heal: VGA.magenta,
  gold: VGA.yellow,
  track: VGA.black,
  trackEdge: VGA.gray,
} as const;

/* ------------------------------- pixel art ------------------------------- */

/**
 * 9x7 helmet-and-shoulders stamps. Side 0 wears a round crested helm, side 1 a
 * horned one, so the two squads read apart by silhouette.
 */
const HELMETS: readonly (readonly string[])[] = [
  [
    "...WWW...",
    "..HHHHH..",
    ".HHHHHHH.",
    ".HH...HH.",
    "..HHHHH..",
    ".HHHHHHH.",
    "HH.HHH.HH",
  ],
  [
    "H..HHH..H",
    "HH.HHH.HH",
    ".HHHHHHH.",
    ".HH...HH.",
    "..HHHHH..",
    ".HHHHHHH.",
    "HH.HHH.HH",
  ],
];

/** Base emblems: a shield for the left keep, a spiked crest for the right. */
const EMBLEMS: readonly (readonly string[])[] = [
  [
    "XXXXXXX",
    "XWWWWWX",
    "XWWWWWX",
    "XWWWWWX",
    ".XWWWX.",
    "..XWX..",
    "...X...",
  ],
  [
    "X.....X",
    "XX...XX",
    ".XXXXX.",
    "XXXXXXX",
    ".XXXXX.",
    "..XXX..",
    "...X...",
  ],
];

const MARK_SQUARE: readonly string[] = ["XXX", "XXX", "XXX"];
const MARK_DIAMOND: readonly string[] = [".X.", "XXX", ".X."];

/** Lane glyphs: block, cross, hollow diamond - one per battle lane. */
const LANE_MARKS: readonly (readonly string[])[] = [
  ["XX", "XX"],
  [".X.", "XXX", ".X."],
  [".X.", "X.X", ".X."],
];

/**
 * Discrete fade for effects: three palette steps instead of an alpha ramp.
 * Returns 0 once the effect should stop drawing entirely.
 */
function fadeStep(p: number): number {
  if (p < 0.34) return ART.white;
  if (p < 0.67) return ART.silverLight;
  if (p < 0.85) return ART.prop;
  return 0;
}

interface Projection {
  s: number;
  groundY: number;
  viewW: number;
}

interface Star {
  x: number;
  y: number;
  size: number;
  bright: boolean;
}

interface DragState {
  x: number;
  cam: number;
  moved: boolean;
}

export interface StickmanSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

export class StickmanWarScene extends Phaser.Scene {
  readonly session: StickmanSession;

  private readonly shell: GameShell;
  private readonly hooks: StickmanSceneHooks;

  private groundTile: Phaser.GameObjects.TileSprite | null = null;
  private bgG: Phaser.GameObjects.Graphics | null = null;
  private entityG: Phaser.GameObjects.Graphics | null = null;
  private fxG: Phaser.GameObjects.Graphics | null = null;
  private bannerText: Phaser.GameObjects.Text | null = null;
  private toastText: Phaser.GameObjects.Text | null = null;
  private hintText: Phaser.GameObjects.Text | null = null;
  private readonly baseLabels: Phaser.GameObjects.Text[] = [];
  private readonly baseHpTexts: Phaser.GameObjects.Text[] = [];
  private readonly gateLabels: Phaser.GameObjects.Text[] = [];
  private readonly coinTexts: Phaser.GameObjects.Text[] = [];

  private projection: Projection = { s: 1, groundY: GROUND, viewW: 920 };
  private readonly stars: Star[];
  private camX = 0;
  private camT = 0;
  private padDir = 0;
  private keyDir = 0;
  private drag: DragState | null = null;
  private minimap: { x: number; y: number; w: number; h: number } | null = null;
  private bgKey = "";
  private hudAcc = 0;
  private clockMs = 0;
  private toast: { text: string; until: number } | null = null;
  private padVisible = false;
  private lastPhase: SimState["phase"] = "ready";

  constructor(shell: GameShell, hooks: StickmanSceneHooks) {
    super("stickman-war");
    this.shell = shell;
    this.hooks = hooks;
    const r = rng(7);
    this.stars = Array.from({ length: 70 }, () => ({
      x: r() * 2200,
      y: r() * 170,
      size: r() * 1.2 + 0.5,
      bright: r() < 0.3,
    }));
    this.session = new StickmanSession({
      onEnd: (result) => this.showResult(result),
      onHud: () => this.updateHud(),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(ART.sky);
    this.groundTile = this.add
      .tileSprite(
        0,
        0,
        this.scale.width,
        this.scale.height,
        patternTexture(this, "stickman-war-ground", ART.groundDeep, ART.ground, DITHER.check25, 4),
      )
      .setOrigin(0, 0);
    this.bgG = this.add.graphics();
    this.entityG = this.add.graphics();
    this.fxG = this.add.graphics();

    this.bannerText = this.add
      .text(0, 0, "", pixelTextStyle(16, hex(ART.text), { family: "display" }))
      .setOrigin(0.5, 0.5)
      .setVisible(false);
    this.toastText = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(ART.ink), { bold: true }))
      .setOrigin(0.5, 0)
      .setVisible(false);
    this.hintText = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(ART.silverLight)))
      .setOrigin(0, 1);
    for (let i = 0; i < 2; i += 1) {
      this.baseLabels.push(
        this.add.text(0, 0, "", pixelTextStyle(12, hex(ART.text), { bold: true })).setOrigin(0.5, 1),
      );
      this.baseHpTexts.push(
        this.add.text(0, 0, "", pixelTextStyle(12, hex(ART.text), { bold: true })).setOrigin(0.5, 0),
      );
      this.gateLabels.push(
        this.add.text(0, 0, "", pixelTextStyle(12, hex(ART.text), { bold: true })).setOrigin(0.5, 1),
      );
    }
    for (let i = 0; i < 6; i += 1) {
      this.coinTexts.push(
        this.add
          .text(0, 0, "", pixelTextStyle(12, hex(ART.gold), { bold: true }))
          .setOrigin(0.5, 1)
          .setVisible(false),
      );
    }

    this.padVisible = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
    this.shell.setPadsVisible(this.padVisible);
    this.layout();
    this.resetCam();
    this.bindInput();
    this.updateHud();
    this.lastPhase = this.session.phase;
    this.toastSide();

    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.input.off("pointerdown", this.handlePointerDown, this);
      this.input.off("pointermove", this.handlePointerMove, this);
      this.input.off("pointerup", this.handlePointerUp, this);
      this.input.off("pointerupoutside", this.handlePointerUp, this);
      this.input.off("wheel", this.handleWheel, this);
      this.input.keyboard?.off("keydown", this.handleKeyDown, this);
      this.input.keyboard?.off("keyup", this.handleKeyUp, this);
      window.removeEventListener("blur", this.handleBlur);
    });
  }

  update(_time: number, delta: number): void {
    this.clockMs += delta;
    const dt = Math.min(0.1, delta / 1000);
    this.pollPad();
    const frozen = this.shell.isPaused() || this.shell.isDialogOpen();
    if (!frozen) this.session.advance(dt);
    this.syncPhase();
    this.updateCam(dt);
    this.render();
    this.updateToast();
    this.hudAcc += delta;
    if (this.hudAcc >= HUD_INTERVAL_MS) {
      this.hudAcc = 0;
      this.updateHud();
    }
  }

  /* ------------------------------ public API ------------------------------ */

  setPaused(_paused: boolean): void {
    /* The shell overlay freezes the sim through shell.isPaused(); keeping the
       Phaser scene alive lets Space/P/Esc still toggle the pause. */
  }

  restartLevel(): void {
    if (this.session.onlineMode) {
      this.toastMsg("Room online: mulai ulang lewat room.");
      return;
    }
    this.closeDialogs();
    this.session.restart();
    this.resetView();
    this.toastSide();
  }

  /** Pause menu: wipe progress and start the campaign over. */
  newGame(): void {
    if (this.session.onlineMode) {
      this.toastMsg("Room online: mulai ulang lewat room.");
      return;
    }
    this.closeDialogs();
    this.session.newGame();
    this.resetView();
    this.toastSide();
  }

  nextLevel(): void {
    this.closeDialogs();
    this.session.next();
    this.resetView();
    this.toastSide();
  }

  previousLevel(): void {
    this.closeDialogs();
    this.session.previous();
    this.resetView();
    this.toastSide();
  }

  loadLevel(index: number): void {
    this.closeDialogs();
    if (this.session.goTo(index)) {
      // Practice run: a jumped level never saves progress, best or unlocks.
      this.session.sim.cheated = true;
      this.resetView();
      this.toastSide();
    }
  }

  /** Level block for the shared cheat menu. */
  cheatLevels(): CheatLevelNav {
    const session = this.session;
    if (session.onlineMode) {
      return {
        level: session.levelIndex,
        disabled: true,
        hint: "Cheats are disabled in online rooms.",
        select: () => undefined,
        next: () => undefined,
        prev: () => undefined,
      };
    }
    return {
      level: session.levelIndex,
      max: MAX_LEVEL,
      hint: `Levels 1-${CAMPAIGN_LEVELS} campaign, 101+ endless. Jumps are practice runs.`,
      select: (level) => this.loadLevel(level),
      next: () => this.loadLevel(session.levelIndex + 1),
      prev: () => this.loadLevel(session.levelIndex - 1),
    };
  }

  toggleSpeed(): void {
    const speed = this.session.toggleSpeed();
    this.toastMsg(`Kecepatan ${speed}x`);
    this.updateHud();
  }

  toggleHint(): void {
    this.session.toggleHint();
    this.updateHud();
  }

  toggleFollow(): void {
    const follow = this.session.toggleFollow();
    this.toastMsg(follow ? "Kamera auto" : "Kamera manual");
  }

  applyCheat(key: Parameters<StickmanSession["applyCheat"]>[0]): void {
    const message = this.session.applyCheat(key);
    if (message) this.toastMsg(message);
    this.updateHud();
  }

  private resetView(): void {
    this.camX = 0;
    this.camT = 0;
    this.bgKey = "";
    this.lastPhase = this.session.phase;
    this.resetCam();
  }

  /* -------------------------------- input -------------------------------- */

  private bindInput(): void {
    this.input.on("pointerdown", this.handlePointerDown, this);
    this.input.on("pointermove", this.handlePointerMove, this);
    this.input.on("pointerup", this.handlePointerUp, this);
    this.input.on("pointerupoutside", this.handlePointerUp, this);
    this.input.on("wheel", this.handleWheel, this);
    this.input.keyboard?.on("keydown", this.handleKeyDown, this);
    this.input.keyboard?.on("keyup", this.handleKeyUp, this);
    window.addEventListener("blur", this.handleBlur);
  }

  private readonly handleBlur = (): void => {
    this.keyDir = 0;
  };

  private readonly handlePointerDown = (pointer: Phaser.Input.Pointer): void => {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    this.drag = { x: pointer.x, cam: this.camT, moved: false };
  };

  private readonly handlePointerMove = (pointer: Phaser.Input.Pointer): void => {
    const drag = this.drag;
    if (!drag) return;
    const dx = pointer.x - drag.x;
    if (Math.abs(dx) > 4) drag.moved = true;
    if (drag.moved) {
      this.session.follow = false;
      this.camT = clamp(drag.cam - dx, 0, Math.max(0, 1800 - this.projection.viewW));
    }
  };

  private readonly handlePointerUp = (pointer: Phaser.Input.Pointer): void => {
    const drag = this.drag;
    this.drag = null;
    if (!drag || drag.moved) return;
    const mm = this.minimap;
    if (mm && pointer.x >= mm.x && pointer.x <= mm.x + mm.w && pointer.y >= mm.y - 4 && pointer.y <= mm.y + mm.h + 6) {
      this.session.follow = false;
      this.camT = clamp(((pointer.x - mm.x) / mm.w) * 1800 - this.projection.viewW / 2, 0, 1800 - this.projection.viewW);
      return;
    }
    if (this.session.phase === "ready") this.startBattle();
  };

  private readonly handleWheel = (_pointer: Phaser.Input.Pointer, _over: unknown, dx: number, dy: number): void => {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    this.session.follow = false;
    this.camT = clamp(this.camT + (dy + dx) * 0.9, 0, Math.max(0, 1800 - this.projection.viewW));
  };

  private readonly handleKeyDown = (event: KeyboardEvent): void => {
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (this.shell.isDialogOpen()) return;
    const code = event.code;
    if (event.repeat) return;
    switch (code) {
      case "Digit1":
      case "Numpad1":
        event.preventDefault();
        this.tryBuy("sword");
        break;
      case "Digit2":
      case "Numpad2":
        event.preventDefault();
        this.tryBuy("archer");
        break;
      case "Digit3":
      case "Numpad3":
        event.preventDefault();
        this.tryBuy("shield");
        break;
      case "Digit4":
      case "Numpad4":
        event.preventDefault();
        this.tryBuy("medic");
        break;
      case "Enter":
        event.preventDefault();
        this.handleEnter();
        break;
      case "Space":
        event.preventDefault();
        this.shell.togglePause();
        break;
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
      case "KeyF":
        event.preventDefault();
        this.toggleFollow();
        break;
      case "KeyI":
        event.preventDefault();
        this.toggleHint();
        break;
      case "KeyT":
        event.preventDefault();
        this.toggleSpeed();
        break;
      case "ArrowLeft":
      case "KeyA":
        event.preventDefault();
        this.keyDir = -1;
        break;
      case "ArrowRight":
      case "KeyD":
        event.preventDefault();
        this.keyDir = 1;
        break;
      default:
        break;
    }
  };

  private readonly handleKeyUp = (event: KeyboardEvent): void => {
    if ((event.code === "ArrowLeft" || event.code === "KeyA") && this.keyDir === -1) this.keyDir = 0;
    if ((event.code === "ArrowRight" || event.code === "KeyD") && this.keyDir === 1) this.keyDir = 0;
  };

  private handleEnter(): void {
    if (this.session.phase === "ready") {
      this.startBattle();
      return;
    }
    if (this.session.phase === "ended") {
      if (this.session.sim.winner === this.session.playerArmy) this.nextLevel();
      else this.restartLevel();
    }
  }

  private pollPad(): void {
    this.padDir = this.shell.isControlDown(0, "right") ? 1 : this.shell.isControlDown(0, "left") ? -1 : 0;
    const buys: Array<[UnitKey, string]> = [
      ["sword", "sword"],
      ["archer", "archer"],
      ["shield", "shield"],
      ["medic", "medic"],
    ];
    const frozen = this.shell.isPaused() || this.shell.isDialogOpen();
    for (const [key, control] of buys) {
      if (this.shell.consumePress(0, control)) {
        if (!frozen) this.tryBuy(key);
      }
    }
    if (this.shell.consumePress(0, "speed") && !frozen) this.toggleSpeed();
    if (this.shell.consumePress(0, "hint") && !frozen) this.toggleHint();
  }

  private startBattle(): void {
    if (this.session.phase !== "ready") return;
    this.session.start();
    const first = this.session.sim.initiative === this.session.playerArmy;
    this.toastMsg(first ? "Undian: KAMU jalan duluan! +1 Swordman gratis." : "Undian: lawan jalan duluan. Siapkan pertahanan!");
    this.lastPhase = this.session.phase;
  }

  private tryBuy(key: UnitKey): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    if (this.session.phase === "ready") this.startBattle();
    if (this.session.phase !== "play") return;
    const sim = this.session.sim;
    const my = this.session.playerArmy;
    if (countArmy(sim.units, my) >= CAP) {
      this.toastMsg(`Pasukan penuh (${CAP}).`);
      return;
    }
    if (sim.gold[my] < UNITS[key].cost) {
      this.toastMsg(`Emas kurang untuk ${UNITS[key].name}.`);
      return;
    }
    this.session.buy(key);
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
    if (this.shell.isDialogOpen("help")) return;
    this.hooks.onCheats();
  }

  private closeDialogs(): void {
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.shell.hideDialog("levels");
    this.shell.hideDialog("result");
  }

  /* -------------------------------- camera -------------------------------- */

  private resetCam(): void {
    const my = this.session.playerArmy;
    const dir = my === 0 ? 1 : -1;
    this.camT = clamp((BASE_X[my] ?? 0) + dir * 180 - this.projection.viewW / 2, 0, Math.max(0, 1800 - this.projection.viewW));
    this.camX = this.camT;
    this.session.follow = true;
  }

  private frontline(): number {
    let max0 = -1e9;
    let min1 = 1e9;
    let a0 = false;
    let a1 = false;
    for (const u of this.session.sim.units) {
      if (u.army === 0) {
        a0 = true;
        if (u.x > max0) max0 = u.x;
      } else {
        a1 = true;
        if (u.x < min1) min1 = u.x;
      }
    }
    if (a0 && a1) return (max0 + min1) / 2;
    if (a0) return max0;
    if (a1) return min1;
    const my = this.session.playerArmy;
    return (BASE_X[my] ?? 0) + (my === 0 ? 160 : -160);
  }

  private updateCam(dt: number): void {
    const viewW = this.projection.viewW;
    if (this.padDir || this.keyDir) {
      this.session.follow = false;
      this.camT += (this.padDir + this.keyDir) * 560 * dt;
    } else if (this.session.follow) {
      this.camT = this.frontline() - viewW / 2;
    }
    this.camT = clamp(this.camT, 0, Math.max(0, 1800 - viewW));
    this.camX += (this.camT - this.camX) * Math.min(1, dt * 5);
  }

  private layout(): void {
    const width = this.scale.width;
    const height = this.scale.height;
    const viewW = width < 680 ? 640 : 920;
    const s = Math.max(0.2, width / viewW);
    const groundY = Math.max(height * 0.5, height - 60 * s);
    this.projection = { s, groundY, viewW };
    this.hintText?.setWordWrapWidth(Math.max(120, width - 20));
    this.camX = clamp(this.camX, 0, Math.max(0, 1800 - viewW));
    this.camT = clamp(this.camT, 0, Math.max(0, 1800 - viewW));
    this.bgKey = "";
  }

  /* ------------------------------- projection ------------------------------ */

  private sx(x: number): number {
    return (x - this.camX) * this.projection.s;
  }

  private sy(y: number): number {
    return this.projection.groundY - (GROUND - y) * this.projection.s;
  }

  /* ------------------------------- rendering ------------------------------- */

  private render(): void {
    this.drawBackground();
    this.drawEntities();
    this.drawFxLayer();
    this.drawTexts();
  }

  private drawBackground(): void {
    const g = this.bgG;
    if (!g) return;
    const { s, viewW } = this.projection;
    const width = this.scale.width;
    const height = this.scale.height;
    const key = `${this.camX.toFixed(1)}|${s.toFixed(3)}|${width}x${height}`;
    if (key === this.bgKey) return;
    this.bgKey = key;
    g.clear();

    const groundLine = Math.round(this.sy(GROUND));

    // Flat night sky with a stepped haze above the ridge line: no gradient.
    pixelRect(g, 0, 0, width, Math.max(0, groundLine), ART.sky);
    const ridgeLine = Math.max(24, Math.round(this.sy(206)));
    const haze = Math.max(8, Math.round(20 * s));
    ditherFill(g, 0, Math.max(0, ridgeLine - haze), width, haze, ART.sky, ART.horizon, DITHER.check25, 4);

    // Stars: 2px ticks on a fixed grid, two discrete brightness steps.
    for (const st of this.stars) {
      const sx = Math.round((((st.x - this.camX * 0.05) % (viewW + 40) + (viewW + 40)) % (viewW + 40) - 20) * s);
      const y = Math.round(4 + (st.y / 170) * Math.max(10, ridgeLine - 16));
      const size = Math.max(2, Math.round(st.size * s));
      if (st.bright) {
        pixelRect(g, sx, y, size + 2, 2, ART.star);
        pixelRect(g, sx, y - 2, 2, size + 4, ART.star);
      } else {
        pixelRect(g, sx, y, 2, 2, ART.starDim);
      }
    }

    // Moon: flat disc with craters and one stepped rim, no glow.
    const moonX = Math.round(width - 84 * s);
    const moonY = Math.round(Math.max(22, ridgeLine * 0.18));
    const moonR = Math.max(10, Math.round(24 * s));
    pixelEllipseOutline(g, moonX, moonY, moonR + 3, moonR + 3, ART.horizon, 2);
    pixelEllipse(g, moonX, moonY, moonR, moonR, ART.moon);
    pixelEllipse(
      g,
      moonX - Math.round(moonR * 0.35),
      moonY,
      Math.max(2, Math.round(moonR * 0.28)),
      Math.max(2, Math.round(moonR * 0.28)),
      ART.crater,
    );
    pixelRect(g, moonX + Math.round(moonR * 0.35), moonY - Math.round(moonR * 0.3), 3, 3, ART.crater);

    this.drawHills(g, 0.18, 252, 46, ART.hillFar, 1.7);
    this.drawHills(g, 0.38, 288, 34, ART.hillNear, 4.1);
    this.drawTrees(g);

    // The ground itself is the cached dither tile; only the lip and its
    // scratches are redrawn here.
    this.groundTile?.setPosition(0, groundLine).setSize(width, Math.max(1, height - groundLine));
    pixelRect(g, 0, groundLine, width, 2, ART.groundEdge);
    pixelRect(g, 0, groundLine + 2, width, 2, ART.groundDeep);

    const gs = 34;
    const g0 = Math.floor(this.camX / gs) * gs;
    for (let wx = g0; wx < this.camX + viewW + gs; wx += gs) {
      const x = Math.round((wx - this.camX) * s);
      const hh = hash(wx);
      pixelLine(
        g,
        x,
        Math.round(this.sy(GROUND - 8 - hh * 26)),
        x + Math.round(3 * s),
        Math.round(this.sy(GROUND - 3 - hh * 26)),
        ART.groundScratch,
        Math.max(1, Math.round(s)),
      );
    }

    this.drawLanes(g);
  }

  private drawHills(
    g: Phaser.GameObjects.Graphics,
    par: number,
    baseY: number,
    amp: number,
    color: number,
    ph: number,
  ): void {
    const { s, viewW } = this.projection;
    const bottom = Math.round(this.sy(GROUND));
    const points: Array<readonly [number, number]> = [[0, bottom]];
    for (let sx = 0; sx <= viewW; sx += 24) {
      const wx = sx + this.camX * par;
      const y = baseY - (Math.sin(wx * 0.004 + ph) * amp + Math.sin(wx * 0.011 + ph * 2) * amp * 0.4);
      points.push([Math.round(sx * s), Math.round(this.sy(y))]);
    }
    points.push([Math.round(viewW * s), bottom]);
    fillPolygon(g, points, color);
  }

  private drawTrees(g: Phaser.GameObjects.Graphics): void {
    const { s, viewW } = this.projection;
    const par = 0.6;
    const step = 120;
    const ground = this.sy(GROUND);
    const start = Math.floor((this.camX * par) / step) * step;
    for (let wx = start; wx < this.camX * par + viewW + step; wx += step) {
      const hh = hash(wx);
      const sx = Math.round((wx - this.camX * par) * s);
      const th = (34 + hh * 44) * s;
      if (hh > 0.35) {
        fillPolygon(
          g,
          [
            [sx, Math.round(ground - th)],
            [Math.round(sx - (12 + hh * 8) * s), Math.round(ground)],
            [Math.round(sx + (12 + hh * 8) * s), Math.round(ground)],
          ],
          ART.tree,
        );
      } else {
        pixelRect(g, Math.round(sx - 5 * s), Math.round(ground - th * 0.6), Math.max(2, Math.round(10 * s)), Math.max(2, Math.round(th * 0.6)), ART.tree);
        pixelRect(g, Math.round(sx - 8 * s), Math.round(ground - th * 0.6 - 5 * s), Math.max(2, Math.round(16 * s)), Math.max(2, Math.round(5 * s)), ART.treeDeep);
      }
    }
  }

  /** Dashed lane guides between the two spawn gates. */
  private drawLanes(g: Phaser.GameObjects.Graphics): void {
    const { s, viewW } = this.projection;
    const step = 26;
    const start = Math.floor(this.camX / step) * step;
    for (let lane = 0; lane < 3; lane += 1) {
      const y = Math.round(this.sy(laneY(lane)));
      const color = lane === 1 ? ART.groundScratch : ART.groundDeep;
      for (let wx = start; wx < this.camX + viewW + step; wx += step) {
        if (wx < (SPAWN_X[0] ?? 0) || wx > (SPAWN_X[1] ?? 0)) continue;
        const x = Math.round((wx - this.camX) * s);
        pixelRect(g, x, y, Math.max(2, Math.round(8 * s)), 1, color);
      }
    }
  }

  private drawEntities(): void {
    const g = this.entityG;
    if (!g) return;
    g.clear();
    this.drawGate(g, 0);
    this.drawGate(g, 1);
    this.drawBase(g, 0, this.clockMs);
    this.drawBase(g, 1, this.clockMs);
    const units = this.session.sim.units.slice().sort((a, b) => b.lane - a.lane || a.x - b.x);
    for (const u of units) this.drawUnit(g, u);
  }

  /** Spawn gate: a beveled post, a side pennant and the three lane glyphs. */
  private drawGate(g: Phaser.GameObjects.Graphics, army: Army): void {
    const s = this.projection.s;
    const gx = Math.round(this.sx(SPAWN_X[army] ?? 0));
    if (gx < -80 * s || gx > this.scale.width + 80 * s) {
      this.gateLabels[army]?.setVisible(false);
      return;
    }
    const col = SIDE[army];
    const bottom = Math.round(this.projection.groundY);
    const top = Math.round(this.sy(GROUND - 44));
    const poleW = Math.max(4, Math.round(6 * s));
    const dir = army === 0 ? 1 : -1;

    hardShadow(g, Math.round(gx - poleW / 2), top, poleW, bottom - top, Math.max(2, Math.round(2 * s)), ART.ink);
    bevelRect(g, Math.round(gx - poleW / 2), top, poleW, Math.max(2, bottom - top), {
      fill: SIDE_DEEP[army],
      light: col,
      dark: ART.ink,
      thickness: 2,
    });
    fillPolygon(
      g,
      [
        [gx, top],
        [Math.round(gx + dir * 18 * s), Math.round(top + 4 * s)],
        [gx, Math.round(top + 12 * s)],
      ],
      col,
    );

    const markScale = Math.max(1, Math.round(s));
    for (let lane = 0; lane < 3; lane += 1) {
      stampSprite(g, LANE_MARKS[lane] ?? MARK_SQUARE, { X: col }, gx + dir * Math.round(10 * s), Math.round(this.sy(laneY(lane) - 4)), markScale);
    }

    const label = this.gateLabels[army];
    if (label) {
      const name = army === this.session.playerArmy ? "GATE KAMU" : this.session.onlineMode ? "GATE LAWAN" : "GATE BOT";
      label
        .setText(`${name} \u00b7 3 LANE`)
        .setColor(hex(col))
        .setOrigin(dir > 0 ? 0 : 1, 1)
        .setPosition(gx + dir * Math.round(8 * s), top - 6)
        .setVisible(true);
    }
  }

  private drawBase(g: Phaser.GameObjects.Graphics, army: Army, now: number): void {
    const s = this.projection.s;
    const bx = Math.round(this.sx(BASE_X[army] ?? 0));
    if (bx < -140 * s || bx > this.scale.width + 140 * s) {
      this.baseLabels[army]?.setVisible(false);
      this.baseHpTexts[army]?.setVisible(false);
      return;
    }
    const base = this.session.sim.bases[army];
    const col = SIDE[army];
    const w = Math.max(24, Math.round(76 * s));
    const hh = Math.max(24, Math.round(96 * s));
    const x0 = bx - Math.floor(w / 2);
    const y0 = this.projection.groundY - hh;
    const groundY = this.projection.groundY;
    const dead = base.hp <= 0;
    const fill = BASE_FILL[army];
    const fillDeep = BASE_DEEP[army];
    const edge = dead ? ART.prop : col;
    const thick = Math.max(2, Math.round(2 * s));

    hardShadow(g, x0, y0, w, hh, Math.max(2, Math.round(3 * s)), ART.ink);
    if (dead) ditherFill(g, x0, y0, w, hh, fillDeep, ART.ink, DITHER.check50, 4);
    else ditherFill(g, x0, y0, w, hh, fill, fillDeep, DITHER.check25, 4);
    bevelRect(g, x0, y0, w, hh, { light: edge, dark: ART.ink, thickness: thick });

    // Roof silhouette: crenellated keep on the left, stepped ziggurat on the right.
    if (!dead) {
      if (army === 0) {
        for (let i = 0; i < 3; i += 1) {
          pixelRect(g, x0 + Math.round((4 + i * 26) * s), y0 - Math.round(8 * s), Math.round(14 * s), Math.round(8 * s), col);
        }
      } else {
        for (let i = 0; i < 3; i += 1) {
          const stepH = Math.round((6 + (i === 1 ? 8 : 0)) * s);
          pixelRect(g, x0 + Math.round((5 + i * 23) * s), y0 - stepH, Math.round(16 * s), stepH, col);
        }
      }
    } else {
      for (let i = 0; i < 5; i += 1) {
        const rw = Math.round((8 + ((i * 7) % 14)) * s);
        pixelRect(g, x0 + Math.round(i * 15 * s), y0 - Math.round(((i * 5) % 9) * s), rw, Math.round(6 * s), ART.groundDeep);
      }
    }

    // Gate opening: half arch over a straight mouth.
    const archR = Math.max(4, Math.round(11 * s));
    pixelEllipse(g, bx, groundY - Math.round(10 * s), archR, archR, ART.ink);
    pixelRect(g, bx - archR, groundY - Math.round(10 * s), archR * 2, Math.round(10 * s), ART.ink);
    pixelRect(g, bx - archR, groundY - Math.round(10 * s), archR * 2, Math.max(1, Math.round(2 * s)), col);

    // Emblem stamped above the gate; shape codes the side.
    stampSprite(
      g,
      EMBLEMS[army] ?? MARK_SQUARE,
      { X: dead ? ART.prop : col, W: ART.white },
      bx,
      y0 + Math.round(24 * s),
      Math.max(1, Math.round(1.4 * s)),
    );

    // Flag pole and waving pennant pointing at the battlefield.
    const poleX = bx + (army === 0 ? Math.round(18 * s) : -Math.round(18 * s));
    const poleTop = y0 - Math.round(34 * s);
    pixelLine(g, poleX, y0, poleX, poleTop, col, Math.max(1, Math.round(2 * s)));
    const wave = Math.round(Math.sin(now * 0.004 + army * 2) * 3 * s);
    fillPolygon(
      g,
      [
        [poleX, poleTop],
        [Math.round(poleX + (army === 0 ? 20 : -20) * s), Math.round(poleTop + 4 * s + wave)],
        [poleX, Math.round(poleTop + 10 * s)],
      ],
      col,
    );

    // Damage cracks become stepped dark lines once the base is below 40%.
    if (!dead && base.hp / base.max < 0.4) {
      const crack = Math.max(1, Math.round(1.5 * s));
      pixelLine(g, bx - Math.round(20 * s), y0 + Math.round(14 * s), bx - Math.round(8 * s), y0 + Math.round(30 * s), ART.ink, crack);
      pixelLine(g, bx - Math.round(8 * s), y0 + Math.round(30 * s), bx - Math.round(16 * s), y0 + Math.round(46 * s), ART.ink, crack);
      pixelLine(g, bx + Math.round(14 * s), y0 + Math.round(20 * s), bx + Math.round(6 * s), y0 + Math.round(40 * s), ART.ink, crack);
    }

    const label = this.baseLabels[army];
    if (label) {
      label
        .setText(army === this.session.playerArmy ? "KAMU" : this.session.onlineMode ? "LAWAN" : "BOT")
        .setColor(hex(col))
        .setPosition(bx, y0 - Math.round(52 * s))
        .setVisible(true);
    }

    // Base HP: sunken track, twelve segments, colour stepped by damage.
    const bw = Math.max(30, Math.round(76 * s));
    const bh = Math.max(6, Math.round(8 * s));
    const barX = bx - Math.floor(bw / 2);
    const barY = y0 - Math.round(48 * s);
    wellRect(g, barX - 2, barY - 2, bw + 4, bh + 4, ART.track, {
      light: ART.trackEdge,
      dark: ART.ink,
      thickness: 1,
    });
    const segs = 12;
    const gap = 1;
    const segW = Math.max(1, Math.floor((bw - gap * (segs - 1)) / segs));
    const ratio = clamp(base.hp / base.max, 0, 1);
    for (let i = 0; i < segs; i += 1) {
      const filled = ratio * segs > i + 0.001;
      const color = ratio <= 0.25 ? ART.danger : col;
      pixelRect(g, barX + i * (segW + gap), barY, segW, bh, filled ? color : ART.groundDeep);
    }
    const hpText = this.baseHpTexts[army];
    if (hpText) {
      hpText
        .setText(`${Math.max(0, Math.ceil(base.hp))}/${base.max}`)
        .setColor(hex(ratio <= 0.25 ? ART.danger : ART.text))
        .setPosition(bx, barY + bh + Math.max(2, Math.round(3 * s)))
        .setVisible(true);
    }

    // Army occupancy as a segmented ladder beside the keep.
    const count = countArmy(this.session.sim.units, army);
    const pipW = Math.max(4, Math.round(6 * s));
    const pipH = Math.max(2, Math.round(4 * s));
    const pipX = army === 0 ? x0 - pipW - Math.round(4 * s) : x0 + w + Math.round(4 * s);
    for (let i = 0; i < CAP; i += 1) {
      pixelRect(g, pipX, groundY - pipH - Math.round(i * (pipH + 2)), pipW, pipH, i < count ? col : ART.groundDeep);
    }
  }

  private drawUnit(g: Phaser.GameObjects.Graphics, u: SimUnit): void {
    const s = this.projection.s;
    const ox = this.sx(u.x);
    if (ox < -40 * s || ox > this.scale.width + 40 * s) return;
    const sc = (1 - u.lane * 0.05) * s;
    const oy = this.sy(laneY(u.lane));
    const X = (v: number): number => Math.round(ox + v * sc);
    const Y = (v: number): number => Math.round(oy + v * sc);
    const col = SIDE[u.army];
    const acc = snapToPalette(UNITS[u.key].accent);
    const d = u.dir;
    const slash = Math.sin(clamp(u.swing, 0, 1) * Math.PI);
    const bob = Math.abs(Math.sin(u.walk * 2)) * 1.3;
    const leg = Math.sin(u.walk) * 5;
    const limb = Math.max(2, Math.round(2.2 * sc));

    // Flat lane shadow.
    pixelEllipse(g, X(0), Y(1), Math.max(3, Math.round(7 * sc)), Math.max(1, Math.round(2 * sc)), ART.ink);

    // Helmet stamp: side 0 crest, side 1 horns.
    stampSprite(
      g,
      HELMETS[u.army] ?? HELMETS[0] ?? [],
      { H: col, W: ART.white },
      X(0),
      Y(-33 - bob),
      Math.max(1, Math.round(1.8 * sc)),
    );

    // Torso and animated legs.
    pixelLine(g, X(0), Y(-26 - bob), X(0), Y(-13), col, limb);
    pixelLine(g, X(0), Y(-13), X(-4 + leg), Y(0), col, limb);
    pixelLine(g, X(0), Y(-13), X(4 - leg), Y(0), col, limb);

    if (u.key === "sword") {
      pixelLine(g, X(0), Y(-22), X(-d * 6), Y(-16), col, limb);
      const tx = d * (13 - 4 * slash);
      const ty = -27 + 14 * slash;
      pixelLine(g, X(0), Y(-22), X(d * 5), Y(-20), acc, limb);
      pixelLine(g, X(d * 5), Y(-20), X(tx), Y(ty), acc, limb);
      if (slash > 0.35) {
        pixelLine(g, X(d * 5), Y(-20), X(tx), Y(ty - 7), ART.white, Math.max(1, limb - 1));
      }
    } else if (u.key === "archer") {
      const bx = d * 9;
      pixelLine(g, X(0), Y(-22), X(bx), Y(-24), col, limb);
      const cx = X(bx);
      const cy = Y(-24);
      const r = Math.max(4, Math.round(7 * sc));
      const thin = Math.max(1, limb - 1);
      let prev: readonly [number, number] | null = null;
      for (let i = 0; i <= 5; i += 1) {
        const a = d > 0 ? -1.15 + (2.3 / 5) * i : Math.PI + 1.15 - (2.3 / 5) * i;
        const pt = [Math.round(cx + Math.cos(a) * r), Math.round(cy + Math.sin(a) * r)] as const;
        if (prev) pixelLine(g, prev[0], prev[1], pt[0], pt[1], acc, thin);
        prev = pt;
      }
      const ex = bx + Math.cos(1.15) * 7 * d;
      const ey1 = -24 - Math.sin(1.15) * 7;
      const ey2 = -24 + Math.sin(1.15) * 7;
      const pull = d * (9 - 5 * slash);
      pixelLine(g, X(ex), Y(ey1), X(pull), Y(-24), ART.white, thin);
      pixelLine(g, X(pull), Y(-24), X(ex), Y(ey2), ART.white, thin);
      if (slash > 0.3) {
        pixelLine(g, X(pull), Y(-24), X(d * 16), Y(-24), ART.white, thin);
      }
    } else if (u.key === "shield") {
      const bash = d * 4 * slash;
      pixelLine(g, X(0), Y(-22), X(d * 7 + bash), Y(-22), col, limb);
      pixelLine(g, X(0), Y(-22), X(-d * 5), Y(-17), col, limb);
      const sx = d > 0 ? 7 + bash : -14 + bash;
      const sw = Math.max(5, Math.round(7 * sc));
      const sh = Math.max(9, Math.round(16 * sc));
      bevelRect(g, X(sx), Y(-30), sw, sh, { fill: MIX.deepGreen, light: acc, dark: ART.ink, thickness: 1 });
    } else {
      pixelLine(g, X(0), Y(-22), X(-d * 6), Y(-17), col, limb);
      pixelLine(g, X(0), Y(-22), X(d * 7), Y(-18), col, limb);
      const mx = X(d * 8);
      const my = Y(-16);
      const mr = Math.max(2, Math.round(4 * sc));
      pixelEllipse(g, mx, my, mr, mr, acc);
      pixelRect(g, mx, my - Math.max(2, Math.round(3 * sc)), Math.max(1, Math.round(1.2 * sc)), Math.max(4, Math.round(6 * sc)), ART.ink);
      pixelRect(g, mx - Math.max(2, Math.round(3 * sc)), my, Math.max(4, Math.round(6 * sc)), Math.max(1, Math.round(1.2 * sc)), ART.ink);
      if (slash > 0.3) {
        const rr = Math.max(3, Math.round((5 + 5 * slash) * sc));
        pixelEllipseOutline(g, mx, my, rr, rr, acc, 1);
      }
    }

    // Segmented unit HP bar in a black track.
    if (u.hp < u.maxHp) {
      const ratio = clamp(u.hp / u.maxHp, 0, 1);
      const bw = Math.max(12, Math.round(16 * sc));
      const bh = Math.max(3, Math.round(3 * sc));
      const bx = X(-8);
      const by = Y(-42);
      pixelRect(g, bx - 1, by - 1, bw + 2, bh + 2, ART.ink);
      const segs = 4;
      const segGap = 1;
      const segW = Math.max(1, Math.floor((bw - segGap * (segs - 1)) / segs));
      for (let i = 0; i < segs; i += 1) {
        const filled = ratio * segs > i + 0.001;
        pixelRect(g, bx + i * (segW + segGap), by, segW, bh, filled ? (ratio <= 0.3 ? ART.danger : col) : ART.groundDeep);
      }
    }
  }

  private drawArrow(g: Phaser.GameObjects.Graphics, a: SimArrow): void {
    const s = this.projection.s;
    const p = clamp(a.t / a.dur, 0, 1);
    const ax = Math.round(this.sx(a.x0 + (a.x1 - a.x0) * p));
    const ay = Math.round(this.sy(a.y0 + (a.y1 - a.y0) * p - Math.sin(p * Math.PI) * 18));
    if (ax < -20 || ax > this.scale.width + 20) return;
    const sg = a.x1 >= a.x0 ? 1 : -1;
    const len = Math.max(4, Math.round(8 * s));
    pixelLine(g, ax - len * sg, ay + Math.max(1, Math.round(3 * s)), ax, ay, ART.gold, Math.max(2, Math.round(2 * s)));
    pixelRect(g, ax - 2, ay - 2, 4, 4, ART.gold);
  }

  private drawFxLayer(): void {
    const g = this.fxG;
    if (!g) return;
    g.clear();
    for (const t of this.coinTexts) t.setVisible(false);
    let coinSlot = 0;

    for (const arrow of this.session.sim.arrows) this.drawArrow(g, arrow);

    for (const f of this.session.sim.fx) {
      const p = clamp(f.t / f.life, 0, 1);
      const x = Math.round(this.sx(f.x));
      const y = Math.round(this.sy(f.y));
      const s = this.projection.s;
      if (f.kind !== "confetti" && (x < -60 * s || x > this.scale.width + 60 * s)) continue;

      if (f.kind === "corpse") {
        this.drawCorpse(g, f, p);
      } else if (f.kind === "confetti") {
        const step = fadeStep(p);
        if (step) {
          const color = p < 0.5 ? snapToPalette(f.color ?? ART.white) : ART.prop;
          pixelRect(g, x - Math.max(1, Math.round(2 * s)), y + Math.round((f.rot ?? 0) * 2 * s), Math.max(2, Math.round(4 * s)), Math.max(2, Math.round((6 - 3 * p) * s)), color);
        }
      } else if (f.kind === "coin") {
        const node = this.coinTexts[coinSlot];
        coinSlot += 1;
        if (node && p < 0.7) {
          node.setText(f.txt ?? "").setPosition(x, Math.round(y - p * 26 * s)).setVisible(true);
        }
      } else if (f.kind === "heal") {
        if (p < 0.8) {
          const color = p < 0.4 ? ART.heal : p < 0.7 ? VGA.magenta : ART.prop;
          const r = Math.max(3, Math.round(6 * s));
          pixelEllipseOutline(g, x, Math.round(y - 12 * p * s), r, r, color, Math.max(1, Math.round(2 * s)));
          const cx = x;
          const cy = Math.round(y - 16 * s - 12 * p * s);
          pixelRect(g, cx - Math.max(1, Math.round(1.3 * s)), cy, Math.max(2, Math.round(2.6 * s)), Math.max(4, Math.round(8 * s)), color);
          pixelRect(g, cx - Math.max(2, Math.round(4 * s)), cy + Math.max(1, Math.round(2.5 * s)), Math.max(4, Math.round(8 * s)), Math.max(2, Math.round(2.6 * s)), color);
        }
      } else if (f.kind === "clash") {
        if (p < 0.75) {
          const color = p < 0.4 ? ART.white : ART.prop;
          const r1 = (3 + 9 * p) * s;
          const r2 = r1 + 5 * s;
          for (let i = 0; i < 4; i += 1) {
            const a = (i * Math.PI) / 2 + Math.PI / 8;
            pixelLine(
              g,
              x + Math.cos(a) * r1,
              y + Math.sin(a) * r1,
              x + Math.cos(a) * r2,
              y + Math.sin(a) * r2,
              color,
              Math.max(2, Math.round(2 * s)),
            );
          }
        }
      } else if (f.kind === "basehit") {
        if (p < 0.8) {
          const color = p < 0.5 ? snapToPalette(f.color ?? ART.danger) : ART.prop;
          const rr = Math.max(3, Math.round((5 + 18 * p) * s));
          pixelEllipseOutline(g, x, y, rr, rr, color, Math.max(2, Math.round(2.5 * s)));
        }
      } else {
        const step = fadeStep(p);
        if (step) {
          const rr = Math.max(2, Math.round((f.kind === "spark" ? 2 + 6 * p : 4 + 16 * p) * s));
          pixelEllipseOutline(g, x, y, rr, rr, step, Math.max(1, Math.round(2 * s)));
        }
      }
    }

    this.drawMinimap(g);

    // Toast: raised silver plate with a hard shadow behind the label.
    if (this.toast && this.toast.until > this.clockMs) {
      const tw = Math.max(140, this.toast.text.length * 7 + 24);
      const th = 24;
      const tx = Math.round((this.scale.width - tw) / 2);
      const ty = 30;
      hardShadow(g, tx, ty, tw, th, 2, ART.ink);
      bevelRect(g, tx, ty, tw, th, {
        fill: ART.silver,
        light: ART.white,
        dark: ART.groundScratch,
        thickness: 2,
      });
    }
  }

  private drawCorpse(g: Phaser.GameObjects.Graphics, f: SimFx, p: number): void {
    if (p >= 0.85) return;
    const s = this.projection.s;
    const ox = Math.round(this.sx(f.x));
    const oy = Math.round(this.sy(f.y));
    const rot = (f.dir ?? 1) * p * 1.5;
    const cos = Math.cos(rot);
    const sin = Math.sin(rot);
    const P = (px: number, py: number): readonly [number, number] => [
      Math.round(ox + (px * cos - py * sin) * s),
      Math.round(oy + (px * sin + py * cos) * s),
    ];
    const col = p < 0.5 ? SIDE[f.army ?? 0] : ART.prop;
    const limb = Math.max(2, Math.round(2.2 * s));
    const head = P(0, -31);
    pixelEllipseOutline(g, head[0], head[1], Math.max(3, Math.round(4.5 * s)), Math.max(3, Math.round(4.5 * s)), col, limb);
    const pairs: Array<[number, number, number, number]> = [
      [0, -26, 0, -13],
      [0, -13, -5, 0],
      [0, -13, 5, 0],
      [0, -22, -6, -16],
      [0, -22, 6, -16],
    ];
    for (const [x1, y1, x2, y2] of pairs) {
      const a = P(x1, y1);
      const b = P(x2, y2);
      pixelLine(g, a[0], a[1], b[0], b[1], col, limb);
    }
  }

  private drawMinimap(g: Phaser.GameObjects.Graphics): void {
    const width = this.scale.width;
    const w = Math.max(80, Math.min(260, width - 140));
    const h = 12;
    const x = Math.round((width - w) / 2);
    const y = 10;
    this.minimap = { x, y, w, h };
    hardShadow(g, x, y, w, h, 2, ART.ink);
    wellRect(g, x, y, w, h, ART.skyDeep, { light: ART.trackEdge, dark: ART.ink, thickness: 1 });
    for (const a of [0, 1] as const) {
      const px = Math.round(x + ((BASE_X[a] ?? 0) / 1800) * w);
      stampSprite(g, a === 0 ? MARK_SQUARE : MARK_DIAMOND, { X: SIDE[a] }, px, y + h / 2, 1);
    }
    for (const u of this.session.sim.units) {
      pixelRect(g, Math.round(x + (u.x / 1800) * w), y + 4 + (u.lane - 1), 2, 2, SIDE[u.army]);
    }
    const vx = Math.round(x + (this.camX / 1800) * w);
    const vw = Math.max(4, Math.round((this.projection.viewW / 1800) * w));
    pixelRect(g, vx, y + 1, vw, 1, ART.white);
    pixelRect(g, vx, y + h - 2, vw, 1, ART.white);
    pixelRect(g, vx, y + 1, 1, h - 2, ART.white);
    pixelRect(g, vx + vw - 1, y + 1, 1, h - 2, ART.white);
  }

  private drawTexts(): void {
    const sim = this.session.sim;
    const s = this.projection.s;
    const zoom = clamp(s, 0.8, 1.4);

    if (this.bannerText) {
      if (this.session.phase === "ready") {
        this.bannerText
          .setVisible(true)
          .setText("SIAP \u2014 Enter / ketuk medan untuk mulai")
          .setColor(hex(ART.text))
          .setFontSize(16)
          .setScale(zoom)
          .setPosition(Math.round(this.scale.width / 2), Math.round(this.projection.groundY - 150 * s));
      } else if (this.session.phase === "ended") {
        const won = sim.winner === this.session.playerArmy;
        this.bannerText
          .setVisible(true)
          .setText(won ? "MENANG!" : "KALAH")
          .setColor(hex(won ? VGA.lime : VGA.red))
          .setFontSize(32)
          .setScale(zoom)
          .setPosition(Math.round(this.scale.width / 2), Math.round(this.projection.groundY - 150 * s));
      } else {
        this.bannerText.setVisible(false);
      }
    }

    if (this.hintText) {
      this.hintText
        .setText(this.session.hintOn ? hintLine(sim, this.session.level) : "")
        .setPosition(10, this.scale.height - 10);
    }
  }

  private updateToast(): void {
    const node = this.toastText;
    if (!node) return;
    if (!this.toast) {
      node.setVisible(false);
      return;
    }
    const left = this.toast.until - this.clockMs;
    if (left <= 0) {
      this.toast = null;
      node.setVisible(false);
      return;
    }
    node
      .setText(this.toast.text)
      .setVisible(true)
      .setPosition(Math.round(this.scale.width / 2), 34);
  }

  private toastMsg(text: string, ms = 2400): void {
    this.toast = { text, until: this.clockMs + ms };
  }

  private toastSide(): void {
    const my = this.session.playerArmy;
    const first = this.session.sim.initiative === my ? "KAMU" : this.session.onlineMode ? "LAWAN" : "BOT";
    this.toastMsg(`Sisi: ${my === 0 ? "KIRI (biru)" : "KANAN (merah)"} \u00b7 giliran pertama: ${first}.`);
  }

  private syncPhase(): void {
    const phase = this.session.phase;
    if (phase === this.lastPhase) return;
    if (phase === "play") this.toastMsg("Bertempur! Rekrut pasukan dengan 1-4.");
    this.lastPhase = phase;
    this.updateHud();
  }

  /* ---------------------------------- HUD ---------------------------------- */

  private updateHud(): void {
    const sim = this.session.sim;
    const my = this.session.playerArmy;
    const foe = (1 - my) as Army;
    this.shell.setChip("level", this.session.onlineMode ? "Online" : this.session.endless ? `E${this.session.levelIndex}` : `${this.session.levelIndex}/${CAMPAIGN_LEVELS}`);
    this.shell.setChip("gold", String(Math.floor(sim.gold[my])));
    this.shell.setChip("base", String(Math.max(0, Math.ceil(sim.bases[my].hp))));
    this.shell.setChip("enemy", String(Math.max(0, Math.ceil(sim.bases[foe].hp))));
    this.shell.setChip("army", `${countArmy(sim.units, my)}/${CAP}`);
    this.shell.setChip("first", sim.initiative === my ? "Kamu" : this.session.onlineMode ? "Lawan" : "BOT");
    this.shell.setChip("best", String(this.session.bestLevel));
    this.shell.setChip("status", this.statusText());
  }

  private statusText(): string {
    const sim = this.session.sim;
    if (sim.phase === "ready") return "Siap";
    if (sim.phase === "play") return sim.speed === 2 ? "Bertempur 2x" : "Bertempur";
    return sim.winner === this.session.playerArmy ? "Menang" : "Kalah";
  }

  private showResult(result: StickmanResult): void {
    this.updateHud();
    const lines: string[] = [
      `Level ${result.level}${result.endless ? "" : `/${CAMPAIGN_LEVELS}`} \u00b7 ${result.name}`,
      result.won ? "Markas lawan rata!" : "Markasmu hancur. Coba komposisi lain!",
      `Kill ${result.kills} \u00b7 Emas didapat ${Math.floor(result.earned)} \u00b7 Waktu ${Math.round(result.time)}s`,
    ];
    if (result.cheated) lines.push("Rekor tidak dicatat (cheat aktif).");
    else if (result.best) lines.push(`Rekor baru: level ${result.level} selesai!`);
    else lines.push(`Rekor: level ${this.session.bestLevel}`);
    if (result.campaignComplete) lines.push("Campaign selesai! Mode endless 101+ terbuka.");

    const stats = h(
      "div",
      { class: "shell-stats" },
      h("div", { class: "shell-stat" }, h("b", { text: "Kill" }), h("span", { text: String(result.kills) })),
      h("div", { class: "shell-stat" }, h("b", { text: "Emas" }), h("span", { text: String(Math.floor(result.earned)) })),
      h("div", { class: "shell-stat" }, h("b", { text: "Waktu" }), h("span", { text: `${Math.round(result.time)}s` })),
    );

    const actions: DialogAction[] = [{ label: "Ulangi", onClick: () => this.restartLevel() }];
    if (result.won) {
      actions.push({
        label: result.level >= CAMPAIGN_LEVELS ? "Mulai endless" : "Level berikutnya",
        variant: "primary",
        onClick: () => this.nextLevel(),
      });
    } else {
      actions.push({ label: "Coba lagi", variant: "primary", onClick: () => this.restartLevel() });
    }

    this.shell.showDialog("result", {
      title: result.won ? "Menang!" : "Kalah",
      wide: true,
      body: h("div", {}, ...lines.map((line) => h("p", { text: line })), stats),
      actions,
    });
  }
}
