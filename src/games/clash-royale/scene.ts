/*
 * Phaser view for Clash Royale. All rules and the battle simulation live in
 * logic.ts/session.ts; this file draws the two-sided war table, the lane
 * paths, towers, stamped troops, effects and the card hand through the shared
 * pixel kit, and turns pointer, keyboard and touch-pad input into plays.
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
  pixelEllipseOutline,
  pixelLine,
  pixelRect,
  pixelTextStyle,
  snapToPalette,
  stampSprite,
  wellRect,
} from "../../engine/pixel";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import {
  BRIDGES,
  BRIDGE_W,
  DOUBLE_TIME,
  H,
  MAX_ELIXIR,
  RIVER_Y,
  W,
  cardById,
  clamp,
  formatTime,
  type Building,
  type CardType,
  type Tower,
  type Unit,
} from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { ClashSession, type ClashMatchResult, type ClashOnlineEnd } from "./session";

const HUD_INTERVAL_MS = 120;
const CARD_SLOTS = 5;
const HAND_MARGIN = 6;
const HAND_GAP = 6;
const DESK_KEY = "clash-royale-desk";

const C = cartridge("clash-royale");

/* Cartridge identity plus the OS 9x chrome the war table is built from. */
const COL = {
  field: C.field,
  fieldDeep: C.fieldDeep,
  surface: C.surface,
  surfaceDeep: C.surfaceDeep,
  ink: C.ink,
  paper: C.paper,
  accent: C.accent,
  rival: C.rival,
  danger: C.danger,
  reward: C.reward,
  prop: C.prop,
  text: C.text,
  black: VGA.black,
  white: VGA.white,
  muted: MIX.inkMuted,
  silverLight: MIX.silverLight,
  deepGray: MIX.deepGray,
  deepNavy: MIX.deepNavy,
  night: MIX.night,
  brown: MIX.brown,
  brownLight: MIX.brownLight,
  deepMaroon: MIX.deepMaroon,
  cyan: VGA.cyan,
  lime: VGA.lime,
  magenta: VGA.magenta,
} as const;

/* Shape-coded troop stamps: the silhouette differs per card, the faction
 * marker and stamp mirroring differ per side. */
const ART_KNIGHT = [
  "...WWW...",
  "..WWXWW..",
  ".WWXXXWW.",
  ".WXXXXXW.",
  ".WXKXKXW.",
  ".WXXXXXW.",
  ".WWXXXWW.",
  "..WXXXW..",
  "..WXXXW..",
  "...WWW...",
] as const;

const ART_ARCHERS = [
  "..WW.....",
  ".WXW.....",
  ".WX.W....",
  "WX..W....",
  "WX..W....",
  "WX..W....",
  "WX..W....",
  ".WX.W....",
  ".WXW.....",
  "..WW.....",
] as const;

const ART_SPEARS = [
  "......WW.",
  ".....WWX.",
  "....WWX..",
  "...WWX...",
  "..WWX....",
  ".WWX.....",
  "WWX......",
  "WX.......",
  "W........",
  ".........",
] as const;

const ART_GIANT = [
  ".WWWWWWW.",
  "WWXXXXXWW",
  "WXXXXXXXW",
  "WXKXXXKXW",
  "WXXXXXXXW",
  "WXXWWWXXW",
  "WXXXXXXXW",
  "WWXXXXXWW",
  ".WWXXXWW.",
  "..WWWWW..",
] as const;

const ART_BOMBER = [
  ".......W.",
  "......W..",
  "...WWW...",
  "..WWWWW..",
  ".WWXXXWW.",
  "WWXXXXXWW",
  "WXXWWWXXW",
  "WXXXWXXXW",
  ".WWXXXWW.",
  "..WWWWW..",
] as const;

const ART_CANNON = [
  ".........",
  "...WWW...",
  "..WWXWW..",
  "..WXXXW..",
  "WWWWXWWWW",
  "WXXXXXXXW",
  "WXXXXXXXW",
  "WWWWWWWWW",
  "WXXWXWXXW",
  "WWWWWWWWW",
] as const;

const UNIT_ART: Record<string, readonly string[]> = {
  knight: ART_KNIGHT,
  archers: ART_ARCHERS,
  spears: ART_SPEARS,
  giant: ART_GIANT,
  bomber: ART_BOMBER,
  cannon: ART_CANNON,
};

const FALLBACK_ART: readonly string[] = ART_KNIGHT;

export interface ClashSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

interface Projection {
  s: number;
  cx: number;
  cy: number;
  handTop: number;
  handH: number;
}

export class ClashRoyaleScene extends Phaser.Scene {
  readonly session: ClashSession;

  private readonly shell: GameShell;
  private readonly hooks: ClashSceneHooks;

  private backdrop: Phaser.GameObjects.TileSprite | null = null;
  private arenaG: Phaser.GameObjects.Graphics | null = null;
  private entityG: Phaser.GameObjects.Graphics | null = null;
  private fxG: Phaser.GameObjects.Graphics | null = null;
  private handG: Phaser.GameObjects.Graphics | null = null;
  private bannerG: Phaser.GameObjects.Graphics | null = null;
  private bannerText: Phaser.GameObjects.Text | null = null;
  private hintText: Phaser.GameObjects.Text | null = null;
  private cardTexts: Phaser.GameObjects.Text[] = [];
  private sideTexts: Phaser.GameObjects.Text[] = [];

  private projection: Projection = { s: 1, cx: 0, cy: 0, handTop: 0, handH: 0 };
  private arenaKey = "";
  private padVisible = false;
  private hudAccumulator = 0;
  private clockMs = 0;
  private banner: { text: string; until: number; color: number; warn: boolean } | null = null;
  private cursor = { x: W / 2, y: H * 0.72 };
  private cursorActive = false;
  private readonly keys = new Set<string>();

  private readonly cardLabels: string[] = [];
  private readonly cardColors: string[] = [];
  private hintLabel = "";

  constructor(shell: GameShell, hooks: ClashSceneHooks) {
    super("clash-royale");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new ClashSession({
      onMatchEnd: (result) => this.showResult(result),
      onOnlineEnd: (result) => this.showOnlineResult(result),
      onHud: () => this.updateHud(),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(COL.night);
    this.backdrop = this.add
      .tileSprite(
        0,
        0,
        this.scale.width,
        this.scale.height,
        patternTexture(this, DESK_KEY, COL.night, COL.black, DITHER.check50, 2),
      )
      .setOrigin(0, 0);
    this.arenaG = this.add.graphics();
    this.entityG = this.add.graphics();
    this.fxG = this.add.graphics();
    this.handG = this.add.graphics();
    this.bannerG = this.add.graphics();

    this.bannerText = this.add
      .text(0, 0, "", pixelTextStyle(24, hex(COL.white), { family: "display" }))
      .setOrigin(0.5, 0.5)
      .setVisible(false);
    this.hintText = this.add
      .text(8, 0, "", {
        ...pixelTextStyle(12, hex(COL.silverLight)),
        backgroundColor: hex(COL.night),
        padding: { x: 4, y: 2 },
      })
      .setOrigin(0, 1)
      .setVisible(false);
    for (let i = 0; i < CARD_SLOTS; i += 1) {
      this.cardTexts.push(
        this.add
          .text(0, 0, "", {
            ...pixelTextStyle(12, hex(COL.black), { bold: true }),
            align: "center",
          })
          .setOrigin(0.5, 0.5),
      );
      this.cardLabels.push("");
      this.cardColors.push("");
    }
    for (let i = 0; i < 2; i += 1) {
      this.sideTexts.push(
        this.add
          .text(0, 0, "", {
            ...pixelTextStyle(12, hex(COL.white), { bold: true }),
            backgroundColor: hex(COL.night),
            padding: { x: 3, y: 1 },
          })
          .setOrigin(0, 0.5),
      );
    }

    this.padVisible = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
    this.shell.setPadsVisible(this.padVisible);
    this.layout();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.teardown());
    this.updateHud();
    this.showBanner(`Level ${this.session.levelIndex}: ${this.session.level.name}`, 1800, COL.accent);
  }

  update(_time: number, delta: number): void {
    this.clockMs += delta;
    const dt = Math.min(0.1, delta / 1000);
    this.pollPad();
    this.moveCursor(dt);
    const frozen = this.shell.isPaused() || this.shell.isDialogOpen();
    if (!frozen) this.session.advance(dt);
    this.render();
    this.hudAccumulator += delta;
    if (this.hudAccumulator >= HUD_INTERVAL_MS) {
      this.hudAccumulator = 0;
      this.updateHud();
    }
  }

  /* ------------------------------ public API ------------------------------ */

  setPaused(paused: boolean): void {
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  restartLevel(): void {
    if (this.session.onlineMode) return;
    this.closeDialogs();
    this.session.restart();
    this.cursor = { x: W / 2, y: H * 0.72 };
    this.cursorActive = false;
    this.showBanner(`Level ${this.session.levelIndex}: ${this.session.level.name}`, 1600, COL.accent);
  }

  /** Pause menu: wipes progress and starts the campaign over at level 1. */
  newGame(): void {
    if (this.session.onlineMode) return;
    this.closeDialogs();
    this.session.newGame();
    this.cursor = { x: W / 2, y: H * 0.72 };
    this.cursorActive = false;
    this.showBanner(`Level 1: ${this.session.level.name}`, 1800, COL.accent);
  }

  nextLevel(): void {
    if (this.session.onlineMode) return;
    this.closeDialogs();
    this.session.next();
    this.cursor = { x: W / 2, y: H * 0.72 };
    this.cursorActive = false;
    this.showBanner(`Level ${this.session.levelIndex}: ${this.session.level.name}`, 1600, COL.accent);
  }

  /** Loads an arbitrary level for practice; progress and bests are never saved. */
  loadLevel(index: number): void {
    if (this.session.onlineMode) return;
    this.closeDialogs();
    if (!this.session.cheatGoTo(index)) return;
    this.cursor = { x: W / 2, y: H * 0.72 };
    this.cursorActive = false;
    this.showBanner(`Level ${this.session.levelIndex}: ${this.session.level.name}`, 1600, COL.accent);
  }

  /** Level block for the shared cheat menu. */
  cheatLevels(): CheatLevelNav {
    const session = this.session;
    const online = session.onlineMode;
    return {
      level: session.levelIndex,
      hint: online
        ? "Cheats are disabled in online rooms."
        : `Levels 1-${CAMPAIGN_LEVELS} campaign, 101+ endless. Jumps are practice runs.`,
      disabled: online,
      select: (level) => this.loadLevel(level),
      next: () => this.loadLevel(session.levelIndex + 1),
      prev: () => this.loadLevel(session.levelIndex - 1),
    };
  }

  hint(): void {
    if (this.shell.isPaused()) return;
    this.session.toggleHint();
  }

  /* -------------------------------- input -------------------------------- */

  private bindInput(): void {
    this.input.on("pointerdown", this.handlePointerDown, this);
    this.input.keyboard?.on("keydown", this.handleKeyDown, this);
    this.input.keyboard?.on("keyup", this.handleKeyUp, this);
    window.addEventListener("blur", this.handleBlur);
  }

  private teardown(): void {
    this.scale.off("resize", this.layout, this);
    this.input.off("pointerdown", this.handlePointerDown, this);
    this.input.keyboard?.off("keydown", this.handleKeyDown, this);
    this.input.keyboard?.off("keyup", this.handleKeyUp, this);
    window.removeEventListener("blur", this.handleBlur);
  }

  private readonly handleBlur = (): void => {
    this.keys.clear();
  };

  private handlePointerDown(pointer: Phaser.Input.Pointer): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    const slot = this.cardSlotAt(pointer.x, pointer.y);
    if (slot >= 0) {
      if (slot < 4) this.selectCard(slot);
      return;
    }
    if (this.session.state.selected === null) return;
    const world = this.screenToWorld(pointer.x, pointer.y);
    if (!this.session.deployAt(world.x, world.y)) {
      this.showBanner("Invalid placement", 800, COL.danger, true);
    }
  }

  private handleKeyDown(event: KeyboardEvent): void {
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    this.keys.add(event.code);
    if (event.repeat) return;
    switch (event.code) {
      case "Digit1":
      case "Digit2":
      case "Digit3":
      case "Digit4": {
        event.preventDefault();
        this.selectCard(Number(event.code.slice(-1)) - 1);
        break;
      }
      case "KeyI":
        event.preventDefault();
        this.hint();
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
      case "KeyB":
        event.preventDefault();
        this.togglePad();
        break;
      case "Enter":
      case "Space":
        if (this.shell.isDialogOpen()) return;
        event.preventDefault();
        this.deployCursor();
        break;
      case "ArrowUp":
      case "ArrowDown":
      case "ArrowLeft":
      case "ArrowRight":
        if (!this.shell.isDialogOpen()) event.preventDefault();
        break;
      default:
        break;
    }
  }

  private handleKeyUp(event: KeyboardEvent): void {
    this.keys.delete(event.code);
  }

  private moveCursor(dt: number): void {
    const right =
      this.keys.has("ArrowRight") || this.keys.has("KeyD") || this.shell.isControlDown(0, "right");
    const left =
      this.keys.has("ArrowLeft") || this.keys.has("KeyA") || this.shell.isControlDown(0, "left");
    const down =
      this.keys.has("ArrowDown") || this.keys.has("KeyS") || this.shell.isControlDown(0, "down");
    const up = this.keys.has("ArrowUp") || this.keys.has("KeyW") || this.shell.isControlDown(0, "up");
    const dx = (right ? 1 : 0) - (left ? 1 : 0);
    const dy = (down ? 1 : 0) - (up ? 1 : 0);
    if (!dx && !dy) return;
    this.cursorActive = true;
    const speed = 260;
    this.cursor.x = clamp(this.cursor.x + dx * speed * dt, 30, W - 30);
    this.cursor.y = clamp(this.cursor.y + dy * speed * dt, 40, H - 40);
  }

  private pollPad(): void {
    const frozen = this.shell.isPaused() || this.shell.isDialogOpen();
    const hint = this.shell.consumePress(0, "hint");
    const card = this.shell.consumePress(0, "card");
    const deploy = this.shell.consumePress(0, "deploy");
    if (frozen) return;
    if (hint) this.hint();
    if (card) {
      const current = this.session.state.selected;
      this.selectCard(current === null ? 0 : (current + 1) % 4);
    }
    if (deploy) this.deployCursor();
  }

  private selectCard(index: number): void {
    const current = this.session.state.selected;
    this.session.select(current === index ? null : index);
    this.cursorActive = true;
  }

  private deployCursor(): void {
    if (this.session.state.selected === null) return;
    if (!this.session.deployAt(this.cursor.x, this.cursor.y)) {
      this.showBanner("Invalid placement", 800, COL.danger, true);
    }
  }

  private togglePad(): void {
    this.padVisible = !this.padVisible;
    this.shell.setPadsVisible(this.padVisible);
    this.layout();
  }

  /* -------------------------------- panels -------------------------------- */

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
  }

  /* -------------------------------- layout -------------------------------- */

  private layout(): void {
    const { width, height } = this.scale;
    const handH = clamp(height * 0.16, 70, 122);
    const handTop = height - handH;
    const s = clamp(Math.min((width - 8) / W, (handTop - 8) / H), 0.05, 3);
    this.projection = { s, cx: width / 2, cy: 4 + (handTop - 8) / 2, handTop, handH };
    this.arenaKey = "";
    this.backdrop?.setSize(width, height);
    this.hintText?.setWordWrapWidth(Math.max(120, width - 16));
    this.bannerText?.setWordWrapWidth(Math.max(120, width - 60));
  }

  private px(x: number): number {
    return Math.round(this.projection.cx + (x - W / 2) * this.projection.s);
  }

  private py(y: number): number {
    return Math.round(this.projection.cy + (y - H / 2) * this.projection.s);
  }

  private screenToWorld(sx: number, sy: number): { x: number; y: number } {
    const p = this.projection;
    return { x: W / 2 + (sx - p.cx) / p.s, y: H / 2 + (sy - p.cy) / p.s };
  }

  private cardSlotAt(sx: number, sy: number): number {
    const p = this.projection;
    if (sy < p.handTop) return -1;
    const width = this.scale.width;
    const cardW = (width - HAND_MARGIN * 2 - HAND_GAP * 4) / CARD_SLOTS;
    if (sx < HAND_MARGIN || sx > width - HAND_MARGIN) return -1;
    const index = Math.floor((sx - HAND_MARGIN) / (cardW + HAND_GAP));
    return index >= 0 && index < CARD_SLOTS ? index : -1;
  }

  /* ------------------------------- rendering ------------------------------- */

  private render(): void {
    this.drawArena();
    this.drawEntities();
    this.drawEffects();
    this.drawHand();
    this.drawBanner();
    this.drawTexts();
  }

  /* -------------------------------- arena --------------------------------- */

  private selectedType(): CardType | null {
    const index = this.session.state.selected;
    if (index === null) return null;
    return cardById(this.session.localHand[index] ?? "")?.type ?? null;
  }

  private drawArena(): void {
    const g = this.arenaG;
    if (!g) return;
    const p = this.projection;
    const st = this.session.state;
    const type = this.selectedType();
    const key = [
      p.s.toFixed(4),
      this.scale.width,
      this.scale.height,
      st.selected ?? "none",
      type ?? "none",
      this.session.onlineSeat,
      st.overtime ? "ot" : "match",
    ].join("|");
    if (key === this.arenaKey) return;
    this.arenaKey = key;
    g.clear();

    const x0 = this.px(0);
    const y0 = this.py(0);
    const x1 = this.px(W);
    const y1 = this.py(H);
    const w = x1 - x0;
    const hh = y1 - y0;
    if (w <= 4 || hh <= 4) return;

    // Raised silver table edge around a sunken playfield well.
    bevelRect(g, x0 - 8, y0 - 8, w + 16, hh + 16, {
      fill: COL.surface,
      light: COL.white,
      dark: COL.surfaceDeep,
      thickness: 4,
    });
    bevelRect(g, x0, y0, w, hh, {
      raised: false,
      fill: COL.fieldDeep,
      light: COL.white,
      dark: COL.muted,
      thickness: 2,
    });

    const riverTop = this.py(RIVER_Y - 22);
    const riverBottom = this.py(RIVER_Y + 22);
    const innerX = x0 + 2;
    const innerW = w - 4;

    // Two-sided field: the rival half is denser, the player half sparser.
    ditherFill(g, innerX, y0 + 2, innerW, riverTop - (y0 + 2), COL.field, COL.fieldDeep, DITHER.check75, 4);
    ditherFill(
      g,
      innerX,
      riverBottom,
      innerW,
      y1 - 2 - riverBottom,
      COL.field,
      COL.fieldDeep,
      DITHER.check25,
      4,
    );

    this.drawLanes(g);

    // River: a navy channel with stepped cyan ripples.
    ditherFill(
      g,
      innerX,
      riverTop,
      innerW,
      riverBottom - riverTop,
      COL.deepNavy,
      VGA.navy,
      DITHER.check50,
      4,
    );
    const ripple = st.overtime ? COL.danger : COL.cyan;
    const rippleW = Math.max(4, Math.round(10 * p.s));
    for (let x = 6; x < W - 6; x += 26) {
      pixelRect(g, this.px(x), this.py(RIVER_Y - 12), rippleW, 2, ripple);
      pixelRect(g, this.px(x + 13), this.py(RIVER_Y + 8), rippleW, 2, ripple);
    }
    pixelRect(g, innerX, riverTop - 1, innerW, 1, COL.black);
    pixelRect(g, innerX, riverBottom, innerW, 1, COL.black);

    // Bridges: raised plank walkways over the water.
    for (const bx of BRIDGES) {
      const left = this.px(bx - BRIDGE_W / 2);
      const right = this.px(bx + BRIDGE_W / 2);
      const top = riverTop - 6;
      const height = riverBottom - riverTop + 12;
      hardShadow(g, left, top, right - left, height, 2, COL.black);
      bevelRect(g, left, top, right - left, height, {
        fill: COL.brown,
        light: COL.brownLight,
        dark: COL.deepMaroon,
        thickness: 2,
      });
      for (let yy = top + 4; yy < top + height - 3; yy += 6) {
        pixelRect(g, left + 2, yy, right - left - 4, 2, COL.brownLight);
      }
      pixelRect(g, left + 1, top + 1, 2, height - 2, COL.accent);
      pixelRect(g, right - 3, top + 1, 2, height - 2, COL.accent);
    }

    // Deploy zone: a stepped dither over the legal half, never an alpha wash.
    if (type !== null) {
      const seat = this.session.onlineSeat;
      const spell = type === "spell";
      const top = spell ? y0 + 3 : seat === 1 ? y0 + 3 : this.py(RIVER_Y + 8);
      const bottom = spell ? y1 - 3 : seat === 1 ? this.py(RIVER_Y - 8) : y1 - 3;
      ditherFill(g, innerX, top, innerW, bottom - top, COL.fieldDeep, COL.accent, DITHER.check25, 4);
      const edgeY = spell ? top : seat === 1 ? bottom : top;
      for (let x = 0; x < W; x += 18) {
        pixelRect(g, this.px(x), edgeY, Math.max(3, Math.round(9 * p.s)), 2, COL.accent);
      }
    }

    // Faction markers beside the side labels: square is seat 0, diamond seat 1.
    pixelRect(g, this.px(6), this.py(20) - 2, 5, 5, COL.accent);
    fillPolygon(
      g,
      [
        [this.px(8), this.py(20) - 4],
        [this.px(11), this.py(20)],
        [this.px(8), this.py(20) + 4],
        [this.px(5), this.py(20)],
      ],
      COL.rival,
    );
  }

  private drawLanes(g: Phaser.GameObjects.Graphics): void {
    const princessX = [W * 0.22, W * 0.78] as const;
    for (let lane = 0; lane < 2; lane += 1) {
      const towerX = princessX[lane] ?? W * 0.5;
      const bridgeX = BRIDGES[lane] ?? W * 0.5;
      for (const side of ["bottom", "top"] as const) {
        const near = side === "bottom" ? this.py(H - 250) : this.py(250);
        const far = side === "bottom" ? this.py(RIVER_Y + 26) : this.py(RIVER_Y - 26);
        const fromX = this.px(towerX);
        const toX = this.px(bridgeX);
        const points: Array<[number, number]> = [
          [fromX - 22, near],
          [fromX + 22, near],
          [toX + 30, far],
          [toX - 30, far],
        ];
        fillPolygon(g, points, COL.surfaceDeep);
        ditherPolygon(g, points, COL.surface, { rowStep: 6, period: 8, duty: 4 });
        const [a, b, c, d] = points;
        if (a && d) pixelLine(g, a[0], a[1], d[0], d[1], COL.black, 1);
        if (b && c) pixelLine(g, b[0], b[1], c[0], c[1], COL.black, 1);
      }
    }
  }

  /* ------------------------------- entities ------------------------------- */

  private drawEntities(): void {
    const g = this.entityG;
    if (!g) return;
    g.clear();
    const st = this.session.state;
    for (const tower of st.towers) this.drawTower(g, tower);
    const items: Array<{ y: number; draw: () => void }> = [];
    for (const unit of st.units) items.push({ y: unit.y, draw: () => this.drawUnit(g, unit) });
    for (const building of st.buildings) {
      items.push({ y: building.y, draw: () => this.drawBuilding(g, building) });
    }
    items.sort((a, b) => a.y - b.y);
    for (const item of items) item.draw();
    if (this.cursorActive && st.selected !== null) this.drawCursor(g);
  }

  private drawTower(g: Phaser.GameObjects.Graphics, tower: Tower): void {
    if (tower.dead) return;
    const s = this.projection.s;
    const x = this.px(tower.x);
    const y = this.py(tower.y);
    const r = Math.max(8, Math.round(tower.radius * s));
    const player = tower.side === "player";
    const king = tower.kind === "king";
    const body = player ? COL.accent : COL.rival;
    const bodyDark = player ? MIX.brown : COL.deepMaroon;
    const light = player ? COL.white : COL.silverLight;
    const w = Math.round(r * (king ? 2 : 1.6));
    const hh = Math.round(r * (king ? 1.8 : 1.5));
    const left = x - Math.floor(w / 2);
    const top = y - Math.floor(hh / 2);

    pixelEllipse(
      g,
      x,
      y + Math.floor(hh / 2),
      Math.max(5, Math.round(w * 0.5)),
      Math.max(2, Math.round(r * 0.28)),
      COL.black,
    );

    bevelRect(g, left, top, w, hh, { fill: body, light, dark: bodyDark, thickness: 2 });
    for (let yy = top + 5; yy < top + hh - 3; yy += 5) {
      pixelRect(g, left + 2, yy, w - 4, 1, bodyDark);
      const offset = ((yy - top) / 5) % 2 === 0 ? 4 : 0;
      pixelRect(g, left + 4 + offset, yy - 4, 1, 4, bodyDark);
      pixelRect(g, left + w - 6 - offset, yy - 4, 1, 4, bodyDark);
    }

    if (king) {
      // Crown: three points over a solid band.
      pixelRect(g, x - Math.round(w * 0.3), top - 4, Math.round(w * 0.6), 3, VGA.yellow);
      for (const ox of [-0.3, 0, 0.3]) {
        pixelRect(g, x + Math.round(w * ox) - 1, top - 8, 2, 5, VGA.yellow);
      }
    } else if (player) {
      // Square-coded keep: flat battlements.
      for (const ox of [-0.35, 0, 0.35]) {
        pixelRect(g, x + Math.round(w * ox) - 2, top - 4, 4, 5, body);
      }
    } else {
      // Diamond-coded rival: a stepped pointed roof.
      const roofH = Math.max(5, Math.round(r * 0.7));
      fillPolygon(
        g,
        [
          [left - 2, top + 2],
          [x, top - roofH],
          [left + w + 2, top + 2],
        ],
        bodyDark,
      );
      fillPolygon(
        g,
        [
          [left + 2, top + 2],
          [x, top - Math.round(roofH * 0.6)],
          [left + w - 2, top + 2],
        ],
        body,
      );
    }

    const gateW = Math.max(6, Math.floor(w * 0.34));
    const gateH = Math.max(6, Math.floor(hh * 0.32));
    const gateX = x - Math.floor(gateW / 2);
    const gateY = top + hh - gateH - 2;
    wellRect(g, gateX, gateY, gateW, gateH, COL.black, {
      thickness: 1,
      light: COL.prop,
      dark: COL.deepGray,
    });
    if (king && !tower.active) {
      for (let bx = gateX + 1; bx < gateX + gateW - 1; bx += 3) {
        pixelRect(g, bx, gateY + 1, 1, gateH - 2, COL.silverLight);
      }
      pixelRect(g, gateX + 1, gateY + Math.floor(gateH / 2), gateW - 2, 1, COL.silverLight);
    }

    // Segmented HP well under the tower.
    const bw = Math.max(18, Math.round(w * 1.15));
    const bh = 6;
    const bx = x - Math.floor(bw / 2);
    const by = top + hh + 4;
    wellRect(g, bx, by, bw, bh, COL.black, {
      thickness: 1,
      light: COL.prop,
      dark: COL.deepGray,
    });
    const frac = clamp(tower.hp / Math.max(1, tower.maxHp), 0, 1);
    const segments = 6;
    const segW = Math.floor((bw - 2) / segments);
    for (let i = 0; i < segments; i += 1) {
      if (frac < (i + 0.5) / segments) continue;
      pixelRect(
        g,
        bx + 1 + i * segW,
        by + 1,
        Math.max(1, segW - 1),
        bh - 2,
        player ? COL.reward : COL.danger,
      );
    }
  }

  private drawUnit(g: Phaser.GameObjects.Graphics, unit: Unit): void {
    const s = this.projection.s;
    const x = this.px(unit.x);
    const y = this.py(unit.y);
    const r = Math.max(5, unit.radius * s);
    const body = snapToPalette(unit.color);

    pixelEllipse(
      g,
      x,
      y + Math.round(r * 0.7),
      Math.max(3, Math.round(r * 0.9)),
      Math.max(2, Math.round(r * 0.32)),
      COL.black,
    );

    const art = UNIT_ART[unit.card] ?? FALLBACK_ART;
    const rows = unit.side === "player" ? art : art.slice().reverse();
    const palette: Record<string, number> = {
      W: COL.white,
      X: body,
      K: COL.black,
      Y: COL.accent,
      S: COL.silverLight,
    };
    const scale = Math.max(1, Math.round(r / 6));
    stampSprite(g, rows, palette, x, y - Math.round(r * 0.2), scale);

    // Faction base: square for seat 0, diamond for seat 1.
    if (unit.side === "player") {
      pixelRect(g, x - 3, y + Math.round(r * 0.8), 7, 2, COL.accent);
    } else {
      fillPolygon(
        g,
        [
          [x, y + Math.round(r * 0.8) - 2],
          [x + 3, y + Math.round(r * 0.8)],
          [x, y + Math.round(r * 0.8) + 2],
          [x - 3, y + Math.round(r * 0.8)],
        ],
        COL.rival,
      );
    }

    const bw = Math.max(10, Math.round(r * 1.7));
    const bx = x - Math.floor(bw / 2);
    const by = y - Math.round(r) - 7;
    pixelRect(g, bx, by, bw, 3, COL.black);
    const frac = clamp(unit.hp / Math.max(1, unit.maxHp), 0, 1);
    pixelRect(g, bx + 1, by + 1, Math.max(0, Math.round((bw - 2) * frac)), 1, unit.side === "player" ? COL.reward : COL.danger);
  }

  private drawBuilding(g: Phaser.GameObjects.Graphics, building: Building): void {
    const s = this.projection.s;
    const x = this.px(building.x);
    const y = this.py(building.y);
    const r = Math.max(6, building.radius * s);
    const size = Math.max(10, Math.round(r * 1.6));
    const body = snapToPalette(building.color);
    const left = x - Math.floor(size / 2);
    const top = y - Math.floor(size / 2);

    pixelEllipse(
      g,
      x,
      y + Math.floor(size / 2),
      Math.max(4, Math.round(size * 0.5)),
      Math.max(2, Math.round(size * 0.22)),
      COL.black,
    );
    hardShadow(g, left, top, size, size, 2, COL.black);
    bevelRect(g, left, top, size, size, {
      fill: body,
      light: COL.white,
      dark: COL.muted,
      thickness: 2,
    });
    wellRect(g, left + 3, top + 3, size - 6, size - 8, COL.black, {
      thickness: 1,
      light: COL.prop,
      dark: COL.deepGray,
    });
    pixelRect(g, x - 2, top + 4, 4, Math.max(3, size - 9), COL.prop);
    pixelRect(g, x - 1, top + 5, 2, Math.max(1, size - 11), COL.silverLight);

    if (building.side === "player") {
      pixelRect(g, x - 3, y + Math.round(size * 0.5), 7, 2, COL.accent);
    } else {
      fillPolygon(
        g,
        [
          [x, y + Math.round(size * 0.5) - 2],
          [x + 3, y + Math.round(size * 0.5)],
          [x, y + Math.round(size * 0.5) + 2],
          [x - 3, y + Math.round(size * 0.5)],
        ],
        COL.rival,
      );
    }

    const bw = Math.max(14, Math.round(size * 1.3));
    const bx = x - Math.floor(bw / 2);
    const by = top - 7;
    pixelRect(g, bx, by, bw, 4, COL.black);
    const frac = clamp(building.hp / Math.max(1, building.maxHp), 0, 1);
    pixelRect(g, bx + 1, by + 1, Math.max(0, Math.round((bw - 2) * frac)), 2, building.side === "player" ? COL.reward : COL.danger);
  }

  private drawCursor(g: Phaser.GameObjects.Graphics): void {
    const x = this.px(this.cursor.x);
    const y = this.py(this.cursor.y);
    const r = Math.max(7, Math.round(14 * this.projection.s));
    pixelEllipseOutline(g, x, y, r, r, COL.accent, 2);
    pixelRect(g, x - 1, y - 1, 3, 3, COL.accent);
    const inner = Math.round(r * 0.5);
    const outer = Math.round(r * 1.5);
    pixelLine(g, x - outer, y, x - inner, y, COL.accent, 2);
    pixelLine(g, x + inner, y, x + outer, y, COL.accent, 2);
    pixelLine(g, x, y - outer, x, y - inner, COL.accent, 2);
    pixelLine(g, x, y + inner, x, y + outer, COL.accent, 2);
  }

  private drawEffects(): void {
    const g = this.fxG;
    if (!g) return;
    g.clear();
    const s = this.projection.s;
    for (const effect of this.session.state.effects) {
      const k = clamp(effect.life / 0.5, 0, 1);
      const x = this.px(effect.x);
      const y = this.py(effect.y);
      const base = snapToPalette(effect.color);
      const r = Math.max(3, Math.round(effect.r * s));

      if (effect.type === "hit") {
        const arm = k > 0.5 ? 4 : 2;
        pixelRect(g, x - arm, y - 1, arm * 2, 2, base);
        pixelRect(g, x - 1, y - arm, 2, arm * 2, base);
        continue;
      }

      const tier = k > 0.66 ? 0 : k > 0.33 ? 1 : 2;
      const outline = [COL.white, base, COL.muted][tier] ?? base;
      const thickness = tier === 0 ? 3 : 2;
      pixelEllipseOutline(g, x, y, r, Math.max(2, Math.round(r * 0.72)), outline, thickness);
      if (effect.type === "pulse") pixelRect(g, x - 2, y - 2, 4, 4, base);
    }
  }

  /* --------------------------------- hand ---------------------------------- */

  private drawHand(): void {
    const g = this.handG;
    if (!g) return;
    g.clear();
    const p = this.projection;
    const width = this.scale.width;
    const st = this.session.state;

    // Silver toolbar with a sunken elixir meter along its top edge.
    bevelRect(g, 0, p.handTop, width, p.handH, {
      fill: COL.surface,
      light: COL.white,
      dark: COL.surfaceDeep,
      thickness: 2,
    });
    const pipX = HAND_MARGIN;
    const pipY = p.handTop + 3;
    const pipH = 4;
    const pipArea = width - HAND_MARGIN * 2;
    wellRect(g, pipX, pipY, pipArea, pipH, COL.black, {
      thickness: 1,
      light: COL.prop,
      dark: COL.deepGray,
    });
    const pipW = Math.max(2, Math.floor((pipArea - 2 - 9) / 10));
    const elixir = Math.floor(this.session.localElixir);
    for (let i = 0; i < 10; i += 1) {
      pixelRect(
        g,
        pipX + 1 + i * (pipW + 1),
        pipY + 1,
        pipW,
        pipH - 2,
        i < elixir ? COL.accent : COL.fieldDeep,
      );
    }

    const cardW = (width - HAND_MARGIN * 2 - HAND_GAP * 4) / CARD_SLOTS;
    const cardsTop = p.handTop + 8;
    const cardH = p.handH - 12;
    const hand = this.session.localHand;
    const next = this.session.localNext;
    const elixirNow = this.session.localElixir;

    for (let i = 0; i < CARD_SLOTS; i += 1) {
      const isNext = i === 4;
      const id = isNext ? next : hand[i];
      const card = id ? cardById(id) : undefined;
      const x = HAND_MARGIN + i * (cardW + HAND_GAP);
      const selected = !isNext && st.selected === i;
      const affordable = card ? elixirNow >= card.cost : false;
      const lift = selected ? 2 : 0;
      const top = cardsTop - lift;
      const ch = cardH + lift;
      const w = Math.max(2, Math.floor(cardW));

      if (isNext) {
        wellRect(g, x, top, w, ch, COL.deepGray, {
          thickness: 2,
          light: COL.prop,
          dark: COL.black,
        });
        ditherFill(g, x + 2, top + 2, w - 4, ch - 4, COL.deepGray, COL.black, DITHER.check25, 2);
      } else {
        hardShadow(g, x, top, w, ch, 2, COL.black);
        bevelRect(g, x, top, w, ch, {
          fill: selected ? VGA.navy : affordable ? COL.paper : COL.silverLight,
          light: selected ? COL.accent : COL.white,
          dark: selected ? COL.black : COL.surfaceDeep,
          thickness: 2,
        });
        if (!affordable) {
          ditherFill(g, x + 2, top + 2, w - 4, ch - 4, COL.silverLight, COL.prop, DITHER.check25, 2);
        }
        if (selected) pixelRect(g, x, top + ch - 3, w, 3, COL.accent);
      }

      // Cost as segmented pips, then a shape mark for the card type.
      const cost = card?.cost ?? 0;
      for (let pip = 0; pip < Math.min(5, cost); pip += 1) {
        pixelRect(g, x + 4 + pip * 5, top + 4, 4, 4, COL.black);
        pixelRect(
          g,
          x + 5 + pip * 5,
          top + 5,
          2,
          2,
          isNext ? COL.prop : affordable ? COL.accent : COL.muted,
        );
      }
      if (card) this.drawTypeMark(g, card.type, x + w - 6, top + ch - 7, isNext ? COL.prop : COL.black);
    }
  }

  private drawTypeMark(
    g: Phaser.GameObjects.Graphics,
    type: CardType,
    x: number,
    y: number,
    color: number,
  ): void {
    if (type === "troop") {
      pixelLine(g, x - 3, y + 2, x, y - 2, color, 2);
      pixelLine(g, x, y - 2, x + 3, y + 2, color, 2);
    } else if (type === "spell") {
      pixelRect(g, x - 1, y - 4, 2, 8, color);
      pixelRect(g, x - 4, y - 1, 8, 2, color);
    } else {
      pixelRect(g, x - 3, y - 3, 6, 2, color);
      pixelRect(g, x - 3, y + 1, 6, 2, color);
      pixelRect(g, x - 3, y - 3, 2, 6, color);
      pixelRect(g, x + 1, y - 3, 2, 6, color);
    }
  }

  /* -------------------------------- banner --------------------------------- */

  private bannerOn(): boolean {
    if (!this.banner || this.clockMs >= this.banner.until) return false;
    const remaining = this.banner.until - this.clockMs;
    return remaining > 250 || Math.floor(remaining / 90) % 2 === 0;
  }

  private bannerPlate(): { x: number; y: number; w: number; h: number } | null {
    if (!this.banner) return null;
    const width = this.scale.width;
    const natural = Math.round(this.banner.text.length * 12 + 44);
    const w = Math.max(120, Math.min(width - 16, natural));
    const lines = Math.max(1, Math.ceil((this.banner.text.length * 12) / Math.max(60, w - 44)));
    const height = lines * 26 + 10;
    return {
      x: Math.round(width / 2 - w / 2),
      y: Math.round(this.py(H * 0.3) - height / 2),
      w,
      h: height,
    };
  }

  private drawBanner(): void {
    const g = this.bannerG;
    if (!g) return;
    g.clear();
    if (!this.banner || !this.bannerOn()) return;
    const plate = this.bannerPlate();
    if (!plate) return;
    const { x, y, w, h: plateH } = plate;

    hardShadow(g, x, y, w, plateH, 2, COL.black);
    bevelRect(g, x, y, w, plateH, {
      fill: COL.fieldDeep,
      light: COL.accent,
      dark: COL.black,
      thickness: 2,
    });

    const mx = x + 14;
    const my = y + Math.floor(plateH / 2);
    if (this.banner.warn) {
      pixelLine(g, mx - 4, my - 4, mx + 4, my + 4, COL.danger, 2);
      pixelLine(g, mx + 4, my - 4, mx - 4, my + 4, COL.danger, 2);
    } else {
      pixelRect(g, mx - 6, my + 1, 13, 3, COL.accent);
      for (const ox of [-6, -1, 4]) {
        pixelRect(g, mx + ox, my - 4, 3, 5, COL.accent);
      }
    }
  }

  /* --------------------------------- texts --------------------------------- */

  private drawTexts(): void {
    const p = this.projection;
    const width = this.scale.width;

    if (this.bannerText) {
      const plate = this.bannerOn() ? this.bannerPlate() : null;
      if (this.banner && plate) {
        this.bannerText
          .setVisible(true)
          .setText(this.banner.text)
          .setColor(hex(this.banner.color))
          .setPosition(Math.round(width / 2 + 6), Math.round(plate.y + plate.h / 2));
      } else {
        this.bannerText.setVisible(false);
      }
    }

    if (this.hintText) {
      if (this.session.hintOn) {
        const label = this.hintLine();
        if (label !== this.hintLabel) {
          this.hintLabel = label;
          this.hintText.setText(label);
        }
        this.hintText.setVisible(true).setPosition(8, Math.round(p.handTop - 8));
      } else {
        this.hintText.setVisible(false);
      }
    }

    const cardW = (width - HAND_MARGIN * 2 - HAND_GAP * 4) / CARD_SLOTS;
    const cardsTop = p.handTop + 8;
    const cardH = p.handH - 12;
    const st = this.session.state;
    const hand = this.session.localHand;
    const next = this.session.localNext;
    const elixirNow = this.session.localElixir;
    for (let i = 0; i < CARD_SLOTS; i += 1) {
      const node = this.cardTexts[i];
      if (!node) continue;
      const isNext = i === 4;
      const id = isNext ? next : hand[i];
      const card = id ? cardById(id) : undefined;
      const selected = !isNext && st.selected === i;
      const lift = selected ? 2 : 0;
      const label = card
        ? `${card.name}\n${card.cost} \u00b7 ${isNext ? "next" : card.type}`
        : "\u2014";
      if (this.cardLabels[i] !== label) {
        this.cardLabels[i] = label;
        node.setText(label);
      }
      const affordable = card ? elixirNow >= card.cost : false;
      const color = isNext
        ? hex(COL.silverLight)
        : selected
          ? hex(COL.white)
          : affordable
            ? hex(COL.black)
            : hex(COL.muted);
      if (this.cardColors[i] !== color) {
        this.cardColors[i] = color;
        node.setColor(color);
      }
      node.setPosition(
        Math.round(HAND_MARGIN + i * (cardW + HAND_GAP) + cardW / 2),
        Math.round(cardsTop - lift + (cardH + lift) / 2 + 4),
      );
    }

    const youTop = this.session.onlineSeat === 1;
    this.sideTexts[0]
      ?.setText(youTop ? "YOU" : "RIVAL")
      .setPosition(this.px(14), this.py(20));
    this.sideTexts[1]
      ?.setText(youTop ? "RIVAL" : "YOU")
      .setPosition(this.px(14), this.py(H - 20));
  }

  private hintLine(): string {
    const st = this.session.state;
    if (st.phase === "over") {
      return this.session.onlineMode
        ? "Hint: battle over."
        : "Hint: battle over \u2014 retry or go to the next level.";
    }
    if (st.selected === null) {
      return "Hint: tap a card (or 1-4), then tap your half of the arena to deploy.";
    }
    const card = cardById(this.session.localHand[st.selected] ?? "");
    if (card?.type === "spell") return `Hint: ${card.name} can be cast anywhere \u2014 aim at the enemy push.`;
    if (this.session.localElixir < (card?.cost ?? 0)) return "Hint: not enough elixir \u2014 defend first, then push.";
    const half = this.session.onlineSeat === 1 ? "above" : "below";
    return `Hint: ${card?.name ?? "card"} deploys on your half (${half} the river).`;
  }

  private showBanner(text: string, durationMs: number, color: number = COL.white, warn = false): void {
    this.banner = { text, until: this.clockMs + durationMs, color, warn };
  }

  /* ---------------------------------- HUD ---------------------------------- */

  private updateHud(): void {
    const session = this.session;
    const st = session.state;
    const online = session.onlineMode;
    this.shell.setChip("phase", st.phase === "over" ? "Over" : st.overtime ? "OT" : formatTime(st.timeLeft));
    this.shell.setChip("elixir", `${Math.floor(session.localElixir)}/${MAX_ELIXIR}`);
    this.shell.setChip("crowns", `${st.crowns.player} - ${st.crowns.enemy}`);
    this.shell.setChip("level", online ? `Room ${session.onlineCode}` : String(session.levelIndex));
    this.shell.setChip(
      "best",
      online ? `Seat ${session.onlineSeat + 1}` : `${session.bestLevel} \u00b7 ${session.trophies}`,
    );
    this.shell.setChip("next", cardById(session.localNext)?.name ?? "\u2014");
    this.shell.setChip("mode", online ? "room" : st.timeLeft <= DOUBLE_TIME || st.overtime ? "x2" : "1v1");
    this.shell.setChip(
      "objective",
      online ? "Destroy more towers than your rival" : session.level.objective.text,
    );
  }

  private showResult(result: ClashMatchResult): void {
    this.updateHud();
    const lines: string[] = [
      `Level ${result.level}${result.endless ? "" : `/${CAMPAIGN_LEVELS}`} \u00b7 ${result.name}`,
      `Crowns ${result.crowns[0]} - ${result.crowns[1]}`,
    ];
    if (result.practice) {
      lines.push("Practice run \u2014 progress, trophies and unlocks were not saved.");
    } else {
      lines.push(`Trophies: ${result.trophies}${result.won ? ` (+${result.reward})` : ""}`);
      if (result.won) {
        if (result.campaignComplete) lines.push("Campaign complete! Endless mode 101+ unlocked.");
        else lines.push(`Victory \u2014 level ${result.level + 1} unlocked.`);
        if (result.best) lines.push("New best level!");
      } else if (result.draw) {
        lines.push("Draw \u2014 no trophies lost, try again.");
      } else {
        lines.push("Defeat \u2014 -5 trophies, try again.");
      }
    }

    const actions: DialogAction[] = [{ label: "Retry", onClick: () => this.restartLevel() }];
    if (result.won) {
      actions.push({
        label: result.level >= CAMPAIGN_LEVELS ? "Start endless" : "Next level",
        variant: "primary",
        onClick: () => this.nextLevel(),
      });
    } else {
      actions.push({ label: "Try again", variant: "primary", onClick: () => this.restartLevel() });
    }

    this.shell.showDialog("result", {
      title: result.won ? "Victory" : result.draw ? "Draw" : "Defeat",
      body: h("div", {}, ...lines.map((line) => h("p", { text: line }))),
      actions,
    });
  }

  private showOnlineResult(result: ClashOnlineEnd): void {
    this.updateHud();
    this.shell.showDialog("result", {
      title: result.won ? "Victory" : result.draw ? "Draw" : "Defeat",
      body: h(
        "div",
        {},
        h("p", { text: `Crowns ${result.crowns[0]} - ${result.crowns[1]}` }),
        h("p", {
          text: result.won
            ? "You destroyed more towers than your rival."
            : result.draw
              ? "Both arenas stood even."
              : "Your rival won this duel.",
        }),
      ),
      actions: [{ label: "Close", variant: "primary" }],
    });
  }
}
