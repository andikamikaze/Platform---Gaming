/*
 * Phaser view for Tank Battle. The realtime simulation lives in
 * logic.ts/session.ts; this file draws the arena, tanks, shells, pickups and
 * effects, and turns keyboard, pointer and touch-pad input into a PlayerInput.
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
  hex,
  pixelRect,
  pixelTextStyle,
} from "../../engine/pixel";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import type { GameMenuData } from "../../engine/types";
import { drawTankArt, tankColors, tankThumb } from "./art";
import {
  BH,
  BRICK1,
  BRICK2,
  BUSH,
  BW,
  CELL,
  COLS,
  EMPTY,
  ICE,
  MAX_TIER,
  ROWS,
  STEEL,
  TANK_RADIUS,
  TANK_TYPES,
  WATER,
  WHEEL_COSTS,
  WHEEL_ITEMS,
  castRay,
  idx,
  tankType,
  type Bullet,
  type BulletKind,
  type Pickup,
  type PickupKind,
  type PlayerInput,
  type RTank,
  type WheelItem,
} from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { loadTankChoice, saveTankChoice } from "./loadout";
import { TankSession, MAX_LEVEL, type TankResult } from "./session";

const HUD_INTERVAL_MS = 120;

const C = cartridge("tank-battle");

/** Arena prop colours; the cartridge covers the game's identity. */
const ART = {
  frame: VGA.silver,
  frameLight: VGA.white,
  frameDark: MIX.inkMuted,
  field: C.fieldDeep,
  grid: C.field,
  brick: MIX.brown,
  brickLight: MIX.brownLight,
  brickDark: VGA.maroon,
  steel: VGA.gray,
  steelLight: VGA.silver,
  water: VGA.blue,
  waterDeep: MIX.deepNavy,
  waterWave: VGA.cyan,
  ink: VGA.black,
  aim: VGA.yellow,
  marker: VGA.white,
  danger: VGA.red,
  shadow: MIX.night,
} as const;

const PICKUP_COLORS: Readonly<Record<PickupKind, { light: number; dark: number }>> = {
  star: { light: VGA.yellow, dark: MIX.deepOlive },
  shield: { light: VGA.cyan, dark: MIX.deepTeal },
  repair: { light: VGA.lime, dark: MIX.deepGreen },
  freeze: { light: VGA.white, dark: MIX.deepTeal },
  life: { light: VGA.red, dark: MIX.deepMaroon },
  shovel: { light: VGA.silver, dark: MIX.inkMuted },
  speed: { light: VGA.yellow, dark: MIX.deepOlive },
};

const BULLET_LABELS: Readonly<Record<BulletKind, string>> = {
  mg: "MG",
  shell: "Shell",
  sniper: "Sniper",
  heavy: "Heavy",
  arty: "Splash",
  laser: "Laser",
  flame: "Flame",
  plasma: "Plasma",
};

const WHEEL_LABELS: Readonly<Record<WheelItem, string>> = {
  shield: "SHIELD",
  speed: "SPEED",
  repair: "REPAIR",
  freeze: "FREEZE",
  life: "1UP",
};

const WHEEL_ICONS: Readonly<Record<WheelItem, PickupKind>> = {
  shield: "shield",
  speed: "speed",
  repair: "repair",
  freeze: "freeze",
  life: "life",
};

export interface TankSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
  /** Re-opens the shared main menu (used by the tank selector screens). */
  onMenu: () => void;
}

export class TankBattleScene extends Phaser.Scene {
  readonly session: TankSession;

  private readonly shell: GameShell;
  private readonly hooks: TankSceneHooks;

  private terrainG: Phaser.GameObjects.Graphics | null = null;
  private entityG: Phaser.GameObjects.Graphics | null = null;
  private aimG: Phaser.GameObjects.Graphics | null = null;
  private fxG: Phaser.GameObjects.Graphics | null = null;
  private hintText: Phaser.GameObjects.Text | null = null;
  private logText: Phaser.GameObjects.Text | null = null;
  private readyText: Phaser.GameObjects.Text | null = null;
  private timeText: Phaser.GameObjects.Text | null = null;
  private hpText: Phaser.GameObjects.Text | null = null;
  private ammoText: Phaser.GameObjects.Text | null = null;
  private bannerText: Phaser.GameObjects.Text | null = null;
  private popupTexts: Phaser.GameObjects.Text[] = [];

  private boardScale = 1;
  private originX = 0;
  private originY = 0;
  private padVisible = false;
  private hudAccumulator = 0;
  private lastBaseHp = -1;
  private lastLives = -1;
  /** True while the menu shows the tank selector instead of its home screen. */
  private selecting = false;
  private startTier = 0;
  private readonly thumbCache = new Map<number, string | null>();
  /** Coin wheel overlay state. */
  private wheelOpen = false;
  private wheelIndex = 0;
  private wheelMessage = "";
  private wheelLabels: Phaser.GameObjects.Text[] = [];
  private wheelInfo: Phaser.GameObjects.Text | null = null;

  /** Keyboard keys currently held down. */
  private readonly held = new Set<string>();
  /** Last pointer position in board pixels, kept so aim follows the tank while it moves. */
  private pointerBoard: { x: number; y: number } | null = null;
  private pointerFiring = false;

  constructor(shell: GameShell, hooks: TankSceneHooks) {
    super("tank-battle");
    this.shell = shell;
    this.hooks = hooks;
    this.startTier = loadTankChoice();
    this.session = new TankSession(
      { onHud: () => this.updateHud(), onEnd: (result) => this.showResult(result) },
      { startTier: this.startTier },
    );
  }

  create(): void {
    this.cameras.main.setBackgroundColor(MIX.night);
    this.terrainG = this.add.graphics();
    this.entityG = this.add.graphics();
    this.aimG = this.add.graphics();
    this.fxG = this.add.graphics();

    // Hard 1px text shadow: the pixel-font stand-in for a drop shadow, no blur.
    const shadow = { offsetX: 1, offsetY: 1, color: hex(ART.ink), blur: 0, stroke: true };
    this.logText = this.add
      .text(0, 0, "", { ...pixelTextStyle(12, hex(ART.frameLight)), shadow })
      .setOrigin(0, 0);
    this.hintText = this.add
      .text(0, 0, "", { ...pixelTextStyle(12, hex(ART.aim)), shadow })
      .setOrigin(0, 1);
    this.readyText = this.add
      .text(0, 0, "", {
        ...pixelTextStyle(16, hex(ART.aim), { family: "display", bold: true }),
        shadow,
      })
      .setOrigin(1, 0);
    this.timeText = this.add
      .text(0, 0, "", { ...pixelTextStyle(16, hex(ART.frameLight), { family: "display" }), shadow })
      .setOrigin(0, 1);
    this.hpText = this.add
      .text(0, 0, "", { ...pixelTextStyle(16, hex(ART.marker), { family: "display" }), shadow })
      .setOrigin(1, 1);
    this.ammoText = this.add
      .text(0, 0, "", { ...pixelTextStyle(12, hex(VGA.white)), shadow })
      .setOrigin(0.5, 0);
    this.bannerText = this.add
      .text(0, 0, "", {
        ...pixelTextStyle(24, hex(ART.frameLight), { family: "display", bold: true }),
        shadow,
      })
      .setOrigin(0.5, 0.5);
    this.popupTexts = [];
    for (let i = 0; i < 8; i += 1) {
      this.popupTexts.push(
        this.add
          .text(0, 0, "", { ...pixelTextStyle(12, hex(VGA.yellow)), shadow })
          .setOrigin(0.5, 1)
          .setVisible(false),
      );
    }
    this.wheelLabels = WHEEL_ITEMS.map(() =>
      this.add
        .text(0, 0, "", { ...pixelTextStyle(12, hex(VGA.white)), shadow })
        .setOrigin(0.5, 0)
        .setVisible(false),
    );
    this.wheelInfo = this.add
      .text(0, 0, "", { ...pixelTextStyle(16, hex(ART.aim), { family: "display" }), shadow })
      .setOrigin(0.5, 1)
      .setVisible(false);

    this.padVisible = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
    this.shell.setPadsVisible(this.padVisible);
    this.layout();
    this.bindInput();
    this.updateHud();

    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.input.off("pointerdown", this.handlePointerDown, this);
      this.input.off("pointermove", this.handlePointerMove, this);
      this.input.off("pointerup", this.handlePointerUp, this);
      this.input.keyboard?.off("keydown", this.handleKeyDown, this);
      this.input.keyboard?.off("keyup", this.handleKeyUp, this);
    });
  }

  update(_time: number, delta: number): void {
    const step = Math.min(50, delta);
    const blocked =
      this.shell.isPaused() || this.shell.isDialogOpen() || this.shell.isMainMenuOpen();
    if (blocked && this.wheelOpen) this.closeWheel();
    this.pollPad(blocked);
    if (!blocked && !this.wheelOpen) {
      this.session.tick(step, this.readInput());
      this.trackShake();
    }
    this.render();
    this.hudAccumulator += delta;
    if (this.hudAccumulator >= HUD_INTERVAL_MS) {
      this.hudAccumulator = 0;
      this.updateHud();
    }
  }

  /** Touch-pad edges: wheel open/navigate, hint toggle. */
  private pollPad(blocked: boolean): void {
    if (this.wheelOpen) {
      if (this.shell.consumePress(0, "up") || this.shell.consumePress(0, "left")) this.moveWheel(-1);
      if (this.shell.consumePress(0, "down") || this.shell.consumePress(0, "right")) this.moveWheel(1);
      if (this.shell.consumePress(0, "fire")) this.buyWheelSelection();
      return;
    }
    if (blocked) return;
    if (this.shell.consumePress(0, "wheel")) {
      this.toggleWheel();
      return;
    }
    if (this.shell.consumePress(0, "hint")) this.hint();
  }

  /** Camera kick when the base or a life is lost. */
  private trackShake(): void {
    const state = this.session.state;
    if (this.lastBaseHp >= 0 && state.base.hp < this.lastBaseHp) {
      this.cameras.main.shake?.(140, 0.008);
    }
    if (this.lastLives >= 0 && state.lives < this.lastLives) {
      this.cameras.main.shake?.(220, 0.012);
    }
    this.lastBaseHp = state.base.hp;
    this.lastLives = state.lives;
  }

  /* ------------------------------ public API ------------------------------ */

  setPaused(paused: boolean): void {
    if (paused) {
      this.updateHud();
      this.scene.pause();
    } else {
      this.scene.resume();
      this.updateHud();
    }
  }

  restartLevel(): void {
    this.closeDialogs();
    this.session.restart();
    this.pointerBoard = null;
    this.pointerFiring = false;
    this.lastBaseHp = -1;
    this.lastLives = -1;
    this.updateHud();
  }

  /** Pause menu: wipes progress and starts the campaign over at level 1. */
  newGame(): void {
    this.closeDialogs();
    this.session.newGame();
    this.pointerBoard = null;
    this.pointerFiring = false;
    this.lastBaseHp = -1;
    this.lastLives = -1;
    this.updateHud();
  }

  nextLevel(): void {
    this.closeDialogs();
    this.session.next();
    this.pointerBoard = null;
    this.pointerFiring = false;
    this.lastBaseHp = -1;
    this.lastLives = -1;
    this.updateHud();
  }

  previousLevel(): void {
    this.closeDialogs();
    this.session.previous();
    this.pointerBoard = null;
    this.pointerFiring = false;
    this.lastBaseHp = -1;
    this.lastLives = -1;
    this.updateHud();
  }

  loadLevel(index: number): void {
    this.closeDialogs();
    this.session.cheatJump(index);
    this.pointerBoard = null;
    this.pointerFiring = false;
    this.lastBaseHp = -1;
    this.lastLives = -1;
    this.updateHud();
  }

  /** Level block for the shared cheat menu. */
  cheatLevels(): CheatLevelNav {
    const session = this.session;
    return {
      level: session.levelIndex,
      max: MAX_LEVEL,
      hint: `Levels 1-${CAMPAIGN_LEVELS} campaign, 101+ endless. Jumps are practice runs.`,
      select: (level) => this.loadLevel(level),
      next: () => this.loadLevel(session.levelIndex + 1),
      prev: () => this.loadLevel(session.levelIndex - 1),
    };
  }

  hint(): void {
    this.session.toggleHint();
    this.updateHud();
  }

  /* ------------------------------ power-up wheel --------------------------- */

  /** Opens or closes the coin wheel (Tab or the pad's Wheel button). */
  toggleWheel(): void {
    if (this.wheelOpen) {
      this.closeWheel();
      return;
    }
    if (this.shell.isPaused() || this.shell.isDialogOpen() || this.shell.isMainMenuOpen()) return;
    if (this.session.state.phase !== "playing") return;
    this.wheelOpen = true;
    this.wheelIndex = 0;
    this.wheelMessage = "";
  }

  private closeWheel(): void {
    this.wheelOpen = false;
    this.wheelMessage = "";
    for (const label of this.wheelLabels) label.setVisible(false);
    this.wheelInfo?.setVisible(false);
  }

  private moveWheel(delta: number): void {
    const count = WHEEL_ITEMS.length;
    this.wheelIndex = (this.wheelIndex + delta + count) % count;
    this.wheelMessage = "";
  }

  private buyWheelSelection(): void {
    const item = WHEEL_ITEMS[this.wheelIndex];
    if (!item) return;
    if (this.session.buyWheel(item)) {
      this.closeWheel();
      return;
    }
    this.wheelMessage =
      this.session.state.coins < WHEEL_COSTS[item] ? "NOT ENOUGH COINS" : "WAIT FOR RESPAWN";
  }

  /* ---------------------------------- menu --------------------------------- */

  /** Content for the shared main menu; switches to the selector when open. */
  menuData(): GameMenuData {
    return this.selecting ? this.tankSelectMenu() : this.mainMenu();
  }

  private mainMenu(): GameMenuData {
    const tank = tankType(this.startTier);
    return {
      eyebrow: "Action",
      title: "Tank Battle",
      tagline: "Defend the eagle base, clear the waves and upgrade through 22 tank tiers.",
      badges: ["Solo VS Bot"],
      stats: [
        { label: "PEMAIN", value: "1" },
        { label: "TANK", value: tank.name },
        {
          label: "BEST",
          value: this.session.bestScore > 0 ? this.session.bestScore.toLocaleString("en-US") : "\u2014",
        },
      ],
      actions: [
        { id: "start", label: "Mulai", hint: "Buka permainan", primary: true },
        {
          id: "tank",
          label: "Pilih Tank",
          hint: `Sekarang: ${tank.name}`,
          keepOpen: true,
          start: false,
          onSelect: () => this.openTankSelect(),
        },
        {
          id: "help",
          label: "Cara main",
          hint: "Kontrol, power-up dan campaign",
          keepOpen: true,
          start: false,
          onSelect: () => this.hooks.onHelp(),
        },
      ],
      note: "22 tank terbuka. Star di arena tetap menaikkan tier; pilihan di sini hanya tank awal.",
    };
  }

  private tankSelectMenu(): GameMenuData {
    const actions: GameMenuData["actions"] = TANK_TYPES.map((type, index) => {
      const thumb = this.thumbFor(index);
      return {
        id: `tank-${index}`,
        label: `${index + 1}. ${type.name}`,
        hint: `HP ${type.hp} \u00b7 SPD ${type.speed} \u00b7 ROF ${(type.cooldown / 1000).toFixed(2)}s \u00b7 ${BULLET_LABELS[type.kind]}`,
        keepOpen: true,
        start: false,
        ...(thumb ? { thumb } : {}),
        onSelect: () => this.chooseTank(index),
      };
    });
    actions.push({
      id: "back",
      label: "Kembali",
      keepOpen: true,
      start: false,
      onSelect: () => this.closeTankSelect(),
    });
    return {
      eyebrow: "TANK SELECT",
      title: "Pilih Tank",
      tagline: "Semua 22 tank terbuka. Pilihan ini jadi tank awalmu; star di arena tetap bisa menaikkan tier.",
      stats: [{ label: "SEKARANG", value: tankType(this.startTier).name }],
      actions,
      note: "HP tinggi berarti lebih lambat; tank cepat membayar dengan HP rendah.",
    };
  }

  private openTankSelect(): void {
    this.selecting = true;
    this.hooks.onMenu();
  }

  /** Tank portrait cached per tier; null when canvas is unavailable. */
  private thumbFor(index: number): string | null {
    if (!this.thumbCache.has(index)) this.thumbCache.set(index, tankThumb(index));
    return this.thumbCache.get(index) ?? null;
  }

  private closeTankSelect(): void {
    this.selecting = false;
    this.hooks.onMenu();
  }

  private chooseTank(index: number): void {
    this.startTier = saveTankChoice(index);
    this.session.setStartTier(this.startTier);
    this.selecting = false;
    this.hooks.onMenu();
  }

  /* -------------------------------- input -------------------------------- */

  private bindInput(): void {
    this.input.on("pointerdown", this.handlePointerDown, this);
    this.input.on("pointermove", this.handlePointerMove, this);
    this.input.on("pointerup", this.handlePointerUp, this);
    this.input.mouse?.disableContextMenu();
    this.input.keyboard?.on("keydown", this.handleKeyDown, this);
    this.input.keyboard?.on("keyup", this.handleKeyUp, this);
  }

  private boardPoint(pointer: Phaser.Input.Pointer): { x: number; y: number } | null {
    const board = this.screenToBoard(pointer.x, pointer.y);
    if (board.x < 0 || board.y < 0 || board.x >= BW || board.y >= BH) return null;
    return board;
  }

  private handlePointerMove(pointer: Phaser.Input.Pointer): void {
    const board = this.boardPoint(pointer);
    if (board) this.pointerBoard = board;
  }

  private handlePointerDown(pointer: Phaser.Input.Pointer): void {
    const board = this.boardPoint(pointer);
    if (!board) return;
    this.pointerBoard = board;
    this.pointerFiring = true;
  }

  private handlePointerUp(): void {
    this.pointerFiring = false;
  }

  private handleKeyDown(event: KeyboardEvent): void {
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) {
      return;
    }
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const code = event.code;

    if (code === "Tab") {
      event.preventDefault();
      this.toggleWheel();
      return;
    }
    if (this.wheelOpen) {
      if (code === "ArrowUp" || code === "ArrowLeft" || code === "KeyW" || code === "KeyA") {
        event.preventDefault();
        this.moveWheel(-1);
      } else if (
        code === "ArrowDown" ||
        code === "ArrowRight" ||
        code === "KeyS" ||
        code === "KeyD"
      ) {
        event.preventDefault();
        this.moveWheel(1);
      } else if (code === "Enter" || code === "Space" || code === "KeyF") {
        event.preventDefault();
        this.buyWheelSelection();
      } else if (code === "Escape") {
        event.preventDefault();
        this.closeWheel();
      }
      return;
    }

    if (code === "KeyH") {
      event.preventDefault();
      this.toggleHelp();
      return;
    }
    if (code === "KeyC") {
      event.preventDefault();
      this.toggleCheats();
      return;
    }
    if (code === "KeyI") {
      event.preventDefault();
      this.hint();
      return;
    }
    if (code === "KeyB") {
      event.preventDefault();
      this.togglePad();
      return;
    }
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;

    if (code === "KeyR") {
      event.preventDefault();
      this.restartLevel();
      return;
    }
    if (
      code === "ArrowUp" ||
      code === "ArrowDown" ||
      code === "ArrowLeft" ||
      code === "ArrowRight" ||
      code === "Space"
    ) {
      event.preventDefault();
    }
    this.held.add(code);
  }

  private handleKeyUp(event: KeyboardEvent): void {
    this.held.delete(event.code);
  }

  /** Collapses keyboard, pointer and touch-pad state into one input frame. */
  private readInput(): PlayerInput {
    const held = this.held;
    const pad = (control: string): boolean => this.shell.isControlDown(0, control);

    let moveX = 0;
    let moveY = 0;
    if (held.has("KeyA") || held.has("ArrowLeft") || pad("left")) moveX -= 1;
    if (held.has("KeyD") || held.has("ArrowRight") || pad("right")) moveX += 1;
    if (held.has("KeyW") || held.has("ArrowUp") || pad("up")) moveY -= 1;
    if (held.has("KeyS") || held.has("ArrowDown") || pad("down")) moveY += 1;

    let rotate = 0;
    if (held.has("KeyQ") || pad("ccw")) rotate -= 1;
    if (held.has("KeyE") || pad("cw")) rotate += 1;

    let aim: number | null = null;
    const me = this.session.state.tanks[0];
    if (this.pointerBoard && me?.alive) {
      aim = Math.atan2(this.pointerBoard.y - me.y, this.pointerBoard.x - me.x);
    }

    const fire = held.has("Space") || held.has("KeyF") || pad("fire") || this.pointerFiring;

    return { moveX, moveY, aim: rotate !== 0 ? null : aim, rotate, fire };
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
    this.shell.hideDialog("result");
    this.shell.hideDialog("levels");
  }

  /* -------------------------------- layout -------------------------------- */

  private layout(): void {
    const { width, height } = this.scale;
    const margin = 10;
    const padReserve = this.padVisible ? Math.min(200, height * 0.32) : 0;
    const availableW = Math.max(80, width - margin * 2);
    const availableH = Math.max(80, height - margin * 2 - padReserve);
    const size = COLS * CELL;
    const heightUnits = ROWS * CELL;
    this.boardScale = Math.max(0.05, Math.min(availableW / size, availableH / heightUnits));
    this.originX = (width - size * this.boardScale) / 2;
    this.originY = margin + (availableH - heightUnits * this.boardScale) / 2;
  }
  private px(col: number): number {
    return this.originX + col * CELL * this.boardScale;
  }

  private py(row: number): number {
    return this.originY + row * CELL * this.boardScale;
  }

  private sx(x: number): number {
    return this.originX + x * this.boardScale;
  }

  private sy(y: number): number {
    return this.originY + y * this.boardScale;
  }

  private screenToBoard(x: number, y: number): { x: number; y: number } {
    return { x: (x - this.originX) / this.boardScale, y: (y - this.originY) / this.boardScale };
  }

  /** One art pixel at the current scale. */
  private unit(): number {
    return Math.max(1, Math.round((CELL * this.boardScale) / 12));
  }

  /* ------------------------------- rendering ------------------------------- */

  private render(): void {
    this.drawTerrain();
    this.drawEntities();
    this.drawAim();
    if (this.wheelOpen) this.drawWheel();
    this.drawFx();
    this.drawTexts();
  }

  private drawTerrain(): void {
    const g = this.terrainG;
    if (!g) return;
    g.clear();
    const s = this.boardScale;
    const state = this.session.state;
    const x0 = Math.round(this.originX);
    const y0 = Math.round(this.originY);
    const w = Math.round(COLS * CELL * s);
    const h = Math.round(ROWS * CELL * s);

    // Raised silver frame around a sunken arena well.
    bevelRect(g, x0 - 8, y0 - 8, w + 16, h + 16, {
      fill: ART.frame,
      light: ART.frameLight,
      dark: ART.frameDark,
      thickness: 4,
    });
    bevelRect(g, x0 - 4, y0 - 4, w + 8, h + 8, {
      raised: false,
      fill: ART.ink,
      light: ART.frameLight,
      dark: ART.frameDark,
      thickness: 2,
    });

    // Navy floor with a 2px grid, no gradients.
    pixelRect(g, x0, y0, w, h, ART.field);
    for (let c = 1; c < COLS; c += 1) {
      pixelRect(g, Math.round(this.px(c)), y0, 2, h, ART.grid);
    }
    for (let r = 1; r < ROWS; r += 1) {
      pixelRect(g, x0, Math.round(this.py(r)), w, 2, ART.grid);
    }

    const size = Math.round(CELL * s);
    const inset = Math.max(1, Math.round(3 * s));
    const inner = Math.max(2, size - inset * 2);
    for (let r = 0; r < ROWS; r += 1) {
      for (let c = 0; c < COLS; c += 1) {
        const value = state.cells[idx(c, r)] ?? EMPTY;
        if (value === EMPTY) continue;
        const x = Math.round(this.px(c));
        const y = Math.round(this.py(r));
        if (value === BRICK2 || value === BRICK1) {
          const damaged = value === BRICK1;
          pixelRect(g, x + inset, y + inset, inner, inner, damaged ? ART.brickDark : ART.brick);
          pixelRect(g, x + inset, y + inset, inner, 2, damaged ? ART.brick : ART.brickLight);
          pixelRect(g, x + inset, y + inset, 2, inner, damaged ? ART.brick : ART.brickLight);
          // Brick courses and mortar.
          pixelRect(g, x + inset, y + inset + Math.round(inner / 2), inner, 2, ART.ink);
          pixelRect(g, x + inset + Math.round(inner / 3), y + inset, 2, Math.round(inner / 2), ART.ink);
          pixelRect(
            g,
            x + inset + Math.round((inner * 2) / 3),
            y + inset + Math.round(inner / 2),
            2,
            Math.round(inner / 2),
            ART.ink,
          );
          if (damaged) {
            pixelRect(g, x + inset + Math.round(inner / 2), y + inset + 2, 2, Math.round(inner / 3), ART.ink);
            pixelRect(g, x + inset + 4, y + inset + Math.round(inner / 2), Math.round(inner / 3), 2, ART.ink);
          }
        } else if (value === STEEL) {
          bevelRect(g, x + inset, y + inset, inner, inner, {
            fill: ART.steel,
            light: ART.steelLight,
            dark: ART.ink,
            thickness: Math.max(2, Math.round(2 * s)),
          });
          const rivet = Math.max(2, Math.round(2 * s));
          pixelRect(g, x + inset + 2, y + inset + 2, rivet, rivet, ART.steelLight);
          pixelRect(
            g,
            x + inset + inner - rivet - 2,
            y + inset + inner - rivet - 2,
            rivet,
            rivet,
            ART.ink,
          );
        } else if (value === WATER) {
          ditherFill(
            g,
            x + inset,
            y + inset,
            inner,
            inner,
            ART.water,
            ART.waterDeep,
            DITHER.check50,
            Math.max(2, Math.round(4 * s)),
          );
          const wave = Math.max(2, Math.round(2 * s));
          pixelRect(g, x + inset + wave, y + inset + Math.round(inner * 0.3), Math.round(inner * 0.4), wave, ART.waterWave);
          pixelRect(
            g,
            x + inset + Math.round(inner * 0.45),
            y + inset + Math.round(inner * 0.65),
            Math.round(inner * 0.4),
            wave,
            ART.waterWave,
          );
        } else if (value === ICE) {
          // Slippery floor: pale sheet with cyan cracks.
          pixelRect(g, x + inset, y + inset, inner, inner, MIX.silverLight);
          ditherFill(
            g,
            x + inset,
            y + inset,
            inner,
            inner,
            MIX.silverLight,
            VGA.white,
            DITHER.check25,
            Math.max(2, Math.round(4 * s)),
          );
          const shine = Math.max(2, Math.round(2 * s));
          pixelRect(g, x + inset + Math.round(inner * 0.15), y + inset + Math.round(inner * 0.25), Math.round(inner * 0.5), shine, VGA.cyan);
          pixelRect(g, x + inset + Math.round(inner * 0.4), y + inset + Math.round(inner * 0.6), Math.round(inner * 0.45), shine, VGA.cyan);
        }
      }
    }
  }

  private drawEntities(): void {
    const g = this.entityG;
    if (!g) return;
    g.clear();
    const state = this.session.state;
    this.drawBase(g);
    state.tanks.forEach((tank, i) => {
      if (tank.alive) this.drawTank(g, tank, i);
    });
    // Bushes are drawn over the tanks so they really hide them.
    this.drawBushCover(g);
    for (const bullet of state.bullets) this.drawBullet(g, bullet);
    for (const pickup of state.pickups) this.drawPickup(g, pickup);
  }

  private drawBushCover(g: Phaser.GameObjects.Graphics): void {
    const s = this.boardScale;
    const state = this.session.state;
    const size = Math.round(CELL * s);
    const cell = Math.max(2, Math.round(4 * s));
    for (let r = 0; r < ROWS; r += 1) {
      for (let c = 0; c < COLS; c += 1) {
        if ((state.cells[idx(c, r)] ?? EMPTY) !== BUSH) continue;
        const x = Math.round(this.px(c));
        const y = Math.round(this.py(r));
        ditherFill(g, x, y, size, size, MIX.deepGreen, VGA.green, DITHER.check50, cell);
        // Leaf highlights keep the cover readable as foliage.
        pixelRect(g, x + cell, y + cell, cell, cell, VGA.lime);
        pixelRect(g, x + size - cell * 2, y + size - cell * 2, cell, cell, VGA.lime);
      }
    }
  }

  private drawBase(g: Phaser.GameObjects.Graphics): void {
    const base = this.session.state.base;
    const x = Math.round(this.sx(base.x));
    const y = Math.round(this.sy(base.y));
    const u = this.unit();
    if (!base.alive) {
      // Rubble where the eagle stood.
      pixelRect(g, x - 5 * u, y + 1 * u, 10 * u, 4 * u, MIX.inkMuted);
      pixelRect(g, x - 3 * u, y - 1 * u, 6 * u, 2 * u, VGA.gray);
      pixelRect(g, x - 2 * u, y - 3 * u, 2 * u, 2 * u, VGA.maroon);
      return;
    }
    const body = base.flash > 0 ? VGA.red : VGA.silver;
    // Pedestal.
    pixelRect(g, x - 5 * u, y + 3 * u, 10 * u, 2 * u, VGA.gray);
    pixelRect(g, x - 4 * u, y + 2 * u, 8 * u, 1 * u, VGA.silver);
    // Eagle: body, spread wings, head and talons.
    pixelRect(g, x - 1 * u, y - 4 * u, 2 * u, 6 * u, body);
    pixelRect(g, x - 4 * u, y - 2 * u, 3 * u, 2 * u, body);
    pixelRect(g, x + 2 * u, y - 2 * u, 3 * u, 2 * u, body);
    pixelRect(g, x - 3 * u, y - 1 * u, 1 * u, 1 * u, VGA.gray);
    pixelRect(g, x + 3 * u, y - 1 * u, 1 * u, 1 * u, VGA.gray);
    pixelRect(g, x - 1 * u, y - 5 * u, 2 * u, 1 * u, VGA.white);
    pixelRect(g, x - 1 * u, y - 4 * u, 1 * u, 1 * u, VGA.yellow);
    pixelRect(g, x - 2 * u, y + 2 * u, 1 * u, 1 * u, VGA.yellow);
    pixelRect(g, x + 1 * u, y + 2 * u, 1 * u, 1 * u, VGA.yellow);
    // Base HP pips.
    const total = base.maxHp * 3 * u;
    for (let k = 0; k < base.maxHp; k += 1) {
      pixelRect(g, x - Math.round(total / 2) + k * 3 * u, y + 5 * u, 2 * u, 1 * u, k < base.hp ? VGA.lime : VGA.maroon);
    }
  }

  private drawTank(g: Phaser.GameObjects.Graphics, tank: RTank, index: number): void {
    const cx = Math.round(this.sx(tank.x));
    const cy = Math.round(this.sy(tank.y));
    const u = this.unit();
    drawTankArt(g, cx, cy, u, {
      kind: tank.kind,
      faction: index === 0 ? 0 : 1,
      role: tank.role,
      body: tank.body,
      turret: tank.turret,
      frozen: index > 0 && this.session.state.frozen > 0,
      flash: tank.flash > 0,
      carrierBlink:
        tank.carrier && index > 0 && Math.floor(this.session.state.time * 8) % 2 === 0,
      hp: tank.hp,
      maxHp: tank.maxHp,
      pips: true,
      muzzle: tank.muzzle > 0,
    });

    // Speed-boost streaks trailing the hull.
    if (tank.boost > 0) {
      const back = tank.body + Math.PI;
      for (let k = -1; k <= 1; k += 1) {
        const angle = back + k * 0.2;
        const reach = (8 + Math.abs(k) * 3) * u;
        pixelRect(
          g,
          cx + Math.cos(angle) * reach - 1,
          cy + Math.sin(angle) * reach - 1,
          2,
          2,
          k === 0 ? VGA.white : VGA.cyan,
        );
      }
    }

    // Spawn/respawn shield ring.
    if (tank.shield > 0) {
      const radius = Math.round(6.5 * u);
      const lit = Math.floor(tank.shield / 90) % 2 === 0;
      for (let a = 0; a < 16; a += 1) {
        const angle = (a / 16) * Math.PI * 2;
        pixelRect(
          g,
          cx + Math.cos(angle) * radius - 1,
          cy + Math.sin(angle) * radius - 1,
          2,
          2,
          lit ? VGA.cyan : VGA.white,
        );
      }
    }
  }

  private drawBullet(g: Phaser.GameObjects.Graphics, bullet: Bullet): void {
    const x = Math.round(this.sx(bullet.x));
    const y = Math.round(this.sy(bullet.y));
    const speed = Math.hypot(bullet.vx, bullet.vy) || 1;
    const nx = bullet.vx / speed;
    const ny = bullet.vy / speed;
    const hull = tankColors(bullet.tier, bullet.owner === 0 ? 0 : 1);
    const size = Math.max(2, Math.round(bullet.radius * Math.max(0.7, this.boardScale)));

    // Flame: a flickering tongue of fire instead of a shell.
    if (bullet.kind === "flame") {
      const flicker = Math.floor(this.session.state.time * 30);
      for (let k = 0; k < 5; k += 1) {
        const wobble = (((flicker + k * 3) % 5) - 2) * 0.7;
        const px = Math.round(x - nx * k * 3 - ny * wobble);
        const py = Math.round(y - ny * k * 3 + nx * wobble);
        const puff = Math.max(1, size - Math.floor(k / 2));
        const color =
          k === 0 ? VGA.white : k < 2 ? VGA.yellow : k < 4 ? VGA.red : VGA.maroon;
        pixelRect(g, px - puff, py - puff, puff * 2, puff * 2, color);
      }
      return;
    }

    // Laser and plasma: a long beam with a white core.
    if (bullet.kind === "laser" || bullet.kind === "plasma") {
      const length = bullet.kind === "laser" ? 14 : 18;
      const width = bullet.kind === "laser" ? 1 : 2;
      const glow = bullet.kind === "laser" ? VGA.cyan : VGA.magenta;
      for (let k = 0; k <= length; k += 2) {
        const px = Math.round(x - nx * k);
        const py = Math.round(y - ny * k);
        pixelRect(g, px - width, py - width, width * 2 + 1, width * 2 + 1, k > length - 4 ? VGA.white : glow);
        pixelRect(g, px, py, 1, 1, VGA.white);
      }
      return;
    }

    // Shells: a round core with a shrinking trail.
    const trail = bullet.kind === "sniper" ? 8 : bullet.kind === "mg" ? 2 : 4;
    for (let k = 1; k <= trail; k += 1) {
      const shrink = Math.max(1, size - k);
      pixelRect(
        g,
        Math.round(x - nx * k * (size + 1)) - shrink,
        Math.round(y - ny * k * (size + 1)) - shrink,
        shrink * 2,
        shrink * 2,
        k <= 2 ? hull.accent : hull.body,
      );
    }
    pixelRect(g, x - size, y - size, size * 2, size * 2, VGA.white);
    pixelRect(
      g,
      x - Math.max(1, size - 1),
      y - Math.max(1, size - 1),
      Math.max(2, (size - 1) * 2),
      Math.max(2, (size - 1) * 2),
      hull.accent,
    );

    // Smoke and embers behind the heavy guns.
    if (bullet.kind === "heavy" || bullet.kind === "arty") {
      for (let k = 2; k <= trail + 2; k += 2) {
        const px = Math.round(x - nx * k * (size + 2));
        const py = Math.round(y - ny * k * (size + 2));
        pixelRect(g, px - 1, py - 1, 2, 2, k % 4 === 0 ? MIX.inkMuted : VGA.gray);
      }
    }
  }

  private drawPickup(g: Phaser.GameObjects.Graphics, pickup: Pickup): void {
    const x = Math.round(this.sx(pickup.x));
    const y = Math.round(this.sy(pickup.y));
    const u = this.unit();
    const colors = PICKUP_COLORS[pickup.kind];
    const blink = Math.floor(pickup.life * 6) % 2 === 0;
    // Boxed icon with a blinking border.
    pixelRect(g, x - 5 * u, y - 5 * u, 10 * u, 10 * u, VGA.black);
    pixelRect(g, x - 4 * u, y - 4 * u, 8 * u, 8 * u, blink ? colors.light : colors.dark);
    pixelRect(g, x - 3 * u, y - 3 * u, 6 * u, 6 * u, MIX.night);

    this.drawPickupIcon(g, pickup.kind, x, y, u);
  }

  /** Boxed power-up glyph; shared by arena drops and the coin wheel. */
  private drawPickupIcon(
    g: Phaser.GameObjects.Graphics,
    kind: PickupKind,
    x: number,
    y: number,
    u: number,
  ): void {
    if (kind === "star") {
      pixelRect(g, x - 1 * u, y - 3 * u, 2 * u, 6 * u, VGA.yellow);
      pixelRect(g, x - 3 * u, y - 1 * u, 6 * u, 2 * u, VGA.yellow);
      pixelRect(g, x - 1 * u, y - 1 * u, 2 * u, 2 * u, VGA.white);
    } else if (kind === "shield") {
      pixelRect(g, x - 2 * u, y - 3 * u, 4 * u, 1 * u, VGA.cyan);
      pixelRect(g, x - 3 * u, y - 2 * u, 6 * u, 1 * u, VGA.cyan);
      pixelRect(g, x - 3 * u, y - 1 * u, 6 * u, 3 * u, VGA.cyan);
      pixelRect(g, x - 2 * u, y + 2 * u, 4 * u, 1 * u, VGA.blue);
      pixelRect(g, x - 1 * u, y + 3 * u, 2 * u, 1 * u, VGA.blue);
    } else if (kind === "repair") {
      pixelRect(g, x - 1 * u, y - 3 * u, 2 * u, 6 * u, VGA.lime);
      pixelRect(g, x - 3 * u, y - 1 * u, 6 * u, 2 * u, VGA.lime);
    } else if (kind === "freeze") {
      pixelRect(g, x - 3 * u, y - 1 * u, 6 * u, 2 * u, VGA.white);
      pixelRect(g, x - 1 * u, y - 3 * u, 2 * u, 6 * u, VGA.white);
      pixelRect(g, x - 2 * u, y - 2 * u, 1 * u, 1 * u, VGA.cyan);
      pixelRect(g, x + 2 * u, y + 2 * u, 1 * u, 1 * u, VGA.cyan);
      pixelRect(g, x + 2 * u, y - 2 * u, 1 * u, 1 * u, VGA.cyan);
      pixelRect(g, x - 2 * u, y + 2 * u, 1 * u, 1 * u, VGA.cyan);
    } else if (kind === "speed") {
      // Lightning bolt.
      pixelRect(g, x, y - 3 * u, 2 * u, 3 * u, VGA.yellow);
      pixelRect(g, x - 2 * u, y - 1 * u, 3 * u, 2 * u, VGA.yellow);
      pixelRect(g, x - 1 * u, y + 1 * u, 2 * u, 3 * u, VGA.yellow);
      pixelRect(g, x - 2 * u, y + 3 * u, 3 * u, 1 * u, VGA.white);
    } else if (kind === "life") {
      pixelRect(g, x - 3 * u, y - 2 * u, 2 * u, 2 * u, VGA.red);
      pixelRect(g, x + 1 * u, y - 2 * u, 2 * u, 2 * u, VGA.red);
      pixelRect(g, x - 3 * u, y - 1 * u, 6 * u, 2 * u, VGA.red);
      pixelRect(g, x - 2 * u, y + 1 * u, 4 * u, 1 * u, VGA.red);
      pixelRect(g, x - 1 * u, y + 2 * u, 2 * u, 1 * u, VGA.maroon);
    } else {
      // Shovel: a spade over a handle.
      pixelRect(g, x - 1 * u, y - 3 * u, 2 * u, 3 * u, MIX.brownLight);
      pixelRect(g, x - 2 * u, y, 4 * u, 2 * u, VGA.silver);
      pixelRect(g, x - 1 * u, y + 2 * u, 2 * u, 1 * u, VGA.gray);
    }
  }

  private drawAim(): void {
    const g = this.aimG;
    if (!g) return;
    g.clear();
    const state = this.session.state;
    const me = state.tanks[0];
    if (me?.alive && state.phase === "playing") this.drawSight(g, me);
    this.drawBossBar(g);
    this.drawAmmoBar(g);
  }

  /** One shell icon per round left in the magazine, plus a reload gauge. */
  private drawAmmoBar(g: Phaser.GameObjects.Graphics): void {
    const me = this.session.state.tanks[0];
    if (!me) return;
    const type = tankType(me.kind);
    const s = this.boardScale;
    // One icon per round; the size shrinks so even a 100-round magazine fits.
    const count = Math.max(1, Math.min(100, type.magazine));
    const rounds = me.reloadTimer > 0 ? 0 : Math.max(0, Math.min(count, me.ammo));
    const available = Math.round(COLS * CELL * s) - 16;
    const iconW = Math.max(1, Math.min(4, Math.floor(available / (count * 2))));
    const gap = Math.max(1, iconW);
    const bodyH = Math.max(3, iconW * 2);
    const total = count * (iconW + gap) - gap;
    const x0 = Math.round(this.sx(BW / 2) - total / 2);
    const y0 = Math.round(this.originY + 18);
    for (let k = 0; k < count; k += 1) {
      const x = x0 + k * (iconW + gap);
      const on = k < rounds;
      // Shell tip then body, like the arcade ammo row.
      pixelRect(
        g,
        x,
        y0 - Math.max(1, iconW),
        Math.max(1, iconW),
        Math.max(1, iconW),
        on ? VGA.maroon : MIX.inkMuted,
      );
      pixelRect(g, x, y0, iconW, bodyH, on ? VGA.red : MIX.inkMuted);
      if (on) pixelRect(g, x, y0, iconW, 1, VGA.yellow);
    }
    if (me.reloadTimer > 0) {
      const ratio = 1 - me.reloadTimer / Math.max(1, type.reload);
      const gaugeY = y0 + bodyH + 3;
      pixelRect(g, x0, gaugeY, total, 3, MIX.deepGray);
      pixelRect(g, x0, gaugeY, Math.round(total * ratio), 3, VGA.yellow);
      pixelRect(g, x0, gaugeY, Math.round(total * ratio), 1, VGA.white);
    }
  }

  /** Dotted firing line and impact marker for the player's turret. */
  private drawSight(g: Phaser.GameObjects.Graphics, me: RTank): void {
    const state = this.session.state;
    const hit = castRay(state, me.x, me.y, me.turret, BW + BH, 0);
    const s = this.boardScale;
    const cos = Math.cos(me.turret);
    const sin = Math.sin(me.turret);
    const x1 = Math.round(this.sx(me.x + cos * (TANK_RADIUS + 5)));
    const y1 = Math.round(this.sy(me.y + sin * (TANK_RADIUS + 5)));
    const x2 = Math.round(this.sx(hit.x));
    const y2 = Math.round(this.sy(hit.y));
    const length = Math.hypot(x2 - x1, y2 - y1);
    if (length > 0) {
      // Dotted sight line made of 2px squares.
      const step = Math.max(6, Math.round(10 * s));
      for (let t = 0; t < length; t += step * 2) {
        const ax = Math.round(x1 + ((x2 - x1) * t) / length);
        const ay = Math.round(y1 + ((y2 - y1) * t) / length);
        pixelRect(g, ax - 1, ay - 1, 2, 2, ART.aim);
      }
    }
    if (hit.kind === "tank") {
      this.drawBrackets(g, x2, y2, Math.max(8, Math.round(12 * s)), ART.danger);
    } else if (hit.kind === "brick" || hit.kind === "steel") {
      const color = hit.kind === "brick" ? ART.aim : ART.steelLight;
      const half = Math.max(8, Math.round(12 * s));
      pixelRect(g, x2 - half, y2 - half, half * 2, 2, color);
      pixelRect(g, x2 - half, y2 + half - 2, half * 2, 2, color);
      pixelRect(g, x2 - half, y2 - half, 2, half * 2, color);
      pixelRect(g, x2 + half - 2, y2 - half, 2, half * 2, color);
    } else {
      pixelRect(g, x2 - 2, y2 - 2, 4, 4, ART.marker);
    }
  }

  /** Four L-shaped corner brackets around a point. */
  private drawBrackets(
    g: Phaser.GameObjects.Graphics,
    cx: number,
    cy: number,
    half: number,
    color: number,
  ): void {
    const arm = Math.max(3, Math.round(half / 2));
    const b = Math.max(2, Math.round(half / 5));
    pixelRect(g, cx - half, cy - half, arm, b, color);
    pixelRect(g, cx - half, cy - half, b, arm, color);
    pixelRect(g, cx + half - arm, cy - half, arm, b, color);
    pixelRect(g, cx + half - b, cy - half, b, arm, color);
    pixelRect(g, cx - half, cy + half - b, arm, b, color);
    pixelRect(g, cx - half, cy + half - arm, b, arm, color);
    pixelRect(g, cx + half - arm, cy + half - b, arm, b, color);
    pixelRect(g, cx + half - b, cy + half - arm, b, arm, color);
  }

  /** Segmented health bar for the strongest enemy on the field. */
  private drawBossBar(g: Phaser.GameObjects.Graphics): void {
    const state = this.session.state;
    const boss = state.tanks.find((tank, i) => i > 0 && tank.alive && tank.kind >= MAX_TIER);
    if (!boss) return;
    const s = this.boardScale;
    const width = Math.max(60, Math.round(110 * s));
    const height = Math.max(4, Math.round(6 * s));
    const x = Math.round(this.sx(BW / 2));
    const y = Math.round(this.originY + 34);
    pixelRect(g, x - width / 2 - 2, y - 2, width + 4, height + 4, ART.ink);
    pixelRect(g, x - width / 2, y, width, height, VGA.maroon);
    const ratio = boss.maxHp > 0 ? boss.hp / boss.maxHp : 0;
    pixelRect(g, x - width / 2, y, Math.round(width * ratio), height, VGA.red);
    const segment = Math.max(2, Math.round(width / Math.max(1, boss.maxHp)));
    for (let i = 1; i < boss.maxHp; i += 1) {
      pixelRect(g, x - width / 2 + i * segment, y, 1, height, ART.ink);
    }
  }

  /** Radial coin wheel drawn over a dimmed battlefield. */
  private drawWheel(): void {
    const g = this.aimG;
    if (!g) return;
    const state = this.session.state;
    const me = state.tanks[0];
    const centerX = this.sx(me?.alive ? me.x : state.base.x);
    const centerY = this.sy(me?.alive ? me.y : state.base.y);
    const s = this.boardScale;
    const radius = Math.max(46, Math.min(92, 72 * Math.max(0.8, s)));
    const x0 = Math.round(this.originX);
    const y0 = Math.round(this.originY);
    const w = Math.round(COLS * CELL * s);
    const h = Math.round(ROWS * CELL * s);

    // Dim the arena with a dither, never an alpha blur.
    ditherFill(g, x0, y0, w, h, MIX.night, ART.ink, DITHER.check25, Math.max(2, Math.round(4 * s)));

    const box = Math.max(16, Math.round(20 * Math.max(0.8, s)));
    const u = Math.max(1, Math.round(box / 12));
    WHEEL_ITEMS.forEach((item, i) => {
      const angle = -Math.PI / 2 + (i / WHEEL_ITEMS.length) * Math.PI * 2;
      const x = centerX + Math.cos(angle) * radius;
      const y = centerY + Math.sin(angle) * radius;
      const selected = i === this.wheelIndex;
      const colors = PICKUP_COLORS[WHEEL_ICONS[item]];
      pixelRect(g, Math.round(x - box / 2 - 3), Math.round(y - box / 2 - 3), box + 6, box + 6, VGA.black);
      pixelRect(g, Math.round(x - box / 2), Math.round(y - box / 2), box, box, selected ? VGA.yellow : colors.dark);
      pixelRect(g, Math.round(x - box / 2 + 2), Math.round(y - box / 2 + 2), box - 4, box - 4, MIX.night);
      this.drawPickupIcon(g, WHEEL_ICONS[item], Math.round(x), Math.round(y), u);
      this.wheelLabels[i]
        ?.setVisible(true)
        .setText(`${WHEEL_LABELS[item]} ${WHEEL_COSTS[item]}c`)
        .setPosition(Math.round(x), Math.round(y + box / 2 + 6));
    });
    const selectedItem = WHEEL_ITEMS[this.wheelIndex] ?? "shield";
    const info =
      this.wheelMessage ||
      `${WHEEL_LABELS[selectedItem]} \u00b7 ${WHEEL_COSTS[selectedItem]} coins \u00b7 COINS ${state.coins}`;
    this.wheelInfo
      ?.setVisible(true)
      .setText(info)
      .setPosition(Math.round(x0 + w / 2), Math.round(y0 + h - 6));
  }

  private drawFx(): void {
    const g = this.fxG;
    if (!g) return;
    g.clear();
    const s = this.boardScale;
    for (const blast of this.session.state.blasts) {
      const life = Math.max(0, Math.min(1, blast.life / blast.max));
      const x = Math.round(this.sx(blast.x));
      const y = Math.round(this.sy(blast.y));
      const stage = life > 0.6 ? 0 : life > 0.3 ? 1 : 2;
      const palette =
        blast.tone === "laser"
          ? [VGA.white, VGA.cyan, VGA.teal]
          : blast.tone === "plasma"
            ? [VGA.white, VGA.magenta, VGA.purple]
            : blast.tone === "flame"
              ? [VGA.white, VGA.yellow, VGA.red]
              : blast.kind === "tank"
                ? [VGA.white, VGA.yellow, VGA.red]
                : blast.kind === "brick"
                  ? [VGA.white, VGA.yellow, VGA.maroon]
                  : blast.kind === "steel"
                    ? [VGA.white, VGA.silver, VGA.gray]
                    : [VGA.white, VGA.silver, MIX.inkMuted];
      const boom = palette[stage] ?? VGA.white;
      // Explosion: a stepped cross that grows as it cools, never a blur.
      const r = Math.max(3, Math.round((5 + (1 - life) * 9) * Math.max(0.6, s)));
      const wide = Math.max(r, Math.round(blast.radius * s));
      pixelRect(g, x - wide, y - 2, wide * 2, 4, boom);
      pixelRect(g, x - 2, y - wide, 4, wide * 2, boom);
      pixelRect(g, x - 3, y - 3, 6, 6, VGA.white);
      if (blast.radius > 0) {
        // Splash shells leave a wide shock ring instead of a pin-prick.
        for (let a = 0; a < 12; a += 1) {
          const angle = (a / 12) * Math.PI * 2;
          pixelRect(
            g,
            Math.round(x + Math.cos(angle) * wide) - 1,
            Math.round(y + Math.sin(angle) * wide) - 1,
            2,
            2,
            stage === 2 ? boom : VGA.white,
          );
        }
      }
      if (stage === 0) {
        const spark = Math.max(2, Math.round(3 * s));
        pixelRect(g, x - wide - spark, y - 1, spark, 2, boom);
        pixelRect(g, x + wide, y - 1, spark, 2, boom);
        pixelRect(g, x - 1, y - wide - spark, 2, spark, boom);
        pixelRect(g, x - 1, y + wide, 2, spark, boom);
      }
    }
  }

  private drawTexts(): void {
    const state = this.session.state;
    const x = Math.round(this.originX);
    const y = Math.round(this.originY);
    const w = Math.round(COLS * CELL * this.boardScale);
    const h = Math.round(ROWS * CELL * this.boardScale);
    const hint = this.hintText;
    if (hint) {
      if (this.session.hintOn) {
        hint
          .setVisible(true)
          .setText(this.session.hintText())
          .setPosition(x + 4, Math.min(this.scale.height - 4, y + h + 14));
      } else {
        hint.setVisible(false);
      }
    }
    const log = this.logText;
    if (log) {
      const line = state.log[state.log.length - 1] ?? "";
      log.setVisible(Boolean(line)).setText(line).setPosition(x + 6, y + 5);
    }
    const me = state.tanks[0];
    const reloading = (me?.reloadTimer ?? 0) > 0;
    this.readyText
      ?.setText(
        !me?.alive ? "RESPAWN" : reloading ? "RELOAD" : me.cooldown > 0 ? "..." : "FIRE",
      )
      .setPosition(x + w - 6, y + 4);
    this.timeText?.setText(`TIME ${state.time.toFixed(1)}`).setPosition(x + 6, y + h - 4);
    this.hpText
      ?.setText(`HP ${me?.hp ?? 0}/${me?.maxHp ?? 0}`)
      .setPosition(x + w - 6, y + h - 4);
    this.ammoText
      ?.setText(reloading ? "RELOAD" : `AMMO ${me?.ammo ?? 0}/${tankType(me?.kind ?? 0).magazine}`)
      .setPosition(Math.round(x + w / 2), y + 3);

    // Level banner: "LEVEL N" then "GO!" for the first moments of a stage.
    const centerX = Math.round(x + w / 2);
    const centerY = Math.round(y + h / 2);
    if (state.phase === "playing" && state.time < 1.8) {
      const label = state.time < 1.2 ? `LEVEL ${this.session.levelIndex}` : "GO!";
      this.bannerText?.setVisible(true).setText(label).setPosition(centerX, centerY);
    } else {
      this.bannerText?.setVisible(false);
    }

    // Rising score and pickup labels.
    for (let i = 0; i < this.popupTexts.length; i += 1) {
      const text = this.popupTexts[i];
      if (!text) continue;
      const popup = state.popups[i];
      if (!popup) {
        text.setVisible(false);
        continue;
      }
      const rise = (1 - popup.life / popup.max) * 18;
      text
        .setVisible(true)
        .setText(popup.text)
        .setPosition(Math.round(this.sx(popup.x)), Math.round(this.sy(popup.y)) - rise)
        .setAlpha(Math.min(1, popup.life / 300));
    }
  }

  /* ---------------------------------- HUD ---------------------------------- */

  private statusText(): string {
    const state = this.session.state;
    if (this.shell.isPaused()) return "Paused";
    if (this.wheelOpen) return "Power-up wheel";
    if (state.phase === "over") {
      if (state.winner === 0) return "Victory";
      if (state.winner === 1) return "Defeat";
      return "Stalemate";
    }
    if (!state.tanks[0]?.alive) return `Respawn ${Math.ceil(state.respawn / 1000)}s`;
    if (state.combo > 1) return `Combo x${state.combo}`;
    if (state.frozen > 0) return "Enemies frozen";
    if (state.shovel > 0) return "Base fortified";
    return state.wave.length > 0 ? "Incoming" : "Final wave";
  }

  private updateHud(): void {
    const state = this.session.state;
    const me = state.tanks[0];
    this.shell.setChip(
      "level",
      this.session.endless ? `E${this.session.levelIndex}` : `${this.session.levelIndex}/${CAMPAIGN_LEVELS}`,
    );
    this.shell.setChip("tank", tankType(me?.kind ?? 0).name);
    this.shell.setChip("hp", `${me?.hp ?? 0}/${me?.maxHp ?? 0}`);
    this.shell.setChip("ammo", `${me?.ammo ?? 0}/${tankType(me?.kind ?? 0).magazine}`);
    this.shell.setChip("lives", String(state.lives));
    this.shell.setChip("base", state.base.alive ? `${state.base.hp}/${state.base.maxHp}` : "LOST");
    this.shell.setChip("coin", String(state.coins));
    this.shell.setChip("score", String(this.session.playerScore));
    this.shell.setChip("best", String(this.session.bestScore));
    this.shell.setChip("status", this.statusText());
  }

  /* --------------------------------- result -------------------------------- */

  private showResult(result: TankResult): void {
    this.updateHud();
    const state = this.session.state;
    const title = result.draw ? "Stalemate" : result.won ? "Stage Clear" : "Game Over";
    const lines: string[] = [
      `Level ${result.level}${result.endless ? "" : `/${CAMPAIGN_LEVELS}`} \u00b7 ${result.name}`,
      `Time: ${result.time.toFixed(1)}s \u00b7 Score: ${result.score} \u00b7 Best: ${result.best}`,
    ];
    if (result.won) {
      lines.push(
        `Clear bonus: +${result.bonus} (${state.lives} lives \u00b7 base ${state.base.hp} HP)`,
      );
      if (result.campaignComplete) lines.push("Campaign complete! Endless mode 101+ unlocked.");
      else lines.push(`Level cleared \u2014 next up: level ${result.level + 1}.`);
      if (result.newBest) lines.push("New best score!");
    } else if (result.reason === "base") {
      lines.push("The eagle base was destroyed. Retry the level.");
    } else if (result.reason === "lives") {
      lines.push("You ran out of lives. Retry the level.");
    } else {
      lines.push("Neither tank could finish the job. Try again.");
    }

    const actions: DialogAction[] = [{ label: "Retry level", onClick: () => this.restartLevel() }];
    if (result.won) {
      actions.push({
        label: result.endless
          ? "Next endless"
          : result.level >= CAMPAIGN_LEVELS
            ? "Start endless"
            : "Next level",
        variant: "primary",
        onClick: () => this.nextLevel(),
      });
    } else {
      actions.push({ label: "Try again", variant: "primary", onClick: () => this.restartLevel() });
    }

    this.shell.showDialog("result", {
      title,
      body: h("div", {}, ...lines.map((line) => h("p", { text: line }))),
      actions,
    });
  }
}
