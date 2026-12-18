/*
 * Phaser view for Arena Battle. All rules, physics and bot AI live in
 * logic.ts/session.ts; this file paints the night VGA duel arena, the
 * fighters, ball and effects through the shared pixel kit, and turns
 * keyboard, pointer and touch-pad input into seat commands.
 */
import Phaser from "phaser";
import {
  DITHER,
  MIX,
  VGA,
  bevelRect,
  cartridge,
  ditherFill,
  ditherPolygon,
  fillPolygon,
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
import { h } from "../../app/dom";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import {
  BR,
  FH,
  K,
  PR,
  type ArenaEvent,
  type Command,
  type PlayerState,
  type Vec,
  clamp,
  fighterAt,
  teamAt,
  timerText,
} from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { fromCommand } from "./online";
import { ArenaSession, type ArenaMatchResult } from "./session";

const HUD_INTERVAL_MS = 120;
const STANDS_KEY = "arena-battle-stands";

const C = cartridge("arena-battle");

/* Cartridge identity plus the OS 9x chrome the arena frame is built from. */
const COL = {
  night: C.field,
  nightDeep: C.fieldDeep,
  floor: C.surface,
  floorDeep: C.surfaceDeep,
  ink: C.ink,
  paper: C.paper,
  accent: C.accent,
  rival: C.rival,
  danger: C.danger,
  reward: C.reward,
  prop: C.prop,
  text: C.text,
  wall: VGA.navy,
  wallMid: MIX.deepNavy,
  wallDark: MIX.night,
  grid: VGA.navy,
  ball: VGA.yellow,
  ballDeep: MIX.brown,
  hp: VGA.lime,
  energy: VGA.cyan,
  warn: VGA.yellow,
} as const;

type BannerVariant = "normal" | "count" | "small";

type PointList = Array<[number, number]>;

interface Projection {
  s: number;
  cx: number;
  cy: number;
}

interface InputState {
  up: boolean;
  down: boolean;
  left: boolean;
  right: boolean;
}

interface Particle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  g: number;
  life: number;
  max: number;
  col: number;
  size: number;
  rect: boolean;
}

interface Ring {
  x: number;
  y: number;
  r0: number;
  r1: number;
  life: number;
  max: number;
  col: number;
  arc?: number;
  ang?: number;
}

interface Beam {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  col: number;
  life: number;
  max: number;
}

interface FloatText {
  x: number;
  y: number;
  txt: string;
  col: number;
  size: number;
  life: number;
  max: number;
}

interface BannerState {
  text: string;
  col: number;
  until: number;
  variant: BannerVariant;
}

interface FighterArt {
  body: number;
  shade: number;
  face: number;
  detail: number;
}

export interface ArenaSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

/* Fighter silhouettes stay shape-coded: hood, hexagon, octagon, horned bruiser. */
const FIGHTER_ART: readonly FighterArt[] = [
  { body: VGA.magenta, shade: MIX.deepPurple, face: MIX.deepPurple, detail: VGA.white },
  { body: VGA.yellow, shade: MIX.brown, face: VGA.yellow, detail: VGA.maroon },
  { body: VGA.cyan, shade: MIX.deepNavy, face: MIX.deepNavy, detail: VGA.white },
  { body: VGA.white, shade: VGA.gray, face: VGA.silver, detail: VGA.navy },
];

/* Seven-pixel ball stamped at an integer scale so it stays crisp. */
const BALL_SPRITE: readonly string[] = [
  "..YYY..",
  ".YWWYY.",
  "YWWYYYD",
  "YWYYYDD",
  "YYYYYDD",
  ".YYYDD.",
  "..YYD..",
];
const BALL_PALETTE: Record<string, number> = { Y: VGA.yellow, W: VGA.white, D: MIX.brown };

function teamColor(team: number): number {
  return snapToPalette(teamAt(team).col);
}

function teamDeep(team: number): number {
  return team === 1 ? MIX.deepTeal : MIX.deepMaroon;
}

function pointInPoly(x: number, y: number, poly: readonly Vec[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i, i += 1) {
    const a = poly[i];
    const b = poly[j];
    if (!a || !b) continue;
    const intersect = a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x;
    if (intersect) inside = !inside;
  }
  return inside;
}

function quadPoints(
  x0: number,
  y0: number,
  cx: number,
  cy: number,
  x1: number,
  y1: number,
  steps = 6,
): PointList {
  const out: PointList = [];
  for (let i = 1; i <= steps; i += 1) {
    const t = i / steps;
    const mt = 1 - t;
    out.push([
      mt * mt * x0 + 2 * mt * t * cx + t * t * x1,
      mt * mt * y0 + 2 * mt * t * cy + t * t * y1,
    ]);
  }
  return out;
}

function fighterOutline(f: number, x: number, y: number, r: number): PointList {
  if (f === 0) {
    const pts: PointList = [[x, y - r * 1.16]];
    pts.push(...quadPoints(x, y - r * 1.16, x + r * 1.12, y - r * 0.24, x + r * 0.86, y + r * 0.72));
    pts.push(...quadPoints(x + r * 0.86, y + r * 0.72, x, y + r * 1.12, x - r * 0.86, y + r * 0.72));
    pts.push(...quadPoints(x - r * 0.86, y + r * 0.72, x - r * 1.12, y - r * 0.24, x, y - r * 1.16));
    return pts;
  }
  if (f === 1) {
    const pts: PointList = [];
    for (let i = 0; i < 6; i += 1) {
      const a = -Math.PI / 2 + (i * Math.PI) / 3;
      pts.push([x + Math.cos(a) * r, y + Math.sin(a) * r]);
    }
    return pts;
  }
  if (f === 2) {
    const pts: PointList = [];
    for (let i = 0; i < 8; i += 1) {
      const a = Math.PI / 8 + (i * Math.PI) / 4;
      pts.push([x + Math.cos(a) * r * 1.04, y + Math.sin(a) * r * 1.04]);
    }
    return pts;
  }
  return [
    [x - r * 0.6, y - r * 0.74],
    [x - r * 1.02, y - r * 1.32],
    [x - r * 0.5, y - r * 0.96],
    ...quadPoints(x - r * 0.5, y - r * 0.96, x, y - r * 1.18, x + r * 0.5, y - r * 0.96),
    [x + r * 1.02, y - r * 1.32],
    [x + r * 0.6, y - r * 0.74],
    ...quadPoints(x + r * 0.6, y - r * 0.74, x + r * 1.14, y + r * 0.22, x + r * 0.72, y + r * 0.82),
    ...quadPoints(x + r * 0.72, y + r * 0.82, x, y + r * 1.16, x - r * 0.72, y + r * 0.82),
    ...quadPoints(x - r * 0.72, y + r * 0.82, x - r * 1.14, y + r * 0.22, x - r * 0.6, y - r * 0.74),
  ];
}

function outlinePoints(
  g: Phaser.GameObjects.Graphics,
  pts: PointList,
  color: number,
  size = 2,
): void {
  for (let i = 0; i < pts.length; i += 1) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    if (!a || !b) continue;
    pixelLine(g, a[0], a[1], b[0], b[1], color, size);
  }
}

export class ArenaBattleScene extends Phaser.Scene {
  readonly session: ArenaSession;

  private readonly shell: GameShell;
  private readonly hooks: ArenaSceneHooks;

  private backdrop: Phaser.GameObjects.TileSprite | null = null;
  private floorG: Phaser.GameObjects.Graphics | null = null;
  private entityG: Phaser.GameObjects.Graphics | null = null;
  private fxG: Phaser.GameObjects.Graphics | null = null;
  private bannerText: Phaser.GameObjects.Text | null = null;
  private toastText: Phaser.GameObjects.Text | null = null;
  private hintText: Phaser.GameObjects.Text | null = null;
  private labelTexts: Phaser.GameObjects.Text[] = [];
  private floatTexts: Phaser.GameObjects.Text[] = [];
  private floatPool: FloatText[] = [];

  private projection: Projection = { s: 1, cx: 0, cy: 0 };
  private padVisible = false;
  private hudAccumulator = 0;
  private clockMs = 0;
  private floorKey = "";

  private readonly keys = new Set<string>();
  private mouse = { x: null as number | null, y: null as number | null, left: false };
  private pending = { skill: false, dash: false, grab: false };

  private parts: Particle[] = [];
  private rings: Ring[] = [];
  private beams: Beam[] = [];
  private cracks: Vec[] = [];
  private shakeUntil = 0;
  private banner: BannerState | null = null;
  private toast: { text: string; until: number } | null = null;

  constructor(shell: GameShell, hooks: ArenaSceneHooks) {
    super("arena-battle");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new ArenaSession({ onMatchEnd: (result) => this.showResult(result) });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(COL.night);
    this.backdrop = this.add
      .tileSprite(
        0,
        0,
        this.scale.width,
        this.scale.height,
        patternTexture(this, STANDS_KEY, COL.night, COL.nightDeep, DITHER.check50, 2),
      )
      .setOrigin(0, 0);
    this.floorG = this.add.graphics();
    this.entityG = this.add.graphics();
    this.fxG = this.add.graphics();

    this.bannerText = this.add
      .text(0, 0, "", pixelTextStyle(32, hex(VGA.white), { family: "display", bold: true }))
      .setOrigin(0.5, 0.5)
      .setVisible(false);
    this.toastText = this.add
      .text(0, 0, "", {
        ...pixelTextStyle(12, hex(VGA.white), { bold: true }),
        backgroundColor: hex(MIX.night),
        padding: { x: 12, y: 5 },
      })
      .setOrigin(0.5, 1)
      .setVisible(false);
    this.hintText = this.add
      .text(0, 0, "", {
        ...pixelTextStyle(12, hex(MIX.silverLight)),
        backgroundColor: hex(MIX.night),
        padding: { x: 4, y: 2 },
      })
      .setOrigin(0, 1)
      .setVisible(false);
    for (let i = 0; i < 4; i += 1) {
      this.labelTexts.push(
        this.add
          .text(0, 0, "", {
            ...pixelTextStyle(12, hex(VGA.white), { bold: true }),
            backgroundColor: hex(MIX.night),
            padding: { x: 3, y: 1 },
          })
          .setOrigin(0.5, 1),
      );
    }
    for (let i = 0; i < 10; i += 1) {
      this.floatTexts.push(
        this.add
          .text(0, 0, "", pixelTextStyle(14, hex(VGA.white), { family: "display", bold: true }))
          .setOrigin(0.5, 1)
          .setVisible(false),
      );
    }

    this.padVisible = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
    this.shell.setPadsVisible(this.padVisible);
    this.layout();
    this.bindInput();
    window.addEventListener("blur", this.handleBlur);
    this.scale.on("resize", this.layout, this);
    this.updateHud();

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      window.removeEventListener("blur", this.handleBlur);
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
    this.pollPad();
    const frozen = this.shell.isPaused() || this.shell.isDialogOpen();
    if (!frozen) {
      if (this.session.online) {
        this.session.online.sendLocalInput(fromCommand(this.buildCommand()));
        this.session.online.update();
      } else {
        this.session.advance(dt, this.buildCommands());
      }
    }
    for (const event of this.session.takeEvents()) this.handleEvent(event, dt);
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
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  restartLevel(): void {
    if (this.session.online) return;
    this.closeDialogs();
    this.session.restart();
    this.resetView();
  }

  nextLevel(): void {
    if (this.session.online) return;
    this.closeDialogs();
    this.session.next();
    this.resetView();
  }

  /** Pause menu: wipes progress and starts the campaign over at level 1. */
  newGame(): void {
    if (this.session.online) return;
    this.closeDialogs();
    this.session.newGame();
    this.resetView();
  }

  /** Loads an arbitrary level for practice; progress and records are never saved. */
  loadLevel(index: number): void {
    if (this.session.online) return;
    this.closeDialogs();
    this.session.cheatJump(Math.max(1, Math.floor(Number(index) || 1)));
    this.resetView();
  }

  /** Level block for the shared cheat menu. */
  cheatLevels(): CheatLevelNav {
    const session = this.session;
    const online = session.onlineMode;
    return {
      level: session.levelIndex,
      disabled: online,
      hint: online
        ? "Cheat dinonaktifkan di room online."
        : `Levels 1-${CAMPAIGN_LEVELS}, 101+ endless. Jumps are practice runs.`,
      select: (level) => this.loadLevel(level),
      next: () => this.loadLevel(session.levelIndex + 1),
      prev: () => this.loadLevel(session.levelIndex - 1),
    };
  }

  hint(): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    this.session.toggleHint();
    this.updateHud();
  }

  cycleFighter(direction = 1): void {
    if (this.session.online) return;
    this.session.cycleFighter(direction);
    this.resetView();
    this.showToast(`${fighterAt(this.session.fighter).name} \u00b7 P1`, 1.4);
  }

  private resetView(): void {
    this.parts = [];
    this.rings = [];
    this.beams = [];
    this.cracks = [];
    this.banner = null;
    this.toast = null;
    this.floatPool = [];
    this.floorKey = "";
    this.updateHud();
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

  private handlePointerDown(pointer: Phaser.Input.Pointer): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    if (pointer.rightButtonDown()) {
      this.pending.skill = true;
      return;
    }
    this.mouse.left = true;
    this.mouse.x = pointer.x;
    this.mouse.y = pointer.y;
  }

  private handlePointerMove(pointer: Phaser.Input.Pointer): void {
    this.mouse.x = pointer.x;
    this.mouse.y = pointer.y;
  }

  private handlePointerUp(): void {
    this.mouse.left = false;
  }

  private readonly handleBlur = (): void => {
    this.keys.clear();
    this.mouse.left = false;
  };

  private handleKeyDown(event: KeyboardEvent): void {
    const target = event.target;
    if (
      target instanceof HTMLElement &&
      target.closest("input, textarea, select, [contenteditable]")
    ) {
      return;
    }
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const code = event.code;
    this.keys.add(code);
    if (event.repeat) return;
    switch (code) {
      case "Space":
        event.preventDefault();
        this.pending.dash = true;
        break;
      case "KeyE":
        event.preventDefault();
        this.pending.grab = true;
        break;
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
      case "KeyF":
        event.preventDefault();
        this.cycleFighter(event.shiftKey ? -1 : 1);
        break;
      case "KeyB":
        event.preventDefault();
        this.togglePad();
        break;
      default:
        break;
    }
  }

  private handleKeyUp(event: KeyboardEvent): void {
    this.keys.delete(event.code);
  }

  private inputState(): InputState {
    const held = (code: string): boolean => this.keys.has(code);
    return {
      up: held("KeyW") || this.shell.isControlDown(0, "up"),
      down: held("KeyS") || this.shell.isControlDown(0, "down"),
      left: held("KeyA") || this.shell.isControlDown(0, "left"),
      right: held("KeyD") || this.shell.isControlDown(0, "right"),
    };
  }

  private pollPad(): void {
    const frozen = this.shell.isPaused() || this.shell.isDialogOpen();
    const hint = this.shell.consumePress(0, "hint");
    const fighter = this.shell.consumePress(0, "fighter");
    if (frozen) return;
    if (hint) this.hint();
    if (fighter) this.cycleFighter(1);
  }

  private screenToWorld(px: number, py: number): Vec {
    const { s, cx, cy } = this.projection;
    return { x: (px - cx) / s, y: (py - cy) / (s * K) };
  }

  private localSeat(): number {
    return this.session.online?.seat ?? 0;
  }

  private buildCommand(): Command {
    const input = this.inputState();
    const mx = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    const my = (input.down ? 1 : 0) - (input.up ? 1 : 0);
    let aimX: number | null = null;
    let aimY: number | null = null;
    if (this.mouse.x !== null && this.mouse.y !== null) {
      const world = this.screenToWorld(this.mouse.x, this.mouse.y);
      aimX = world.x;
      aimY = world.y;
    } else if (mx || my) {
      const player = this.session.state.players[this.localSeat()];
      if (player) {
        aimX = player.x + mx * 140;
        aimY = player.y + my * 140;
      }
    }
    const cmd: Command = {
      mx,
      my,
      ax: aimX,
      ay: aimY,
      atk: this.mouse.left || this.shell.isControlDown(0, "attack"),
      skl: this.pending.skill || this.shell.consumePress(0, "skill"),
      dash: this.pending.dash || this.shell.consumePress(0, "dash"),
      grab: this.pending.grab || this.shell.consumePress(0, "grab"),
    };
    this.pending.skill = false;
    this.pending.dash = false;
    this.pending.grab = false;
    return cmd;
  }

  private buildCommands(): Array<Command | null> {
    return [this.buildCommand(), null, null, null];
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
    const margin = 8;
    const padReserve = this.padVisible ? Math.min(170, height * 0.28) : 0;
    const availableW = Math.max(120, width - margin * 2);
    const availableH = Math.max(160, height - margin * 2 - padReserve);
    const s = clamp(Math.min(availableW / 1480, availableH / 660), 0.1, 2.5);
    this.projection = { s, cx: width / 2, cy: margin + availableH / 2 + 10 };
    this.floorKey = "";
    this.backdrop?.setSize(width, height);
    this.hintText?.setWordWrapWidth(Math.max(120, width - 20));
    this.toastText?.setWordWrapWidth(Math.max(120, width - 24));
  }

  private px(x: number): number {
    return this.projection.cx + x * this.projection.s;
  }

  private py(y: number): number {
    return this.projection.cy + y * this.projection.s * K;
  }

  /* ------------------------------- rendering ------------------------------- */

  private render(): void {
    this.drawFloor();
    this.drawEntities();
    this.drawFx();
    this.drawTexts();
  }

  private drawFloor(): void {
    const g = this.floorG;
    if (!g) return;
    const layout = this.session.state.arena;
    const key = `${layout.index}|${layout.patternIndex}|${layout.seed}|${this.projection.s.toFixed(4)}|${this.scale.width}x${this.scale.height}`;
    if (key === this.floorKey) return;
    this.floorKey = key;
    g.clear();

    const s = this.projection.s;
    const poly = layout.poly;
    const pts: PointList = poly.map((v) => [this.px(v.x), this.py(v.y)]);
    const first = pts[0] ?? [0, 0];
    const bounds = pts.reduce(
      (acc, p) => ({
        x0: Math.min(acc.x0, p[0]),
        y0: Math.min(acc.y0, p[1]),
        x1: Math.max(acc.x1, p[0]),
        y1: Math.max(acc.y1, p[1]),
      }),
      { x0: first[0], y0: first[1], x1: first[0], y1: first[1] },
    );

    // Stepped stands around the field: three dithered bands, darkest outside.
    for (let ring = 3; ring >= 1; ring -= 1) {
      const off = ring * 22;
      const base = ring === 1 ? MIX.deepPurple : ring === 2 ? COL.floorDeep : COL.night;
      const alt = ring === 1 ? COL.floorDeep : ring === 2 ? COL.night : COL.nightDeep;
      ditherFill(
        g,
        bounds.x0 - off,
        bounds.y0 - off,
        bounds.x1 - bounds.x0 + off * 2,
        bounds.y1 - bounds.y0 + off * 2,
        base,
        alt,
        DITHER.check25,
        4,
      );
    }

    // Crowd: structured rows of solid VGA spectator pixels instead of
    // translucent circles. Deterministic so a resize redraws the same stands.
    const crowd = [VGA.magenta, VGA.cyan, VGA.yellow, VGA.silver, VGA.red, VGA.green] as const;
    for (let wy = -layout.B - 100; wy <= layout.B + 100; wy += 26) {
      for (let wx = -layout.A - 120; wx <= layout.A + 120; wx += 16) {
        if (pointInPoly(wx, wy, poly)) continue;
        const pick = Math.abs((wx * 31 + wy * 17) | 0) % crowd.length;
        const col = crowd[pick] ?? VGA.gray;
        const sx = this.px(wx);
        const sy = this.py(wy) - 4 * s;
        pixelRect(g, sx, sy, 4, 2, col);
        if ((Math.abs(wx + wy) | 0) % 3 === 0) pixelRect(g, sx, sy - 2, 2, 2, VGA.gray);
      }
    }

    // Arena floor: flat cartridge surface with a stepped dither texture.
    fillPolygon(g, pts, COL.floor);
    ditherPolygon(g, pts, VGA.purple, { rowStep: 10, period: 10, duty: 3 });

    // Grid sampled inside the polygon, one pixel line at a time.
    for (let x = -layout.A; x <= layout.A; x += 80) {
      let inside = pointInPoly(x, -layout.B, poly);
      for (let y = -layout.B + 8; y <= layout.B; y += 8) {
        const now = pointInPoly(x, y, poly);
        if (inside && now) {
          pixelLine(g, this.px(x), this.py(y - 8), this.px(x), this.py(y), COL.grid, 1);
        }
        inside = now;
      }
    }
    for (let y = -layout.B; y <= layout.B; y += 80) {
      let inside = pointInPoly(-layout.A, y, poly);
      for (let x = -layout.A + 8; x <= layout.A; x += 8) {
        const now = pointInPoly(x, y, poly);
        if (inside && now) {
          pixelLine(g, this.px(x - 8), this.py(y), this.px(x), this.py(y), COL.grid, 1);
        }
        inside = now;
      }
    }

    // Centre line, rings and a raised medallion.
    for (let y = -layout.B; y < layout.B; y += 18) {
      pixelLine(
        g,
        this.px(0),
        this.py(y),
        this.px(0),
        this.py(Math.min(layout.B, y + 10)),
        VGA.gray,
        1,
      );
    }
    pixelEllipseOutline(
      g,
      this.px(0),
      this.py(0),
      Math.max(8, 120 * s),
      Math.max(5, 120 * s * K),
      COL.accent,
      Math.max(2, Math.round(3 * s)),
    );
    pixelEllipseOutline(
      g,
      this.px(0),
      this.py(0),
      Math.max(4, 46 * s),
      Math.max(3, 46 * s * K),
      COL.accent,
      Math.max(1, Math.round(2 * s)),
    );
    bevelRect(g, this.px(0) - 10, this.py(0) - 7, 20, 14, {
      fill: COL.floorDeep,
      light: COL.accent,
      dark: VGA.black,
      thickness: 2,
    });
    pixelRect(g, this.px(0) - 2, this.py(0) - 2, 4, 4, COL.accent);

    // Goal mouths, nets, posts and the anti-camp zone.
    for (const side of [-1, 1] as const) {
      const teamIndex = side === -1 ? 0 : 1;
      const col = teamColor(teamIndex);
      const deep = teamDeep(teamIndex);
      const x0 = side * layout.A;
      const x1 = side * (layout.A + layout.GD);
      const mouth: PointList = [
        [this.px(x0), this.py(-layout.GH)],
        [this.px(x1), this.py(-layout.GH)],
        [this.px(x1), this.py(layout.GH)],
        [this.px(x0), this.py(layout.GH)],
      ];
      fillPolygon(g, mouth, deep);
      ditherPolygon(g, mouth, col, { rowStep: 6, period: 8, duty: 4 });
      pixelLine(g, this.px(x0), this.py(-layout.GH), this.px(x0), this.py(layout.GH), col, 2);
      for (let i = 1; i < 5; i += 1) {
        const yy = -layout.GH + (i * layout.GH * 2) / 5;
        pixelLine(g, this.px(x0), this.py(yy), this.px(x1), this.py(yy), col, 1);
      }
      for (let i = 1; i < 4; i += 1) {
        const xx = x0 + ((x1 - x0) * i) / 4;
        pixelLine(g, this.px(xx), this.py(-layout.GH), this.px(xx), this.py(layout.GH), col, 1);
      }

      const zx = side === -1 ? -layout.A : layout.A - 150;
      ditherFill(
        g,
        this.px(zx),
        this.py(-layout.GH - 40),
        150 * s,
        (layout.GH * 2 + 80) * s * K,
        deep,
        COL.floor,
        DITHER.check25,
        8,
      );

      const ph = 46 * s;
      const pw = Math.max(2, 5 * s);
      for (const yy of [-layout.GH, layout.GH]) {
        const gx = this.px(x0);
        const gy = this.py(yy);
        pixelEllipse(g, gx, gy, Math.max(2, 11 * s), Math.max(1, 5 * s), deep);
        fillPolygon(
          g,
          [
            [gx - pw, gy],
            [gx, gy - 2 * s],
            [gx, gy - 2 * s - ph],
            [gx - pw, gy - ph],
          ],
          col,
        );
        pixelRect(g, gx - pw * 0.3, gy - ph - 2 * s, Math.max(1, pw * 1.3), ph, col);
        pixelRect(g, gx - pw * 0.3, gy - ph - 2 * s, Math.max(1, pw * 0.4), ph, VGA.white);
      }
      pixelLine(
        g,
        this.px(x0),
        this.py(-layout.GH) - ph - 2 * s,
        this.px(x0),
        this.py(layout.GH) - ph - 2 * s,
        col,
        Math.max(2, Math.round(3.5 * s)),
      );
    }

    // Walls: extruded quads, far to near, shaded by facing.
    const wallH = 30 * s;
    const walls = layout.edges
      .filter((edge) => !edge.goal)
      .map((edge) => ({ edge, y: (edge.a.y + edge.b.y) / 2 }))
      .sort((a, b) => a.y - b.y);
    for (const { edge } of walls) {
      const ax = this.px(edge.a.x);
      const ay = this.py(edge.a.y);
      const bx = this.px(edge.b.x);
      const by = this.py(edge.b.y);
      const lit = clamp(0.5 + 0.4 * -edge.ny, 0.25, 0.9);
      const face = lit > 0.7 ? VGA.purple : lit > 0.45 ? VGA.navy : MIX.deepNavy;
      fillPolygon(
        g,
        [
          [ax, ay],
          [bx, by],
          [bx, by - wallH],
          [ax, ay - wallH],
        ],
        face,
      );
      pixelLine(g, ax, ay - wallH, bx, by - wallH, COL.accent, Math.max(1, Math.round(2 * s)));
    }
  }

  private drawEntities(): void {
    const g = this.entityG;
    if (!g) return;
    g.clear();
    const st = this.session.state;
    const t = this.clockMs;

    for (const bar of st.barriers) {
      if (bar.hp > 0) {
        pixelEllipse(
          g,
          this.px(bar.x),
          this.py(bar.y),
          Math.max(3, bar.w * 0.55 * this.projection.s),
          Math.max(2, bar.h * 1.1 * this.projection.s * K),
          VGA.black,
        );
      }
    }

    interface Item {
      y: number;
      draw: () => void;
    }
    const items: Item[] = [];
    for (const bar of st.barriers) {
      if (bar.hp > 0) items.push({ y: bar.y, draw: () => this.drawBarrier(g, bar) });
    }
    for (const p of st.players) items.push({ y: p.y, draw: () => this.drawPlayer(g, p, t) });
    items.push({ y: st.ball.y + 2, draw: () => this.drawBall(g, st.ball) });
    items.sort((a, b) => a.y - b.y);
    for (const item of items) item.draw();

    // Goal mouth pulse as a discrete two-step blink.
    for (const side of [-1, 1] as const) {
      const teamIndex = side === -1 ? 0 : 1;
      const on = Math.sin(t * 0.004 + side) > 0;
      pixelRect(
        g,
        this.px(side * st.arena.A) - 3 * this.projection.s,
        this.py(-st.arena.GH),
        6 * this.projection.s,
        st.arena.GH * 2 * this.projection.s * K,
        on ? teamColor(teamIndex) : teamDeep(teamIndex),
      );
    }
  }

  private drawPlayer(g: Phaser.GameObjects.Graphics, p: PlayerState, tNow: number): void {
    const s = this.projection.s;
    const col = teamColor(p.team);
    const deep = teamDeep(p.team);
    const art = FIGHTER_ART[p.f] ?? FIGHTER_ART[0]!;

    if (p.koT > 0) {
      const sp = this.session.state.arena.spawns[p.slot] ?? { x: 0, y: 0 };
      const frac = 1 - p.koT / 5;
      const cx = this.px(sp.x);
      const cy = this.py(sp.y);
      const rx = Math.max(6, 26 * s);
      const ry = Math.max(4, 26 * s * K);
      pixelEllipseOutline(g, cx, cy, rx, ry, deep, Math.max(1, Math.round(3 * s)));
      const segments = 24;
      for (let i = 0; i < Math.round(segments * frac); i += 1) {
        const a = -Math.PI / 2 + (i / segments) * Math.PI * 2;
        pixelRect(g, cx + Math.cos(a) * rx - 1, cy + Math.sin(a) * ry - 1, 3, 3, col);
      }
      return;
    }

    const mx = this.px(p.x);
    const my = this.py(p.y);

    // Team marker: triangle or diamond, always paired with text.
    const marker = Math.max(8, 32 * s);
    const markerH = marker * K;
    const markerPts: PointList =
      teamAt(p.team).shape === "tri"
        ? [
            [mx, my - markerH],
            [mx + marker * 0.9, my + markerH * 0.7],
            [mx - marker * 0.9, my + markerH * 0.7],
          ]
        : [
            [mx, my - markerH],
            [mx + marker, my],
            [mx, my + markerH],
            [mx - marker, my],
          ];
    fillPolygon(g, markerPts, deep);
    outlinePoints(g, markerPts, col, 2);

    // Ground shadow.
    pixelEllipse(
      g,
      mx,
      my,
      Math.max(5, PR * 0.95 * s),
      Math.max(3, PR * 0.475 * s),
      VGA.black,
    );

    const bx = mx;
    const by = my - 20 * s;
    const r = Math.max(5, PR * s);
    const topY = by - FH * s;
    const sideH = FH * s;
    const visible = p.invulnT <= 0 || Math.floor(tNow / 90) % 2 === 0;

    if (visible) {
      // Extruded body: stacked silhouettes, then the lit top surface.
      for (let i = 6; i >= 1; i -= 1) {
        fillPolygon(g, fighterOutline(p.f, bx, topY + (sideH * i) / 6, r), art.shade);
      }
      const body = fighterOutline(p.f, bx, topY, r);
      fillPolygon(g, body, art.body);
      outlinePoints(g, body, col, Math.max(1, Math.round(2.6 * s)));
      this.drawFace(g, p.f, bx, topY, r * 0.8);
    }

    // Aim telegraph: solid wedge plus a dashed line in team colour.
    const dx = Math.cos(p.aim);
    const dy = Math.sin(p.aim) * K;
    const dl = Math.hypot(dx, dy) || 1;
    const ux = dx / dl;
    const uy = dy / dl;
    const aimLen = r + 9 * s;
    fillPolygon(
      g,
      [
        [bx + ux * aimLen, topY + uy * aimLen],
        [bx + ux * r * 0.8 - uy * 5 * s, topY + uy * r * 0.8 + ux * 5 * s],
        [bx + ux * r * 0.8 + uy * 5 * s, topY + uy * r * 0.8 - ux * 5 * s],
      ],
      VGA.white,
    );
    for (let d = r + 14 * s; d < r + 52 * s; d += 10) {
      pixelRect(g, bx + ux * d - 1, topY + uy * d - 1, 2, 2, col);
    }

    if (p.flashT > 0) {
      outlinePoints(g, fighterOutline(p.f, bx, topY, r + 2), VGA.white, 2);
    }
    if (p.stunT > 0) {
      const star = Math.max(2, Math.round(4.8 * s));
      for (let i = 0; i < 3; i += 1) {
        const a = tNow * 0.008 + i * 2.1;
        pixelRect(
          g,
          bx + Math.cos(a) * r * 0.9 - star / 2,
          topY - r - 6 * s + Math.sin(a) * 3 * s - star / 2,
          star,
          star,
          VGA.yellow,
        );
      }
    }

    // Segmented HP and energy meters in sunken wells.
    const w = Math.max(24, Math.round(36 * s));
    const hpFrac = clamp(p.hp / Math.max(1, p.maxHp), 0, 1);
    const barY = topY - r - 16 * s;
    wellRect(g, bx - w / 2 - 1, barY - 1, w + 2, 8, VGA.black, {
      thickness: 1,
      light: VGA.gray,
      dark: MIX.deepGray,
    });
    const segs = 8;
    const segW = Math.floor(w / segs);
    for (let i = 0; i < segs; i += 1) {
      if (hpFrac < (i + 0.5) / segs) continue;
      pixelRect(g, bx - w / 2 + i * segW, barY + 1, segW - 1, 6, hpFrac > 0.35 ? col : COL.danger);
    }
    const enFrac = clamp(p.en / 100, 0, 1);
    wellRect(g, bx - w / 2 - 1, barY + 8, w + 2, 6, VGA.black, {
      thickness: 1,
      light: VGA.gray,
      dark: MIX.deepGray,
    });
    for (let i = 0; i < segs; i += 1) {
      if (enFrac < (i + 0.5) / segs) continue;
      pixelRect(g, bx - w / 2 + i * segW, barY + 9, segW - 1, 4, COL.energy);
    }

    const label = this.labelTexts[p.slot];
    if (label) {
      label
        .setVisible(true)
        .setText(p.bot ? "BOT" : `P${p.slot + 1}`)
        .setColor(hex(col))
        .setPosition(bx, barY - 6);
    }

    if (p.campT > 1.2 && Math.sin(tNow * 0.02) > 0) {
      pixelEllipseOutline(
        g,
        mx,
        my,
        Math.max(8, 40 * s),
        Math.max(5, 40 * s * K),
        COL.danger,
        Math.max(1, Math.round(2.5 * s)),
      );
    }
  }

  private drawFace(
    g: Phaser.GameObjects.Graphics,
    f: number,
    x: number,
    y: number,
    r: number,
  ): void {
    if (f === 0) {
      fillPolygon(
        g,
        [
          [x, y - r * 1.05],
          ...quadPoints(x, y - r * 1.05, x + r * 1.1, y - r * 0.2, x + r * 0.7, y + r * 0.6),
          [x - r * 0.7, y + r * 0.6],
          ...quadPoints(x - r * 0.7, y + r * 0.6, x - r * 1.1, y - r * 0.2, x, y - r * 1.05),
        ],
        COL.floorDeep,
      );
      pixelRect(g, x - r * 0.35, y - r * 0.1, 3, 3, VGA.white);
      pixelRect(g, x + r * 0.2, y - r * 0.1, 3, 3, VGA.white);
    } else if (f === 1) {
      pixelEllipse(g, x, y, Math.max(3, r * 0.82), Math.max(3, r * 0.82), MIX.brown);
      pixelRect(g, x - r * 0.62, y - r * 0.3, r * 1.24, Math.max(2, r * 0.34), VGA.yellow);
      pixelRect(g, x - r * 0.3, y - r * 0.24, 3, 3, VGA.black);
      pixelRect(g, x + r * 0.2, y - r * 0.24, 3, 3, VGA.black);
      pixelRect(g, x - r * 0.3, y + r * 0.34, r * 0.6, 2, VGA.yellow);
    } else if (f === 2) {
      pixelRect(g, x - r * 0.72, y - r * 0.34, r * 1.44, Math.max(2, r * 0.5), MIX.deepNavy);
      pixelRect(g, x - r * 0.56, y - r * 0.2, r * 1.12, Math.max(2, r * 0.22), VGA.cyan);
      pixelRect(g, x - r * 0.2, y + r * 0.3, r * 0.4, Math.max(2, r * 0.14), VGA.cyan);
    } else {
      for (let i = 0; i < 8; i += 1) {
        const a = (i / 8) * Math.PI * 2;
        pixelRect(g, x + Math.cos(a) * r * 0.72 - 1, y + Math.sin(a) * r * 0.72 - 1, 3, 3, VGA.white);
      }
      pixelRect(g, x - r * 0.5, y - r * 0.5, 3, 3, VGA.navy);
      pixelRect(g, x + r * 0.3, y - r * 0.5, 3, 3, VGA.navy);
      pixelEllipse(g, x, y + r * 0.34, Math.max(2, r * 0.3), Math.max(1, r * 0.18), VGA.silver);
    }
  }

  private drawBarrier(g: Phaser.GameObjects.Graphics, bar: BarrierLike): void {
    const s = this.projection.s;
    const co = Math.cos(bar.ang);
    const si = Math.sin(bar.ang);
    const corners = [
      [-bar.w / 2, -bar.h / 2],
      [bar.w / 2, -bar.h / 2],
      [bar.w / 2, bar.h / 2],
      [-bar.w / 2, bar.h / 2],
    ].map(([lx, ly]) => ({
      x: bar.x + (lx ?? 0) * co - (ly ?? 0) * si,
      y: bar.y + (lx ?? 0) * si + (ly ?? 0) * co,
    }));
    const hpFrac = bar.hp / Math.max(1, bar.max);
    const bhh = bar.hh * s;
    const edge = hpFrac > 0.6 ? VGA.green : hpFrac > 0.3 ? VGA.yellow : COL.danger;
    for (let i = 0; i < 4; i += 1) {
      const a = corners[i];
      const b = corners[(i + 1) % 4];
      if (!a || !b) continue;
      if ((a.y + b.y) / 2 < bar.y - 2) continue;
      fillPolygon(
        g,
        [
          [this.px(a.x), this.py(a.y)],
          [this.px(b.x), this.py(b.y)],
          [this.px(b.x), this.py(b.y) - bhh],
          [this.px(a.x), this.py(a.y) - bhh],
        ],
        COL.wallMid,
      );
    }
    const top: PointList = corners.map((v) => [this.px(v.x), this.py(v.y) - bhh]);
    fillPolygon(g, top, MIX.inkMuted);
    const topCenter = { x: this.px(bar.x), y: this.py(bar.y) - bhh };
    fillPolygon(
      g,
      top.map((v): [number, number] => [
        topCenter.x + (v[0] - topCenter.x) * 0.68,
        topCenter.y + (v[1] - topCenter.y) * 0.68,
      ]),
      COL.floorDeep,
    );
    outlinePoints(g, top, edge, Math.max(1, Math.round(2 * s)));
    pixelLine(
      g,
      this.px(bar.x - co * bar.w * 0.36),
      this.py(bar.y - si * bar.w * 0.36) - bhh,
      this.px(bar.x + co * bar.w * 0.36),
      this.py(bar.y + si * bar.w * 0.36) - bhh,
      edge,
      Math.max(1, Math.round(3 * s)),
    );
    if (hpFrac < 0.55) {
      pixelLine(
        g,
        this.px(bar.x - co * 20 + si * 8),
        this.py(bar.y - si * 20 - co * 8) - bhh,
        this.px(bar.x + si * 4),
        this.py(bar.y - co * 4) - bhh,
        VGA.black,
        2,
      );
      pixelLine(
        g,
        this.px(bar.x + si * 4),
        this.py(bar.y - co * 4) - bhh,
        this.px(bar.x + co * 24 - si * 6),
        this.py(bar.y + si * 24 + co * 6) - bhh,
        VGA.black,
        2,
      );
    }
  }

  private drawBall(g: Phaser.GameObjects.Graphics, b: BallLike): void {
    const s = this.projection.s;
    for (let i = 0; i < b.trail.length; i += 1) {
      const t = b.trail[i];
      if (!t) continue;
      const frac = (i + 1) / b.trail.length;
      const col = frac > 0.66 ? VGA.yellow : frac > 0.33 ? VGA.olive : MIX.brown;
      pixelEllipse(
        g,
        this.px(t.x),
        this.py(t.y) - 10 * s,
        Math.max(1, BR * s * 0.2 * frac),
        Math.max(1, BR * s * 0.12 * frac),
        col,
      );
    }
    pixelEllipse(
      g,
      this.px(b.x),
      this.py(b.y),
      Math.max(3, BR * 0.9 * s),
      Math.max(2, BR * 0.45 * s),
      VGA.black,
    );
    const scale = Math.max(1, Math.round((BR * s) / 3.5));
    stampSprite(g, BALL_SPRITE, BALL_PALETTE, this.px(b.x), this.py(b.y) - 10 * s, scale);
  }

  private drawFx(): void {
    const g = this.fxG;
    if (!g) return;
    g.clear();
    const s = this.projection.s;
    const st = this.session.state;

    for (const crack of this.cracks) this.drawCrack(g, crack.x, crack.y);

    for (const pr of st.proj) {
      const bx = this.px(pr.x);
      const by = this.py(pr.y) - 18 * s;
      const col = snapToPalette(pr.col);
      pixelLine(
        g,
        bx - pr.vx * 0.02 * s,
        by - pr.vy * 0.02 * s * K,
        bx,
        by,
        col,
        Math.max(1, Math.round(pr.r * s * 0.9)),
      );
      pixelEllipse(g, bx, by, Math.max(2, pr.r * s * 0.6), Math.max(2, pr.r * s * 0.6), VGA.white);
      pixelEllipseOutline(g, bx, by, Math.max(3, pr.r * s), Math.max(3, pr.r * s), col, 2);
    }

    for (const beam of this.beams) {
      const a = beam.life / beam.max;
      const x1 = this.px(beam.x1);
      const y1 = this.py(beam.y1) - 20 * s;
      const x2 = this.px(beam.x2);
      const y2 = this.py(beam.y2) - 20 * s;
      pixelLine(g, x1, y1, x2, y2, beam.col, Math.max(1, Math.round(22 * s * a)));
      pixelLine(g, x1, y1, x2, y2, VGA.white, Math.max(1, Math.round(6 * s * a)));
      pixelLine(g, x1, y1, x2, y2, VGA.white, Math.max(1, Math.round(2 * s * a)));
    }

    for (const ring of this.rings) {
      const t = 1 - ring.life / ring.max;
      const r = ring.r0 + (ring.r1 - ring.r0) * t;
      pixelEllipseOutline(
        g,
        this.px(ring.x),
        this.py(ring.y),
        Math.max(2, r * s),
        Math.max(2, r * s * K),
        ring.col,
        Math.max(1, Math.round(3 * s * (1 - t) + 1)),
      );
    }

    for (const p of this.parts) {
      const a = clamp(p.life / p.max, 0, 1);
      const x = this.px(p.x);
      const y = this.py(p.y) - p.z * s;
      if (p.rect) {
        pixelRect(
          g,
          x - (p.size * s) / 2,
          y - (p.size * s) / 2,
          Math.max(1, p.size * s),
          Math.max(1, p.size * s * 0.7),
          p.col,
        );
      } else {
        pixelEllipse(g, x, y, Math.max(1, p.size * s * a), Math.max(1, p.size * s * a), p.col);
      }
    }
  }

  private drawCrack(g: Phaser.GameObjects.Graphics, x: number, y: number): void {
    const s = this.projection.s;
    const rng = mulberrySeeded((x * 13 + y * 7) | 0);
    for (let i = 0; i < 7; i += 1) {
      const a = rng() * Math.PI * 2;
      let cx0 = x;
      let cy0 = y;
      const segs = 3 + ((rng() * 3) | 0);
      for (let seg = 0; seg < segs; seg += 1) {
        const nx = cx0 + Math.cos(a + (rng() * 2 - 1) * 0.5) * (14 + rng() * 20);
        const ny = cy0 + Math.sin(a + (rng() * 2 - 1) * 0.5) * (14 + rng() * 20);
        pixelLine(g, this.px(cx0), this.py(cy0), this.px(nx), this.py(ny), VGA.black, 2);
        cx0 = nx;
        cy0 = ny;
      }
    }
    pixelEllipseOutline(
      g,
      this.px(x),
      this.py(y),
      Math.max(6, 40 * s),
      Math.max(4, 40 * s * K),
      VGA.cyan,
      2,
    );
  }

  private drawTexts(): void {
    const { width, height } = this.scale;

    if (this.banner && this.clockMs < this.banner.until) {
      const node = this.bannerText;
      if (node) {
        const variant = this.banner.variant;
        const size = variant === "count" ? 40 : variant === "small" ? 24 : width < 520 ? 24 : 32;
        node
          .setVisible(true)
          .setText(this.banner.text)
          .setColor(hex(snapToPalette(this.banner.col)))
          .setFontSize(size)
          .setPosition(width / 2, height * 0.24);
      }
    } else {
      this.bannerText?.setVisible(false);
    }

    if (this.toast && this.clockMs < this.toast.until) {
      this.toastText
        ?.setVisible(true)
        .setText(this.toast.text)
        .setFontSize(12)
        .setPosition(width / 2, height - 12);
    } else {
      this.toastText?.setVisible(false);
    }

    const hint = this.hintText;
    if (hint) {
      const text = this.session.hintOn ? this.hintLine() : "";
      hint.setVisible(Boolean(text)).setText(text).setFontSize(12).setPosition(10, height - 10);
    }

    for (let i = 0; i < this.floatTexts.length; i += 1) {
      const node = this.floatTexts[i];
      const entry = this.floatPool[i];
      if (!node) continue;
      if (!entry) {
        node.setVisible(false);
        continue;
      }
      const a = clamp(entry.life / entry.max, 0, 1);
      const size = entry.size >= 20 ? 24 : entry.size >= 14 ? 16 : 14;
      node
        .setVisible(true)
        .setText(entry.txt)
        .setColor(hex(snapToPalette(entry.col)))
        .setFontSize(size)
        .setPosition(
          this.px(entry.x),
          this.py(entry.y) - (1 - a) * 40 * this.projection.s - 30 * this.projection.s,
        );
    }

    for (const p of this.session.state.players) {
      if (p.koT > 0) this.labelTexts[p.slot]?.setVisible(false);
    }
  }

  private hintLine(): string {
    const st = this.session.state;
    const me = st.players[this.localSeat()];
    if (!me) return "";
    if (st.phase === "countdown") return "Hint: bersiap \u00b7 WASD gerak \u00b7 klik serang \u00b7 Spasi dash";
    if (st.phase === "goal") return "Hint: gol! Barrier pulih di ronde baru";
    if (st.phase === "roundend" || st.phase === "matchend") return "Hint: ronde selesai";
    if (st.ball.carrier === me.slot) return "Hint: bawa bola ke gawang lawan (kanan) \u00b7 E oper \u00b7 klik tembak";
    if (st.ball.carrier >= 0) return "Hint: rebut bola dari pembawa \u00b7 klik untuk menyerang";
    if (me.hp / Math.max(1, me.maxHp) < 0.3) return "Hint: HP rendah \u00b7 hindari lawan, ambil posisi";
    if (st.sd) return "Hint: sudden death \u00b7 gol pertama menang";
    const lowBarrier = st.barriers.find((b) => b.hp > 0 && b.hp < b.max * 0.4);
    if (lowBarrier) return "Hint: barrier lawan lemah \u00b7 hancurkan untuk jalur";
    return "Hint: pukul bola ke gawang lawan \u00b7 E ambil/oper \u00b7 Spasi dash";
  }

  /* -------------------------------- effects -------------------------------- */

  private handleEvent(event: ArenaEvent, _dt: number): void {
    switch (event.type) {
      case "count":
        this.showBanner(String(event.n ?? ""), VGA.yellow, 850, "count");
        break;
      case "go":
        this.showBanner("GO!", VGA.lime, 700, "count");
        break;
      case "muzzle":
        this.addParts(
          (event.x ?? 0) + Math.cos(event.ang ?? 0) * 28,
          (event.y ?? 0) + Math.sin(event.ang ?? 0) * 28,
          3,
          snapToPalette(event.col ?? hex(VGA.white)),
          150,
          0.22,
          26,
        );
        break;
      case "spark":
        this.addParts(
          event.x ?? 0,
          event.y ?? 0,
          5,
          snapToPalette(event.col ?? hex(VGA.white)),
          220,
          0.3,
          22,
        );
        break;
      case "hit":
        this.addParts(
          event.x ?? 0,
          event.y ?? 0,
          event.big ? 14 : 8,
          snapToPalette(event.col ?? hex(VGA.white)),
          event.big ? 380 : 260,
          0.4,
          30,
        );
        if (event.big) {
          this.addText(event.x ?? 0, event.y ?? 0, `-${event.dmg ?? 0}`, COL.text, 14);
          this.shake(4, 0.15);
        }
        break;
      case "swing":
        this.rings.push({
          x: event.x ?? 0,
          y: event.y ?? 0,
          r0: (event.range ?? 70) * 0.55,
          r1: (event.range ?? 70) + 14,
          life: 0.16,
          max: 0.16,
          col: snapToPalette(event.col ?? hex(VGA.white)),
        });
        break;
      case "ballhit":
        this.addParts(event.x ?? 0, event.y ?? 0, 6, COL.ball, 300, 0.3, 16);
        break;
      case "shootball":
        this.addParts(event.x ?? 0, event.y ?? 0, 10, COL.ball, 420, 0.35, 16);
        this.shake(3, 0.12);
        break;
      case "bounce":
        this.addParts(event.x ?? 0, event.y ?? 0, 3, VGA.cyan, 160, 0.25, 12);
        break;
      case "grab":
        this.rings.push({
          x: event.x ?? 0,
          y: event.y ?? 0,
          r0: 10,
          r1: 44,
          life: 0.25,
          max: 0.25,
          col: COL.ball,
        });
        break;
      case "dash":
        this.addParts(
          event.x ?? 0,
          event.y ?? 0,
          7,
          snapToPalette(event.col ?? hex(VGA.white)),
          180,
          0.3,
          14,
        );
        break;
      case "beam":
        this.beams.push({
          x1: event.x1 ?? 0,
          y1: event.y1 ?? 0,
          x2: event.x2 ?? 0,
          y2: event.y2 ?? 0,
          col: snapToPalette(event.col ?? hex(VGA.white)),
          life: 0.22,
          max: 0.22,
        });
        this.shake(5, 0.2);
        break;
      case "slam":
        this.rings.push({
          x: event.x ?? 0,
          y: event.y ?? 0,
          r0: 20,
          r1: event.r ?? 180,
          life: 0.35,
          max: 0.35,
          col: snapToPalette(event.col ?? hex(VGA.white)),
        });
        this.addParts(
          event.x ?? 0,
          event.y ?? 0,
          18,
          snapToPalette(event.col ?? hex(VGA.white)),
          420,
          0.5,
          26,
        );
        this.cracks.push({ x: event.x ?? 0, y: event.y ?? 0 });
        this.shake(9, 0.3);
        break;
      case "rush":
        this.addParts(
          event.x ?? 0,
          event.y ?? 0,
          8,
          snapToPalette(event.col ?? hex(VGA.white)),
          200,
          0.35,
          18,
        );
        break;
      case "crack":
        this.cracks.push({ x: event.x ?? 0, y: event.y ?? 0 });
        break;
      case "break":
        this.addParts(event.x ?? 0, event.y ?? 0, 16, VGA.silver, 340, 0.6, 40, 500);
        this.shake(4, 0.18);
        break;
      case "ko":
        this.addParts(
          event.x ?? 0,
          event.y ?? 0,
          22,
          teamColor(event.team ?? 0),
          420,
          0.7,
          36,
          300,
        );
        this.addText(event.x ?? 0, event.y ?? 0, "KO!", teamColor(event.team ?? 0), 22);
        this.shake(6, 0.25);
        break;
      case "respawn":
        this.rings.push({
          x: event.x ?? 0,
          y: event.y ?? 0,
          r0: 8,
          r1: 60,
          life: 0.4,
          max: 0.4,
          col: teamColor(event.team ?? 0),
        });
        break;
      case "goal": {
        const col = teamColor(event.team ?? 0);
        const x = (event.x ?? 0) * 0.92;
        this.addParts(x, 0, 70, col, 620, 1.1, 90, 420);
        this.addParts(x, 0, 30, COL.ball, 520, 1, 80, 420);
        this.addParts(x, 0, 24, VGA.white, 460, 0.9, 70, 420);
        this.showBanner(event.own ? "OWN GOAL!" : "GOAL!", col, 2100, "normal");
        this.shake(16, 0.5);
        break;
      }
      case "roundwin": {
        const team = teamAt(event.team ?? 0);
        this.showBanner(`${team.name} MENANG RONDE ${event.round ?? 1}`, teamColor(event.team ?? 0), 1700, "normal");
        break;
      }
      case "matchwin": {
        const team = teamAt(event.team ?? 0);
        this.showBanner(`${team.name} MENANG!`, teamColor(event.team ?? 0), 2300, "normal");
        this.shake(10, 0.5);
        break;
      }
      case "sudden":
        this.showBanner("SUDDEN DEATH", COL.danger, 2000, "normal");
        this.shake(6, 0.3);
        break;
      case "sdboost":
        this.showBanner("BOLA DIPERCEPAT!", COL.ball, 1600, "small");
        break;
      case "campwarn":
        this.showToast(`P${(event.slot ?? 0) + 1}: jangan diam di gawang sendiri! (anti-camp)`, 1600);
        break;
      case "camp":
        this.addText(event.x ?? 0, event.y ?? 0, "ANTI-CAMP!", COL.danger, 15);
        this.rings.push({
          x: event.x ?? 0,
          y: event.y ?? 0,
          r0: 10,
          r1: 70,
          life: 0.3,
          max: 0.3,
          col: COL.danger,
        });
        break;
      case "ballreset":
        this.rings.push({ x: 0, y: 0, r0: 10, r1: 90, life: 0.4, max: 0.4, col: COL.ball });
        this.showToast("Bola macet \u2014 direset ke tengah", 1600);
        break;
      case "reset":
        this.cracks = [];
        break;
      default:
        break;
    }
  }

  private showBanner(text: string, col: number, dur: number, variant: BannerVariant): void {
    this.banner = { text, col, until: this.clockMs + dur, variant };
  }

  private showToast(text: string, dur: number): void {
    this.toast = { text, until: this.clockMs + dur };
  }

  private addParts(
    x: number,
    y: number,
    n: number,
    col: number,
    spd = 260,
    life = 0.5,
    z = 20,
    grav = 0,
  ): void {
    for (let i = 0; i < n; i += 1) {
      const a = this.session.state.random() * Math.PI * 2;
      const v = (0.3 + this.session.state.random() * 0.7) * spd;
      const max = life;
      this.parts.push({
        x,
        y,
        z: 4 + this.session.state.random() * (z - 4),
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        vz: 30 + this.session.state.random() * 130,
        g: grav,
        life: (0.6 + this.session.state.random() * 0.4) * max,
        max,
        col,
        size: 2 + this.session.state.random() * 2.5,
        rect: grav > 0,
      });
    }
    if (this.parts.length > 260) this.parts.splice(0, this.parts.length - 260);
  }

  private addText(x: number, y: number, txt: string, col: number, size = 15): void {
    this.floatPool.push({ x, y, txt, col, size, life: 0.9, max: 0.9 });
    if (this.floatPool.length > this.floatTexts.length) this.floatPool.shift();
  }

  private shake(_mag: number, dur: number): void {
    this.shakeUntil = Math.max(this.shakeUntil, this.clockMs + dur * 1000);
    if (!this.reducedMotion()) this.cameras.main.shake(dur * 1000, 0.004);
  }

  private reducedMotion(): boolean {
    return typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  }

  private stepEffects(dt: number): void {
    for (let i = this.parts.length - 1; i >= 0; i -= 1) {
      const p = this.parts[i];
      if (!p) continue;
      p.life -= dt;
      if (p.life <= 0) {
        this.parts.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.vz -= (p.g || 600) * dt;
      if (p.z < 0) {
        p.z = 0;
        p.vz *= -0.4;
        p.vx *= 0.7;
        p.vy *= 0.7;
      }
    }
    for (let i = this.beams.length - 1; i >= 0; i -= 1) {
      const beam = this.beams[i];
      if (!beam) continue;
      beam.life -= dt;
      if (beam.life <= 0) this.beams.splice(i, 1);
    }
    for (let i = this.rings.length - 1; i >= 0; i -= 1) {
      const ring = this.rings[i];
      if (!ring) continue;
      ring.life -= dt;
      if (ring.life <= 0) this.rings.splice(i, 1);
    }
    for (let i = this.floatPool.length - 1; i >= 0; i -= 1) {
      const entry = this.floatPool[i];
      if (!entry) continue;
      entry.life -= dt;
      if (entry.life <= 0) this.floatPool.splice(i, 1);
    }
  }

  /* ---------------------------------- HUD ---------------------------------- */

  private updateHud(): void {
    const session = this.session;
    const st = session.state;
    this.shell.setChip("level", session.onlineMode ? "ONLINE" : session.endless ? `E${session.levelIndex}` : `${session.levelIndex}/${CAMPAIGN_LEVELS}`);
    this.shell.setChip("score", `${st.score[0]} : ${st.score[1]}`);
    this.shell.setChip("timer", timerText(st));
    this.shell.setChip("round", `R${st.round} \u00b7 ${st.wins[0]}-${st.wins[1]}`);
    this.shell.setChip("best", String(session.bestStreak));
    this.shell.setChip("status", this.statusText());
  }

  private statusText(): string {
    const st = this.session.state;
    switch (st.phase) {
      case "countdown":
        return "Kickoff";
      case "play":
        return st.sd ? "Sudden death" : st.ball.carrier === this.localSeat() ? "Carry" : "Play";
      case "goal":
        return "Goal!";
      case "roundend":
        return "Round over";
      case "matchend":
        return "Match over";
      case "done":
        return "Finished";
      default:
        return "Play";
    }
  }

  private showResult(result: ArenaMatchResult): void {
    this.updateHud();
    const st = this.session.state;
    const rows = [0, 2, 1, 3]
      .map((slot) => {
        const p = st.players[slot];
        if (!p) return null;
        const team = teamAt(p.team);
        const who = p.bot ? "BOT" : `P${slot + 1}`;
        return h(
          "tr",
          {},
          h("td", { style: `color:${team.col}`, text: `${team.shape === "tri" ? "\u25b2" : "\u25c6"} ${who}` }),
          h("td", { text: fighterAt(p.f).name }),
          h("td", { text: String(p.stats.g) }),
          h("td", { text: String(p.stats.k) }),
          h("td", { text: String(Math.round(p.stats.d)) }),
          h("td", { text: String(p.stats.a) }),
        );
      })
      .filter((row): row is HTMLTableRowElement => row !== null);

    const table = h(
      "table",
      { class: "shell-stats" },
      h(
        "thead",
        {},
        h(
          "tr",
          {},
          ...["Player", "Fighter", "G", "KO", "Dmg", "Ast"].map((title) => h("th", { text: title })),
        ),
      ),
      h("tbody", {}, ...rows),
    );

    const lines: string[] = [
      `Level ${result.level}${result.endless ? "" : `/${CAMPAIGN_LEVELS}`} \u00b7 ${result.name}`,
      `Ronde ${result.wins[0]} : ${result.wins[1]} (${result.round} ronde dimainkan)`,
    ];
    if (result.won) {
      if (result.campaignComplete) lines.push("Campaign selesai! Mode endless 101+ terbuka.");
      else lines.push(`Level selesai \u2014 lanjut ke level ${result.level + 1}.`);
      if (result.best) lines.push("Rekor menang beruntun baru!");
    } else {
      lines.push("Coba lagi untuk membuka level berikutnya.");
    }

    const actions: DialogAction[] = [{ label: "Ulangi", onClick: () => this.restartLevel() }];
    if (result.won) {
      actions.push({
        label: result.level >= CAMPAIGN_LEVELS ? "Mulai endless" : "Level berikutnya",
        variant: "primary",
        onClick: () => this.nextLevel(),
      });
    } else {
      actions.push({ label: "Coba lagi", variant: "primary", onClick: () => this.restartLevel() });
    }

    this.shell.showDialog("result", {
      title: result.won ? "Kamu menang!" : "Kamu kalah",
      body: h(
        "div",
        {},
        ...lines.map((line) => h("p", { text: line })),
        table,
      ),
      actions,
      wide: true,
    });
  }
}

/* ----------------------------- small helpers ----------------------------- */

interface BarrierLike {
  x: number;
  y: number;
  ang: number;
  w: number;
  h: number;
  hh: number;
  max: number;
  hp: number;
}

interface BallLike {
  x: number;
  y: number;
  trail: Vec[];
}

function mulberrySeeded(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state |= 0;
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
