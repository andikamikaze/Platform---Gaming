/*
 * Phaser view for Stickman Shooter. All rules and the duel simulation live in
 * logic.ts/session.ts; this file draws the side-scrolling arena inside a retro
 * OS 9x window, plus the stickmen, crates, bullets and effects, and turns
 * keyboard, pointer and touch-pad input into the P1 input state.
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
  patternTexture,
  pixelEllipse,
  pixelEllipseOutline,
  pixelLine,
  pixelRect,
  pixelTextStyle,
  stampSprite,
  wellRect,
} from "../../engine/pixel";
import type { GameMenuData } from "../../engine/types";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import {
  GROUND,
  SPAWN,
  VIEW_H,
  VIEW_W,
  WORLD_W,
  type Bullet,
  type Crate,
  type InputState,
  type ShooterCheatKey,
  type SimEvent,
  clamp,
  rng,
} from "./logic";
import { CAMPAIGN_LEVELS, levelLabel } from "./levels";
import { ShooterSession, type ShooterResult } from "./session";

const HUD_INTERVAL_MS = 120;

const C = cartridge("stickman-shooter");

/** Retro OS 9x chrome and the night arena it frames. */
const ART = {
  desk: VGA.teal,
  deskDeep: MIX.deepTeal,
  chrome: VGA.silver,
  chromeLight: VGA.white,
  chromeDark: MIX.inkMuted,
  title: VGA.navy,
  titleDeep: MIX.deepNavy,
  well: VGA.black,
  ink: VGA.black,
  paper: VGA.white,
  sky: MIX.deepNavy,
  skyDeep: MIX.night,
  star: MIX.silverLight,
  moon: VGA.silver,
  crater: VGA.gray,
  cloud: MIX.inkMuted,
  cloudLight: VGA.gray,
  hillFar: MIX.deepNavy,
  hillFarRim: MIX.inkMuted,
  hillNear: MIX.deepPurple,
  hillNearRim: VGA.purple,
  ground: MIX.deepGray,
  groundLight: VGA.gray,
  groundDeep: VGA.black,
  crate: MIX.brown,
  crateLight: MIX.brownLight,
  crateDark: MIX.deepMaroon,
  flash: VGA.red,
  flashDeep: VGA.maroon,
} as const;

interface SeatSkin {
  base: number;
  deep: number;
}

/** Player and bot identities, snapped to the VGA set. */
const SEAT: readonly [SeatSkin, SeatSkin] = [
  { base: C.accent, deep: MIX.deepTeal },
  { base: C.rival, deep: MIX.deepPurple },
];

const HUD_LABELS = ["HP", "BOT", "TIME", "AMMO"] as const;
const HUD_COLORS = [SEAT[0].base, SEAT[1].base, VGA.yellow, VGA.white] as const;

/** Target icon for the title bar, 7x7. */
const TARGET_ICON = [
  "..XXX..",
  ".X...X.",
  "X..X..X",
  "X.XXX.X",
  "X..X..X",
  ".X...X.",
  "..XXX..",
] as const;

/* OS 9x window metrics: title bar, HUD wells, arena well and status line. */
const FRAME = 6;
const TITLE_H = 18;
const HUD_H = 30;
const STATUS_H = 18;
const GAP = 4;
const CHROME_TOP = 3 + TITLE_H + GAP;
const ARENA_TOP = CHROME_TOP + HUD_H + GAP;
const OVERHEAD = ARENA_TOP + GAP + STATUS_H + 3;

interface Projection {
  s: number;
  ox: number;
  oy: number;
}

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface Cloud {
  base: number;
  y: number;
  scale: number;
  speed: number;
}

interface Star {
  x: number;
  y: number;
  big: boolean;
}

interface Scenery {
  clouds: Cloud[];
  far: number[];
  near: number[];
  stars: Star[];
}

interface Particle {
  kind: "spark" | "dust" | "shard" | "ring";
  x: number;
  y: number;
  vx: number;
  vy: number;
  t: number;
  life: number;
  color: number;
  size: number;
}

interface FloatTextState {
  text: string;
  x: number;
  y: number;
  t: number;
  life: number;
  color: string;
}

export interface ShooterSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
  onMenu: () => void;
}

export class StickmanShooterScene extends Phaser.Scene {
  readonly session: ShooterSession;

  private readonly shell: GameShell;
  private readonly hooks: ShooterSceneHooks;

  private desk: Phaser.GameObjects.TileSprite | null = null;
  private bgG: Phaser.GameObjects.Graphics | null = null;
  private worldG: Phaser.GameObjects.Graphics | null = null;
  private fxG: Phaser.GameObjects.Graphics | null = null;
  private titleText: Phaser.GameObjects.Text | null = null;
  private titleTag: Phaser.GameObjects.Text | null = null;
  private bannerText: Phaser.GameObjects.Text | null = null;
  private subText: Phaser.GameObjects.Text | null = null;
  private toastText: Phaser.GameObjects.Text | null = null;
  private statusLine: Phaser.GameObjects.Text | null = null;
  private hintLine: Phaser.GameObjects.Text | null = null;
  private readonly hudLabels: Phaser.GameObjects.Text[] = [];
  private readonly hudValues: Phaser.GameObjects.Text[] = [];
  private nameTexts: Phaser.GameObjects.Text[] = [];
  private floatTexts: Phaser.GameObjects.Text[] = [];

  private projection: Projection = { s: 1, ox: 0, oy: 0 };
  private windowBox: Box = { x: 0, y: 0, w: 0, h: 0 };
  private arenaBox: Box = { x: 0, y: 0, w: 0, h: 0 };
  private hudWells: Box[] = [];
  private statusBox: Box = { x: 0, y: 0, w: 0, h: 0 };
  private statusMaxChars = 24;

  private camX = 0;
  private shx = 0;
  private shy = 0;
  private shake = 0;
  private flashT = 0;
  private parts: Particle[] = [];
  private floats: FloatTextState[] = [];
  private scenery: Scenery | null = null;
  private sceneryKey = "";

  private padVisible = false;
  private hudAccumulator = 0;
  private clockMs = 0;
  private toast: { text: string; until: number } | null = null;
  private started = false;

  private readonly keys = new Set<string>();
  private jumpQueued = false;
  private pointerFire = false;
  private pointerAim: number | null = null;
  private aimUntil = 0;

  constructor(shell: GameShell, hooks: ShooterSceneHooks) {
    super("stickman-shooter");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new ShooterSession({
      onMatchEnd: (result) => this.showResult(result),
      onHud: () => this.updateHud(),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(ART.desk);
    this.desk = this.add
      .tileSprite(
        0,
        0,
        this.scale.width,
        this.scale.height,
        patternTexture(this, "stickman-shooter-desk", ART.desk, ART.deskDeep, DITHER.check50, 4),
      )
      .setOrigin(0, 0)
      .setDepth(-1);

    this.bgG = this.add.graphics();
    this.worldG = this.add.graphics();
    this.fxG = this.add.graphics();

    this.titleText = this.add
      .text(0, 0, "STICKMAN SHOOTER", pixelTextStyle(12, hex(VGA.white), { bold: true }))
      .setOrigin(0, 0.5);
    this.titleTag = this.add
      .text(0, 0, "VS BOT", pixelTextStyle(12, hex(VGA.yellow), { bold: true }))
      .setOrigin(1, 0.5);
    this.bannerText = this.add
      .text(0, 0, "", {
        ...pixelTextStyle(32, hex(VGA.white), { family: "display", bold: true }),
        backgroundColor: hex(ART.title),
        padding: { left: 12, right: 12, top: 2, bottom: 2 },
      })
      .setOrigin(0.5)
      .setAlpha(0);
    this.subText = this.add
      .text(0, 0, "", pixelTextStyle(14, hex(MIX.silverLight), { bold: true }))
      .setOrigin(0.5)
      .setAlpha(0);
    this.toastText = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(VGA.black), { bold: true }))
      .setOrigin(0.5)
      .setAlpha(0);

    for (let seat = 0; seat < 2; seat += 1) {
      this.nameTexts.push(
        this.add
          .text(0, 0, "", pixelTextStyle(12, hex(SEAT[seat === 0 ? 0 : 1].base), { bold: true }))
          .setOrigin(0.5, 1),
      );
    }
    for (let index = 0; index < 12; index += 1) {
      this.floatTexts.push(
        this.add
          .text(0, 0, "", pixelTextStyle(14, hex(VGA.white), { family: "display" }))
          .setOrigin(0.5, 1)
          .setAlpha(0),
      );
    }
    for (let index = 0; index < HUD_LABELS.length; index += 1) {
      this.hudLabels.push(
        this.add.text(0, 0, HUD_LABELS[index] ?? "", pixelTextStyle(12, hex(VGA.gray), { bold: true })),
      );
      this.hudValues.push(
        this.add
          .text(0, 0, "", pixelTextStyle(16, hex(HUD_COLORS[index] ?? VGA.white), { family: "display" }))
          .setOrigin(1, 0),
      );
    }
    this.statusLine = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(MIX.silverLight)))
      .setOrigin(0, 0.5);
    this.hintLine = this.add
      .text(0, 0, "H BANTUAN \u00b7 C CHEAT", pixelTextStyle(12, hex(VGA.gray)))
      .setOrigin(1, 0.5);

    this.padVisible = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
    this.shell.setPadsVisible(this.padVisible);
    this.layout();
    this.resetView();
    this.bindInput();
    this.updateHud();

    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.input.off("pointerdown", this.handlePointerDown, this);
      this.input.off("pointermove", this.handlePointerMove, this);
      this.input.off("pointerup", this.handlePointerUp, this);
      this.input.off("pointerupoutside", this.handlePointerUp, this);
      this.input.keyboard?.off("keydown", this.handleKeyDown, this);
      this.input.keyboard?.off("keyup", this.handleKeyUp, this);
      window.removeEventListener("blur", this.handleBlur);
    });
  }

  update(_time: number, delta: number): void {
    if (this.shell.isMainMenuOpen()) return;
    this.clockMs += delta;
    const dt = Math.min(0.1, delta / 1000);
    const frozen = this.shell.isPaused() || this.shell.isDialogOpen();
    if (this.started && !frozen) {
      this.session.advance(dt, this.buildInput());
    } else {
      this.jumpQueued = false;
      for (const control of ["left", "right", "up", "down", "jump", "fire"]) {
        this.shell.consumePress(0, control);
      }
    }
    for (const event of this.session.takeEvents()) this.handleEvent(event);
    this.updateCamera(dt);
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
    /* The shell overlay freezes the sim through shell.isPaused(); keeping the
       Phaser scene alive lets P/Esc still toggle the pause. */
    if (paused) {
      this.keys.clear();
      this.pointerFire = false;
      this.jumpQueued = false;
    }
  }

  restartLevel(): void {
    this.closeDialogs();
    this.session.restart();
    this.started = true;
    this.resetView();
    this.updateHud();
  }

  nextLevel(): void {
    this.closeDialogs();
    this.session.next();
    this.started = true;
    this.resetView();
    this.updateHud();
  }

  previousLevel(): void {
    this.closeDialogs();
    this.session.previous();
    this.started = true;
    this.resetView();
    this.updateHud();
  }

  loadLevel(index: number): void {
    this.closeDialogs();
    if (!this.session.goTo(index)) return;
    this.started = true;
    this.resetView();
    this.updateHud();
  }

  toggleHint(): void {
    /* No legacy hint toggle: the status chip already reports the phase. */
    this.toastMsg(this.hintText());
  }

  toggleCheat(key: ShooterCheatKey): void {
    this.session.toggleCheat(key);
  }

  cheatHeal(): void {
    this.session.cheatHeal();
  }

  cheatWinRound(): void {
    this.session.cheatWinRound();
  }

  togglePad(): void {
    this.padVisible = !this.padVisible;
    this.shell.setPadsVisible(this.padVisible);
    this.layout();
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
    window.addEventListener("blur", this.handleBlur);
  }

  private readonly handleBlur = (): void => {
    this.keys.clear();
    this.pointerFire = false;
    this.jumpQueued = false;
  };

  private readonly handlePointerDown = (pointer: Phaser.Input.Pointer): void => {
    if (!this.started) {
      this.startMatch();
      return;
    }
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    this.pointerFire = true;
    this.aimAt(pointer);
  };

  private readonly handlePointerMove = (pointer: Phaser.Input.Pointer): void => {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    if (pointer.isDown || pointer.wasTouch === false) this.aimAt(pointer);
  };

  private readonly handlePointerUp = (): void => {
    this.pointerFire = false;
  };

  private readonly handleKeyDown = (event: KeyboardEvent): void => {
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const code = event.code;
    this.keys.add(code);
    if (event.repeat) return;
    switch (code) {
      case "KeyH":
        event.preventDefault();
        this.toggleHelp();
        return;
      case "KeyC":
        event.preventDefault();
        this.toggleCheats();
        return;
      case "KeyR":
        if (this.shell.isDialogOpen() || this.shell.isPaused()) return;
        event.preventDefault();
        this.restartLevel();
        return;
      case "KeyB":
        event.preventDefault();
        this.togglePad();
        return;
      case "Enter":
        if (this.shell.isPaused()) return;
        if (!this.started) {
          event.preventDefault();
          this.startMatch();
          return;
        }
        if (this.shell.isDialogOpen()) return;
        if (this.session.state.phase === "matchEnd") {
          event.preventDefault();
          if (this.session.state.matchWinner === 0) this.nextLevel();
          else this.restartLevel();
        }
        return;
      case "KeyW":
      case "ArrowUp":
        event.preventDefault();
        this.jumpQueued = true;
        return;
      case "Space":
      case "ArrowLeft":
      case "ArrowRight":
        event.preventDefault();
        return;
      default:
        return;
    }
  };

  private readonly handleKeyUp = (event: KeyboardEvent): void => {
    this.keys.delete(event.code);
  };

  private buildInput(): InputState {
    const held = (code: string): boolean => this.keys.has(code);
    const jump = this.jumpQueued || this.shell.consumePress(0, "jump") || this.shell.consumePress(0, "up");
    this.jumpQueued = false;
    return {
      l: held("KeyA") || held("ArrowLeft") || this.shell.isControlDown(0, "left"),
      r: held("KeyD") || held("ArrowRight") || this.shell.isControlDown(0, "right"),
      j: jump,
      f: held("Space") || held("KeyJ") || this.pointerFire || this.shell.isControlDown(0, "fire"),
      aim: this.clockMs < this.aimUntil ? this.pointerAim : null,
    };
  }

  private aimAt(pointer: Phaser.Input.Pointer): void {
    const me = this.session.state.players[0];
    const { s, ox, oy } = this.projection;
    const worldX = this.camX + (pointer.x - ox) / s;
    const worldY = (pointer.y - oy) / s;
    this.pointerAim = Math.atan2(me.y - 36 - worldY, worldX - me.x);
    this.aimUntil = this.clockMs + 1200;
  }

  /* -------------------------------- dialogs -------------------------------- */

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
    for (const name of ["start", "result", "help", "cheats", "levels"]) this.shell.hideDialog(name);
  }

  menuData(): GameMenuData {
    const session = this.session;
    const level = session.level;
    const button =
      session.levelIndex > CAMPAIGN_LEVELS
        ? `Mulai Endless ${session.levelIndex - CAMPAIGN_LEVELS}`
        : `Mulai Level ${session.levelIndex}`;
    return {
      eyebrow: "Arcade",
      title: "Stickman Shooter",
      tagline:
        "Duel tembak stickman 2D side-scroll: bidik otomatis, lompati peti, menang ronde melawan bot.",
      badges: ["Vs Bot"],
      stats: [
        { label: "LEVEL", value: levelLabel(session.levelIndex) },
        { label: "BEST", value: String(session.bestScore) },
      ],
      actions: [
        {
          id: "start",
          label: button,
          hint: `${level.name} \u00b7 ${level.target.time}s/ronde`,
          primary: true,
          onSelect: () => this.startMatch(),
        },
        { id: "help", label: "Cara main", keepOpen: true, onSelect: () => this.hooks.onHelp() },
      ],
      note: `Menang ${level.target.wins} ronde \u00b7 HP kamu ${level.playerHp} \u00b7 lawan bot.`,
    };
  }

  private startMatch(): void {
    this.shell.hideDialog("result");
    this.session.start();
    this.started = true;
    this.resetView();
    this.updateHud();
  }

  private showResult(result: ShooterResult): void {
    this.updateHud();
    const won = result.won;
    const actions: DialogAction[] = [];
    if (won) {
      actions.push({
        label: result.level >= CAMPAIGN_LEVELS ? "Mulai Endless 101" : `Lanjut Level ${result.level + 1}`,
        variant: "primary",
        onClick: () => this.nextLevel(),
      });
      actions.push({ label: "Ulangi level", onClick: () => this.restartLevel() });
    } else {
      actions.push({ label: "Coba lagi", variant: "primary", onClick: () => this.restartLevel() });
    }

    const lines = [
      `Level ${levelLabel(result.level)} \u00b7 ${result.name}`,
      `Ronde ${result.rounds[0]}-${result.rounds[1]} \u00b7 Skor ${result.score} \u00b7 Rekor ${result.bestScore}`,
    ];
    if (result.cheated) lines.push("Cheat aktif: progres tidak disimpan.");
    else if (result.newBest) lines.push("Rekor baru!");
    if (result.campaignComplete) lines.push("Campaign selesai! Mode endless 101+ terbuka.");

    this.shell.showDialog("result", {
      title: won ? "Level selesai!" : "Level gagal",
      wide: true,
      body: h("div", {}, ...lines.map((line) => h("p", { text: line }))),
      actions,
    });
  }

  /* -------------------------------- layout -------------------------------- */

  private layout(): void {
    const { width, height } = this.scale;
    const margin = 6;
    const padReserve = this.padVisible ? Math.min(170, height * 0.3) : 0;
    const availW = Math.max(120, width - margin * 2 - FRAME * 2);
    const availH = Math.max(140, height - margin * 2 - padReserve - OVERHEAD);
    const s = clamp(Math.min(availW / VIEW_W, availH / VIEW_H), 0.1, 3);
    const arenaW = Math.round(VIEW_W * s);
    const arenaH = Math.round(VIEW_H * s);
    const winW = arenaW + FRAME * 2;
    const winH = arenaH + OVERHEAD;

    this.windowBox = {
      x: Math.round((width - winW) / 2),
      y: Math.round(margin + Math.max(0, (height - margin * 2 - padReserve - winH) / 2)),
      w: winW,
      h: winH,
    };
    this.projection = { s, ox: this.windowBox.x + FRAME, oy: this.windowBox.y + ARENA_TOP };
    this.arenaBox = { x: this.projection.ox, y: this.projection.oy, w: arenaW, h: arenaH };

    const hudX = this.windowBox.x + FRAME;
    const hudY = this.windowBox.y + CHROME_TOP;
    const hpW = Math.round(arenaW * 0.32);
    const foeW = Math.round(arenaW * 0.28);
    const timeW = Math.round(arenaW * 0.18);
    const ammoW = Math.max(0, arenaW - hpW - foeW - timeW - 2 * 3);
    this.hudWells = [
      { x: hudX, y: hudY, w: hpW, h: HUD_H },
      { x: hudX + hpW + 2, y: hudY, w: foeW, h: HUD_H },
      { x: hudX + hpW + foeW + 4, y: hudY, w: timeW, h: HUD_H },
      { x: hudX + hpW + foeW + timeW + 6, y: hudY, w: ammoW, h: HUD_H },
    ];
    this.statusBox = { x: hudX, y: this.arenaBox.y + arenaH + GAP, w: arenaW, h: STATUS_H };
    this.statusMaxChars = Math.max(8, Math.floor((arenaW - (arenaW >= 280 ? 150 : 12)) / 7));

    this.desk?.setPosition(0, 0).setSize(width, height);
    this.titleText?.setPosition(this.windowBox.x + 22, this.windowBox.y + 3 + Math.floor(TITLE_H / 2));
    this.titleTag
      ?.setVisible(winW >= 220)
      .setPosition(this.windowBox.x + winW - 9, this.windowBox.y + 3 + Math.floor(TITLE_H / 2));
    this.placeHudText();
    this.camX = clamp(this.camX, 0, Math.max(0, WORLD_W - VIEW_W));
  }

  private placeHudText(): void {
    for (let index = 0; index < HUD_LABELS.length; index += 1) {
      const well = this.hudWells[index];
      const label = this.hudLabels[index];
      const value = this.hudValues[index];
      if (!well) continue;
      label?.setVisible(well.w >= 26).setPosition(well.x + 4, well.y + 2);
      value?.setVisible(well.w >= 24).setPosition(well.x + well.w - 4, well.y + 1);
    }
    this.statusLine?.setPosition(this.statusBox.x + 5, this.statusBox.y + Math.floor(STATUS_H / 2));
    this.hintLine
      ?.setVisible(this.statusBox.w >= 280)
      .setPosition(this.statusBox.x + this.statusBox.w - 5, this.statusBox.y + Math.floor(STATUS_H / 2));
  }

  private sx(x: number): number {
    return this.projection.ox + (x - this.camX) * this.projection.s + this.shx;
  }

  private sy(y: number): number {
    return this.projection.oy + y * this.projection.s + this.shy;
  }

  /* -------------------------------- camera -------------------------------- */

  private cameraTarget(): number {
    const p = this.session.state.players[0];
    return clamp(p.x + p.face * 90 - VIEW_W / 2, 0, WORLD_W - VIEW_W);
  }

  private updateCamera(dt: number): void {
    const target = this.cameraTarget();
    if (Math.abs(this.camX - target) > 420) this.camX = target;
    else this.camX += (target - this.camX) * (1 - Math.exp(-dt * 6));
    this.shake *= Math.exp(-dt * 7);
    if (this.shake < 0.05) this.shake = 0;
    this.shx = Math.sin(this.clockMs * 0.012) * this.shake;
    this.shy = Math.cos(this.clockMs * 0.015) * this.shake * 0.6;
    this.flashT = Math.max(0, this.flashT - dt);
  }

  private resetView(): void {
    this.parts = [];
    this.floats = [];
    this.shake = 0;
    this.flashT = 0;
    this.sceneryKey = "";
    this.keys.clear();
    this.pointerFire = false;
    this.jumpQueued = false;
    this.camX = this.cameraTarget();
  }

  /* -------------------------------- effects ------------------------------- */

  private handleEvent(event: SimEvent): void {
    switch (event.k) {
      case "shot":
        this.burst(event.x ?? 0, event.y ?? 0, VGA.yellow, 3, 70, 0.16);
        break;
      case "hit": {
        const seat = event.seat ?? 0;
        this.burst(event.x ?? 0, event.y ?? 0, SEAT[seat].base, 8, 170, 0.35);
        this.floatText(event.x ?? 0, event.y ?? 0, `-${event.d ?? 0}`, hex(VGA.red));
        if (seat === 0) {
          this.shake = Math.max(this.shake, 7);
          this.flashT = 0.28;
        } else {
          this.shake = Math.max(this.shake, 2);
        }
        break;
      }
      case "shield":
        this.burst(event.x ?? 0, event.y ?? 0, VGA.cyan, 8, 140, 0.3);
        break;
      case "crate":
        this.burst(event.x ?? 0, event.y ?? 0, ART.crateLight, 4, 110, 0.25);
        break;
      case "break":
        this.debris(event.x ?? 0, event.y ?? 0, 12);
        this.shake = Math.max(this.shake, 3);
        break;
      case "puff":
        this.dust(event.x ?? 0, event.y ?? 0, 2);
        break;
      case "jump":
        this.dust(event.x ?? 0, event.y ?? 0, 3);
        break;
      case "land":
        this.dust(event.x ?? 0, event.y ?? 0, 4);
        break;
      case "death":
        this.burst(event.x ?? 0, event.y ?? 0, SEAT[event.seat ?? 0].base, 22, 250, 0.6);
        this.shake = Math.max(this.shake, 10);
        break;
      case "heal":
        this.burst(event.x ?? 0, event.y ?? 0, VGA.lime, 12, 130, 0.5);
        this.floatText(event.x ?? 0, event.y ?? 0, "HP", hex(VGA.lime));
        break;
      case "round":
        this.toastMsg(`Ronde ${event.n ?? 1}`);
        break;
      case "first":
        this.toastMsg(`${this.seatName(event.seat ?? 0)} jalan duluan!`);
        break;
      case "ko":
        this.toastMsg(`K.O.! ${this.seatName(event.seat ?? 0)} menang ronde`);
        this.burst(this.session.state.players[event.seat ?? 0].x, GROUND - 50, SEAT[event.seat ?? 0].base, 14, 220, 0.5);
        break;
      case "time":
        this.toastMsg("Waktu habis!");
        break;
      case "draw":
        this.toastMsg("Seri - ronde diulang");
        break;
      case "match":
        if ((event.seat ?? 1) === 0) {
          const me = this.session.state.players[0];
          this.confetti(me.x, me.y - 60);
        }
        break;
      default:
        break;
    }
  }

  private burst(x: number, y: number, color: number, count: number, speed: number, life: number): void {
    for (let i = 0; i < count; i += 1) {
      const angle = Math.random() * Math.PI * 2;
      const velocity = speed * (0.4 + Math.random() * 0.6);
      this.parts.push({
        kind: "spark",
        x,
        y,
        vx: Math.cos(angle) * velocity,
        vy: Math.sin(angle) * velocity - 40,
        t: 0,
        life,
        color,
        size: 2 + Math.random() * 2,
      });
    }
  }

  private dust(x: number, y: number, count: number): void {
    for (let i = 0; i < count; i += 1) {
      this.parts.push({
        kind: "dust",
        x: x + (Math.random() - 0.5) * 14,
        y: y - 2,
        vx: (Math.random() - 0.5) * 70,
        vy: -30 - Math.random() * 50,
        t: 0,
        life: 0.4,
        color: VGA.gray,
        size: 2.5 + Math.random() * 2,
      });
    }
  }

  private debris(x: number, y: number, count: number): void {
    for (let i = 0; i < count; i += 1) {
      this.parts.push({
        kind: "shard",
        x,
        y,
        vx: (Math.random() - 0.5) * 260,
        vy: -120 - Math.random() * 180,
        t: 0,
        life: 0.7,
        color: Math.random() < 0.5 ? ART.crate : ART.crateLight,
        size: 2.5 + Math.random() * 3,
      });
    }
  }

  private confetti(x: number, y: number): void {
    const colors = [VGA.cyan, VGA.yellow, VGA.lime, VGA.magenta, VGA.red];
    for (let i = 0; i < 40; i += 1) {
      this.parts.push({
        kind: "shard",
        x,
        y,
        vx: (Math.random() - 0.5) * 420,
        vy: -200 - Math.random() * 260,
        t: 0,
        life: 1.2,
        color: colors[Math.floor(Math.random() * colors.length)] ?? VGA.cyan,
        size: 2.5 + Math.random() * 3,
      });
    }
  }

  private floatText(x: number, y: number, text: string, color: string): void {
    this.floats.push({ text, x, y: y - 14, t: 0, life: 0.7, color });
  }

  private toastMsg(text: string, ms = 1600): void {
    this.toast = { text, until: this.clockMs + ms };
  }

  private stepEffects(dt: number): void {
    for (const p of this.parts) {
      p.t += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.kind === "dust" || p.kind === "shard") p.vy += 500 * dt;
    }
    this.parts = this.parts.filter((p) => p.t < p.life);
    if (this.parts.length > 240) this.parts.splice(0, this.parts.length - 240);
    for (const f of this.floats) {
      f.t += dt;
      f.y -= 46 * dt;
    }
    this.floats = this.floats.filter((f) => f.t < f.life);
  }

  /* ------------------------------- rendering ------------------------------- */

  private render(): void {
    this.drawBackground();
    this.drawWorld();
    this.drawEffects();
    this.drawTexts();
  }

  private buildScenery(): void {
    const seed = this.session.state.arena.seed;
    const key = String(seed);
    if (this.sceneryKey === key) return;
    this.sceneryKey = key;
    const random = rng((seed ^ 0x5f3759df) >>> 0);
    const stars: Star[] = [];
    for (let i = 0; i < 70; i += 1) {
      stars.push({ x: random() * VIEW_W, y: random() * (GROUND - 120), big: random() < 0.14 });
    }
    const clouds: Cloud[] = [];
    for (let i = 0; i < 6; i += 1) {
      clouds.push({ base: random() * 1200, y: 26 + random() * 100, scale: 0.6 + random() * 0.8, speed: 6 + random() * 10 });
    }
    const far: number[] = [];
    for (let x = 0; x <= WORLD_W * 0.25 + VIEW_W + 240; x += 140) far.push(GROUND - 60 - random() * 90);
    const near: number[] = [];
    for (let x = 0; x <= WORLD_W * 0.5 + VIEW_W + 240; x += 140) near.push(GROUND - 26 - random() * 62);
    this.scenery = { clouds, far, near, stars };
  }

  private drawBackground(): void {
    const g = this.bgG;
    if (!g) return;
    g.clear();
    const win = this.windowBox;
    if (win.w <= 0 || win.h <= 0) return;
    const arena = this.arenaBox;

    /* Application window: raised silver chrome over a hard shadow. */
    hardShadow(g, win.x, win.y, win.w, win.h, 3);
    bevelRect(g, win.x, win.y, win.w, win.h, {
      fill: ART.chrome,
      light: ART.chromeLight,
      dark: ART.chromeDark,
      thickness: 2,
    });
    pixelRect(g, win.x + 3, win.y + 3, win.w - 6, TITLE_H, ART.title);
    pixelRect(g, win.x + 3, win.y + 3 + TITLE_H - 1, win.w - 6, 1, ART.titleDeep);
    stampSprite(g, TARGET_ICON, { X: VGA.yellow }, win.x + 11, win.y + 3 + Math.floor(TITLE_H / 2), 2);

    /* HUD strip: sunken wells for HP, the bot, the round clock and ammo. */
    for (const well of this.hudWells) {
      if (well.w <= 0) continue;
      wellRect(g, well.x, well.y, well.w, well.h, ART.well, {
        light: ART.chromeLight,
        dark: ART.chromeDark,
        thickness: 2,
      });
    }
    this.drawHudBars(g);

    /* Arena: a deep sunken well holding the night playfield. */
    wellRect(g, arena.x - 2, arena.y - 2, arena.w + 4, arena.h + 4, ART.well, {
      light: ART.chromeLight,
      dark: ART.chromeDark,
      thickness: 2,
    });

    /* Status line: sunken white-on-black readout. */
    wellRect(g, this.statusBox.x, this.statusBox.y, this.statusBox.w, this.statusBox.h, ART.well, {
      light: ART.chromeLight,
      dark: ART.chromeDark,
      thickness: 2,
    });

    this.drawArena(g);
  }

  private drawArena(g: Phaser.GameObjects.Graphics): void {
    const arena = this.arenaBox;
    if (arena.w <= 0 || arena.h <= 0) return;
    const s = this.projection.s;
    const ax = arena.x;
    const ay = arena.y;
    const aw = arena.w;
    const ah = arena.h;

    /* Night sky in flat bands with a dithered seam, never a gradient. */
    pixelRect(g, ax, ay, aw, ah, ART.skyDeep);
    const band = Math.min(ah, Math.max(8, Math.round(ah * 0.52)));
    pixelRect(g, ax, ay, aw, band, ART.sky);
    const seam = Math.min(12, ah - band);
    if (seam > 0) ditherFill(g, ax, ay + band, aw, seam, ART.sky, ART.skyDeep, DITHER.check50, 4);

    this.buildScenery();
    const scenery = this.scenery;
    if (!scenery) return;

    for (const star of scenery.stars) {
      const x = Math.round(ax + star.x * s);
      const y = Math.round(ay + star.y * s);
      pixelRect(g, x, y, 2, 2, ART.star);
      if (star.big) {
        pixelRect(g, x - 2, y, 6, 2, ART.star);
        pixelRect(g, x, y - 2, 2, 6, ART.star);
      }
    }

    /* Flat pixel moon with crater steps, no glow. */
    const moonX = Math.round(ax + aw * 0.84);
    const moonY = Math.round(ay + Math.min(ah * 0.18, 60 * Math.max(0.7, s)));
    const moonR = Math.max(6, Math.round(17 * Math.max(0.7, s)));
    pixelEllipse(g, moonX, moonY, moonR, moonR, ART.moon);
    const crater = Math.max(1, Math.round(moonR * 0.28));
    pixelRect(g, moonX - crater * 2, moonY - crater, crater * 2, crater * 2, ART.crater);
    pixelRect(g, moonX + crater, moonY + crater * 2, crater, crater, ART.crater);

    /* Blocky clouds drifting over the arena. */
    const cloudT = this.clockMs / 1000;
    for (const cloud of scenery.clouds) {
      const cx = Math.round(ax + (((cloud.base + cloudT * cloud.speed) % (VIEW_W + 260)) - 130) * s);
      const cy = Math.round(ay + cloud.y * s);
      const cw = Math.max(10, Math.round(38 * cloud.scale * s));
      const ch = Math.max(3, Math.round(7 * cloud.scale * s));
      pixelRect(g, cx, cy, cw, ch, ART.cloud);
      pixelRect(g, cx + Math.round(cw * 0.2), cy - ch, Math.round(cw * 0.5), ch, ART.cloud);
      pixelRect(g, cx, cy, cw, Math.max(1, Math.round(ch / 2)), ART.cloudLight);
    }

    /* Parallax hills as stepped pixel columns. */
    const groundY = Math.round(this.sy(GROUND));
    const layer = (values: number[], parallax: number, step: number, color: number, rim: number): void => {
      if (values.length === 0) return;
      const off = -this.camX * parallax * s;
      const n = values.length;
      const colW = Math.max(4, Math.round(8 * Math.max(0.6, s)));
      for (let x = ax; x < ax + aw; x += colW) {
        const worldIndex = Math.round((x - ax - off) / Math.max(1, step));
        const value = values[((worldIndex % n) + n) % n] ?? GROUND;
        const top = Math.round(this.sy(value) / 4) * 4;
        if (top >= groundY) continue;
        const span = Math.min(colW, ax + aw - x);
        pixelRect(g, x, top, span, groundY - top, color);
        pixelRect(g, x, top, span, 2, rim);
      }
    };
    layer(scenery.far, 0.18, 90 * s, ART.hillFar, ART.hillFarRim);
    layer(scenery.near, 0.45, 70 * s, ART.hillNear, ART.hillNearRim);

    /* Ground: a beveled slab with a dithered apron. */
    const groundH = ay + ah - groundY;
    if (groundH > 0) {
      bevelRect(g, ax, groundY, aw, groundH, {
        fill: ART.ground,
        light: ART.groundLight,
        dark: ART.groundDeep,
        thickness: 2,
      });
      const apron = Math.min(14, groundH - 5);
      if (apron > 0) ditherFill(g, ax + 3, groundY + 4, aw - 6, apron, ART.ground, ART.groundDeep, DITHER.check25, 4);
    }

    const step = 160;
    const first = Math.floor(this.camX / step) * step;
    for (let wx = first; wx < this.camX + VIEW_W + step; wx += step) {
      const x = Math.round(this.sx(wx));
      if (x < ax || x > ax + aw - 2) continue;
      pixelRect(g, x, groundY + 6, 2, 6, ART.groundDeep);
    }

    /* Spawn pads: beveled strips with a seat-colour notch. */
    for (const seat of [0, 1] as const) {
      const skin = SEAT[seat];
      const padW = Math.max(10, Math.round(52 * s));
      const padH = Math.max(3, Math.round(6 * s));
      const px = Math.round(this.sx(SPAWN[seat] - 26));
      const py = Math.round(this.sy(GROUND - 3));
      if (px + padW < ax || px > ax + aw) continue;
      bevelRect(g, px, py, padW, padH, {
        fill: skin.deep,
        light: skin.base,
        dark: VGA.black,
        thickness: 1,
      });
      pixelRect(g, px + Math.floor(padW / 2) - 1, py + 1, 2, Math.max(1, padH - 2), skin.base);
    }
  }

  private drawHudBars(g: Phaser.GameObjects.Graphics): void {
    const st = this.session.state;
    for (const seat of [0, 1] as const) {
      const well = this.hudWells[seat];
      if (!well || well.w < 26) continue;
      const p = st.players[seat];
      const max = seat === 0 ? Math.max(1, st.playerHp) : 100;
      const ratio = clamp(p.hp / max, 0, 1);
      const x = well.x + 4;
      const y = well.y + well.h - 9;
      const width = well.w - 8;
      const segs = Math.max(4, Math.min(10, Math.floor(width / 5)));
      const segW = Math.max(1, Math.floor((width - (segs - 1)) / segs));
      pixelRect(g, x - 1, y - 1, width + 2, 7, VGA.black);
      for (let i = 0; i < segs; i += 1) {
        const on = ratio * segs > i + 0.001;
        const color = ratio <= 0.25 ? VGA.red : ratio <= 0.5 ? VGA.yellow : SEAT[seat].base;
        pixelRect(g, x + i * (segW + 1), y, segW, 5, on ? color : MIX.deepGray);
      }
    }

    const ammo = this.hudWells[3];
    if (ammo && ammo.w >= 30) {
      for (let i = 0; i < 3; i += 1) {
        pixelRect(g, ammo.x + 4 + i * 5, ammo.y + ammo.h - 9, 3, 6, VGA.yellow);
        pixelRect(g, ammo.x + 4 + i * 5, ammo.y + ammo.h - 9, 3, 2, VGA.white);
      }
    }
  }

  private drawWorld(): void {
    const g = this.worldG;
    if (!g) return;
    g.clear();
    const st = this.session.state;

    for (const crate of st.arena.crates) this.drawCrate(g, crate);

    this.drawPlayer(g, 1);
    this.drawPlayer(g, 0);

    for (const bullet of st.bullets) this.drawBullet(g, bullet);

    if (this.clockMs < this.aimUntil && this.pointerAim !== null && st.phase === "play" && !st.players[0].dead) {
      this.drawAim(g);
    }

    this.drawOffscreen(g);
  }

  private drawCrate(g: Phaser.GameObjects.Graphics, crate: Crate): void {
    const s = this.projection.s;
    const x = Math.round(this.sx(crate.x));
    const top = Math.round(this.sy(GROUND - crate.h));
    const w = Math.max(4, Math.round(crate.w * s));
    const hgt = Math.max(4, Math.round(crate.h * s));

    bevelRect(g, x, top, w, hgt, {
      fill: ART.crate,
      light: ART.crateLight,
      dark: ART.crateDark,
      thickness: 2,
    });
    if (w > 10 && hgt > 10) {
      ditherFill(g, x + 3, top + 3, w - 6, hgt - 6, ART.crate, ART.crateDark, DITHER.check25, 4);
      pixelLine(g, x + 3, top + 3, x + w - 4, top + hgt - 4, ART.crateLight, 2);
      pixelLine(g, x + w - 4, top + 3, x + 3, top + hgt - 4, ART.crateDark, 2);
      for (const [rx, ry] of [
        [2, 2],
        [w - 4, 2],
        [2, hgt - 4],
        [w - 4, hgt - 4],
      ] as const) {
        pixelRect(g, x + rx, top + ry, 2, 2, VGA.silver);
      }
    }

    const ratio = clamp(crate.hp / Math.max(1, crate.max), 0, 1);
    if (ratio < 1) {
      const segs = 6;
      const bw = Math.max(6, w - 8);
      const segW = Math.max(1, Math.floor((bw - (segs - 1)) / segs));
      const by = top - 5;
      pixelRect(g, x + 3, by - 1, bw + 2, 5, VGA.black);
      for (let i = 0; i < segs; i += 1) {
        const on = ratio * segs > i + 0.001;
        const color = ratio <= 0.35 ? VGA.red : ratio <= 0.6 ? VGA.yellow : VGA.green;
        pixelRect(g, x + 4 + i * (segW + 1), by, segW, 3, on ? color : MIX.deepGray);
      }
      if (ratio < 0.7) {
        pixelLine(g, x + Math.round(w * 0.25), top + 6, x + Math.round(w * 0.32), top + Math.round(hgt * 0.4), VGA.black, 1);
        pixelLine(g, x + Math.round(w * 0.32), top + Math.round(hgt * 0.4), x + Math.round(w * 0.25), top + Math.round(hgt * 0.7), VGA.black, 1);
      }
      if (ratio < 0.4) {
        pixelLine(g, x + Math.round(w * 0.7), top + Math.round(hgt * 0.2), x + Math.round(w * 0.62), top + Math.round(hgt * 0.55), VGA.black, 1);
      }
    }
  }

  private drawPlayer(g: Phaser.GameObjects.Graphics, seat: 0 | 1): void {
    const st = this.session.state;
    const p = st.players[seat];
    const s = this.projection.s;
    const x = Math.round(this.sx(p.x));
    const y = Math.round(this.sy(p.y));
    const frozen = st.phase === "play" && st.initT > 0 && seat !== st.first && !p.dead;
    const skin = SEAT[seat];
    const limb = Math.max(1, Math.round(2.4 * s));
    const outline = Math.max(1, Math.round(1.4 * s));

    if (p.dead) {
      const d = p.face || 1;
      const hr = Math.max(2, Math.round(6 * s));
      const hx = x - d * Math.round(22 * s);
      const hy = y - Math.round(8 * s);
      pixelEllipse(g, hx, hy, hr, hr, VGA.silver);
      pixelEllipseOutline(g, hx, hy, hr, hr, skin.base, outline);
      pixelLine(g, hx + d * hr, hy, x + d * Math.round(10 * s), y - Math.round(8 * s), skin.base, limb);
      pixelLine(g, x + d * Math.round(10 * s), y - Math.round(8 * s), x + d * Math.round(20 * s), y - Math.round(16 * s), skin.base, limb);
      pixelLine(g, x + d * Math.round(10 * s), y - Math.round(8 * s), x + d * Math.round(22 * s), y - Math.round(3 * s), skin.base, limb);
      pixelLine(g, x - d * Math.round(2 * s), y - Math.round(8 * s), x - d * Math.round(6 * s), y - Math.round(1 * s), skin.base, limb);
      pixelRect(g, hx - 1, hy - 1, 2, 2, VGA.red);
      return;
    }

    const col = p.hurt > 0 ? VGA.white : frozen ? VGA.gray : skin.base;
    const headY = y - Math.round(50 * s);
    const shoulderY = y - Math.round(42 * s);
    const hipY = y - Math.round(20 * s);
    const armY = y - Math.round(36 * s);
    const hr = Math.max(2, Math.round(7 * s));

    if (p.onGround) {
      pixelEllipse(g, x, y + Math.max(1, Math.round(2 * s)), Math.max(4, Math.round(10 * s)), Math.max(1, Math.round(2 * s)), VGA.black);
    }

    /* Legs: crisp pixel runs, walking swing or airborne tuck. */
    if (!p.onGround) {
      pixelLine(g, x, hipY, x - Math.round(7 * s), y - Math.round(6 * s), col, limb);
      pixelLine(g, x, hipY, x + Math.round(8 * s), y - Math.round(10 * s), col, limb);
    } else {
      const swing = Math.round((Math.abs(p.vx) > 1 ? Math.sin(p.walk) * 6 : 0) * s);
      pixelLine(g, x, hipY, x - Math.round(7 * s) + swing, y, col, limb);
      pixelLine(g, x, hipY, x + Math.round(7 * s) - swing, y, col, limb);
    }

    /* Torso. */
    pixelLine(g, x, shoulderY, x, hipY, col, limb);

    /* Back arm. */
    pixelLine(g, x, armY, x - p.face * Math.round(7 * s), armY + Math.round(9 * s), col, limb);

    /* Head: beveled pixel disc with a glint, a shade step and one eye. */
    pixelEllipse(g, x, headY, hr, hr, VGA.silver);
    pixelEllipseOutline(g, x, headY, hr, hr, col, outline);
    pixelRect(g, x - Math.max(1, hr - 2), headY - Math.max(1, hr - 2), 2, 2, VGA.white);
    pixelRect(g, x + Math.round(hr * 0.35), headY + Math.round(hr * 0.45), Math.max(1, Math.round(hr * 0.5)), 1, VGA.gray);
    const eye = Math.max(1, Math.round(s));
    pixelRect(g, x + p.face * Math.max(1, Math.round(3 * s)) - Math.floor(eye / 2), headY - eye, eye, eye, col);

    /* Gun arm, gun and stepped muzzle burst. */
    const ca = Math.cos(p.aim);
    const sa = -Math.sin(p.aim);
    const handX = x + Math.round(ca * 12 * s);
    const handY = armY + Math.round(sa * 12 * s);
    pixelLine(g, x, armY, handX, handY, col, limb);
    const gunLen = Math.round((26 - 60 * p.recoil) * s);
    const tipX = x + Math.round(ca * gunLen * s);
    const tipY = armY + Math.round(sa * gunLen * s);
    pixelLine(g, handX, handY, tipX, tipY, MIX.inkMuted, Math.max(2, Math.round(3 * s)));
    pixelRect(g, tipX - 1, tipY - 1, 2, 2, VGA.silver);

    if (p.recoil > 0.055) {
      const power = Math.min(1, p.recoil / 0.1);
      const arm = Math.max(2, Math.round((3 + 5 * power) * Math.max(0.7, s)));
      const flash = Math.max(1, Math.round(2 * s));
      pixelRect(g, tipX - arm, tipY - Math.floor(flash / 2), arm * 2 + 1, flash, VGA.yellow);
      pixelRect(g, tipX - Math.floor(flash / 2), tipY - arm, flash, arm * 2 + 1, VGA.yellow);
      pixelRect(g, tipX - 1, tipY - 1, 2, 2, VGA.white);
      const d = Math.max(1, Math.round(arm * 0.6));
      pixelRect(g, tipX + d, tipY + d, 2, 2, VGA.olive);
      pixelRect(g, tipX - d - 2, tipY + d, 2, 2, VGA.olive);
      pixelRect(g, tipX + d, tipY - d - 2, 2, 2, VGA.olive);
      pixelRect(g, tipX - d - 2, tipY - d - 2, 2, 2, VGA.olive);
      for (let step = 10; step <= 58; step += 12) {
        const tx = Math.round(tipX + ca * step * s);
        const ty = Math.round(tipY + sa * step * s);
        const size = Math.max(1, Math.round(2 * s));
        pixelRect(g, tx, ty, size, size, step % 24 === 10 ? VGA.white : VGA.yellow);
      }
    }

    /* Head-top HP well: dark track, segmented seat fill. */
    const bw = Math.max(18, Math.round(30 * s));
    const bh = Math.max(2, Math.round(3 * s));
    const bx = x - Math.floor(bw / 2);
    const by = y - Math.round(70 * s);
    pixelRect(g, bx - 1, by - 1, bw + 2, bh + 2, VGA.black);
    pixelRect(g, bx - 1, by - 1, bw + 2, 1, MIX.inkMuted);
    pixelRect(g, bx - 1, by + bh, bw + 2, 1, VGA.silver);
    const segs = 8;
    const segW = Math.max(1, Math.floor((bw - (segs - 1)) / segs));
    const ratio = clamp(p.hp / (seat === 0 ? Math.max(1, st.playerHp) : 100), 0, 1);
    for (let i = 0; i < segs; i += 1) {
      const on = ratio * segs > i + 0.001;
      pixelRect(g, bx + i * (segW + 1), by, segW, bh, on ? (ratio <= 0.25 ? VGA.red : skin.base) : MIX.deepGray);
    }

    if (frozen) {
      const wx = x;
      const wy = y - Math.round(84 * s);
      pixelRect(g, wx - 3, wy, 6, 2, VGA.yellow);
      pixelRect(g, wx - 2, wy + 2, 4, 2, VGA.yellow);
      pixelRect(g, wx - 1, wy + 4, 2, 2, VGA.yellow);
      pixelRect(g, wx - 2, wy + 6, 4, 2, VGA.yellow);
    }
  }

  private drawBullet(g: Phaser.GameObjects.Graphics, bullet: Bullet): void {
    const s = this.projection.s;
    const skin = SEAT[bullet.o];
    const cell = Math.max(1, Math.round(2 * Math.max(0.6, s)));
    for (let i = 3; i >= 1; i -= 1) {
      const tx = Math.round(this.sx(bullet.x - bullet.vx * 0.012 * i));
      const ty = Math.round(this.sy(bullet.y - bullet.vy * 0.012 * i));
      pixelRect(g, tx - Math.floor(cell / 2), ty - Math.floor(cell / 2), cell, cell, i === 1 ? skin.base : skin.deep);
    }
    const x = Math.round(this.sx(bullet.x));
    const y = Math.round(this.sy(bullet.y));
    pixelRect(g, x - 1, y - 1, 2 + cell, 2 + cell, VGA.yellow);
    pixelRect(g, x, y, cell, cell, VGA.white);
  }

  private drawAim(g: Phaser.GameObjects.Graphics): void {
    if (this.pointerAim === null) return;
    const me = this.session.state.players[0];
    const s = this.projection.s;
    const startX = Math.round(this.sx(me.x));
    const startY = Math.round(this.sy(me.y - 36));
    const dx = Math.cos(this.pointerAim);
    const dy = -Math.sin(this.pointerAim);
    const thick = Math.max(1, Math.round(1.4 * s));
    for (let d = 32; d < 110; d += 12) {
      pixelLine(
        g,
        startX + dx * d * s,
        startY + dy * d * s,
        startX + dx * (d + 7) * s,
        startY + dy * (d + 7) * s,
        MIX.silverLight,
        thick,
      );
    }
    const rx = Math.round(startX + dx * 112 * s);
    const ry = Math.round(startY + dy * 112 * s);
    const r = Math.max(3, Math.round(5 * s));
    pixelRect(g, rx - r, ry - 1, r, 2, VGA.yellow);
    pixelRect(g, rx + 1, ry - 1, r, 2, VGA.yellow);
    pixelRect(g, rx - 1, ry - r, 2, r, VGA.yellow);
    pixelRect(g, rx - 1, ry + 1, 2, r, VGA.yellow);
    pixelRect(g, rx - 1, ry - 1, 2, 2, VGA.white);
  }

  private drawOffscreen(g: Phaser.GameObjects.Graphics): void {
    const arena = this.arenaBox;
    const foe = this.session.state.players[1];
    if (foe.dead) return;
    const foeX = Math.round(this.sx(foe.x));
    if (foeX >= arena.x && foeX <= arena.x + arena.w) return;
    const s = this.projection.s;
    const edgeX = foeX < arena.x ? arena.x + 20 : arena.x + arena.w - 20;
    const edgeY = Math.round(clamp(this.sy(foe.y - 36), arena.y + 18, arena.y + arena.h - 18));
    const dir = foeX < arena.x ? -1 : 1;
    bevelRect(g, edgeX - 9, edgeY - 9, 18, 18, {
      fill: ART.title,
      light: ART.chromeLight,
      dark: VGA.black,
      thickness: 1,
    });
    const step = Math.max(2, Math.round(2 * Math.max(0.7, s)));
    pixelRect(g, edgeX - dir * 6, edgeY - step, step, step * 2, SEAT[1].base);
    pixelRect(g, edgeX - dir * 2, edgeY - step * 2, step, step * 4, SEAT[1].base);
    pixelRect(g, edgeX + dir * 2, edgeY - step * 3, step, step * 6, SEAT[1].base);
  }

  private drawEffects(): void {
    const g = this.fxG;
    if (!g) return;
    const s = this.projection.s;
    g.clear();

    for (const p of this.parts) {
      const progress = p.t / p.life;
      const fade = Math.max(0, 1 - progress);
      const x = Math.round(this.sx(p.x));
      const y = Math.round(this.sy(p.y));
      if (p.kind === "spark") {
        const arm = Math.max(1, Math.round(p.size * (1 - progress * 0.5) * Math.max(0.6, s)));
        pixelRect(g, x - arm, y, arm * 2 + 1, Math.max(1, Math.round(arm / 2)), p.color);
        pixelRect(g, x, y - arm, Math.max(1, Math.round(arm / 2)), arm * 2 + 1, p.color);
        if (progress < 0.4) pixelRect(g, x - 1, y - 1, 2, 2, VGA.white);
      } else if (p.kind === "dust") {
        if (fade > 0.2) {
          const size = Math.max(1, Math.round(p.size * (1 - progress * 0.5)));
          pixelRect(g, x - 1, y - 1, size, size, p.color);
        }
      } else if (p.kind === "ring") {
        const radius = Math.max(2, Math.round((4 + 14 * progress) * s));
        pixelEllipseOutline(g, x, y, radius, radius, p.color, Math.max(1, Math.round(2 * s)));
      } else {
        const size = Math.max(1, Math.round(p.size * (1 - progress * 0.5)));
        pixelRect(g, x, y, size, size, p.color);
      }
    }

    /* Hit flash: stepped scanlines inside the arena well. */
    if (this.flashT > 0) {
      const arena = this.arenaBox;
      const step = this.flashT > 0.18 ? 6 : 10;
      const color = this.flashT > 0.12 ? ART.flash : ART.flashDeep;
      for (let yy = arena.y + 2; yy < arena.y + arena.h - 2; yy += step) {
        pixelRect(g, arena.x + 2, yy, arena.w - 4, 2, color);
      }
    }

    /* Toast: raised silver box with a hard shadow. */
    if (this.toast && this.toast.until > this.clockMs) {
      const box = this.toastBoxFor(this.toast.text);
      hardShadow(g, box.x, box.y, box.w, box.h, 2);
      bevelRect(g, box.x, box.y, box.w, box.h, {
        fill: ART.chrome,
        light: ART.chromeLight,
        dark: ART.chromeDark,
        thickness: 2,
      });
    }
  }

  private toastBoxFor(text: string): Box {
    const arena = this.arenaBox;
    const w = Math.min(Math.max(120, arena.w - 8), text.length * 8 + 24);
    return { x: Math.round(arena.x + (arena.w - w) / 2), y: arena.y + 8, w, h: 22 };
  }

  private drawTexts(): void {
    const st = this.session.state;
    const s = this.projection.s;
    const arena = this.arenaBox;
    const centerX = Math.round(arena.x + arena.w / 2);
    const centerY = Math.round(arena.y + arena.h * 0.42);

    let banner = "";
    let sub = "";
    if (!this.started) {
      banner = "STICKMAN SHOOTER";
      sub = "Tekan Enter atau Mulai untuk duel";
    } else if (st.phase === "countdown") {
      banner = String(Math.max(1, Math.ceil(st.t / 0.8)));
      sub = "Mengundi giliran awal...";
    } else if (st.phase === "play") {
      if (st.initT > 0) sub = `${this.seatName(st.first)} jalan duluan!`;
    } else if (st.phase === "roundEnd") {
      banner = st.players.some((p) => p.dead) ? "K.O.!" : "SERI";
      sub = "Ronde berikutnya...";
    } else if (st.phase === "matchEnd") {
      banner = st.matchWinner === 0 ? "KAMU MENANG" : "KAMU KALAH";
      sub = `Skor ${st.score[0]} - ${st.score[1]}`;
    }

    const bannerSize = s >= 1.2 ? 32 : s >= 0.8 ? 24 : s >= 0.45 ? 16 : 12;
    this.bannerText
      ?.setText(banner)
      .setAlpha(banner ? 1 : 0)
      .setFontSize(bannerSize)
      .setPosition(centerX, centerY);
    this.subText
      ?.setText(sub)
      .setAlpha(sub ? 1 : 0)
      .setPosition(centerX, centerY + 26);

    for (const seat of [0, 1] as const) {
      const p = st.players[seat];
      const node = this.nameTexts[seat];
      node
        ?.setText(seat === 0 ? "KAMU" : "BOT")
        .setColor(hex(SEAT[seat].base))
        .setPosition(Math.round(this.sx(p.x)), Math.round(this.sy(p.y) - 76 * s))
        .setAlpha(p.dead ? 0.4 : 1);
    }

    for (let i = 0; i < this.floatTexts.length; i += 1) {
      const node = this.floatTexts[i];
      const state = this.floats[i];
      if (!node) continue;
      if (!state) {
        node.setAlpha(0);
        continue;
      }
      node
        .setText(state.text)
        .setColor(state.color)
        .setPosition(Math.round(this.sx(state.x)), Math.round(this.sy(state.y)))
        .setAlpha(Math.max(0, 1 - state.t / state.life));
    }

    if (this.toastText) {
      const left = this.toast ? this.toast.until - this.clockMs : 0;
      if (!this.toast || left <= 0) {
        this.toastText.setAlpha(0);
      } else {
        const box = this.toastBoxFor(this.toast.text);
        this.toastText
          .setText(this.toast.text)
          .setAlpha(Math.min(1, left / 200))
          .setPosition(box.x + Math.round(box.w / 2), box.y + Math.round(box.h / 2));
      }
    }
  }

  /* ---------------------------------- HUD ---------------------------------- */

  private seatName(seat: 0 | 1): string {
    return seat === 0 ? "Kamu" : "Bot";
  }

  private hintText(): string {
    const st = this.session.state;
    if (st.phase === "countdown") return "Bersiap: giliran awal sedang diundi.";
    if (st.phase === "matchEnd") return st.matchWinner === 0 ? "Menang! Lanjut level berikutnya atau ulangi." : "Kalah. Coba lacak peti dan tembak dari jarak aman.";
    if (st.players[0].hp <= 25) return "HP rendah: pakai peti sebagai tameng dan hindari tembakan.";
    if (st.bullets.some((b) => b.o === 1)) return "Peluru lawan masuk: lompat ke samping peti.";
    return "Jaga jarak, lompati peti, dan tembak saat garis tembak bersih.";
  }

  private statusText(): string {
    if (!this.started) return "Siap";
    if (this.shell.isPaused()) return "Jeda";
    const st = this.session.state;
    switch (st.phase) {
      case "countdown":
        return "Bersiap";
      case "play":
        return st.initT > 0 ? "Giliran awal" : "Bermain";
      case "roundEnd":
        return "Ronde selesai";
      case "matchEnd":
        return st.matchWinner === 0 ? "Menang" : "Kalah";
      default:
        return "Siap";
    }
  }

  private updateHud(): void {
    const st = this.session.state;
    const me = st.players[0];
    const foe = st.players[1];
    this.shell.setChip("level", this.session.endless ? `E${this.session.levelIndex - CAMPAIGN_LEVELS}` : `${this.session.levelIndex}/${CAMPAIGN_LEVELS}`);
    this.shell.setChip("score", `${st.score[0]} : ${st.score[1]}`);
    this.shell.setChip("timer", String(Math.max(0, Math.ceil(st.roundT))));
    this.shell.setChip("round", `R${Math.max(1, st.round)}`);
    this.shell.setChip("wins", `${st.wins[0]}-${st.wins[1]}`);
    this.shell.setChip("hp", `${Math.max(0, Math.ceil(me.hp))}/${Math.max(0, Math.ceil(foe.hp))}`);
    this.shell.setChip("best", String(this.session.bestScore));
    this.shell.setChip("status", this.statusText());

    const values = [
      String(Math.max(0, Math.ceil(me.hp))),
      String(Math.max(0, Math.ceil(foe.hp))),
      String(Math.max(0, Math.ceil(st.roundT))),
      "\u221e",
    ];
    for (let index = 0; index < values.length; index += 1) {
      this.hudValues[index]?.setText(values[index] ?? "");
    }
    this.statusLine?.setText(truncate(`${this.statusText()} \u00b7 ${this.session.level.name}`, this.statusMaxChars));
  }
}

function truncate(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, Math.max(1, max - 2))}..` : text;
}
