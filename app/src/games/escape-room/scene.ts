/*
 * Phaser view for Escape Room: the locked room with its furniture, the
 * inventory / clue bar and the keypad + notes dialogs. All rules live in
 * logic.ts and session.ts; the shell owns the HUD chips, pad and overlays.
 */
import Phaser from "phaser";
import { h } from "../../app/dom";
import { tokenColor, tokenValue } from "../../assets/tokens";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import {
  CARRIER_ICON,
  ITEM_ICON,
  ITEM_IDS,
  ITEM_LABEL,
  MAX_ROUNDS,
  OBJECT_LABEL,
  formatTime,
  type ItemId,
  type RoomObjectId,
} from "./logic";
import { EscapeRoomSession, type CheatKey, type EscapeFeedback } from "./session";

const FONT = "Segoe UI, system-ui, -apple-system, sans-serif";

const BACKGROUND = tokenColor("color-bg", "dark") ?? 0x0b1120;
const PANEL = tokenColor("color-surface", "dark") ?? 0x111a2e;
const PANEL_ALT = tokenColor("color-surface-muted", "dark") ?? 0x16213a;
const BORDER = tokenColor("color-border", "dark") ?? 0x243149;
const ACCENT = tokenColor("color-primary", "dark") ?? 0x818cf8;
const WARNING = tokenColor("color-warning", "dark") ?? 0xfbbf24;

const TEXT_CSS = tokenValue("color-text", "dark") || "#e2e8f0";
const MUTED_CSS = tokenValue("color-text-muted", "dark") || "#94a3b8";
const ACCENT_CSS = tokenValue("color-primary", "dark") || "#818cf8";

const WALL_TOP = 0x1e293b;
const WALL_BOTTOM = 0x0c1220;
const FLOOR_TOP = 0x1a2332;
const FLOOR_BOTTOM = 0x0a0f16;
const WOOD = 0x4a3a2a;
const WOOD_LIGHT = 0x5c4a3a;
const WOOD_DARK = 0x2d2218;
const METAL = 0x2d3748;
const METAL_LIGHT = 0x4a5568;
const GOLD = 0xd97706;
const GOLD_LIGHT = 0xfcd34d;
const PAPER = 0xe5e7eb;
const UV = 0xa855f7;

const ROOM_WIDTH = 720;
const ROOM_HEIGHT = 440;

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
    this.cameras.main.setBackgroundColor(BACKGROUND);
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
    return Math.min(112, Math.max(84, this.scale.height * 0.2));
  }

  private roomScale(): number {
    const availableHeight = Math.max(120, this.scale.height - this.barHeight() - 24);
    return Math.min((this.scale.width - 16) / ROOM_WIDTH, availableHeight / ROOM_HEIGHT);
  }

  /* ------------------------------ ready card ----------------------------- */

  private buildReady(): void {
    const width = this.scale.width;
    const height = this.scale.height;
    const cardW = Math.min(560, width - 24);
    const cardH = Math.min(390, height - 24);
    const x = (width - cardW) / 2;
    const y = (height - cardH) / 2;

    const g = this.add.graphics();
    g.fillStyle(PANEL, 1);
    g.fillRoundedRect(x, y, cardW, cardH, 16);
    g.lineStyle(1, BORDER, 1);
    g.strokeRoundedRect(x, y, cardW, cardH, 16);
    g.fillStyle(ACCENT, 0.14);
    g.fillRoundedRect(x, y, cardW, 70, { tl: 16, tr: 16, bl: 0, br: 0 });
    this.root?.add(g);

    this.label(x + cardW / 2, y + 16, "ESCAPE ROOM", 26, TEXT_CSS, { fontStyle: "bold" }).setOrigin(0.5, 0);
    this.label(x + cardW / 2, y + 46, "Kumpulkan petunjuk, buka pintu.", 11, MUTED_CSS).setOrigin(0.5, 0);

    const midY = y + 96;
    this.smallButton(x + 24, midY, 40, 40, "−", true, () => this.stepReady(-1));
    this.smallButton(x + cardW - 64, midY, 40, 40, "+", true, () => this.stepReady(1));
    this.label(x + cardW / 2, midY + 2, `Level ${this.session.levelIndex}`, 18, TEXT_CSS, {
      fontStyle: "bold",
    }).setOrigin(0.5, 0);
    this.label(x + cardW / 2, midY + 28, this.session.level.name, 11, MUTED_CSS).setOrigin(0.5, 0);

    const jumpY = midY + 64;
    const jumps = [1, 10, 25, 50, 75, 100];
    const jumpW = Math.min(48, (cardW - 48 - (jumps.length - 1) * 8) / jumps.length);
    let jumpX = x + (cardW - (jumps.length * jumpW + (jumps.length - 1) * 8)) / 2;
    for (const jump of jumps) {
      const unlocked = jump <= this.session.unlocked;
      this.smallButton(jumpX, jumpY, jumpW, 32, String(jump), unlocked, () => this.selectReady(jump));
      jumpX += jumpW + 8;
    }

    this.label(
      x + cardW / 2,
      jumpY + 46,
      `Terbuka sampai ${this.session.unlocked} · Terbaik ${this.session.bestTurns > 0 ? `${this.session.bestTurns} giliran` : "—"}`,
      10,
      MUTED_CSS,
    ).setOrigin(0.5, 0);

    this.smallButton(x + 24, y + cardH - 62, cardW - 48, 46, "Mulai", true, () => this.startLevel(), true);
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
    const x = (width - ROOM_WIDTH * scale) / 2;
    const y = 8 + (availableHeight - ROOM_HEIGHT * scale) / 2;

    const room = this.add.container(x, y).setScale(scale);
    this.root?.add(room);
    this.drawRoom(room);

    this.caption = this.label(x + 8, y + 8, this.captionText(), 9, MUTED_CSS).setOrigin(0, 0);
  }

  private captionText(): string {
    const armed = this.armedItem ? ` · item: ${ITEM_LABEL[this.armedItem]}` : "";
    return `▸ ${OBJECT_LABEL[this.selected]}${armed}`;
  }

  private updateCaption(): void {
    this.caption?.setText(this.captionText());
  }

  private drawRoom(room: Phaser.GameObjects.Container): void {
    const g = this.add.graphics();
    g.fillGradientStyle(WALL_TOP, WALL_TOP, WALL_BOTTOM, WALL_BOTTOM, 1);
    g.fillRect(0, 0, ROOM_WIDTH, 340);
    for (let i = 0; i < 8; i += 1) {
      g.lineStyle(1, 0x1a2332, 0.35);
      g.lineBetween(0, i * 55 + 30, ROOM_WIDTH, i * 55 + 30);
    }
    g.fillGradientStyle(FLOOR_TOP, FLOOR_TOP, FLOOR_BOTTOM, FLOOR_BOTTOM, 1);
    g.fillRect(0, 340, ROOM_WIDTH, 100);
    for (let i = 0; i < 12; i += 1) {
      g.lineStyle(1, 0x0f1520, 0.5);
      g.lineBetween(i * 60, 340, i * 60 - 20, 440);
    }
    g.lineStyle(2, 0x2a3140, 1);
    g.lineBetween(0, 340, ROOM_WIDTH, 340);
    room.add(g);

    this.drawDoor(room);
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

    this.highlight = this.add.graphics();
    room.add(this.highlight);
    this.redrawHighlight();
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
    color = MUTED_CSS,
  ): void {
    const label = this.add
      .text(x, y, text, { fontFamily: FONT, fontSize: "10px", color })
      .setOrigin(0.5, 0);
    room.add(label);
  }

  private clueDot(room: Phaser.GameObjects.Container, x: number, y: number): void {
    const g = this.add.graphics();
    g.fillStyle(ACCENT, 0.22);
    g.fillCircle(x, y, 8);
    g.fillStyle(ACCENT, 1);
    g.fillCircle(x, y, 4);
    room.add(g);
  }

  private lockIcon(g: Phaser.GameObjects.Graphics, x: number, y: number): void {
    g.lineStyle(1.5, 0x8b93a7, 1);
    g.strokeRoundedRect(x, y, 12, 9, 2);
    g.beginPath();
    g.arc(x + 6, y, 3.5, Math.PI, 0, false);
    g.strokePath();
  }

  private drawDoor(room: Phaser.GameObjects.Container): void {
    const g = this.objectGraphics(room);
    g.fillStyle(0x251a12, 1);
    g.fillRoundedRect(600, 80, 110, 280, 4);
    g.fillStyle(WOOD, 1);
    g.fillRoundedRect(604, 84, 102, 272, 3);
    g.fillStyle(0x1f2937, 1);
    g.fillRoundedRect(612, 92, 86, 100, 4);
    g.lineStyle(1, 0x0a0f16, 1);
    g.strokeRoundedRect(612, 92, 86, 100, 4);
    g.fillStyle(0x111827, 1);
    g.fillRoundedRect(612, 210, 86, 100, 4);
    g.lineStyle(1, 0x0a0f16, 1);
    g.strokeRoundedRect(612, 210, 86, 100, 4);
    g.fillStyle(GOLD_LIGHT, 0.95);
    g.fillCircle(685, 220, 7);
    g.fillStyle(0x92400e, 1);
    g.fillCircle(685, 220, 3);
    g.fillStyle(0x0a0f16, 1);
    g.fillRoundedRect(616, 110, 50, 28, 3);
    g.lineStyle(1, ACCENT, 1);
    g.strokeRoundedRect(616, 110, 50, 28, 3);
    if (this.session.isWin) {
      g.fillStyle(ACCENT, 0.18);
      g.fillRoundedRect(612, 92, 86, 246, 4);
      g.lineStyle(2, ACCENT, 0.8);
      g.strokeRoundedRect(612, 92, 86, 246, 4);
    }
    const dots = this.add
      .text(641, 124, "• • • •", { fontFamily: FONT, fontSize: "9px", color: ACCENT_CSS })
      .setOrigin(0.5);
    room.add(dots);
    this.objectLabel(room, 655, 366, "pintu");
    this.objectHit(room, "door", { x: 600, y: 80, w: 110, h: 280 });
  }

  private drawPainting(room: Phaser.GameObjects.Container): void {
    const g = this.objectGraphics(room);
    g.fillStyle(0xb45309, 1);
    g.fillRoundedRect(58, 58, 140, 98, 4);
    g.fillStyle(GOLD_LIGHT, 1);
    g.fillRect(61, 61, 134, 92);
    g.fillStyle(0x1a202c, 1);
    g.fillRect(64, 64, 128, 86);
    g.fillStyle(0x2d3748, 1);
    g.fillRect(66, 66, 124, 82);
    g.fillStyle(0x4a5568, 1);
    g.fillRect(66, 66, 124, 40);
    g.fillStyle(0x374151, 1);
    g.fillTriangle(66, 106, 100, 75, 130, 95);
    g.fillTriangle(110, 106, 150, 70, 190, 100);
    g.fillStyle(GOLD_LIGHT, 0.9);
    g.fillCircle(165, 82, 8);
    g.fillStyle(0x1e3a5f, 1);
    g.fillRect(66, 120, 124, 28);
    g.lineStyle(1, 0x60a5fa, 0.4);
    g.lineBetween(70, 126, 186, 126);
    g.lineBetween(70, 134, 186, 134);
    if (this.session.orderKnown && this.session.level.orderLoc === "painting") {
      g.fillStyle(ACCENT, 0.22);
      g.fillRoundedRect(75, 82, 106, 20, 4);
      const icons = this.add
        .text(128, 92, this.session.level.order.map((carrier) => CARRIER_ICON[carrier]).join(" "), {
          fontFamily: FONT,
          fontSize: "12px",
          color: ACCENT_CSS,
        })
        .setOrigin(0.5);
      room.add(icons);
    }
    this.objectLabel(room, 128, 160, "lukisan");
    this.objectHit(room, "painting", { x: 58, y: 58, w: 140, h: 98 });
  }

  private drawPoster(room: Phaser.GameObjects.Container): void {
    const g = this.objectGraphics(room);
    g.fillStyle(PAPER, 1);
    g.fillRoundedRect(210, 60, 80, 110, 3);
    g.fillStyle(0xf3f4f6, 0.5);
    g.fillRoundedRect(210, 60, 80, 110, 3);
    g.fillStyle(0xfbbf24, 0.6);
    g.fillRect(220, 55, 20, 8);
    g.fillRect(258, 55, 20, 8);
    if (this.session.posterRevealed) {
      g.lineStyle(2, UV, 0.9);
      g.lineBetween(222, 85, 278, 85);
      g.lineBetween(222, 100, 264, 100);
      g.lineBetween(222, 115, 272, 115);
      const digit = this.add
        .text(250, 144, String(this.session.level.clues.poster?.digit ?? ""), {
          fontFamily: FONT,
          fontSize: "20px",
          fontStyle: "bold",
          color: "#c084fc",
        })
        .setOrigin(0.5);
      room.add(digit);
    } else {
      g.fillStyle(0xd1d5db, 1);
      g.fillRect(218, 75, 64, 3);
      g.fillRect(218, 90, 50, 3);
      g.fillRect(218, 105, 58, 3);
      this.lockIcon(g, 242, 112);
    }
    if (this.session.known.poster) this.clueDot(room, 284, 68);
    this.objectLabel(room, 250, 174, "poster");
    this.objectHit(room, "poster", { x: 210, y: 60, w: 80, h: 110 });
  }

  private drawClock(room: Phaser.GameObjects.Container): void {
    const g = this.objectGraphics(room);
    g.fillStyle(WOOD, 1);
    g.fillCircle(332, 112, 44);
    g.fillStyle(0x1a202c, 1);
    g.fillCircle(332, 112, 40);
    g.lineStyle(3, GOLD, 1);
    g.strokeCircle(332, 112, 40);
    g.fillStyle(0xf5f5f4, 1);
    g.fillCircle(332, 112, 36);
    for (let i = 0; i < 12; i += 1) {
      const angle = ((i * 30 - 90) * Math.PI) / 180;
      g.lineStyle(i % 3 === 0 ? 2 : 1, 0x1a202c, 0.8);
      g.lineBetween(
        332 + Math.cos(angle) * 30,
        112 + Math.sin(angle) * 30,
        332 + Math.cos(angle) * 34,
        112 + Math.sin(angle) * 34,
      );
    }
    const digit = this.session.known.clock ? (this.session.level.clues.clock?.digit ?? 0) : 0;
    const hourAngle = ((digit * 30 - 90) * Math.PI) / 180;
    const minuteAngle = (((digit ? digit * 30 + 180 : 90) - 90) * Math.PI) / 180;
    g.lineStyle(3, 0x1a202c, 1);
    g.lineBetween(332, 112, 332 + Math.cos(hourAngle) * 24, 112 + Math.sin(hourAngle) * 24);
    g.lineStyle(2, 0xdc2626, 1);
    g.lineBetween(332, 112, 332 + Math.cos(minuteAngle) * 28, 112 + Math.sin(minuteAngle) * 28);
    g.fillStyle(0x1a202c, 1);
    g.fillCircle(332, 112, 4);
    g.fillStyle(GOLD_LIGHT, 1);
    g.fillCircle(332, 112, 2);
    if (digit) {
      g.fillStyle(0x0a0f16, 1);
      g.fillRoundedRect(320, 132, 24, 14, 2);
      const text = this.add
        .text(332, 139, String(digit), { fontFamily: "monospace", fontSize: "10px", color: "#5eead4" })
        .setOrigin(0.5);
      room.add(text);
      this.clueDot(room, 360, 84);
    }
    this.objectLabel(room, 332, 172, "jam");
    this.objectHit(room, "clock", { x: 288, y: 68, w: 88, h: 88 });
  }

  private drawBooks(room: Phaser.GameObjects.Container): void {
    const g = this.objectGraphics(room);
    g.fillStyle(WOOD_DARK, 1);
    g.fillRoundedRect(424, 58, 188, 118, 4);
    g.fillStyle(WOOD, 1);
    g.fillRoundedRect(428, 62, 180, 110, 2);
    g.fillStyle(0x2d2218, 1);
    g.fillRect(428, 95, 180, 4);
    g.fillRect(428, 130, 180, 4);
    const digit = this.session.known.books ? (this.session.level.clues.books?.digit ?? 0) : 0;
    const colors = [
      0x2563eb, 0x16a34a, 0x9333ea, 0xea580c, 0x0891b2, 0x4f46e5,
      0xdb2777, 0xca8a04, 0x059669, 0x7c3aed, 0xbe123c,
    ];
    for (let i = 0; i < 11; i += 1) {
      const bw = 10 + (i % 3) * 2;
      const bh = 26 + (i % 4) * 2;
      const bx = 432 + i * (bw + 2);
      const by = 95 - bh;
      g.fillStyle(i < digit ? 0xdc2626 : (colors[i % colors.length] ?? 0x2563eb), 1);
      g.fillRect(bx, by, bw, bh);
      g.lineStyle(0.5, 0x0a0f16, 0.8);
      g.strokeRect(bx, by, bw, bh);
    }
    let bx = 434;
    for (let i = 0; i < 7; i += 1) {
      const bw = 12 + (i % 2) * 3;
      g.fillStyle(colors[(i + 5) % colors.length] ?? 0x2563eb, 1);
      g.fillRect(bx, 102, bw, 28);
      g.lineStyle(0.5, 0x0a0f16, 0.8);
      g.strokeRect(bx, 102, bw, 28);
      bx += bw + 3;
    }
    g.fillStyle(0x92400e, 1);
    g.fillCircle(445, 158, 8);
    g.fillStyle(0x1e40af, 1);
    g.fillRect(470, 148, 20, 18);
    if (digit) this.clueDot(room, 606, 64);
    this.objectLabel(room, 518, 190, "rak buku");
    this.objectHit(room, "books", { x: 424, y: 58, w: 188, h: 118 });
  }

  private drawVent(room: Phaser.GameObjects.Container): void {
    const g = this.objectGraphics(room);
    const open = this.session.open.vent;
    g.fillStyle(METAL, 1);
    g.fillRoundedRect(58, 190, 100, 66, 4);
    g.lineStyle(1.5, 0x1a202c, 1);
    g.strokeRoundedRect(58, 190, 100, 66, 4);
    g.fillStyle(open ? 0x0a0f16 : 0x1a202c, 1);
    g.fillRect(64, 196, 88, 54);
    for (let i = 0; i < 5; i += 1) {
      const sy = 200 + i * 10;
      const offset = open ? 4 : 0;
      g.fillStyle(open ? 0x2d3748 : METAL_LIGHT, open ? 0.55 : 1);
      g.fillRect(68 + offset, sy, 80, 3);
      g.fillStyle(0x1a202c, 0.8);
      g.fillRect(68 + offset, sy + 3, 80, 2);
    }
    g.fillStyle(0x718096, 1);
    for (const [sx, sy] of [
      [66, 198],
      [150, 198],
      [66, 248],
      [150, 248],
    ] as const) {
      g.fillCircle(sx, sy, 2);
    }
    if (!open) this.lockIcon(g, 146, 184);
    if (this.session.known.vent) this.clueDot(room, 152, 200);
    this.objectLabel(room, 108, 272, "ventilasi");
    this.objectHit(room, "vent", { x: 58, y: 190, w: 100, h: 66 });
  }

  private drawDesk(room: Phaser.GameObjects.Container): void {
    const g = this.objectGraphics(room);
    const open = this.session.open.desk;
    g.fillStyle(0x0a0f16, 0.5);
    g.fillEllipse(245, 385, 200, 24);
    g.fillStyle(WOOD_DARK, 1);
    g.fillRect(160, 285, 10, 95);
    g.fillRect(320, 285, 10, 95);
    g.fillRect(168, 340, 154, 6);
    g.fillStyle(WOOD, 1);
    g.fillRoundedRect(150, 272, 190, 16, 3);
    g.fillStyle(WOOD_LIGHT, 0.4);
    g.fillRect(150, 272, 190, 3);
    g.fillStyle(0x4a5568, 1);
    g.fillRect(296, 250, 4, 22);
    g.fillStyle(0x1a202c, 1);
    g.fillTriangle(285, 240, 315, 240, 305, 250);
    g.fillStyle(0xfbbf24, 0.12);
    g.fillCircle(300, 264, 26);
    g.fillStyle(PAPER, 1);
    g.fillRect(175, 260, 30, 12);
    g.lineStyle(1, 0x9ca3af, 1);
    g.lineBetween(178, 263, 202, 263);
    g.lineBetween(178, 266, 196, 266);
    g.fillStyle(0xdc2626, 1);
    g.fillCircle(230, 266, 5);
    if (open) {
      g.fillStyle(0x0a0f16, 1);
      g.fillRoundedRect(190, 230, 110, 42, 4);
      g.fillStyle(0x1a202c, 1);
      g.fillRect(195, 235, 100, 32);
      g.fillStyle(GOLD_LIGHT, 1);
      g.fillCircle(245, 251, 6);
    } else {
      g.fillStyle(METAL, 1);
      g.fillRoundedRect(190, 230, 110, 42, 4);
      g.lineStyle(2, 0x1a202c, 1);
      g.strokeRoundedRect(190, 230, 110, 42, 4);
      g.fillStyle(WOOD, 1);
      g.fillRoundedRect(195, 235, 100, 32, 2);
      g.fillStyle(GOLD_LIGHT, 1);
      g.fillCircle(245, 251, 5);
      this.lockIcon(g, 280, 240);
    }
    if (this.session.known.desk) this.clueDot(room, 294, 236);
    this.objectLabel(room, 245, 398, "meja & laci");
    this.objectHit(room, "desk", { x: 150, y: 230, w: 190, h: 168 });
  }

  private drawSafe(room: Phaser.GameObjects.Container): void {
    const g = this.objectGraphics(room);
    const open = this.session.open.safe;
    g.fillStyle(0x0a0f16, 0.5);
    g.fillEllipse(510, 378, 96, 16);
    g.fillStyle(METAL, 1);
    g.fillRoundedRect(462, 286, 96, 86, 6);
    g.lineStyle(2, 0x0a0f16, 1);
    g.strokeRoundedRect(462, 286, 96, 86, 6);
    g.fillStyle(METAL_LIGHT, 0.4);
    g.fillRect(462, 286, 96, 4);
    if (open) {
      g.fillStyle(0x111827, 1);
      g.fillRect(474, 298, 72, 62);
      g.fillStyle(METAL_LIGHT, 1);
      g.fillRect(480, 310, 60, 4);
      g.fillStyle(GOLD_LIGHT, 1);
      g.fillCircle(510, 330, 8);
    } else {
      g.fillStyle(0x1f2937, 1);
      g.fillRoundedRect(470, 294, 80, 70, 3);
      g.lineStyle(1.5, 0x0a0f16, 1);
      g.strokeRoundedRect(470, 294, 80, 70, 3);
      g.fillStyle(0x1a202c, 1);
      g.fillCircle(510, 325, 16);
      g.lineStyle(2, METAL_LIGHT, 1);
      g.strokeCircle(510, 325, 16);
      g.fillStyle(0x2d3748, 1);
      g.fillCircle(510, 325, 12);
      for (let i = 0; i < 12; i += 1) {
        const angle = ((i * 30 - 90) * Math.PI) / 180;
        g.lineStyle(1, 0x718096, 1);
        g.lineBetween(
          510 + Math.cos(angle) * 10,
          325 + Math.sin(angle) * 10,
          510 + Math.cos(angle) * 14,
          325 + Math.sin(angle) * 14,
        );
      }
      g.lineStyle(2, 0xdc2626, 1);
      g.lineBetween(510, 325, 510, 315);
      g.fillStyle(GOLD_LIGHT, 1);
      g.fillRoundedRect(480, 352, 60, 8, 4);
      this.lockIcon(g, 540, 280);
    }
    g.fillStyle(0x718096, 1);
    for (const [rx, ry] of [
      [468, 292],
      [552, 292],
      [468, 366],
      [552, 366],
    ] as const) {
      g.fillCircle(rx, ry, 2);
    }
    if (this.session.known.safe) this.clueDot(room, 554, 298);
    this.objectLabel(room, 510, 386, "brankas");
    this.objectHit(room, "safe", { x: 462, y: 286, w: 96, h: 100 });
  }

  private drawBlooms(room: Phaser.GameObjects.Container): void {
    const g = this.objectGraphics(room);
    const digit = this.session.known.blooms ? (this.session.level.clues.blooms?.digit ?? 0) : 0;
    g.fillStyle(0x0a0f16, 0.4);
    g.fillEllipse(560, 385, 70, 12);
    g.fillStyle(0x92400e, 1);
    g.beginPath();
    g.moveTo(530, 330);
    g.lineTo(535, 380);
    g.lineTo(585, 380);
    g.lineTo(590, 330);
    g.closePath();
    g.fillPath();
    g.fillStyle(0x78350f, 1);
    g.fillRect(525, 324, 70, 10);
    g.fillStyle(0x2d1810, 1);
    g.fillEllipse(560, 328, 56, 8);
    g.lineStyle(4, 0x166534, 1);
    g.beginPath();
    g.moveTo(560, 326);
    g.lineTo(538, 255);
    g.strokePath();
    g.lineStyle(4, 0x15803d, 1);
    g.beginPath();
    g.moveTo(560, 326);
    g.lineTo(565, 240);
    g.strokePath();
    g.lineStyle(4, 0x166534, 1);
    g.beginPath();
    g.moveTo(560, 326);
    g.lineTo(590, 252);
    g.strokePath();
    g.fillStyle(0x15803d, 1);
    g.fillEllipse(540, 260, 20, 10);
    g.fillStyle(0x166534, 1);
    g.fillEllipse(566, 245, 18, 10);
    g.fillStyle(0x15803d, 1);
    g.fillEllipse(588, 258, 20, 10);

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
    const petalColors = [0xf472b6, 0xec4899, 0xdb2777, 0xf9a8d4];
    bloomPositions.forEach(([fx, fy], index) => {
      if (index < digit) {
        const color = petalColors[index % petalColors.length] ?? 0xec4899;
        for (let petal = 0; petal < 5; petal += 1) {
          const angle = (petal * 72 * Math.PI) / 180;
          g.fillStyle(color, 0.9);
          g.fillCircle(fx + Math.cos(angle) * 5, fy + Math.sin(angle) * 5, 4);
        }
        g.fillStyle(0xfbbf24, 1);
        g.fillCircle(fx, fy, 3);
      } else {
        g.fillStyle(0x2d3748, 1);
        g.fillCircle(fx, fy, 3.5);
      }
    });
    if (digit) this.clueDot(room, 602, 232);
    this.objectLabel(room, 560, 398, "tanaman");
    this.objectHit(room, "blooms", { x: 520, y: 220, w: 80, h: 178 });
  }

  private drawSofa(room: Phaser.GameObjects.Container): void {
    const g = this.objectGraphics(room);
    g.fillStyle(0x0a0f16, 0.5);
    g.fillEllipse(115, 382, 160, 20);
    g.fillStyle(0x1f2937, 1);
    g.fillRoundedRect(34, 336, 160, 40, 10);
    g.fillStyle(0x374151, 1);
    g.fillRoundedRect(34, 308, 160, 32, 10);
    g.fillStyle(0x4b5563, 0.4);
    g.fillRect(36, 310, 156, 4);
    g.fillStyle(0x374151, 1);
    g.fillRoundedRect(28, 315, 20, 55, 8);
    g.fillRoundedRect(180, 315, 20, 55, 8);
    g.fillStyle(0x4a5568, 1);
    g.fillRoundedRect(44, 340, 65, 22, 8);
    g.fillRoundedRect(119, 340, 65, 22, 8);
    g.fillStyle(0x7c3aed, 0.9);
    g.fillRoundedRect(50, 318, 22, 16, 4);
    g.fillStyle(0x0891b2, 0.9);
    g.fillRoundedRect(156, 318, 22, 16, 4);
    g.fillStyle(0x1a202c, 1);
    g.fillRect(48, 372, 6, 10);
    g.fillRect(174, 372, 6, 10);
    if (this.session.looted.sofa) {
      g.fillStyle(0x6b7280, 1);
      g.fillRoundedRect(44, 336, 65, 20, 8);
      const check = this.add
        .text(115, 352, "✓", { fontFamily: FONT, fontSize: "10px", color: MUTED_CSS })
        .setOrigin(0.5);
      room.add(check);
    }
    this.objectLabel(room, 115, 396, "sofa");
    this.objectHit(room, "sofa", { x: 28, y: 308, w: 172, h: 74 });
  }

  private drawRug(room: Phaser.GameObjects.Container): void {
    const g = this.objectGraphics(room);
    if (this.session.looted.rug) {
      g.fillStyle(0x1f2937, 1);
      g.fillEllipse(380, 410, 140, 30);
      g.lineStyle(1, 0x374151, 1);
      g.strokeEllipse(380, 408, 130, 24);
      g.fillStyle(WOOD, 1);
      g.fillRoundedRect(315, 405, 130, 10, 5);
      for (let i = 0; i < 5; i += 1) {
        g.lineStyle(1, 0xdc2626, 0.5);
        g.lineBetween(330 + i * 25, 408, 330 + i * 25, 412);
      }
    } else {
      g.fillStyle(0x1f2937, 1);
      g.fillEllipse(320, 405, 240, 44);
      g.lineStyle(2, 0x111827, 1);
      g.strokeEllipse(320, 405, 240, 44);
      g.lineStyle(1, 0x4b5563, 1);
      g.strokeEllipse(320, 405, 210, 36);
      g.lineStyle(1, 0x6b7280, 0.5);
      g.strokeEllipse(320, 405, 170, 28);
      for (let i = 0; i < 8; i += 1) {
        const angle = (i * 45 * Math.PI) / 180;
        g.lineStyle(1.5, 0xdc2626, 0.6);
        g.lineBetween(
          320 + Math.cos(angle) * 40,
          405 + Math.sin(angle) * 8,
          320 + Math.cos(angle) * 70,
          405 + Math.sin(angle) * 14,
        );
      }
      g.fillStyle(0xdc2626, 0.7);
      g.fillCircle(320, 405, 8);
      g.fillStyle(0xfbbf24, 0.8);
      g.fillCircle(320, 405, 4);
    }
    this.objectLabel(room, 320, 428, "karpet");
    this.objectHit(room, "rug", { x: 200, y: 383, w: 240, h: 54 });
  }

  private drawBin(room: Phaser.GameObjects.Container): void {
    const g = this.objectGraphics(room);
    g.fillStyle(0x0a0f16, 0.4);
    g.fillEllipse(418, 395, 44, 10);
    if (this.session.looted.bin) {
      g.fillStyle(METAL, 1);
      g.beginPath();
      g.moveTo(398, 350);
      g.lineTo(412, 392);
      g.lineTo(440, 384);
      g.lineTo(426, 342);
      g.closePath();
      g.fillPath();
      g.fillStyle(0x1a202c, 1);
      g.fillEllipse(412, 346, 40, 10);
      g.fillStyle(PAPER, 1);
      g.fillRect(440, 378, 15, 10);
      g.fillStyle(0xdc2626, 0.7);
      g.fillCircle(452, 388, 4);
    } else {
      g.fillStyle(METAL, 1);
      g.beginPath();
      g.moveTo(398, 340);
      g.lineTo(404, 386);
      g.lineTo(432, 386);
      g.lineTo(438, 340);
      g.closePath();
      g.fillPath();
      g.fillStyle(0x1a202c, 1);
      g.fillEllipse(418, 340, 40, 10);
      g.fillStyle(0x0a0f16, 1);
      g.fillEllipse(418, 342, 32, 6);
      g.fillStyle(METAL_LIGHT, 1);
      g.fillRect(395, 336, 46, 4);
      for (let i = 0; i < 6; i += 1) {
        g.lineStyle(1, 0x111827, 0.4);
        g.lineBetween(402 + i * 6, 342, 404 + i * 6, 384);
      }
    }
    this.objectLabel(room, 418, 404, "sampah");
    this.objectHit(room, "bin", { x: 395, y: 336, w: 46, h: 62 });
  }

  private redrawHighlight(): void {
    const g = this.highlight;
    if (!g) return;
    g.clear();
    const bounds = this.bounds.get(this.selected);
    if (!bounds) return;
    g.lineStyle(8, ACCENT, 0.12);
    g.strokeRoundedRect(bounds.x - 6, bounds.y - 6, bounds.w + 12, bounds.h + 12, 12);
    g.lineStyle(2, ACCENT, 0.95);
    g.strokeRoundedRect(bounds.x - 3, bounds.y - 3, bounds.w + 6, bounds.h + 6, 9);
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
    const y = height - barH - 8;
    const w = width - 16;
    const g = this.add.graphics();
    g.fillStyle(0x0d1420, 0.97);
    g.fillRoundedRect(x, y, w, barH, 12);
    g.lineStyle(1, 0x2a3140, 1);
    g.strokeRoundedRect(x, y, w, barH, 12);
    this.root?.add(g);

    const pad = 12;
    const dotR = Math.max(4, Math.min(7, barH * 0.07));
    const dotStep = dotR * 2 + 6;
    const clueY = y + barH * 0.6;
    this.barLabel(x + pad, y + 8, "PETUNJUK");
    this.session.level.carriers.forEach((carrier, index) => {
      const cx = x + pad + 8 + index * dotStep;
      const known = Boolean(this.session.known[carrier]);
      g.fillStyle(known ? ACCENT : 0x161c28, 1);
      g.fillCircle(cx, clueY, dotR);
      g.lineStyle(1.5, known ? ACCENT : 0x2a3140, 1);
      g.strokeCircle(cx, clueY, dotR);
    });
    const orderX = x + pad + 8 + this.session.level.carriers.length * dotStep + 4;
    g.fillStyle(this.session.orderKnown ? WARNING : 0x161c28, 1);
    g.fillCircle(orderX, clueY, dotR);
    g.lineStyle(1.5, this.session.orderKnown ? WARNING : 0x2a3140, 1);
    g.strokeCircle(orderX, clueY, dotR);

    const slot = Math.max(26, Math.min(38, barH * 0.42));
    const gap = 6;
    const invX = x + pad + Math.max(150, this.session.level.carriers.length * dotStep + 54);
    this.barLabel(invX, y + 8, "INVENTARIS");
    ITEM_IDS.forEach((item, index) => {
      const sx = invX + index * (slot + gap);
      const sy = y + barH - slot - 12;
      const owned = this.session.items[item];
      const armed = this.armedItem === item;
      g.fillStyle(armed ? 0x1a2a35 : 0x161c28, 1);
      g.fillRoundedRect(sx, sy, slot, slot, 8);
      g.lineStyle(armed ? 2 : 1, armed ? ACCENT : 0x2a3140, 1);
      g.strokeRoundedRect(sx, sy, slot, slot, 8);
      const icon = this.add
        .text(sx + slot / 2, sy + slot / 2, owned ? ITEM_ICON[item] : "+", {
          fontFamily: FONT,
          fontSize: `${Math.round(slot * 0.5)}px`,
          color: owned ? TEXT_CSS : "#4a5568",
        })
        .setOrigin(0.5);
      this.root?.add(icon);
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
    const actionSize = Math.max(30, Math.min(38, barH * 0.4));
    const actions: { label: string; run: () => void }[] = [
      { label: "CAT", run: () => this.openNotes() },
      { label: "PAD", run: () => this.openKeypad() },
      { label: "AKHIR", run: () => this.endTurn() },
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
      .text(x, y, text, { fontFamily: FONT, fontSize: "9px", color: MUTED_CSS })
      .setLetterSpacing(1);
    this.root?.add(label);
  }

  private barButton(x: number, y: number, size: number, text: string, onClick: () => void): void {
    const g = this.add.graphics();
    g.fillStyle(0x161c28, 1);
    g.fillRoundedRect(x, y, size, size, 6);
    g.lineStyle(1, 0x2a3140, 1);
    g.strokeRoundedRect(x, y, size, size, 6);
    this.root?.add(g);
    const label = this.add
      .text(x + size / 2, y + size / 2, text, {
        fontFamily: FONT,
        fontSize: `${Math.max(7, Math.round(size * 0.22))}px`,
        color: TEXT_CSS,
      })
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
      span.style.cssText =
        "width:40px;height:48px;display:grid;place-items:center;border:1px solid #2a3140;border-radius:10px;font-size:22px;font-weight:700;font-variant-numeric:tabular-nums";
      displayRow.append(span);
      this.keypadDisplay.push(span);
    }
    const message = h("p", { text: "Masukkan 4 digit." });
    this.keypadMessage = message;
    const grid = h("div", {});
    grid.style.cssText = "display:grid;grid-template-columns:repeat(3,minmax(0,64px));gap:8px;justify-content:center;margin:8px 0";
    for (const key of ["1", "2", "3", "4", "5", "6", "7", "8", "9", "clr", "0", "ok"]) {
      const button = h("button", { class: "shell-button", type: "button" }, key === "clr" ? "C" : key === "ok" ? "OK" : key);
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

  private padPress(key: string): void {
    if (key === "clr") {
      this.padValue = "";
    } else if (key === "ok") {
      if (this.padValue.length !== 4) {
        if (this.keypadMessage) this.keypadMessage.textContent = "Butuh 4 digit.";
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
      if (this.keypadMessage) this.keypadMessage.textContent = feedback?.message ?? "Kode salah. Coba lagi.";
      this.build();
      return;
    } else if (this.padValue.length < 4) {
      this.padValue += key;
    }
    this.updatePadDisplay();
  }

  openNotes(): void {
    if (this.session.phase !== "play") return;
    const list = h("ul", {});
    list.style.cssText = "margin:0;padding-left:18px;line-height:1.8";
    for (const row of this.session.notes()) list.append(h("li", { text: row }));
    this.shell.showDialog("notes", { title: "Catatan", body: list });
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
    this.toastTimer = this.time.delayedCall(3200, () => {
      if (token !== this.toastToken) return;
      this.toastMessage = "";
      this.toastText?.destroy();
      this.toastText = null;
    });
  }

  private buildToast(): void {
    this.toastText?.destroy();
    this.toastText = null;
    if (!this.toastMessage || !this.root) return;
    const maxWidth = Math.min(560, this.scale.width - 40);
    this.toastText = this.add
      .text(this.scale.width / 2, 16, this.toastMessage, {
        fontFamily: FONT,
        fontSize: "11px",
        color: TEXT_CSS,
        align: "center",
        wordWrap: { width: maxWidth },
        backgroundColor: "#0d1420ee",
        padding: { x: 12, y: 6 },
      })
      .setOrigin(0.5, 0);
    this.root.add(this.toastText);
  }

  /* ---------------------------------- hud --------------------------------- */

  private updateHud(): void {
    const session = this.session;
    this.shell.setChip("level", String(session.levelIndex));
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
    size: number,
    color: string,
    style: Phaser.Types.GameObjects.Text.TextStyle = {},
  ): Phaser.GameObjects.Text {
    const text = this.add.text(x, y, value, {
      fontFamily: FONT,
      fontSize: `${size}px`,
      color,
      ...style,
    });
    this.root?.add(text);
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
    g.fillStyle(primary ? ACCENT : PANEL_ALT, enabled ? 1 : 0.35);
    g.fillRoundedRect(x, y, w, h, 8);
    g.lineStyle(1, primary ? ACCENT : BORDER, 1);
    g.strokeRoundedRect(x, y, w, h, 8);
    this.root?.add(g);
    this.label(x + w / 2, y + h / 2, text, Math.min(14, Math.max(9, h * 0.34)), enabled ? (primary ? "#ffffff" : TEXT_CSS) : MUTED_CSS, {
      fontStyle: "bold",
    }).setOrigin(0.5);
    if (!enabled) return;
    const hit = this.add
      .rectangle(x + w / 2, y + h / 2, w, h, 0xffffff, 0.001)
      .setInteractive({ useHandCursor: true });
    hit.on("pointerdown", onClick);
    this.root?.add(hit);
  }
}
