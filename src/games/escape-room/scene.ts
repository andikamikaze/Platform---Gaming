/*
 * Phaser view for Escape Room: the locked room with its furniture, the
 * inventory / clue bar and the keypad + notes dialogs. All rules live in
 * logic.ts and session.ts; the shell owns the HUD chips, pad and overlays.
 * Every surface is drawn with the shared pixel kit: beveled blocks for
 * furniture, sunken wells for panels, stepped dither for the lamp light.
 */
import Phaser from "phaser";
import { h } from "../../app/dom";
import {
  DITHER,
  MIX,
  UI_FONT,
  VGA,
  bevelRect,
  cartridge,
  ditherEllipse,
  ditherFill,
  ditherPolygon,
  hardShadow,
  hex,
  pixelEllipse,
  pixelEllipseOutline,
  pixelLine,
  pixelRect,
  pixelTextStyle,
  snapToPalette,
  stampSprite,
  wellRect,
  type PixelTextSize,
} from "../../engine/pixel";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import {
  ITEM_IDS,
  ITEM_LABEL,
  MAX_ROUNDS,
  formatTime,
  type CarrierId,
  type ItemId,
  type RoomObjectId,
} from "./logic";
import { roomTheme, type RoomObject } from "./rooms";
import { drawRoomArt } from "./roomArt";
import {
  checkCipher,
  checkCode,
  checkCount,
  checkGrid,
  checkLogicSeat,
  checkMemory,
  checkMirror,
  checkMorse,
  checkMosaic,
  checkOrder,
  checkTimeline,
  pairIsCorrect,
  type CipherPuzzle,
  type CodePuzzle,
  type CountPuzzle,
  type GridPuzzle,
  type LogicSeatPuzzle,
  type MatchPuzzle,
  type MemoryPuzzle,
  type MirrorPuzzle,
  type MorsePuzzle,
  type MosaicPuzzle,
  type OrderPuzzle,
  type TimelinePuzzle,
} from "./puzzles";
import { EscapeRoomSession, type CheatKey, type EscapeFeedback } from "./session";
import { CAMPAIGN_LEVELS } from "./levels";

const C = cartridge("escape-room");

/* Interior palette on the VGA set: teal wallpaper, warm lamp, wood and brass. */
const WALL = C.field;
const WALL_DEEP = C.fieldDeep;
const FLOOR = C.surface;
const FLOOR_DEEP = C.surfaceDeep;
const INK = C.ink;
const PAPER = C.paper;
const CHROME = VGA.silver;
const CHROME_LIGHT = VGA.white;
const CHROME_DARK = MIX.inkMuted;
const SILVER_LIGHT = MIX.silverLight;
const NAVY = VGA.navy;
const ACCENT = C.accent;
const ORDER = C.rival;
const DANGER = C.danger;
const SUCCESS = C.reward;
const MUTED = MIX.inkMuted;
const WOOD = MIX.brown;
const WOOD_DARK = MIX.deepMaroon;
const WOOD_LIGHT = MIX.brownLight;
const METAL = C.prop;
const METAL_DARK = MIX.deepGray;
const METAL_LIGHT = VGA.silver;
const GOLD = C.accent;
const GOLD_DARK = MIX.deepOlive;
const LAMP = VGA.yellow;
const UV = C.rival;

/* Data-driven colours are snapped so spines and petals stay on palette. */
const BOOK_COLORS = [
  VGA.blue,
  VGA.green,
  VGA.purple,
  MIX.brown,
  VGA.teal,
  VGA.navy,
  VGA.olive,
  VGA.cyan,
  VGA.magenta,
  VGA.silver,
  VGA.gray,
].map((color) => snapToPalette(color));

const PETAL_COLORS = [VGA.magenta, VGA.red, VGA.maroon, VGA.white].map((color) =>
  snapToPalette(color),
);

const ROOM_WIDTH = 720;
const ROOM_HEIGHT = 440;

/* ------------------------------- sprite data ------------------------------ */

const KEY_ROWS = [
  "............",
  "....KKKK....",
  "...KK..KK...",
  "...KK..KK...",
  "....KKKK....",
  ".....KK.....",
  ".....KK.....",
  ".....KKK....",
  ".....KK.....",
  ".....KKK....",
  ".....KK.....",
  "............",
] as const;

const ITEM_ROWS: Record<ItemId, readonly string[]> = {
  key: KEY_ROWS,
  screwdriver: [
    "..........D.",
    ".........DD.",
    "........DD..",
    ".......DD...",
    "......DD....",
    ".....DD.....",
    "....DD......",
    "...DD.......",
    "..RR........",
    ".RRR........",
    "..RR........",
    "............",
  ],
  crowbar: [
    ".........LL.",
    "........LL..",
    ".......LL...",
    "......LL....",
    ".....LL.....",
    "....LL......",
    "...LL.......",
    "..LL........",
    ".LL.........",
    "LLL.........",
    "RR..........",
    "............",
  ],
  uv: [
    "............",
    "............",
    "...MM.......",
    "..MMMM......",
    "..MMMYY.....",
    "..MMMYYY....",
    "..MMMYY.....",
    "..MMMM......",
    "...MM.......",
    "............",
    "............",
    "............",
  ],
};

const ITEM_PALETTE: Record<ItemId, Record<string, number>> = {
  key: { K: GOLD },
  screwdriver: { D: METAL_LIGHT, R: VGA.red },
  crowbar: { L: METAL_LIGHT, R: VGA.red },
  uv: { M: METAL_LIGHT, Y: GOLD, y: GOLD_DARK },
};

const CARRIER_GLYPHS: Record<CarrierId, readonly string[]> = {
  clock: [
    "..####..",
    ".#....#.",
    "#...#..#",
    "#...#..#",
    "#...##.#",
    "#......#",
    ".#....#.",
    "..####..",
  ],
  books: [
    "#.#.#...",
    "#.#.#...",
    "#.#.#...",
    "#.#.#...",
    "#.#.#...",
    "#.#.#.#.",
    "#.#.#.#.",
    "#######.",
  ],
  blooms: [
    "...##...",
    "..#..#..",
    ".#.##.#.",
    ".#.##.#.",
    "..#..#..",
    "...##...",
    "....#...",
    "...###..",
  ],
  poster: [
    "########",
    "#......#",
    "#.####.#",
    "#.#..#.#",
    "#.####.#",
    "#......#",
    "#.####.#",
    "########",
  ],
  desk: [
    "........",
    "########",
    "#......#",
    "#.####.#",
    "#......#",
    "#.####.#",
    "#......#",
    "########",
  ],
  vent: [
    "########",
    "#......#",
    "#.##.#.#",
    "#......#",
    "#.##.#.#",
    "#......#",
    "#.##.#.#",
    "########",
  ],
  safe: [
    "########",
    "#......#",
    "#..##..#",
    "#.#..#.#",
    "#.#..#.#",
    "#..##..#",
    "#......#",
    "########",
  ],
};

/* --------------------------------- types ---------------------------------- */

interface Bounds {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface EscapeRoomSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

/* -------------------------------- helpers --------------------------------- */

/** Solid stepped triangle, used for the painting's hills. */
function pixelMountain(
  g: Phaser.GameObjects.Graphics,
  cx: number,
  baseY: number,
  half: number,
  height: number,
  color: number,
): void {
  for (let row = 0; row < height; row += 2) {
    const halfWidth = Math.round((half * row) / height);
    pixelRect(g, cx - halfWidth, baseY - row, halfWidth * 2 + 1, 2, color);
  }
}

export class EscapeRoomScene extends Phaser.Scene {
  readonly session: EscapeRoomSession;

  private readonly shell: GameShell;
  private readonly hooks: EscapeRoomSceneHooks;
  private root: Phaser.GameObjects.Container | null = null;
  private readonly bounds = new Map<RoomObjectId, Bounds>();
  private highlight: Phaser.GameObjects.Graphics | null = null;
  private caption: Phaser.GameObjects.Text | null = null;
  private selected: RoomObjectId = "painting";
  private armedItem: ItemId | null = null;

  private toastText: Phaser.GameObjects.Text | null = null;
  private toastBox: Phaser.GameObjects.Graphics | null = null;
  private toastMessage = "";
  private toastToken = 0;
  private toastTimer: Phaser.Time.TimerEvent | null = null;

  private padValue = "";
  private keypadDisplay: HTMLElement[] = [];
  private keypadMessage: HTMLElement | null = null;

  private padsVisible = false;
  private lastTimeSec = -1;

  constructor(shell: GameShell, hooks: EscapeRoomSceneHooks) {
    super("escape-room");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new EscapeRoomSession();
  }

  create(): void {
    this.cameras.main.setBackgroundColor(WALL_DEEP);
    this.input.mouse?.disableContextMenu();
    this.padsVisible = window.matchMedia?.("(pointer: coarse)").matches ?? false;
    this.shell.setPadsVisible(this.padsVisible);
    this.bindInput();
    this.scale.on("resize", this.build, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.build, this);
      this.input.keyboard?.off("keydown", this.handleKey, this);
      this.input.off("wheel", this.onWheel, this);
      this.toastTimer?.remove(false);
      this.shell.hideDialog("keypad");
      this.shell.hideDialog("notes");
      this.shell.hideDialog("puzzle");
    });
    this.build();
  }

  update(): void {
    this.session.tick();
    this.readPad();
    if (this.session.timeSec !== this.lastTimeSec) {
      this.lastTimeSec = this.session.timeSec;
      this.updateHud();
    }
  }

  /* ------------------------------ lifecycle ------------------------------ */

  setPaused(paused: boolean): void {
    this.session.pause(paused);
    this.updateHud();
  }

  restartLevel(): void {
    this.hideGameDialogs();
    this.session.restart();
    this.armedItem = null;
    this.build();
  }

  /** Pause menu: wipes progress and starts the campaign over at level 1. */
  newGame(): void {
    this.hideGameDialogs();
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.session.newGame();
    this.armedItem = null;
    this.build();
  }

  nextLevel(): void {
    this.hideGameDialogs();
    this.session.next();
    this.armedItem = null;
    this.build();
  }

  startLevel(): void {
    this.hideGameDialogs();
    this.session.start(this.session.levelIndex);
    this.armedItem = null;
    this.build();
  }

  /** Loads an arbitrary level for practice; progress is never saved. */
  loadLevel(index: number): void {
    this.hideGameDialogs();
    this.session.cheatGoTo(index);
    this.armedItem = null;
    this.build();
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

  cheat(key: CheatKey | "autofill"): void {
    if (key === "autofill") {
      this.shell.hideDialog("cheats");
      this.openKeypad(this.session.code);
      return;
    }
    const feedback = this.session.applyCheat(key);
    this.shell.hideDialog("cheats");
    if (feedback) this.showToast(this.feedbackText(feedback));
    this.build();
    if (this.session.phase === "over") this.showResult();
  }

  hint(): void {
    this.showToast(this.session.hint());
  }

  private hideGameDialogs(): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("notes");
    this.shell.hideDialog("keypad");
    this.shell.hideDialog("puzzle");
  }

  /* ------------------------------- rendering ----------------------------- */

  private build(): void {
    if (!this.sys.isActive()) return;
    this.root?.destroy(true);
    this.root = this.add.container(0, 0);
    this.bounds.clear();
    this.highlight = null;
    this.caption = null;
    this.toastText = null;
    this.toastBox = null;
    this.clampSelection();
    if (this.session.phase === "ready") this.buildReady();
    else {
      this.buildRoom();
      this.buildBottomBar();
    }
    this.buildToast();
    this.updateHud();
  }

  private clampSelection(): void {
    const ids = this.session.presentIds();
    if (!ids.includes(this.selected)) this.selected = ids[0] ?? "painting";
  }

  private barHeight(): number {
    return Math.round(Math.min(112, Math.max(84, this.scale.height * 0.2)));
  }

  private roomScale(): number {
    const availableHeight = Math.max(120, this.scale.height - this.barHeight() - 24);
    return Math.min((this.scale.width - 16) / ROOM_WIDTH, availableHeight / ROOM_HEIGHT);
  }

  /* ------------------------------ ready card ----------------------------- */

  private buildReady(): void {
    const width = this.scale.width;
    const height = this.scale.height;
    const cardW = Math.round(Math.min(560, width - 24));
    const cardH = Math.round(Math.min(390, height - 24));
    const x = Math.round((width - cardW) / 2);
    const y = Math.round((height - cardH) / 2);

    const g = this.add.graphics();
    hardShadow(g, x, y, cardW, cardH, 4);
    bevelRect(g, x, y, cardW, cardH, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 3,
    });
    pixelRect(g, x + 3, y + 3, cardW - 6, 28, NAVY);
    pixelRect(g, x + 3, y + 3, cardW - 6, 2, VGA.blue);
    wellRect(g, x + 10, y + 38, cardW - 20, cardH - 48, SILVER_LIGHT, { thickness: 2 });
    this.root?.add(g);

    this.label(x + cardW / 2, y + 5, "ESCAPE ROOM", 24, VGA.white, {
      family: "display",
    }).setOrigin(0.5, 0);
    this.label(x + cardW / 2, y + 44, "Kumpulkan petunjuk, buka pintu.", 12, MUTED).setOrigin(
      0.5,
      0,
    );

    const midY = y + 96;
    this.smallButton(x + 24, midY, 40, 40, "-", true, () => this.stepReady(-1));
    this.smallButton(x + cardW - 64, midY, 40, 40, "+", true, () => this.stepReady(1));
    this.label(x + cardW / 2, midY + 2, `Level ${this.session.levelIndex}`, 16, INK, {
      bold: true,
    }).setOrigin(0.5, 0);
    this.label(x + cardW / 2, midY + 26, this.session.level.name, 12, MUTED).setOrigin(0.5, 0);

    const jumpY = midY + 64;
    const jumps = [1, 10, 25, 50, 75, 100];
    const jumpW = Math.floor(
      Math.min(48, (cardW - 48 - (jumps.length - 1) * 8) / jumps.length),
    );
    let jumpX = Math.round(x + (cardW - (jumps.length * jumpW + (jumps.length - 1) * 8)) / 2);
    for (const jump of jumps) {
      const unlocked = jump <= this.session.unlocked;
      this.smallButton(jumpX, jumpY, jumpW, 32, String(jump), unlocked, () => this.selectReady(jump));
      jumpX += jumpW + 8;
    }

    this.label(
      x + cardW / 2,
      jumpY + 46,
      `Terbuka sampai ${this.session.unlocked} · Terbaik ${
        this.session.bestTurns > 0 ? `${this.session.bestTurns} giliran` : "—"
      }`,
      12,
      MUTED,
    ).setOrigin(0.5, 0);

    const previewY = jumpY + 68;
    const previewH = y + cardH - 62 - 8 - previewY;
    if (previewH >= 56) this.drawReadyVignette(x + 24, previewY, cardW - 48, previewH);

    this.smallButton(x + 24, y + cardH - 62, cardW - 48, 46, "Mulai", true, () => this.startLevel(), true);
  }

  /** Small room vignette on the ready card: wall dither, door, lamp, key. */
  private drawReadyVignette(x: number, y: number, w: number, h: number): void {
    const g = this.add.graphics();
    wellRect(g, x, y, w, h, WALL_DEEP);
    ditherFill(g, x + 2, y + 2, w - 4, h - 4, WALL, WALL_DEEP, DITHER.check50, 4);

    const floorY = y + h - 16;
    pixelRect(g, x + 2, floorY, w - 4, 14, FLOOR);
    pixelRect(g, x + 2, floorY, w - 4, 2, FLOOR_DEEP);
    bevelRect(g, x + 2, floorY - 4, w - 4, 4, {
      fill: WOOD,
      light: WOOD_LIGHT,
      dark: INK,
      thickness: 1,
    });

    ditherPolygon(
      g,
      [
        [x + 18, y + 8],
        [x + 30, y + 8],
        [x + 54, floorY],
        [x + 2, floorY],
      ],
      LAMP,
      { rowStep: 4, period: 8, duty: 2 },
    );
    bevelRect(g, x + 16, y + 2, 16, 6, {
      fill: GOLD,
      light: VGA.white,
      dark: GOLD_DARK,
      thickness: 1,
    });

    const doorX = Math.round(x + w / 2) - 20;
    const doorTop = y + 14;
    const doorH = h - 30;
    bevelRect(g, doorX, doorTop, 40, doorH, {
      fill: WOOD,
      light: WOOD_LIGHT,
      dark: WOOD_DARK,
      thickness: 2,
    });
    wellRect(g, doorX + 6, doorTop + 8, 28, 14, METAL_DARK, { thickness: 1 });
    for (let i = 0; i < 3; i += 1) pixelRect(g, doorX + 11 + i * 5, doorTop + 12, 3, 3, ACCENT);
    pixelEllipse(g, doorX + 32, doorTop + Math.round(doorH / 2) + 4, 3, 3, GOLD);

    stampSprite(g, KEY_ROWS, { K: GOLD }, doorX - 34, floorY + 4, 1);
    this.root?.add(g);
  }

  private stepReady(direction: number): void {
    this.session.stepLevel(direction);
    this.build();
  }

  private selectReady(level: number): void {
    this.session.selectLevel(level);
    this.build();
  }

  /* -------------------------------- room --------------------------------- */

  private buildRoom(): void {
    const width = this.scale.width;
    const height = this.scale.height;
    const barH = this.barHeight();
    const availableHeight = Math.max(120, height - barH - 24);
    const scale = this.roomScale();
    const x = Math.round((width - ROOM_WIDTH * scale) / 2);
    const y = Math.round(8 + (availableHeight - ROOM_HEIGHT * scale) / 2);

    const room = this.add.container(x, y).setScale(scale);
    this.root?.add(room);
    this.drawRoom(room);

    const chipW = Math.round(Math.max(60, Math.min(340, width - x - 16)));
    const chip = this.add.graphics();
    wellRect(chip, x + 8, y + 8, chipW, 20, NAVY, {
      thickness: 1,
      light: VGA.blue,
      dark: INK,
    });
    this.root?.add(chip);
    this.caption = this.label(x + 14, y + 11, this.captionText(), 12, VGA.white, {
      bold: true,
    }).setOrigin(0, 0);
  }

  private captionText(): string {
    const armed = this.armedItem ? ` · item: ${ITEM_LABEL[this.armedItem]}` : "";
    return `> ${this.session.objectLabel(this.selected)}${armed}`;
  }

  private updateCaption(): void {
    this.caption?.setText(this.captionText());
  }

  private drawRoom(room: Phaser.GameObjects.Container): void {
    const g = this.add.graphics();

    // Wallpaper: teal field over navy with a coarse checker and a 2px stripe.
    ditherFill(g, 0, 0, ROOM_WIDTH, 340, WALL, WALL_DEEP, DITHER.check50, 4);
    for (let stripe = 40; stripe < ROOM_WIDTH; stripe += 80) {
      pixelRect(g, stripe, 0, 2, 326, WALL_DEEP);
      pixelRect(g, stripe + 2, 0, 2, 326, MIX.deepTeal);
    }

    // Warm lamp light spilling down the wall behind the desk.
    ditherPolygon(
      g,
      [
        [292, 246],
        [308, 246],
        [366, 340],
        [234, 340],
      ],
      LAMP,
      { rowStep: 6, period: 10, duty: 3 },
    );
    ditherEllipse(g, 300, 222, 44, 24, LAMP, { cellX: 4, cellY: 2 });

    // Baseboard, floor planks and the wall/floor lip.
    bevelRect(g, 0, 322, ROOM_WIDTH, 16, {
      fill: WOOD_DARK,
      light: WOOD,
      dark: INK,
      thickness: 2,
    });
    pixelRect(g, 0, 338, ROOM_WIDTH, 102, FLOOR);
    for (let i = 0; i < 13; i += 1) {
      pixelLine(g, i * 60, 340, i * 60 - 20, 440, FLOOR_DEEP, 2);
    }
    for (let row = 0; row < 4; row += 1) {
      pixelRect(g, 0, 352 + row * 22, ROOM_WIDTH, 2, FLOOR_DEEP);
    }
    bevelRect(g, 0, 338, ROOM_WIDTH, 6, {
      fill: WOOD,
      light: WOOD_LIGHT,
      dark: INK,
      thickness: 2,
    });

    room.add(g);

    this.drawDoor(room);
    const theme = roomTheme(this.session.levelIndex);
    if (theme?.objects?.length) {
      this.drawRoomObjects(room, theme.objects);
    } else {
      this.drawPainting(room);
      if (this.session.level.poster) this.drawPoster(room);
      this.drawClock(room);
      this.drawBooks(room);
      if (this.session.level.containers.includes("vent")) this.drawVent(room);
      this.drawDesk(room);
      if (this.session.level.containers.includes("safe")) this.drawSafe(room);
      this.drawBlooms(room);
      this.drawSofa(room);
      this.drawRug(room);
      this.drawBin(room);
    }

    this.highlight = this.add.graphics();
    room.add(this.highlight);
    this.redrawHighlight();
  }

  /** Data-driven room: every object from the room definition, drawn where it stands. */
  private drawRoomObjects(
    room: Phaser.GameObjects.Container,
    objects: readonly RoomObject[],
  ): void {
    const ordered = [...objects].sort((a, b) => Number(Boolean(a.role)) - Number(Boolean(b.role)));
    for (const object of ordered) {
      const g = this.objectGraphics(room);
      drawRoomArt(g, object.art, {
        x: object.x,
        y: object.y,
        w: object.w,
        h: object.h,
        color: object.color ?? VGA.silver,
        accent: object.accent ?? VGA.white,
      });
      this.roomLabel(room, object.x + object.w / 2, object.y + object.h + 4, object.label, 12, VGA.white, {
        bold: true,
      });
      if (object.role) {
        this.objectHit(room, object.role, {
          x: object.x,
          y: object.y,
          w: object.w,
          h: object.h,
        });
      }
    }
  }

  private objectGraphics(room: Phaser.GameObjects.Container): Phaser.GameObjects.Graphics {
    const g = this.add.graphics();
    room.add(g);
    return g;
  }

  private objectHit(
    room: Phaser.GameObjects.Container,
    id: RoomObjectId,
    bounds: Bounds,
  ): void {
    const hit = this.add
      .rectangle(bounds.x + bounds.w / 2, bounds.y + bounds.h / 2, bounds.w, bounds.h, 0xffffff, 0.001)
      .setInteractive({ useHandCursor: true });
    hit.on("pointerover", () => this.selectObject(id));
    hit.on("pointerdown", () => this.activate(id));
    room.add(hit);
    this.bounds.set(id, bounds);
  }

  private objectLabel(
    room: Phaser.GameObjects.Container,
    x: number,
    y: number,
    text: string,
    color = VGA.white,
  ): void {
    this.roomLabel(room, x, y, text, 12, color, { bold: true });
  }

  private clueDot(room: Phaser.GameObjects.Container, x: number, y: number): void {
    const g = this.add.graphics();
    bevelRect(g, x - 8, y - 8, 16, 16, {
      fill: GOLD,
      light: VGA.white,
      dark: GOLD_DARK,
      thickness: 2,
    });
    pixelRect(g, x - 3, y - 3, 6, 6, INK);
    pixelRect(g, x - 1, y - 5, 2, 2, INK);
    pixelRect(g, x - 1, y + 3, 2, 2, INK);
    pixelRect(g, x - 5, y - 1, 2, 2, INK);
    pixelRect(g, x + 3, y - 1, 2, 2, INK);
    room.add(g);
  }

  private lockIcon(g: Phaser.GameObjects.Graphics, x: number, y: number): void {
    pixelRect(g, x + 2, y, 8, 2, METAL_LIGHT);
    pixelRect(g, x, y + 2, 2, 4, METAL_LIGHT);
    pixelRect(g, x + 8, y + 2, 2, 4, METAL_LIGHT);
    bevelRect(g, x, y + 5, 10, 9, {
      fill: GOLD,
      light: VGA.white,
      dark: GOLD_DARK,
      thickness: 1,
    });
    pixelRect(g, x + 4, y + 8, 2, 3, INK);
  }

  private drawDoor(room: Phaser.GameObjects.Container): void {
    const g = this.objectGraphics(room);
    bevelRect(g, 596, 76, 118, 288, {
      fill: WOOD_DARK,
      light: WOOD_LIGHT,
      dark: INK,
      thickness: 3,
    });
    bevelRect(g, 602, 82, 106, 276, {
      fill: WOOD,
      light: WOOD_LIGHT,
      dark: WOOD_DARK,
      thickness: 2,
    });

    wellRect(g, 612, 92, 86, 100, METAL_DARK);
    ditherFill(g, 614, 94, 82, 96, METAL_DARK, INK, DITHER.check25, 2);
    wellRect(g, 612, 210, 86, 100, METAL_DARK);
    ditherFill(g, 614, 212, 82, 96, METAL_DARK, INK, DITHER.check25, 2);

    if (this.session.isWin) {
      ditherFill(g, 612, 92, 86, 246, METAL_DARK, SUCCESS, DITHER.check25, 4);
      bevelRect(g, 610, 90, 90, 250, {
        raised: false,
        light: SUCCESS,
        dark: INK,
        thickness: 2,
      });
    }

    // Keypad plate with four lit keys.
    wellRect(g, 616, 110, 50, 28, INK);
    for (let i = 0; i < 4; i += 1) pixelRect(g, 624 + i * 10, 122, 4, 4, ACCENT);

    // Brass knob.
    pixelEllipse(g, 685, 220, 7, 7, GOLD);
    pixelEllipse(g, 685, 220, 3, 3, GOLD_DARK);
    pixelRect(g, 683, 217, 2, 2, PAPER);

    this.objectLabel(room, 655, 368, this.session.objectLabel("door"));
    this.objectHit(room, "door", { x: 600, y: 80, w: 110, h: 280 });
  }

  private drawPainting(room: Phaser.GameObjects.Container): void {
    const g = this.objectGraphics(room);
    bevelRect(g, 58, 58, 140, 98, {
      fill: GOLD_DARK,
      light: GOLD,
      dark: INK,
      thickness: 3,
    });
    wellRect(g, 64, 64, 128, 86, WALL_DEEP);

    ditherFill(g, 66, 66, 124, 34, VGA.blue, WALL_DEEP, DITHER.check50, 4);
    pixelRect(g, 66, 100, 124, 20, NAVY);
    pixelLine(g, 70, 106, 186, 106, VGA.blue, 2);
    pixelLine(g, 70, 114, 186, 114, VGA.teal, 2);
    pixelEllipse(g, 165, 82, 8, 8, GOLD);
    pixelMountain(g, 100, 108, 40, 30, MIX.inkMuted);
    pixelMountain(g, 150, 108, 34, 22, MIX.deepGray);
    pixelRect(g, 66, 120, 124, 28, MIX.brown);
    pixelLine(g, 70, 126, 186, 126, MIX.brownLight, 1);

    if (this.session.orderKnown && this.session.level.orderLoc === "painting") {
      ditherFill(g, 74, 82, 108, 22, INK, GOLD, DITHER.check25, 2);
      bevelRect(g, 74, 82, 108, 22, {
        raised: false,
        light: GOLD,
        dark: INK,
        thickness: 1,
      });
      this.session.level.order.forEach((carrier, index) => {
        stampSprite(g, CARRIER_GLYPHS[carrier], { "#": ACCENT }, 82 + index * 25, 93, 2);
      });
    }

    this.objectLabel(room, 128, 160, this.session.objectLabel("painting"));
    this.objectHit(room, "painting", { x: 58, y: 58, w: 140, h: 98 });
  }

  private drawPoster(room: Phaser.GameObjects.Container): void {
    const g = this.objectGraphics(room);
    pixelRect(g, 212, 62, 80, 110, INK);
    bevelRect(g, 210, 60, 80, 110, {
      fill: PAPER,
      light: VGA.white,
      dark: CHROME_DARK,
      thickness: 2,
    });
    pixelRect(g, 220, 55, 20, 8, GOLD);
    pixelRect(g, 258, 55, 20, 8, GOLD);

    if (this.session.posterRevealed) {
      ditherFill(g, 216, 70, 68, 88, PAPER, SILVER_LIGHT, DITHER.check50, 2);
      pixelLine(g, 222, 85, 278, 85, UV, 2);
      pixelLine(g, 222, 100, 264, 100, UV, 2);
      pixelLine(g, 222, 115, 272, 115, UV, 2);
      this.roomLabel(room, 250, 130, String(this.session.level.clues.poster?.digit ?? ""), 24, ORDER, {
        family: "display",
        bold: true,
      });
    } else {
      pixelRect(g, 218, 75, 64, 3, CHROME_DARK);
      pixelRect(g, 218, 90, 50, 3, CHROME_DARK);
      pixelRect(g, 218, 105, 58, 3, CHROME_DARK);
      this.lockIcon(g, 242, 112);
    }

    if (this.session.known.poster) this.clueDot(room, 284, 68);
    this.objectLabel(room, 250, 174, this.session.objectLabel("poster"));
    this.objectHit(room, "poster", { x: 210, y: 60, w: 80, h: 110 });
  }

  private drawClock(room: Phaser.GameObjects.Container): void {
    const g = this.objectGraphics(room);
    pixelEllipse(g, 332, 112, 44, 44, WOOD_DARK);
    pixelEllipse(g, 332, 112, 40, 40, INK);
    pixelEllipseOutline(g, 332, 112, 40, 40, GOLD, 3);
    pixelEllipse(g, 332, 112, 36, 36, PAPER);

    for (let i = 0; i < 12; i += 1) {
      const angle = ((i * 30 - 90) * Math.PI) / 180;
      const inner = i % 3 === 0 ? 28 : 31;
      pixelLine(
        g,
        332 + Math.round(Math.cos(angle) * inner),
        112 + Math.round(Math.sin(angle) * inner),
        332 + Math.round(Math.cos(angle) * 34),
        112 + Math.round(Math.sin(angle) * 34),
        i % 3 === 0 ? INK : CHROME_DARK,
        i % 3 === 0 ? 2 : 1,
      );
    }

    const digit = this.session.known.clock ? (this.session.level.clues.clock?.digit ?? 0) : 0;
    const hourAngle = ((digit * 30 - 90) * Math.PI) / 180;
    const minuteAngle = (((digit ? digit * 30 + 180 : 90) - 90) * Math.PI) / 180;
    pixelLine(
      g,
      332,
      112,
      332 + Math.round(Math.cos(hourAngle) * 22),
      112 + Math.round(Math.sin(hourAngle) * 22),
      INK,
      3,
    );
    pixelLine(
      g,
      332,
      112,
      332 + Math.round(Math.cos(minuteAngle) * 28),
      112 + Math.round(Math.sin(minuteAngle) * 28),
      DANGER,
      2,
    );
    pixelEllipse(g, 332, 112, 4, 4, INK);
    pixelEllipse(g, 332, 112, 2, 2, GOLD);

    if (digit) {
      wellRect(g, 318, 132, 28, 16, INK, { thickness: 1 });
      this.roomLabel(room, 332, 134, String(digit), 12, VGA.cyan, { bold: true });
      this.clueDot(room, 360, 84);
    }

    this.objectLabel(room, 332, 172, this.session.objectLabel("clock"));
    this.objectHit(room, "clock", { x: 288, y: 68, w: 88, h: 88 });
  }

  private drawBooks(room: Phaser.GameObjects.Container): void {
    const g = this.objectGraphics(room);
    bevelRect(g, 424, 58, 188, 118, {
      fill: WOOD_DARK,
      light: WOOD_LIGHT,
      dark: INK,
      thickness: 3,
    });
    wellRect(g, 430, 64, 176, 106, INK);
    pixelRect(g, 430, 95, 176, 4, WOOD);
    pixelRect(g, 430, 130, 176, 4, WOOD);
    pixelRect(g, 430, 168, 176, 2, WOOD_DARK);

    const digit = this.session.known.books ? (this.session.level.clues.books?.digit ?? 0) : 0;
    for (let i = 0; i < 11; i += 1) {
      const bw = 10 + (i % 3) * 2;
      const bh = 26 + (i % 4) * 2;
      const bx = 432 + i * (bw + 2);
      const by = 95 - bh;
      const color =
        i < digit ? DANGER : (BOOK_COLORS[i % BOOK_COLORS.length] ?? VGA.blue);
      pixelRect(g, bx, by, bw, bh, color);
      pixelRect(g, bx, by, bw, 2, SILVER_LIGHT);
      pixelRect(g, bx + bw - 2, by, 2, bh, INK);
    }

    let bx = 434;
    for (let i = 0; i < 7; i += 1) {
      const bw = 12 + (i % 2) * 3;
      const color = BOOK_COLORS[(i + 5) % BOOK_COLORS.length] ?? VGA.blue;
      pixelRect(g, bx, 102, bw, 28, color);
      pixelRect(g, bx + bw - 2, 102, 2, 28, INK);
      bx += bw + 3;
    }

    pixelEllipse(g, 445, 158, 8, 8, GOLD);
    pixelEllipse(g, 445, 158, 4, 4, GOLD_DARK);
    bevelRect(g, 470, 148, 20, 18, {
      fill: NAVY,
      light: VGA.blue,
      dark: INK,
      thickness: 1,
    });

    if (digit) this.clueDot(room, 606, 64);
    this.objectLabel(room, 518, 190, this.session.objectLabel("books"));
    this.objectHit(room, "books", { x: 424, y: 58, w: 188, h: 118 });
  }

  private drawVent(room: Phaser.GameObjects.Container): void {
    const g = this.objectGraphics(room);
    const open = this.session.open.vent;
    bevelRect(g, 58, 190, 100, 66, {
      fill: METAL,
      light: METAL_LIGHT,
      dark: INK,
      thickness: 3,
    });
    wellRect(g, 64, 196, 88, 54, open ? INK : METAL_DARK);

    for (let i = 0; i < 5; i += 1) {
      const sy = 200 + i * 10;
      const offset = open ? 4 : 0;
      pixelRect(g, 68 + offset, sy, 80, 3, open ? METAL_DARK : METAL_LIGHT);
      pixelRect(g, 68 + offset, sy + 3, 80, 2, INK);
    }

    for (const [sx, sy] of [
      [66, 198],
      [150, 198],
      [66, 248],
      [150, 248],
    ] as const) {
      pixelRect(g, sx, sy, 2, 2, METAL_LIGHT);
      pixelRect(g, sx, sy, 1, 1, INK);
    }
    if (!open) this.lockIcon(g, 146, 184);
    if (this.session.known.vent) this.clueDot(room, 152, 200);
    this.objectLabel(room, 108, 272, this.session.objectLabel("vent"));
    this.objectHit(room, "vent", { x: 58, y: 190, w: 100, h: 66 });
  }

  private drawDesk(room: Phaser.GameObjects.Container): void {
    const g = this.objectGraphics(room);
    const open = this.session.open.desk;
    ditherEllipse(g, 245, 386, 100, 10, INK);

    pixelRect(g, 160, 285, 10, 95, WOOD_DARK);
    pixelRect(g, 320, 285, 10, 95, WOOD_DARK);
    pixelRect(g, 168, 340, 154, 6, WOOD_DARK);
    pixelRect(g, 160, 285, 2, 95, WOOD);
    pixelRect(g, 320, 285, 2, 95, WOOD);

    bevelRect(g, 150, 272, 190, 16, {
      fill: WOOD,
      light: WOOD_LIGHT,
      dark: INK,
      thickness: 2,
    });
    pixelRect(g, 154, 274, 182, 3, WOOD_LIGHT);

    // Desk lamp with a stepped shade.
    pixelRect(g, 296, 250, 4, 22, METAL_LIGHT);
    pixelRect(g, 290, 240, 20, 2, GOLD_DARK);
    pixelRect(g, 287, 242, 26, 3, GOLD);
    pixelRect(g, 285, 245, 30, 2, GOLD_DARK);

    pixelRect(g, 175, 260, 30, 12, PAPER);
    pixelLine(g, 178, 263, 202, 263, CHROME_DARK, 1);
    pixelLine(g, 178, 266, 196, 266, CHROME_DARK, 1);
    pixelEllipse(g, 230, 266, 5, 5, DANGER);
    pixelEllipse(g, 229, 265, 2, 2, VGA.white);

    if (open) {
      wellRect(g, 190, 230, 110, 42, INK);
      pixelRect(g, 195, 235, 100, 4, METAL);
      pixelEllipse(g, 245, 251, 6, 6, GOLD);
      pixelEllipse(g, 245, 251, 3, 3, GOLD_DARK);
    } else {
      bevelRect(g, 190, 230, 110, 42, {
        fill: METAL,
        light: METAL_LIGHT,
        dark: INK,
        thickness: 2,
      });
      bevelRect(g, 195, 235, 100, 32, {
        fill: WOOD,
        light: WOOD_LIGHT,
        dark: WOOD_DARK,
        thickness: 1,
      });
      pixelEllipse(g, 245, 251, 5, 5, GOLD);
      pixelEllipse(g, 245, 251, 2, 2, GOLD_DARK);
      this.lockIcon(g, 280, 240);
    }

    if (this.session.known.desk) this.clueDot(room, 294, 236);
    this.objectLabel(room, 245, 398, this.session.objectLabel("desk"));
    this.objectHit(room, "desk", { x: 150, y: 230, w: 190, h: 168 });
  }

  private drawSafe(room: Phaser.GameObjects.Container): void {
    const g = this.objectGraphics(room);
    const open = this.session.open.safe;
    ditherEllipse(g, 510, 380, 48, 8, INK);

    bevelRect(g, 462, 286, 96, 86, {
      fill: METAL,
      light: METAL_LIGHT,
      dark: INK,
      thickness: 3,
    });
    pixelRect(g, 466, 290, 88, 3, METAL_LIGHT);

    if (open) {
      wellRect(g, 474, 298, 72, 62, INK);
      pixelRect(g, 480, 310, 60, 4, METAL_LIGHT);
      pixelEllipse(g, 510, 330, 8, 8, GOLD);
      pixelEllipse(g, 510, 330, 3, 3, GOLD_DARK);
    } else {
      wellRect(g, 470, 294, 80, 70, METAL_DARK);
      pixelEllipseOutline(g, 510, 325, 16, 16, METAL_LIGHT, 2);
      pixelEllipse(g, 510, 325, 12, 12, METAL_DARK);
      for (let i = 0; i < 12; i += 1) {
        const angle = ((i * 30 - 90) * Math.PI) / 180;
        pixelLine(
          g,
          510 + Math.round(Math.cos(angle) * 10),
          325 + Math.round(Math.sin(angle) * 10),
          510 + Math.round(Math.cos(angle) * 14),
          325 + Math.round(Math.sin(angle) * 14),
          CHROME,
          1,
        );
      }
      pixelLine(g, 510, 325, 510, 315, DANGER, 2);
      bevelRect(g, 480, 352, 60, 8, {
        fill: GOLD,
        light: VGA.white,
        dark: GOLD_DARK,
        thickness: 1,
      });
      this.lockIcon(g, 540, 280);
    }

    for (const [rx, ry] of [
      [468, 292],
      [552, 292],
      [468, 366],
      [552, 366],
    ] as const) {
      pixelRect(g, rx, ry, 2, 2, METAL_LIGHT);
      pixelRect(g, rx, ry, 1, 1, INK);
    }

    if (this.session.known.safe) this.clueDot(room, 554, 298);
    this.objectLabel(room, 510, 386, this.session.objectLabel("safe"));
    this.objectHit(room, "safe", { x: 462, y: 286, w: 96, h: 100 });
  }

  private drawBlooms(room: Phaser.GameObjects.Container): void {
    const g = this.objectGraphics(room);
    const digit = this.session.known.blooms ? (this.session.level.clues.blooms?.digit ?? 0) : 0;

    ditherEllipse(g, 560, 386, 35, 5, INK);

    // Tapered pot drawn as stepped rows.
    for (let row = 0; row < 50; row += 2) {
      const half = 30 - Math.floor(row / 12);
      pixelRect(g, 560 - half, 330 + row, half * 2, 2, row < 8 ? WOOD_LIGHT : WOOD);
    }
    bevelRect(g, 525, 322, 70, 10, {
      fill: WOOD_DARK,
      light: WOOD,
      dark: INK,
      thickness: 2,
    });
    pixelEllipse(g, 560, 328, 28, 4, INK);

    pixelLine(g, 560, 326, 538, 255, VGA.green, 3);
    pixelLine(g, 560, 326, 565, 240, VGA.green, 3);
    pixelLine(g, 560, 326, 590, 252, VGA.green, 3);
    pixelEllipse(g, 540, 260, 10, 5, VGA.green);
    pixelEllipse(g, 566, 245, 9, 5, VGA.lime);
    pixelEllipse(g, 588, 258, 10, 5, VGA.green);

    const bloomPositions: readonly [number, number][] = [
      [524, 262],
      [548, 252],
      [572, 254],
      [596, 264],
      [536, 240],
      [566, 236],
      [590, 242],
      [548, 228],
      [578, 226],
    ];
    bloomPositions.forEach(([fx, fy], index) => {
      if (index < digit) {
        const color = PETAL_COLORS[index % PETAL_COLORS.length] ?? VGA.magenta;
        for (let petal = 0; petal < 5; petal += 1) {
          const angle = (petal * 72 * Math.PI) / 180;
          pixelEllipse(
            g,
            Math.round(fx + Math.cos(angle) * 5),
            Math.round(fy + Math.sin(angle) * 5),
            4,
            4,
            color,
          );
        }
        pixelEllipse(g, fx, fy, 3, 3, GOLD);
      } else {
        pixelRect(g, fx - 3, fy - 3, 6, 6, METAL_DARK);
        pixelRect(g, fx - 1, fy - 1, 2, 2, METAL);
      }
    });

    if (digit) this.clueDot(room, 602, 232);
    this.objectLabel(room, 560, 398, this.session.objectLabel("blooms"));
    this.objectHit(room, "blooms", { x: 520, y: 220, w: 80, h: 178 });
  }

  private drawSofa(room: Phaser.GameObjects.Container): void {
    const g = this.objectGraphics(room);
    ditherEllipse(g, 115, 384, 80, 7, INK);

    bevelRect(g, 34, 336, 160, 40, {
      fill: MIX.inkMuted,
      light: METAL_LIGHT,
      dark: INK,
      thickness: 2,
    });
    bevelRect(g, 34, 308, 160, 32, {
      fill: C.surface,
      light: METAL_LIGHT,
      dark: INK,
      thickness: 2,
    });
    pixelRect(g, 36, 310, 156, 4, SILVER_LIGHT);
    bevelRect(g, 28, 315, 20, 55, {
      fill: C.surface,
      light: METAL_LIGHT,
      dark: INK,
      thickness: 2,
    });
    bevelRect(g, 180, 315, 20, 55, {
      fill: C.surface,
      light: METAL_LIGHT,
      dark: INK,
      thickness: 2,
    });
    bevelRect(g, 44, 340, 65, 22, {
      fill: METAL,
      light: METAL_LIGHT,
      dark: INK,
      thickness: 2,
    });
    bevelRect(g, 119, 340, 65, 22, {
      fill: METAL,
      light: METAL_LIGHT,
      dark: INK,
      thickness: 2,
    });
    bevelRect(g, 50, 318, 22, 16, {
      fill: ORDER,
      light: VGA.magenta,
      dark: MIX.deepPurple,
      thickness: 1,
    });
    bevelRect(g, 156, 318, 22, 16, {
      fill: VGA.cyan,
      light: VGA.white,
      dark: VGA.teal,
      thickness: 1,
    });
    pixelRect(g, 48, 372, 6, 10, INK);
    pixelRect(g, 174, 372, 6, 10, INK);

    if (this.session.looted.sofa) {
      bevelRect(g, 44, 336, 65, 20, {
        fill: METAL_DARK,
        light: METAL,
        dark: INK,
        thickness: 1,
      });
      pixelLine(g, 68, 344, 78, 352, SUCCESS, 2);
      pixelLine(g, 78, 352, 90, 336, SUCCESS, 2);
    }

    this.objectLabel(room, 115, 396, this.session.objectLabel("sofa"));
    this.objectHit(room, "sofa", { x: 28, y: 308, w: 172, h: 74 });
  }

  private drawRug(room: Phaser.GameObjects.Container): void {
    const g = this.objectGraphics(room);
    if (this.session.looted.rug) {
      pixelEllipse(g, 380, 410, 70, 15, FLOOR_DEEP);
      pixelEllipseOutline(g, 380, 408, 65, 12, METAL_DARK, 2);
      bevelRect(g, 315, 404, 130, 10, {
        fill: WOOD,
        light: WOOD_LIGHT,
        dark: INK,
        thickness: 1,
      });
      for (let i = 0; i < 5; i += 1) pixelLine(g, 330 + i * 25, 407, 330 + i * 25, 411, DANGER, 1);
    } else {
      pixelEllipse(g, 320, 405, 120, 22, FLOOR_DEEP);
      pixelEllipseOutline(g, 320, 405, 120, 22, INK, 2);
      pixelEllipseOutline(g, 320, 405, 105, 18, MIX.inkMuted, 2);
      pixelEllipseOutline(g, 320, 405, 85, 14, METAL, 1);
      for (let i = 0; i < 8; i += 1) {
        const angle = (i * 45 * Math.PI) / 180;
        pixelLine(
          g,
          320 + Math.round(Math.cos(angle) * 40),
          405 + Math.round(Math.sin(angle) * 8),
          320 + Math.round(Math.cos(angle) * 70),
          405 + Math.round(Math.sin(angle) * 14),
          DANGER,
          2,
        );
      }
      pixelEllipse(g, 320, 405, 8, 8, DANGER);
      pixelEllipse(g, 320, 405, 4, 4, GOLD);
    }
    this.objectLabel(room, 320, 426, this.session.objectLabel("rug"));
    this.objectHit(room, "rug", { x: 200, y: 383, w: 240, h: 54 });
  }

  private drawBin(room: Phaser.GameObjects.Container): void {
    const g = this.objectGraphics(room);
    ditherEllipse(g, 418, 394, 22, 5, INK);
    if (this.session.looted.bin) {
      for (let row = 0; row < 40; row += 2) {
        const half = 18 - Math.floor(row / 6);
        pixelRect(g, 412 - half, 350 + row, half * 2, 2, METAL);
      }
      pixelEllipse(g, 412, 348, 18, 5, INK);
      pixelRect(g, 438, 374, 16, 12, PAPER);
      pixelRect(g, 444, 380, 4, 4, DANGER);
    } else {
      for (let row = 0; row < 46; row += 2) {
        const half = 20 - Math.floor(row / 8);
        pixelRect(g, 418 - half, 340 + row, half * 2, 2, METAL);
      }
      pixelEllipse(g, 418, 340, 20, 5, INK);
      pixelEllipse(g, 418, 342, 16, 3, INK);
      bevelRect(g, 395, 336, 46, 4, {
        fill: METAL_LIGHT,
        light: VGA.white,
        dark: INK,
        thickness: 1,
      });
      for (let i = 0; i < 6; i += 1) {
        pixelLine(g, 402 + i * 6, 344, 404 + i * 6, 382, METAL_DARK, 1);
      }
    }
    this.objectLabel(room, 418, 402, this.session.objectLabel("bin"));
    this.objectHit(room, "bin", { x: 395, y: 336, w: 46, h: 62 });
  }

  private redrawHighlight(): void {
    const g = this.highlight;
    if (!g) return;
    g.clear();
    const bounds = this.bounds.get(this.selected);
    if (!bounds) return;
    const x = bounds.x - 4;
    const y = bounds.y - 4;
    const w = bounds.w + 8;
    const h = bounds.h + 8;

    // Dashed 2px selection frame with solid corner brackets.
    for (let dx = 8; dx < w - 8; dx += 12) {
      const span = Math.min(6, w - 8 - dx);
      if (span <= 0) continue;
      pixelRect(g, x + dx, y, span, 2, ACCENT);
      pixelRect(g, x + dx, y + h - 2, span, 2, ACCENT);
    }
    for (let dy = 8; dy < h - 8; dy += 12) {
      const span = Math.min(6, h - 8 - dy);
      if (span <= 0) continue;
      pixelRect(g, x, y + dy, 2, span, ACCENT);
      pixelRect(g, x + w - 2, y + dy, 2, span, ACCENT);
    }
    const len = 14;
    for (const [cx, cy, sx, sy] of [
      [x, y, 1, 1],
      [x + w - 2, y, -1, 1],
      [x, y + h - 2, 1, -1],
      [x + w - 2, y + h - 2, -1, -1],
    ] as const) {
      pixelRect(g, sx > 0 ? cx : cx - len + 2, cy, len, 2, ACCENT);
      pixelRect(g, cx, sy > 0 ? cy : cy - len + 2, 2, len, ACCENT);
    }
  }

  private selectObject(id: RoomObjectId): void {
    if (this.selected === id) return;
    this.selected = id;
    this.redrawHighlight();
    this.updateCaption();
  }

  /* ------------------------------ bottom bar ----------------------------- */

  private buildBottomBar(): void {
    const width = this.scale.width;
    const height = this.scale.height;
    const barH = this.barHeight();
    const x = 8;
    const y = Math.round(height - barH - 8);
    const w = Math.round(width - 16);
    const g = this.add.graphics();
    hardShadow(g, x, y, w, barH, 4);
    bevelRect(g, x, y, w, barH, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    wellRect(g, x + 4, y + 4, w - 8, barH - 8, SILVER_LIGHT, { thickness: 2 });
    this.root?.add(g);

    const pad = 12;
    const dotR = Math.max(4, Math.min(7, barH * 0.07));
    const dotStep = dotR * 2 + 6;
    const clueY = Math.round(y + barH * 0.6);
    this.barLabel(x + pad, y + 8, "PETUNJUK");
    this.session.level.carriers.forEach((carrier, index) => {
      const cx = Math.round(x + pad + 8 + index * dotStep);
      const known = Boolean(this.session.known[carrier]);
      const token = Math.max(10, Math.round(dotR * 2));
      wellRect(g, cx - Math.round(token / 2), clueY - Math.round(token / 2), token, token, INK, {
        thickness: 1,
      });
      if (known) pixelRect(g, cx - 3, clueY - 3, 6, 6, ACCENT);
      else pixelRect(g, cx - 1, clueY - 1, 2, 2, CHROME_DARK);
    });
    const orderX = Math.round(x + pad + 8 + this.session.level.carriers.length * dotStep + 4);
    const orderToken = Math.max(10, Math.round(dotR * 2));
    wellRect(
      g,
      orderX - Math.round(orderToken / 2),
      clueY - Math.round(orderToken / 2),
      orderToken,
      orderToken,
      INK,
      { thickness: 1 },
    );
    if (this.session.orderKnown) pixelRect(g, orderX - 3, clueY - 3, 6, 6, ORDER);
    else pixelRect(g, orderX - 1, clueY - 1, 2, 2, CHROME_DARK);

    const slot = Math.max(26, Math.min(38, Math.round(barH * 0.42)));
    const gap = 6;
    const invX = Math.round(x + pad + Math.max(150, this.session.level.carriers.length * dotStep + 54));
    this.barLabel(invX, y + 8, "INVENTARIS");
    ITEM_IDS.forEach((item, index) => {
      const sx = invX + index * (slot + gap);
      const sy = y + barH - slot - 12;
      const owned = this.session.items[item];
      const armed = this.armedItem === item;
      wellRect(g, sx, sy, slot, slot, owned ? PAPER : SILVER_LIGHT, { thickness: 2 });
      if (armed) {
        bevelRect(g, sx - 2, sy - 2, slot + 4, slot + 4, {
          raised: false,
          light: GOLD,
          dark: GOLD_DARK,
          thickness: 2,
        });
        pixelRect(g, sx + slot - 6, sy + 2, 4, 4, GOLD);
      }
      if (owned) {
        const scale = slot >= 32 ? 2 : 1;
        stampSprite(
          g,
          ITEM_ROWS[item],
          ITEM_PALETTE[item],
          sx + slot / 2,
          sy + slot / 2,
          scale,
        );
      } else {
        pixelRect(g, sx + slot / 2 - 3, sy + slot / 2 - 1, 6, 2, CHROME_DARK);
      }
      if (!owned) return;
      const hit = this.add
        .rectangle(sx + slot / 2, sy + slot / 2, slot, slot, 0xffffff, 0.001)
        .setInteractive({ useHandCursor: true });
      hit.on("pointerdown", () => {
        this.armedItem = this.armedItem === item ? null : item;
        this.build();
      });
      this.root?.add(hit);
    });

    if (this.padsVisible) return;
    const actionSize = Math.max(30, Math.min(38, Math.round(barH * 0.4)));
    const actions: { label: string; run: () => void }[] = [
      { label: "CAT", run: () => this.openNotes() },
      { label: "PAD", run: () => this.openKeypad() },
      { label: "TURN", run: () => this.endTurn() },
      { label: "HINT", run: () => this.hint() },
    ];
    const totalW = actions.length * (actionSize + 6) - 6;
    const startX = x + w - pad - totalW;
    const invEnd = invX + ITEM_IDS.length * (slot + gap);
    if (startX < invEnd + 8) return;
    let ax = startX;
    const ay = y + barH - actionSize - 12;
    for (const action of actions) {
      this.barButton(ax, ay, actionSize, action.label, action.run);
      ax += actionSize + 6;
    }
  }

  private barLabel(x: number, y: number, text: string): void {
    const label = this.add
      .text(x, y, text, pixelTextStyle(12, hex(INK), { bold: true }))
      .setLetterSpacing(1);
    this.root?.add(label);
  }

  private barButton(x: number, y: number, size: number, text: string, onClick: () => void): void {
    const g = this.add.graphics();
    bevelRect(g, x, y, size, size, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    this.root?.add(g);
    const textSize: PixelTextSize = size >= 34 ? 14 : 12;
    const label = this.add
      .text(x + size / 2, y + size / 2, text, pixelTextStyle(textSize, hex(INK), { bold: true }))
      .setOrigin(0.5);
    this.root?.add(label);
    const hit = this.add
      .rectangle(x + size / 2, y + size / 2, size, size, 0xffffff, 0.001)
      .setInteractive({ useHandCursor: true });
    hit.on("pointerdown", onClick);
    this.root?.add(hit);
  }

  /* -------------------------------- dialogs ------------------------------- */

  openKeypad(prefill = ""): void {
    if (this.session.phase !== "play") return;
    this.padValue = prefill.slice(0, 4);
    this.keypadDisplay = [];
    const displayRow = h("div", {});
    displayRow.style.cssText = "display:flex;gap:8px;justify-content:center;margin:8px 0 4px";
    for (let index = 0; index < 4; index += 1) {
      const span = h("span", {});
      span.style.cssText = [
        "width:40px",
        "height:48px",
        "display:grid",
        "place-items:center",
        "background:#ffffff",
        "border:2px solid #404040",
        "border-top-color:#000000",
        "border-left-color:#000000",
        "border-radius:0",
        `color:${hex(NAVY)}`,
        `font-family:${UI_FONT}`,
        "font-size:24px",
        "font-weight:700",
        "font-variant-numeric:tabular-nums",
      ].join(";");
      displayRow.append(span);
      this.keypadDisplay.push(span);
    }
    const message = h("p", { text: "Masukkan 4 digit." });
    message.style.cssText =
      "margin:6px 0 0;min-height:18px;text-align:center;font-size:14px;color:#404040";
    this.keypadMessage = message;
    const grid = h("div", {});
    grid.style.cssText =
      "display:grid;grid-template-columns:repeat(3,minmax(0,64px));gap:8px;justify-content:center;margin:8px 0";
    for (const key of ["1", "2", "3", "4", "5", "6", "7", "8", "9", "clr", "0", "ok"]) {
      const button = h(
        "button",
        { class: "shell-button", type: "button" },
        key === "clr" ? "C" : key === "ok" ? "OK" : key,
      );
      button.style.cssText = "min-height:40px;font-size:14px";
      button.addEventListener("click", () => this.padPress(key));
      grid.append(button);
    }
    this.shell.showDialog("keypad", {
      title: "Keypad pintu",
      body: h("div", {}, displayRow, message, grid),
    });
    this.updatePadDisplay();
  }

  private updatePadDisplay(): void {
    this.keypadDisplay.forEach((element, index) => {
      element.textContent = this.padValue[index] ?? "";
    });
  }

  /** Error/success styling for the keypad display and its one-line message. */
  private padMessage(text: string, error = false): void {
    const message = this.keypadMessage;
    if (!message) return;
    message.textContent = text;
    message.style.color = error ? hex(VGA.maroon) : hex(MUTED);
    message.style.fontWeight = error ? "700" : "400";
    for (const span of this.keypadDisplay) {
      span.style.borderColor = error ? hex(VGA.red) : hex(MUTED);
      span.style.borderTopColor = error ? hex(VGA.maroon) : hex(VGA.black);
      span.style.borderLeftColor = error ? hex(VGA.maroon) : hex(VGA.black);
    }
  }

  private padPress(key: string): void {
    if (key === "clr") {
      this.padValue = "";
      this.padMessage("Masukkan 4 digit.");
    } else if (key === "ok") {
      if (this.padValue.length !== 4) {
        this.padMessage("Butuh 4 digit.", true);
        return;
      }
      const value = this.padValue;
      this.padValue = "";
      const feedback = this.session.enterCode(value);
      this.updatePadDisplay();
      if (this.session.phase === "over") {
        this.shell.hideDialog("keypad");
        this.build();
        this.showResult();
        return;
      }
      this.padMessage(feedback?.message ?? "Kode salah. Coba lagi.", feedback?.kind !== "win");
      this.build();
      return;
    } else if (this.padValue.length < 4) {
      this.padValue += key;
      this.padMessage("Masukkan 4 digit.");
    }
    this.updatePadDisplay();
  }

  openNotes(): void {
    if (this.session.phase !== "play") return;
    const list = h("ul", {});
    list.style.cssText = "margin:0;padding-left:18px;line-height:1.8;list-style:square";
    for (const row of this.session.notes()) {
      const item = h("li", { text: row });
      if (row.includes("belum")) item.style.color = hex(MUTED);
      list.append(item);
    }
    const wrap = h("div", {}, list);
    const hint = h("p", { text: "Keypad: PAD / K · akhiri giliran: GILIRAN / E." });
    hint.style.cssText = `margin:10px 0 0;font-size:12px;color:${hex(MUTED)}`;
    wrap.append(hint);
    this.shell.showDialog("notes", { title: "Catatan", body: wrap });
  }

  /* -------------------------------- puzzles ------------------------------- */

  openPuzzle(id: RoomObjectId): void {
    if (this.session.phase !== "play") return;
    const puzzle = this.session.puzzleFor(id);
    if (!puzzle || this.session.solvedPuzzles[id]) return;

    const body = h("div", {});
    const message = h("p", { text: " " });
    message.setAttribute("role", "status");
    message.style.cssText = `margin:10px 0 0;min-height:18px;text-align:center;font-size:13px;color:${hex(MUTED)}`;
    const fail = (text: string): void => {
      message.textContent = text;
      message.style.color = hex(VGA.maroon);
    };
    const finish = (): void => {
      const feedback = this.session.solvePuzzle(id);
      this.shell.hideDialog("puzzle");
      if (feedback) this.showToast(this.feedbackText(feedback));
      this.build();
      if (this.session.phase === "over") this.showResult();
    };

    const prompt = h("p", { text: puzzle.prompt });
    prompt.style.cssText = "margin:0 0 8px;font-size:14px;line-height:1.5;text-align:center";
    body.append(prompt);

    if (puzzle.kind === "code") this.puzzleCode(body, puzzle, fail, finish);
    else if (puzzle.kind === "count") this.puzzleCount(body, puzzle, fail, finish);
    else if (puzzle.kind === "order") this.puzzleOrder(body, puzzle, fail, finish);
    else if (puzzle.kind === "match") this.puzzleMatch(body, puzzle, fail, finish);
    else if (puzzle.kind === "memory") this.puzzleMemory(body, puzzle, fail, finish);
    else if (puzzle.kind === "cipher") this.puzzleCipher(body, puzzle, fail, finish);
    else if (puzzle.kind === "logicSeat") this.puzzleLogicSeat(body, puzzle, fail, finish);
    else if (puzzle.kind === "timeline") this.puzzleTimeline(body, puzzle, fail, finish);
    else if (puzzle.kind === "mirror") this.puzzleMirror(body, puzzle, fail, finish);
    else if (puzzle.kind === "morse") this.puzzleMorse(body, puzzle, fail, finish);
    else if (puzzle.kind === "grid") this.puzzleGrid(body, puzzle, fail, finish);
    else this.puzzleMosaic(body, puzzle, fail, finish);

    body.append(message);
    this.shell.showDialog("puzzle", { title: `Teka-teki: ${this.session.objectLabel(id)}`, body });
  }

  private puzzleButton(label: string, onClick: () => void): HTMLButtonElement {
    const button = h("button", { class: "shell-button", type: "button" }, label);
    button.style.cssText = "min-height:40px;font-size:13px;padding:4px 10px";
    button.addEventListener("click", onClick);
    return button;
  }

  private puzzleInput(type: "text" | "number"): HTMLInputElement {
    const input = h("input", {});
    input.type = type;
    input.setAttribute("aria-label", "Jawaban teka-teki");
    input.style.cssText = [
      "display:block",
      "width:100%",
      "max-width:240px",
      "margin:0 auto 8px",
      "padding:8px",
      "font:inherit",
      "text-align:center",
      "border:2px solid #404040",
      "border-radius:0",
      "background:#ffffff",
      `color:${hex(INK)}`,
    ].join(";");
    return input;
  }

  private puzzleText(
    body: HTMLElement,
    check: (value: string) => boolean,
    failText: string,
    fail: (text: string) => void,
    finish: () => void,
    options: { numeric?: boolean; maxLength?: number; uppercase?: boolean } = {},
  ): void {
    const input = this.puzzleInput(options.numeric ? "number" : "text");
    if (options.maxLength) input.maxLength = options.maxLength;
    if (options.uppercase) input.style.textTransform = "uppercase";
    const submit = (): void => {
      if (check(input.value)) finish();
      else fail(failText);
    };
    input.addEventListener("keydown", (event) => {
      if (event.key === "Enter") {
        event.preventDefault();
        submit();
      }
    });
    const row = h("div", {});
    row.style.cssText = "display:flex;gap:8px;justify-content:center";
    row.append(this.puzzleButton("Cek", submit));
    body.append(input, row);
    input.focus();
  }

  private puzzleCode(
    body: HTMLElement,
    puzzle: CodePuzzle,
    fail: (text: string) => void,
    finish: () => void,
  ): void {
    this.puzzleText(
      body,
      (value) => checkCode(puzzle, value),
      "Kode belum tepat. Coba lagi.",
      fail,
      finish,
      { maxLength: 12, uppercase: true },
    );
  }

  private puzzleCount(
    body: HTMLElement,
    puzzle: CountPuzzle,
    fail: (text: string) => void,
    finish: () => void,
  ): void {
    this.puzzleText(
      body,
      (value) => checkCount(puzzle, Number(value)),
      `Belum tepat. Hitung lagi${puzzle.unit ? ` ${puzzle.unit}` : ""}.`,
      fail,
      finish,
      { numeric: true },
    );
  }

  private puzzleSequence(
    body: HTMLElement,
    labels: string[],
    check: (picked: readonly number[]) => boolean,
    fail: (text: string) => void,
    finish: () => void,
  ): void {
    const picked: number[] = [];
    const line = h("p", { text: "Belum ada pilihan." });
    line.style.cssText = "margin:8px 0;text-align:center;font-size:13px;min-height:18px";
    const grid = h("div", {});
    grid.style.cssText = "display:flex;flex-wrap:wrap;gap:6px;justify-content:center";
    const buttons = labels.map((label, index) => {
      const button = this.puzzleButton(label, () => {
        if (picked.includes(index)) return;
        picked.push(index);
        button.disabled = true;
        line.textContent = picked.map((step) => labels[step] ?? "").join(" → ");
      });
      grid.append(button);
      return button;
    });
    const reset = this.puzzleButton("Ulang", () => {
      picked.length = 0;
      for (const button of buttons) button.disabled = false;
      line.textContent = "Belum ada pilihan.";
    });
    const checkButton = this.puzzleButton("Cek", () => {
      if (check(picked)) finish();
      else fail("Urutan belum tepat. Coba lagi.");
    });
    const row = h("div", {});
    row.style.cssText = "display:flex;gap:8px;justify-content:center;margin-top:8px";
    row.append(reset, checkButton);
    body.append(line, grid, row);
  }

  private puzzleOrder(
    body: HTMLElement,
    puzzle: OrderPuzzle,
    fail: (text: string) => void,
    finish: () => void,
  ): void {
    this.puzzleSequence(body, puzzle.items, (picked) => checkOrder(puzzle, picked), fail, finish);
  }

  private puzzleTimeline(
    body: HTMLElement,
    puzzle: TimelinePuzzle,
    fail: (text: string) => void,
    finish: () => void,
  ): void {
    this.puzzleSequence(body, puzzle.items, (picked) => checkTimeline(puzzle, picked), fail, finish);
  }

  private puzzleCipher(
    body: HTMLElement,
    puzzle: CipherPuzzle,
    fail: (text: string) => void,
    finish: () => void,
  ): void {
    const table = h("div", {});
    table.style.cssText = "display:flex;flex-wrap:wrap;gap:6px;justify-content:center;margin:0 0 8px";
    for (const [symbol, letter] of puzzle.table) {
      const cell = h("span", { text: `${symbol} = ${letter}` });
      cell.style.cssText =
        "padding:4px 8px;border:2px solid #404040;background:#ffffff;font-size:13px";
      table.append(cell);
    }
    const encoded = h("p", { text: puzzle.encoded });
    encoded.style.cssText = "margin:0 0 8px;text-align:center;font-size:24px;letter-spacing:6px";
    body.append(table, encoded);
    this.puzzleText(
      body,
      (value) => checkCipher(puzzle, value),
      "Terjemahan belum tepat.",
      fail,
      finish,
      { maxLength: 12, uppercase: true },
    );
  }

  private puzzleMirror(
    body: HTMLElement,
    puzzle: MirrorPuzzle,
    fail: (text: string) => void,
    finish: () => void,
  ): void {
    const wrap = h("div", {});
    wrap.style.cssText = "display:flex;justify-content:center;margin:0 0 10px";
    const word = h("span", { text: puzzle.word });
    word.style.cssText = `display:inline-block;transform:scaleX(-1);font-size:28px;letter-spacing:4px;font-weight:700;color:${hex(NAVY)}`;
    wrap.append(word);
    body.append(wrap);
    this.puzzleText(
      body,
      (value) => checkMirror(puzzle, value),
      "Kata belum tepat. Baca pantulannya.",
      fail,
      finish,
      { maxLength: 12, uppercase: true },
    );
  }

  private puzzleLogicSeat(
    body: HTMLElement,
    puzzle: LogicSeatPuzzle,
    fail: (text: string) => void,
    finish: () => void,
  ): void {
    const rules = h("ul", {});
    rules.style.cssText = "margin:0 0 10px;padding-left:18px;line-height:1.6;font-size:13px";
    for (const rule of puzzle.rules) rules.append(h("li", { text: rule }));
    let picked: number | null = null;
    const column = h("div", {});
    column.style.cssText = "display:flex;flex-direction:column;gap:6px;max-width:360px;margin:0 auto";
    const buttons = puzzle.options.map((option, index) => {
      const button = this.puzzleButton(option, () => {
        picked = index;
        for (const [other, otherButton] of buttons.entries()) {
          otherButton.style.outline = other === index ? `2px solid ${hex(GOLD)}` : "";
        }
      });
      column.append(button);
      return button;
    });
    const checkButton = this.puzzleButton("Cek", () => {
      if (picked === null) {
        fail("Pilih salah satu opsi dulu.");
        return;
      }
      if (checkLogicSeat(puzzle, picked)) finish();
      else fail("Kesimpulan itu belum tepat. Baca ulang aturannya.");
    });
    const row = h("div", {});
    row.style.cssText = "display:flex;justify-content:center;margin-top:8px";
    row.append(checkButton);
    body.append(rules, column, row);
  }

  private puzzleMorse(
    body: HTMLElement,
    puzzle: MorsePuzzle,
    fail: (text: string) => void,
    finish: () => void,
  ): void {
    const pattern = h("p", { text: puzzle.pattern.join("  ") });
    pattern.style.cssText = `margin:0 0 8px;text-align:center;font-size:24px;letter-spacing:2px;color:${hex(NAVY)}`;
    const table = h("div", {});
    table.style.cssText = "display:flex;flex-wrap:wrap;gap:6px;justify-content:center;margin:0 0 8px";
    for (const [letter, code] of puzzle.table) {
      const cell = h("span", { text: `${letter} = ${code}` });
      cell.style.cssText =
        "padding:4px 8px;border:2px solid #404040;background:#ffffff;font-size:13px";
      table.append(cell);
    }
    body.append(pattern, table);
    this.puzzleText(
      body,
      (value) => checkMorse(puzzle, value),
      "Terjemahan belum tepat.",
      fail,
      finish,
      { maxLength: 12, uppercase: true },
    );
  }

  private puzzleGrid(
    body: HTMLElement,
    puzzle: GridPuzzle,
    fail: (text: string) => void,
    finish: () => void,
  ): void {
    const cells = Array.from({ length: puzzle.rows * puzzle.cols }, () => false);
    const wrap = h("div", {});
    wrap.style.cssText = "display:flex;justify-content:center;margin:0 0 8px";
    const grid = h("div", {});
    grid.style.cssText = `display:grid;grid-template-columns:repeat(${puzzle.cols + 1},auto);gap:4px;align-items:center`;
    grid.append(h("span", {}));
    for (const count of puzzle.colCounts) {
      const label = h("span", { text: String(count) });
      label.style.cssText = "text-align:center;font-size:13px;font-weight:700";
      grid.append(label);
    }
    for (let row = 0; row < puzzle.rows; row += 1) {
      const hint = h("span", { text: String(puzzle.rowCounts[row] ?? 0) });
      hint.style.cssText = "padding-right:6px;font-size:13px;font-weight:700;text-align:right";
      grid.append(hint);
      for (let col = 0; col < puzzle.cols; col += 1) {
        const index = row * puzzle.cols + col;
        const button = h("button", { type: "button" });
        button.setAttribute("aria-label", `Baris ${row + 1} kolom ${col + 1}`);
        button.style.cssText =
          "width:34px;height:34px;border:2px solid #404040;background:#ffffff;cursor:pointer;border-radius:0";
        button.addEventListener("click", () => {
          cells[index] = !cells[index];
          button.style.background = cells[index] ? hex(GOLD) : "#ffffff";
        });
        grid.append(button);
      }
    }
    wrap.append(grid);
    const checkButton = this.puzzleButton("Cek", () => {
      if (checkGrid(puzzle, cells)) finish();
      else fail("Posisi bintang belum tepat.");
    });
    const actions = h("div", {});
    actions.style.cssText = "display:flex;justify-content:center";
    actions.append(checkButton);
    body.append(wrap, actions);
  }

  private puzzleMosaic(
    body: HTMLElement,
    puzzle: MosaicPuzzle,
    fail: (text: string) => void,
    finish: () => void,
  ): void {
    const states = puzzle.tiles.map(() => 0);
    const grid = h("div", {});
    grid.style.cssText = "display:flex;flex-wrap:wrap;gap:6px;justify-content:center;margin:0 0 8px";
    puzzle.tiles.forEach((tile, index) => {
      const render = (): void => {
        const current = tile.options[states[index] ?? 0] ?? "?";
        button.textContent = tile.label ? `${tile.label}: ${current}` : current;
      };
      const button = this.puzzleButton(tile.options[0] ?? "?", () => {
        const next = ((states[index] ?? 0) + 1) % tile.options.length;
        states[index] = next;
        render();
      });
      button.style.fontSize = "18px";
      render();
      grid.append(button);
    });
    const checkButton = this.puzzleButton("Cek", () => {
      if (checkMosaic(puzzle, states)) finish();
      else fail("Susunan ubin belum tepat.");
    });
    const actions = h("div", {});
    actions.style.cssText = "display:flex;justify-content:center";
    actions.append(checkButton);
    body.append(grid, actions);
  }

  private puzzleMatch(
    body: HTMLElement,
    puzzle: MatchPuzzle,
    fail: (text: string) => void,
    finish: () => void,
  ): void {
    const matched = new Set<number>();
    let pickedLeft: number | null = null;
    const columns = h("div", {});
    columns.style.cssText = "display:grid;grid-template-columns:1fr 1fr;gap:8px;max-width:360px;margin:0 auto";
    const leftCol = h("div", {});
    leftCol.style.cssText = "display:flex;flex-direction:column;gap:6px";
    const rightCol = h("div", {});
    rightCol.style.cssText = "display:flex;flex-direction:column;gap:6px";

    const leftButtons = puzzle.left.map((label, index) => {
      const button = this.puzzleButton(label, () => {
        if (matched.has(index)) return;
        pickedLeft = index;
        for (const [other, otherButton] of leftButtons.entries()) {
          otherButton.style.outline = other === index ? `2px solid ${hex(GOLD)}` : "";
        }
      });
      leftCol.append(button);
      return button;
    });
    puzzle.right.forEach((label, index) => {
      rightCol.append(
        this.puzzleButton(label, () => {
          if (pickedLeft === null) {
            fail("Pilih item kiri dulu.");
            return;
          }
          if (pairIsCorrect(puzzle, pickedLeft, index)) {
            matched.add(pickedLeft);
            const chosen = leftButtons[pickedLeft];
            if (chosen) chosen.disabled = true;
            for (const button of leftButtons) button.style.outline = "";
            pickedLeft = null;
            if (matched.size === puzzle.left.length) finish();
          } else {
            fail("Pasangan itu tidak cocok.");
            pickedLeft = null;
            for (const button of leftButtons) button.style.outline = "";
          }
        }),
      );
    });
    columns.append(leftCol, rightCol);
    body.append(columns);
  }

  private puzzleMemory(
    body: HTMLElement,
    puzzle: MemoryPuzzle,
    fail: (text: string) => void,
    finish: () => void,
  ): void {
    const pressed: number[] = [];
    const line = h("p", { text: "" });
    line.style.cssText = "margin:8px 0;text-align:center;font-size:13px;min-height:18px";
    let ready = false;
    const play = (): void => {
      line.textContent = puzzle.sequence.map((step) => puzzle.symbols[step] ?? "").join(" · ");
      window.setTimeout(() => {
        line.textContent = "Sekarang ulangi urutannya.";
        ready = true;
      }, 1600);
    };
    const row = h("div", {});
    row.style.cssText = "display:flex;gap:8px;justify-content:center;flex-wrap:wrap";
    puzzle.symbols.forEach((symbol, index) => {
      row.append(
        this.puzzleButton(symbol, () => {
          if (!ready) return;
          pressed.push(index);
          line.textContent = pressed.map((step) => puzzle.symbols[step] ?? "").join(" · ");
          const position = pressed.length - 1;
          if (pressed[position] !== puzzle.sequence[position]) {
            pressed.length = 0;
            ready = false;
            fail("Salah. Perhatikan lagi.");
            window.setTimeout(play, 900);
            return;
          }
          if (checkMemory(puzzle, pressed)) finish();
        }),
      );
    });
    body.append(line, row);
    play();
  }

  private showResult(): void {
    const win = this.session.isWin;
    const level = this.session.levelIndex;
    const endlessNote = win && level >= 100 ? " · Endless 101+ terbuka!" : "";
    const body =
      `Level ${level} · ${this.session.level.name} · Giliran: ${this.session.turnsTaken} · ` +
      `Waktu: ${formatTime(this.session.timeSec)}` +
      (this.session.cheated ? " · (cheat aktif)" : "") +
      endlessNote;
    const actions: DialogAction[] = win
      ? [
          { label: "Ulangi", onClick: () => this.restartLevel() },
          { label: "Level berikutnya", variant: "primary", onClick: () => this.nextLevel() },
        ]
      : [{ label: "Ulangi level", variant: "primary", onClick: () => this.restartLevel() }];
    this.shell.showDialog("result", { title: win ? "Kamu lolos!" : "Giliran habis", body, actions });
  }

  /* --------------------------------- input -------------------------------- */

  private bindInput(): void {
    this.input.keyboard?.on("keydown", this.handleKey, this);
    this.input.on("wheel", this.onWheel, this);
  }

  private handleKey(event: KeyboardEvent): void {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target instanceof HTMLElement ? event.target : null;
    if (target?.closest("input, textarea, select, [contenteditable]")) return;
    const code = event.code;

    if (this.shell.isDialogOpen("keypad")) {
      if (/^[0-9]$/.test(event.key)) {
        event.preventDefault();
        this.padPress(event.key);
      } else if (code === "Enter") {
        event.preventDefault();
        this.padPress("ok");
      } else if (code === "Backspace") {
        event.preventDefault();
        this.padPress("clr");
      }
      return;
    }
    if (code === "KeyH" || event.key === "?") {
      event.preventDefault();
      this.toggleHelp();
      return;
    }
    if (code === "KeyC") {
      event.preventDefault();
      this.toggleCheats();
      return;
    }
    if (code === "KeyR") {
      event.preventDefault();
      if (!this.shell.isDialogOpen()) this.restartLevel();
      return;
    }
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;

    if (this.session.phase === "ready") {
      if (code === "ArrowLeft") this.stepReady(-1);
      else if (code === "ArrowRight") this.stepReady(1);
      else if (code === "Enter" || code === "Space") {
        event.preventDefault();
        this.startLevel();
      }
      return;
    }
    if (this.session.phase !== "play") return;

    if (code === "ArrowLeft") {
      event.preventDefault();
      this.cycle(-1);
    } else if (code === "ArrowRight") {
      event.preventDefault();
      this.cycle(1);
    } else if (code === "Enter" || code === "Space") {
      event.preventDefault();
      this.activate(this.selected);
    } else if (code === "KeyI") {
      this.activate(this.selected, true);
    } else if (code === "KeyU") {
      if (this.armedItem) this.activate(this.selected);
    } else if (code === "KeyN") {
      this.openNotes();
    } else if (code === "KeyK") {
      this.openKeypad();
    } else if (code === "KeyE") {
      this.endTurn();
    }
  }

  private onWheel(
    _pointer: Phaser.Input.Pointer,
    _over: Phaser.GameObjects.GameObject[],
    _dx: number,
    dy: number,
  ): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen() || this.session.phase !== "play") return;
    this.cycle(dy > 0 ? 1 : -1);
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

  private readPad(): void {
    const pressed = {
      prev: this.shell.consumePress(0, "prev"),
      act: this.shell.consumePress(0, "act"),
      next: this.shell.consumePress(0, "next"),
      item: this.shell.consumePress(0, "item"),
      pad: this.shell.consumePress(0, "pad"),
      notes: this.shell.consumePress(0, "notes"),
      end: this.shell.consumePress(0, "end"),
      hint: this.shell.consumePress(0, "hint"),
    };
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;

    if (this.session.phase === "ready") {
      if (pressed.prev) this.stepReady(-1);
      if (pressed.next) this.stepReady(1);
      if (pressed.act) this.startLevel();
      return;
    }
    if (pressed.prev) this.cycle(-1);
    if (pressed.next) this.cycle(1);
    if (pressed.act) this.activate(this.selected);
    if (pressed.item) this.cycleItem();
    if (pressed.pad) this.openKeypad();
    if (pressed.notes) this.openNotes();
    if (pressed.end) this.endTurn();
    if (pressed.hint) this.hint();
  }

  private cycle(direction: number): void {
    const ids = this.session.presentIds();
    if (ids.length === 0) return;
    const index = ids.indexOf(this.selected);
    const next = ids[(index + direction + ids.length) % ids.length];
    if (next) this.selectObject(next);
  }

  private cycleItem(): void {
    const owned = this.session.ownedItems();
    if (owned.length === 0) {
      this.armedItem = null;
      this.showToast("Inventaris kosong.");
    } else {
      const index = this.armedItem ? owned.indexOf(this.armedItem) : -1;
      this.armedItem = owned[(index + 1) % owned.length] ?? null;
      if (this.armedItem) this.showToast(`Item siap: ${ITEM_LABEL[this.armedItem]}.`);
    }
    this.build();
  }

  private activate(id: RoomObjectId, forceInspect = false): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen() || this.session.phase !== "play") return;
    if (id === "door") {
      this.openKeypad();
      return;
    }
    let feedback: EscapeFeedback | null;
    if (this.armedItem && !forceInspect) {
      feedback = this.session.useItem(this.armedItem, id);
      this.armedItem = null;
    } else {
      feedback = this.session.inspect(id);
    }
    this.afterAction(feedback);
    if (feedback?.kind === "puzzle") this.openPuzzle(id);
  }

  private endTurn(): void {
    if (this.session.phase !== "play") return;
    this.afterAction(this.session.endTurn());
  }

  private afterAction(feedback: EscapeFeedback | null): void {
    if (feedback) this.showToast(this.feedbackText(feedback));
    this.build();
    if (this.session.phase === "over") this.showResult();
  }

  private feedbackText(feedback: EscapeFeedback): string {
    return feedback.detail ? `${feedback.message} ${feedback.detail}` : feedback.message;
  }

  /* --------------------------------- toast -------------------------------- */

  private showToast(message: string): void {
    this.toastMessage = message;
    this.toastToken += 1;
    const token = this.toastToken;
    this.toastTimer?.remove(false);
    this.buildToast();
    this.toastTimer = this.time.delayedCall(4000, () => {
      if (token !== this.toastToken) return;
      this.toastMessage = "";
      this.toastText?.destroy();
      this.toastText = null;
      this.toastBox?.destroy();
      this.toastBox = null;
    });
  }

  private buildToast(): void {
    this.toastText?.destroy();
    this.toastText = null;
    this.toastBox?.destroy();
    this.toastBox = null;
    if (!this.toastMessage || !this.root) return;

    const maxWidth = Math.min(680, this.scale.width - 48);
    const text = this.add
      .text(0, 0, this.toastMessage, {
        ...pixelTextStyle(16, hex(INK), { bold: true }),
        align: "center",
        wordWrap: { width: maxWidth - 32 },
      })
      .setOrigin(0.5, 0.5);
    const textW = Number.isFinite(text.width) ? text.width : 0;
    const textH = Number.isFinite(text.height) ? text.height : 16;
    const boxW = Math.min(maxWidth, Math.max(240, Math.round(textW) + 32));
    const boxH = Math.max(32, Math.round(textH) + 16);
    const boxX = Math.round((this.scale.width - boxW) / 2);
    const boxY = Math.round((this.scale.height - boxH) / 2);

    const box = this.add.graphics();
    hardShadow(box, boxX, boxY, boxW, boxH, 2);
    bevelRect(box, boxX, boxY, boxW, boxH, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    pixelRect(box, boxX + 2, boxY + 2, 4, boxH - 4, ACCENT);

    text.x = Math.round(this.scale.width / 2);
    text.y = boxY + Math.round(boxH / 2);

    this.toastBox = box;
    this.toastText = text;
    this.root.add(box);
    this.root.add(text);
  }

  /* ---------------------------------- hud --------------------------------- */

  private updateHud(): void {
    const session = this.session;
    this.shell.setChip("level", String(session.levelIndex));
    this.shell.setChip("room", session.levelName);
    this.shell.setChip("round", `${session.round}/${MAX_ROUNDS}`);
    this.shell.setChip("ap", session.phase === "play" ? String(session.ap) : "0");
    this.shell.setChip("best", session.bestTurns > 0 ? `${session.bestTurns} giliran` : "—");
    this.shell.setChip("time", formatTime(session.timeSec));
    this.shell.setChip("status", this.statusLabel());
  }

  private statusLabel(): string {
    if (this.shell.isPaused()) return "JEDA";
    const session = this.session;
    if (session.phase === "ready") return "SIAP";
    if (session.phase === "over") return session.isWin ? "LOLOS" : "HABIS";
    return session.cheated ? "MAIN · CHEAT" : "MAIN";
  }

  /* -------------------------------- helpers ------------------------------- */

  private label(
    x: number,
    y: number,
    value: string,
    size: PixelTextSize,
    color: number,
    options: { family?: "ui" | "display"; bold?: boolean } = {},
  ): Phaser.GameObjects.Text {
    const text = this.add.text(x, y, value, pixelTextStyle(size, hex(color), options));
    this.root?.add(text);
    return text;
  }

  private roomLabel(
    room: Phaser.GameObjects.Container,
    x: number,
    y: number,
    value: string,
    size: PixelTextSize,
    color: number,
    options: { family?: "ui" | "display"; bold?: boolean } = {},
  ): Phaser.GameObjects.Text {
    const text = this.add
      .text(x, y, value, pixelTextStyle(size, hex(color), options))
      .setOrigin(0.5, 0);
    room.add(text);
    return text;
  }

  private smallButton(
    x: number,
    y: number,
    w: number,
    h: number,
    text: string,
    enabled: boolean,
    onClick: () => void,
    primary = false,
  ): void {
    const g = this.add.graphics();
    if (primary) {
      bevelRect(g, x, y, w, h, {
        fill: NAVY,
        light: VGA.blue,
        dark: INK,
        thickness: 2,
      });
    } else {
      bevelRect(g, x, y, w, h, {
        fill: enabled ? CHROME : METAL,
        light: enabled ? CHROME_LIGHT : VGA.gray,
        dark: enabled ? CHROME_DARK : INK,
        thickness: 2,
      });
    }
    this.root?.add(g);

    const textSize: PixelTextSize = h >= 40 ? 16 : 12;
    this.label(
      x + w / 2,
      y + h / 2,
      text,
      textSize,
      primary ? VGA.white : enabled ? INK : SILVER_LIGHT,
      { bold: true },
    ).setOrigin(0.5);

    if (!enabled) return;
    const hit = this.add
      .rectangle(x + w / 2, y + h / 2, w, h, 0xffffff, 0.001)
      .setInteractive({ useHandCursor: true });
    hit.on("pointerdown", onClick);
    this.root?.add(hit);
  }
}
