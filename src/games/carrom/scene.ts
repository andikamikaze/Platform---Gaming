/*
 * Phaser view for Carrom. Rules, physics and campaign state live in
 * logic.ts / session.ts; this scene draws the board and turns pointer,
 * keyboard and touch-pad input into shots.
 *
 * Visuals follow the retro OS 9x pixel kit: a teal dithered desktop, a silver
 * application window with a navy title bar, a warm VGA-brown carrom board in
 * a sunken well and beveled coin ellipses. Game rules never live here.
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
  pixelRect,
  pixelTextStyle,
  wellRect,
} from "../../engine/pixel";
import type { SeatIndex } from "../../shared/player";
import type { GameShell } from "../../shell/GameShell";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import {
  BASE_Y,
  BOARD,
  POCKET_R,
  POCKETS,
  R_STR,
  WALL,
  type Body,
  clamp01,
  predictPath,
} from "./logic";
import { CarromSession, type CarromRoundResult, type CheatKey } from "./session";
import { CAMPAIGN_LEVELS } from "./levels";

const C = cartridge("carrom");

/* Desktop and OS chrome. */
const DESKTOP = VGA.teal;
const DESKTOP_DEEP = MIX.deepTeal;
const CHROME = VGA.silver;
const CHROME_LIGHT = VGA.white;
const CHROME_DARK = MIX.inkMuted;
const TITLE = VGA.navy;
const TITLE_SHADE = MIX.deepNavy;

/* Warm wooden board in VGA brown steps. */
const WOOD = MIX.brown;
const WOOD_FIELD = MIX.brownLight;
const WOOD_LIGHT = MIX.brownLight;
const WOOD_DARK = MIX.deepMaroon;
const WOOD_GRAIN = MIX.brown;

/* Pockets are sunken holes: shadowed upper-left rim, lit lower-right lip. */
const POCKET_RIM = MIX.deepMaroon;
const POCKET_LIP = MIX.brownLight;
const POCKET_HOLE = VGA.black;
const POCKET_DEPTH = MIX.deepGray;

/* Coins: stacked ellipses read as a beveled edge, face, ring and gloss. */
const WHITE_EDGE = MIX.inkMuted;
const WHITE_LIP = VGA.white;
const WHITE_FACE = VGA.white;
const WHITE_RING = VGA.silver;
const WHITE_GLOSS = VGA.white;
const BLACK_EDGE = VGA.black;
const BLACK_LIP = MIX.inkMuted;
const BLACK_FACE = MIX.deepGray;
const BLACK_RING = VGA.gray;
const BLACK_GLOSS = VGA.gray;
const QUEEN_EDGE = MIX.deepMaroon;
const QUEEN_LIP = VGA.maroon;
const QUEEN_FACE = VGA.red;
const QUEEN_RING = VGA.maroon;
const QUEEN_GLOSS = VGA.white;

/* Striker: a chunky navy/cyan disc with a white sheen. */
const STRIKER_EDGE = VGA.navy;
const STRIKER_LIP = VGA.cyan;
const STRIKER_FACE = VGA.blue;
const STRIKER_GLOSS = VGA.white;
const AIM_RING = C.accent;

/* Aim guide: stepped dots, colour by power. */
const GUIDE_LOW = VGA.lime;
const GUIDE_MID = VGA.yellow;
const GUIDE_HIGH = VGA.red;
const PULL = MIX.silverLight;

/* Chrome layout steps, all even so bevels land on the pixel grid. */
const TITLE_H = 20;
const STATUS_H = 28;
const GAP = 6;
const CHROME_PAD = 6;
const QUEEN_CELL_W = 52;

export interface CarromSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

interface BoardRect {
  x: number;
  y: number;
  size: number;
  scale: number;
}

interface ChromeMetrics {
  x: number;
  y: number;
  w: number;
  h: number;
  innerX: number;
  innerW: number;
  titleY: number;
  titleH: number;
  statusY: number;
  statusH: number;
  statusMidY: number;
  leftX: number;
  queenX: number;
  rightX: number;
  cellW: number;
  queenW: number;
  rightW: number;
}

interface Point {
  x: number;
  y: number;
}

type CoinKind = "white" | "black" | "queen";

const EMPTY_CHROME: ChromeMetrics = {
  x: 0,
  y: 0,
  w: 0,
  h: 0,
  innerX: 0,
  innerW: 0,
  titleY: 0,
  titleH: TITLE_H,
  statusY: 0,
  statusH: STATUS_H,
  statusMidY: 0,
  leftX: 0,
  queenX: 0,
  rightX: 0,
  cellW: 0,
  queenW: QUEEN_CELL_W,
  rightW: 0,
};

export class CarromScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: CarromSceneHooks;
  readonly session: CarromSession;

  private desktop: Phaser.GameObjects.TileSprite | null = null;
  private chromeG: Phaser.GameObjects.Graphics | null = null;
  private boardRoot: Phaser.GameObjects.Container | null = null;
  private boardGfx: Phaser.GameObjects.Graphics | null = null;
  private coinGfx: Phaser.GameObjects.Graphics | null = null;
  private guideGfx: Phaser.GameObjects.Graphics | null = null;
  private fxLayer: Phaser.GameObjects.Container | null = null;
  private titleText: Phaser.GameObjects.Text | null = null;
  private turnLabelText: Phaser.GameObjects.Text | null = null;
  private scoreWText: Phaser.GameObjects.Text | null = null;
  private scoreBText: Phaser.GameObjects.Text | null = null;
  private queenText: Phaser.GameObjects.Text | null = null;

  private rect: BoardRect = { x: 0, y: 0, size: 0, scale: 1 };
  private chrome: ChromeMetrics = EMPTY_CHROME;

  private aimAngle = -Math.PI / 2;
  private aimPower = 0.55;
  private pulling = false;
  private pullPt: Point | null = null;
  private ptrMode: "pull" | "slide" | null = null;
  private lastTurnId = -1;
  private aiTimer: Phaser.Time.TimerEvent | null = null;
  private readonly padNext = new Map<string, number>();

  constructor(shell: GameShell, hooks: CarromSceneHooks) {
    super("carrom");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new CarromSession({
      onHud: () => this.syncHud(),
      onEnd: (result) => this.handleEnd(result),
      onPop: (text, x, y) => this.pop(text, x, y),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(DESKTOP);

    const desktopKey = patternTexture(
      this,
      "carrom-desktop",
      DESKTOP,
      DESKTOP_DEEP,
      DITHER.check50,
      2,
    );
    this.desktop = this.add
      .tileSprite(0, 0, this.scale.width, this.scale.height, desktopKey)
      .setOrigin(0)
      .setDepth(-1);

    this.chromeG = this.add.graphics().setDepth(0);
    this.boardRoot = this.add.container(0, 0).setDepth(1);
    this.boardGfx = this.add.graphics();
    this.coinGfx = this.add.graphics();
    this.guideGfx = this.add.graphics();
    this.boardRoot.add([this.boardGfx, this.coinGfx, this.guideGfx]);
    this.fxLayer = this.add.container(0, 0).setDepth(10);
    this.buildTexts();

    this.input.mouse?.disableContextMenu();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.aiTimer?.remove(false);
      this.aiTimer = null;
      this.input.keyboard?.removeAllListeners();
      this.input.off("pointerdown", this.onPointerDown, this);
      this.input.off("pointermove", this.onPointerMove, this);
      this.input.off("pointerup", this.onPointerUp, this);
      this.input.off("pointerupoutside", this.onPointerUp, this);
    });

    this.layout();
    this.lastTurnId = -1;
    this.syncHud();
    this.scheduleAi();
  }

  update(_time: number, delta: number): void {
    if (!this.shell.isPaused()) this.session.advance(delta / 1000);
    this.syncTurnAim();
    this.handlePad();
    this.renderDynamics();
    this.scheduleAi();
  }

  /* ------------------------------ public controls ---------------------------- */

  restartLevel(): void {
    this.shell.hideDialog("result");
    this.session.restart();
    this.lastTurnId = -1;
    this.aimAngle = -Math.PI / 2;
    this.aimPower = 0.55;
    this.syncHud();
    this.scheduleAi();
  }

  nextLevel(): void {
    this.shell.hideDialog("result");
    this.session.next();
    this.lastTurnId = -1;
    this.aimAngle = -Math.PI / 2;
    this.aimPower = 0.55;
    this.syncHud();
    this.scheduleAi();
  }

  /** Pause menu: wipe progress and start the campaign over. */
  newGame(): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.session.newGame();
    this.lastTurnId = -1;
    this.aimAngle = -Math.PI / 2;
    this.aimPower = 0.55;
    this.syncHud();
    this.scheduleAi();
  }

  /** Loads an arbitrary level for practice; progress is never saved. */
  loadLevel(index: number): void {
    this.shell.hideDialog("result");
    this.session.cheatJump(Math.max(1, Math.floor(index)));
    this.lastTurnId = -1;
    this.aimAngle = -Math.PI / 2;
    this.aimPower = 0.55;
    this.syncHud();
    this.scheduleAi();
  }

  /** Level block for the shared cheat menu. */
  cheatLevels(): CheatLevelNav {
    const session = this.session;
    return {
      level: session.levelIndex,
      max: CAMPAIGN_LEVELS + 999,
      hint: `Levels 1-${CAMPAIGN_LEVELS} campaign, 101+ endless. Jumps are practice runs.`,
      select: (level) => this.loadLevel(level),
      next: () => this.loadLevel(session.levelIndex + 1),
      prev: () => this.loadLevel(session.levelIndex - 1),
    };
  }

  setPaused(paused: boolean): void {
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  toggleCheat(key: CheatKey): boolean {
    const on = this.session.toggleCheat(key);
    if (key === "assist") this.pop(on ? "Aim assist ON" : "Aim assist OFF", 220, 190);
    return on;
  }

  toggleAssist(): boolean {
    return this.toggleCheat("assist");
  }

  get cheats(): CarromSession["cheats"] {
    return this.session.cheats;
  }

  skipAiCheat(): void {
    if (this.session.skipAiTurn()) this.scheduleAi();
  }

  pocketWhiteCheat(): void {
    this.session.pocketWhiteCheat();
  }

  /* -------------------------------- lifecycle ------------------------------- */

  private isBlocked(): boolean {
    return this.shell.isPaused() || this.shell.isDialogOpen() || this.shell.isPassDeviceOpen();
  }

  private canAim(): boolean {
    return this.session.canAim && !this.isBlocked();
  }

  private syncTurnAim(): void {
    if (this.session.state.turnId === this.lastTurnId) return;
    this.lastTurnId = this.session.state.turnId;
    this.pulling = false;
    this.pullPt = null;
    this.ptrMode = null;
    if (this.session.state.phase === "aim" && this.session.state.turn === "w") {
      this.aimAngle = -Math.PI / 2;
      this.aimPower = 0.55;
      this.syncHud();
    }
  }

  private scheduleAi(): void {
    const active = this.session.needsAi() && !this.isBlocked();
    if (active) {
      if (!this.aiTimer) {
        this.aiTimer = this.time.delayedCall(900, () => {
          this.aiTimer = null;
          if (!this.session.needsAi() || this.isBlocked()) {
            this.scheduleAi();
            return;
          }
          this.session.aiShoot();
        });
      }
      return;
    }
    if (this.aiTimer) {
      this.aiTimer.remove(false);
      this.aiTimer = null;
    }
  }

  /* ---------------------------------- layout --------------------------------- */

  private layout(): void {
    const width = this.scale.width;
    const height = this.scale.height;
    const padReserve = Math.min(150, height * 0.28);
    const margin = 10;
    const availW = width - margin * 2;
    const availH = height - padReserve - margin * 2;
    const size = Math.max(
      160,
      Math.min(
        availW - CHROME_PAD * 2 - 4,
        availH - TITLE_H - STATUS_H - GAP * 2 - CHROME_PAD * 2 - 4,
      ),
    );
    const boardSize = Math.floor(size);
    const frameW = boardSize + 4 + CHROME_PAD * 2;
    const frameH = TITLE_H + GAP + boardSize + 4 + GAP + STATUS_H + CHROME_PAD * 2;
    const frameX = Math.floor((width - frameW) / 2);
    const frameY = Math.max(margin, Math.floor((height - padReserve - frameH) / 2));

    const innerX = frameX + CHROME_PAD;
    const innerW = boardSize + 4;
    const titleY = frameY + CHROME_PAD;
    const boardX = innerX + 2;
    const boardY = titleY + TITLE_H + GAP + 2;
    const statusY = boardY + boardSize + 2 + GAP;
    const statusMidY = statusY + Math.floor(STATUS_H / 2);
    const cellGap = 6;
    const cellW = Math.floor((innerW - QUEEN_CELL_W - cellGap * 2) / 2);
    const leftX = innerX;
    const queenX = leftX + cellW + cellGap;
    const rightX = queenX + QUEEN_CELL_W + cellGap;
    const rightW = innerW - cellW * 2 - QUEEN_CELL_W - cellGap * 2;

    this.rect = { x: boardX, y: boardY, size: boardSize, scale: boardSize / BOARD };
    this.chrome = {
      x: frameX,
      y: frameY,
      w: frameW,
      h: frameH,
      innerX,
      innerW,
      titleY,
      titleH: TITLE_H,
      statusY,
      statusH: STATUS_H,
      statusMidY,
      leftX,
      queenX,
      rightX,
      cellW,
      queenW: QUEEN_CELL_W,
      rightW,
    };

    this.desktop?.setSize(width, height);
    this.boardRoot?.setPosition(boardX, boardY).setScale(this.rect.scale);
    this.placeTexts();
    this.drawChrome();
    this.drawBoard();
  }

  private buildTexts(): void {
    this.titleText = this.add
      .text(0, 0, "CARROM", pixelTextStyle(12, hex(VGA.white), { bold: true }))
      .setOrigin(0, 0.5)
      .setDepth(2);
    this.turnLabelText = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(VGA.cyan), { bold: true }))
      .setOrigin(1, 0.5)
      .setDepth(2);
    this.scoreWText = this.add
      .text(0, 0, "0", pixelTextStyle(12, hex(VGA.black), { bold: true }))
      .setOrigin(0, 0.5)
      .setDepth(2);
    this.queenText = this.add
      .text(0, 0, "Q", pixelTextStyle(12, hex(MIX.deepMaroon), { bold: true }))
      .setOrigin(0, 0.5)
      .setDepth(2);
    this.scoreBText = this.add
      .text(0, 0, "0", pixelTextStyle(12, hex(VGA.black), { bold: true }))
      .setOrigin(0, 0.5)
      .setDepth(2);
  }

  private placeTexts(): void {
    const m = this.chrome;
    const titleMid = m.titleY + Math.floor(m.titleH / 2);
    this.titleText?.setPosition(m.innerX + 23, titleMid);
    this.turnLabelText?.setPosition(m.innerX + m.innerW - 8, titleMid);
    this.scoreWText?.setPosition(m.leftX + 18, m.statusMidY);
    this.queenText?.setPosition(m.queenX + 18, m.statusMidY);
    this.scoreBText?.setPosition(m.rightX + 18, m.statusMidY);
  }

  /* --------------------------------- chrome ---------------------------------- */

  private drawChrome(): void {
    const g = this.chromeG;
    if (!g) return;
    g.clear();
    const m = this.chrome;

    // Silver application window, raised bevel plus a hard offset shadow.
    hardShadow(g, m.x, m.y, m.w, m.h, 3);
    bevelRect(g, m.x, m.y, m.w, m.h, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });

    // Navy title bar with a tiny carrom-board app icon.
    pixelRect(g, m.innerX, m.titleY, m.innerW, m.titleH, TITLE);
    pixelRect(g, m.innerX, m.titleY, m.innerW, 1, VGA.cyan);
    pixelRect(g, m.innerX, m.titleY + m.titleH - 1, m.innerW, 1, TITLE_SHADE);
    const ix = m.innerX + 5;
    const iy = m.titleY + Math.floor((m.titleH - 14) / 2);
    pixelRect(g, ix, iy, 14, 14, WOOD);
    pixelRect(g, ix + 1, iy + 1, 12, 12, WOOD_FIELD);
    pixelRect(g, ix + 1, iy + 1, 12, 1, WOOD_DARK);
    pixelRect(g, ix + 1, iy + 1, 1, 12, WOOD_DARK);
    for (const [dx, dy] of [
      [1, 1],
      [11, 1],
      [1, 11],
      [11, 11],
    ] as const) {
      pixelRect(g, ix + dx, iy + dy, 2, 2, VGA.black);
    }
    pixelRect(g, ix + 6, iy + 6, 2, 2, VGA.maroon);

    // Sunken well that seats the wooden board.
    wellRect(g, m.innerX, m.titleY + m.titleH + GAP, m.innerW, this.rect.size + 4, VGA.black, {
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });

    // Status bar: score wells for your coins, the queen and the AI's coins.
    for (const [cellX, cellWidth] of [
      [m.leftX, m.cellW],
      [m.queenX, m.queenW],
      [m.rightX, m.rightW],
    ] as const) {
      if (cellWidth <= 0) continue;
      wellRect(g, cellX, m.statusY, cellWidth, m.statusH, CHROME, {
        light: CHROME_LIGHT,
        dark: CHROME_DARK,
        thickness: 2,
      });
    }
    this.drawMiniCoin(g, m.leftX + 9, m.statusMidY, "white");
    this.drawMiniCoin(g, m.queenX + 9, m.statusMidY, "queen");
    this.drawMiniCoin(g, m.rightX + 9, m.statusMidY, "black");
  }

  private drawMiniCoin(g: Phaser.GameObjects.Graphics, cx: number, cy: number, kind: CoinKind): void {
    if (kind === "queen") {
      pixelEllipse(g, cx, cy, 4, 4, QUEEN_EDGE);
      pixelEllipse(g, cx - 1, cy - 1, 3, 3, QUEEN_LIP);
      pixelEllipse(g, cx, cy, 2, 2, QUEEN_FACE);
    } else if (kind === "black") {
      pixelEllipse(g, cx, cy, 4, 4, BLACK_EDGE);
      pixelEllipse(g, cx - 1, cy - 1, 3, 3, BLACK_LIP);
      pixelEllipse(g, cx, cy, 2, 2, BLACK_FACE);
    } else {
      pixelEllipse(g, cx, cy, 4, 4, WHITE_EDGE);
      pixelEllipse(g, cx - 1, cy - 1, 3, 3, WHITE_LIP);
      pixelEllipse(g, cx, cy, 2, 2, WHITE_RING);
    }
    pixelRect(g, cx - 1, cy - 1, 1, 1, VGA.white);
  }

  /* ---------------------------------- board ---------------------------------- */

  private drawBoard(): void {
    const g = this.boardGfx;
    if (!g) return;
    g.clear();

    // Raised warm-wood frame.
    bevelRect(g, 0, 0, BOARD, BOARD, {
      fill: WOOD,
      light: WOOD_LIGHT,
      dark: WOOD_DARK,
      thickness: 3,
    });

    // Sunken playfield with a sparse grain dither.
    wellRect(g, WALL, WALL, BOARD - WALL * 2, BOARD - WALL * 2, WOOD_FIELD, {
      light: WOOD_LIGHT,
      dark: WOOD_DARK,
      thickness: 2,
    });
    ditherFill(
      g,
      WALL + 2,
      WALL + 2,
      BOARD - WALL * 2 - 4,
      BOARD - WALL * 2 - 4,
      WOOD_FIELD,
      WOOD_GRAIN,
      DITHER.check25,
      4,
    );

    // Deterministic grain streaks keep the wood from reading as flat paper.
    for (let i = 0; i < 10; i += 1) {
      const y = WALL + 24 + i * 38;
      const x = WALL + 16 + ((i * 53) % 120);
      const len = 48 + ((i * 71) % 140);
      pixelRect(g, x, y, len, 1, WOOD_GRAIN);
      pixelRect(g, x + len + 6, y + 2, 24 + ((i * 31) % 60), 1, WOOD_DARK);
    }

    // Inner rule line of the playfield.
    this.ruleRect(g, WALL + 8, WALL + 8, BOARD - (WALL + 8) * 2, WOOD_DARK);

    for (const pocket of POCKETS) this.drawPocket(g, pocket[0], pocket[1]);
    this.drawCenter(g);
    for (const side of ["w", "b"] as const) this.drawBaseline(g, BASE_Y[side]);
  }

  private ruleRect(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    size: number,
    color: number,
  ): void {
    pixelRect(g, x, y, size, 1, color);
    pixelRect(g, x, y + size - 1, size, 1, color);
    pixelRect(g, x, y, 1, size, color);
    pixelRect(g, x + size - 1, y, 1, size, color);
  }

  private drawPocket(g: Phaser.GameObjects.Graphics, px: number, py: number): void {
    // Lit lip below-right, shadowed rim above-left, then the hole itself.
    pixelEllipse(g, px + 1, py + 1, POCKET_R, POCKET_R, POCKET_LIP);
    pixelEllipse(g, px - 1, py - 1, POCKET_R + 1, POCKET_R + 1, POCKET_RIM);
    pixelEllipse(g, px, py, POCKET_R, POCKET_R, POCKET_HOLE);
    pixelEllipse(g, px + 2, py + 2, POCKET_R - 5, POCKET_R - 5, POCKET_DEPTH);
    pixelEllipse(g, px, py, POCKET_R - 6, POCKET_R - 6, POCKET_HOLE);
  }

  private drawCenter(g: Phaser.GameObjects.Graphics): void {
    const cx = Math.floor(BOARD / 2);
    const cy = Math.floor(BOARD / 2);
    pixelEllipseOutline(g, cx, cy, 58, 58, WOOD_DARK, 2);
    pixelEllipseOutline(g, cx, cy, 48, 48, VGA.maroon, 1);
    for (let i = 0; i < 8; i += 1) {
      const angle = (Math.PI / 4) * i;
      const px = Math.round(cx + Math.cos(angle) * 34);
      const py = Math.round(cy + Math.sin(angle) * 34);
      fillPolygon(
        g,
        [
          [px, py - 5],
          [px + 4, py],
          [px, py + 5],
          [px - 4, py],
        ],
        VGA.maroon,
      );
    }
    pixelEllipse(g, cx, cy, 16, 16, WOOD_DARK);
    pixelEllipse(g, cx, cy, 13, 13, VGA.maroon);
    pixelEllipse(g, cx - 4, cy - 5, 4, 3, VGA.red);
  }

  private drawBaseline(g: Phaser.GameObjects.Graphics, y: number): void {
    // Double groove with base circles at both ends.
    pixelRect(g, 70, y - 7, 300, 2, WOOD_DARK);
    pixelRect(g, 70, y + 7, 300, 2, WOOD_DARK);
    pixelRect(g, 70, y - 5, 300, 1, WOOD_LIGHT);
    pixelRect(g, 70, y + 9, 300, 1, WOOD_LIGHT);
    for (const bx of [70, 370]) {
      pixelEllipse(g, bx, y, 6, 6, VGA.maroon);
      pixelEllipse(g, bx - 1, y - 1, 4, 4, VGA.red);
      pixelEllipseOutline(g, bx, y, 6, 6, WOOD_DARK, 1);
    }
  }

  /* --------------------------------- rendering -------------------------------- */

  private renderDynamics(): void {
    const coins = this.coinGfx;
    const guide = this.guideGfx;
    if (!coins || !guide) return;
    coins.clear();
    guide.clear();
    for (const coin of this.session.state.coins) this.drawCoin(coins, coin);
    this.drawStriker(coins, this.session.state.striker);
    this.drawGuide(guide);
  }

  private drawCoin(g: Phaser.GameObjects.Graphics, body: Body): void {
    if (body.pocketed) return;
    const cx = Math.round(body.x);
    const cy = Math.round(body.y);
    const r = Math.max(3, Math.round(body.r));
    let edge: number = WHITE_EDGE;
    let lip: number = WHITE_LIP;
    let face: number = WHITE_FACE;
    let ring: number = WHITE_RING;
    let gloss: number = WHITE_GLOSS;
    if (body.queen) {
      edge = QUEEN_EDGE;
      lip = QUEEN_LIP;
      face = QUEEN_FACE;
      ring = QUEEN_RING;
      gloss = QUEEN_GLOSS;
    } else if (body.color === "black") {
      edge = BLACK_EDGE;
      lip = BLACK_LIP;
      face = BLACK_FACE;
      ring = BLACK_RING;
      gloss = BLACK_GLOSS;
    }

    pixelEllipse(g, cx + 1, cy + 2, r, Math.max(1, r - 1), VGA.black);
    pixelEllipse(g, cx, cy, r, r, edge);
    pixelEllipse(g, cx - 1, cy - 1, Math.max(1, r - 1), Math.max(1, r - 1), lip);
    pixelEllipse(g, cx, cy, Math.max(1, r - 2), Math.max(1, r - 2), face);
    pixelEllipse(
      g,
      cx - Math.max(1, Math.floor(r / 3)),
      cy - Math.max(1, Math.floor(r / 2)),
      Math.max(1, Math.floor(r / 3)),
      Math.max(1, Math.floor(r / 5)),
      gloss,
    );
    if (r >= 6) pixelEllipseOutline(g, cx, cy, r - 4, r - 4, ring, 1);
  }

  private drawStriker(g: Phaser.GameObjects.Graphics, body: Body): void {
    if (body.pocketed) return;
    const cx = Math.round(body.x);
    const cy = Math.round(body.y);
    const r = Math.max(4, Math.round(body.r));

    pixelEllipse(g, cx + 1, cy + 2, r, Math.max(1, r - 1), VGA.black);
    pixelEllipse(g, cx, cy, r, r, STRIKER_EDGE);
    pixelEllipse(g, cx - 1, cy - 1, r - 1, r - 1, STRIKER_LIP);
    pixelEllipse(g, cx, cy, Math.max(1, r - 2), Math.max(1, r - 2), STRIKER_FACE);
    pixelEllipse(g, cx - 3, cy - 5, Math.max(1, r - 7), 2, STRIKER_GLOSS);
    pixelEllipse(g, cx, cy, 2, 2, STRIKER_GLOSS);

    if (this.canAim()) {
      const color =
        this.aimPower > 0.75 ? GUIDE_HIGH : this.aimPower > 0.45 ? GUIDE_MID : GUIDE_LOW;
      pixelEllipseOutline(g, cx, cy, r + 6, r + 6, color, 1);
      const nx = Math.round(cx + Math.cos(this.aimAngle) * (r + 6));
      const ny = Math.round(cy + Math.sin(this.aimAngle) * (r + 6));
      pixelRect(g, nx - 1, ny - 1, 3, 3, color);
    } else {
      pixelEllipseOutline(g, cx, cy, r + 6, r + 6, AIM_RING, 1);
    }
  }

  private drawGuide(g: Phaser.GameObjects.Graphics): void {
    if (!this.canAim()) return;
    const striker = this.session.state.striker;
    const color =
      this.aimPower > 0.75 ? GUIDE_HIGH : this.aimPower > 0.45 ? GUIDE_MID : GUIDE_LOW;
    const ux = Math.cos(this.aimAngle);
    const uy = Math.sin(this.aimAngle);

    if (this.session.cheats.assist) {
      const path = predictPath(this.session.state, this.aimAngle);
      for (let i = 1; i < path.pts.length; i += 1) {
        const from = path.pts[i - 1];
        const to = path.pts[i];
        if (!from || !to) continue;
        this.dottedLine(g, from[0], from[1], to[0], to[1], color, 10, 2);
      }
      if (path.hit) {
        pixelEllipseOutline(g, path.hit.x, path.hit.y, R_STR, R_STR, color, 2);
        const coin = path.hit.coin;
        let nx = coin.x - path.hit.x;
        let ny = coin.y - path.hit.y;
        const distance = Math.hypot(nx, ny) || 1;
        nx /= distance;
        ny /= distance;
        this.dottedLine(g, coin.x, coin.y, coin.x + nx * 52, coin.y + ny * 52, color, 8, 2);
        pixelEllipse(g, Math.round(coin.x + nx * 52), Math.round(coin.y + ny * 52), 3, 3, color);
      }
    } else {
      const length = 54 + this.aimPower * 130;
      this.dottedLine(
        g,
        striker.x,
        striker.y,
        striker.x + ux * length,
        striker.y + uy * length,
        color,
        10,
        2,
      );
      pixelEllipse(
        g,
        Math.round(striker.x + ux * length),
        Math.round(striker.y + uy * length),
        3,
        3,
        color,
      );
    }

    if (this.pulling && this.pullPt) {
      this.dottedLine(g, striker.x, striker.y, this.pullPt.x, this.pullPt.y, PULL, 8, 1);
      pixelEllipseOutline(g, this.pullPt.x, this.pullPt.y, 5, 5, PULL, 1);
    }
  }

  /** Stepped dot line: the pixel-kit replacement for a smooth aim line. */
  private dottedLine(
    g: Phaser.GameObjects.Graphics,
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    color: number,
    step = 10,
    dot = 2,
  ): void {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const distance = Math.hypot(dx, dy);
    if (distance < 1) return;
    const ux = dx / distance;
    const uy = dy / distance;
    for (let along = step / 2; along <= distance; along += step) {
      const px = Math.round(x0 + ux * along);
      const py = Math.round(y0 + uy * along);
      pixelRect(g, px, py, dot, dot, color);
    }
  }

  private pop(text: string, x: number, y: number): void {
    const layer = this.fxLayer;
    if (!layer) return;
    const scale = this.rect.scale || 1;
    const sx = Math.round(this.rect.x + x * scale);
    const sy = Math.round(this.rect.y + y * scale);
    const node = this.add
      .text(sx, sy, text, {
        ...pixelTextStyle(14, hex(VGA.yellow), { bold: true }),
        stroke: hex(VGA.black),
        strokeThickness: 3,
      })
      .setOrigin(0.5)
      .setDepth(10);
    layer.add(node);
    this.tweens.add({
      targets: node,
      y: sy - 44,
      alpha: 0,
      duration: 850,
      ease: (t: number) => Math.floor(t * 5) / 5,
      onComplete: () => node.destroy(),
    });
  }

  /* ----------------------------------- input ---------------------------------- */

  private bindInput(): void {
    const keyboard = this.input.keyboard;
    keyboard?.on("keydown-LEFT", (event: KeyboardEvent) => {
      event.preventDefault();
      this.slideBy(-8);
    });
    keyboard?.on("keydown-RIGHT", (event: KeyboardEvent) => {
      event.preventDefault();
      this.slideBy(8);
    });
    keyboard?.on("keydown-UP", (event: KeyboardEvent) => {
      event.preventDefault();
      this.adjustPower(0.05);
    });
    keyboard?.on("keydown-DOWN", (event: KeyboardEvent) => {
      event.preventDefault();
      this.adjustPower(-0.05);
    });
    keyboard?.on("keydown-A", () => this.rotateAim(-0.035));
    keyboard?.on("keydown-D", () => this.rotateAim(0.035));
    keyboard?.on("keydown-SPACE", (event: KeyboardEvent) => {
      event.preventDefault();
      this.fireShot();
    });
    keyboard?.on("keydown-ENTER", () => this.fireShot());
    keyboard?.on("keydown-H", () => this.toggleHelp());
    keyboard?.on("keydown-C", () => this.toggleCheats());
    keyboard?.on("keydown-I", () => this.toggleAssist());
    keyboard?.on("keydown-R", () => {
      if (!this.isBlocked()) this.restartLevel();
    });

    this.input.on("pointerdown", this.onPointerDown, this);
    this.input.on("pointermove", this.onPointerMove, this);
    this.input.on("pointerup", this.onPointerUp, this);
    this.input.on("pointerupoutside", this.onPointerUp, this);
  }

  private toggleHelp(): void {
    if (this.shell.isDialogOpen("help")) {
      this.shell.hideDialog("help");
      return;
    }
    if (this.shell.isDialogOpen()) return;
    this.session.markHelpSeen();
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

  private toBoard(pointer: Phaser.Input.Pointer): Point {
    return {
      x: (pointer.x - this.rect.x) / this.rect.scale,
      y: (pointer.y - this.rect.y) / this.rect.scale,
    };
  }

  private onPointerDown(pointer: Phaser.Input.Pointer): void {
    if (!this.canAim()) return;
    const point = this.toBoard(pointer);
    if (point.x < 0 || point.y < 0 || point.x > BOARD || point.y > BOARD) return;
    const striker = this.session.state.striker;
    const distance = Math.hypot(point.x - striker.x, point.y - striker.y);
    if (distance < 46) {
      this.ptrMode = "pull";
      this.pulling = true;
      this.updatePull(point);
    } else if (Math.abs(point.y - BASE_Y.w) < 24) {
      this.ptrMode = "slide";
      this.session.slideStriker(point.x);
    }
  }

  private onPointerMove(pointer: Phaser.Input.Pointer): void {
    if (!this.ptrMode || !this.canAim()) return;
    const point = this.toBoard(pointer);
    if (this.ptrMode === "pull") this.updatePull(point);
    else this.session.slideStriker(point.x);
  }

  private onPointerUp(pointer: Phaser.Input.Pointer): void {
    if (this.ptrMode === "pull") {
      const point = this.toBoard(pointer);
      const striker = this.session.state.striker;
      const distance = Math.hypot(striker.x - point.x, striker.y - point.y);
      this.pulling = false;
      this.pullPt = null;
      this.ptrMode = null;
      if (distance >= 14) this.fireShot();
    } else {
      this.ptrMode = null;
    }
  }

  private updatePull(point: Point): void {
    this.pullPt = point;
    const striker = this.session.state.striker;
    const dx = striker.x - point.x;
    const dy = striker.y - point.y;
    const distance = Math.hypot(dx, dy);
    if (distance > 4) {
      this.aimAngle = Math.atan2(dy, dx);
      this.aimPower = clamp01(distance / 150);
      this.syncHud();
    }
  }

  private slideBy(dx: number): void {
    if (!this.canAim()) return;
    this.session.slideStriker(this.session.state.striker.x + dx);
  }

  private rotateAim(delta: number): void {
    if (!this.canAim()) return;
    this.aimAngle += delta;
  }

  private adjustPower(delta: number): void {
    if (!this.canAim()) return;
    this.aimPower = clamp01(this.aimPower + delta);
    this.syncHud();
  }

  private fireShot(): void {
    if (!this.canAim()) return;
    this.session.shoot(this.session.state.striker.x, this.aimAngle, this.aimPower);
  }

  private handlePad(): void {
    const seat: SeatIndex = this.shell.getActiveSeat();
    this.padRepeat(seat, "left", () => this.slideBy(-6));
    this.padRepeat(seat, "right", () => this.slideBy(6));
    this.padRepeat(seat, "up", () => this.adjustPower(0.04));
    this.padRepeat(seat, "down", () => this.adjustPower(-0.04));
    if (this.shell.consumePress(seat, "shoot")) this.fireShot();
    if (this.shell.consumePress(seat, "hint")) this.toggleAssist();
  }

  private padRepeat(seat: SeatIndex, control: string, action: () => void): void {
    if (!this.shell.isControlDown(seat, control)) {
      this.padNext.delete(control);
      return;
    }
    const now = this.time.now;
    const next = this.padNext.get(control) ?? 0;
    if (now < next) return;
    action();
    this.padNext.set(control, now + 110);
  }

  /* ------------------------------------ HUD ----------------------------------- */

  private syncHud(): void {
    const state = this.session.state;
    this.shell.setChip("level", `Level ${this.session.levelIndex}${this.session.levelIndex > 100 ? "+" : ""}`);
    this.shell.setChip(
      "shots",
      state.shotsLimit != null
        ? `${Math.max(0, state.shotsLimit - state.shotsUsed)}/${state.shotsLimit}`
        : "Duel",
    );
    const whiteLeft = state.coins.filter((coin) => !coin.queen && coin.color === "white" && !coin.pocketed).length;
    const blackLeft = state.coins.filter((coin) => !coin.queen && coin.color === "black" && !coin.pocketed).length;
    this.shell.setChip("white", String(whiteLeft));
    this.shell.setChip("black", String(blackLeft));
    this.shell.setChip("turn", this.turnText());
    this.shell.setChip("power", `${Math.round(this.aimPower * 100)}%`);
    this.shell.setChip("note", shorten(state.note, 46));
    this.shell.setChip("best", String(this.session.bestScore));

    this.turnLabelText?.setText(this.turnText());
    this.scoreWText?.setText(String(state.scores.w));
    this.scoreBText?.setText(String(state.scores.b));
    const queen = state.coins.find((coin) => coin.queen);
    this.queenText?.setText(queen?.pocketed ? "+200" : "Q");
  }

  private turnText(): string {
    const state = this.session.state;
    if (state.phase === "over") return "GAME OVER";
    if (state.phase === "sim") return "IN PLAY";
    return state.turn === "w" ? "YOUR TURN" : "AI TURN";
  }

  /* ----------------------------------- result --------------------------------- */

  private handleEnd(result: CarromRoundResult): void {
    const title = result.won
      ? result.campaignComplete
        ? "Campaign complete!"
        : "Level clear!"
      : "Level failed";
    const shots = result.shotsLimit != null ? ` Shots ${result.shotsUsed}/${result.shotsLimit}.` : "";
    const body = `Level ${result.level}${result.level > 100 ? " (endless)" : ""} - ${result.name}. White score ${result.score}, best ${result.best}.${shots}`;
    const actions = result.won
      ? [
          {
            label: result.campaignComplete ? "Start endless (101)" : "Next level",
            variant: "primary" as const,
            onClick: () => this.nextLevel(),
          },
          { label: "Replay", onClick: () => this.restartLevel() },
        ]
      : [{ label: "Try again", variant: "primary" as const, onClick: () => this.restartLevel() }];
    this.shell.showDialog("result", { title, body, actions });
  }
}

function shorten(value: string, max: number): string {
  if (value.length <= max) return value;
  return `${value.slice(0, max - 1)}\u2026`;
}
