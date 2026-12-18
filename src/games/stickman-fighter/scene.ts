/*
 * Phaser view for Stickman Fighter. All rules, combat and bot AI live in
 * logic.ts/session.ts; this file draws the side-scrolling arena, stickman
 * fighters, projectiles and effects, and turns keyboard, pointer and
 * touch-pad input into P1 input.
 */
import Phaser from "phaser";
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
} from "../../engine/pixel";
import { h } from "../../app/dom";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import {
  FOCUS_COST,
  GROUND,
  HEROES,
  MOVES,
  STYLES,
  VH,
  VW,
  type Fighter,
  type InputState,
  type SimEvent,
  type SimState,
  clamp,
  diffAt,
  floorAt,
  mulberry,
} from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { FighterSession, type FighterResult } from "./session";

const HUD_INTERVAL_MS = 120;

const C = cartridge("stickman-fighter");

/** Scene-local prop colours; the cartridge covers the game's identity. */
const ART = {
  sky: VGA.navy,
  skyDeep: MIX.deepNavy,
  mountainFar: MIX.deepNavy,
  mountainMid: MIX.deepPurple,
  tower: MIX.deepGray,
  towerLight: VGA.yellow,
  moon: VGA.silver,
  moonCrater: VGA.gray,
  star: MIX.silverLight,
  ground: VGA.black,
  groundLip: MIX.deepPurple,
  groundDeep: MIX.deepGray,
  platform: C.surface,
  platformLight: VGA.gray,
  platformDark: VGA.black,
  p1: C.accent,
  p2: C.rival,
  dust: VGA.gray,
  spark: VGA.yellow,
} as const;

interface Projection {
  s: number;
  ox: number;
  oy: number;
}

interface Particle {
  kind: "spark" | "ring" | "dust" | "shard";
  x: number;
  y: number;
  vx: number;
  vy: number;
  t: number;
  life: number;
  color: number;
}

interface FloatTextState {
  text: string;
  x: number;
  y: number;
  t: number;
  life: number;
  color: string;
}

interface Scenery {
  far: number[];
  mid: number[];
  towers: Array<{ x: number; h: number }>;
}

export interface StickmanSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

export class StickmanFighterScene extends Phaser.Scene {
  readonly session: FighterSession;

  private readonly shell: GameShell;
  private readonly hooks: StickmanSceneHooks;

  private bgG: Phaser.GameObjects.Graphics | null = null;
  private worldG: Phaser.GameObjects.Graphics | null = null;
  private fxG: Phaser.GameObjects.Graphics | null = null;
  private bannerText: Phaser.GameObjects.Text | null = null;
  private subText: Phaser.GameObjects.Text | null = null;
  private hintText: Phaser.GameObjects.Text | null = null;
  private toastText: Phaser.GameObjects.Text | null = null;
  private nameTexts: Phaser.GameObjects.Text[] = [];
  private floatTexts: Phaser.GameObjects.Text[] = [];

  private projection: Projection = { s: 1, ox: 0, oy: 0 };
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

  private readonly keys = new Set<string>();
  private attackHeld = false;
  private blockHeld = false;
  private pending = { jump: false, special: false, spare: false, finish: false };

  constructor(shell: GameShell, hooks: StickmanSceneHooks) {
    super("stickman-fighter");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new FighterSession({
      onMatchEnd: (result) => this.showResult(result),
      onHud: () => this.updateHud(),
      onBout: () => this.resetView(),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(0x0b1026);
    this.bgG = this.add.graphics();
    this.worldG = this.add.graphics();
    this.fxG = this.add.graphics();

    this.bannerText = this.add
      .text(0, 0, "", pixelTextStyle(32, hex(VGA.white), { family: "display" }))
      .setOrigin(0.5, 0.5)
      .setAlpha(0);
    this.subText = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(MIX.silverLight)))
      .setOrigin(0.5, 0.5)
      .setAlpha(0);
    this.toastText = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(VGA.black), { bold: true }))
      .setOrigin(0.5, 0)
      .setAlpha(0);
    this.hintText = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(MIX.silverLight)))
      .setOrigin(0, 1)
      .setAlpha(0.9);
    for (let i = 0; i < 2; i += 1) {
      this.nameTexts.push(
        this.add.text(0, 0, "", pixelTextStyle(12, hex(VGA.white), { bold: true })).setOrigin(0.5, 1),
      );
    }
    for (let i = 0; i < 12; i += 1) {
      this.floatTexts.push(
        this.add
          .text(0, 0, "", pixelTextStyle(14, hex(VGA.white), { family: "display" }))
          .setOrigin(0.5, 1)
          .setAlpha(0),
      );
    }

    this.padVisible = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
    this.shell.setPadsVisible(this.padVisible);
    this.layout();
    this.resetView();
    this.bindInput();
    this.updateHud();
    // The shared GAME.EXE menu already picked the fighter and started the
    // match; only fall back to the in-game select when nothing started it.
    if (this.session.state.phase === "menu") this.openMenu();

    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.input.off("pointerdown", this.handlePointerDown, this);
      this.input.off("pointerup", this.handlePointerUp, this);
      this.input.off("pointerupoutside", this.handlePointerUp, this);
      this.input.keyboard?.off("keydown", this.handleKeyDown, this);
      this.input.keyboard?.off("keyup", this.handleKeyUp, this);
      window.removeEventListener("blur", this.handleBlur);
    });
  }

  update(_time: number, delta: number): void {
    this.clockMs += delta;
    const dt = Math.min(0.1, delta / 1000);
    // The hero menu is the only way to start a level: re-show it if the shell
    // closed it (Escape) instead of leaving the match stuck in the menu phase.
    if (this.session.state.phase === "menu" && !this.shell.isPaused() && !this.shell.isDialogOpen()) {
      this.renderMenuDialog();
    }
    const frozen = this.shell.isPaused() || this.shell.isDialogOpen();
    if (!frozen) {
      const input = this.playerInput();
      this.session.advance(dt, input);
      for (const event of this.session.takeEvents()) this.handleEvent(event);
    } else {
      this.session.takeEvents();
      this.pending.jump = false;
      this.pending.special = false;
      this.pending.spare = false;
      this.pending.finish = false;
      // Drop pad presses accumulated while paused/dialog-blocked so they do
      // not fire a stale jump or special on resume.
      for (const control of ["left", "right", "up", "down", "attack", "block", "special", "jump", "hint", "spare", "finish"]) {
        this.shell.consumePress(0, control);
      }
    }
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

  setPaused(_paused: boolean): void {
    /* The shell overlay freezes the sim through shell.isPaused(); keeping the
       Phaser scene alive lets P/Esc still toggle the pause. */
  }

  restartLevel(): void {
    this.closeDialogs();
    this.session.restart();
    this.resetView();
  }

  /** Pause menu: wipes progress and starts the campaign over at level 1. */
  newGame(): void {
    this.closeDialogs();
    this.session.newGame();
    this.resetView();
  }

  nextLevel(): void {
    this.closeDialogs();
    this.session.next();
    this.resetView();
  }

  previousLevel(): void {
    this.closeDialogs();
    this.session.previous();
    this.resetView();
  }

  loadLevel(index: number): void {
    this.closeDialogs();
    if (this.session.cheatGoTo(index)) this.resetView();
  }

  /** Level block for the shared cheat menu. */
  cheatLevels(): CheatLevelNav {
    const session = this.session;
    return {
      level: session.levelIndex,
      hint: `Levels 1-${CAMPAIGN_LEVELS} campaign, 101+ endless. Jumps are practice runs.`,
      select: (level) => this.loadLevel(level),
      next: () => this.loadLevel(session.levelIndex + 1),
      prev: () => this.loadLevel(session.levelIndex - 1),
    };
  }

  /** Opens the pre-match hero select for the current level. */
  openHeroMenu(): void {
    this.openMenu();
  }

  toggleHint(): void {
    this.session.toggleHint();
    this.updateHud();
  }

  private resetView(): void {
    this.parts = [];
    this.floats = [];
    this.shake = 0;
    this.flashT = 0;
    this.sceneryKey = "";
    this.camX = this.cameraTarget();
    this.updateHud();
  }

  private cameraTarget(): number {
    const S = this.session.state;
    const mid = (S.f[0].x + S.f[1].x) / 2 - VW / 2;
    // Keep the player between 40% and 60% of the view when the duel spreads
    // out; the off-screen arrow points at the opponent.
    const biased = clamp(mid, S.f[0].x - VW * 0.6, S.f[0].x - VW * 0.4);
    return clamp(biased, 0, Math.max(0, S.worldW - VW));
  }

  /* -------------------------------- input -------------------------------- */

  private bindInput(): void {
    this.input.on("pointerdown", this.handlePointerDown, this);
    this.input.on("pointerup", this.handlePointerUp, this);
    this.input.on("pointerupoutside", this.handlePointerUp, this);
    this.input.mouse?.disableContextMenu();
    this.input.keyboard?.on("keydown", this.handleKeyDown, this);
    this.input.keyboard?.on("keyup", this.handleKeyUp, this);
    window.addEventListener("blur", this.handleBlur);
  }

  private readonly handleBlur = (): void => {
    this.keys.clear();
    this.attackHeld = false;
    this.blockHeld = false;
  };

  private readonly handlePointerDown = (pointer: Phaser.Input.Pointer): void => {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    if (pointer.rightButtonDown()) this.blockHeld = true;
    else this.attackHeld = true;
  };

  private readonly handlePointerUp = (): void => {
    this.attackHeld = false;
    this.blockHeld = false;
  };

  private readonly handleKeyDown = (event: KeyboardEvent): void => {
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const code = event.code;
    this.keys.add(code);
    if (event.repeat) return;
    if (code === "KeyH") {
      event.preventDefault();
      this.toggleHelp();
      return;
    }
    if (code === "KeyC") {
      event.preventDefault();
      this.toggleCheats();
      return;
    }
    if (code === "Enter") {
      const phase = this.session.state.phase;
      const blocked =
        this.shell.isDialogOpen("help") || this.shell.isDialogOpen("cheats") || this.shell.isDialogOpen("levels");
      if (!blocked && phase === "menu") {
        event.preventDefault();
        this.beginMatch();
        return;
      }
      if (!blocked && phase === "matchend") {
        event.preventDefault();
        if (this.session.state.matchWinner === 0) this.nextLevel();
        else this.restartLevel();
        return;
      }
    }
    if (this.shell.isDialogOpen() || this.shell.isPaused()) return;
    switch (code) {
      case "KeyI":
        event.preventDefault();
        this.toggleHint();
        break;
      case "KeyR":
        event.preventDefault();
        this.restartLevel();
        break;
      case "KeyB":
        event.preventDefault();
        this.togglePad();
        break;
      case "Space":
      case "ArrowUp":
      case "KeyW":
        event.preventDefault();
        this.pending.jump = true;
        break;
      case "KeyL":
      case "KeyE":
        event.preventDefault();
        this.pending.special = true;
        break;
      case "KeyG":
        event.preventDefault();
        this.pending.spare = true;
        break;
      case "KeyF":
        event.preventDefault();
        this.pending.finish = true;
        break;
      default:
        break;
    }
  };

  private readonly handleKeyUp = (event: KeyboardEvent): void => {
    this.keys.delete(event.code);
  };

  private playerInput(): InputState {
    const held = (code: string): boolean => this.keys.has(code);
    const jump = this.pending.jump || this.shell.consumePress(0, "jump") || this.shell.consumePress(0, "up");
    const special = this.pending.special || this.shell.consumePress(0, "special");
    const spare = this.pending.spare || this.shell.consumePress(0, "spare");
    const finish = this.pending.finish || this.shell.consumePress(0, "finish");
    this.pending.jump = false;
    this.pending.special = false;
    this.pending.spare = false;
    this.pending.finish = false;
    return {
      l: held("KeyA") || held("ArrowLeft") || this.shell.isControlDown(0, "left"),
      r: held("KeyD") || held("ArrowRight") || this.shell.isControlDown(0, "right"),
      j: jump,
      a:
        held("KeyJ") ||
        held("KeyZ") ||
        this.attackHeld ||
        this.shell.isControlDown(0, "attack"),
      b:
        held("KeyK") ||
        held("KeyX") ||
        held("ShiftLeft") ||
        held("ShiftRight") ||
        this.blockHeld ||
        this.shell.isControlDown(0, "block"),
      s: special,
      spare,
      finish,
    };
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
    for (const name of ["menu", "help", "cheats", "levels", "result"]) this.shell.hideDialog(name);
  }

  private openMenu(): void {
    this.closeDialogs();
    this.session.openMenu();
    this.resetView();
    this.renderMenuDialog();
  }

  private renderMenuDialog(): void {
    const session = this.session;
    const level = session.level;
    const jalanan = session.mode === "jalanan";
    const modeButtons = (["campaign", "jalanan"] as const).map((mode) => {
      const button = h(
        "button",
        { class: `shell-button${session.mode === mode ? " primary" : ""}`, type: "button" },
        mode === "campaign" ? "Campaign" : "Jalanan",
      );
      button.addEventListener("click", () => {
        session.setMode(mode);
        this.resetView();
        this.renderMenuDialog();
      });
      return button;
    });
    const heroButtons = HEROES.map((hero, index) => {
      const button = h(
        "button",
        {
          class: `shell-button${index === session.hero ? " primary" : ""}`,
          type: "button",
          style: `border-color:${hero.color}`,
        },
        `${hero.name} \u00b7 ${hero.sp}`,
      );
      button.addEventListener("click", () => {
        session.setHero(index);
        this.resetView();
        this.renderMenuDialog();
      });
      return button;
    });
    const styleButtons = STYLES.map((style) => {
      const button = h(
        "button",
        { class: `shell-button${session.style === style.id ? " primary" : ""}`, type: "button" },
        style.name,
      );
      button.addEventListener("click", () => {
        session.setStyle(style.id);
        this.resetView();
        this.renderMenuDialog();
      });
      return button;
    });
    const info = jalanan
      ? [
          `Jalanan \u00b7 ${session.jalananLabel} \u00b7 ${level.name}`,
          `Lawan: ${level.enemy.name} (${level.enemy.hero}) \u00b7 ${level.rules.wins} ronde \u00b7 ${level.rules.time}s`,
          "HP terbawa antar pertarungan, +35 HP tiap wilayah. Setelah K.O.: G sadarkan / F kalahkan.",
        ]
      : [
          `Level ${session.levelIndex}${session.endless ? " (endless)" : `/${CAMPAIGN_LEVELS}`} \u00b7 ${level.name}`,
          `Lawan: ${level.enemy.name} (${level.enemy.hero}) \u00b7 ${level.rules.wins} ronde \u00b7 ${level.rules.time}s`,
          "Arena baru tiap ronde; siapa dapat serangan pertama diundi.",
        ];
    this.shell.showDialog("menu", {
      title: "Pilih jagoan & aliran",
      wide: true,
      body: h(
        "div",
        {},
        h("p", {
          class: "shell-cheat-note",
          text: "Gerak + tahan SERANG (combo otomatis) + jurus. Serangan menguras stamina; fokus mengisi jurus. Pijakan bisa ditembus dari bawah.",
        }),
        h("p", { class: "shell-cheat-note", text: "Mode:" }),
        h("div", { class: "shell-cheats", "data-row": "mode" }, ...modeButtons),
        h("p", { class: "shell-cheat-note", text: "Jagoan:" }),
        h("div", { class: "shell-cheats", "data-row": "heroes" }, ...heroButtons),
        h("p", { class: "shell-cheat-note", text: "Aliran:" }),
        h("div", { class: "shell-cheats", "data-row": "styles" }, ...styleButtons),
        ...info.map((line) => h("p", { class: "shell-cheat-note", text: line })),
        h("p", {
          class: "shell-cheat-note",
          text: `Rekor menang: ${session.bestScore} \u00b7 Level terbaik: ${session.bestLevel} \u00b7 Rekor Jalanan: ${session.gauntletBest}`,
        }),
      ),
      actions: [{ label: jalanan ? "Mulai jalanan" : "Mulai duel", variant: "primary", onClick: () => this.beginMatch() }],
    });
  }

  /** Starts the loaded level or Jalanan bout (in-game select or shared menu). */
  beginMatch(): void {
    this.shell.hideDialog("menu");
    this.session.start();
    this.resetView();
    const S = this.session.state;
    this.toastMsg(`Ronde ${S.round}: ${S.names[S.first]} dapat serangan pertama!`);
  }

  private showResult(result: FighterResult): void {
    this.updateHud();
    const won = result.won;
    const actions: DialogAction[] = [{ label: "Main lagi", onClick: () => this.restartLevel() }];
    if (!result.jalanan) {
      if (won) {
        actions.push({
          label: result.level >= CAMPAIGN_LEVELS ? "Mulai endless" : "Level berikutnya",
          variant: "primary",
          onClick: () => this.nextLevel(),
        });
      } else {
        actions.push({ label: "Coba lagi", variant: "primary", onClick: () => this.restartLevel() });
      }
    } else if (!won) {
      actions.push({ label: "Coba lagi", variant: "primary", onClick: () => this.restartLevel() });
    }
    actions.push({ label: "Ganti jagoan", onClick: () => this.openMenu() });

    const lines: string[] = [];
    if (result.jalanan) {
      lines.push(`Jalanan \u00b7 ${result.name} \u00b7 bout ${result.level}`);
      lines.push(won ? "Semua wilayah bebas! Warga menghormatimu." : "Kamu tumbang di jalanan... coba lagi.");
      if (result.cheated) lines.push("Rekor tidak dicatat (cheat aktif).");
      else if (result.newBest) lines.push(`Rekor Jalanan baru: ${result.bestScore}!`);
      else lines.push(`Rekor Jalanan: ${result.bestScore}`);
      lines.push(`Skor: ${result.score} \u00b7 Reputasi: ${result.reputation}`);
    } else {
      lines.push(`Level ${result.level}${result.endless ? "" : `/${CAMPAIGN_LEVELS}`} \u00b7 ${result.name}`);
      lines.push(won ? "Juara! Lawan tumbang." : "Kalah... coba strategi lain!");
      if (result.cheated) lines.push("Rekor tidak dicatat (cheat aktif).");
      else if (result.newBest) lines.push(`Rekor baru: ${result.bestScore} kemenangan!`);
      else lines.push(`Rekor: ${result.bestScore} kemenangan`);
      if (result.campaignComplete) lines.push("Campaign selesai! Mode endless 101+ terbuka.");
      lines.push(`Reputasi akhir: ${result.reputation}`);
    }

    const stats = h(
      "div",
      { class: "shell-stats" },
      h("div", { class: "shell-stat" }, h("b", { text: result.jalanan ? "Bout" : "Ronde" }), h("span", { text: `${result.rounds[0]}-${result.rounds[1]}` })),
      h("div", { class: "shell-stat" }, h("b", { text: result.jalanan ? "Skor" : "Best" }), h("span", { text: result.jalanan ? String(result.score) : String(result.bestScore) })),
      h("div", { class: "shell-stat" }, h("b", { text: result.jalanan ? "Rep" : "Level" }), h("span", { text: result.jalanan ? String(result.reputation) : String(result.level) })),
    );

    this.shell.showDialog("result", {
      title: won ? "Menang!" : "Kalah",
      wide: true,
      body: h("div", {}, ...lines.map((line) => h("p", { text: line })), stats),
      actions,
    });
  }

  /* -------------------------------- layout -------------------------------- */

  private layout(): void {
    const { width, height } = this.scale;
    const margin = 6;
    const padReserve = this.padVisible ? Math.min(170, height * 0.3) : 0;
    const availW = Math.max(120, width - margin * 2);
    const availH = Math.max(140, height - margin * 2 - padReserve);
    const s = clamp(Math.min(availW / VW, availH / VH), 0.1, 3);
    this.projection = {
      s,
      ox: (width - VW * s) / 2,
      oy: margin + (availH - VH * s) / 2,
    };
    this.camX = clamp(this.camX, 0, Math.max(0, this.session.state.worldW - VW));
  }

  private sx(x: number): number {
    return this.projection.ox + (x - this.camX) * this.projection.s + this.shx;
  }

  private sy(y: number): number {
    return this.projection.oy + y * this.projection.s + this.shy;
  }

  /* -------------------------------- camera -------------------------------- */

  private updateCamera(dt: number): void {
    const target = this.cameraTarget();
    if (Math.abs(this.camX - target) > 420) this.camX = target;
    else this.camX += (target - this.camX) * (1 - Math.exp(-dt * 6));
    this.shake *= Math.exp(-dt * 7);
    if (this.shake < 0.05) this.shake = 0;
    this.shx = Math.sin(this.clockMs * 0.12) * this.shake;
    this.shy = Math.cos(this.clockMs * 0.15) * this.shake * 0.6;
    this.flashT = Math.max(0, this.flashT - dt);
  }

  /* -------------------------------- effects -------------------------------- */

  private handleEvent(event: SimEvent): void {
    if (event.k === "hit") {
      this.spark(event.x, event.y, ART.spark);
      if (event.d) this.floatText(event.x, event.y - 8, `-${event.d}`, hex(VGA.red));
      this.shake = Math.min(10, this.shake + 4);
    } else if (event.k === "block") {
      this.spark(event.x, event.y, VGA.cyan);
      this.floatText(event.x, event.y - 8, "TANGKIS", hex(VGA.cyan));
      this.shake = Math.min(6, this.shake + 2);
    } else if (event.k === "land" || event.k === "dust") {
      this.dust(event.x, event.y);
    } else if (event.k === "trail") {
      this.parts.push({ kind: "ring", x: event.x, y: event.y, vx: 0, vy: 0, t: 0, life: 0.3, color: ART.p1 });
    } else if (event.k === "freeze") {
      this.shards(event.x, event.y);
      this.floatText(event.x, event.y - 16, "BEKU!", hex(VGA.cyan));
    } else if (event.k === "sp") {
      this.parts.push({ kind: "ring", x: event.x, y: event.y, vx: 0, vy: 0, t: 0, life: 0.35, color: ART.spark });
    } else if (event.k === "ko") {
      this.shake = 16;
      this.flashT = 0.4;
      this.spark(event.x, event.y, VGA.white);
      this.floatText(event.x, event.y - 20, "K.O.!", hex(ART.spark));
    }
  }

  private spark(x: number, y: number, color: number): void {
    this.parts.push({ kind: "spark", x, y, vx: 0, vy: 0, t: 0, life: 0.32, color });
  }

  private dust(x: number, y: number): void {
    for (let i = 0; i < 4; i += 1) {
      this.parts.push({
        kind: "dust",
        x: x + (Math.random() * 16 - 8),
        y: y - 2,
        vx: Math.random() * 40 - 20,
        vy: -20 - Math.random() * 25,
        t: 0,
        life: 0.4,
        color: ART.dust,
      });
    }
  }

  private shards(x: number, y: number): void {
    for (let i = 0; i < 6; i += 1) {
      this.parts.push({
        kind: "shard",
        x,
        y,
        vx: Math.random() * 160 - 80,
        vy: -60 - Math.random() * 90,
        t: 0,
        life: 0.5,
        color: VGA.cyan,
      });
    }
  }

  private floatText(x: number, y: number, text: string, color: string): void {
    this.floats.push({ text, x, y, t: 0, life: 0.75, color });
  }

  private stepEffects(dt: number): void {
    for (const p of this.parts) {
      p.t += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.kind === "shard") p.vy += 600 * dt;
    }
    this.parts = this.parts.filter((p) => p.t < p.life);
    if (this.parts.length > 220) this.parts.splice(0, this.parts.length - 220);
    for (const f of this.floats) {
      f.t += dt;
      f.y -= 46 * dt;
    }
    this.floats = this.floats.filter((f) => f.t < f.life);
  }

  private toastMsg(text: string, ms = 2400): void {
    this.toast = { text, until: this.clockMs + ms };
  }

  /* ------------------------------- rendering ------------------------------- */

  private render(): void {
    this.drawBackground();
    this.drawWorld();
    this.drawEffects();
    this.drawTexts();
  }

  private buildScenery(S: SimState): void {
    const key = `${S.seed}:${S.worldW}`;
    if (this.sceneryKey === key) return;
    this.sceneryKey = key;
    const r = mulberry((S.seed ^ 0x5f3759df) >>> 0);
    const wFar = Math.ceil(S.worldW * 0.2) + VW + 240;
    const wMid = Math.ceil(S.worldW * 0.5) + VW + 240;
    const far: number[] = [];
    for (let x = 0; x <= wFar; x += 90) far.push(GROUND - 50 - r() * 110);
    const mid: number[] = [];
    for (let x = 0; x <= wMid; x += 70) mid.push(GROUND - 16 - r() * 64);
    const towers: Array<{ x: number; h: number }> = [];
    for (let x = 60; x < wMid; x += 150) if (r() < 0.6) towers.push({ x, h: 26 + r() * 30 });
    this.scenery = { far, mid, towers };
  }

  private drawBackground(): void {
    const g = this.bgG;
    if (!g) return;
    const { width, height } = this.scale;
    const s = this.projection.s;
    g.clear();

    const oy = this.projection.oy;
    const groundScreen = Math.round(oy + GROUND * s);
    const horizon = Math.min(height, groundScreen);

    // Flat navy sky with a dithered step toward the horizon: no gradient.
    pixelRect(g, 0, 0, width, Math.max(0, horizon - 12), ART.sky);
    ditherFill(g, 0, Math.max(0, horizon - 12), width, 12, ART.sky, ART.skyDeep, DITHER.check50, 4);
    pixelRect(g, 0, horizon, width, Math.max(0, height - horizon), ART.skyDeep);

    // Stars: 2px crosses on a fixed grid, dimmed above the mountains.
    for (let i = 0; i < 14; i += 1) {
      const x = Math.round((((i * 137 + 61) % Math.max(1, width)) / 2)) * 2;
      const y = Math.round((((i * 83 + 29) % Math.max(1, Math.floor(horizon * 0.7))) / 2)) * 2;
      pixelRect(g, x, y, 2, 2, ART.star);
      if (i % 3 === 0) {
        pixelRect(g, x - 2, y, 6, 2, ART.star);
        pixelRect(g, x, y - 2, 2, 6, ART.star);
      }
    }

    // Pixel moon: flat disc, crater pixels, no glow.
    const moonX = Math.round(width * 0.82);
    const moonY = Math.max(24, Math.round(height * 0.14));
    const moonR = Math.max(10, Math.round(24 * s));
    pixelEllipse(g, moonX, moonY, moonR, moonR, ART.moon);
    pixelEllipse(
      g,
      moonX - Math.round(moonR * 0.35),
      moonY,
      Math.max(2, Math.round(moonR * 0.3)),
      Math.max(2, Math.round(moonR * 0.3)),
      ART.moonCrater,
    );
    pixelEllipse(
      g,
      moonX + Math.round(moonR * 0.4),
      moonY + Math.round(moonR * 0.35),
      Math.max(1, Math.round(moonR * 0.2)),
      Math.max(1, Math.round(moonR * 0.2)),
      ART.moonCrater,
    );
    pixelRect(g, moonX + Math.round(moonR * 0.1), moonY - Math.round(moonR * 0.5), 2, 2, ART.moonCrater);

    this.buildScenery(this.session.state);
    const sc = this.scenery;
    if (!sc) return;

    // Stepped pixel mountains: each sampled column snaps to an 8px step.
    const layer = (values: number[], parallax: number, step: number, color: number, rim: number): void => {
      const off = -this.camX * parallax * s;
      const n = values.length;
      const colW = 8;
      for (let x = -step; x <= width + step; x += colW) {
        const worldIndex = Math.round((x - off) / step);
        const value = values[((worldIndex % n) + n) % n] ?? GROUND;
        const top = Math.round((oy + value * s) / 8) * 8;
        if (top >= groundScreen) continue;
        pixelRect(g, x, top, colW, groundScreen - top, color);
        pixelRect(g, x, top, colW, 2, rim);
      }
    };

    layer(sc.far, 0.18, Math.max(8, 90 * s), ART.mountainFar, VGA.navy);
    layer(sc.mid, 0.45, Math.max(8, 70 * s), ART.mountainMid, VGA.navy);

    // Towers: stepped silhouettes with one lit window.
    for (const tower of sc.towers) {
      const x = Math.round(this.projection.ox + (tower.x - this.camX * 0.45) * s);
      if (x < -80 || x > width + 80 || groundScreen <= 8) continue;
      const hgt = Math.max(6, Math.round(tower.h * s));
      const levels = [Math.round(hgt * 0.45), Math.round(hgt * 0.7), hgt];
      let prev = 0;
      for (let i = 0; i < levels.length; i += 1) {
        const levelH = levels[i] ?? hgt;
        const w = 20 - i * 4;
        pixelRect(g, x - w / 2, groundScreen - levelH, w, Math.max(0, levelH - prev), ART.tower);
        prev = levelH;
      }
      pixelRect(g, x - 1, groundScreen - hgt - 6, 2, 6, ART.tower);
      pixelRect(g, x + 2, groundScreen - Math.round(hgt * 0.55), 2, 2, ART.towerLight);
    }
  }

  private drawWorld(): void {
    const g = this.worldG;
    if (!g) return;
    g.clear();
    const S = this.session.state;
    const s = this.projection.s;
    const width = this.scale.width;
    const bottom = this.scale.height;
    const groundY = Math.round(this.sy(GROUND));

    // Black ground platform with a bevelled lip and a dithered apron.
    pixelRect(g, 0, groundY, width, bottom - groundY, ART.ground);
    pixelRect(g, 0, groundY, width, 2, ART.groundLip);
    pixelRect(g, 0, groundY + 2, width, 1, MIX.deepPurple);
    ditherFill(g, 0, groundY + 3, width, Math.min(14, bottom - groundY - 3), ART.ground, ART.groundDeep, DITHER.check25, 4);

    // Ground seams every 90 world px.
    const gs = 90;
    const g0 = Math.floor(this.camX / gs) * gs;
    for (let wx = g0; wx < this.camX + VW + gs; wx += gs) {
      const x = Math.round(this.sx(wx));
      pixelRect(g, x, groundY + 4, 2, Math.max(0, Math.min(10, bottom - groundY - 6)), ART.groundDeep);
    }

    // Arena edge posts.
    for (const fx of [10, S.worldW - 14]) {
      const x = Math.round(this.sx(fx));
      const top = Math.round(this.sy(GROUND - 90));
      const pw = Math.max(4, Math.round(6 * s));
      bevelRect(g, x, top, pw, Math.max(0, groundY - top), {
        fill: ART.platform,
        light: ART.platformLight,
        dark: ART.platformDark,
        thickness: 2,
      });
      pixelRect(g, x + 1, top - 6, Math.max(2, pw - 2), 6, VGA.yellow);
    }

    for (const p of S.plats) {
      const x = Math.round(this.sx(p.x));
      const y = Math.round(this.sy(p.y));
      const w = Math.round(p.w * s);
      const ph = Math.max(6, Math.round(10 * s));
      bevelRect(g, x, y, w, ph, {
        fill: ART.platform,
        light: ART.platformLight,
        dark: ART.platformDark,
        thickness: 2,
      });
      pixelRect(g, x + 2, y + 2, Math.max(0, w - 4), 2, ART.platformLight);
    }

    this.drawFighter(g, S.f[1]);
    this.drawFighter(g, S.f[0]);

    for (const p of S.pr) {
      const px = Math.round(this.sx(p.x));
      const py = Math.round(this.sy(p.y));
      const sg = Math.sign(p.vx) || 1;
      const r = Math.max(3, Math.round(8 * s));
      if (p.kind === "blaze") {
        pixelEllipse(g, px - sg * r, py + 2, r, Math.max(2, r - 2), VGA.maroon);
        pixelEllipse(g, px, py, r, r, VGA.olive);
        pixelEllipse(g, px - sg, py - 1, Math.max(2, r - 2), Math.max(2, r - 2), VGA.yellow);
        pixelRect(g, px - 2, py - 2, 4, 4, VGA.white);
        pixelRect(g, px - sg * (r + 4), py - 2, 2, 2, VGA.yellow);
      } else {
        pixelEllipse(g, px, py, r, r, VGA.navy);
        pixelEllipse(g, px, py, Math.max(2, r - 2), Math.max(2, r - 2), VGA.cyan);
        pixelLine(g, px - r - 2, py, px + r + 2, py, VGA.white, 2);
        pixelLine(g, px, py - r - 2, px, py + r + 2, VGA.white, 2);
      }
    }
  }

  private drawFighter(g: Phaser.GameObjects.Graphics, f: Fighter): void {
    const S = this.session.state;
    const s = this.projection.s;
    const x = Math.round(this.sx(f.x));
    const y = Math.round(this.sy(f.y));
    const d = f.face;
    const side = f === S.f[0] ? 0 : 1;
    const base = side === 0 ? ART.p1 : ART.p2;
    const col = f.flash > 0 ? VGA.white : f.frz > 0 ? VGA.cyan : base;
    const fy = Math.round(this.sy(floorAt(S, f)));
    const hgt = Math.max(0, (fy - y) / s);
    const shadowR = Math.max(6, Math.round((14 - hgt * 0.05) * s));
    const limb = Math.max(1, Math.round(3 * s));
    const outline = Math.max(1, Math.round(2 * s));

    // Flat pixel shadow: no blur.
    pixelEllipse(g, x, fy + Math.round(7 * s), shadowR, Math.max(2, Math.round(4 * s)), VGA.black);

    if (f.ko) {
      const hx = x - d * Math.round(24 * s);
      const hy = y - Math.round(9 * s);
      const hr = Math.max(4, Math.round(8 * s));
      pixelEllipse(g, hx, hy, hr, hr, VGA.black);
      pixelEllipseOutline(g, hx, hy, hr, hr, col, outline);
      pixelLine(g, x - d * Math.round(16 * s), y - Math.round(8 * s), x + d * Math.round(10 * s), y - Math.round(8 * s), col, limb);
      pixelLine(g, x + d * Math.round(10 * s), y - Math.round(8 * s), x + d * Math.round(22 * s), y - Math.round(13 * s), col, limb);
      pixelLine(g, x + d * Math.round(10 * s), y - Math.round(8 * s), x + d * Math.round(20 * s), y - Math.round(4 * s), col, limb);
      pixelLine(g, x - d * Math.round(6 * s), y - Math.round(8 * s), x - d * Math.round(14 * s), y - Math.round(16 * s), col, limb);
      pixelLine(g, x - d * Math.round(2 * s), y - Math.round(8 * s), x - d * Math.round(6 * s), y - Math.round(2 * s), col, limb);
      const a = (this.clockMs / 1000) * 4;
      const starX = Math.round(hx + Math.cos(a) * 12 * s);
      const starY = Math.round(hy - 17 * s + Math.sin(a) * 4 * s);
      pixelRect(g, starX - 2, starY, 4, 2, VGA.yellow);
      pixelRect(g, starX, starY - 2, 2, 4, VGA.yellow);
      return;
    }

    const pin = S.pIn[side];
    const moving = !!(pin.l || pin.r) && !f.blk && f.onG;
    const bob = f.onG && !moving && !f.atk ? Math.round(Math.sin((this.clockMs / 1000) * 3 + side * 2) * 2 * s) : 0;
    const hy = y - Math.round(62 * s) + bob;
    const shoulderY = y - Math.round(54 * s) + bob;
    const armY = y - Math.round(46 * s) + bob;
    const hipY = y - Math.round(28 * s) + bob;
    const headR = Math.max(4, Math.round(8 * s));

    // Head: flat disc with a stepped outline and one eye pixel.
    pixelEllipse(g, x, hy, headR, headR, VGA.black);
    pixelEllipseOutline(g, x, hy, headR, headR, col, outline);
    pixelRect(g, x + d * Math.round(3 * s), hy - Math.round(s), 2, 2, col);
    pixelLine(g, x, shoulderY, x, hipY, col, limb);

    if (!f.onG) {
      pixelLine(g, x, hipY, x - Math.round(8 * s), hipY + Math.round(12 * s), col, limb);
      pixelLine(g, x - Math.round(8 * s), hipY + Math.round(12 * s), x - Math.round(s), hipY + Math.round(16 * s), col, limb);
      pixelLine(g, x, hipY, x + Math.round(9 * s), hipY + Math.round(11 * s), col, limb);
      pixelLine(g, x + Math.round(9 * s), hipY + Math.round(11 * s), x + Math.round(3 * s), hipY + Math.round(16 * s), col, limb);
    } else if (f.atk && f.atk.kind === "kick") {
      const m = MOVES.kick;
      const p = clamp((f.atk.t - m.wind) / m.act, 0, 1);
      const ext = Math.sin(p * Math.PI);
      pixelLine(g, x, hipY, x - Math.round(5 * s), hipY + Math.round(28 * s), col, limb);
      pixelLine(g, x, hipY, x + Math.round((10 + 24 * ext) * s), hipY + Math.round((-2 - 6 * ext) * s), col, limb);
    } else {
      const sw = moving ? Math.sin(f.walk * 12) * 7 : 0;
      pixelLine(g, x, hipY, x + Math.round((-7 + sw) * s), hipY + Math.round(28 * s), col, limb);
      pixelLine(g, x, hipY, x + Math.round((7 - sw) * s), hipY + Math.round(28 * s), col, limb);
    }

    if (f.blk) {
      pixelLine(g, x, armY, x + d * Math.round(10 * s), armY - Math.round(8 * s), col, limb);
      pixelLine(g, x, armY, x + d * Math.round(14 * s), armY + Math.round(3 * s), col, limb);
      pixelLine(g, x + d * Math.round(14 * s), armY + Math.round(3 * s), x + d * Math.round(16 * s), armY - Math.round(9 * s), col, limb);
      // Stepped shield arc instead of a smooth stroke.
      const cx = x + d * Math.round(19 * s);
      const cy = armY - Math.round(2 * s);
      const shieldR = Math.max(4, Math.round(15 * s));
      for (let dy = -shieldR; dy <= shieldR; dy += 2) {
        const span = Math.floor(shieldR * Math.sqrt(Math.max(0, 1 - (dy * dy) / (shieldR * shieldR))));
        pixelRect(g, cx + d * span, cy + dy, 2, 2, VGA.cyan);
        if (Math.abs(dy) % 6 === 0) pixelRect(g, cx + d * Math.max(0, span - 4), cy + dy, 2, 2, MIX.deepNavy);
      }
    } else if (f.atk && f.atk.kind === "punch") {
      const m = MOVES.punch;
      const p = clamp((f.atk.t - m.wind) / m.act, 0, 1);
      const ext = Math.sin(p * Math.PI);
      pixelLine(g, x, armY, x - d * Math.round(8 * s), armY + Math.round(10 * s), col, limb);
      pixelLine(g, x, armY, x + d * Math.round((8 + 22 * ext) * s), armY - Math.round(2 * s), col, limb);
    } else if (f.dash > 0) {
      pixelLine(g, x, armY, x - d * Math.round(14 * s), armY + Math.round(6 * s), col, limb);
      pixelLine(g, x, armY, x - d * Math.round(12 * s), armY + Math.round(10 * s), col, limb);
    } else if (f.spPose > 0) {
      pixelLine(g, x, armY, x + d * Math.round(20 * s), armY - Math.round(6 * s), col, limb);
      pixelLine(g, x, armY, x + d * Math.round(18 * s), armY + Math.round(5 * s), col, limb);
    } else {
      const swA = moving ? Math.sin(f.walk * 12) * 4 : 0;
      pixelLine(g, x, armY, x + Math.round((-d * 9 + swA) * s), armY + Math.round(12 * s), col, limb);
      pixelLine(g, x, armY, x + Math.round((d * 9 - swA) * s), armY + Math.round(12 * s), col, limb);
    }

    if (f.frz > 0) {
      // Ice: a stepped frame with a checkerboard of frozen pixels, no alpha.
      const bx = x - Math.round(14 * s);
      const by = y - Math.round(74 * s);
      const bw = Math.round(28 * s);
      const bh = Math.round(76 * s);
      for (let j = 0; j * 4 < bh; j += 1) {
        for (let i = 0; i * 4 < bw; i += 1) {
          if ((i + j) % 2 === 0) pixelRect(g, bx + i * 4, by + j * 4, 2, 2, VGA.cyan);
        }
      }
      bevelRect(g, bx, by, bw, bh, { light: VGA.white, dark: VGA.blue, thickness: 2 });
    }
    if (f.lock > 0 && S.phase === "fight") {
      for (let i = 0; i < 3; i += 1) {
        const dotX = Math.round(x - 8 * s + Math.sin(this.clockMs * 0.004 + i) * 3 * s);
        pixelRect(g, dotX, hy - Math.round((14 + i * 6) * s), 2 + i, 2, MIX.silverLight);
      }
    }
    if (f === S.f[0] && (S.phase === "fight" || S.phase === "intro")) {
      const my = hy - Math.round(18 * s);
      pixelRect(g, x - 6, my - 6, 12, 2, VGA.lime);
      pixelRect(g, x - 4, my - 4, 8, 2, VGA.lime);
      pixelRect(g, x - 2, my - 2, 4, 2, VGA.lime);
    }

    // Segmented health and special bars in a sunken black track.
    const ratio = clamp(f.hp / f.maxHp, 0, 1);
    const bw = Math.max(24, Math.round(48 * s));
    const bh = Math.max(3, Math.round(4 * s));
    const bx = x - Math.floor(bw / 2);
    const by = hy - Math.round(36 * s);
    const segs = 10;
    const gap = 1;
    const segW = Math.max(1, Math.floor((bw - gap * (segs - 1)) / segs));
    const hpColor = ratio <= 0.25 ? VGA.red : ratio <= 0.5 ? VGA.yellow : base;
    pixelRect(g, bx - 1, by - 1, bw + 2, bh + 2, VGA.black);
    pixelRect(g, bx - 1, by - 1, bw + 2, 1, VGA.gray);
    for (let i = 0; i < segs; i += 1) {
      const filled = ratio * segs > i + 0.001;
      pixelRect(g, bx + i * (segW + gap), by, segW, bh, filled ? hpColor : MIX.deepGray);
    }

    // Stamina bar: thin track right under HP.
    const stH = Math.max(2, Math.round(2 * s));
    const sty = by + bh + Math.max(2, Math.round(2 * s));
    const stRatio = clamp(f.stam / f.stamMax, 0, 1);
    pixelRect(g, bx - 1, sty - 1, bw + 2, stH + 2, VGA.black);
    pixelRect(
      g,
      bx,
      sty,
      Math.max(0, Math.round(bw * stRatio)),
      stH,
      stRatio <= 0.25 ? VGA.red : stRatio <= 0.5 ? VGA.yellow : VGA.green,
    );

    // Focus/cooldown bar: five segments, dim while the hero cooldown runs.
    const foH = Math.max(2, Math.round(2 * s));
    const foy = sty + stH + Math.max(2, Math.round(2 * s));
    const foRatio = f.focusMax > 0 ? clamp(f.focus / f.focusMax, 0, 1) : 0;
    const foSegs = 5;
    const foW = Math.max(1, Math.floor((bw - gap * (foSegs - 1)) / foSegs));
    const specialReady = f.sp <= 0 && f.focus >= FOCUS_COST;
    pixelRect(g, bx - 1, foy - 1, bw + 2, foH + 2, VGA.black);
    for (let i = 0; i < foSegs; i += 1) {
      const filled = foRatio * foSegs > i + 0.001;
      const color = !filled ? MIX.deepGray : f.sp > 0 ? MIX.deepPurple : specialReady ? VGA.yellow : VGA.cyan;
      pixelRect(g, bx + i * (foW + gap), foy, foW, foH, color);
    }
  }

  private drawEffects(): void {
    const g = this.fxG;
    if (!g) return;
    const s = this.projection.s;
    g.clear();

    for (const p of this.parts) {
      const pr = p.t / p.life;
      const al = Math.max(0, 1 - pr);
      const px = Math.round(this.sx(p.x));
      const py = Math.round(this.sy(p.y));
      const t = Math.max(1, Math.round(2 * s));
      if (p.kind === "spark") {
        const r = Math.max(3, Math.round((6 + 18 * pr) * s));
        if (al > 0.55) {
          pixelLine(g, px - r, py, px + r, py, p.color, t);
          pixelLine(g, px, py - r, px, py + r, p.color, t);
        }
        if (al > 0.25) {
          pixelLine(g, px - Math.round(r * 0.7), py - Math.round(r * 0.7), px + Math.round(r * 0.7), py + Math.round(r * 0.7), p.color, t);
          pixelLine(g, px + Math.round(r * 0.7), py - Math.round(r * 0.7), px - Math.round(r * 0.7), py + Math.round(r * 0.7), p.color, t);
        }
      } else if (p.kind === "ring") {
        if (al > 0.2) {
          pixelEllipseOutline(
            g,
            px,
            py,
            Math.max(2, Math.round((4 + 14 * pr) * s)),
            Math.max(1, Math.round((3 + 10 * pr) * s)),
            p.color,
            t,
          );
        }
      } else if (p.kind === "dust") {
        if (al > 0.25) pixelRect(g, px - 2, py - 2, 4, 4, p.color);
      } else {
        pixelLine(g, px, py, Math.round(px + p.vx * 0.03 * s), Math.round(py + p.vy * 0.03 * s), p.color, t);
      }
    }

    // Off-screen opponent arrow: stepped pixel triangle.
    const S = this.session.state;
    const op = S.f[1];
    if (!op.ko) {
      const ox = Math.round(this.sx(op.x));
      const ay = Math.round(clamp(this.sy(op.y - 70), 56, this.scale.height - 40));
      const blink = 0.55 + 0.35 * Math.sin((this.clockMs / 1000) * 6) > 0.6;
      if (blink) {
        if (ox < -8) {
          pixelRect(g, 16, ay - 2, 4, 4, ART.p2);
          pixelRect(g, 20, ay - 4, 4, 8, ART.p2);
          pixelRect(g, 24, ay - 6, 4, 12, ART.p2);
        } else if (ox > this.scale.width + 8) {
          pixelRect(g, this.scale.width - 20, ay - 2, 4, 4, ART.p2);
          pixelRect(g, this.scale.width - 24, ay - 4, 4, 8, ART.p2);
          pixelRect(g, this.scale.width - 28, ay - 6, 4, 12, ART.p2);
        }
      }
    }

    // K.O. flash as stepped scanlines instead of a white wash.
    if (this.flashT > 0) {
      const step = this.flashT > 0.25 ? 4 : 8;
      for (let yy = 0; yy < this.scale.height; yy += step) {
        pixelRect(g, 0, yy, this.scale.width, 2, VGA.white);
      }
    }

    // Toast: raised silver box with a hard shadow behind the label.
    if (this.toast && this.toast.until > this.clockMs) {
      const tw = Math.max(140, this.toast.text.length * 8 + 20);
      const th = 24;
      const tx = Math.round((this.scale.width - tw) / 2);
      const ty = 6;
      hardShadow(g, tx, ty, tw, th, 2);
      bevelRect(g, tx, ty, tw, th, { fill: VGA.silver, light: VGA.white, dark: MIX.inkMuted, thickness: 2 });
    }
  }

  private drawTexts(): void {
    const S = this.session.state;
    const s = this.projection.s;
    if (this.bannerText) {
      this.bannerText
        .setText(S.banner)
        .setAlpha(S.banner ? 1 : 0)
        .setPosition(Math.round(this.scale.width / 2), Math.round(this.projection.oy + VH * 0.42 * s));
    }
    if (this.subText) {
      this.subText
        .setText(S.sub)
        .setAlpha(S.sub ? 1 : 0)
        .setPosition(Math.round(this.scale.width / 2), Math.round(this.projection.oy + VH * 0.42 * s + 30 * Math.min(1.2, s)));
    }
    for (let i = 0; i < this.nameTexts.length; i += 1) {
      const f = S.f[i === 0 ? 0 : 1];
      const node = this.nameTexts[i];
      if (!node) continue;
      const label = i === 0 ? (f.name === "Kamu" ? "KAMU" : f.name) : f.name;
      node
        .setText(label)
        .setColor(hex(i === 0 ? ART.p1 : ART.p2))
        .setPosition(Math.round(this.sx(f.x)), Math.round(this.sy(f.y) - 100 * s))
        .setVisible(!f.ko);
    }
    for (let i = 0; i < this.floatTexts.length; i += 1) {
      const node = this.floatTexts[i];
      const state = this.floats[i];
      if (!node) continue;
      if (!state) {
        node.setAlpha(0);
        continue;
      }
      const p = state.t / state.life;
      node
        .setText(state.text)
        .setColor(state.color)
        .setPosition(Math.round(this.sx(state.x)), Math.round(this.sy(state.y)))
        .setAlpha(Math.max(0, 1 - p));
    }
    if (this.hintText) {
      this.hintText
        .setText(this.session.hintOn ? this.session.hintText() : "")
        .setPosition(10, Math.round(this.scale.height - 8));
    }
    if (this.toastText) {
      const left = this.toast ? this.toast.until - this.clockMs : 0;
      if (!this.toast || left <= 0) {
        this.toastText.setAlpha(0);
      } else {
        this.toastText
          .setText(this.toast.text)
          .setAlpha(Math.min(1, left / 200))
          .setPosition(Math.round(this.scale.width / 2), 11);
      }
    }
  }

  /* ---------------------------------- HUD ---------------------------------- */

  private updateHud(): void {
    const S = this.session.state;
    const me = S.f[0];
    const foe = S.f[1];
    this.shell.setChip(
      "level",
      this.session.mode === "jalanan"
        ? this.session.jalananLabel
        : this.session.endless
          ? `E${this.session.levelIndex}`
          : `${this.session.levelIndex}/${CAMPAIGN_LEVELS}`,
    );
    this.shell.setChip("timer", String(Math.max(0, Math.ceil(S.timer))));
    this.shell.setChip("round", `R${S.round}`);
    this.shell.setChip("wins", `${S.wins[0]}-${S.wins[1]}`);
    this.shell.setChip("hp", `${Math.max(0, Math.ceil(me.hp))}/${Math.max(0, Math.ceil(foe.hp))}`);
    this.shell.setChip("stam", String(Math.round(me.stam)));
    this.shell.setChip("focus", String(Math.round(me.focus)));
    this.shell.setChip("rep", String(Math.round(S.rep)));
    this.shell.setChip("best", String(this.session.mode === "jalanan" ? this.session.jalananScore : this.session.bestScore));
    this.shell.setChip("status", this.statusText());
  }

  private statusText(): string {
    const S = this.session.state;
    if (S.phase === "menu") return "Pilih jagoan";
    if (S.phase === "intro") return "Bersiap";
    if (S.phase === "fight") return `vs Bot \u00b7 ${diffAt(S.diff).name}`;
    if (S.phase === "ko") return "K.O.!";
    if (S.phase === "roundend") return "Jeda ronde";
    return S.matchWinner === 0 ? "Menang" : "Kalah";
  }
}
