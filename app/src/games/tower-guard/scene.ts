/*
 * Tower Guard - Phaser map view and input. All rules live in `logic.ts`,
 * campaign data in `levels.ts` and progress in `session.ts`. The shared
 * GameShell owns the HUD chips, the touch pad, pause and the help/cheats/result
 * dialogs; this scene draws the 16x10 arena, the towers/enemies/shots and a
 * small in-canvas toolbar, and translates pointer, keyboard and pad input into
 * game actions.
 */
import Phaser from "phaser";
import { h } from "../../app/dom";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import {
  BOARD_H,
  BOARD_W,
  CELL,
  COLS,
  ROWS,
  SEAT_COLORS,
  TOWERS,
  TOWER_KEYS,
  WAVES,
  canBuild,
  clamp,
  geometryFor,
  inBounds,
  posAt,
  type Shot,
  type TowerType,
} from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { TowerGuardSession, towerCost } from "./session";

const BACKGROUND = 0x0b1220;
const BOARD_BG = 0x0b1220;
const FREE_CELL = 0x101a30;
const PATH_CELL = 0x22304a;
const PATH_LINE = 0x3b4a63;
const TEXT_COLOR = "#e2e8f0";
const START_COLOR = 0x34d399;
const EXIT_COLOR = 0xf87171;
const UI_FONT = "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";

/** Bottom strip kept clear for the shared touch pad. */
const PAD_RESERVE = 150;
const TOOLBAR_H = 34;
const MARGIN = 8;
const BOT_DELAY_MS = 650;

type Tool = TowerType | "sell";

interface UiButton {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  label: string;
  enabled: boolean;
  active: boolean;
}

interface ShotFx {
  shot: Shot;
  ttl: number;
}

interface ViewBox {
  x: number;
  y: number;
  scale: number;
  boardW: number;
  boardH: number;
  width: number;
  height: number;
}

const hexColor = (hex: string): number => Number.parseInt(hex.replace("#", ""), 16) || 0x94a3b8;

export class TowerGuardScene extends Phaser.Scene {
  private readonly shell: GameShell;
  readonly session: TowerGuardSession;

  private paused = false;
  private resultShown = false;
  private botClock = 0;
  private hudClock = 0;
  private nowMs = 0;
  private toastText = "";
  private toastUntil = 0;
  private lastToast = "";
  private hint: { c: number; r: number; until: number } | null = null;

  private gridLayer!: Phaser.GameObjects.Graphics;
  private towerLayer!: Phaser.GameObjects.Graphics;
  private enemyLayer!: Phaser.GameObjects.Graphics;
  private shotLayer!: Phaser.GameObjects.Graphics;
  private ghostLayer!: Phaser.GameObjects.Graphics;
  private uiLayer!: Phaser.GameObjects.Graphics;
  private uiTexts: Phaser.GameObjects.Text[] = [];
  private mapTexts: Phaser.GameObjects.Text[] = [];
  private toastNode!: Phaser.GameObjects.Text;
  private buttons: UiButton[] = [];
  private padUnsubscribe: (() => void) | null = null;

  private view: ViewBox = {
    x: 0,
    y: 0,
    scale: 1,
    boardW: BOARD_W,
    boardH: BOARD_H,
    width: 960,
    height: 600,
  };
  private tool: Tool = "arrow";
  private cursor = { c: 2, r: 0 };
  private cursorOn = false;
  private shots: ShotFx[] = [];
  private uiSignature = "";

  constructor(shell: GameShell) {
    super("tower-guard");
    this.shell = shell;
    this.session = new TowerGuardSession({
      // Never emit HUD updates from the session constructor: the scene is not
      // assigned until the field initializer above finishes.
      onHud: () => this.updateHud(),
      onResult: () => this.showResultForState(),
    });
  }

  /* ------------------------------- lifecycle ------------------------------- */

  create(): void {
    this.cameras.main.setBackgroundColor(BACKGROUND);
    this.gridLayer = this.add.graphics();
    this.towerLayer = this.add.graphics();
    this.enemyLayer = this.add.graphics();
    this.shotLayer = this.add.graphics();
    this.ghostLayer = this.add.graphics();
    this.uiLayer = this.add.graphics();

    this.toastNode = this.add
      .text(0, 0, "", {
        fontFamily: UI_FONT,
        fontSize: "11px",
        color: TEXT_COLOR,
        backgroundColor: "#0b1220cc",
        padding: { x: 6, y: 3 },
        align: "center",
      })
      .setOrigin(0.5, 1)
      .setDepth(10)
      .setVisible(false);

    this.bindInput();
    this.scale.on("resize", this.onResize, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.cleanup());

    this.placeCursor();
    this.layout();
    this.drawMap();
    this.updateHud();
    this.renderDynamic();

    if (!this.session.helpSeen) {
      this.session.markHelpSeen();
      this.openHelp();
    }
  }

  update(time: number, delta: number): void {
    this.nowMs = time;
    const blocked = this.keysBlocked();

    if (!blocked) {
      if (this.session.online) {
        this.session.online.update();
      } else {
        this.session.step(delta / 1000);
        this.runBot(delta);
      }
      if (this.session.state.toast !== this.lastToast) this.toast(this.session.state.toast);
    }

    for (const fx of this.shots) fx.ttl -= delta;
    this.shots = this.shots.filter((fx) => fx.ttl > 0);
    for (const shot of this.session.drainShots()) this.shots.push({ shot, ttl: 280 });

    this.renderDynamic();
    this.renderToast();
    if (this.hint && this.nowMs > this.hint.until) this.hint = null;

    this.hudClock += delta;
    if (this.hudClock >= 220) {
      this.hudClock = 0;
      this.updateHud();
    }

    if (this.session.over) this.showResultForState();
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
    this.botClock = 0;
    this.updateHud();
  }

  restartLevel(): void {
    if (this.session.online) {
      this.toast("Not available in online rooms");
      return;
    }
    this.shell.hideDialog("result");
    this.resultShown = false;
    this.botClock = 0;
    this.shots = [];
    this.session.restart();
    this.afterLevelChange();
  }

  nextLevel(): void {
    if (this.session.online) {
      this.toast("Not available in online rooms");
      return;
    }
    this.shell.hideDialog("result");
    this.resultShown = false;
    this.botClock = 0;
    this.shots = [];
    this.session.next();
    this.afterLevelChange();
  }

  previousLevel(): void {
    if (this.session.online) {
      this.toast("Not available in online rooms");
      return;
    }
    this.shell.hideDialog("result");
    this.resultShown = false;
    this.botClock = 0;
    this.shots = [];
    this.session.previous();
    this.afterLevelChange();
  }

  private afterLevelChange(): void {
    for (const name of ["result", "cheats", "help", "levels"]) this.shell.hideDialog(name);
    this.hint = null;
    this.cursorOn = false;
    this.placeCursor();
    this.drawMap();
    this.layout();
    this.updateHud();
    this.renderDynamic();
    this.toast(`Level ${this.session.levelIndex}: ${this.session.state.levelName}`);
  }

  /** Puts the build cursor on a free cell next to the path start. */
  private placeCursor(): void {
    const start = this.session.state.waypoints[0];
    if (!start) return;
    const geometry = geometryFor(this.session.state.waypoints);
    const c = clamp(start[0] + 1, 0, COLS - 1);
    let r = clamp(start[1], 0, ROWS - 1);
    if (geometry.set.has(`${c},${r}`)) r = clamp(r + 1, 0, ROWS - 1);
    if (geometry.set.has(`${c},${r}`)) r = clamp(start[1] - 1, 0, ROWS - 1);
    this.cursor = { c, r };
  }

  /* --------------------------------- dialogs -------------------------------- */

  openHelp(): void {
    this.shell.hideDialog("cheats");
    this.shell.showDialog("help", {
      title: "How to play - Tower Guard",
      wide: true,
      body: helpBody(),
      actions: [{ label: "Got it", variant: "primary" }],
    });
  }

  openCheats(): void {
    if (this.session.state.over) return;
    this.shell.hideDialog("help");
    if (this.session.online) {
      this.shell.showDialog("cheats", {
        title: "Cheats",
        body: h("p", {
          class: "shell-cheat-note",
          text: "Cheats are disabled in online rooms.",
        }),
        actions: [{ label: "Close" }],
      });
      return;
    }
    const state = this.session.state;
    const button = (label: string, run: () => void): HTMLElement => {
      const node = h("button", { class: "shell-button", type: "button" }, label);
      node.addEventListener("click", run);
      return node;
    };
    const toggle = (label: string, on: boolean, run: () => void): HTMLElement =>
      button(`${label}: ${on ? "ON" : "OFF"}`, run);

    this.shell.showDialog("cheats", {
      title: `Cheats - ${this.session.levelIndex > CAMPAIGN_LEVELS ? `Endless ${this.session.levelIndex}` : `Level ${this.session.levelIndex}`}`,
      wide: true,
      body: h(
        "div",
        {},
        h("p", {
          class: "shell-cheat-note",
          text: "Using cheats marks the run: campaign progress and best scores are not saved.",
        }),
        h(
          "div",
          { class: "shell-cheats" },
          toggle("Free build", state.cheats.free, () => this.cheatAndRefresh("free")),
          toggle("Rapid fire", state.cheats.rapid, () => this.cheatAndRefresh("rapid")),
          toggle("Double damage", state.cheats.power, () => this.cheatAndRefresh("power")),
          toggle("Slow enemies", state.cheats.slow, () => this.cheatAndRefresh("slow")),
          button("+150 gold", () => this.cheatAndRefresh("gold")),
          button("Refill lives", () => this.cheatAndRefresh("lives")),
          button(`Skip wave${state.phase === "wave" ? ` ${state.wave}` : ""}`, () => this.cheatAndRefresh("clear")),
          button("Hint", () => {
            this.shell.hideDialog("cheats");
            this.showHint();
          }),
        ),
        h(
          "div",
          { class: "shell-cheats" },
          button("Previous level", () => this.previousLevel()),
          button("Next level", () => this.nextLevel()),
          button("Pick level...", () => this.openLevelPicker()),
          button("Shuffle map", () => {
            this.session.shuffle();
            this.drawMap();
            this.layout();
            this.updateHud();
            this.openCheats();
          }),
        ),
      ),
      actions: [{ label: "Close" }],
    });
  }

  private cheatAndRefresh(kind: Parameters<TowerGuardSession["cheat"]>[0]): void {
    this.session.cheat(kind);
    this.updateHud();
    this.renderDynamic();
    this.openCheats();
  }

  private openLevelPicker(): void {
    this.shell.hideDialog("cheats");
    const input = h("input", {
      type: "number",
      min: 1,
      max: 9999,
      value: String(this.session.levelIndex),
      "aria-label": "Level number",
    });
    const load = (index: number): void => {
      if (!Number.isFinite(index) || index < 1) return;
      this.shell.hideDialog("levels");
      this.session.load(Math.floor(index));
      this.resultShown = false;
      this.afterLevelChange();
    };
    this.shell.showDialog("levels", {
      title: "Campaign levels",
      body: h(
        "div",
        {},
        h("p", {
          class: "shell-cheat-note",
          text: `${CAMPAIGN_LEVELS} handcrafted levels, then a deterministic endless generator from 101+. Unlocked: ${this.session.unlocked}. Best clear: ${this.session.bestLevel}.`,
        }),
        h(
          "div",
          { class: "shell-cheats" },
          h("button", { class: "shell-button", type: "button", onclick: () => load(this.session.levelIndex - 1) }, "Previous"),
          h("button", { class: "shell-button", type: "button", onclick: () => load(this.session.levelIndex + 1) }, "Next"),
          input,
          h("button", { class: "shell-button", type: "button", onclick: () => load(Number(input.value)) }, "Load level"),
        ),
      ),
      actions: [{ label: "Close" }],
    });
  }

  private showResultForState(): void {
    const state = this.session.state;
    if (this.resultShown || !state.over) return;
    this.resultShown = true;
    const win = state.won;
    const title = win ? "The gate holds!" : "Gate breached";
    if (this.session.online) {
      const seat = this.session.online.seat;
      const rival = seat === 0 ? 1 : 0;
      this.shell.showDialog("result", {
        title,
        body: h(
          "div",
          {},
          h("p", {
            text: `Online room ${this.session.online.code} - You ${state.earned[seat]}g - Rival ${state.earned[rival]}g.`,
          }),
          h("p", { text: "Room matches do not change campaign progress." }),
        ),
        actions: [{ label: "Close" }],
      });
      return;
    }
    const body = h("div", {});
    body.append(
      h("p", {
        text: win
          ? `Level ${this.session.levelIndex} clear! All ${WAVES} waves broken with ${state.lives} lives left.`
          : `Level ${this.session.levelIndex} failed at wave ${state.wave}. Try Frost on corners and Cannon where enemies bunch up.`,
      }),
    );
    body.append(
      h("p", {
        text:
          `Duel score - You ${state.earned[0]}g - Bot ${state.earned[1]}g.` +
          (state.cheatsUsed ? " Cheats active, progress not saved." : ""),
      }),
    );
    body.append(
      h("p", {
        text:
          `Progress: level ${Math.min(this.session.unlocked, CAMPAIGN_LEVELS)}/${CAMPAIGN_LEVELS}` +
          `${this.session.unlocked > CAMPAIGN_LEVELS ? " + Endless" : ""} - Best clear: ${this.session.bestLevel} - ` +
          `Best score here: ${this.session.bestForLevel}`,
      }),
    );
    const actions: DialogAction[] = [{ label: "Retry level", onClick: () => this.restartLevel() }];
    if (win) {
      actions.push({
        label: this.session.levelIndex >= CAMPAIGN_LEVELS ? "Start endless (101)" : "Next level",
        variant: "primary",
        onClick: () => this.nextLevel(),
      });
    }
    this.shell.showDialog("result", { title, body, actions });
  }

  /* ---------------------------------- HUD ----------------------------------- */

  private updateHud(): void {
    const state = this.session.state;
    const seat = this.session.online?.seat ?? 0;
    this.shell.setChip(
      "level",
      this.session.online
        ? "Online"
        : state.endless
          ? `${this.session.levelIndex} +`
          : `${this.session.levelIndex}/${CAMPAIGN_LEVELS}`,
    );
    this.shell.setChip("lives", `${state.lives}/${state.maxLives}`);
    this.shell.setChip("wave", `${state.wave}/${WAVES}`);
    this.shell.setChip("gold", String(state.gold[seat]));
    this.shell.setChip("score", `${state.earned[0]} - ${state.earned[1]}`);
    this.shell.setChip("best", String(Math.max(this.session.bestForLevel, this.session.bestScore)));
    this.shell.setChip(
      "status",
      state.over
        ? state.won
          ? "Victory"
          : "Defeat"
        : this.paused || this.shell.isPaused()
          ? "Paused"
          : state.phase === "wave"
            ? `Wave ${state.wave}`
            : this.session.online
              ? state.turn === seat
                ? "Your build"
                : "Rival builds"
              : state.turn === 0
                ? "Your build"
                : "Bot builds",
    );
    this.shell.setChip("map", state.mapName);
    this.drawUi();
  }

  /* --------------------------------- layout --------------------------------- */

  private onResize(): void {
    this.layout();
    this.drawMap();
  }

  private layout(): void {
    const width = this.scale.width;
    const height = this.scale.height;
    const availableH = Math.max(120, height - PAD_RESERVE - TOOLBAR_H - MARGIN * 3);
    const scale = Math.max(
      0.1,
      Math.min((width - MARGIN * 2) / BOARD_W, availableH / BOARD_H),
    );
    const boardW = BOARD_W * scale;
    const boardH = BOARD_H * scale;
    this.view = {
      x: (width - boardW) / 2,
      y: MARGIN + Math.max(0, (availableH - boardH) / 2),
      scale,
      boardW,
      boardH,
      width,
      height,
    };
    this.toastNode?.setPosition(this.view.x + boardW / 2, this.view.y + boardH - 4);
    this.drawUi();
  }

  private px(x: number): number {
    return this.view.x + x * this.view.scale;
  }

  private py(y: number): number {
    return this.view.y + y * this.view.scale;
  }

  private cellAt(sx: number, sy: number): { c: number; r: number } | null {
    const size = CELL * this.view.scale;
    const c = Math.floor((sx - this.view.x) / size);
    const r = Math.floor((sy - this.view.y) / size);
    return inBounds(c, r) ? { c, r } : null;
  }

  /* -------------------------------- rendering ------------------------------- */

  private drawMap(): void {
    for (const text of this.mapTexts) text.destroy();
    this.mapTexts = [];
    if (!this.gridLayer) return;
    const state = this.session.state;
    const geometry = geometryFor(state.waypoints);
    const g = this.gridLayer;
    const scale = this.view.scale;
    g.clear();
    g.fillStyle(BOARD_BG, 1);
    g.fillRect(this.view.x, this.view.y, this.view.boardW, this.view.boardH);
    for (let r = 0; r < ROWS; r += 1) {
      for (let c = 0; c < COLS; c += 1) {
        const onPath = geometry.set.has(`${c},${r}`);
        g.fillStyle(onPath ? PATH_CELL : FREE_CELL, 1);
        g.fillRoundedRect(
          this.px(c * CELL + 1.5),
          this.py(r * CELL + 1.5),
          (CELL - 3) * scale,
          (CELL - 3) * scale,
          Math.max(1, 5 * scale),
        );
      }
    }
    g.lineStyle(Math.max(1.5, 3 * scale), PATH_LINE, 0.7);
    const first = geometry.wp[0];
    if (first) {
      g.beginPath();
      g.moveTo(this.px(first[0]), this.py(first[1]));
      for (let i = 1; i < geometry.wp.length; i += 1) {
        const point = geometry.wp[i]!;
        g.lineTo(this.px(point[0]), this.py(point[1]));
      }
      g.strokePath();
    }
    const start = geometry.wp[0];
    const end = geometry.wp[geometry.wp.length - 1];
    if (start) {
      g.fillStyle(START_COLOR, 1);
      g.fillTriangle(
        this.px(start[0] - 14),
        this.py(start[1] - 7),
        this.px(start[0] - 2),
        this.py(start[1]),
        this.px(start[0] - 14),
        this.py(start[1] + 7),
      );
      this.mapTexts.push(
        this.add
          .text(this.px(start[0] + 2), this.py(start[1] - 14), "START", {
            fontFamily: UI_FONT,
            fontSize: "10px",
            fontStyle: "bold",
            color: "#34d399",
          })
          .setDepth(6),
      );
    }
    if (end) {
      g.fillStyle(EXIT_COLOR, 1);
      g.fillTriangle(
        this.px(end[0] + 16),
        this.py(end[1] - 7),
        this.px(end[0] + 4),
        this.py(end[1]),
        this.px(end[0] + 16),
        this.py(end[1] + 7),
      );
      this.mapTexts.push(
        this.add
          .text(this.px(end[0] - 2), this.py(end[1] - 14), "EXIT", {
            fontFamily: UI_FONT,
            fontSize: "10px",
            fontStyle: "bold",
            color: "#f87171",
          })
          .setOrigin(1, 0)
          .setDepth(6),
      );
    }
  }

  private renderDynamic(): void {
    if (!this.towerLayer) return;
    this.drawTowers();
    this.drawEnemies();
    this.drawShots();
    this.drawGhost();
  }

  private drawTowers(): void {
    const g = this.towerLayer;
    const scale = this.view.scale;
    g.clear();
    for (const tower of this.session.state.towers) {
      const x = this.px(tower.c * CELL + CELL / 2);
      const y = this.py(tower.r * CELL + CELL / 2);
      const radius = 15 * scale;
      g.fillStyle(0x0f172a, 1);
      g.fillCircle(x, y, radius);
      g.lineStyle(Math.max(1.2, 2 * scale), hexColor(SEAT_COLORS[tower.owner] ?? "#818cf8"), 1);
      g.strokeCircle(x, y, radius);
      this.drawTowerIcon(g, tower.type, x, y, radius);
    }
  }

  private drawTowerIcon(
    g: Phaser.GameObjects.Graphics,
    type: TowerType,
    x: number,
    y: number,
    radius: number,
  ): void {
    const size = radius;
    const color = hexColor(TOWERS[type].color);
    if (type === "cannon") {
      g.fillStyle(color, 1);
      g.fillRect(x - size * 0.42, y - size * 0.42, size * 0.84, size * 0.84);
      return;
    }
    g.lineStyle(Math.max(1.1, size * 0.16), color, 1);
    if (type === "arrow") {
      g.lineBetween(x, y + size * 0.55, x, y - size * 0.55);
      g.lineBetween(x, y - size * 0.55, x - size * 0.4, y - size * 0.15);
      g.lineBetween(x, y - size * 0.55, x + size * 0.4, y - size * 0.15);
    } else {
      for (const [dx, dy] of [
        [0, 1],
        [0.87, 0.5],
        [0.87, -0.5],
        [0, -1],
        [-0.87, -0.5],
        [-0.87, 0.5],
      ] as const) {
        g.lineBetween(x, y, x + dx * size * 0.62, y + dy * size * 0.62);
      }
    }
  }

  private drawEnemies(): void {
    const g = this.enemyLayer;
    const scale = this.view.scale;
    g.clear();
    const geometry = geometryFor(this.session.state.waypoints);
    for (const enemy of this.session.state.enemies) {
      const point = posAt(geometry, enemy.d);
      const x = this.px(point.x);
      const y = this.py(point.y);
      const color = enemy.kind === "runner" ? 0xf59e0b : enemy.kind === "tank" ? 0x8b5cf6 : 0xef4444;
      const radius = (enemy.kind === "runner" ? 7 : enemy.kind === "tank" ? 12 : 9) * scale;
      g.fillStyle(color, 1);
      g.fillCircle(x, y, radius);
      g.lineStyle(Math.max(1, 1.5 * scale), enemy.slowT > 0 ? 0x67e8f9 : 0x0b1220, 1);
      g.strokeCircle(x, y, radius);
      const pct = Math.max(0, Math.min(1, enemy.hp / Math.max(1, enemy.maxHp)));
      const barW = 18 * scale;
      g.fillStyle(0x0b1220, 0.85);
      g.fillRect(x - barW / 2, y - radius - 8 * scale, barW, 3.5 * scale);
      g.fillStyle(pct > 0.5 ? 0x34d399 : pct > 0.25 ? 0xf59e0b : 0xef4444, 1);
      g.fillRect(x - barW / 2, y - radius - 8 * scale, barW * pct, 3.5 * scale);
    }
  }

  private drawShots(): void {
    const g = this.shotLayer;
    const scale = this.view.scale;
    g.clear();
    for (const fx of this.shots) {
      const alpha = Math.max(0, Math.min(1, fx.ttl / 280));
      g.lineStyle(Math.max(1.5, 3 * scale), hexColor(fx.shot.color), alpha);
      g.lineBetween(
        this.px(fx.shot.x1),
        this.py(fx.shot.y1),
        this.px(fx.shot.x2),
        this.py(fx.shot.y2),
      );
    }
  }

  private drawGhost(): void {
    const g = this.ghostLayer;
    const scale = this.view.scale;
    g.clear();
    const state = this.session.state;
    if (!this.cursorOn || state.over) return;
    const cx = this.px(this.cursor.c * CELL + CELL / 2);
    const cy = this.py(this.cursor.r * CELL + CELL / 2);

    if (this.hint) {
      const pulse = 0.35 + 0.35 * Math.sin(this.nowMs / 120);
      g.lineStyle(Math.max(2, 2.5 * scale), 0xf59e0b, pulse);
      g.strokeCircle(this.px(this.hint.c * CELL + CELL / 2), this.py(this.hint.r * CELL + CELL / 2), 18 * scale);
    }

    const seat = this.session.online?.seat ?? 0;
    const tower = state.towers.find((entry) => entry.c === this.cursor.c && entry.r === this.cursor.r);
    if (this.tool === "sell") {
      if (tower && tower.owner === seat) {
        g.lineStyle(Math.max(1.5, 2.5 * scale), 0xf87171, 1);
        g.strokeCircle(cx, cy, 18 * scale);
      }
      return;
    }
    const spec = TOWERS[this.tool];
    const affordable = state.gold[seat] >= towerCost(state, this.tool);
    const ok = canBuild(state, this.cursor.c, this.cursor.r) && affordable;
    g.fillStyle(hexColor(spec.color), 0.07);
    g.fillCircle(cx, cy, spec.range * scale);
    g.lineStyle(Math.max(1, 1.2 * scale), hexColor(spec.color), 0.35);
    g.strokeCircle(cx, cy, spec.range * scale);
    this.drawTowerIcon(g, this.tool, cx, cy, 15 * scale);
    if (!ok) {
      g.lineStyle(Math.max(1.5, 2 * scale), 0xef4444, 0.9);
      const half = (CELL / 2 - 2) * scale;
      g.lineBetween(cx - half, cy - half, cx + half, cy + half);
      g.lineBetween(cx - half, cy + half, cx + half, cy - half);
    }
  }

  private renderToast(): void {
    if (!this.toastNode) return;
    if (this.toastText && this.nowMs <= this.toastUntil) {
      this.toastNode.setText(this.toastText).setVisible(true);
    } else if (this.toastNode.visible) {
      this.toastNode.setVisible(false);
      this.toastText = "";
    }
  }

  private toast(message: string): void {
    if (!message) return;
    this.lastToast = message;
    this.toastText = message;
    this.toastUntil = Math.max(this.nowMs, this.time.now) + 2600;
    this.renderToast();
  }

  /* -------------------------------- toolbar --------------------------------- */

  private drawUi(): void {
    if (!this.uiLayer) return;
    const state = this.session.state;
    const seat = this.session.online?.seat ?? 0;
    const width = this.view.boardW;
    const x0 = this.view.x;
    const y0 = this.view.y + this.view.boardH + 6;
    const gap = 4;
    const entries: readonly { id: string; label: string; enabled: boolean; active: boolean }[] = [
      ...TOWER_KEYS.map((type) => ({
        id: type,
        label: `${TOWERS[type].name} ${towerCost(state, type)}`,
        enabled: state.gold[seat] >= towerCost(state, type) && !state.over,
        active: this.tool === type,
      })),
      {
        id: "sell",
        label: "Sell",
        enabled: !state.over,
        active: this.tool === "sell",
      },
      {
        id: "ready",
        label:
          state.phase === "wave" ? `Wave ${state.wave}` : state.ready[seat] ? "Ready!" : "Ready",
        enabled: state.phase === "build" && !state.ready[seat] && !state.over,
        active: state.ready[seat],
      },
      {
        id: "speed",
        label: `${this.session.speed}x`,
        enabled: !state.over,
        active: this.session.speed === 2,
      },
      { id: "hint", label: "Hint", enabled: !state.over, active: false },
    ];
    const signature = [
      this.view.x,
      this.view.y,
      this.view.boardW,
      this.tool,
      this.session.speed,
      seat,
      state.phase,
      state.wave,
      state.ready[seat],
      state.over,
      state.cheats.free,
      state.gold[seat],
    ].join("|");
    if (signature === this.uiSignature) return;
    this.uiSignature = signature;
    for (const text of this.uiTexts) text.destroy();
    this.uiTexts = [];
    this.buttons = [];
    const buttonW = (width - gap * (entries.length - 1)) / entries.length;
    const g = this.uiLayer;
    g.clear();
    entries.forEach((entry, index) => {
      const x = x0 + index * (buttonW + gap);
      const y = y0;
      const w = buttonW;
      const h = TOOLBAR_H;
      this.buttons.push({ id: entry.id, x, y, w, h, label: entry.label, enabled: entry.enabled, active: entry.active });
      const fill = entry.active ? 0x1e3a5f : entry.enabled ? 0x16233c : 0x101725;
      g.fillStyle(fill, entry.enabled || entry.active ? 1 : 0.55);
      g.fillRoundedRect(x, y, w, h, 5);
      g.lineStyle(1, entry.active ? 0x818cf8 : 0x334155, entry.enabled || entry.active ? 1 : 0.4);
      g.strokeRoundedRect(x, y, w, h, 5);
      const fontSize = Math.max(8, Math.min(12, Math.round(h * 0.32)));
      const text = this.add
        .text(x + w / 2, y + h / 2, entry.label, {
          fontFamily: UI_FONT,
          fontSize: `${fontSize}px`,
          fontStyle: "bold",
          color: entry.enabled || entry.active ? TEXT_COLOR : "#64748b",
        })
        .setOrigin(0.5);
      this.uiTexts.push(text);
    });
  }

  /* --------------------------------- input ---------------------------------- */

  private bindInput(): void {
    this.input.mouse?.disableContextMenu();
    this.input.on("pointermove", (pointer: Phaser.Input.Pointer) => {
      const cell = this.cellAt(pointer.x, pointer.y);
      if (cell) {
        this.cursor = cell;
        this.cursorOn = true;
      } else {
        this.cursorOn = false;
      }
    });
    this.input.on("pointerdown", (pointer: Phaser.Input.Pointer) => {
      this.handlePointer(pointer);
    });
    this.padUnsubscribe = this.shell.onPad((event) => {
      if (event.pressed) this.handlePad(event.control);
    });

    const keyboard = this.input.keyboard;
    if (!keyboard) return;
    keyboard.on("keydown-ONE", () => this.pickTool("arrow"));
    keyboard.on("keydown-TWO", () => this.pickTool("frost"));
    keyboard.on("keydown-THREE", () => this.pickTool("cannon"));
    keyboard.on("keydown-X", () => this.pickTool("sell"));
    keyboard.on("keydown-SPACE", () => this.buildAtCursor());
    keyboard.on("keydown-ENTER", () => this.ready());
    keyboard.on("keydown-E", () => this.ready());
    keyboard.on("keydown-F", () => {
      if (!this.keysBlocked()) this.session.toggleSpeed();
      this.drawUi();
    });
    keyboard.on("keydown-R", () => {
      if (!this.keysBlocked()) this.restartLevel();
    });
    keyboard.on("keydown-H", () => {
      if (!this.keysBlocked()) this.openHelp();
    });
    keyboard.on("keydown-C", () => {
      if (!this.keysBlocked()) this.openCheats();
    });
    keyboard.on("keydown-I", () => {
      if (!this.keysBlocked()) this.showHint();
    });
    const move = (dc: number, dr: number): void => {
      if (this.keysBlocked()) return;
      this.cursorOn = true;
      this.cursor = {
        c: clamp(this.cursor.c + dc, 0, COLS - 1),
        r: clamp(this.cursor.r + dr, 0, ROWS - 1),
      };
    };
    keyboard.on("keydown-LEFT", () => move(-1, 0));
    keyboard.on("keydown-RIGHT", () => move(1, 0));
    keyboard.on("keydown-UP", () => move(0, -1));
    keyboard.on("keydown-DOWN", () => move(0, 1));
    keyboard.on("keydown-A", () => move(-1, 0));
    keyboard.on("keydown-D", () => move(1, 0));
    keyboard.on("keydown-W", () => move(0, -1));
    keyboard.on("keydown-S", () => move(0, 1));
    keyboard.addCapture("UP,DOWN,LEFT,RIGHT,SPACE,ENTER");
  }

  private handlePointer(pointer: Phaser.Input.Pointer): void {
    const button = this.buttons.find(
      (entry) =>
        pointer.x >= entry.x &&
        pointer.x <= entry.x + entry.w &&
        pointer.y >= entry.y &&
        pointer.y <= entry.y + entry.h,
    );
    if (button) {
      this.pressToolbar(button.id);
      return;
    }
    const cell = this.cellAt(pointer.x, pointer.y);
    if (!cell) return;
    this.cursor = cell;
    this.cursorOn = true;
    if (pointer.rightButtonDown() || this.tool === "sell") {
      this.sellAt(cell.c, cell.r);
    } else {
      this.buildAt(cell.c, cell.r);
    }
  }

  private handlePad(control: string): void {
    if (this.keysBlocked()) return;
    this.cursorOn = true;
    switch (control) {
      case "up":
        this.cursor = { c: this.cursor.c, r: clamp(this.cursor.r - 1, 0, ROWS - 1) };
        break;
      case "down":
        this.cursor = { c: this.cursor.c, r: clamp(this.cursor.r + 1, 0, ROWS - 1) };
        break;
      case "left":
        this.cursor = { c: clamp(this.cursor.c - 1, 0, COLS - 1), r: this.cursor.r };
        break;
      case "right":
        this.cursor = { c: clamp(this.cursor.c + 1, 0, COLS - 1), r: this.cursor.r };
        break;
      case "build":
        this.buildAtCursor();
        break;
      case "ready":
        this.ready();
        break;
      case "tool": {
        const order: Tool[] = ["arrow", "frost", "cannon", "sell"];
        const index = order.indexOf(this.tool);
        this.tool = order[(index + 1) % order.length] ?? "arrow";
        this.drawUi();
        break;
      }
      case "hint":
        this.showHint();
        break;
      default:
        break;
    }
  }

  private pressToolbar(id: string): void {
    if (id === "ready") {
      this.ready();
      return;
    }
    if (id === "speed") {
      this.session.toggleSpeed();
      this.drawUi();
      return;
    }
    if (id === "hint") {
      this.showHint();
      return;
    }
    this.pickTool(id as Tool);
  }

  private pickTool(tool: Tool): void {
    if (this.keysBlocked()) return;
    this.tool = tool;
    this.drawUi();
  }

  private ready(): void {
    if (this.keysBlocked()) return;
    if (this.session.online) {
      this.session.online.sendAction({ type: "ready" });
      return;
    }
    const message = this.session.ready(0);
    if (message) this.toast(message);
    this.updateHud();
  }

  private buildAtCursor(): void {
    if (this.tool === "sell") {
      this.sellAt(this.cursor.c, this.cursor.r);
      return;
    }
    this.buildAt(this.cursor.c, this.cursor.r);
  }

  private buildAt(c: number, r: number): void {
    if (this.keysBlocked() || this.tool === "sell") return;
    if (this.session.online) {
      this.session.online.sendAction({ type: "build", t: this.tool, c, r });
      return;
    }
    const message = this.session.build(this.tool, c, r);
    this.toast(message);
    this.updateHud();
  }

  private sellAt(c: number, r: number): void {
    if (this.keysBlocked()) return;
    const tower = this.session.state.towers.find((entry) => entry.c === c && entry.r === r);
    if (!tower) {
      this.toast("No tower on this cell");
      return;
    }
    if (this.session.online) {
      const seat = this.session.online.seat;
      if (tower.owner !== seat) {
        this.toast("You can only sell your own towers");
        return;
      }
      this.session.online.sendAction({ type: "sell", id: tower.id });
      return;
    }
    const message = this.session.sell(tower.id);
    this.toast(message || "You can only sell your own towers");
    this.updateHud();
  }

  private showHint(): void {
    if (this.keysBlocked()) return;
    const type: TowerType = this.tool === "sell" ? "arrow" : this.tool;
    const option = this.session.hint(type, this.session.online?.seat ?? 0);
    if (!option) {
      this.toast("No good spot for that tower right now");
      return;
    }
    this.cursor = { c: option.c, r: option.r };
    this.cursorOn = true;
    this.hint = { c: option.c, r: option.r, until: Math.max(this.nowMs, this.time.now) + 2600 };
    this.toast(
      `Hint: ${TOWERS[option.t].name} at (${option.c + 1}, ${option.r + 1}) covers ${option.coverage} path cells`,
    );
  }

  /* ---------------------------------- bot ----------------------------------- */

  private runBot(delta: number): void {
    if (this.session.online) return;
    const state = this.session.state;
    if (state.phase !== "build" || state.over || state.turn !== 1 || state.ready[1]) {
      this.botClock = 0;
      return;
    }
    this.botClock += delta;
    if (this.botClock < BOT_DELAY_MS) return;
    this.botClock = 0;
    if (this.session.botStep()) {
      this.toast(this.session.state.toast);
      this.updateHud();
    }
  }

  /* -------------------------------- helpers --------------------------------- */

  private keysBlocked(): boolean {
    return (
      this.paused ||
      this.shell.isPaused() ||
      this.shell.isDialogOpen() ||
      this.shell.isPassDeviceOpen()
    );
  }

  private cleanup(): void {
    this.scale.off("resize", this.onResize, this);
    this.padUnsubscribe?.();
    this.padUnsubscribe = null;
    this.input.keyboard?.removeAllListeners();
  }
}

function helpBody(): HTMLElement {
  const section = (title: string, items: string[]): HTMLElement =>
    h("div", {}, h("h3", { text: title }), h("ul", {}, items.map((item) => h("li", { text: item }))));

  return h(
    "div",
    {},
    section("Rules", [
      "Enemies walk from START to EXIT. Every leak costs one shared Life; lose all lives and you lose. Survive 8 waves to clear the level.",
      "Build phase: take turns placing one tower per turn, or press Ready. The wave starts once both players are ready.",
      "Who goes first is decided by a coin flip; the first builder alternates each wave.",
      "Kill gold goes to the tower owner; wave bonuses go to both players. During a wave both players may build freely.",
      "Duel winner is the highest kill score. Sell one of your towers for a 60% refund (Sell tool / right-click).",
      "Campaign: 100 handcrafted levels, then endless from level 101+ (seeded generator). Progress saves locally.",
    ]),
    section("Towers", [
      "Arrow - 30g. Cheap, fast, single target.",
      "Frost - 40g. Slows enemies to 55% for 1.3 seconds.",
      "Cannon - 55g. Splash damage, strong against groups.",
    ]),
    section("Desktop", [
      "1 2 3 select tower, X sell, WASD / arrows move the cursor.",
      "Space build, Enter / E Ready, F speed 1x/2x.",
      "H help, C cheats, P pause, R new match, Esc close panel.",
      "Mouse: hover for range preview, click to build, right-click your own tower to sell.",
    ]),
    section("Mobile", [
      "Tap a free cell to build. The toolbar under the map picks towers, Sell, Ready, Speed and Hint.",
      "Use the D-pad to move the cursor and BUILD to place a tower; TOOL cycles the selected tower.",
    ]),
    section("Campaign", [
      "Levels 1-100 are the handcrafted legacy campaign, in their original order.",
      "Level 101+ is the deterministic endless generator.",
      "Best scores and unlocks live in gamespace.v2.tower-guard.",
    ]),
  );
}
