import Phaser from "phaser";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import {
  COL,
  MAP_HEIGHT,
  MAP_WIDTH,
  MAX_STARS,
  RECRUIT_CD,
  SIDE_NAME,
  applyCheat,
  canUpgrade,
  cityAtPoint,
  colorOf,
  cycleOwned,
  cycleTarget,
  hintMove,
  nearestTarget,
  newGame,
  pushFx,
  radiusOf,
  recruit,
  sendTroop,
  sideSummary,
  stepGame,
  upgradeCity,
  upgradeCost,
} from "./logic";
import type { GameState } from "./logic";
import { levelDataFor } from "./levels";
import type { CityOnline, OnlineCityState } from "./online";
import { bestFor, loadProgress, recordWin } from "./session";
import type { CampaignProgress } from "./session";

const MAP_BG = 0x0b1220;
const MAP_FILL = 0x0f172a;
const MAP_LINE = 0x1e293b;
const GRID = 0x16233b;
const TEXT_COLOR = "#f8fafc";
/** Bottom strip kept clear for the shared touch pad. */
const PAD_RESERVE = 84;
const AIM_COLOR = 0xe2e8f0;
const HIT_PAD = 18;
const LONG_PRESS_MS = 550;
const DOUBLE_TAP_MS = 340;

function hexColor(hex: string): number {
  return Number.parseInt(hex.replace("#", ""), 16) || 0x94a3b8;
}

function starPoints(cx: number, cy: number, outer: number, inner: number): Phaser.Math.Vector2[] {
  const points: Phaser.Math.Vector2[] = [];
  for (let i = 0; i < 10; i += 1) {
    const radius = i % 2 === 0 ? outer : inner;
    const angle = -Math.PI / 2 + (i * Math.PI) / 5;
    points.push(new Phaser.Math.Vector2(cx + Math.cos(angle) * radius, cy + Math.sin(angle) * radius));
  }
  return points;
}

/**
 * City Take Over - Phaser map view and input. The rules live in `logic.ts`;
 * the shared GameShell owns the HUD chips and the help/cheats/result dialogs.
 */
export class CityTakeOverScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly progress: CampaignProgress;

  private state: GameState;
  private levelIndex: number;
  private online: CityOnline | null = null;

  private selected = -1;
  private target = -1;
  private hover = -1;
  private fraction = 0.5;
  private paused = false;
  private resultShown = false;
  private helpShown = false;
  private hudClock = 0;

  private world!: Phaser.GameObjects.Container;
  private background!: Phaser.GameObjects.Graphics;
  private aimGraphics!: Phaser.GameObjects.Graphics;
  private cityGraphics!: Phaser.GameObjects.Graphics;
  private troopGraphics!: Phaser.GameObjects.Graphics;
  private cityTexts: Phaser.GameObjects.Text[] = [];
  private troopTexts: Phaser.GameObjects.Text[] = [];
  private fxTexts: Phaser.GameObjects.Text[] = [];

  private offsetX = 0;
  private offsetY = 0;
  private zoom = 1;

  private dragFrom = -1;
  private dragStartX = 0;
  private dragStartY = 0;
  private dragging = false;
  private dragPoint: { x: number; y: number } | null = null;
  private longPress: Phaser.Time.TimerEvent | null = null;
  private lastTap = { i: -1, t: 0 };
  private padUnsubscribe: (() => void) | null = null;

  constructor(shell: GameShell) {
    super("city-take-over");
    this.shell = shell;
    this.progress = loadProgress();
    this.levelIndex = this.progress.unlocked;
    this.state = newGame(this.makeSeed(), levelDataFor(this.levelIndex));
  }

  create(): void {
    this.cameras.main.setBackgroundColor(MAP_BG);
    this.cityTexts = [];
    this.troopTexts = [];
    this.fxTexts = [];

    this.world = this.add.container(0, 0);
    this.background = this.add.graphics();
    this.aimGraphics = this.add.graphics();
    this.cityGraphics = this.add.graphics();
    this.troopGraphics = this.add.graphics();
    this.world.add([this.background, this.aimGraphics, this.cityGraphics, this.troopGraphics]);

    this.drawBackground();
    this.syncCityTextPool();

    this.input.on("pointerdown", this.handlePointerDown);
    this.input.on("pointermove", this.handlePointerMove);
    this.input.on("pointerup", this.handlePointerUp);
    this.input.on("pointerupoutside", this.handlePointerUp);
    this.input.mouse?.disableContextMenu();

    this.scale.on("resize", this.handleResize);
    this.layout();

    this.padUnsubscribe = this.shell.onPad((event) => {
      if (event.pressed) this.handlePad(event.control);
    });
    this.bindKeyboard();

    this.events.once("shutdown", this.shutdown);
    this.events.once("destroy", this.shutdown);

    this.updateHud();
    if (!this.helpShown) {
      this.helpShown = true;
      const freshProfile =
        this.progress.unlocked === 1 && Object.keys(this.progress.best).length === 0;
      if (freshProfile) this.openHelp();
    }
  }

  update(_time: number, delta: number): void {
    if (!this.state) return;
    const dt = Math.min(0.05, delta / 1000);
    if (this.online) {
      // The room simulation keeps running while a local overlay is open.
      this.online.update();
    } else if (!this.isFrozen() && !this.state.over) {
      stepGame(this.state, dt, true);
      if (this.state.over) this.showResult();
    }
    this.renderFrame();
    this.hudClock += dt;
    if (this.hudClock >= 0.15) {
      this.hudClock = 0;
      this.updateHud();
    }
  }

  /* ------------------------------------------------------------------ */
  /* GameInstance API                                                    */
  /* ------------------------------------------------------------------ */

  setPaused(paused: boolean): void {
    this.paused = paused;
  }

  restartLevel(): void {
    if (this.online) return;
    this.startLevel(this.levelIndex);
  }

  nextLevel(): void {
    if (this.online) return;
    this.startLevel(this.levelIndex + 1);
  }

  openHelp(): void {
    this.shell.hideDialog("cheats");
    this.shell.showDialog("help", {
      title: "How to play",
      body: this.helpBody(),
      actions: [{ label: "Got it", variant: "primary" }],
    });
  }

  openCheats(): void {
    if (this.online) {
      this.shell.hideDialog("help");
      this.shell.showDialog("cheats", {
        title: "Cheats",
        body: "Cheats are disabled in online rooms.",
        actions: [{ label: "Close" }],
      });
      return;
    }
    if (this.state.over) return;
    this.shell.hideDialog("help");
    this.shell.showDialog("cheats", {
      title: "Cheats",
      body: this.cheatsBody(),
      actions: [{ label: "Close" }],
    });
  }

  dispose(): void {
    this.shutdown();
  }

  /* ------------------------------------------------------------------ */
  /* Online room                                                         */
  /* ------------------------------------------------------------------ */

  get campaignLevel(): number {
    return this.levelIndex;
  }

  setOnline(online: CityOnline): void {
    this.online = online;
  }

  /** Adopts the host's authoritative snapshot (both seats render the same). */
  applyOnlineState(state: OnlineCityState): void {
    this.state = state.game;
    if (this.state.over) this.showResult();
    this.updateHud();
  }

  /** Seat this client controls: the room seat online, side 0 offline. */
  private get side(): number {
    return this.online?.seat ?? 0;
  }

  /* ------------------------------------------------------------------ */
  /* Level flow                                                          */
  /* ------------------------------------------------------------------ */

  private makeSeed(): number {
    return ((Date.now() >>> 0) ^ Math.imul(this.levelIndex, 2654435761)) >>> 0;
  }

  private startLevel(level: number): void {
    this.levelIndex = Math.max(1, Math.floor(level) || 1);
    this.state = newGame(this.makeSeed(), levelDataFor(this.levelIndex));
    this.selected = -1;
    this.target = -1;
    this.hover = -1;
    this.resultShown = false;
    this.dragFrom = -1;
    this.dragging = false;
    this.dragPoint = null;
    this.longPress?.remove(false);
    this.longPress = null;
    this.shell.hideDialog("result");
    this.syncCityTextPool();
    this.updateHud();
  }

  private showResult(): void {
    if (this.resultShown || !this.state.over) return;
    this.resultShown = true;
    const won = this.state.winner === this.side;
    const draw = this.state.winner === -2;
    const you = sideSummary(this.state, this.side);
    const levelLabel = this.online
      ? "Online room"
      : this.state.endless
        ? `Endless ${this.state.levelNum - 100}`
        : `Level ${this.levelIndex} / 100`;

    if (won && !this.online) {
      recordWin(this.progress, this.levelIndex, this.state.t);
      this.updateHud();
    }
    const best = this.online ? null : bestFor(this.progress, this.levelIndex);

    const body = document.createElement("div");
    const stats = document.createElement("p");
    stats.textContent = `${you.cities}/${this.state.b.length} cities \u00b7 ${you.troops} troops \u00b7 ${Math.floor(this.state.t)}s`;
    const label = document.createElement("p");
    label.textContent = `${levelLabel} - ${this.state.levelName}${won ? " cleared!" : ""}`;
    body.append(stats, label);
    if (won && best !== null) {
      const bestLine = document.createElement("p");
      bestLine.textContent = `Best time: ${best}s`;
      body.append(bestLine);
    }

    const actions: DialogAction[] = this.online
      ? [{ label: "Close" }]
      : [{ label: "Retry", onClick: () => this.restartLevel() }];
    if (won && !this.online) {
      actions.push({ label: "Next level", variant: "primary", onClick: () => this.nextLevel() });
    }

    this.shell.showDialog("result", {
      title: won ? "Victory" : draw ? "Draw" : "Defeat",
      body,
      actions,
    });
  }

  /* ------------------------------------------------------------------ */
  /* Rendering                                                           */
  /* ------------------------------------------------------------------ */

  private drawBackground(): void {
    const g = this.background;
    g.clear();
    g.fillStyle(MAP_FILL, 1);
    g.fillRoundedRect(0, 0, MAP_WIDTH, MAP_HEIGHT, 14);
    g.lineStyle(1, MAP_LINE, 1);
    g.strokeRoundedRect(0.5, 0.5, MAP_WIDTH - 1, MAP_HEIGHT - 1, 14);
    g.lineStyle(1, GRID, 1);
    for (let x = 40; x < MAP_WIDTH; x += 40) g.lineBetween(x, 8, x, MAP_HEIGHT - 8);
    for (let y = 40; y < MAP_HEIGHT; y += 40) g.lineBetween(8, y, MAP_WIDTH - 8, y);
    g.lineStyle(1, MAP_LINE, 0.8);
    g.strokeCircle(MAP_WIDTH / 2, MAP_HEIGHT / 2, 120);
    g.strokeCircle(MAP_WIDTH / 2, MAP_HEIGHT / 2, 220);
  }

  private makeText(size: number, color: string): Phaser.GameObjects.Text {
    const text = this.add
      .text(0, 0, "", {
        fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
        fontSize: `${size}px`,
        color,
        fontStyle: "bold",
      })
      .setOrigin(0.5);
    this.world.add(text);
    return text;
  }

  private syncCityTextPool(): void {
    if (!this.world) return;
    const count = this.state.b.length;
    while (this.cityTexts.length < count) this.cityTexts.push(this.makeText(14, TEXT_COLOR));
    while (this.cityTexts.length > count) this.cityTexts.pop()?.destroy();
  }

  private renderFrame(): void {
    const st = this.state;
    if (!st) return;
    this.renderAim(st);
    this.renderCities(st);
    this.renderTroops(st);
    this.renderFx(st);
  }

  private renderAim(st: GameState): void {
    const g = this.aimGraphics;
    g.clear();
    if (this.selected < 0) return;
    const from = st.b[this.selected];
    if (!from) return;
    const targetCity = this.target >= 0 ? st.b[this.target] : null;
    const point = targetCity
      ? { x: targetCity.x, y: targetCity.y }
      : this.dragging
        ? this.dragPoint
        : null;
    if (!point) return;
    g.lineStyle(1.5, AIM_COLOR, targetCity ? 0.6 : 0.5);
    g.lineBetween(from.x, from.y, point.x, point.y);
    if (!targetCity) {
      g.lineStyle(1.5, AIM_COLOR, 0.6);
      g.strokeCircle(point.x, point.y, 5);
    }
  }

  private renderCities(st: GameState): void {
    const g = this.cityGraphics;
    g.clear();
    st.b.forEach((city, i) => {
      const radius = radiusOf(city.s);
      const color = hexColor(colorOf(city.owner));

      g.lineStyle(1.5, color, 0.45);
      g.strokeCircle(city.x, city.y, radius + 4);

      if (i === this.selected) {
        g.lineStyle(1.5, 0xf8fafc, 1);
        g.strokeCircle(city.x, city.y, radius + 8);
      } else if (this.selected >= 0 && i === this.target) {
        g.lineStyle(1.2, 0xf8fafc, 0.7);
        g.strokeCircle(city.x, city.y, radius + 8);
      }

      g.fillStyle(MAP_FILL, 1);
      g.fillCircle(city.x, city.y, radius);
      g.lineStyle(2.5, color, 1);
      g.strokeCircle(city.x, city.y, radius);

      if (city.owner === this.side && city.rc > 0) {
        g.lineStyle(2, 0xf8fafc, 0.35);
        g.beginPath();
        g.arc(
          city.x,
          city.y,
          radius + 4,
          -Math.PI / 2,
          -Math.PI / 2 + Math.PI * 2 * (1 - city.rc / RECRUIT_CD),
          false,
        );
        g.strokePath();
      }

      for (let k = 0; k < MAX_STARS; k += 1) {
        const sx = city.x + (k - (MAX_STARS - 1) / 2) * 7.6;
        const sy = city.y - radius - 11;
        const filled = k <= city.s;
        g.fillStyle(filled ? color : 0x64748b, filled ? 1 : 0.4);
        g.fillPoints(starPoints(sx, sy, 3.1, 1.3), true);
      }

      const text = this.cityTexts[i];
      if (text) {
        text.setPosition(city.x, city.y + 4);
        text.setText(String(Math.floor(city.u)));
      }
    });
  }

  private renderTroops(st: GameState): void {
    const g = this.troopGraphics;
    g.clear();
    let labelIndex = 0;
    for (const troop of st.troops) {
      const from = st.b[troop.from];
      const to = st.b[troop.to];
      const color = hexColor(COL[troop.owner] ?? "#94a3b8");
      if (from && to) {
        g.lineStyle(1.5, color, 0.3);
        g.lineBetween(from.x, from.y, to.x, to.y);
      }

      const traveled = troop.dist - troop.left;
      const dots = Math.min(16, Math.max(1, Math.round(troop.n / 2)));
      for (let k = dots - 1; k >= 0; k -= 1) {
        const back = Math.min(k * 7, traveled);
        const wobble = Math.sin(st.t * 5 + troop.id * 1.7 + k * 1.35) * 3.2;
        const dx = troop.x - troop.dx * back - troop.dy * wobble;
        const dy = troop.y - troop.dy * back + troop.dx * wobble;
        g.fillStyle(color, 1);
        g.fillCircle(dx, dy, k === 0 ? 4.2 : 2.6);
      }

      let label = this.troopTexts[labelIndex];
      if (!label) {
        label = this.makeText(11, TEXT_COLOR);
        this.troopTexts.push(label);
      }
      label
        .setVisible(true)
        .setPosition(troop.x, troop.y - 10)
        .setText(String(troop.n))
        .setColor(COL[troop.owner] ?? TEXT_COLOR);
      labelIndex += 1;
    }
    for (let i = labelIndex; i < this.troopTexts.length; i += 1) {
      this.troopTexts[i]?.setVisible(false);
    }
  }

  private renderFx(st: GameState): void {
    let index = 0;
    for (const fx of st.fx) {
      const age = st.t - fx.born;
      if (age < 0 || age >= 1.3) continue;
      let text = this.fxTexts[index];
      if (!text) {
        text = this.makeText(11, TEXT_COLOR);
        this.fxTexts.push(text);
      }
      text
        .setVisible(true)
        .setPosition(fx.x, fx.y - age * 26)
        .setText(fx.txt)
        .setColor(fx.c)
        .setAlpha(1 - age / 1.3);
      index += 1;
    }
    for (let i = index; i < this.fxTexts.length; i += 1) this.fxTexts[i]?.setVisible(false);
  }

  private layout(): void {
    if (!this.world) return;
    const { width, height } = this.scale;
    const availableWidth = Math.max(120, width - 16);
    const availableHeight = Math.max(120, height - PAD_RESERVE - 16);
    this.zoom = Math.min(availableWidth / MAP_WIDTH, availableHeight / MAP_HEIGHT);
    this.offsetX = (width - MAP_WIDTH * this.zoom) / 2;
    this.offsetY = Math.max(8, (height - PAD_RESERVE - MAP_HEIGHT * this.zoom) / 2);
    this.world.setPosition(this.offsetX, this.offsetY);
    this.world.setScale(this.zoom);
  }

  private toWorld(pointer: Phaser.Input.Pointer): { x: number; y: number } {
    return { x: (pointer.x - this.offsetX) / this.zoom, y: (pointer.y - this.offsetY) / this.zoom };
  }

  /* ------------------------------------------------------------------ */
  /* Input                                                               */
  /* ------------------------------------------------------------------ */

  private isFrozen(): boolean {
    return this.paused || this.shell.isPaused() || this.shell.isDialogOpen();
  }

  private readonly handleResize = (): void => {
    this.layout();
  };

  private readonly handlePointerDown = (pointer: Phaser.Input.Pointer): void => {
    if (this.isFrozen() || this.state.over) return;
    const point = this.toWorld(pointer);
    const index = cityAtPoint(this.state, point.x, point.y, HIT_PAD);
    if (index < 0) {
      this.selected = -1;
      this.target = -1;
      this.hover = -1;
      this.lastTap = { i: -1, t: 0 };
      return;
    }
    this.hover = index;
    if (pointer.rightButtonDown()) {
      this.playerUpgrade(index);
      return;
    }
    this.dragFrom = index;
    this.dragStartX = pointer.x;
    this.dragStartY = pointer.y;
    this.dragging = false;
    this.dragPoint = point;

    const mine = this.state.b[index]?.owner === this.side;
    this.longPress?.remove(false);
    this.longPress = null;
    if (mine) {
      this.longPress = this.time.delayedCall(LONG_PRESS_MS, () => {
        this.longPress = null;
        if (this.dragFrom === index && !this.dragging) {
          this.playerUpgrade(index);
          this.dragFrom = -1;
        }
      });
    }
  };

  private readonly handlePointerMove = (pointer: Phaser.Input.Pointer): void => {
    if (this.isFrozen()) return;
    const point = this.toWorld(pointer);
    this.hover = cityAtPoint(this.state, point.x, point.y, HIT_PAD);
    if (this.dragFrom < 0) return;
    if (
      !this.dragging &&
      Math.hypot(pointer.x - this.dragStartX, pointer.y - this.dragStartY) > 8
    ) {
      this.dragging = true;
      this.longPress?.remove(false);
      this.longPress = null;
    }
    this.dragPoint = point;
    if (this.dragging && this.state.b[this.dragFrom]?.owner === this.side) {
      this.target = this.hover >= 0 && this.hover !== this.dragFrom ? this.hover : -1;
    }
  };

  private readonly handlePointerUp = (pointer: Phaser.Input.Pointer): void => {
    if (this.dragFrom < 0) return;
    const from = this.dragFrom;
    const wasDragging = this.dragging;
    const point = this.toWorld(pointer);
    const drop = cityAtPoint(this.state, point.x, point.y, HIT_PAD);
    this.cancelPress();
    if (this.isFrozen() || this.state.over) return;

    if (wasDragging) {
      if (this.state.b[from]?.owner === this.side && drop >= 0 && drop !== from) {
        this.submitSend(from, drop);
      } else {
        this.selected = from;
        this.target = -1;
      }
      this.lastTap = { i: -1, t: 0 };
      return;
    }

    if (drop >= 0) {
      const now = performance.now();
      const mine = this.state.b[drop]?.owner === this.side;
      const doubleTap = this.lastTap.i === drop && now - this.lastTap.t < DOUBLE_TAP_MS;
      this.lastTap = doubleTap ? { i: -1, t: 0 } : { i: drop, t: now };
      if (doubleTap && mine) {
        this.selected = drop;
        const destination = nearestTarget(this.state, drop, this.side);
        if (destination >= 0 && destination !== drop) this.submitSend(drop, destination);
        this.target = -1;
      } else {
        this.interact(drop);
      }
    }
    this.target = -1;
  };

  private cancelPress(): void {
    this.longPress?.remove(false);
    this.longPress = null;
    this.dragFrom = -1;
    this.dragging = false;
    this.dragPoint = null;
  }

  private interact(index: number): void {
    const city = this.state.b[index];
    if (!city) return;
    if (city.owner === this.side) {
      if (this.selected === index) this.submitRecruit(index);
      else {
        this.selected = index;
        this.target = -1;
      }
    } else if (this.selected >= 0) {
      this.submitSend(this.selected, index);
      this.target = -1;
    }
  }

  private submitSend(from: number, to: number): void {
    if (this.isFrozen()) return;
    if (this.online) {
      this.online.sendLocalInput({ type: "send", from, to, frac: this.fraction });
      return;
    }
    sendTroop(this.state, 0, from, to, this.fraction);
  }

  private submitRecruit(index: number): void {
    if (this.isFrozen()) return;
    if (this.online) {
      this.online.sendLocalInput({ type: "recruit", index });
      return;
    }
    recruit(this.state, 0, index);
  }

  private playerUpgrade(index: number): void {
    const city = this.state?.b[index];
    if (!city || city.owner !== this.side || this.state.over || this.isFrozen()) return;
    if (this.online) {
      // The host re-validates; never mutate the local snapshot here.
      if (canUpgrade(this.state, this.side, index)) {
        this.online.sendLocalInput({ type: "upgrade", index });
      }
      return;
    }
    const cost = upgradeCost(city.s);
    if (cost === null) {
      pushFx(this.state, city.x, city.y - radiusOf(city.s) - 8, "MAX", "#f87171");
      return;
    }
    if (city.u < cost + 4) {
      pushFx(
        this.state,
        city.x,
        city.y - radiusOf(city.s) - 8,
        `NEED ${Math.ceil(cost + 4 - city.u)}u`,
        "#f87171",
      );
      return;
    }
    upgradeCity(this.state, 0, index);
  }

  private cycleSelection(dir: number): void {
    this.selected = cycleOwned(this.state, this.side, this.selected, dir);
    this.target = -1;
  }

  private cycleTargetCity(dir: number): void {
    this.target = cycleTarget(this.state, this.selected, this.target, dir);
  }

  private useHint(): void {
    const move = hintMove(this.state, this.side);
    if (!move) return;
    this.selected = move.from;
    this.target = move.to;
  }

  private handlePad(control: string): void {
    if (this.isFrozen()) return;
    switch (control) {
      case "cycle":
        this.cycleSelection(1);
        break;
      case "left":
        this.cycleSelection(-1);
        break;
      case "right":
        this.cycleSelection(1);
        break;
      case "up":
        this.cycleTargetCity(-1);
        break;
      case "down":
        this.cycleTargetCity(1);
        break;
      case "recruit":
        if (this.selected >= 0) this.submitRecruit(this.selected);
        break;
      case "upgrade":
        if (this.selected >= 0) this.playerUpgrade(this.selected);
        break;
      case "send": {
        if (this.selected < 0) break;
        const destination =
          this.target >= 0 ? this.target : nearestTarget(this.state, this.selected, this.side);
        if (destination >= 0 && destination !== this.selected) {
          this.submitSend(this.selected, destination);
          this.target = -1;
        }
        break;
      }
      case "pct":
        this.fraction = this.fraction === 0.5 ? 1 : 0.5;
        break;
      case "hint":
        this.useHint();
        break;
      default:
        break;
    }
  }

  private bindKeyboard(): void {
    const keyboard = this.input.keyboard;
    if (!keyboard) return;
    keyboard.on("keydown-H", () => this.toggleHelp());
    keyboard.on("keydown-C", () => this.toggleCheats());
    keyboard.on("keydown-ENTER", () => this.handleConfirm());
    keyboard.on("keydown-SPACE", () => this.handleConfirm());
    keyboard.on("keydown-R", () => this.restartLevel());
    keyboard.on("keydown-N", () => this.restartLevel());
    keyboard.on("keydown-A", () => this.cycleSelection(-1));
    keyboard.on("keydown-LEFT", () => this.cycleSelection(-1));
    keyboard.on("keydown-D", () => this.cycleSelection(1));
    keyboard.on("keydown-RIGHT", () => this.cycleSelection(1));
    keyboard.on("keydown-W", () => this.cycleTargetCity(-1));
    keyboard.on("keydown-UP", () => this.cycleTargetCity(-1));
    keyboard.on("keydown-S", () => this.cycleTargetCity(1));
    keyboard.on("keydown-DOWN", () => this.cycleTargetCity(1));
    keyboard.on("keydown-G", () => {
      if (this.selected >= 0) this.submitRecruit(this.selected);
    });
    keyboard.on("keydown-U", () => {
      if (this.selected >= 0) this.playerUpgrade(this.selected);
    });
    keyboard.on("keydown-F", () => {
      this.fraction = this.fraction === 0.5 ? 1 : 0.5;
    });
    keyboard.on("keydown-I", () => this.useHint());
  }

  private handleConfirm(): void {
    if (this.shell.isDialogOpen()) {
      this.closeDialogs();
      return;
    }
    if (this.shell.isPaused()) {
      this.shell.setPaused(false);
      return;
    }
    if (this.state.over) {
      if (this.state.winner === 0) this.nextLevel();
      else this.restartLevel();
      return;
    }
    if (this.selected >= 0 && this.target >= 0 && this.target !== this.selected) {
      this.submitSend(this.selected, this.target);
      this.target = -1;
    } else {
      this.cycleSelection(1);
    }
  }

  private toggleHelp(): void {
    if (this.shell.isDialogOpen("help")) this.shell.hideDialog("help");
    else this.openHelp();
  }

  private toggleCheats(): void {
    if (this.shell.isDialogOpen("cheats")) this.shell.hideDialog("cheats");
    else this.openCheats();
  }

  private closeDialogs(): void {
    for (const name of ["result", "cheats", "help"]) {
      if (this.shell.isDialogOpen(name)) this.shell.hideDialog(name);
    }
  }

  /* ------------------------------------------------------------------ */
  /* HUD & dialogs                                                       */
  /* ------------------------------------------------------------------ */

  private updateHud(): void {
    const st = this.state;
    if (!st) return;
    const you = sideSummary(st, this.side);
    const rival = sideSummary(st, 1 - this.side);
    this.shell.setChip("level", this.online ? "Online" : String(this.levelIndex));
    this.shell.setChip("map", st.endless ? `Endless ${st.levelNum - 100}` : st.levelName);
    this.shell.setChip("you", `${you.cities}c \u00b7 ${you.troops}u`);
    this.shell.setChip("rival", `${rival.cities}c \u00b7 ${rival.troops}u`);
    this.shell.setChip("time", `${Math.floor(st.t)}s`);
    this.shell.setChip(
      "first",
      this.online ? (st.first === this.side ? "YOU" : "RIVAL") : st.first === 0 ? "YOU" : "BOT",
    );
    const best = this.online ? null : bestFor(this.progress, this.levelIndex);
    this.shell.setChip("best", best === null ? "\u2013" : `${best}s`);
    this.shell.setChip(
      "status",
      st.over
        ? st.winner === this.side
          ? "Victory"
          : st.winner === -2
            ? "Draw"
            : "Defeat"
        : this.online
          ? `You are ${SIDE_NAME[this.side] ?? SIDE_NAME[0]}`
          : st.t < 6
            ? st.first === 0
              ? "You move first"
              : "Bot moves first"
            : `You are ${SIDE_NAME[0]}`,
    );
  }

  private helpBody(): HTMLElement {
    const wrap = document.createElement("div");
    // Keep the dialog usable on short screens without touching shared styles.
    wrap.style.maxHeight = "55vh";
    wrap.style.overflowY = "auto";
    wrap.style.paddingRight = "4px";
    const sections: [string, string[]][] = [
      [
        "Map controls (mouse & touch)",
        [
          "Drag from your city to another city to march there; drop on your own city to reinforce.",
          "Tap your city to select it, then tap a destination to send troops.",
          "Double-tap your city to auto-send to its nearest rival / neutral city.",
          "Long-press (touch) or right-click (mouse) a city to upgrade it. Tap empty space to deselect.",
        ],
      ],
      [
        "Buttons & keys",
        [
          "Next cycles your cities; +12 recruits; Up upgrades; Send marches; 50% toggles send size; Hint suggests an attack.",
          "Keys: A/D or arrows select, W/S target, Enter send, G recruit, U upgrade, F send size, I hint, R restart, H help, C cheats, P/Esc pause.",
        ],
      ],
      [
        "Rules",
        [
          "Cities produce troops; higher stars produce faster and hold more (up to 500 at 5 stars).",
          "Upgrades cost troops; recruit adds +12 with a cooldown.",
          "Arriving troops reinforce allies or wear down garrisons; a city at 0 changes owner.",
          "Capture every city to win. 100 levels, then endless maps. Progress saves locally.",
        ],
      ],
    ];
    for (const [title, items] of sections) {
      const heading = document.createElement("h3");
      heading.textContent = title;
      const list = document.createElement("ul");
      for (const item of items) {
        const li = document.createElement("li");
        li.textContent = item;
        list.append(li);
      }
      wrap.append(heading, list);
    }
    return wrap;
  }

  private cheatsBody(): HTMLElement {
    const wrap = document.createElement("div");
    const entries: [string, string][] = [
      ["troops", "+100 troops (all your cities)"],
      ["upgrade", "Max upgrade (all your cities)"],
      ["weaken", "Rival garrison down to 1"],
      ["capture", "Capture city under cursor"],
      ["freeze", `Freeze bot: ${this.state.aiOn ? "off" : "on"}`],
      ["turbo", `Turbo growth x5: ${this.state.boost === 1 ? "off" : "on"}`],
    ];
    for (const [kind, label] of entries) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "shell-button";
      button.textContent = label;
      button.addEventListener("click", () => {
        const cursor = this.selected >= 0 ? this.selected : this.hover;
        applyCheat(this.state, kind, cursor);
        this.updateHud();
        if (kind === "freeze" || kind === "turbo") this.openCheats();
      });
      wrap.append(button);
    }
    return wrap;
  }

  /* ------------------------------------------------------------------ */
  /* Cleanup                                                             */
  /* ------------------------------------------------------------------ */

  private readonly shutdown = (): void => {
    this.padUnsubscribe?.();
    this.padUnsubscribe = null;
    this.input.keyboard?.removeAllListeners();
    this.longPress?.remove(false);
    this.longPress = null;
    this.scale.off("resize", this.handleResize);
    this.input.off("pointerdown", this.handlePointerDown);
    this.input.off("pointermove", this.handlePointerMove);
    this.input.off("pointerup", this.handlePointerUp);
    this.input.off("pointerupoutside", this.handlePointerUp);
  };
}
