/*
 * Phaser view for Tennis. Rules, physics and match state live in
 * logic.ts/session.ts; this file draws the court, players, ball and effects
 * with the shared pixel kit, and turns keyboard, pointer and touch-pad input
 * into session input.
 */
import Phaser from "phaser";
import {
  DITHER,
  MIX,
  VGA,
  bevelRect,
  cartridge,
  ditherFill,
  hex,
  patternTexture,
  pixelEllipse,
  pixelEllipseOutline,
  pixelLine,
  pixelRect,
  pixelTextStyle,
  stampSprite,
  wellRect,
} from "../../engine/pixel";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import {
  C,
  SWEET,
  SWING_T,
  TOSS_T,
  clamp,
  inServiceBox,
  landPos,
  serveTarget,
  surfaceById,
  type Ball,
  type Seat,
  type ShotMod,
} from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import {
  TennisSession,
  type CheatKey,
  type Intent,
  type MatchState,
  type TennisMatchResult,
} from "./session";

const PAL = cartridge("tennis");

/* -------------------------------- VGA roles -------------------------------- */

const CHROME = VGA.silver;
const CHROME_LIGHT = VGA.white;
const CHROME_DARK = MIX.inkMuted;
const INK = VGA.black;
const PAPER = VGA.white;
const TITLE = VGA.navy;
const TITLE_DEEP = MIX.deepNavy;
const NET = VGA.gray;
const NET_LIGHT = MIX.silverLight;

const ME = PAL.accent;
const ME_DARK = VGA.olive;
const FOE = PAL.rival;
const FOE_DARK = VGA.teal;
const BALL = VGA.yellow;
const BALL_DARK = VGA.olive;

/* -------------------------------- sprites --------------------------------- */

/** 8x8 title-bar icon: a tennis ball with a stepped seam. */
const BALL_ICON = [
  "..YYYY..",
  ".YYYYYY.",
  "YYWWYYYY",
  "YWWWYYYY",
  "YYYWWWYY",
  "YYYYWWYY",
  ".YYYYYY.",
  "..YYYY..",
] as const;

/** 13x13 top-down player, stamped at 2x: head, shoulders and a racket arm. */
const PLAYER_ROWS = [
  "....KKKKK....",
  "...KBBBBBK...",
  "..KBBBBBBBK..",
  "..KBWWWWWBK..",
  "..KBWWWWWBK..",
  "..KBBBBBBBK..",
  ".KKBBBBBBBKK.",
  "KBBBBBBBBBBBK",
  "KBBBBBBBBBBBK",
  ".KBBBBBBBBBK.",
  "..KBBBBBBBK..",
  "..KKBBBBBKK..",
  "....KKKKK....",
] as const;

interface CourtTone {
  court: number;
  apron: number;
  apronAlt: number;
}

/** Surface identity stays inside the VGA set: hard is the cartridge itself. */
function courtTone(surfId: string): CourtTone {
  switch (surfId) {
    case "clay":
      return { court: MIX.brown, apron: MIX.brownLight, apronAlt: MIX.brown };
    case "grass":
      return { court: VGA.green, apron: MIX.deepGreen, apronAlt: VGA.green };
    default:
      return { court: PAL.field, apron: PAL.surface, apronAlt: PAL.surfaceDeep };
  }
}

function apronKey(surfId: string): string {
  return `tennis-apron-${surfId}`;
}

/** Stepped trail colours: light at the ball, dark at the tail. */
function trailSteps(base: number): readonly [number, number, number] {
  switch (base) {
    case VGA.cyan:
      return [VGA.cyan, VGA.teal, MIX.deepTeal];
    case VGA.lime:
      return [VGA.lime, VGA.green, MIX.deepGreen];
    case VGA.red:
      return [VGA.red, VGA.maroon, MIX.deepMaroon];
    default:
      return [VGA.yellow, VGA.olive, MIX.brown];
  }
}

/* ------------------------------- interfaces -------------------------------- */

type Direction = "up" | "down" | "left" | "right";

interface WorldMetrics {
  originX: number;
  originY: number;
  scale: number;
}

interface Ring {
  x: number;
  y: number;
  t: number;
}

interface Spark {
  x: number;
  y: number;
  t: number;
}

interface Trail {
  x: number;
  y: number;
  z: number;
}

interface PointerTrack {
  down: boolean;
  charging: boolean;
  x: number;
  y: number;
}

interface BannerState {
  text: string;
  col: number;
  start: number;
  dur: number;
}

export interface TennisSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

export class TennisScene extends Phaser.Scene {
  readonly session: TennisSession;

  private readonly shell: GameShell;
  private readonly hooks: TennisSceneHooks;

  private world: Phaser.GameObjects.Container | null = null;
  private courtG: Phaser.GameObjects.Graphics | null = null;
  private fieldG: Phaser.GameObjects.Graphics | null = null;
  private netG: Phaser.GameObjects.Graphics | null = null;
  private dynG: Phaser.GameObjects.Graphics | null = null;
  private powerG: Phaser.GameObjects.Graphics | null = null;
  private apron: Phaser.GameObjects.TileSprite | null = null;
  private titleText: Phaser.GameObjects.Text | null = null;
  private titleHint: Phaser.GameObjects.Text | null = null;
  private scoreTexts: Array<Phaser.GameObjects.Text | null> = [null, null];
  private nameTexts: Array<Phaser.GameObjects.Text | null> = [null, null];
  private gamesText: Phaser.GameObjects.Text | null = null;
  private bannerText: Phaser.GameObjects.Text | null = null;
  private toastText: Phaser.GameObjects.Text | null = null;
  private powerText: Phaser.GameObjects.Text | null = null;
  private hintText: Phaser.GameObjects.Text | null = null;

  private metrics: WorldMetrics = { originX: 0, originY: 0, scale: 1 };
  private readonly keys = { up: false, down: false, left: false, right: false };
  private readonly pointer: PointerTrack = { down: false, charging: false, x: 300, y: 600 };
  private spaceHeld = false;
  private padSwingHeld = false;
  private padVisible = false;
  private hudAcc = 0;
  private clockMs = 0;
  private serveOk = true;

  private trail: Trail[] = [];
  private rings: Ring[] = [];
  private sparks: Spark[] = [];
  private netT = 0;
  private squash = 0;
  private msgId = 0;
  private toastId = 0;
  private fxId = 0;
  private banner: BannerState = { text: "", col: VGA.white, start: -10000, dur: 1150 };
  private toast: BannerState = { text: "", col: INK, start: -10000, dur: 2600 };
  private staticKey = "";

  constructor(shell: GameShell, hooks: TennisSceneHooks) {
    super("tennis");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new TennisSession({ onMatchEnd: (result) => this.showResult(result) });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(VGA.teal);
    this.world = this.add.container(0, 0);
    this.courtG = this.add.graphics();
    this.apron = this.makeApron();
    this.fieldG = this.add.graphics();
    this.netG = this.add.graphics();
    this.dynG = this.add.graphics();
    this.powerG = this.add.graphics();

    const layers: Phaser.GameObjects.GameObject[] = [this.courtG];
    if (this.apron) layers.push(this.apron);
    layers.push(this.fieldG, this.netG, this.dynG, this.powerG);
    this.world.add(layers);

    this.titleText = this.add
      .text(28, 14, "TENNIS.EXE", pixelTextStyle(16, hex(PAPER), { family: "display" }))
      .setOrigin(0, 0.5);
    this.titleHint = this.add
      .text(592, 14, "H HELP \u00b7 C CHEATS \u00b7 B PAD", pixelTextStyle(12, hex(NET_LIGHT)))
      .setOrigin(1, 0.5);
    const scoreMe = this.add
      .text(141, 39, "0", pixelTextStyle(14, hex(TITLE), { bold: true }))
      .setOrigin(0.5);
    const scoreFoe = this.add
      .text(459, 39, "0", pixelTextStyle(14, hex(TITLE), { bold: true }))
      .setOrigin(0.5);
    this.scoreTexts = [scoreMe, scoreFoe];
    const nameMe = this.add
      .text(32, 39, "YOU", pixelTextStyle(12, hex(INK), { bold: true }))
      .setOrigin(0, 0.5);
    const nameFoe = this.add
      .text(520, 39, "CPU", pixelTextStyle(12, hex(INK), { bold: true }))
      .setOrigin(0, 0.5);
    this.nameTexts = [nameMe, nameFoe];
    this.gamesText = this.add
      .text(300, 39, "G 0-0", pixelTextStyle(12, hex(TITLE), { bold: true }))
      .setOrigin(0.5);
    this.bannerText = this.add
      .text(0, 0, "", {
        ...pixelTextStyle(16, hex(PAPER), { bold: true }),
        backgroundColor: hex(TITLE),
        padding: { x: 10, y: 4 },
      })
      .setOrigin(0.5)
      .setVisible(false);
    this.toastText = this.add
      .text(0, 0, "", {
        ...pixelTextStyle(12, hex(INK), { bold: true }),
        backgroundColor: hex(PAPER),
        padding: { x: 8, y: 4 },
      })
      .setOrigin(0.5)
      .setVisible(false);
    this.powerText = this.add
      .text(0, 0, "0%", {
        ...pixelTextStyle(12, hex(PAPER), { bold: true }),
        backgroundColor: hex(TITLE),
        padding: { x: 4, y: 1 },
      })
      .setOrigin(0.5)
      .setVisible(false);
    this.hintText = this.add
      .text(0, 0, "", {
        ...pixelTextStyle(12, hex(PAPER), { bold: true }),
        backgroundColor: hex(TITLE),
        padding: { x: 6, y: 2 },
      })
      .setOrigin(0.5)
      .setVisible(false);

    this.world.add([
      this.titleText,
      this.titleHint,
      scoreMe,
      scoreFoe,
      nameMe,
      nameFoe,
      this.gamesText,
      this.bannerText,
      this.toastText,
      this.powerText,
      this.hintText,
    ]);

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
    const dt = Math.min(0.1, delta / 1000);
    this.clockMs += delta;
    this.pollPad();
    const frozen = this.shell.isPaused() || this.shell.isDialogOpen();
    if (!frozen) {
      const online = this.session.online;
      if (online) {
        const intent = this.intent();
        online.sendLocalInput(intent.dx, intent.dy, this.aimPreview());
        online.update();
      } else {
        this.session.advance(dt, this.intent());
      }
    }
    this.watch();
    this.decay(dt);
    this.render();
    this.hudAcc += delta;
    if (this.hudAcc >= 100) {
      this.hudAcc = 0;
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
    this.resetView();
  }

  nextLevel(): void {
    if (this.session.onlineMode) return;
    this.closeDialogs();
    this.session.next();
    this.resetView();
  }

  /** Pause menu: wipes progress and starts the campaign over at level 1. */
  newGame(): void {
    if (this.session.onlineMode) return;
    this.closeDialogs();
    this.session.newGame();
    this.resetView();
  }

  goLevel(delta: number): void {
    if (this.session.onlineMode) return;
    const target = this.session.levelIndex + delta;
    if (target < 1) return;
    this.closeDialogs();
    this.session.goTo(target);
    this.resetView();
  }

  /** Loads an arbitrary level for practice; progress is never saved. */
  loadLevel(index: number): void {
    if (this.session.onlineMode) return;
    this.closeDialogs();
    if (!this.session.cheatGoTo(Math.max(1, Math.floor(index)))) return;
    this.resetView();
  }

  /** Level block for the shared cheat menu. */
  cheatLevels(): CheatLevelNav {
    const session = this.session;
    if (session.onlineMode) {
      return {
        level: 1,
        disabled: true,
        hint: "Cheats are disabled in online rooms.",
        select: () => {},
        next: () => {},
        prev: () => {},
      };
    }
    return {
      level: session.levelIndex,
      hint: `Levels 1-${CAMPAIGN_LEVELS}, 101+ endless. Jumps are practice runs.`,
      select: (level) => this.loadLevel(level),
      next: () => this.loadLevel(session.levelIndex + 1),
      prev: () => this.loadLevel(session.levelIndex - 1),
    };
  }

  hint(): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    this.session.hint();
    this.updateHud();
  }

  cheatEnabled(key: CheatKey): boolean {
    return this.session.cheats[key];
  }

  toggleCheat(key: CheatKey): boolean {
    return this.session.toggleCheat(key);
  }

  cheatPoint(): void {
    this.session.cheatPoint();
    this.updateHud();
  }

  cheatGame(): void {
    this.session.cheatGame();
    this.updateHud();
  }

  cheatSet(): void {
    this.session.cheatSet();
    this.updateHud();
  }

  reroll(): void {
    if (this.session.onlineMode) return;
    this.closeDialogs();
    this.session.reroll();
    this.resetView();
  }

  private resetView(): void {
    const st = this.session.state;
    this.msgId = st.msg?.id ?? 0;
    this.toastId = st.toast?.id ?? 0;
    this.fxId = st.fx?.id ?? 0;
    this.trail = [];
    this.rings = [];
    this.sparks = [];
    this.netT = 0;
    this.squash = 0;
    this.banner = { text: "", col: VGA.white, start: -10000, dur: 1150 };
    this.toast = { text: "", col: INK, start: -10000, dur: 2600 };
    this.pointer.down = false;
    this.pointer.charging = false;
    this.spaceHeld = false;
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
    if (x < 0 || x > C.W || y < 0 || y > C.H) return;
    this.pointer.down = true;
    this.pointer.x = x;
    this.pointer.y = y;
    const st = this.session.state;
    if (st.phase === "serve" && st.server === this.session.onlineSeat) {
      this.pointer.charging = true;
      this.pressAction(null);
    }
  }

  private handlePointerMove(pointer: Phaser.Input.Pointer): void {
    if (!this.pointer.down) return;
    this.pointer.x = this.localX(pointer);
    this.pointer.y = this.localY(pointer);
  }

  private handlePointerUp(pointer: Phaser.Input.Pointer): void {
    if (!this.pointer.down) return;
    this.pointer.x = this.localX(pointer);
    this.pointer.y = this.localY(pointer);
    if (this.pointer.charging) {
      this.pointer.charging = false;
      this.releaseAction(this.pointerAim());
    } else {
      this.pressAction(this.currentMod());
    }
    this.pointer.down = false;
  }

  private handleKeyDown(event: KeyboardEvent): void {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target;
    if (target instanceof HTMLElement) {
      if (target.closest("input, textarea, select, [contenteditable]")) return;
      if (target.closest("button") && (event.code === "Space" || event.code === "Enter")) return;
    }
    const directions: Record<string, Direction> = {
      ArrowLeft: "left",
      KeyA: "left",
      ArrowRight: "right",
      KeyD: "right",
      ArrowUp: "up",
      KeyW: "up",
      ArrowDown: "down",
      KeyS: "down",
    };
    const direction = directions[event.code];
    if (direction) {
      event.preventDefault();
      this.keys[direction] = true;
      return;
    }
    if (event.repeat) return;
    switch (event.code) {
      case "Space":
        event.preventDefault();
        if (!this.spaceHeld) {
          this.spaceHeld = true;
          this.pressAction(this.currentMod());
        }
        break;
      case "KeyH":
        event.preventDefault();
        this.toggleHelp();
        break;
      case "KeyC":
        event.preventDefault();
        this.toggleCheats();
        break;
      case "KeyI":
        event.preventDefault();
        this.hint();
        break;
      case "KeyR":
        event.preventDefault();
        this.restartLevel();
        break;
      case "BracketLeft":
        event.preventDefault();
        this.goLevel(-1);
        break;
      case "BracketRight":
        event.preventDefault();
        this.goLevel(1);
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
    const directions: Record<string, Direction> = {
      ArrowLeft: "left",
      KeyA: "left",
      ArrowRight: "right",
      KeyD: "right",
      ArrowUp: "up",
      KeyW: "up",
      ArrowDown: "down",
      KeyS: "down",
    };
    const direction = directions[event.code];
    if (direction) this.keys[direction] = false;
    if (event.code === "Space") {
      this.spaceHeld = false;
      this.releaseAction(this.keyAim());
    }
  }

  private pollPad(): void {
    const held = this.shell.isControlDown(0, "swing");
    const frozen = this.shell.isPaused() || this.shell.isDialogOpen();
    if (!frozen) {
      if (held && !this.padSwingHeld) this.pressAction(this.currentMod());
      if (!held && this.padSwingHeld) this.releaseAction(this.keyAim());
      if (this.shell.consumePress(0, "hint")) this.session.hint();
    }
    this.padSwingHeld = held;
  }

  private held(direction: Direction): boolean {
    return this.keys[direction] || this.shell.isControlDown(0, direction);
  }

  private intent(): Intent {
    let dx = (this.held("right") ? 1 : 0) - (this.held("left") ? 1 : 0);
    let dy = (this.held("down") ? 1 : 0) - (this.held("up") ? 1 : 0);
    const pl = this.session.state.players[this.session.onlineSeat];
    if (this.pointer.down && !this.pointer.charging && dx === 0 && dy === 0) {
      const px = this.pointer.x - pl.x;
      const py = this.pointer.y - pl.y;
      const d = Math.hypot(px, py);
      if (d > 8) {
        dx = px / d;
        dy = py / d;
      }
    }
    return { dx, dy };
  }

  private currentMod(): ShotMod {
    if (this.held("up")) return "lob";
    if (this.held("down")) return "drop";
    return null;
  }

  private keyAim(): number {
    return (this.held("right") ? 0.7 : 0) + (this.held("left") ? -0.7 : 0);
  }

  private pointerAim(): number {
    const pl = this.session.state.players[this.session.onlineSeat];
    return clamp((this.pointer.x - pl.x) / 120, -1, 1);
  }

  private pressAction(mod: ShotMod): void {
    const online = this.session.online;
    if (online) {
      online.pressAction(mod, this.aimPreview());
      return;
    }
    this.session.pressAction(mod);
  }

  private releaseAction(aim: number): void {
    const online = this.session.online;
    if (online) {
      online.releaseAction(aim);
      return;
    }
    this.session.releaseAction(aim);
  }

  private aimPreview(): number {
    return this.pointer.charging ? this.pointerAim() : this.keyAim();
  }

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

  private togglePad(): void {
    this.padVisible = !this.padVisible;
    this.shell.setPadsVisible(this.padVisible);
    this.layout();
  }

  private closeDialogs(): void {
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.shell.hideDialog("result");
  }

  /* -------------------------------- layout ------------------------------- */

  private layout(): void {
    const { width, height } = this.scale;
    const marginX = 12;
    const topReserve = 10;
    const padReserve = this.padVisible ? Math.min(140, height * 0.22) : 0;
    const availableW = Math.max(120, width - marginX * 2);
    const availableH = Math.max(160, height - topReserve - padReserve);
    const scale = clamp(Math.min(availableW / C.W, availableH / C.H), 0.15, 2.4);
    this.metrics = {
      originX: (width - C.W * scale) / 2,
      originY: topReserve + Math.max(0, (availableH - C.H * scale) / 2),
      scale,
    };
    this.world?.setPosition(this.metrics.originX, this.metrics.originY);
    this.world?.setScale(scale);
  }

  /* ------------------------------ rendering ------------------------------ */

  private render(): void {
    const st = this.session.state;
    this.drawCourt(st);
    this.drawNet();
    this.drawDyn(st);
    this.drawPower(st);
    this.drawBanner();
    this.drawHint(st);
    if (st.phase === "rally" && st.ball) {
      this.trail.push({ x: st.ball.x, y: st.ball.y, z: st.ball.z });
      if (this.trail.length > 10) this.trail.shift();
    } else if (this.trail.length) {
      this.trail.shift();
    }
  }

  /**
   * Apron dither as a cached repeating texture. The graphics fallback keeps
   * the scene working where textures are unavailable (unit tests).
   */
  private makeApron(): Phaser.GameObjects.TileSprite | null {
    const factory = this.add as unknown as {
      tileSprite?: (
        x: number,
        y: number,
        width: number,
        height: number,
        texture: string,
      ) => Phaser.GameObjects.TileSprite;
    };
    if (typeof factory.tileSprite !== "function" || !this.textures) return null;
    const surf = surfaceById(this.session.level.surf);
    const tone = courtTone(surf.id);
    const key = patternTexture(
      this,
      apronKey(surf.id),
      tone.apron,
      tone.apronAlt,
      DITHER.check25,
      4,
    );
    return factory.tileSprite(8, 28, C.W - 16, C.H - 34, key).setOrigin(0, 0);
  }

  private syncApron(surfId: string, tone: CourtTone): void {
    if (!this.apron || !this.textures) return;
    this.apron.setTexture(
      patternTexture(this, apronKey(surfId), tone.apron, tone.apronAlt, DITHER.check25, 4),
    );
  }

  private drawCourt(st: MatchState): void {
    const g = this.courtG;
    const f = this.fieldG;
    if (!g || !f) return;
    const surf = surfaceById(st.level.surf);
    if (surf.id === this.staticKey) return;
    this.staticKey = surf.id;
    const tone = courtTone(surf.id);
    this.syncApron(surf.id, tone);
    g.clear();
    f.clear();

    /* Silver OS window with a navy title bar. */
    bevelRect(g, 0, 0, C.W, C.H, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    pixelRect(g, 4, 4, C.W - 8, 20, TITLE);
    pixelRect(g, 4, 22, C.W - 8, 2, TITLE_DEEP);
    stampSprite(g, BALL_ICON, { Y: BALL, W: PAPER, K: BALL_DARK }, 14, 14, 1);
    wellRect(g, 4, 26, C.W - 8, C.H - 30, INK, {
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });

    /* Apron around the court; the tile takes over when textures exist. */
    if (!this.apron) {
      ditherFill(f, 8, 28, C.W - 16, C.H - 34, tone.apron, tone.apronAlt, DITHER.check25, 4);
    }

    /* Court surface. */
    pixelRect(f, C.x0, C.y0, C.x1 - C.x0, C.y1 - C.y0, tone.court);

    /* Court lines: doubles rectangle, service lines, centre service line. */
    const line = PAPER;
    pixelLine(f, C.x0, C.y0, C.x1, C.y0, line, 2);
    pixelLine(f, C.x0, C.y1, C.x1, C.y1, line, 2);
    pixelLine(f, C.x0, C.y0, C.x0, C.y1, line, 2);
    pixelLine(f, C.x1, C.y0, C.x1, C.y1, line, 2);
    pixelLine(f, C.x0, C.srvY0, C.x1, C.srvY0, line, 2);
    pixelLine(f, C.x0, C.srvY1, C.x1, C.srvY1, line, 2);
    pixelLine(f, C.cx, C.srvY0, C.cx, C.srvY1, line, 2);
    pixelLine(f, C.cx, C.y0 + 6, C.cx, C.y0 + 20, line, 2);
    pixelLine(f, C.cx, C.y1 - 20, C.cx, C.y1 - 6, line, 2);

    /* Score strip: silver toolbar with three sunken wells. */
    pixelRect(f, 6, 28, C.W - 12, 22, CHROME);
    pixelRect(f, 6, 48, C.W - 12, 2, CHROME_DARK);
    const wellInk = { light: CHROME_LIGHT, dark: CHROME_DARK, thickness: 2 };
    wellRect(f, 86, 30, 110, 18, PAPER, wellInk);
    wellRect(f, 262, 30, 76, 18, PAPER, wellInk);
    wellRect(f, 404, 30, 110, 18, PAPER, wellInk);
  }

  private drawNet(): void {
    const g = this.netG;
    if (!g) return;
    g.clear();
    const wob = Math.round((Math.sin(this.clockMs * 0.06) * this.netT * 10) / 2) * 2;

    /* Posts: solid columns with a light leading edge. */
    pixelRect(g, 38 + wob, C.netY - 18, 6, 36, INK);
    pixelRect(g, 40 + wob, C.netY - 18, 2, 36, NET_LIGHT);
    pixelRect(g, 556 + wob, C.netY - 18, 6, 36, INK);
    pixelRect(g, 558 + wob, C.netY - 18, 2, 36, NET_LIGHT);

    /* Broken block column for the mesh, with a tape rail on top. */
    for (let x = 44; x < 556; x += 12) {
      const h = 10 + (Math.floor(x / 12) % 3) * 2;
      pixelRect(g, x + wob, C.netY - Math.round(h / 2), 8, h, NET);
      pixelRect(g, x + wob, C.netY - Math.round(h / 2), 8, 2, NET_LIGHT);
    }
    pixelRect(g, 40 + wob, C.netY - 2, 520, 2, PAPER);
  }

  private drawDyn(st: MatchState): void {
    const g = this.dynG;
    if (!g) return;
    g.clear();

    this.drawServeMarkers(g, st);

    const ball = st.ball;
    if (st.phase === "rally" && ball && st.lastHitter === 1) {
      const lp = landPos(ball);
      const tone = courtTone(st.level.surf);
      ditherFill(g, lp.x - 34, lp.y - 26, 68, 52, tone.court, PAPER, DITHER.check25, 4);
      const bx = lp.x - 34;
      const by = lp.y - 26;
      for (const [cx, cy, sx, sy] of [
        [bx, by, 1, 1],
        [bx + 68, by, -1, 1],
        [bx, by + 52, 1, -1],
        [bx + 68, by + 52, -1, -1],
      ] as const) {
        pixelLine(g, cx, cy, cx + 8 * sx, cy, PAPER, 2);
        pixelLine(g, cx, cy, cx, cy + 8 * sy, PAPER, 2);
      }
      if (this.session.hintOn) {
        const inside = lp.y > C.y0 && lp.y < C.y1 && lp.x > C.x0 && lp.x < C.x1;
        pixelEllipseOutline(g, lp.x, lp.y, 16, 16, inside ? PAL.reward : PAL.danger, 2);
      }
    }

    const localSeat = this.session.onlineSeat;
    if ((st.phase === "serve" || st.phase === "toss") && st.server === localSeat) {
      const plan = st.plan;
      const p =
        st.phase === "toss" && plan ? plan.p : this.session.onlineMode ? 0.65 : this.session.charge;
      const aim = st.phase === "toss" && plan ? plan.aim : this.aimPreview();
      const receiver: Seat = localSeat === 0 ? 1 : 0;
      const target = serveTarget(localSeat, p, aim, st.boxLeft);
      const ok = inServiceBox(target.x, target.y, receiver, st.boxLeft) && p <= 0.925;
      this.serveOk = ok;
      this.drawServeTarget(g, target.x, target.y, ok);
    }

    const trailColor = this.trailColor(st);
    const steps = trailSteps(trailColor);
    for (let index = 0; index < this.trail.length; index += 1) {
      const tr = this.trail[index];
      if (!tr) continue;
      const k = (index + 1) / this.trail.length;
      const size = 2 + Math.round(k * 4);
      const step = k > 0.66 ? 0 : k > 0.33 ? 1 : 2;
      pixelRect(
        g,
        tr.x - size / 2,
        tr.y - tr.z * 0.55 - size / 2,
        size,
        size,
        steps[step] ?? steps[2],
      );
    }

    for (const ring of this.rings) {
      const pr = 1 - ring.t / 0.4;
      const col = pr < 0.34 ? PAPER : pr < 0.67 ? VGA.silver : VGA.gray;
      pixelEllipseOutline(g, ring.x, ring.y, 6 + pr * 22, 6 + pr * 22, col, 2);
    }

    if (st.phase === "toss") {
      const pl = st.players[st.server];
      const pr = 1 - st.tossT / TOSS_T;
      const z = 30 * pr;
      pixelEllipse(g, pl.x + 1, pl.y + 3, 6, 3, MIX.deepGray);
      pixelEllipse(g, pl.x, pl.y - z * 0.55, 6, 6, BALL);
      pixelEllipseOutline(g, pl.x, pl.y - z * 0.55, 6, 6, BALL_DARK, 2);
    }

    if (ball) {
      pixelEllipse(g, ball.x + 2, ball.y + 3, 10, 4, MIX.deepGray);
      const by = ball.y - ball.z * 0.55;
      const radius = 7 + ball.z * 0.02;
      if (this.squash > 0) {
        pixelEllipse(g, ball.x, by, 9, 5, BALL);
        pixelEllipseOutline(g, ball.x, by, 9, 5, BALL_DARK, 2);
      } else {
        pixelEllipse(g, ball.x, by, radius, radius, BALL);
        pixelEllipseOutline(g, ball.x, by, radius, radius, BALL_DARK, 2);
      }
    }

    for (const spark of this.sparks) {
      const pr = 1 - spark.t / 0.3;
      const col = pr < 0.34 ? VGA.yellow : pr < 0.67 ? VGA.olive : MIX.brown;
      pixelEllipseOutline(g, spark.x, spark.y, 8 + pr * 26, 8 + pr * 26, col, 2);
    }

    this.drawPlayer(g, st, 0, ball);
    this.drawPlayer(g, st, 1, ball);
  }

  /** Serve indicator: a filled square for the server, a hollow one otherwise. */
  private drawServeMarkers(g: Phaser.GameObjects.Graphics, st: MatchState): void {
    for (const side of [0, 1] as const) {
      const x = side === 0 ? 20 : 562;
      if (st.server === side) {
        pixelRect(g, x, 35, 8, 8, PAL.accent);
        pixelRect(g, x + 2, 37, 4, 4, INK);
      } else {
        pixelRect(g, x, 35, 8, 2, MIX.inkMuted);
        pixelRect(g, x, 41, 8, 2, MIX.inkMuted);
        pixelRect(g, x, 35, 2, 8, MIX.inkMuted);
        pixelRect(g, x + 6, 35, 2, 8, MIX.inkMuted);
      }
    }
  }

  /** Serve target: ring plus a dot when legal, a cross when it is a fault. */
  private drawServeTarget(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    ok: boolean,
  ): void {
    const col = ok ? PAL.reward : PAL.danger;
    pixelEllipseOutline(g, x, y, 13, 13, col, 2);
    if (ok) {
      pixelRect(g, x - 2, y - 2, 5, 5, col);
      pixelRect(g, x - 1, y - 1, 3, 3, PAPER);
    } else {
      pixelLine(g, x - 6, y - 6, x + 6, y + 6, col, 2);
      pixelLine(g, x + 6, y - 6, x - 6, y + 6, col, 2);
    }
  }

  private drawPlayer(
    g: Phaser.GameObjects.Graphics,
    st: MatchState,
    side: 0 | 1,
    ball: Ball | null,
  ): void {
    const pl = st.players[side];
    const mine = side === this.session.onlineSeat;
    const body = mine ? ME : FOE;
    const dark = mine ? ME_DARK : FOE_DARK;
    const px = Math.round(pl.x + pl.input.x * 2);
    const py = Math.round(pl.y + pl.input.y * 2);
    const base = ball
      ? Math.atan2(ball.y - pl.y, ball.x - pl.x)
      : side === 0
        ? -Math.PI / 2
        : Math.PI / 2;
    let ang = base;
    let a0 = base;
    let swing = 0;
    if (pl.swingT > 0) {
      const pr = 1 - pl.swingT / SWING_T;
      const ease = 1 - Math.pow(1 - pr, 3);
      a0 = base + pl.swingDir * -1.4;
      ang = base + pl.swingDir * (-1.4 + 2.6 * ease);
      swing = 0.35 * (1 - pr);
    }
    if (st.phase === "toss" && st.server === side) {
      ang = (side === 0 ? -Math.PI / 2 : Math.PI / 2) - 0.9 * (1 - st.tossT / TOSS_T);
    }

    pixelEllipse(g, px + 2, py + 4, 12, 5, MIX.deepGray);
    if (swing > 0) this.drawSwingArc(g, px, py, a0, ang, dark);
    if (mine) this.drawMineBrackets(g, px, py);

    const rx = Math.cos(ang);
    const ry = Math.sin(ang);
    pixelLine(g, px + rx * 10, py + ry * 10, px + rx * 24, py + ry * 24, dark, 3);
    pixelEllipseOutline(g, px + rx * 30, py + ry * 30, 7, 5, dark, 2);
    stampSprite(g, PLAYER_ROWS, { K: dark, B: body, W: PAPER }, px, py, 2);
  }

  /** Swing silhouette as dashed stepped pixels along the arc. */
  private drawSwingArc(
    g: Phaser.GameObjects.Graphics,
    px: number,
    py: number,
    a0: number,
    a1: number,
    color: number,
  ): void {
    const steps = 9;
    const span = a1 - a0;
    for (let i = 0; i <= steps; i += 1) {
      if (i % 2 === 1) continue;
      const a = a0 + (span * i) / steps;
      pixelRect(g, px + Math.cos(a) * 27 - 1, py + Math.sin(a) * 27 - 1, 3, 3, color);
    }
  }

  /** Corner brackets mark the seat this client controls. */
  private drawMineBrackets(g: Phaser.GameObjects.Graphics, px: number, py: number): void {
    const r = 18;
    const arm = 5;
    for (const [dx, dy, sx, sy] of [
      [-r, -r, 1, 1],
      [r, -r, -1, 1],
      [-r, r, 1, -1],
      [r, r, -1, -1],
    ] as const) {
      const x = px + dx;
      const y = py + dy;
      pixelLine(g, x, y, x + arm * sx, y, ME, 2);
      pixelLine(g, x, y, x, y + arm * sy, ME, 2);
    }
  }

  private trailColor(st: MatchState): number {
    switch (st.ballKind) {
      case "smash":
        return VGA.red;
      case "lob":
        return VGA.cyan;
      case "drop":
        return VGA.lime;
      default:
        return VGA.yellow;
    }
  }

  private drawPower(st: MatchState): void {
    const g = this.powerG;
    if (!g) return;
    g.clear();
    const show =
      (st.phase === "serve" || st.phase === "toss") && st.server === this.session.onlineSeat;
    this.powerText?.setVisible(show);
    if (!show) return;
    const plan = st.plan;
    const p =
      st.phase === "toss" && plan ? plan.p : this.session.onlineMode ? 0.65 : this.session.charge;
    const x = 60;
    const y = 762;
    const w = 480;
    const h = 10;
    wellRect(g, x - 2, y - 2, w + 4, h + 4, MIX.deepGray, {
      light: CHROME,
      dark: INK,
      thickness: 1,
    });
    const segs = 60;
    for (let i = 0; i < segs; i += 1) {
      const t = i / segs;
      const sx = x + Math.round(w * t);
      const sw = Math.max(1, Math.round(w / segs) - 1);
      const inSweet = t >= SWEET[0] && t <= SWEET[1];
      const over = t > SWEET[1];
      pixelRect(g, sx, y, sw, h, inSweet ? PAL.reward : over ? VGA.maroon : MIX.inkMuted);
    }
    const mx = x + Math.round(w * p);
    pixelRect(g, mx - 2, y - 4, 4, h + 8, PAPER);
    pixelRect(g, mx - 1, y - 4, 2, h + 8, TITLE);
    this.powerText
      ?.setText(`${Math.round(p * 100)}% \u00b7 ${this.serveOk ? "IN" : "FAULT"}`)
      .setPosition(300, y - 12);
  }

  private drawBanner(): void {
    const node = this.bannerText;
    if (node) {
      const t = (this.clockMs - this.banner.start) / this.banner.dur;
      if (t >= 0 && t < 1) {
        const blink = t < 0.8 || Math.floor((t - 0.8) / 0.05) % 2 === 0;
        node
          .setVisible(blink)
          .setText(this.banner.text)
          .setColor(hex(this.banner.col))
          .setPosition(300, 290 - Math.round((t * 40) / 2) * 2);
      } else {
        node.setVisible(false);
      }
    }
    const toast = this.toastText;
    if (toast) {
      const t = (this.clockMs - this.toast.start) / this.toast.dur;
      if (t >= 0 && t < 1) {
        const blink = t < 0.82 || Math.floor((t - 0.82) / 0.05) % 2 === 0;
        toast
          .setVisible(blink)
          .setText(this.toast.text)
          .setColor(hex(this.toast.col))
          .setPosition(300, 66);
      } else {
        toast.setVisible(false);
      }
    }
  }

  private drawHint(st: MatchState): void {
    const node = this.hintText;
    if (!node) return;
    if (!this.session.hintOn) {
      node.setVisible(false);
      return;
    }
    let text = "";
    if (st.phase === "serve") {
      text = st.server === 0 ? "Hint: hold to charge, release in the green zone" : "Hint: watch the serve";
    } else if (st.ball && st.phase === "rally") {
      if (st.lastHitter === 1) {
        const z = st.ball.z;
        const shot = z >= 44 ? "SMASH" : z < 10 ? "LOB" : "DRIVE";
        text = `Hint: move to the marker - ${shot}`;
      } else {
        text = "Hint: recover to the middle";
      }
    } else if (st.phase !== "over") {
      text = "Hint: recover to the middle";
    }
    if (!text) {
      node.setVisible(false);
      return;
    }
    node.setVisible(true).setText(text).setPosition(300, 782);
  }

  /* ------------------------------ effects -------------------------------- */

  private watch(): void {
    const st = this.session.state;
    if (st.fx && st.fx.id !== this.fxId) {
      this.fxId = st.fx.id;
      if (st.fx.kind === "bounce") {
        this.rings.push({ x: st.fx.x, y: st.fx.y, t: 0.4 });
        this.squash = 0.12;
      } else if (st.fx.kind === "net") {
        this.netT = 0.4;
      } else {
        this.sparks.push({ x: st.fx.x, y: st.fx.y, t: 0.3 });
      }
    }
    if (st.msg && st.msg.id !== this.msgId) {
      this.msgId = st.msg.id;
      this.banner = {
        text: this.bannerTextFor(st.msg.code, st.msg.side),
        col: this.toneFor(st.msg.code, st.msg.side),
        start: this.clockMs,
        dur: 1150,
      };
    }
    if (st.toast && st.toast.id !== this.toastId) {
      this.toastId = st.toast.id;
      this.toast = {
        text: this.toastTextFor(st.toast.code),
        col: INK,
        start: this.clockMs,
        dur: 2600,
      };
    }
  }

  private decay(dt: number): void {
    this.netT = Math.max(0, this.netT - dt);
    this.squash = Math.max(0, this.squash - dt);
    for (const ring of this.rings) ring.t -= dt;
    this.rings = this.rings.filter((ring) => ring.t > 0);
    for (const spark of this.sparks) spark.t -= dt;
    this.sparks = this.sparks.filter((spark) => spark.t > 0);
  }

  private sideName(side: number): string {
    if (side === this.session.onlineSeat) return "You";
    if (side === 0 || side === 1) return this.session.onlineMode ? "Rival" : "CPU";
    return "";
  }

  private bannerTextFor(code: string, side: number): string {
    switch (code) {
      case "out":
        return "Out!";
      case "net":
        return "Net!";
      case "own":
        return "Into your own court";
      case "fault":
        return "Fault";
      case "doublefault":
        return "Double fault";
      case "ace":
        return side === 0 ? "Ace!" : "Ace for CPU";
      case "winner":
        return side === 0 ? "Winner!" : "Winner for CPU";
      case "game":
        return `Game - ${this.sideName(side)}`;
      case "set":
        return `${this.sideName(side)} wins the set`;
      case "smash":
        return "Smash!";
      case "lob":
        return "Lob";
      case "drop":
        return "Drop shot";
      case "let":
        return "Let - replay point";
      case "cheat":
        return "Cheat point";
      default:
        return "";
    }
  }

  private toneFor(code: string, side: number): number {
    if (code === "smash" || code === "lob" || code === "drop" || code === "fault" || code === "let") {
      return PAPER;
    }
    const loserCodes: Record<string, boolean> = {
      out: true,
      net: true,
      own: true,
      doublefault: true,
    };
    const beneficiary = loserCodes[code] ? 1 - side : side;
    return beneficiary === 0 ? VGA.lime : VGA.red;
  }

  private toastTextFor(code: string): string {
    const st = this.session.state;
    switch (code) {
      case "toss":
        return `Coin toss: ${this.sideName(st.server)} serves first`;
      case "level":
        return `Level ${this.session.levelIndex} - ${this.session.level.name} (${surfaceById(this.session.level.surf).label}, ${this.session.level.style})`;
      case "reroll":
        return "New opponent generated (endless)";
      case "retry":
        return "Preset level replayed (handcrafted)";
      case "rematch":
        return "Rematch - serve redrawn";
      default:
        return "";
    }
  }

  /* --------------------------------- HUD --------------------------------- */

  private updateHud(): void {
    const session = this.session;
    const st = session.state;
    const labels = session.scoreLabels;
    this.shell.setChip(
      "level",
      session.onlineMode
        ? "ONLINE"
        : session.endless
          ? `E${session.levelIndex}`
          : `${session.levelIndex}/${CAMPAIGN_LEVELS}`,
    );
    this.shell.setChip("score", `${labels[0]} \u00b7 ${labels[1]}`);
    this.shell.setChip("games", session.gamesLabel);
    this.shell.setChip("state", session.stateLabel || "\u2013");
    this.shell.setChip("serve", st.phase === "over" ? "\u2013" : session.serverName);
    this.shell.setChip("best", session.onlineMode ? "\u2013" : String(session.bestLevel));
    this.shell.setChip("status", session.phaseText);

    this.scoreTexts[0]?.setText(labels[0]);
    this.scoreTexts[1]?.setText(labels[1]);
    this.nameTexts[0]?.setText(this.sideName(0).toUpperCase());
    this.nameTexts[1]?.setText(this.sideName(1).toUpperCase());
    this.gamesText?.setText(`G ${session.gamesLabel}`);
  }

  private showResult(result: TennisMatchResult): void {
    this.updateHud();
    const lines: string[] = [
      `Level ${result.level}${result.endless ? "" : `/${CAMPAIGN_LEVELS}`} \u00b7 ${result.name}`,
      `Final games ${result.games[0]}-${result.games[1]} \u00b7 Aces ${result.aces[0]} \u00b7 Longest rally ${result.bestRally}`,
    ];
    if (result.won) {
      lines.push(
        result.best ? "New best level reached!" : `Level cleared \u2014 next: ${result.level + 1}.`,
      );
    } else {
      lines.push("Try this level again.");
    }
    const actions: DialogAction[] = [{ label: "Replay", onClick: () => this.restartLevel() }];
    if (result.won) {
      actions.push({
        label: result.endless ? "Next endless" : "Next level",
        variant: "primary",
        onClick: () => this.nextLevel(),
      });
    } else {
      actions.push({ label: "Try again", variant: "primary", onClick: () => this.restartLevel() });
    }
    this.shell.showDialog("result", {
      title: result.won ? "You win the set!" : "CPU wins the set",
      body: lines.join(" "),
      actions,
    });
  }
}
