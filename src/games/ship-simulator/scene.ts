/*
 * Phaser view for Ship Simulator. All rules, sailing physics and scoring live
 * in logic.ts/session.ts; this file draws the sea, ship, falling rocks and
 * coins, and turns keyboard, pointer and touch-pad input into the legacy
 * left/right steering. HUD, dialogs, pause and the pad come from GameShell.
 *
 * Visuals follow the project's retro OS 9x pixel kit: VGA teal water in flat
 * bands with dithered seams, a stamped ship sprite, chunky reef/coin props and
 * a sunken radar well. Nothing here feeds back into the simulation.
 */
import Phaser from "phaser";
import {
  DITHER,
  MIX,
  VGA,
  bevelRect,
  cartridge,
  ditherEllipse,
  ditherFill,
  ditherPolygon,
  fillPolygon,
  hardShadow,
  hex,
  pixelEllipse,
  pixelEllipseOutline,
  pixelLine,
  pixelRect,
  pixelTextStyle,
  stampSprite,
  wellRect,
} from "../../engine/pixel";
import { cheatAction, cheatNumber, cheatSection } from "../../shell/CheatMenu";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import {
  MAX_LEVEL,
  SHIP_Y,
  VIEW_H,
  VIEW_W,
  type ObstacleType,
  type ShipInput,
  clamp,
  clampLevel,
} from "./logic";
import { CAMPAIGN_LEVELS, levelLabel } from "./levels";
import { ShipSimulatorSession, type ShipResult } from "./session";

const C = cartridge("ship-simulator");
const BACKGROUND = C.fieldDeep;

/* Sea, props and vehicle colours, all VGA steps. */
const SEA = VGA.teal;
const SEA_DEEP = MIX.deepTeal;
const SEA_NAVY = VGA.navy;
const WAVE = VGA.cyan;
const FOAM = VGA.white;
const RADAR_SCREEN = MIX.night;
const RADAR_GRID = MIX.deepTeal;

const HUD_INTERVAL_MS = 100;
const RESULT_DELAY_MS = 420;

/* ------------------------------- sprite art ------------------------------- */

const SHIP_PALETTE = {
  H: MIX.deepMaroon,
  L: MIX.brown,
  K: MIX.brownLight,
  D: VGA.black,
  C: VGA.silver,
  W: VGA.white,
  w: VGA.navy,
  F: VGA.red,
  A: VGA.yellow,
  M: VGA.black,
} as const;

/** Top-down vessel, bow up: 20x24 art pixels stamped at 2x. */
const SHIP_ROWS = [
  ".........AM.........",
  ".........MM.........",
  "........HMMH........",
  "........HLLH........",
  ".......HHLLHH.......",
  ".......HLLLLH.......",
  "......HHLLLLHH......",
  "......HLLLLLLH......",
  ".....HHLLLLLLHH.....",
  ".....HLLLLLLLLH.....",
  "....HHLLKKKKLLHH....",
  "....HLLLKKKKLLLH....",
  "....HLLCCCCCCLLH....",
  "....HLLCWWWWCLLH....",
  "....HLLCWwwWCLLH....",
  "....HLLCWWWWCLLH....",
  "....HLLCCCCCCLLH....",
  "....HLLLFFFFLLLH....",
  "....HLLLLFFLLLLH....",
  ".....HLLLLLLLLH.....",
  ".....HHLLLLLLHH.....",
  "......HDDDDDDH......",
  ".......HDDDDH.......",
  "........HDDH........",
] as const;

const ROCK_PALETTE = {
  B: VGA.gray,
  L: MIX.silverLight,
  G: VGA.green,
  D: MIX.inkMuted,
} as const;

/** 12x9 reef boulder stamped at 2x. */
const ROCK_ROWS = [
  "....BBBB....",
  "..BBLLLLBB..",
  ".BLLBBBBLLB.",
  "BBLBBGGGBLBB",
  "BBBBGGGBBBBB",
  "BBDBBBBBDBBB",
  ".BBDDDDDDBB.",
  "..BBDDDDBB..",
  "...BBBBBB...",
] as const;

/** 5x7 dollar mark stamped into the coin face. */
const COIN_GLYPH = [
  "..#..",
  ".###.",
  "#.#..",
  ".###.",
  "..#.#",
  ".###.",
  "..#..",
] as const;

const COIN_GLYPH_PALETTE = { "#": VGA.olive } as const;

const POP_DIRS: ReadonlyArray<readonly [number, number]> = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [1, 1],
  [-1, -1],
  [1, -1],
  [-1, 1],
];

interface WorldMetrics {
  originX: number;
  originY: number;
  scale: number;
}

interface Pop {
  x: number;
  y: number;
  t: number;
  max: number;
  col: number;
}

interface ObstacleSnapshot {
  x: number;
  y: number;
  type: ObstacleType;
}

export interface ShipSceneHooks {
  onHelp: () => void;
}

export class ShipSimulatorScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: ShipSceneHooks;
  private readonly session: ShipSimulatorSession;

  private world: Phaser.GameObjects.Container | null = null;
  private seaG: Phaser.GameObjects.Graphics | null = null;
  private obstacleG: Phaser.GameObjects.Graphics | null = null;
  private shipG: Phaser.GameObjects.Graphics | null = null;
  private barG: Phaser.GameObjects.Graphics | null = null;
  private introG: Phaser.GameObjects.Graphics | null = null;
  private overlayG: Phaser.GameObjects.Graphics | null = null;
  private overlayDim: Phaser.GameObjects.Rectangle | null = null;
  private introTitle: Phaser.GameObjects.Text | null = null;
  private introNote: Phaser.GameObjects.Text | null = null;
  private overlayTitle: Phaser.GameObjects.Text | null = null;
  private overlaySub: Phaser.GameObjects.Text | null = null;

  private metrics: WorldMetrics = { originX: 0, originY: 0, scale: 1 };
  private readonly keys = { left: false, right: false };
  private pointerDown = false;
  private pointerDir = 0;
  private padVisible = false;
  private waveTime = 0;
  private heading = 0;
  private hudAccumulator = 0;

  private readonly pops: Pop[] = [];
  private lastObstacles = new Map<number, ObstacleSnapshot>();
  private lastLives = -1;
  private hitFlash = 0;

  private resultPending: ShipResult | null = null;
  private resultScheduled = false;
  private resultTimer: Phaser.Time.TimerEvent | null = null;

  constructor(shell: GameShell, hooks: ShipSceneHooks) {
    super("ship-simulator");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new ShipSimulatorSession({
      onHud: () => this.updateHud(),
      onResult: (result) => this.handleResult(result),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(BACKGROUND);
    this.world = this.add.container(0, 0);
    this.seaG = this.add.graphics();
    this.obstacleG = this.add.graphics();
    this.shipG = this.add.graphics();
    this.barG = this.add.graphics();
    this.introG = this.add.graphics();
    this.overlayG = this.add.graphics();

    this.introTitle = this.add
      .text(0, 0, "", pixelTextStyle(24, hex(VGA.white), { family: "display" }))
      .setOrigin(0.5)
      .setShadow(1, 1, "#000000", 0, true, true);
    this.introNote = this.add
      .text(0, 0, "", {
        ...pixelTextStyle(14, hex(VGA.cyan)),
        align: "center",
        wordWrap: { width: 520 },
      })
      .setOrigin(0.5)
      .setShadow(1, 1, "#000000", 0, true, true);

    this.overlayDim = this.add
      .rectangle(VIEW_W / 2, VIEW_H / 2, VIEW_W, VIEW_H, VGA.black)
      .setAlpha(0.62)
      .setVisible(false);
    this.overlayTitle = this.add
      .text(0, 0, "", pixelTextStyle(32, hex(VGA.white), { family: "display" }))
      .setOrigin(0.5);
    this.overlaySub = this.add
      .text(0, 0, "", pixelTextStyle(16, hex(VGA.black)))
      .setOrigin(0.5);

    this.world.add([
      this.seaG,
      this.obstacleG,
      this.shipG,
      this.barG,
      this.introG,
      this.introTitle,
      this.introNote,
      this.overlayDim,
      this.overlayG,
      this.overlayTitle,
      this.overlaySub,
    ]);

    this.padVisible = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
    this.shell.setPadsVisible(this.padVisible);

    this.layout();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.session.start(this.session.unlocked);
    this.updateHud();

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.input.off("pointerdown", this.handlePointerDown, this);
      this.input.off("pointermove", this.handlePointerMove, this);
      this.input.off("pointerup", this.handlePointerUp, this);
      this.input.off("pointerupoutside", this.handlePointerUp, this);
      this.input.keyboard?.off("keydown", this.handleKeyDown, this);
      this.input.keyboard?.off("keyup", this.handleKeyUp, this);
      this.cancelResult();
    });
  }

  update(_time: number, delta: number): void {
    const dt = Math.min(0.1, delta / 1000);
    this.waveTime += dt;
    this.pollPad();
    const frozen = this.shell.isPaused() || this.shell.isDialogOpen();
    const input = this.inputState();
    this.heading = input.left === input.right ? 0 : input.left ? -1 : 1;
    if (!frozen) this.session.advance(dt, input);
    this.stepEffects(dt);
    this.render();
    this.hudAccumulator += delta;
    if (this.hudAccumulator >= HUD_INTERVAL_MS) {
      this.hudAccumulator = 0;
      this.updateHud();
    }
  }

  /* ------------------------------ public API ------------------------------ */

  setPaused(paused: boolean): void {
    this.session.pause(paused);
    if (paused) {
      this.keys.left = false;
      this.keys.right = false;
      this.pointerDown = false;
      this.scene.pause();
    } else {
      this.scene.resume();
    }
  }

  restartLevel(): void {
    this.closeDialogs();
    this.cancelResult();
    this.resetEffects();
    this.session.restart();
    this.updateHud();
  }

  nextLevel(): void {
    this.closeDialogs();
    this.cancelResult();
    this.resetEffects();
    this.session.next();
    this.updateHud();
  }

  jumpToLevel(index: number): void {
    if (!Number.isFinite(index)) return;
    this.closeDialogs();
    this.cancelResult();
    this.resetEffects();
    this.session.start(clampLevel(index));
    this.updateHud();
  }

  toggleHelp(): void {
    if (this.shell.isDialogOpen("help")) {
      this.shell.hideDialog("help");
      return;
    }
    if (this.shell.isDialogOpen("result")) return;
    this.hooks.onHelp();
  }

  showCheats(): void {
    if (this.shell.isDialogOpen("cheats")) {
      this.shell.hideDialog("cheats");
      return;
    }
    if (this.shell.isDialogOpen("help")) return;
    this.shell.showCheats(() => ({
      note: "Solo only. Any cheat disables best-score saving for this run.",
      sections: [
        cheatSection("run", "Run", [
          cheatAction("life", "Extra life", () => {
            this.session.addLife();
            this.updateHud();
          }),
          cheatAction("skip", "Skip mission", () => {
            this.shell.hideDialog("cheats");
            this.session.skipLevel();
            this.updateHud();
          }),
        ]),
        cheatSection("level", "Level", [
          cheatAction("prev", "Previous level", () => {
            this.shell.hideDialog("cheats");
            this.jumpToLevel(this.session.levelIndex - 1);
          }),
          cheatAction("next", "Next level", () => {
            this.shell.hideDialog("cheats");
            this.jumpToLevel(this.session.levelIndex + 1);
          }),
          cheatNumber(
            "jump",
            "Load level",
            this.session.levelIndex,
            (value) => {
              const index = Math.floor(value);
              if (!Number.isFinite(index) || index < 1) return;
              this.shell.hideDialog("cheats");
              this.jumpToLevel(index);
            },
            { min: 1, max: MAX_LEVEL },
          ),
        ]),
      ],
    }));
  }

  /* -------------------------------- input -------------------------------- */

  private bindInput(): void {
    this.input.on("pointerdown", this.handlePointerDown, this);
    this.input.on("pointermove", this.handlePointerMove, this);
    this.input.on("pointerup", this.handlePointerUp, this);
    this.input.on("pointerupoutside", this.handlePointerUp, this);
    this.input.mouse?.disableContextMenu();
    this.input.keyboard?.on("keydown", this.handleKeyDown, this);
    this.input.keyboard?.on("keyup", this.handleKeyUp, this);
  }

  private localX(pointer: Phaser.Input.Pointer): number {
    return (pointer.x - this.metrics.originX) / this.metrics.scale;
  }

  private localY(pointer: Phaser.Input.Pointer): number {
    return (pointer.y - this.metrics.originY) / this.metrics.scale;
  }

  private handlePointerDown(pointer: Phaser.Input.Pointer): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    const x = this.localX(pointer);
    const y = this.localY(pointer);
    if (x < 0 || x > VIEW_W || y < 0 || y > VIEW_H) return;
    this.pointerDown = true;
    this.pointerDir = x < VIEW_W / 2 ? -1 : 1;
  }

  private handlePointerMove(pointer: Phaser.Input.Pointer): void {
    if (!this.pointerDown) return;
    this.pointerDir = this.localX(pointer) < VIEW_W / 2 ? -1 : 1;
  }

  private handlePointerUp(): void {
    this.pointerDown = false;
    this.pointerDir = 0;
  }

  private handleKeyDown(event: KeyboardEvent): void {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) return;
    if (event.code === "ArrowLeft" || event.code === "KeyA") {
      this.keys.left = true;
      event.preventDefault();
      return;
    }
    if (event.code === "ArrowRight" || event.code === "KeyD") {
      this.keys.right = true;
      event.preventDefault();
      return;
    }
    if (event.repeat) return;
    switch (event.code) {
      case "KeyH":
        event.preventDefault();
        this.toggleHelp();
        break;
      case "KeyR":
        event.preventDefault();
        this.restartLevel();
        break;
      case "Enter":
        if (this.shell.isDialogOpen("result")) {
          event.preventDefault();
          if (this.session.phase === "won") this.nextLevel();
          else this.restartLevel();
        }
        break;
      default:
        break;
    }
  }

  private handleKeyUp(event: KeyboardEvent): void {
    if (event.code === "ArrowLeft" || event.code === "KeyA") this.keys.left = false;
    if (event.code === "ArrowRight" || event.code === "KeyD") this.keys.right = false;
  }

  private pollPad(): void {
    if (this.shell.consumePress(0, "restart")) this.restartLevel();
  }

  private inputState(): ShipInput {
    return {
      left:
        this.keys.left ||
        this.shell.isControlDown(0, "left") ||
        (this.pointerDown && this.pointerDir < 0),
      right:
        this.keys.right ||
        this.shell.isControlDown(0, "right") ||
        (this.pointerDown && this.pointerDir > 0),
    };
  }

  private closeDialogs(): void {
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.shell.hideDialog("result");
  }

  /* -------------------------------- layout -------------------------------- */

  private layout(): void {
    const { width, height } = this.scale;
    const margin = 8;
    const padReserve = this.padVisible ? Math.min(130, height * 0.22) : 0;
    const availableW = Math.max(120, width - margin * 2);
    const availableH = Math.max(160, height - margin * 2 - padReserve);
    const scale = clamp(Math.min(availableW / VIEW_W, availableH / VIEW_H), 0.1, 4);
    this.metrics = {
      originX: (width - VIEW_W * scale) / 2,
      originY: margin + Math.max(0, (availableH - VIEW_H * scale) / 2),
      scale,
    };
    this.world?.setPosition(this.metrics.originX, this.metrics.originY);
    this.world?.setScale(scale);
  }

  /* -------------------------------- rendering -------------------------------- */

  private render(): void {
    this.trackObstacles();
    this.drawSea();
    this.drawObstacles();
    this.drawShip();
    this.drawPanels();
    this.drawOverlay();
  }

  /** Flat VGA water bands with dithered seams, stepped waves and shore props. */
  private drawSea(): void {
    const g = this.seaG;
    if (!g) return;
    g.clear();

    pixelRect(g, 0, 0, VIEW_W, VIEW_H, SEA);
    pixelRect(g, 0, 0, VIEW_W, 72, SEA_DEEP);
    ditherFill(g, 0, 72, VIEW_W, 4, SEA_DEEP, SEA, DITHER.check50, 2);
    ditherFill(g, 0, 332, VIEW_W, 4, SEA, SEA_DEEP, DITHER.check50, 2);
    pixelRect(g, 0, 336, VIEW_W, VIEW_H - 336, SEA_DEEP);
    ditherFill(g, 0, 492, VIEW_W, 6, SEA_DEEP, SEA_NAVY, DITHER.check50, 2);
    pixelRect(g, 0, 498, VIEW_W, VIEW_H - 498, SEA_NAVY);

    this.drawWaves(g);
    this.drawSeaProps(g);
    if (this.hitFlash > 0) this.drawHitFlash(g);
  }

  /** Dashed crest lines in fixed 2px rows; each row drifts in whole steps. */
  private drawWaves(g: Phaser.GameObjects.Graphics): void {
    for (let i = 0; i < 16; i += 1) {
      const y = Math.round(((this.waveTime * 18 + i * 34) % (VIEW_H + 24)) - 12);
      const drift = Math.round((this.waveTime * 7 + i * 19) % 48);
      for (let x = -48 + drift; x < VIEW_W; x += 96) {
        const slot = Math.floor(x / 96);
        const step = (((slot + i) % 3) + 3) % 3;
        const len = 24 + step * 10;
        const yy = y + ((((slot + i) % 2) + 2) % 2) * 2;
        const foam = (((slot + i) % 5) + 5) % 5 === 0;
        pixelRect(g, x, yy, len, 2, foam ? FOAM : WAVE);
        pixelRect(g, x + 6, yy + 2, Math.max(4, len - 16), 1, SEA_DEEP);
      }
    }
    for (let i = 0; i < 20; i += 1) {
      if ((Math.floor(this.waveTime * 3) + i) % 6 !== 0) continue;
      pixelRect(g, (i * 149 + 37) % VIEW_W, (i * 83 + 61) % VIEW_H, 2, 1, FOAM);
    }
  }

  private drawSeaProps(g: Phaser.GameObjects.Graphics): void {
    this.drawIsland(g);
    this.drawLighthouse(g);
    this.drawBuoy(g);
  }

  /** Stepped island silhouette with a palm and a short pier. */
  private drawIsland(g: Phaser.GameObjects.Graphics): void {
    const shore = 92;
    const shape: Array<[number, number]> = [
      [16, shore],
      [40, 82],
      [62, 78],
      [80, 66],
      [108, 62],
      [132, 66],
      [158, 71],
      [182, 74],
      [206, 80],
      [232, shore],
    ];
    fillPolygon(g, shape, MIX.deepOlive);
    pixelLine(g, 62, 78, 80, 66, VGA.olive, 2);
    pixelLine(g, 80, 66, 108, 62, VGA.olive, 2);
    pixelLine(g, 108, 62, 132, 66, VGA.olive, 2);
    ditherFill(g, 16, shore - 2, 216, 4, MIX.deepOlive, SEA_DEEP, DITHER.check50, 2);

    pixelLine(g, 96, 62, 100, 44, MIX.brown, 2);
    pixelLine(g, 100, 44, 88, 38, VGA.green, 2);
    pixelLine(g, 100, 44, 112, 38, VGA.green, 2);
    pixelLine(g, 100, 44, 96, 32, VGA.green, 1);
    pixelLine(g, 100, 44, 106, 32, VGA.green, 1);

    pixelRect(g, 196, 88, 62, 4, MIX.brown);
    pixelRect(g, 196, 88, 62, 1, MIX.brownLight);
    for (let i = 0; i < 4; i += 1) pixelRect(g, 202 + i * 15, 92, 2, 8, MIX.deepMaroon);
  }

  /** Striped tower with a stepped roof and a dithered sweeping beam. */
  private drawLighthouse(g: Phaser.GameObjects.Graphics): void {
    const lx = VIEW_W - 210;
    const base = 100;
    pixelEllipse(g, lx, base, 26, 8, MIX.inkMuted);
    pixelEllipse(g, lx, base - 2, 20, 5, VGA.gray);

    const sections: ReadonlyArray<readonly [number, number, number]> = [
      [76, 98, 8],
      [58, 76, 6],
      [44, 58, 5],
    ];
    for (const [top, bottom, half] of sections) {
      pixelRect(g, lx - half, top, half * 2, bottom - top, VGA.white);
      for (let y = top; y < bottom; y += 12) {
        pixelRect(g, lx - half, y, half * 2, Math.min(6, bottom - y), VGA.red);
      }
      pixelRect(g, lx - half, top, 1, bottom - top, VGA.black);
      pixelRect(g, lx + half - 1, top, 1, bottom - top, VGA.black);
    }

    pixelRect(g, lx - 6, 34, 12, 10, VGA.black);
    pixelRect(g, lx - 4, 35, 8, 8, VGA.yellow);
    pixelRect(g, lx - 2, 37, 4, 4, VGA.white);
    fillPolygon(
      g,
      [
        [lx - 8, 34],
        [lx + 8, 34],
        [lx, 26],
      ],
      VGA.red,
    );

    if (Math.floor(this.waveTime / 2) % 2 === 0) {
      const dir = Math.floor(this.waveTime / 4) % 2 === 0 ? -1 : 1;
      const end = lx + dir * 180;
      const points: Array<[number, number]> = [
        [lx + dir * 5, 38],
        [lx + dir * 5, 46],
        [end, 54],
        [end, 28],
      ];
      ditherPolygon(g, points, VGA.yellow, { rowStep: 4, period: 8, duty: 4 });
    }
  }

  private drawBuoy(g: Phaser.GameObjects.Graphics): void {
    const bx = 660;
    const bob = Math.round(Math.sin(this.waveTime * 2.4));
    const by = 224 + bob;
    pixelEllipse(g, bx, by + 4, 8, 3, SEA_NAVY);
    pixelRect(g, bx - 4, by - 2, 8, 5, VGA.maroon);
    pixelRect(g, bx - 3, by - 10, 6, 8, VGA.red);
    pixelRect(g, bx - 3, by - 6, 6, 2, VGA.white);
    pixelRect(g, bx - 2, by - 14, 4, 4, VGA.red);
    pixelRect(g, bx - 1, by - 19, 2, 5, VGA.gray);
    const lit = Math.floor(this.waveTime * 2) % 2 === 0;
    pixelRect(g, bx - 1, by - 20, 2, 2, lit ? VGA.yellow : MIX.deepOlive);
    if (lit) ditherEllipse(g, bx, by - 19, 4, 4, VGA.yellow, { cellX: 2, cellY: 2 });
  }

  /** Red edge flash, quantised to quarter steps - no smooth fade. */
  private drawHitFlash(g: Phaser.GameObjects.Graphics): void {
    const step = Math.ceil((this.hitFlash / 0.5) * 4) / 4;
    g.fillStyle(C.danger, step * 0.7);
    g.fillRect(0, 0, VIEW_W, 6);
    g.fillRect(0, VIEW_H - 6, VIEW_W, 6);
    g.fillRect(0, 0, 6, VIEW_H);
    g.fillRect(VIEW_W - 6, 0, 6, VIEW_H);
  }

  private drawObstacles(): void {
    const g = this.obstacleG;
    if (!g) return;
    g.clear();
    const run = this.session.run;
    if (run) {
      for (const obs of run.obstacles) {
        const x = Math.round(obs.x * VIEW_W);
        const y = Math.round(obs.y * VIEW_H);
        if (y < -40 || y > VIEW_H + 40) continue;
        if (obs.type === "rock") this.drawRock(g, x, y);
        else this.drawCoin(g, x, y, obs.id);
      }
    }
    this.drawPops(g);
  }

  private drawRock(g: Phaser.GameObjects.Graphics, x: number, y: number): void {
    ditherEllipse(g, x, y + 10, 12, 4, VGA.black);
    stampSprite(g, ROCK_ROWS, ROCK_PALETTE, x, y, 2);
  }

  private drawCoin(g: Phaser.GameObjects.Graphics, x: number, y: number, id: number): void {
    // Stepped face flip: wide, three-quarter, edge, three-quarter.
    const phase = Math.floor(this.waveTime * 5 + id) % 4;
    const rx = phase === 2 ? 4 : phase === 1 || phase === 3 ? 7 : 10;
    ditherEllipse(g, x, y + 12, 8, 3, VGA.black);
    pixelEllipse(g, x, y, rx, 10, VGA.yellow);
    pixelEllipseOutline(g, x, y, rx, 10, MIX.deepOlive, 2);
    if (rx >= 7) {
      pixelRect(g, x - Math.max(1, rx - 6), y - 6, 2, 4, VGA.white);
      stampSprite(g, COIN_GLYPH, COIN_GLYPH_PALETTE, x, y + 1, 1);
    }
  }

  private drawPops(g: Phaser.GameObjects.Graphics): void {
    for (const pop of this.pops) {
      const k = pop.t / pop.max;
      const reach = Math.max(4, Math.round((8 + k * 26) / 4) * 4);
      const color = k < 0.5 ? pop.col : VGA.white;
      for (const [dx, dy] of POP_DIRS) {
        pixelRect(g, pop.x + dx * reach, pop.y + dy * reach, 2, 2, color);
      }
    }
  }

  /** Chunky stamped vessel with a stepped wake and bow spray. */
  private drawShip(): void {
    const g = this.shipG;
    if (!g) return;
    g.clear();
    const run = this.session.run;
    const x = Math.round((run?.shipX ?? 0.5) * VIEW_W);
    const bob = Math.round(Math.sin(this.waveTime * 3.2));
    const y = SHIP_Y + bob;

    const wobble = Math.round(Math.sin(this.waveTime * 4.2) * 2);
    for (let i = 0; i < 7; i += 1) {
      const wy = y + 20 + i * 5;
      const half = 4 + i * 3;
      pixelRect(g, x - half + wobble, wy, 5, 2, FOAM);
      pixelRect(g, x + half - 5 - wobble, wy, 5, 2, FOAM);
      if (i % 2 === 0) {
        pixelRect(g, x - half - 6 + wobble, wy + 2, 3, 1, WAVE);
        pixelRect(g, x + half + 3 - wobble, wy + 2, 3, 1, WAVE);
      }
    }

    ditherEllipse(g, x, y + 18, 24, 6, SEA_NAVY);
    stampSprite(g, SHIP_ROWS, SHIP_PALETTE, x, y, 2);

    if (this.heading !== 0) {
      const side = this.heading;
      pixelRect(g, x + side * 20, y - 16, 4, 2, FOAM);
      pixelRect(g, x + side * 24, y - 12, 3, 2, WAVE);
    }
  }

  private drawPanels(): void {
    const g = this.barG;
    if (!g) return;
    g.clear();
    this.drawTargetBar(g);
    this.drawRadar(g);
  }

  /** Mission progress as a segmented bar inside a sunken white well. */
  private drawTargetBar(g: Phaser.GameObjects.Graphics): void {
    const run = this.session.run;
    if (!run) return;
    const frac = clamp(run.score / Math.max(1, run.cfg.targetScore), 0, 1);
    const x = 14;
    const y = 14;
    const w = 248;
    const h = 28;
    hardShadow(g, x, y, w, h, 2);
    bevelRect(g, x, y, w, h, {
      fill: VGA.silver,
      light: VGA.white,
      dark: MIX.inkMuted,
      thickness: 2,
    });
    wellRect(g, x + 4, y + 4, w - 8, h - 8, VGA.white, {
      thickness: 2,
      dark: VGA.gray,
      light: VGA.white,
    });

    const ix = x + 8;
    const iy = y + 8;
    const iw = w - 16;
    const ih = h - 16;
    const segments = 29;
    const segW = 7;
    const lit = Math.round(segments * frac);
    for (let i = 0; i < segments; i += 1) {
      const sx = ix + i * (segW + 1);
      const color = i < lit ? (frac >= 1 ? C.reward : VGA.navy) : MIX.silverLight;
      pixelRect(g, sx, iy, segW, ih, color);
    }
    if (frac > 0) {
      pixelRect(g, ix + Math.min(iw - 2, Math.round(iw * frac)), iy - 2, 2, ih + 4, C.danger);
    }
  }

  /** Sunken radar well: compass rings, a stepped sweep, threat blips and the ship. */
  private drawRadar(g: Phaser.GameObjects.Graphics): void {
    const size = 88;
    const x = VIEW_W - size - 14;
    const y = 14;
    hardShadow(g, x, y, size, size, 2);
    bevelRect(g, x, y, size, size, {
      fill: VGA.silver,
      light: VGA.white,
      dark: MIX.inkMuted,
      thickness: 2,
    });
    wellRect(g, x + 4, y + 4, size - 8, size - 8, RADAR_SCREEN, {
      thickness: 2,
      dark: VGA.black,
      light: MIX.inkMuted,
    });

    const cx = x + size / 2;
    const cy = y + size / 2 + 2;
    const r = 32;
    pixelLine(g, cx - r, cy, cx + r, cy, RADAR_GRID, 1);
    pixelLine(g, cx, cy - r, cx, cy + r, RADAR_GRID, 1);
    pixelEllipseOutline(g, cx, cy, r, r, RADAR_GRID, 1);
    pixelEllipseOutline(g, cx, cy, Math.round(r / 2), Math.round(r / 2), RADAR_GRID, 1);
    for (let i = -r + 4; i <= r - 4; i += 8) {
      const tall = i % 24 === 0;
      pixelRect(g, cx + i, cy - r, 1, tall ? 4 : 2, RADAR_GRID);
      pixelRect(g, cx + i, cy + r - (tall ? 4 : 2), 1, tall ? 4 : 2, RADAR_GRID);
    }

    const angle = this.waveTime * 1.8;
    const length = r - 2;
    pixelLine(
      g,
      cx,
      cy,
      Math.round(cx + Math.cos(angle) * length),
      Math.round(cy + Math.sin(angle) * length),
      C.accent,
      2,
    );
    for (let i = 1; i <= 3; i += 1) {
      const a = angle - i * 0.22;
      const rr = length - i * 3;
      pixelRect(
        g,
        Math.round(cx + Math.cos(a) * rr),
        Math.round(cy + Math.sin(a) * rr),
        2,
        2,
        RADAR_GRID,
      );
    }

    const run = this.session.run;
    if (run) {
      for (const obs of run.obstacles) {
        const bx = Math.round(cx + (obs.x - run.shipX) * r * 1.7);
        const by = Math.round(cy + (obs.y - SHIP_Y / VIEW_H) * r * 1.2);
        const dx = bx - cx;
        const dy = by - cy;
        if (dx * dx + dy * dy > r * r) continue;
        pixelRect(g, bx - 1, by - 1, 2, 2, obs.type === "coin" ? VGA.yellow : C.danger);
      }
    }

    const tilt = this.heading * 6;
    fillPolygon(
      g,
      [
        [cx + tilt, cy - 9],
        [cx - 4, cy + 5],
        [cx + 4, cy + 5],
      ],
      VGA.white,
    );
    pixelRect(g, cx - 1, cy + 5, 2, 3, C.danger);
  }

  private drawOverlay(): void {
    const run = this.session.run;
    const dim = this.overlayDim;
    const g = this.overlayG;
    const title = this.overlayTitle;
    const sub = this.overlaySub;
    const introG = this.introG;
    const introTitle = this.introTitle;
    const introNote = this.introNote;
    if (!dim || !g || !title || !sub || !introG || !introTitle || !introNote) return;

    introG.clear();
    g.clear();

    if (!run) {
      dim.setVisible(false);
      title.setVisible(false);
      sub.setVisible(false);
      introTitle.setVisible(false);
      introNote.setVisible(false);
      return;
    }

    const finished = run.isWin || run.isGameOver;

    if (!finished && run.elapsed < 2) {
      const w = 560;
      const h = 76;
      const x = Math.round(VIEW_W / 2 - w / 2);
      const y = Math.round(VIEW_H / 2 - 40 - h / 2);
      hardShadow(introG, x, y, w, h, 3);
      bevelRect(introG, x, y, w, h, {
        fill: VGA.navy,
        light: VGA.cyan,
        dark: VGA.black,
        thickness: 2,
      });
      ditherFill(introG, x + 2, y + h - 6, w - 4, 4, VGA.navy, MIX.deepNavy, DITHER.check50, 2);
      introTitle
        .setVisible(true)
        .setText(`Level ${this.session.levelIndex} \u00b7 ${run.def.name}`)
        .setPosition(VIEW_W / 2, y + 26);
      introNote
        .setVisible(true)
        .setText(run.def.note)
        .setPosition(VIEW_W / 2, y + 52);
    } else {
      introTitle.setVisible(false);
      introNote.setVisible(false);
    }

    if (finished) {
      dim.setVisible(true);
      const w = 420;
      const h = 156;
      const x = Math.round(VIEW_W / 2 - w / 2);
      const y = Math.round(VIEW_H / 2 - h / 2);
      hardShadow(g, x, y, w, h, 3);
      bevelRect(g, x, y, w, h, {
        fill: VGA.silver,
        light: VGA.white,
        dark: MIX.inkMuted,
        thickness: 2,
      });
      pixelRect(g, x + 3, y + 3, w - 6, 38, VGA.navy);
      wellRect(g, x + 10, y + 47, w - 20, h - 58, VGA.white, {
        thickness: 2,
        dark: VGA.gray,
        light: VGA.white,
      });
      title
        .setVisible(true)
        .setText(run.isWin ? "LEVEL CLEAR" : "GAME OVER")
        .setPosition(VIEW_W / 2, y + 22);
      sub
        .setVisible(true)
        .setText(`SCORE ${run.score}`)
        .setPosition(VIEW_W / 2, y + 47 + (h - 58) / 2);
    } else {
      dim.setVisible(false);
      title.setVisible(false);
      sub.setVisible(false);
    }
  }

  /* --------------------------------- effects -------------------------------- */

  /** Diffs obstacle ids and lives between frames; purely cosmetic feedback. */
  private trackObstacles(): void {
    const run = this.session.run;
    const next = new Map<number, ObstacleSnapshot>();
    if (run) {
      for (const obs of run.obstacles) next.set(obs.id, { x: obs.x, y: obs.y, type: obs.type });
      for (const [id, prev] of this.lastObstacles) {
        if (next.has(id)) continue;
        if (Math.abs(prev.y * VIEW_H - SHIP_Y) > 70) continue;
        this.pops.push({
          x: Math.round(prev.x * VIEW_W),
          y: Math.round(prev.y * VIEW_H),
          t: 0,
          max: 0.42,
          col: prev.type === "coin" ? VGA.yellow : C.danger,
        });
      }
      if (this.lastLives >= 0 && run.lives < this.lastLives) this.hitFlash = 0.5;
      this.lastLives = run.lives;
    } else {
      this.lastLives = -1;
    }
    this.lastObstacles = next;
  }

  private stepEffects(dt: number): void {
    if (this.hitFlash > 0) this.hitFlash = Math.max(0, this.hitFlash - dt);
    for (let i = this.pops.length - 1; i >= 0; i -= 1) {
      const pop = this.pops[i];
      if (!pop) continue;
      pop.t += dt;
      if (pop.t >= pop.max) this.pops.splice(i, 1);
    }
  }

  private resetEffects(): void {
    this.pops.length = 0;
    this.lastObstacles.clear();
    this.lastLives = -1;
    this.hitFlash = 0;
  }

  /* ---------------------------------- HUD ---------------------------------- */

  private updateHud(): void {
    const session = this.session;
    const run = session.run;
    this.shell.setChip("level", levelLabel(session.levelIndex));
    this.shell.setChip("score", String(run?.score ?? 0));
    this.shell.setChip("target", String(session.level.target.score));
    this.shell.setChip(
      "time",
      String(run ? Math.max(0, Math.ceil(run.cfg.timeLimit - run.elapsed)) : session.level.timeLimitSec),
    );
    this.shell.setChip("lives", String(run?.lives ?? session.level.lives));
    this.shell.setChip("best", String(session.bestScore));
  }

  /* --------------------------------- results --------------------------------- */

  private handleResult(result: ShipResult): void {
    this.updateHud();
    this.resultPending = result;
    if (this.resultScheduled) return;
    this.resultScheduled = true;
    this.resultTimer = this.time.delayedCall(RESULT_DELAY_MS, () => {
      this.resultTimer = null;
      this.resultScheduled = false;
      const pending = this.resultPending;
      this.resultPending = null;
      if (pending) this.showResult(pending);
    });
  }

  private showResult(result: ShipResult): void {
    const endless = result.level > CAMPAIGN_LEVELS;
    const title = result.win
      ? endless
        ? `Endless ${result.level - CAMPAIGN_LEVELS} clear`
        : result.campaignComplete
          ? "Campaign complete!"
          : `Level ${result.level} clear`
      : endless
        ? `Endless ${result.level - CAMPAIGN_LEVELS} failed`
        : "Mission failed";

    const summary = result.win
      ? `Target ${result.targetScore} reached with score ${result.score} \u00b7 ${result.timeLeftSec}s left \u00b7 ${result.lives} lives.`
      : `Score ${result.score} of target ${result.targetScore}. Try again or replay the mission.`;
    const notes: string[] = [];
    if (result.win) {
      notes.push(
        result.campaignComplete
          ? "Level 100 done. Level 101+ continues with endless missions."
          : "Progress saved. Continue to the next level.",
      );
    } else {
      notes.push("Progress does not advance until the mission succeeds.");
    }
    if (result.best) notes.push("New best score!");
    if (result.cheated) notes.push("Cheats were on: best score was not saved.");

    const actions: DialogAction[] = [{ label: "Replay", onClick: () => this.restartLevel() }];
    if (result.win) {
      actions.push({
        label: result.level === CAMPAIGN_LEVELS ? "Start endless" : "Next level",
        variant: "primary",
        onClick: () => this.nextLevel(),
      });
    } else {
      actions.push({ label: "Try again", variant: "primary", onClick: () => this.restartLevel() });
    }

    this.shell.showDialog("result", {
      title,
      body: `${summary} ${notes.join(" ")}`,
      actions,
    });
  }

  private cancelResult(): void {
    this.resultTimer?.remove(false);
    this.resultTimer = null;
    this.resultScheduled = false;
    this.resultPending = null;
  }
}
