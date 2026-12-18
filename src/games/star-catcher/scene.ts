/*
 * Phaser view for Star Catcher. Rules and the simulation live in
 * logic.ts/session.ts; this file draws the arena, rocket, stars and the four
 * asteroid kinds, and turns keyboard, pointer and touch-pad input into a
 * single seat input.
 *
 * The look is the project's retro OS 9x pixel system: a VGA night sky in flat
 * bands with dithered seams, a silver bevel window around the playfield, a
 * sunken status bar of HUD wells and stamped pixel sprites.
 */
import Phaser from "phaser";
import { h } from "../../app/dom";
import {
  DITHER,
  MIX,
  VGA,
  bevelRect,
  cartridge,
  ditherEllipse,
  ditherFill,
  fillPolygon,
  hardShadow,
  hex,
  integerScale,
  pixelEllipse,
  pixelEllipseOutline,
  pixelLine,
  pixelRect,
  pixelTextStyle,
  stampSprite,
  wellRect,
} from "../../engine/pixel";
import type { GameMenuData } from "../../engine/types";
import { cheatAction, cheatSection, cheatToggle, type CheatLevelNav } from "../../shell/CheatMenu";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import {
  ARENA_H,
  ARENA_W,
  type Asteroid,
  type Bullet,
  HEALTH,
  type Ship,
  type ShipInput,
  type Star,
  clamp,
  createSeededRandom,
} from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { StarCatcherSession, type StarResult } from "./session";

const HUD_INTERVAL_MS = 120;

/** Chrome ring around the playfield, status bar and the gap above it. */
const FRAME = 6;
const FOOTER_H = 30;
const FOOTER_GAP = 6;
const HUD_TOTAL = FOOTER_H + FOOTER_GAP;

const C = cartridge("star-catcher");

const COL = {
  skyTop: C.fieldDeep,
  skyMid: C.surface,
  skyLow: C.field,
  chrome: VGA.silver,
  chromeLight: VGA.white,
  chromeDark: MIX.inkMuted,
  ink: VGA.black,
  paper: C.paper,
  panel: MIX.deepNavy,
  star: [C.reward, C.accent, C.rival, VGA.lime, VGA.white] as const,
  trim: [C.accent, C.rival] as const,
  trimDeep: [VGA.teal, VGA.purple] as const,
  hull: [VGA.white, MIX.silverLight] as const,
  thrust: [VGA.red, VGA.yellow] as const,
} as const;

/** 11x11 four-point star, stamped in the star colour with a white core. */
const STAR_SPRITE = [
  ".....K.....",
  ".....K.....",
  "....KAK....",
  "....KAK....",
  ".KKKAAAKKK.",
  "KKAAAWAAAKK",
  ".KKKAAAKKK.",
  "....KAK....",
  "....KAK....",
  ".....K.....",
  ".....K.....",
] as const;

interface RockStyle {
  fill: number;
  edge: number;
  shade: number;
  glint: number;
}

const ROCK_STYLES: Record<"rock" | "ice" | "iron", RockStyle> = {
  rock: { fill: VGA.gray, edge: MIX.deepGray, shade: MIX.inkMuted, glint: MIX.silverLight },

  ice: { fill: VGA.cyan, edge: VGA.white, shade: MIX.deepTeal, glint: VGA.white },
  iron: { fill: MIX.inkMuted, edge: VGA.silver, shade: MIX.deepGray, glint: VGA.silver },
};

/* Rocket geometry in local units, nose pointing up (-y). */
const SHIP_OUTLINE: ReadonlyArray<readonly [number, number]> = [
  [-12, 14],
  [12, 14],
  [12, 5],
  [6, -6],
  [0, -18],
  [-6, -6],
  [-12, 5],
];
const SHIP_HULL: ReadonlyArray<readonly [number, number]> = [
  [-9, 12],
  [9, 12],
  [9, 5],
  [4, -4],
  [0, -14],
  [-4, -4],
  [-9, 5],
];
const SHIP_COCKPIT: ReadonlyArray<readonly [number, number]> = [
  [-4, 6],
  [4, 6],
  [0, -5],
];
const SHIP_FIN_LEFT: ReadonlyArray<readonly [number, number]> = [
  [-9, 4],
  [-14, 13],
  [-7, 11],
];
const SHIP_FIN_RIGHT: ReadonlyArray<readonly [number, number]> = [
  [9, 4],
  [14, 13],
  [7, 11],
];
const FLAME_OUTER: ReadonlyArray<readonly [number, number]> = [
  [-5, 11],
  [5, 11],
  [0, 22],
];
const FLAME_BOOST_OUTER: ReadonlyArray<readonly [number, number]> = [
  [-7, 11],
  [7, 11],
  [0, 32],
];

interface Projection {
  s: number;
  ox: number;
  oy: number;
}

interface Dot {
  x: number;
  y: number;
  r: number;
  phase: number;
}

interface Poof {
  x: number;
  y: number;
  t: number;
  max: number;
  col: number;
  r0: number;
}

interface MapPoint {
  x: number;
  y: number;
}

interface FooterMetrics {
  x: number;
  y: number;
  w: number;
}

interface CellMetrics {
  x: number;
  w: number;
}

export class StarCatcherScene extends Phaser.Scene {
  readonly session: StarCatcherSession;

  private readonly shell: GameShell;

  private bgG: Phaser.GameObjects.Graphics | null = null;
  private entityG: Phaser.GameObjects.Graphics | null = null;
  private fxG: Phaser.GameObjects.Graphics | null = null;
  private bannerText: Phaser.GameObjects.Text | null = null;
  private bannerSub: Phaser.GameObjects.Text | null = null;
  private shipTags: Phaser.GameObjects.Text[] = [];
  private scoreText: Phaser.GameObjects.Text | null = null;
  private starsText: Phaser.GameObjects.Text | null = null;
  private hullText: Phaser.GameObjects.Text | null = null;
  private startHint: Phaser.GameObjects.Text | null = null;

  private projection: Projection = { s: 1, ox: 0, oy: 0 };
  private footer: FooterMetrics = { x: 0, y: 0, w: 0 };
  private hudCells: CellMetrics[] = [];
  private hudCompact = false;
  private dots: Dot[] = [];
  private poofs: Poof[] = [];
  private padVisible = false;
  private hudAccumulator = 0;
  private clockMs = 0;
  private started = false;

  private readonly keys = new Set<string>();
  private pointerAim: { x: number; y: number } | null = null;
  /** Held mouse buttons: left boosts, right fires (pad buttons mirror them). */
  private boostHeld = false;
  private fireHeld = false;

  private lastStars = new Map<number, MapPoint>();
  private lastAsts = new Map<number, MapPoint & { kind: string }>();
  private lastHp: number[] = [];

  constructor(shell: GameShell, private readonly openMenu?: () => void) {
    super("star-catcher");
    this.shell = shell;
    this.session = new StarCatcherSession({
      onHud: () => this.updateHud(),
      onResult: (result) => this.showResult(result),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(COL.skyTop);
    this.bgG = this.add.graphics();
    this.entityG = this.add.graphics();
    this.fxG = this.add.graphics();

    this.bannerText = this.add
      .text(0, 0, "", pixelTextStyle(32, hex(C.reward), { family: "display" }))
      .setOrigin(0.5)
      .setAlpha(0);
    this.bannerSub = this.add
      .text(0, 0, "", pixelTextStyle(14, hex(VGA.cyan), { bold: true }))
      .setOrigin(0.5)
      .setAlpha(0);
    this.shipTags = [0, 1].map((index) =>
      this.add
        .text(0, 0, "", pixelTextStyle(12, hex(COL.trim[index] ?? VGA.white), { bold: true }))
        .setOrigin(0.5)
        .setAlpha(0),
    );
    this.scoreText = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(COL.ink), { bold: true }))
      .setOrigin(0, 0.5);
    this.starsText = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(COL.ink), { bold: true }))
      .setOrigin(0, 0.5);
    this.hullText = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(COL.ink), { bold: true }))
      .setOrigin(0, 0.5);
    this.startHint = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(VGA.cyan), { bold: true }))
      .setOrigin(0.5)
      .setAlpha(0);

    const rnd = createSeededRandom(42);
    this.dots = Array.from({ length: 56 }, () => ({
      x: rnd() * ARENA_W,
      y: rnd() * ARENA_H,
      r: 0.7 + rnd() * 1.6,
      phase: Math.floor(rnd() * 7),
    }));

    this.padVisible = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
    this.shell.setPadsVisible(this.padVisible);
    this.layout();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.updateHud();

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.input.off("pointerdown", this.handlePointerDown, this);
      this.input.off("pointermove", this.handlePointerMove, this);
      this.input.off("pointerup", this.handlePointerUp, this);
      this.input.off("pointerupoutside", this.handlePointerUp, this);
      this.input.keyboard?.off("keydown", this.handleKeyDown, this);
      this.input.keyboard?.off("keyup", this.handleKeyUp, this);
    });
  }

  update(_time: number, delta: number): void {
    this.clockMs += delta;
    const dt = Math.min(0.1, delta / 1000);
    const frozen = this.shell.isPaused() || this.shell.isDialogOpen();
    if (frozen) {
      // A dialog swallowed the pointerup: never keep boost/fire latched.
      this.boostHeld = false;
      this.fireHeld = false;
    }
    if (this.started && !frozen) this.session.advance(dt, this.buildInput());
    this.stepPoofs(dt);
    this.render();
    this.hudAccumulator += delta;
    if (this.hudAccumulator >= HUD_INTERVAL_MS) {
      this.hudAccumulator = 0;
      this.updateHud();
    }
  }

  /* ------------------------------ public API ------------------------------ */

  setPaused(paused: boolean): void {
    if (paused) {
      this.keys.clear();
      this.pointerAim = null;
      this.boostHeld = false;
      this.fireHeld = false;
      this.scene.pause();
    } else {
      this.scene.resume();
    }
  }

  restartLevel(): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("start");
    this.shell.hideDialog("cheats");
    this.shell.hideDialog("help");
    this.session.restart();
    this.started = true;
    this.resetView();
    this.updateHud();
  }

  nextLevel(): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("cheats");
    this.shell.hideDialog("help");
    this.session.next();
    this.started = true;
    this.resetView();
    this.updateHud();
  }

  /** Pause menu: wipe progress and start the campaign over at level 1. */
  newGame(): void {
    for (const name of ["result", "start", "cheats", "help"]) this.shell.hideDialog(name);
    this.session.newGame();
    this.started = true;
    this.resetView();
    this.updateHud();
  }

  loadLevel(index: number): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("start");
    this.shell.hideDialog("cheats");
    this.shell.hideDialog("help");
    if (!this.session.cheatGoTo(index)) return;
    this.started = true;
    this.resetView();
    this.updateHud();
  }

  /** Level block for the shared cheat menu. */
  cheatLevels(): CheatLevelNav {
    const session = this.session;
    return {
      level: session.levelIndex,
      hint: `Levels 1-${CAMPAIGN_LEVELS}, 101+ endless. Jumps are practice runs.`,
      select: (level) => this.loadLevel(level),
      next: () => this.loadLevel(session.levelIndex + 1),
      prev: () => this.loadLevel(session.levelIndex - 1),
    };
  }

  toggleHelp(): void {
    if (this.shell.isDialogOpen("help")) {
      this.shell.hideDialog("help");
      return;
    }
    this.shell.hideDialog("cheats");
    this.shell.showDialog("help", {
      title: "How to play - Star Catcher",
      wide: true,
      body: this.helpBody(),
      actions: [{ label: "Got it", variant: "primary" }],
    });
  }

  toggleCheats(): void {
    if (this.shell.isDialogOpen("cheats")) {
      this.shell.hideDialog("cheats");
      return;
    }
    if (this.shell.isDialogOpen("help")) return;
    this.showCheatsDialog();
  }

  /* -------------------------------- input -------------------------------- */

  private bindInput(): void {
    this.input.mouse?.disableContextMenu();
    this.input.on("pointerdown", this.handlePointerDown, this);
    this.input.on("pointermove", this.handlePointerMove, this);
    this.input.on("pointerup", this.handlePointerUp, this);
    this.input.on("pointerupoutside", this.handlePointerUp, this);
    this.input.keyboard?.on("keydown", this.handleKeyDown, this);
    this.input.keyboard?.on("keyup", this.handleKeyUp, this);
  }

  private handlePointerDown(pointer: Phaser.Input.Pointer): void {
    if (!this.started) {
      if (!pointer.rightButtonDown()) this.startMode("solo");
      return;
    }
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    if (!pointer.wasTouch && pointer.rightButtonDown()) {
      this.fireHeld = true;
      this.pointerAim = this.toArena(pointer.x, pointer.y);
      return;
    }
    this.pointerAim = this.toArena(pointer.x, pointer.y);
    if (!pointer.wasTouch && pointer.leftButtonDown()) this.boostHeld = true;
  }

  /**
   * Mouse hover steers while idle; touch still needs a held finger. Dragging
   * keeps the clamp-to-arena behaviour, hover outside the field clears the aim.
   */
  private handlePointerMove(pointer: Phaser.Input.Pointer): void {
    if (!this.started || this.shell.isPaused() || this.shell.isDialogOpen()) return;
    if (pointer.wasTouch && !pointer.isDown) return;
    if (!pointer.isDown && !this.insideArena(pointer.x, pointer.y)) {
      this.pointerAim = null;
      return;
    }
    this.pointerAim = this.toArena(pointer.x, pointer.y);
  }

  private handlePointerUp(pointer: Phaser.Input.Pointer): void {
    if (pointer.button === 0 || pointer.wasTouch) {
      this.boostHeld = false;
      if (pointer.wasTouch) this.pointerAim = null;
    }
    if (pointer.button === 2) this.fireHeld = false;
  }

  private handleKeyDown(event: KeyboardEvent): void {
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    this.keys.add(event.code);
    if (event.repeat) return;
    switch (event.code) {
      case "KeyH":
        event.preventDefault();
        this.toggleHelp();
        break;
      case "KeyC":
        event.preventDefault();
        if (!this.shell.isDialogOpen("help")) this.toggleCheats();
        break;
      case "KeyR":
        event.preventDefault();
        if (!this.shell.isDialogOpen()) this.restartLevel();
        break;
      case "Space":
        if (!this.started && !this.shell.isDialogOpen()) {
          event.preventDefault();
          this.startMode("solo");
        }
        break;
      default:
        break;
    }
  }

  private handleKeyUp(event: KeyboardEvent): void {
    this.keys.delete(event.code);
  }

  private steeringInput(): { up: boolean; down: boolean; left: boolean; right: boolean } {
    const pad = (control: string): boolean => this.shell.isControlDown(0, control);
    return {
      up: this.keys.has("ArrowUp") || this.keys.has("KeyW") || pad("up"),
      down: this.keys.has("ArrowDown") || this.keys.has("KeyS") || pad("down"),
      left: this.keys.has("ArrowLeft") || this.keys.has("KeyA") || pad("left"),
      right: this.keys.has("ArrowRight") || this.keys.has("KeyD") || pad("right"),
    };
  }

  /** Keyboard / pad win while pressed; the pointer steers only when idle. */
  private buildInput(): ShipInput {
    const dir = this.steeringInput();
    const steering = dir.up || dir.down || dir.left || dir.right;
    const pad = (control: string): boolean => this.shell.isControlDown(0, control);
    return {
      ...dir,
      aim: steering ? null : this.pointerAim,
      boost: this.boostHeld || pad("boost"),
      fire: this.fireHeld || pad("fire"),
    };
  }

  private thrusting(): boolean {
    const dir = this.steeringInput();
    if (dir.up || dir.down || dir.left || dir.right) return true;
    const aim = this.pointerAim;
    const ship = this.session.state.ships[0];
    return Boolean(aim && ship && Math.hypot(aim.x - ship.x, aim.y - ship.y) > 14);
  }

  private toArena(px: number, py: number): { x: number; y: number } {
    const { s, ox, oy } = this.projection;
    return { x: clamp((px - ox) / s, 0, ARENA_W), y: clamp((py - oy) / s, 0, ARENA_H) };
  }

  private insideArena(px: number, py: number): boolean {
    const { s, ox, oy } = this.projection;
    return px >= ox && py >= oy && px <= ox + ARENA_W * s && py <= oy + ARENA_H * s;
  }

  /* -------------------------------- panels -------------------------------- */

  menuData(): GameMenuData {
    const next = this.session.unlocked;
    return {
      eyebrow: "Arcade",
      title: "Star Catcher",
      tagline: "Steer the rocket, catch twinkling stars and dodge asteroids.",
      badges: ["Solo", "Race vs Bot"],
      stats: [
        { label: "LEVEL", value: String(next) },
        { label: "BEST", value: String(this.session.bestScore) },
      ],
      actions: [
        {
          id: "solo",
          label: `Solo - Level ${next}`,
          hint: "100 misi handcrafted + endless 101+",
          primary: true,
          onSelect: () => this.startMode("solo"),
        },
        { id: "duel", label: "Race vs bot", onSelect: () => this.startMode("duel") },
        { id: "help", label: "How to play", keepOpen: true, onSelect: () => this.toggleHelp() },
      ],
      note: `Progress tersimpan otomatis · level ${next} terbuka.`,
    };
  }

  private startMode(mode: "solo" | "duel"): void {
    this.started = true;
    this.shell.hideDialog("result");
    this.session.start(mode);
    this.resetView();
    this.updateHud();
  }

  private helpBody(): HTMLElement {
    const section = (title: string, items: string[]): HTMLElement =>
      h("div", {}, h("h3", { text: title }), h("ul", {}, items.map((item) => h("li", { text: item }))));

    return h(
      "div",
      {},
      section("Goal", [
        "Steer the rocket, catch stars, dodge asteroids.",
        "Solo: reach the star target before the timer runs out. Race: first to the target wins.",
        "A hit costs 1 of your 3 hull points; 1.4 s of invulnerability follows.",
        "Your gun breaks asteroids (iron needs two hits) - no score, just a clear path.",
      ]),
      section("Controls - desktop", [
        "WASD / arrow keys steer; hover the field to follow the pointer when idle, or press & drag to aim.",
        "Hold left click to boost (energy bar under the rocket); right click fires the gun.",
        "H help, C cheats, R restart, P pause, Esc close the open panel.",
      ]),
      section("Controls - touch", [
        "Hold the on-screen D-pad to steer.",
        "Press & drag on the field to steer toward your finger.",
        "BOOST and FIRE buttons sit next to the D-pad.",
      ]),
      section("Hazards", [
        "Rock: standard drifter, medium speed.",
        "Ice: small and fast, weaves side to side.",
        "Iron: big and slow, hard to squeeze past.",
        "Comet: very fast, flies straight. Watch the edges.",
      ]),
      section("Campaign", [
        "100 handcrafted missions within the safety envelope, then endless generated missions from 101.",
        "A clear unlocks the next mission. Progress and best score save automatically.",
        "Race vs bot: a coin toss gives the first mover a 1.2 s head start.",
      ]),
    );
  }

  private showCheatsDialog(): void {
    const session = this.session;
    this.shell.showCheats(() => {
      const st = session.state;
      return {
        note: `Local only. Using cheats disables Best-score saving for this run.${
          st.cheated ? " Cheats active - this run will not be saved to Best." : ""
        }`,
        sections: [
          cheatSection("toggles", "Toggles", [
            cheatToggle("god", "Invincible hull", st.cheats.god, () => session.toggleCheat("god")),
            cheatToggle("slow", "Slow asteroids (45%)", st.cheats.slow, () => session.toggleCheat("slow")),
            cheatToggle("magnet", "Star magnet", st.cheats.magnet, () => session.toggleCheat("magnet")),
            cheatToggle("freeze", "Freeze asteroids", st.cheats.freeze, () => session.toggleCheat("freeze")),
          ]),
          cheatSection("actions", "Actions", [
            cheatAction("time", "+10 seconds", () => session.cheatTime()),
            cheatAction("hull", "Repair hull", () => session.cheatHull()),
            ...(st.mode === "solo"
              ? [
                  cheatAction("skip", "Skip level", () => {
                    this.shell.hideDialog("cheats");
                    session.cheatSkip();
                  }),
                ]
              : []),
          ]),
        ],
      };
    });
  }

  private showResult(result: StarResult): void {
    this.updateHud();
    const actions: DialogAction[] = [];
    if (result.kind === "clear") {
      const last = result.level === CAMPAIGN_LEVELS;
      const title = last
        ? "Campaign complete!"
        : result.endless
          ? `Endless ${result.level - CAMPAIGN_LEVELS} clear`
          : `Level ${result.level} clear`;
      const lines = [
        `+${result.gained} points - ${result.left}s to spare - hull ${this.shipHp()}/${HEALTH}.`,
        `Score ${result.score} - best ${result.best}`,
      ];
      if (result.cheated) lines.push("Cheats were on: this clear was not saved to Best.");
      if (last) lines.push("All 100 handcrafted levels cleared. Level 101+ continues with endless generated missions.");
      actions.push({ label: "Replay", onClick: () => this.restartLevel() });
      actions.push({
        label: last ? "Start endless" : "Next level",
        variant: "primary",
        onClick: () => this.nextLevel(),
      });
      this.shell.showDialog("result", {
        title,
        wide: true,
        body: h("div", {}, ...lines.map((line) => h("p", { text: line }))),
        actions,
      });
      return;
    }

    if (result.mode === "duel") {
      const me = this.session.state.ships[0]?.stars ?? 0;
      const rival = this.session.state.ships[1]?.stars ?? 0;
      actions.push({ label: "Rematch", variant: "primary", onClick: () => this.restartLevel() });
      actions.push({
        label: "Change mode",
        onClick: () => {
          this.shell.hideDialog("result");
          this.openMenu?.();
        },
      });
      this.shell.showDialog("result", {
        title: result.draw ? "Draw" : result.win ? "You win!" : "Bot wins",
        wide: true,
        body: h(
          "div",
          {},
          h("p", { text: result.reason }),
          h("p", { text: `Stars ${me} - ${rival}. Score ${result.score} - best ${result.best}` }),
        ),
        actions,
      });
      return;
    }

    actions.push({ label: "Try again", variant: "primary", onClick: () => this.restartLevel() });
    actions.push({
      label: "Change mode",
      onClick: () => {
        this.shell.hideDialog("result");
        this.openMenu?.();
      },
    });
    this.shell.showDialog("result", {
      title: "Game over",
      wide: true,
      body: h(
        "div",
        {},
        h("p", { text: result.reason }),
        h("p", {
          text: `Score ${result.score} - best ${result.best}${result.cheated ? " (cheats used - not saved)" : ""}.`,
        }),
      ),
      actions,
    });
  }

  /* -------------------------------- layout -------------------------------- */

  private layout(): void {
    const { width, height } = this.scale;
    const margin = 8;
    const padReserve = this.padVisible ? Math.min(170, height * 0.28) : 0;
    const availableW = Math.max(120, width - margin * 2);
    const availableH = Math.max(160, height - margin * 2 - padReserve);
    const s = clamp(
      integerScale(
        Math.min(availableW / (ARENA_W + FRAME * 2), (availableH - HUD_TOTAL) / (ARENA_H + FRAME * 2)),
      ),
      0.1,
      4,
    );
    const arenaW = ARENA_W * s;
    const arenaH = ARENA_H * s;
    const totalH = arenaH + FRAME * 2 + HUD_TOTAL;
    this.projection = {
      s,
      ox: Math.round(width / 2 - arenaW / 2),
      oy: Math.round(margin + (availableH - totalH) / 2 + FRAME),
    };
    this.layoutHud();
  }

  /** Status-bar cells under the playfield; text objects follow them. */
  private layoutHud(): void {
    const s = this.projection.s;
    const fw = Math.round(ARENA_W * s) + FRAME * 2;
    const x = this.projection.ox - FRAME;
    const y = this.projection.oy + Math.round(ARENA_H * s) + FOOTER_GAP;
    this.footer = { x, y, w: fw };

    const innerX = x + 4;
    const innerW = Math.max(0, fw - 8);
    this.hudCompact = innerW < 250;
    const gap = 4;
    const usable = Math.max(0, innerW - gap * 2);
    const w0 = Math.round(usable * 0.42);
    const w1 = Math.round(usable * 0.34);
    const w2 = Math.max(0, usable - w0 - w1);
    this.hudCells = [
      { x: innerX, w: w0 },
      { x: innerX + w0 + gap, w: w1 },
      { x: innerX + w0 + gap + w1 + gap, w: w2 },
    ];

    const textY = y + FOOTER_H / 2;
    const visible = !this.hudCompact;
    this.scoreText?.setPosition((this.hudCells[0]?.x ?? 0) + 6, textY).setVisible(visible);
    this.starsText?.setPosition((this.hudCells[1]?.x ?? 0) + 6, textY).setVisible(visible);
    this.hullText?.setPosition((this.hudCells[2]?.x ?? 0) + 6, textY).setVisible(visible);
  }

  private px(x: number): number {
    return this.projection.ox + x * this.projection.s;
  }

  private py(y: number): number {
    return this.projection.oy + y * this.projection.s;
  }

  /* ------------------------------- rendering ------------------------------- */

  private render(): void {
    this.drawBackground();
    this.drawEntities();
    this.drawFx();
    this.drawTexts();
  }

  /** Night sky as flat VGA bands with dithered seams, never a gradient. */
  private paintSky(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number): void {
    if (w <= 0 || h <= 0) return;
    const topH = Math.round(h * 0.46);
    const midH = Math.round(h * 0.32);
    const lowY = y + topH + midH;
    pixelRect(g, x, y, w, topH, COL.skyTop);
    pixelRect(g, x, y + topH, w, midH, COL.skyMid);
    pixelRect(g, x, lowY, w, h - topH - midH, COL.skyLow);
    ditherFill(g, x, y + topH - 3, w, 6, COL.skyTop, COL.skyMid, DITHER.check50, 2);
    ditherFill(g, x, lowY - 3, w, 6, COL.skyMid, COL.skyLow, DITHER.check50, 2);
  }

  private drawBackground(): void {
    const g = this.bgG;
    if (!g) return;
    g.clear();
    const { width, height } = this.scale;
    this.paintSky(g, 0, 0, width, height);

    const s = this.projection.s;
    const ax = this.projection.ox;
    const ay = this.projection.oy;
    const aw = Math.max(2, Math.round(ARENA_W * s));
    const ah = Math.max(2, Math.round(ARENA_H * s));
    const fx = ax - FRAME;
    const fy = ay - FRAME;
    const fw = aw + FRAME * 2;
    const fh = ah + FRAME * 2;

    hardShadow(g, fx + 3, fy + 3, fw, fh, 3);
    bevelRect(g, fx, fy, fw, fh, {
      fill: COL.chrome,
      light: COL.chromeLight,
      dark: COL.chromeDark,
      thickness: 3,
    });
    bevelRect(g, ax - 2, ay - 2, aw + 4, ah + 4, {
      raised: false,
      light: COL.chromeLight,
      dark: COL.chromeDark,
      thickness: 2,
    });
    this.paintSky(g, ax, ay, aw, ah);

    for (let i = 0; i < this.dots.length; i += 1) {
      const dot = this.dots[i];
      if (!dot) continue;
      const phase = (Math.floor(this.clockMs / 320) + dot.phase) % 4;
      if (phase === 0 && dot.r < 1.6) continue;
      const x = Math.round(this.px(dot.x));
      const y = Math.round(this.py(dot.y));
      if (x < ax + 2 || y < ay + 2 || x > ax + aw - 3 || y > ay + ah - 3) continue;
      const size = dot.r < 1.2 ? 1 : dot.r < 1.9 ? 2 : 3;
      const color = dot.r < 1.2 ? MIX.silverLight : dot.r < 1.9 ? VGA.white : VGA.cyan;
      pixelRect(g, x, y, size, size, color);
      if (size === 3) {
        pixelRect(g, x - 1, y + 1, 1, 1, color);
        pixelRect(g, x + 3, y + 1, 1, 1, color);
        pixelRect(g, x + 1, y - 1, 1, 1, color);
        pixelRect(g, x + 1, y + 3, 1, 1, color);
      }
    }

    const footer = this.footer;
    bevelRect(g, footer.x, footer.y, footer.w, FOOTER_H, {
      fill: COL.chrome,
      light: COL.chromeLight,
      dark: COL.chromeDark,
      thickness: 2,
    });
    if (!this.hudCompact) {
      for (const cell of this.hudCells) {
        wellRect(g, cell.x, footer.y + 4, cell.w, FOOTER_H - 8, COL.paper, {
          light: COL.chromeLight,
          dark: COL.chromeDark,
          thickness: 1,
        });
      }
    }
  }

  private drawEntities(): void {
    const g = this.entityG;
    if (!g) return;
    g.clear();
    const st = this.session.state;

    /* stars */
    const seenStars = new Map<number, MapPoint>();
    for (const star of st.stars) {
      seenStars.set(star.id, { x: star.x, y: star.y });
      this.drawStar(g, star);
    }
    for (const [id, pos] of this.lastStars) {
      if (!seenStars.has(id)) this.poof(pos.x, pos.y, C.reward, 5);
    }
    this.lastStars = seenStars;

    /* asteroids */
    const seenAsts = new Map<number, MapPoint & { kind: string }>();
    for (const ast of st.asts) {
      seenAsts.set(ast.id, { x: ast.x, y: ast.y, kind: ast.kind });
      this.drawAsteroid(g, ast);
    }
    for (const [id, pos] of this.lastAsts) {
      if (!seenAsts.has(id)) this.poof(pos.x, pos.y, pos.kind === "comet" ? VGA.olive : VGA.gray, 6);
    }
    this.lastAsts = seenAsts;

    /* ships */
    st.ships.forEach((ship, index) => {
      this.drawShip(g, ship, index);
      const previous = this.lastHp[index];
      if (previous !== undefined && ship.hp < previous) this.poof(ship.x, ship.y, C.danger, 8);
      this.lastHp[index] = ship.hp;
    });

    /* player bullets */
    for (const bullet of st.bullets) this.drawBullet(g, bullet);
  }

  private drawStar(g: Phaser.GameObjects.Graphics, star: Star): void {
    const s = this.projection.s;
    const x = Math.round(this.px(star.x));
    const y = Math.round(this.py(star.y));
    const color = COL.star[star.id % COL.star.length] ?? VGA.yellow;
    const lit = Math.floor(this.clockMs / 180 + star.id) % 2 === 0;
    const glow = Math.max(6, Math.round(13 * Math.max(0.7, s)));
    if (lit) ditherEllipse(g, x, y, glow, glow, color, { cellX: 4, cellY: 2 });
    const scale = Math.max(1, Math.round(1.7 * s));
    stampSprite(g, STAR_SPRITE, { A: color, W: VGA.white, K: VGA.black }, x, y, scale);
  }

  private drawAsteroid(g: Phaser.GameObjects.Graphics, ast: Asteroid): void {
    const s = this.projection.s;
    const x = Math.round(this.px(ast.x));
    const y = Math.round(this.py(ast.y));

    if (ast.kind === "comet") {
      const rot = Math.atan2(ast.vy, ast.vx);
      const dx = Math.cos(rot);
      const dy = Math.sin(rot);
      const len = Math.max(16, 52 * s);
      const head = Math.max(2, Math.round(ast.r * s));
      pixelLine(g, x, y, x - dx * len, y - dy * len, MIX.deepOlive, Math.max(2, Math.round(7 * s)));
      pixelLine(g, x, y, x - dx * len * 0.65, y - dy * len * 0.65, VGA.olive, Math.max(2, Math.round(4 * s)));
      pixelLine(g, x, y, x - dx * len * 0.35, y - dy * len * 0.35, VGA.yellow, Math.max(1, Math.round(2 * s)));
      pixelEllipse(g, x, y, head, head, VGA.yellow);
      pixelEllipseOutline(g, x, y, head, head, VGA.olive, Math.max(1, Math.round(s)));
      pixelRect(g, x - 1, y - 1, 2, 2, VGA.white);
      return;
    }

    const style = ROCK_STYLES[ast.kind];
    const rot = (ast.rot * Math.PI) / 180;
    fillPolygon(
      g,
      ast.pts.map(([lx, ly]) => this.project(lx * 1.16, ly * 1.16, x, y, s, rot)),
      style.edge,
    );
    fillPolygon(
      g,
      ast.pts.map(([lx, ly]) => this.project(lx, ly, x, y, s, rot)),
      style.fill,
    );
    for (const crater of ast.craters) {
      const [cx, cy] = this.project(crater.cx, crater.cy, x, y, s, rot);
      const cr = Math.max(1, Math.round(crater.cr * s * 0.7));
      pixelEllipse(g, cx, cy, cr, Math.max(1, cr - 1), style.shade);
    }
    const glintA = this.project(-ast.r * 0.4, -ast.r * 0.35, x, y, s, rot);
    const glintB = this.project(ast.r * 0.15, -ast.r * 0.5, x, y, s, rot);
    pixelLine(g, glintA[0], glintA[1], glintB[0], glintB[1], style.glint, Math.max(1, Math.round(2 * s)));
    if (ast.kind === "ice") {
      const crackA = this.project(-ast.r * 0.3, -ast.r * 0.4, x, y, s, rot);
      const crackB = this.project(ast.r * 0.25, -ast.r * 0.1, x, y, s, rot);
      pixelLine(g, crackA[0], crackA[1], crackB[0], crackB[1], VGA.white, Math.max(1, Math.round(1.5 * s)));
    }
  }

  private drawBullet(g: Phaser.GameObjects.Graphics, bullet: Bullet): void {
    const s = this.projection.s;
    const x = Math.round(this.px(bullet.x));
    const y = Math.round(this.py(bullet.y));
    const d = Math.hypot(bullet.vx, bullet.vy) || 1;
    const dx = bullet.vx / d;
    const dy = bullet.vy / d;
    const tail = Math.max(6, Math.round(12 * s));
    pixelLine(g, x, y, x - dx * tail, y - dy * tail, VGA.cyan, Math.max(2, Math.round(3 * s)));
    pixelLine(g, x, y, x - dx * tail * 0.5, y - dy * tail * 0.5, VGA.white, Math.max(1, Math.round(2 * s)));
  }

  private drawShip(g: Phaser.GameObjects.Graphics, ship: Ship, index: number): void {
    const st = this.session.state;
    const s = this.projection.s;
    const x = Math.round(this.px(ship.x));
    const y = Math.round(this.py(ship.y));
    const rot = ship.ang + Math.PI / 2;
    const trim = COL.trim[index] ?? COL.trim[0] ?? VGA.cyan;
    const trimDeep = COL.trimDeep[index] ?? COL.trimDeep[0] ?? VGA.teal;
    const blinking = ship.alive && st.gt < ship.inv && Math.floor(st.gt / 110) % 2 === 0;
    const thrust =
      index === 0 && ship.alive && st.phase === "play" && st.gt >= ship.unlockAt && this.thrusting();

    if (thrust) {
      const step = Math.floor(this.clockMs / 90) % 2;
      const boosting = index === 0 && ship.boost > 0 && (this.boostHeld || this.shell.isControlDown(0, "boost"));
      this.poly(g, boosting ? FLAME_BOOST_OUTER : FLAME_OUTER, x, y, s, rot, COL.thrust[0] ?? VGA.red);
      this.poly(
        g,
        boosting
          ? [
              [-4, 11],
              [4, 11],
              [0, 24 + step * 6],
            ]
          : [
              [-3, 11],
              [3, 11],
              [0, 15 + step * 4],
            ],
        x,
        y,
        s,
        rot,
        COL.thrust[1] ?? VGA.yellow,
      );
    }

    if (!ship.alive) {
      this.poly(g, SHIP_OUTLINE, x, y, s, rot, MIX.deepGray);
      this.poly(g, SHIP_HULL, x, y, s, rot, MIX.inkMuted);
      this.poly(g, SHIP_COCKPIT, x, y, s, rot, MIX.deepGray);
    } else if (blinking) {
      this.poly(g, SHIP_OUTLINE, x, y, s, rot, trimDeep);
    } else {
      this.poly(g, SHIP_OUTLINE, x, y, s, rot, VGA.black);
      this.poly(g, SHIP_HULL, x, y, s, rot, COL.hull[index] ?? COL.hull[0]);
      const bevelLightA = this.project(-8, 8, x, y, s, rot);
      const bevelLightB = this.project(0, -12, x, y, s, rot);
      pixelLine(g, bevelLightA[0], bevelLightA[1], bevelLightB[0], bevelLightB[1], VGA.white, Math.max(1, Math.round(2 * s)));
      const bevelDarkA = this.project(8, 8, x, y, s, rot);
      const bevelDarkB = this.project(1, -10, x, y, s, rot);
      pixelLine(g, bevelDarkA[0], bevelDarkA[1], bevelDarkB[0], bevelDarkB[1], MIX.inkMuted, Math.max(1, Math.round(2 * s)));
      this.poly(g, SHIP_FIN_LEFT, x, y, s, rot, trimDeep);
      this.poly(g, SHIP_FIN_RIGHT, x, y, s, rot, trimDeep);
      this.poly(g, SHIP_COCKPIT, x, y, s, rot, trim);
      const glass = this.project(0, 1, x, y, s, rot);
      pixelRect(g, glass[0] - 1, glass[1] - 2, 2, 4, VGA.white);
    }

    /* boost energy bar under the player's rocket */
    if (index === 0 && st.phase === "play" && (ship.boost < 1 || this.boostHeld || this.shell.isControlDown(0, "boost"))) {
      const bw = Math.max(20, Math.round(30 * s));
      const bh = Math.max(2, Math.round(4 * s));
      const bx = x - Math.round(bw / 2);
      const by = y + Math.max(14, Math.round(22 * s));
      pixelRect(g, bx - 1, by - 1, bw + 2, bh + 2, VGA.black);
      pixelRect(g, bx, by, bw, bh, MIX.deepGray);
      const filled = Math.round(bw * clamp(ship.boost, 0, 1));
      const color = ship.boost > 0.5 ? VGA.cyan : ship.boost > 0.25 ? VGA.yellow : VGA.red;
      if (filled > 0) pixelRect(g, bx, by, filled, bh, color);
    }

    const tag = this.shipTags[index];
    if (!tag) return;
    if (st.race) {
      const waiting = st.phase === "play" && st.gt < ship.unlockAt;
      tag
        .setText(waiting ? "WAIT" : index === 0 ? "YOU" : "BOT")
        .setPosition(x, y - Math.max(16, Math.round(30 * s)))
        .setAlpha(0.9);
      if (waiting) {
        const ring = Math.max(6, Math.round(24 * s));
        pixelEllipseOutline(g, x, y, ring, ring, VGA.gray, 2);
      }
    } else {
      tag.setAlpha(0);
    }
  }

  private drawFx(): void {
    const g = this.fxG;
    if (!g) return;
    g.clear();
    const s = this.projection.s;
    for (const poof of this.poofs) {
      const k = poof.t / poof.max;
      const radius = Math.max(2, Math.round(((poof.r0 + 16 * k) * s) / 2) * 2);
      const color = k < 0.34 ? poof.col : k < 0.67 ? MIX.inkMuted : MIX.deepGray;
      pixelEllipseOutline(
        g,
        Math.round(this.px(poof.x)),
        Math.round(this.py(poof.y)),
        radius,
        radius,
        color,
        2,
      );
    }
  }

  private drawTexts(): void {
    const st = this.session.state;
    const banner = this.bannerText;
    const sub = this.bannerSub;
    if (!banner || !sub) return;
    const { width } = this.scale;
    const s = this.projection.s;
    let text = "";
    let subText = "";
    if (!this.started) {
      text = "STAR CATCHER";
      subText = "Catch the stars - dodge the asteroids";
    } else if (st.phase === "count") {
      text = String(Math.max(1, Math.ceil(st.countT / 1000)));
      subText = st.race
        ? `Coin toss - ${st.first === 0 ? "you start first" : "bot starts first"}`
        : `Level ${st.level} - get ready`;
    }

    const k = Math.max(0.7, Math.min(1.4, s));
    const centerY = Math.round(this.py(ARENA_H * 0.42));
    banner
      .setText(text)
      .setAlpha(text ? 1 : 0)
      .setFontSize(k < 0.9 ? 24 : 32)
      .setPosition(Math.round(width / 2), centerY - 10);
    sub
      .setText(subText)
      .setAlpha(subText ? 1 : 0)
      .setPosition(Math.round(width / 2), centerY + 20);

    const hint = this.startHint;
    if (hint) {
      const blink = Math.floor(this.clockMs / 420) % 2 === 0;
      hint
        .setText(this.started ? "" : "SPACE / TAP TO START")
        .setAlpha(this.started ? 0 : blink ? 1 : 0.4)
        .setPosition(Math.round(width / 2), centerY + 46);
    }

    if (!text) return;
    const g = this.fxG;
    if (!g) return;
    const pw = Math.min(360, Math.max(200, Math.round(ARENA_W * s * 0.52)));
    const ph = 64;
    const plateX = Math.round(width / 2 - pw / 2);
    const plateY = centerY - ph / 2;
    hardShadow(g, plateX, plateY, pw, ph, 2);
    bevelRect(g, plateX, plateY, pw, ph, {
      fill: COL.chrome,
      light: COL.chromeLight,
      dark: COL.chromeDark,
      thickness: 2,
    });
    wellRect(g, plateX + 4, plateY + 4, pw - 8, ph - 8, COL.panel, {
      light: COL.chromeLight,
      dark: COL.chromeDark,
      thickness: 1,
    });
  }

  /* --------------------------------- helpers -------------------------------- */

  /** Local point (art units) to rounded screen coordinates. */
  private project(
    lx: number,
    ly: number,
    cx: number,
    cy: number,
    s: number,
    rot: number,
  ): [number, number] {
    const cos = Math.cos(rot);
    const sin = Math.sin(rot);
    return [
      Math.round(cx + (lx * cos - ly * sin) * s),
      Math.round(cy + (lx * sin + ly * cos) * s),
    ];
  }

  /** Fills a rotated local-space polygon on the integer grid. */
  private poly(
    g: Phaser.GameObjects.Graphics,
    points: ReadonlyArray<readonly [number, number]>,
    cx: number,
    cy: number,
    s: number,
    rot: number,
    color: number,
  ): void {
    fillPolygon(
      g,
      points.map(([lx, ly]) => this.project(lx, ly, cx, cy, s, rot)),
      color,
    );
  }

  private poof(x: number, y: number, col: number, r0: number): void {
    this.poofs.push({ x, y, t: 0, max: 0.32, col, r0 });
    if (this.poofs.length > 120) this.poofs.shift();
  }

  private stepPoofs(dt: number): void {
    for (let i = this.poofs.length - 1; i >= 0; i -= 1) {
      const poof = this.poofs[i];
      if (!poof) continue;
      poof.t += dt;
      if (poof.t >= poof.max) this.poofs.splice(i, 1);
    }
  }

  private resetView(): void {
    this.poofs = [];
    this.lastStars = new Map();
    this.lastAsts = new Map();
    this.lastHp = [];
    this.pointerAim = null;
    this.boostHeld = false;
    this.fireHeld = false;
    this.keys.clear();
  }

  /* ---------------------------------- HUD ---------------------------------- */

  private shipHp(): number {
    return this.session.state.ships[0]?.hp ?? 0;
  }

  private updateHud(): void {
    const st = this.session.state;
    const me = st.ships[0];
    const rival = st.ships[1];
    this.shell.setChip("level", String(this.session.levelIndex));
    this.shell.setChip("score", String(st.score));
    this.shell.setChip("best", String(this.session.bestScore));
    this.shell.setChip(
      "stars",
      st.race
        ? `${me?.stars ?? 0}-${rival?.stars ?? 0}/${st.cfg.target}`
        : `${me?.stars ?? 0}/${st.cfg.target}`,
    );
    this.shell.setChip("hull", `${Math.max(0, me?.hp ?? 0)}/${HEALTH}`);
    const leftMs = st.phase === "count" ? st.cfg.timeMs : Math.max(0, st.cfg.timeMs - st.gt);
    this.shell.setChip("time", `${Math.ceil(leftMs / 1000)}s`);
    this.shell.setChip("status", this.statusText());

    this.scoreText?.setText(`SCORE ${st.score}`);
    const starsW = this.hudCells[1]?.w ?? 0;
    const starPair = `${me?.stars ?? 0}:${rival?.stars ?? 0}/${st.cfg.target}`;
    this.starsText?.setText(
      st.race ? `${starsW < 110 ? "S" : "STARS"} ${starPair}` : `STARS ${me?.stars ?? 0}/${st.cfg.target}`,
    );
    this.hullText?.setText(`HULL ${Math.max(0, me?.hp ?? 0)}/${HEALTH}`);
  }

  private statusText(): string {
    if (!this.started) return "Ready";
    const st = this.session.state;
    if (st.phase === "count") return "Get set";
    if (st.phase === "clear") return "Level clear";
    if (st.phase === "over") return "Finished";
    if (this.shell.isPaused()) return "Paused";
    if (st.race) {
      const me = st.ships[0];
      return me && st.gt < me.unlockAt ? "Wait..." : "Racing";
    }
    return "Flying";
  }
}
