/*
 * Phaser view for Clash Royale. All rules and the battle simulation live in
 * logic.ts/session.ts; this file draws the arena, towers, troops, effects and
 * the card hand, and turns pointer, keyboard and touch-pad input into plays.
 */
import Phaser from "phaser";
import { h } from "../../app/dom";
import type { DialogAction, GameShell } from "../../shell/GameShell";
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
  type Tower,
  type Unit,
} from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { ClashSession, type ClashMatchResult, type ClashOnlineEnd } from "./session";

const HUD_INTERVAL_MS = 120;
const CARD_SLOTS = 5;
const HAND_MARGIN = 6;
const HAND_GAP = 6;

const COL = {
  bg: 0x0b1220,
  enemyHalf: 0x7f1d1d,
  playerHalf: 0x14532d,
  river: 0x38bdf8,
  bridge: 0x92400e,
  bridgePlank: 0xfbbf24,
  laneTint: 0xffffff,
  playerTower: 0x2563eb,
  enemyTower: 0xdc2626,
  kingDetail: 0xfbbf24,
  princessDetail: 0xe5e7eb,
  hpPlayer: 0x22c55e,
  hpEnemy: 0xf97316,
  handBg: 0x0f172a,
  cardBg: 0x1e293b,
  cardNext: 0x111827,
  cardSelected: 0x312e81,
  cardLine: 0x334155,
  cost: 0x7c3aed,
  costNext: 0x475569,
  white: 0xffffff,
  gold: 0xfbbf24,
  danger: 0xf87171,
  shadow: 0x000000,
} as const;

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

function hexColor(value: string): number {
  const clean = value.replace("#", "");
  const parsed = Number.parseInt(clean, 16);
  return Number.isFinite(parsed) ? parsed : 0xffffff;
}

export class ClashRoyaleScene extends Phaser.Scene {
  readonly session: ClashSession;

  private readonly shell: GameShell;
  private readonly hooks: ClashSceneHooks;

  private arenaG: Phaser.GameObjects.Graphics | null = null;
  private entityG: Phaser.GameObjects.Graphics | null = null;
  private fxG: Phaser.GameObjects.Graphics | null = null;
  private handG: Phaser.GameObjects.Graphics | null = null;
  private bannerText: Phaser.GameObjects.Text | null = null;
  private hintText: Phaser.GameObjects.Text | null = null;
  private cardTexts: Phaser.GameObjects.Text[] = [];
  private unitTexts: Phaser.GameObjects.Text[] = [];

  private projection: Projection = { s: 1, cx: 0, cy: 0, handTop: 0, handH: 0 };
  private padVisible = false;
  private hudAccumulator = 0;
  private clockMs = 0;
  private banner: { text: string; until: number; color: number } | null = null;
  private cursor = { x: W / 2, y: H * 0.72 };
  private cursorActive = false;
  private readonly keys = new Set<string>();

  private handFontSize = 0;
  private readonly cardLabels: string[] = [];
  private readonly cardColors: string[] = [];
  private readonly unitLabels: string[] = [];
  private readonly unitFonts: number[] = [];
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
    this.cameras.main.setBackgroundColor(COL.bg);
    this.arenaG = this.add.graphics();
    this.entityG = this.add.graphics();
    this.fxG = this.add.graphics();
    this.handG = this.add.graphics();

    const style = { fontFamily: "system-ui, sans-serif", fontStyle: "bold", color: "#e2e8f0" } as const;
    this.bannerText = this.add
      .text(0, 0, "", { ...style, fontSize: "26px" })
      .setOrigin(0.5, 0.5)
      .setAlpha(0);
    this.hintText = this.add
      .text(8, 0, "", { ...style, fontSize: "11px", color: "#cbd5e1" })
      .setOrigin(0, 1)
      .setAlpha(0);
    for (let i = 0; i < CARD_SLOTS; i += 1) {
      this.cardTexts.push(
        this.add.text(0, 0, "", { ...style, fontSize: "11px", align: "center" }).setOrigin(0.5, 0.5),
      );
      this.cardLabels.push("");
      this.cardColors.push("");
    }
    for (let i = 0; i < 56; i += 1) {
      this.unitTexts.push(
        this.add
          .text(0, 0, "", { fontFamily: "system-ui, sans-serif", fontStyle: "bold", fontSize: "10px", color: "#111827" })
          .setOrigin(0.5, 0.5)
          .setVisible(false),
      );
      this.unitLabels.push("");
      this.unitFonts.push(0);
    }

    this.padVisible = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
    this.shell.setPadsVisible(this.padVisible);
    this.layout();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.teardown());
    this.updateHud();
    this.showBanner(`Level ${this.session.levelIndex}: ${this.session.level.name}`, 1800, COL.gold);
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
    this.showBanner(`Level ${this.session.levelIndex}: ${this.session.level.name}`, 1600, COL.gold);
  }

  nextLevel(): void {
    if (this.session.onlineMode) return;
    this.closeDialogs();
    this.session.next();
    this.cursor = { x: W / 2, y: H * 0.72 };
    this.cursorActive = false;
    this.showBanner(`Level ${this.session.levelIndex}: ${this.session.level.name}`, 1600, COL.gold);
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
      this.showBanner("Invalid placement", 800, COL.danger);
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
      this.showBanner("Invalid placement", 800, COL.danger);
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
    this.handFontSize = 0;
  }

  private px(x: number): number {
    return this.projection.cx + (x - W / 2) * this.projection.s;
  }

  private py(y: number): number {
    return this.projection.cy + (y - H / 2) * this.projection.s;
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
    this.drawTexts();
  }

  private drawArena(): void {
    const g = this.arenaG;
    if (!g) return;
    g.clear();
    const p = this.projection;
    const x0 = this.px(0);
    const y0 = this.py(0);
    const x1 = this.px(W);
    const y1 = this.py(H);

    g.fillStyle(COL.playerHalf, 1);
    g.fillRect(x0, y0, x1 - x0, y1 - y0);
    g.fillStyle(COL.enemyHalf, 1);
    g.fillRect(x0, y0, x1 - x0, this.py(RIVER_Y) - y0);

    g.fillStyle(COL.laneTint, 0.04);
    g.fillRect(x0, y0, this.px(W * 0.5 - 46) - x0, y1 - y0);
    g.fillRect(this.px(W * 0.5 + 46), y0, x1 - this.px(W * 0.5 + 46), y1 - y0);

    g.fillStyle(COL.river, 1);
    g.fillRect(x0, this.py(RIVER_Y - 22), x1 - x0, 44 * p.s);

    for (const bx of BRIDGES) {
      g.fillStyle(COL.bridge, 1);
      g.fillRect(this.px(bx - BRIDGE_W / 2), this.py(RIVER_Y - 30), BRIDGE_W * p.s, 60 * p.s);
      g.fillStyle(COL.bridgePlank, 1);
      g.fillRect(
        this.px(bx - BRIDGE_W / 2 + 6),
        this.py(RIVER_Y - 24),
        (BRIDGE_W - 12) * p.s,
        48 * p.s,
      );
    }

    g.lineStyle(1, COL.white, 0.15);
    for (let x = 0; x < W; x += 16) {
      g.lineBetween(this.px(x), this.py(RIVER_Y), this.px(Math.min(W, x + 8)), this.py(RIVER_Y));
    }

    if (this.session.state.selected !== null) {
      g.fillStyle(0x60a5fa, 0.08);
      g.fillRect(x0, this.py(RIVER_Y), x1 - x0, y1 - this.py(RIVER_Y));
    }

    g.lineStyle(2, COL.white, 0.12);
    g.strokeRect(x0, y0, x1 - x0, y1 - y0);
  }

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

  private towerPath(g: Phaser.GameObjects.Graphics, x: number, y: number, r: number): void {
    g.beginPath();
    g.moveTo(x - r, y + r);
    g.lineTo(x - r, y - r * 0.3);
    g.lineTo(x - r * 0.5, y - r);
    g.lineTo(x + r * 0.5, y - r);
    g.lineTo(x + r, y - r * 0.3);
    g.lineTo(x + r, y + r);
    g.closePath();
  }

  private drawTower(g: Phaser.GameObjects.Graphics, tower: Tower): void {
    if (tower.dead) return;
    const p = this.projection;
    const x = this.px(tower.x);
    const y = this.py(tower.y);
    const r = tower.radius * p.s;

    g.fillStyle(COL.shadow, 0.3);
    g.fillEllipse(x, y + r * 0.6, r * 2.1, r * 0.7);

    this.towerPath(g, x, y, r);
    g.fillStyle(tower.side === "player" ? COL.playerTower : COL.enemyTower, 1);
    g.fillPath();
    this.towerPath(g, x, y, r);
    g.lineStyle(2, COL.white, 0.7);
    g.strokePath();

    g.fillStyle(tower.kind === "king" ? COL.kingDetail : COL.princessDetail, 1);
    g.fillRect(x - r * 0.45, y - r * 0.2, r * 0.9, r * 0.7);
    g.fillStyle(COL.shadow, 0.35);
    g.fillRect(x - r * 0.2, y - r * 0.05, r * 0.4, r * 0.4);

    if (tower.kind === "king" && !tower.active) {
      g.fillStyle(COL.shadow, 0.3);
      g.fillRect(x - r, y - r, r * 2, r * 2);
    }

    const w = 54 * p.s;
    const frac = clamp(tower.hp / Math.max(1, tower.maxHp), 0, 1);
    g.fillStyle(COL.shadow, 0.45);
    g.fillRect(x - w / 2, y - r - 18 * p.s, w, 7 * p.s);
    g.fillStyle(tower.side === "player" ? COL.hpPlayer : COL.hpEnemy, 1);
    g.fillRect(x - w / 2, y - r - 18 * p.s, w * frac, 7 * p.s);
    g.lineStyle(1, COL.white, 0.5);
    g.strokeRect(x - w / 2, y - r - 18 * p.s, w, 7 * p.s);
  }

  private drawUnit(g: Phaser.GameObjects.Graphics, unit: Unit): void {
    const p = this.projection;
    const x = this.px(unit.x);
    const y = this.py(unit.y);
    const r = unit.radius * p.s;
    g.fillStyle(COL.shadow, 0.3);
    g.fillEllipse(x, y + r * 0.5, r * 1.8, r * 0.7);
    g.fillStyle(hexColor(unit.color), 1);
    g.fillCircle(x, y, r);
    g.lineStyle(2, unit.side === "player" ? 0xbfdbfe : 0xfecaca, 1);
    g.strokeCircle(x, y, r);

    const w = 28 * p.s;
    const frac = clamp(unit.hp / Math.max(1, unit.maxHp), 0, 1);
    g.fillStyle(COL.shadow, 0.45);
    g.fillRect(x - w / 2, y - r - 10 * p.s, w, 4 * p.s);
    g.fillStyle(0x4ade80, 1);
    g.fillRect(x - w / 2, y - r - 10 * p.s, w * frac, 4 * p.s);
  }

  private drawBuilding(g: Phaser.GameObjects.Graphics, building: Building): void {
    const p = this.projection;
    const x = this.px(building.x);
    const y = this.py(building.y);
    const r = building.radius * p.s;
    g.fillStyle(COL.shadow, 0.3);
    g.fillEllipse(x, y + r * 0.5, r * 2, r * 0.6);
    g.fillStyle(hexColor(building.color), 1);
    g.fillRect(x - r, y - r, r * 2, r * 2);
    g.lineStyle(2, building.side === "player" ? 0xbfdbfe : 0xfecaca, 1);
    g.strokeRect(x - r, y - r, r * 2, r * 2);
    const w = 34 * p.s;
    const frac = clamp(building.hp / Math.max(1, building.maxHp), 0, 1);
    g.fillStyle(COL.shadow, 0.45);
    g.fillRect(x - w / 2, y - r - 10 * p.s, w, 4 * p.s);
    g.fillStyle(0x4ade80, 1);
    g.fillRect(x - w / 2, y - r - 10 * p.s, w * frac, 4 * p.s);
  }

  private drawEffects(): void {
    const g = this.fxG;
    if (!g) return;
    g.clear();
    const p = this.projection;
    for (const effect of this.session.state.effects) {
      const alpha = clamp(effect.life / 0.5, 0, 1);
      if (effect.type === "ring" || effect.type === "pulse") {
        g.lineStyle(3, hexColor(effect.color), alpha);
        g.strokeCircle(this.px(effect.x), this.py(effect.y), Math.max(2, effect.r * p.s));
      } else {
        g.fillStyle(hexColor(effect.color), alpha);
        g.fillCircle(this.px(effect.x), this.py(effect.y), 8 * p.s);
      }
    }
  }

  private drawCursor(g: Phaser.GameObjects.Graphics): void {
    const x = this.px(this.cursor.x);
    const y = this.py(this.cursor.y);
    const r = 14 * this.projection.s;
    g.lineStyle(2, COL.gold, 0.9);
    g.strokeCircle(x, y, r);
    g.lineBetween(x - r * 1.5, y, x - r * 0.5, y);
    g.lineBetween(x + r * 0.5, y, x + r * 1.5, y);
    g.lineBetween(x, y - r * 1.5, x, y - r * 0.5);
    g.lineBetween(x, y + r * 0.5, x, y + r * 1.5);
  }

  private drawHand(): void {
    const g = this.handG;
    if (!g) return;
    g.clear();
    const p = this.projection;
    const width = this.scale.width;
    g.fillStyle(COL.handBg, 1);
    g.fillRect(0, p.handTop, width, p.handH);

    const cardW = (width - HAND_MARGIN * 2 - HAND_GAP * 4) / CARD_SLOTS;
    const cardH = p.handH - 8;
    const top = p.handTop + 4;
    const st = this.session.state;
    const hand = this.session.localHand;
    const next = this.session.localNext;
    const elixir = this.session.localElixir;

    for (let i = 0; i < CARD_SLOTS; i += 1) {
      const isNext = i === 4;
      const id = isNext ? next : hand[i];
      const card = id ? cardById(id) : undefined;
      const x = HAND_MARGIN + i * (cardW + HAND_GAP);
      const selected = !isNext && st.selected === i;
      const affordable = card ? elixir >= card.cost : false;

      g.fillStyle(isNext ? COL.cardNext : selected ? COL.cardSelected : COL.cardBg, 1);
      g.fillRect(x, top, cardW, cardH);
      g.lineStyle(2, selected ? COL.cost : COL.cardLine, 1);
      g.strokeRect(x, top, cardW, cardH);

      if (!isNext && !affordable) {
        g.fillStyle(COL.shadow, 0.35);
        g.fillRect(x, top, cardW, cardH);
      }

      const badgeR = clamp(Math.min(cardW, cardH) * 0.16, 7, 12);
      g.fillStyle(isNext ? COL.costNext : COL.cost, 1);
      g.fillCircle(x + badgeR + 4, top + badgeR + 4, badgeR);

      if (selected) {
        g.fillStyle(COL.cost, 1);
        g.fillRect(x, top + cardH - 3, cardW, 3);
      }
    }
  }

  private drawTexts(): void {
    const p = this.projection;
    const width = this.scale.width;

    if (this.banner && this.clockMs < this.banner.until && this.bannerText) {
      const remaining = this.banner.until - this.clockMs;
      this.bannerText
        .setVisible(true)
        .setText(this.banner.text)
        .setColor(`#${this.banner.color.toString(16).padStart(6, "0")}`)
        .setFontSize(clamp(20 * p.s + 6, 11, 28))
        .setPosition(width / 2, this.py(H * 0.3))
        .setAlpha(clamp(remaining / 250, 0, 1));
    } else {
      this.bannerText?.setVisible(false);
    }

    if (this.hintText) {
      if (this.session.hintOn) {
        const label = this.hintLine();
        if (label !== this.hintLabel) {
          this.hintLabel = label;
          this.hintText.setText(label);
        }
        this.hintText.setVisible(true).setPosition(8, p.handTop - 6).setAlpha(1);
      } else {
        this.hintText.setVisible(false);
      }
    }

    const cardW = (width - HAND_MARGIN * 2 - HAND_GAP * 4) / CARD_SLOTS;
    const cardH = p.handH - 8;
    const fontSize = clamp(Math.min(cardW * 0.13, cardH * 0.16), 8, 13);
    if (fontSize !== this.handFontSize) {
      this.handFontSize = fontSize;
      for (const text of this.cardTexts) text.setFontSize(fontSize);
    }
    const st = this.session.state;
    const hand = this.session.localHand;
    const next = this.session.localNext;
    for (let i = 0; i < CARD_SLOTS; i += 1) {
      const node = this.cardTexts[i];
      if (!node) continue;
      const id = i === 4 ? next : hand[i];
      const card = id ? cardById(id) : undefined;
      const label = card
        ? `${card.name}\n${card.cost} \u00b7 ${i === 4 ? "next" : card.type}`
        : "\u2014";
      if (this.cardLabels[i] !== label) {
        this.cardLabels[i] = label;
        node.setText(label);
      }
      const color = i === 4 ? "#94a3b8" : st.selected === i ? "#f5f3ff" : "#e2e8f0";
      if (this.cardColors[i] !== color) {
        this.cardColors[i] = color;
        node.setColor(color);
      }
      node.setPosition(
        HAND_MARGIN + i * (cardW + HAND_GAP) + cardW / 2,
        p.handTop + 4 + cardH / 2 + 6,
      );
    }

    let slot = 0;
    for (const unit of st.units) {
      const node = this.unitTexts[slot];
      if (!node) break;
      const label =
        unit.card === "giant"
          ? "G"
          : unit.card === "archers"
            ? "A"
            : unit.card === "knight"
              ? "K"
              : unit.card === "spears"
                ? "S"
                : "B";
      if (this.unitLabels[slot] !== label) {
        this.unitLabels[slot] = label;
        node.setText(label);
      }
      const size = clamp(unit.radius * p.s * 0.9, 7, 14);
      if (this.unitFonts[slot] !== size) {
        this.unitFonts[slot] = size;
        node.setFontSize(size);
      }
      node.setVisible(true).setPosition(this.px(unit.x), this.py(unit.y));
      slot += 1;
    }
    for (const building of st.buildings) {
      const node = this.unitTexts[slot];
      if (!node) break;
      if (this.unitLabels[slot] !== "C") {
        this.unitLabels[slot] = "C";
        node.setText("C");
      }
      const size = clamp(building.radius * p.s * 0.8, 7, 14);
      if (this.unitFonts[slot] !== size) {
        this.unitFonts[slot] = size;
        node.setFontSize(size);
      }
      node.setVisible(true).setPosition(this.px(building.x), this.py(building.y));
      slot += 1;
    }
    for (let i = slot; i < this.unitTexts.length; i += 1) {
      this.unitTexts[i]?.setVisible(false);
      this.unitLabels[i] = "";
      this.unitFonts[i] = 0;
    }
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

  private showBanner(text: string, durationMs: number, color: number = COL.white): void {
    this.banner = { text, until: this.clockMs + durationMs, color };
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
      `Trophies: ${result.trophies}${result.won ? ` (+${result.reward})` : ""}`,
    ];
    if (result.won) {
      if (result.campaignComplete) lines.push("Campaign complete! Endless mode 101+ unlocked.");
      else lines.push(`Victory \u2014 level ${result.level + 1} unlocked.`);
      if (result.best) lines.push("New best level!");
    } else if (result.draw) {
      lines.push("Draw \u2014 no trophies lost, try again.");
    } else {
      lines.push("Defeat \u2014 -5 trophies, try again.");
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
