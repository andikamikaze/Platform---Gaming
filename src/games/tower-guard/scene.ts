/*
 * Tower Guard - Phaser map view and input. All rules live in `logic.ts`,
 * campaign data in `levels.ts` and progress in `session.ts`. The shared
 * GameShell owns the HUD chips, the touch pad, pause and the help/cheats/result
 * dialogs; this scene paints the 16x10 defence post through the shared pixel
 * kit (road, towers, waves, gate HP), draws the build toolbar in sunken wells
 * and translates pointer, keyboard and pad input into game actions.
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
} from "../../engine/pixel";
import { cheatAction, cheatSection, cheatToggle } from "../../shell/CheatMenu";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import {
  BOARD_H,
  BOARD_W,
  CELL,
  COLS,
  ROWS,
  TOWERS,
  TOWER_KEYS,
  WAVES,
  canBuild,
  clamp,
  geometryFor,
  inBounds,
  posAt,
  type EnemyKind,
  type Shot,
  type TowerType,
} from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { TowerGuardSession, towerCost } from "./session";

const C = cartridge("tower-guard");

/* OS 9x chrome plus the defence post's VGA colour roles. */
const DESK = C.field;
const DESK_DEEP = C.fieldDeep;
const CHROME = C.surface;
const CHROME_LIGHT = VGA.white;
const CHROME_DARK = MIX.inkMuted;
const INK = VGA.black;
const PAPER = VGA.white;
const ROAD = MIX.inkMuted;
const ROAD_LIGHT = VGA.gray;
const ROAD_EDGE = VGA.silver;
const GOLD = C.reward;
const LIFE = VGA.lime;
const LIFE_LOST = MIX.deepMaroon;
const START_GATE = VGA.lime;
const START_DEEP = MIX.deepGreen;
const EXIT_GATE = VGA.red;
const EXIT_DEEP = MIX.deepMaroon;
const SLOW = VGA.cyan;
const SEAT_INK = [C.accent, C.rival] as const;

/* Tower silhouettes stay shape-coded: arrow head, snow crystal, cannon. */
const TOWER_INK: Record<TowerType, number> = {
  arrow: VGA.yellow,
  frost: VGA.cyan,
  cannon: MIX.brown,
};

/** Darker VGA partner for a snapped colour; used as the sprite shade. */
const SHADES: Readonly<Record<number, number>> = {
  [VGA.white]: VGA.silver,
  [VGA.silver]: VGA.gray,
  [VGA.gray]: MIX.inkMuted,
  [VGA.black]: MIX.deepGray,
  [VGA.red]: VGA.maroon,
  [VGA.maroon]: MIX.deepMaroon,
  [VGA.yellow]: VGA.olive,
  [VGA.olive]: MIX.deepOlive,
  [VGA.lime]: VGA.green,
  [VGA.green]: MIX.deepGreen,
  [VGA.cyan]: VGA.teal,
  [VGA.teal]: MIX.deepTeal,
  [VGA.blue]: VGA.navy,
  [VGA.navy]: MIX.deepNavy,
  [VGA.magenta]: VGA.purple,
  [VGA.purple]: MIX.deepPurple,
  [MIX.brown]: MIX.deepMaroon,
  [MIX.brownLight]: MIX.brown,
};

function shadeOf(color: number): number {
  return SHADES[color] ?? MIX.inkMuted;
}

/* ------------------------------ pixel sprites ------------------------------ */

/**
 * Tower stamps: K outline, A body, L light, D shade, W highlight. Each type
 * keeps a distinct silhouette so towers read without relying on colour.
 */
const TOWER_SPRITES: Record<TowerType, readonly string[]> = {
  arrow: [
    ".....K.....",
    "....KWK....",
    "....KWK....",
    "...KWWWK...",
    "...KWWWK...",
    "..KWWWWWK..",
    "..KWWKWWK..",
    ".KWWKKKWWK.",
    ".KWK...KWK.",
    "KWK.....KWK",
    "KK.......KK",
  ],
  frost: [
    "....A....",
    "..A.A.A..",
    "...AAA...",
    "AAAAAAAAA",
    "AAAALAAAA",
    "AAAAAAAAA",
    "...AAA...",
    "..A.A.A..",
    "....A....",
  ],
  cannon: [
    "...KKKKK...",
    "...KLLAK...",
    "...KAAAK...",
    "...KKKKK...",
    "..KKKKKKK..",
    ".KAAAAAAAK.",
    ".KAAAAAAAK.",
    ".KDDDDDDDK.",
    "..KKKKKKK..",
  ],
};

/**
 * Wave enemies as shape-coded critters: a round grunt, a fast diamond runner
 * and a heavy plated tank. K outline, B body, L light, D shade, W eye.
 */
const ENEMY_SPRITES: Record<EnemyKind, readonly string[]> = {
  grunt: [
    "...KKKKK...",
    "..KBBBBBK..",
    ".KBBBBBBBK.",
    "KBBWBBBWBBK",
    "KBBBBBBBBBK",
    "KBBBBBBBBDK",
    ".KBBBBBBDK.",
    "..KBBBBBK..",
    "...KKKKK...",
  ],
  runner: [
    "....KK...",
    "...KBBK..",
    "..KBBBBK.",
    ".KBBBBBBK",
    "..KBBBBK.",
    "...KBBK..",
    "....KK...",
  ],
  tank: [
    ".KKKKKKKKK.",
    "KBBBBBBBBBK",
    "KBLLLLLLLBK",
    "KBBBBBBBBBK",
    "KBBBBBBBBDK",
    "KBBBBBBBBDK",
    "KKBBBBBBBDK",
    ".KKKKKKKKK.",
  ],
};

const ENEMY_INK: Record<EnemyKind, number> = {
  grunt: C.danger,
  runner: C.reward,
  tank: VGA.purple,
};

/** Bottom strip kept clear for the shared touch pad. */
const PAD_RESERVE = 150;
const TOOLBAR_H = 44;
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
    this.cameras.main.setBackgroundColor(DESK);
    this.gridLayer = this.add.graphics();
    this.towerLayer = this.add.graphics();
    this.enemyLayer = this.add.graphics();
    this.shotLayer = this.add.graphics();
    this.ghostLayer = this.add.graphics();
    this.uiLayer = this.add.graphics();

    this.toastNode = this.add
      .text(0, 0, "", {
        ...pixelTextStyle(12, hex(C.text), { bold: true }),
        backgroundColor: hex(MIX.night),
        padding: { x: 8, y: 4 },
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
      this.shell.showCheats({
        note: "Cheats are disabled in online rooms.",
        sections: [
          cheatSection("online", "Online", [
            cheatAction("close", "Close", () => this.shell.hideDialog("cheats")),
          ]),
        ],
      });
      return;
    }
    this.shell.showCheats(() => {
      const state = this.session.state;
      const levelLabel =
        this.session.levelIndex > CAMPAIGN_LEVELS
          ? `Endless ${this.session.levelIndex}`
          : `Level ${this.session.levelIndex}`;
      return {
        note: "Using cheats marks the run: campaign progress and best scores are not saved.",
        sections: [
          cheatSection("cheats", `Cheats - ${levelLabel}`, [
            cheatToggle("free", "Free build", state.cheats.free, () =>
              this.cheatAndRefresh("free"),
            ),
            cheatToggle("rapid", "Rapid fire", state.cheats.rapid, () =>
              this.cheatAndRefresh("rapid"),
            ),
            cheatToggle("power", "Double damage", state.cheats.power, () =>
              this.cheatAndRefresh("power"),
            ),
            cheatToggle("slow", "Slow enemies", state.cheats.slow, () =>
              this.cheatAndRefresh("slow"),
            ),
            cheatAction("gold", "+150 gold", () => this.cheatAndRefresh("gold")),
            cheatAction("lives", "Refill lives", () => this.cheatAndRefresh("lives")),
            cheatAction(
              "clear",
              `Skip wave${state.phase === "wave" ? ` ${state.wave}` : ""}`,
              () => this.cheatAndRefresh("clear"),
            ),
            cheatAction("hint", "Hint", () => {
              this.shell.hideDialog("cheats");
              this.showHint();
            }),
          ]),
          cheatSection("campaign", "Campaign", [
            cheatAction("prev", "Previous level", () => this.previousLevel()),
            cheatAction("next", "Next level", () => this.nextLevel()),
            cheatAction("pick", "Pick level...", () => this.openLevelPicker()),
            cheatAction("shuffle", "Shuffle map", () => {
              this.session.shuffle();
              this.drawMap();
              this.layout();
              this.updateHud();
            }),
          ]),
        ],
      };
    });
  }

  private cheatAndRefresh(kind: Parameters<TowerGuardSession["cheat"]>[0]): void {
    this.session.cheat(kind);
    this.updateHud();
    this.renderDynamic();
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
    const { x, y, boardW, boardH, width, height } = this.view;
    g.clear();

    /* Desktop wallpaper: navy checker behind the post window. */
    ditherFill(g, 0, 0, width, height, DESK, DESK_DEEP, DITHER.check50, 4);

    /* Defence post window: raised silver frame around a sunken field. */
    hardShadow(g, x - 8, y - 8, boardW + 16, boardH + 16, 3, INK);
    bevelRect(g, x - 8, y - 8, boardW + 16, boardH + 16, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    wellRect(g, x - 4, y - 4, boardW + 8, boardH + 8, DESK_DEEP, {
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });

    /* Ground grid: open cells on a 1px seam, road cells as dithered gravel. */
    for (let r = 0; r < ROWS; r += 1) {
      for (let c = 0; c < COLS; c += 1) {
        const x0 = Math.round(this.px(c * CELL));
        const y0 = Math.round(this.py(r * CELL));
        const x1 = Math.round(this.px((c + 1) * CELL));
        const y1 = Math.round(this.py((r + 1) * CELL));
        const w = x1 - x0;
        const cellH = y1 - y0;
        if (geometry.set.has(`${c},${r}`)) {
          ditherFill(g, x0, y0, w, cellH, ROAD, ROAD_LIGHT, DITHER.check25, 4);
        } else {
          const tone = (c + r) % 2 === 0 ? DESK : DESK_DEEP;
          pixelRect(g, x0 + 1, y0 + 1, w - 2, cellH - 2, tone);
        }
      }
    }

    /* Enemy route: a guard-rail line through the waypoint centres. */
    const lineSize = Math.max(1, Math.round(2 * scale));
    for (let i = 0; i < geometry.wp.length - 1; i += 1) {
      const a = geometry.wp[i]!;
      const b = geometry.wp[i + 1]!;
      pixelLine(g, this.px(a[0]), this.py(a[1]), this.px(b[0]), this.py(b[1]), ROAD_EDGE, lineSize);
    }

    /* Gates: the wave enters at START, the shared base sits at EXIT. */
    const start = geometry.wp[0];
    const end = geometry.wp[geometry.wp.length - 1];
    if (start) {
      const sx = Math.round(this.px(start[0]));
      const sy = Math.round(this.py(start[1]));
      this.drawGate(g, sx, sy, START_GATE, START_DEEP);
      this.mapTexts.push(this.mapLabel(sx + 10, sy - 30, "START", START_GATE, 0));
    }
    if (end) {
      const ex = Math.round(this.px(end[0]));
      const ey = Math.round(this.py(end[1]));
      this.drawGate(g, ex, ey, EXIT_GATE, EXIT_DEEP);
      this.drawLives(g, ex, ey + 18);
      this.mapTexts.push(this.mapLabel(ex - 10, ey - 30, "EXIT", EXIT_GATE, 1));
    }
  }

  private mapLabel(
    x: number,
    y: number,
    text: string,
    color: number,
    originX: number,
  ): Phaser.GameObjects.Text {
    const node = this.add.text(
      Math.round(clamp(x, this.view.x + 2, this.view.x + this.view.boardW - 2)),
      Math.round(clamp(y, this.view.y + 2, this.view.y + this.view.boardH - 16)),
      text,
      {
        ...pixelTextStyle(12, hex(color), { bold: true }),
        backgroundColor: hex(MIX.night),
        padding: { x: 3, y: 1 },
      },
    );
    node.setOrigin(originX, 0).setDepth(6);
    return node;
  }

  /** Battlemented gate block with a dark doorway. */
  private drawGate(
    g: Phaser.GameObjects.Graphics,
    cx: number,
    cy: number,
    wall: number,
    deep: number,
  ): void {
    const u = Math.max(2, Math.round(3 * this.view.scale));
    const x = Math.round(cx - u * 3);
    const y = Math.round(cy - u);
    pixelRect(g, x, y, u * 6, u * 4, wall);
    pixelRect(g, x, y + u * 3, u * 6, u, deep);
    pixelRect(g, x, y - u, u, u, wall);
    pixelRect(g, x + u, y - u, u, u, MIX.night);
    pixelRect(g, x + u * 2, y - u, u * 2, u, wall);
    pixelRect(g, x + u * 4, y - u, u, u, MIX.night);
    pixelRect(g, x + u * 5, y - u, u, u, wall);
    pixelRect(g, x + u * 2, y + u, u * 2, u * 2, MIX.night);
  }

  /** Shared base integrity as a segmented pip strip under the EXIT gate. */
  private drawLives(g: Phaser.GameObjects.Graphics, cx: number, cy: number): void {
    const state = this.session.state;
    const u = Math.max(2, Math.round(2 * this.view.scale));
    const perRow = 6;
    const rows = Math.max(1, Math.ceil(state.maxLives / perRow));
    const w = perRow * (u + 1) - 1;
    const x = Math.round(cx - w / 2);
    const y = Math.round(
      Math.min(cy, this.view.y + this.view.boardH - (rows * (u + 1) + 2)),
    );
    for (let i = 0; i < state.maxLives; i += 1) {
      const col = i % perRow;
      const row = Math.floor(i / perRow);
      pixelRect(g, x + col * (u + 1), y + row * (u + 1), u, u, i < state.lives ? LIFE : LIFE_LOST);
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
      const x = Math.round(this.px(tower.c * CELL + CELL / 2));
      const y = Math.round(this.py(tower.r * CELL + CELL / 2));
      const radius = Math.max(6, Math.round(13 * scale));
      pixelEllipse(g, x, y, radius, radius, MIX.night);
      pixelEllipseOutline(
        g,
        x,
        y,
        radius,
        radius,
        SEAT_INK[tower.owner] ?? C.accent,
        Math.max(1, Math.round(2 * scale)),
      );
      this.stampTower(g, tower.type, x, y, Math.max(1, Math.round(radius / 5.5)));
    }
  }

  private stampTower(
    g: Phaser.GameObjects.Graphics,
    type: TowerType,
    x: number,
    y: number,
    scale: number,
  ): void {
    const base = TOWER_INK[type];
    stampSprite(
      g,
      TOWER_SPRITES[type],
      { K: INK, A: base, F: base, W: PAPER, L: PAPER, D: shadeOf(base) },
      x,
      y,
      scale,
    );
  }

  private drawEnemies(): void {
    const g = this.enemyLayer;
    const scale = this.view.scale;
    g.clear();
    const geometry = geometryFor(this.session.state.waypoints);
    const spriteScale = Math.max(1, Math.round(scale * 1.2));
    for (const enemy of this.session.state.enemies) {
      const point = posAt(geometry, enemy.d);
      const x = Math.round(this.px(point.x));
      const y = Math.round(this.py(point.y));
      const radius = Math.max(
        4,
        Math.round((enemy.kind === "runner" ? 7 : enemy.kind === "tank" ? 12 : 9) * scale),
      );
      pixelEllipse(
        g,
        x,
        y + radius,
        Math.max(2, Math.round(radius * 0.8)),
        Math.max(1, Math.round(radius * 0.25)),
        MIX.night,
      );
      const base = ENEMY_INK[enemy.kind];
      stampSprite(
        g,
        ENEMY_SPRITES[enemy.kind],
        { K: INK, B: base, L: PAPER, D: shadeOf(base), W: PAPER },
        x,
        y,
        spriteScale,
      );
      if (enemy.slowT > 0) {
        for (const [dx, dy] of [
          [-1, -1],
          [1, -1],
          [-1, 1],
          [1, 1],
        ] as const) {
          pixelRect(g, x + dx * radius - 1, y + dy * radius - 1, 2, 2, SLOW);
        }
      }
      this.drawEnemyHp(g, x, y - radius - Math.max(6, Math.round(10 * scale)), enemy.hp / Math.max(1, enemy.maxHp));
    }
  }

  private drawEnemyHp(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    fraction: number,
  ): void {
    const pct = clamp(fraction, 0, 1);
    const segs = 4;
    const gap = 1;
    const segW = Math.max(2, Math.round(18 * this.view.scale / segs) - gap);
    const barW = segW * segs + gap * (segs - 1);
    const barX = Math.round(x - barW / 2);
    const barY = Math.round(y);
    const filled = Math.ceil(pct * segs);
    const color = pct > 0.5 ? LIFE : pct > 0.25 ? GOLD : C.danger;
    pixelRect(g, barX - 1, barY - 1, barW + 2, 5, INK);
    for (let i = 0; i < segs; i += 1) {
      pixelRect(g, barX + i * (segW + gap), barY, segW, 3, i < filled ? color : MIX.deepGray);
    }
  }

  private drawShots(): void {
    const g = this.shotLayer;
    const scale = this.view.scale;
    g.clear();
    const size = Math.max(1, Math.round(2 * scale));
    for (const fx of this.shots) {
      const k = clamp(fx.ttl / 280, 0, 1);
      const x1 = this.px(fx.shot.x1);
      const y1 = this.py(fx.shot.y1);
      const x2 = this.px(fx.shot.x2);
      const y2 = this.py(fx.shot.y2);
      const sx = x1 + (x2 - x1) * (1 - k);
      const sy = y1 + (y2 - y1) * (1 - k);
      pixelLine(g, sx, sy, x2, y2, snapToPalette(fx.shot.color), size);
      pixelRect(g, Math.round(x2) - 1, Math.round(y2) - 1, 2, 2, PAPER);
    }
  }

  private drawGhost(): void {
    const g = this.ghostLayer;
    const scale = this.view.scale;
    g.clear();
    const state = this.session.state;
    if (!this.cursorOn || state.over) return;
    const cx = Math.round(this.px(this.cursor.c * CELL + CELL / 2));
    const cy = Math.round(this.py(this.cursor.r * CELL + CELL / 2));

    if (this.hint) {
      const hx = Math.round(this.px(this.hint.c * CELL + CELL / 2));
      const hy = Math.round(this.py(this.hint.r * CELL + CELL / 2));
      const hr = Math.max(6, Math.round(18 * scale));
      pixelEllipseOutline(g, hx, hy, hr, hr, GOLD, 3);
    }

    const seat = this.session.online?.seat ?? 0;
    const tower = state.towers.find((entry) => entry.c === this.cursor.c && entry.r === this.cursor.r);
    if (this.tool === "sell") {
      if (tower && tower.owner === seat) {
        const sr = Math.max(6, Math.round(18 * scale));
        pixelEllipseOutline(g, cx, cy, sr, sr, C.danger, 2);
      }
      return;
    }
    const spec = TOWERS[this.tool];
    const affordable = state.gold[seat] >= towerCost(state, this.tool);
    const ok = canBuild(state, this.cursor.c, this.cursor.r) && affordable;
    const range = Math.max(4, Math.round(spec.range * scale));
    pixelEllipseOutline(g, cx, cy, range, range, TOWER_INK[this.tool], 1);
    this.stampTower(g, this.tool, cx, cy, Math.max(1, Math.round((13 * scale) / 5.5)));
    if (!ok) {
      const half = Math.max(4, Math.round((CELL / 2 - 2) * scale));
      const size = Math.max(1, Math.round(2 * scale));
      pixelLine(g, cx - half, cy - half, cx + half, cy + half, C.danger, size);
      pixelLine(g, cx - half, cy + half, cx + half, cy - half, C.danger, size);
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
    const y0 = this.view.y + this.view.boardH + 8;
    const gap = 4;
    const entries: readonly {
      id: string;
      label: string;
      sub: string;
      enabled: boolean;
      active: boolean;
    }[] = [
      ...TOWER_KEYS.map((type) => ({
        id: type,
        label: TOWERS[type].name,
        sub: `${towerCost(state, type)}g`,
        enabled: state.gold[seat] >= towerCost(state, type) && !state.over,
        active: this.tool === type,
      })),
      { id: "sell", label: "Sell", sub: "", enabled: !state.over, active: this.tool === "sell" },
      {
        id: "ready",
        label: state.phase === "wave" ? `Wave ${state.wave}` : state.ready[seat] ? "Ready!" : "Ready",
        sub: "",
        enabled: state.phase === "build" && !state.ready[seat] && !state.over,
        active: state.ready[seat],
      },
      {
        id: "speed",
        label: `${this.session.speed}x`,
        sub: "",
        enabled: !state.over,
        active: this.session.speed === 2,
      },
      { id: "hint", label: "Hint", sub: "", enabled: !state.over, active: false },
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

    /* Tool tray: raised silver strip, buttons bevelled inside it. */
    bevelRect(g, x0 - 6, y0 - 6, width + 12, TOOLBAR_H + 12, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });

    entries.forEach((entry, index) => {
      const x = Math.round(x0 + index * (buttonW + gap));
      const y = y0;
      const w = Math.round(buttonW);
      const h = TOOLBAR_H;
      this.buttons.push({
        id: entry.id,
        x,
        y,
        w,
        h,
        label: entry.label,
        enabled: entry.enabled,
        active: entry.active,
      });
      if (entry.active) {
        wellRect(g, x, y, w, h, MIX.silverLight, { thickness: 2 });
        pixelRect(g, x + 3, y + h - 5, w - 6, 2, C.accent);
      } else if (entry.enabled) {
        bevelRect(g, x, y, w, h, { fill: CHROME, thickness: 2 });
      } else {
        wellRect(g, x, y, w, h, MIX.silverLight, { thickness: 2 });
      }
      const color = entry.enabled || entry.active ? INK : MIX.inkMuted;
      const centerX = Math.round(x + w / 2);
      if (entry.sub) {
        this.uiTexts.push(
          this.add
            .text(centerX, y + 7, entry.label, pixelTextStyle(12, hex(color), { bold: true }))
            .setOrigin(0.5, 0),
        );
        this.uiTexts.push(
          this.add
            .text(centerX, y + 23, entry.sub, pixelTextStyle(12, hex(color)))
            .setOrigin(0.5, 0),
        );
      } else {
        this.uiTexts.push(
          this.add
            .text(centerX, y + 16, entry.label, pixelTextStyle(12, hex(color), { bold: true }))
            .setOrigin(0.5, 0),
        );
      }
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
      "Space build, Enter / E Ready, F speed 1x/2x, I hint.",
      "H help, C cheats, P pause, R new match, Esc close panel.",
      "Mouse: hover for range preview, click to build, right-click your own tower to sell.",
    ]),
    section("Mobile", [
      "Tap a free cell to build. The toolbar under the map picks towers, Sell, Ready, Speed and Hint.",
      "Use the D-pad to move the cursor and BUILD to place a tower; TOOL cycles the selected tower, READY starts the wave, HINT marks a good spot.",
    ]),
    section("Campaign", [
      "Levels 1-100 are the handcrafted legacy campaign, in their original order.",
      "Level 101+ is the deterministic endless generator.",
      "Best scores and unlocks live in gamespace.v2.tower-guard.",
    ]),
  );
}
