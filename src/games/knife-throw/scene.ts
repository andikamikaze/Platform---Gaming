/*
 * Phaser view for Knife Throw. Rules, timing and campaign state live in
 * logic.ts/session.ts; this file draws the spinning log and the knives and
 * turns pointer, keyboard and touch-pad input into throws.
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
  pixelEllipse,
  pixelEllipseOutline,
  pixelLine,
  pixelRect,
  pixelTextStyle,
} from "../../engine/pixel";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import { CAMPAIGN_LEVELS } from "./levels";
import {
  BOARD_HEIGHT,
  BOARD_WIDTH,
  CENTER_X,
  CENTER_Y,
  KNIFE_LENGTH,
  LAND_Y,
  LIVES,
  LOG_RADIUS,
  THROW_Y,
  TIP_DEPTH,
} from "./logic";
import { KnifeThrowSession, levelLabel, type CheatKey, type KnifeThrowResult } from "./session";

const HUD_INTERVAL_MS = 200;
const RESULT_DELAY_MS = 650;
const HINT_MS = 1800;

const C = cartridge("knife-throw");

/** Scene-local prop colours; the cartridge covers the game's identity. */
const ART = {
  frame: VGA.silver,
  frameLight: VGA.white,
  frameDark: MIX.inkMuted,
  wood: MIX.brown,
  woodDeep: MIX.deepMaroon,
  woodLight: MIX.brownLight,
  ink: VGA.black,
  blade: VGA.white,
  bladeShade: VGA.silver,
  bladeEdge: VGA.gray,
  guard: VGA.olive,
  guardDark: MIX.deepOlive,
  grip: VGA.navy,
  gripLight: VGA.blue,
  gripPre: VGA.gray,
  gripPreLight: VGA.silver,
  ring: C.rival,
  ringLight: C.paper,
  ringDark: C.prop,
  core: C.reward,
  hint: VGA.yellow,
  hintDim: VGA.olive,
  danger: VGA.red,
  launch: VGA.silver,
  launchLight: VGA.white,
  launchDark: MIX.inkMuted,
} as const;

export interface KnifeThrowSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

export class KnifeThrowScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: KnifeThrowSceneHooks;
  private readonly session: KnifeThrowSession;

  private boardLayer: Phaser.GameObjects.Container | null = null;
  private discLayer: Phaser.GameObjects.Container | null = null;
  private stuckLayer: Phaser.GameObjects.Container | null = null;
  private hintGraphics: Phaser.GameObjects.Graphics | null = null;
  private bladeNode: Phaser.GameObjects.Container | null = null;
  private fxLayer: Phaser.GameObjects.Container | null = null;
  private bannerText: Phaser.GameObjects.Text | null = null;

  private boardScale = 1;
  private boardOffsetX = 0;
  private boardOffsetY = 0;

  private padVisible = false;
  private hudAccumulator = 0;
  private stuckSignature = "";
  private hintCenter = 90;
  private hintSize = 360;
  private hintUntil = 0;
  private resultPending: KnifeThrowResult | null = null;
  private resultScheduled = false;

  constructor(shell: GameShell, hooks: KnifeThrowSceneHooks) {
    super("knife-throw");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new KnifeThrowSession({
      onHud: () => this.updateHud(),
      onStick: () => this.showStickFx(),
      onClash: () => this.showClashFx(),
      onResult: (result) => this.handleResult(result),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(MIX.night);
    this.boardLayer = this.add.container(0, 0);

    const backdrop = this.makeGraphics();
    this.drawBackdrop(backdrop);
    this.boardLayer.add(backdrop);

    this.discLayer = this.add.container(CENTER_X, CENTER_Y);
    const log = this.makeGraphics();
    this.drawLog(log);
    this.hintGraphics = this.makeGraphics();
    this.stuckLayer = this.add.container(0, 0);
    this.discLayer.add([log, this.hintGraphics, this.stuckLayer]);
    this.boardLayer.add(this.discLayer);

    const launch = this.makeGraphics();
    this.drawLaunch(launch);
    this.boardLayer.add(launch);

    this.bladeNode = this.add.container(CENTER_X, THROW_Y);
    const blade = this.makeGraphics();
    this.drawKnife(blade, ART.grip, ART.gripLight);
    this.bladeNode.add(blade);
    this.boardLayer.add(this.bladeNode);

    this.fxLayer = this.add.container(0, 0);
    this.boardLayer.add(this.fxLayer);

    this.bannerText = this.add
      .text(CENTER_X, 336, "", pixelTextStyle(24, hex(VGA.yellow), { family: "display", bold: true }))
      .setOrigin(0.5)
      .setStroke(hex(ART.ink), 4);
    this.boardLayer.add(this.bannerText);

    const marquee = this.add
      .text(
        CENTER_X,
        42,
        "KNIFE THROW",
        pixelTextStyle(24, hex(VGA.white), { family: "display", bold: true }),
      )
      .setOrigin(0.5);
    this.boardLayer.add(marquee);

    this.padVisible = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
    this.shell.setPadsVisible(this.padVisible);

    this.layout();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.input.off("pointerdown", this.handlePointer, this);
      this.input.keyboard?.off("keydown", this.handleKey, this);
    });

    this.resetView();
  }

  update(_time: number, delta: number): void {
    const dt = Math.min(0.05, delta / 1000);
    if (!this.frozen()) {
      if (this.session.phase === "over") this.session.ambientSpin(dt);
      else this.session.advance(dt);
    }
    this.pollPad();
    this.syncDisc();
    this.syncStuck();
    this.updateBlade();
    this.updateHint();
    this.updateBanner();
    this.hudAccumulator += delta;
    if (this.hudAccumulator >= HUD_INTERVAL_MS) {
      this.hudAccumulator = 0;
      this.updateHud();
    }
  }

  /* ------------------------------- public API ------------------------------- */

  setPaused(paused: boolean): void {
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  restartLevel(): void {
    this.shell.setPaused(false);
    this.shell.hideDialog("result");
    this.cancelResult();
    this.session.restart();
    this.resetView();
  }

  nextLevel(): void {
    this.shell.hideDialog("result");
    this.cancelResult();
    this.session.next();
    this.resetView();
  }

  /** Loads an arbitrary level for practice; progress is never saved. */
  loadLevel(index: number): void {
    this.shell.hideDialog("result");
    this.cancelResult();
    this.session.cheatJump(Math.max(1, Math.floor(index)));
    this.resetView();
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

  startOver(): void {
    this.shell.hideDialog("result");
    this.cancelResult();
    this.session.start(1);
    this.resetView();
  }

  /** Pause menu: wipes progress and starts the campaign over at level 1. */
  newGame(): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.cancelResult();
    this.session.newGame();
    this.resetView();
  }

  skipLevel(): void {
    this.session.skipLevel();
    this.resetView();
  }

  clearBoard(): void {
    this.session.clearBoard();
    this.resetView();
  }

  cheatOn(key: CheatKey): boolean {
    return this.session.cheats[key];
  }

  toggleCheat(key: CheatKey): boolean {
    const on = this.session.toggleCheat(key);
    this.updateHud();
    return on;
  }

  /** Highlights the widest free arc on the log for a moment. */
  hint(): void {
    if (this.frozen()) return;
    const gap = this.session.hintGap();
    this.hintCenter = gap?.center ?? 90;
    this.hintSize = gap?.size ?? 360;
    this.hintUntil = this.time.now + HINT_MS;
    this.updateHint();
  }

  /* -------------------------------- lifecycle -------------------------------- */

  private frozen(): boolean {
    return this.shell.isPaused() || this.shell.isDialogOpen();
  }

  private bindInput(): void {
    this.input.on("pointerdown", this.handlePointer, this);
    this.input.keyboard?.on("keydown", this.handleKey, this);
  }

  private handlePointer(): void {
    if (this.frozen() || this.session.phase !== "playing") return;
    this.throwKnife();
  }

  private handleKey(event: KeyboardEvent): void {
    if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target;
    if (
      target instanceof HTMLElement &&
      target.closest("input, textarea, select, [contenteditable]")
    ) {
      return;
    }

    if (event.code === "KeyH") {
      event.preventDefault();
      this.toggleHelp();
      return;
    }
    if (event.code === "KeyC") {
      event.preventDefault();
      this.toggleCheats();
      return;
    }
    if (this.shell.isDialogOpen() || this.shell.isPaused()) return;

    if (event.code === "KeyR") {
      event.preventDefault();
      this.restartLevel();
      return;
    }
    if (event.code === "KeyI" || event.code === "KeyK") {
      event.preventDefault();
      this.hint();
      return;
    }
    if (event.code === "KeyB") {
      event.preventDefault();
      this.togglePad();
      return;
    }
    if (event.code === "Space" || event.code === "Enter" || event.code === "ArrowUp") {
      if (target instanceof HTMLElement && target.closest("button")) return;
      event.preventDefault();
      this.throwKnife();
    }
  }

  private pollPad(): void {
    const throwPress = this.shell.consumePress(0, "throw");
    const hintPress = this.shell.consumePress(0, "hint");
    if (this.frozen()) return;
    if (throwPress) this.throwKnife();
    if (hintPress) this.hint();
  }

  private throwKnife(): void {
    if (this.frozen() || this.session.phase !== "playing") return;
    this.session.submit();
    this.updateHud();
  }

  private togglePad(): void {
    this.padVisible = !this.padVisible;
    this.shell.setPadsVisible(this.padVisible);
    this.layout();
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

  /* --------------------------------- layout ---------------------------------- */

  private layout(): void {
    if (!this.boardLayer) return;
    const { width, height } = this.scale;
    const margin = 10;
    const padReserve = this.padVisible ? Math.min(170, height * 0.28) : 0;
    const usableHeight = Math.max(120, height - padReserve);
    const scale = Math.min(
      (width - margin * 2) / BOARD_WIDTH,
      (usableHeight - margin * 2) / BOARD_HEIGHT,
    );
    this.boardScale = Math.max(0.1, scale);
    this.boardOffsetX = (width - BOARD_WIDTH * this.boardScale) / 2;
    this.boardOffsetY = (usableHeight - BOARD_HEIGHT * this.boardScale) / 2;
    this.boardLayer.setPosition(this.boardOffsetX, this.boardOffsetY).setScale(this.boardScale);
  }

  /* -------------------------------- rendering -------------------------------- */

  /**
   * Graphics handle for the pixel kit. The kit draws runs with `fillRect`; the
   * scene test's Phaser stub predates the kit and only knows path commands, so
   * there it gets an equivalent path-based fillRect. Real Phaser Graphics
   * already has fillRect and is returned untouched.
   */
  private makeGraphics(): Phaser.GameObjects.Graphics {
    const graphics = this.add.graphics();
    const target = graphics as unknown as {
      fillRect?: (x: number, y: number, width: number, height: number) => void;
    };
    if (typeof target.fillRect !== "function") {
      target.fillRect = (x: number, y: number, width: number, height: number) => {
        graphics.beginPath();
        graphics.moveTo(x, y);
        graphics.lineTo(x + width, y);
        graphics.lineTo(x + width, y + height);
        graphics.lineTo(x, y + height);
        graphics.closePath();
        graphics.fillPath();
      };
    }
    return graphics;
  }

  private drawBackdrop(graphics: Phaser.GameObjects.Graphics): void {
    // Silver chrome frame around a sunken well for the wooden board.
    bevelRect(graphics, 0, 0, BOARD_WIDTH, BOARD_HEIGHT, {
      fill: ART.frame,
      light: ART.frameLight,
      dark: ART.frameDark,
      thickness: 4,
    });
    bevelRect(graphics, 4, 4, BOARD_WIDTH - 8, BOARD_HEIGHT - 8, {
      raised: false,
      fill: ART.ink,
      light: ART.frameLight,
      dark: ART.frameDark,
      thickness: 2,
    });

    // Wood is a coarse checker dither, never a gradient.
    ditherFill(
      graphics,
      6,
      6,
      BOARD_WIDTH - 12,
      BOARD_HEIGHT - 12,
      ART.wood,
      ART.woodDeep,
      DITHER.check25,
      8,
    );
    for (let y = 68; y < BOARD_HEIGHT - 8; y += 62) {
      pixelRect(graphics, 6, y, BOARD_WIDTH - 12, 2, ART.woodDeep);
      pixelRect(graphics, 6, y + 2, BOARD_WIDTH - 12, 1, ART.woodLight);
    }
    // Deterministic grain dashes keep the planks from reading flat.
    for (let y = 20; y < BOARD_HEIGHT - 16; y += 27) {
      const x = 16 + ((y * 37) % (BOARD_WIDTH - 96));
      pixelLine(graphics, x, y, x + 22, y + 2, ART.woodLight, 2);
      pixelLine(graphics, x + 30, y + 5, x + 46, y + 6, ART.woodDeep, 2);
    }
    // Marquee plate above the target.
    bevelRect(graphics, 130, 24, 160, 36, {
      raised: false,
      fill: VGA.navy,
      light: ART.frameLight,
      dark: ART.frameDark,
      thickness: 2,
    });
    // Corner nails pin the board to its frame.
    const nails = [
      [16, 16],
      [BOARD_WIDTH - 16, 16],
      [16, BOARD_HEIGHT - 16],
      [BOARD_WIDTH - 16, BOARD_HEIGHT - 16],
    ] as const;
    for (const [nx, ny] of nails) {
      pixelRect(graphics, nx - 2, ny - 2, 5, 5, ART.frameDark);
      pixelRect(graphics, nx - 2, ny - 2, 3, 3, ART.frame);
      pixelRect(graphics, nx - 2, ny - 2, 2, 2, ART.frameLight);
    }
  }

  private drawLog(graphics: Phaser.GameObjects.Graphics): void {
    // Pixel-stepped target rings: alternating VGA red/white over a dark rim.
    pixelEllipse(graphics, 0, 0, LOG_RADIUS + 2, LOG_RADIUS + 2, ART.ink);
    pixelEllipse(graphics, 0, 0, LOG_RADIUS, LOG_RADIUS, ART.ringDark);
    pixelEllipse(graphics, 0, 0, LOG_RADIUS - 4, LOG_RADIUS - 4, ART.ring);
    pixelEllipse(graphics, 0, 0, LOG_RADIUS - 18, LOG_RADIUS - 18, ART.ringLight);
    pixelEllipse(graphics, 0, 0, LOG_RADIUS - 32, LOG_RADIUS - 32, ART.ring);
    pixelEllipse(graphics, 0, 0, LOG_RADIUS - 46, LOG_RADIUS - 46, ART.ringLight);
    pixelEllipse(graphics, 0, 0, LOG_RADIUS - 58, LOG_RADIUS - 58, ART.ring);
    pixelEllipse(graphics, 0, 0, 14, 14, ART.ringLight);
    pixelEllipse(graphics, 0, 0, 6, 6, ART.core);

    // Rim notches make the spin readable even on levels with no obstacles.
    for (let i = 0; i < 12; i += 1) {
      const angle = (i * Math.PI) / 6;
      const x = Math.round(Math.cos(angle) * (LOG_RADIUS - 9));
      const y = Math.round(Math.sin(angle) * (LOG_RADIUS - 9));
      pixelRect(graphics, x - 1, y - 1, 3, 3, ART.ringDark);
    }
  }

  /**
   * Bitmap-style knife: a stepped blade taper, guard and wrapped grip drawn as
   * integer runs. The tip sits at (0, 0) and the pommel at KNIFE_LENGTH.
   */
  private drawKnife(
    graphics: Phaser.GameObjects.Graphics,
    grip: number,
    gripLight: number,
  ): void {
    // Blade silhouette first so the metal stays readable over white rings.
    for (let y = 0; y < 26; y += 1) {
      const half = y < 2 ? 1 : y < 6 ? 2 : y < 14 ? 3 : 4;
      pixelRect(graphics, -half - 1, y, half * 2 + 2, 1, ART.ink);
    }
    for (let y = 0; y < 26; y += 1) {
      const half = y < 2 ? 1 : y < 6 ? 2 : y < 14 ? 3 : 4;
      pixelRect(graphics, -half, y, half * 2, 1, ART.blade);
      pixelRect(graphics, -half, y, 1, 1, ART.bladeShade);
      pixelRect(graphics, half - 1, y, 1, 1, ART.bladeEdge);
    }
    // Guard.
    pixelRect(graphics, -7, 26, 14, 4, ART.ink);
    pixelRect(graphics, -6, 26, 12, 3, ART.guard);
    pixelRect(graphics, -6, 26, 12, 1, ART.guardDark);
    // Grip with wrap bands, plus a pommel cap.
    pixelRect(graphics, -4, 30, 8, KNIFE_LENGTH - 30, ART.ink);
    pixelRect(graphics, -3, 30, 6, KNIFE_LENGTH - 30, grip);
    pixelRect(graphics, -3, 30, 1, KNIFE_LENGTH - 30, gripLight);
    for (let y = 34; y < KNIFE_LENGTH - 4; y += 7) {
      pixelRect(graphics, -3, y, 6, 2, ART.guardDark);
      pixelRect(graphics, -3, y, 1, 2, gripLight);
    }
    pixelRect(graphics, -4, KNIFE_LENGTH - 2, 8, 2, ART.ink);
    pixelRect(graphics, -3, KNIFE_LENGTH - 2, 6, 1, ART.guard);
  }

  /** Throw-line crosshair: a sunken plate flanked by tick marks. */
  private drawLaunch(graphics: Phaser.GameObjects.Graphics): void {
    bevelRect(graphics, CENTER_X - 20, THROW_Y - 4, 40, 8, {
      raised: false,
      fill: MIX.deepGray,
      light: ART.launchLight,
      dark: ART.launchDark,
      thickness: 2,
    });
    pixelRect(graphics, CENTER_X - 26, THROW_Y - 1, 6, 2, ART.launch);
    pixelRect(graphics, CENTER_X + 21, THROW_Y - 1, 6, 2, ART.launch);
    pixelRect(graphics, CENTER_X - 2, THROW_Y - 2, 4, 4, ART.hint);
  }

  private syncDisc(): void {
    this.discLayer?.setRotation(Phaser.Math.DegToRad(this.session.rot));
  }

  private syncStuck(): void {
    const signature = `${this.session.levelIndex}:${this.session.stuck
      .map((knife) => `${knife.a.toFixed(1)}/${knife.owner}`)
      .join(",")}`;
    if (signature === this.stuckSignature) return;
    this.stuckSignature = signature;
    const layer = this.stuckLayer;
    if (!layer) return;
    layer.removeAll(true);
    for (const knife of this.session.stuck) {
      const radians = Phaser.Math.DegToRad(knife.a);
      const node = this.add.container(
        Math.cos(radians) * TIP_DEPTH,
        Math.sin(radians) * TIP_DEPTH,
      );
      node.setRotation(Phaser.Math.DegToRad(knife.a - 90));
      const graphics = this.makeGraphics();
      const player = knife.owner === 0;
      this.drawKnife(
        graphics,
        player ? ART.grip : ART.gripPre,
        player ? ART.gripLight : ART.gripPreLight,
      );
      node.add(graphics);
      layer.add(node);
    }
  }

  private updateBlade(): void {
    const node = this.bladeNode;
    if (!node) return;
    const visible =
      this.session.phase === "playing" && !this.session.hold && !this.frozen();
    node.setVisible(visible);
    if (!visible) return;
    node.setPosition(CENTER_X, THROW_Y + (LAND_Y - THROW_Y) * this.session.flyProgress);
  }

  private updateHint(): void {
    const graphics = this.hintGraphics;
    if (!graphics) return;
    graphics.clear();
    if (this.time.now >= this.hintUntil) return;
    const inset = Math.min(4, this.hintSize / 4);
    const start = this.hintCenter - this.hintSize / 2 + inset;
    const end = this.hintCenter + this.hintSize / 2 - inset;
    const radius = LOG_RADIUS + 12;
    let step = 0;
    for (let angle = start; angle <= end; angle += 4, step += 1) {
      const radians = (angle * Math.PI) / 180;
      const x = Math.round(Math.cos(radians) * radius);
      const y = Math.round(Math.sin(radians) * radius);
      pixelRect(graphics, x - 1, y - 1, 3, 3, step % 2 === 0 ? ART.hint : ART.hintDim);
    }
  }

  private updateBanner(): void {
    const banner = this.bannerText;
    if (!banner) return;
    banner.setText(this.session.banner);
    banner.setVisible(Boolean(this.session.banner));
  }

  /* ----------------------------------- FX ------------------------------------ */

  private spawnRing(x: number, y: number, color: number): void {
    const ring = this.makeGraphics();
    pixelEllipseOutline(ring, 0, 0, 5, 5, color, 2);
    ring.setPosition(x, y);
    this.fxLayer?.add(ring);
    this.tweens.add({
      targets: ring,
      scale: 4,
      alpha: 0,
      duration: 380,
      ease: "Cubic.easeOut",
      onComplete: () => ring.destroy(),
    });
  }

  private showStickFx(): void {
    this.spawnRing(CENTER_X, LAND_Y + 18, ART.hint);
  }

  private showClashFx(): void {
    this.spawnRing(CENTER_X, LAND_Y, ART.danger);
    const node = this.add.container(CENTER_X, LAND_Y);
    const graphics = this.makeGraphics();
    this.drawKnife(graphics, ART.grip, ART.gripLight);
    node.add(graphics);
    this.fxLayer?.add(node);
    this.tweens.add({
      targets: node,
      y: LAND_Y + 220,
      angle: 260,
      alpha: 0,
      duration: 700,
      ease: "Cubic.easeIn",
      onComplete: () => node.destroy(),
    });
  }

  /* ---------------------------------- result --------------------------------- */

  private cancelResult(): void {
    this.resultPending = null;
  }

  private handleResult(result: KnifeThrowResult): void {
    this.updateHud();
    this.resultPending = result;
    if (this.resultScheduled) return;
    this.resultScheduled = true;
    this.time.delayedCall(RESULT_DELAY_MS, () => {
      this.resultScheduled = false;
      const pending = this.resultPending;
      this.resultPending = null;
      if (pending) this.showResult(pending);
    });
  }

  private showResult(result: KnifeThrowResult): void {
    const parts = [
      `Level ${result.level} \u00b7 ${result.score} knives \u00b7 Best ${this.session.bestScore}.`,
    ];
    if (result.best) parts.push("New best score!");
    else if (result.cheated) parts.push("Cheat run - best score not saved.");
    const actions: DialogAction[] = [
      { label: "Replay level", onClick: () => this.restartLevel() },
      { label: "Start over", variant: "primary", onClick: () => this.startOver() },
    ];
    this.shell.showDialog("result", { title: "Game over", body: parts.join(" "), actions });
  }

  /* ---------------------------------- HUD ----------------------------------- */

  private updateHud(): void {
    const session = this.session;
    this.shell.setChip("level", levelLabel(session.levelIndex));
    this.shell.setChip(
      "lives",
      session.cheats.lives
        ? "\u221e"
        : "\u2665".repeat(session.lives) + "\u2661".repeat(Math.max(0, LIVES - session.lives)),
    );
    this.shell.setChip("score", String(session.score));
    this.shell.setChip("knives", `${session.stuckCount}/${session.need}`);
    this.shell.setChip("best", String(session.bestScore));
    this.shell.setChip("status", this.statusText());
  }

  private statusText(): string {
    const session = this.session;
    if (this.shell.isPaused()) return "Paused";
    if (session.phase === "over") return "Game over";
    if (session.pendingAuto) return "Aiming\u2026";
    if (session.hold) return `Level ${session.levelIndex}`;
    if (session.flying) return "\u2026";
    return "Your turn";
  }

  private resetView(): void {
    this.stuckSignature = "";
    this.hintUntil = 0;
    this.updateHud();
    this.syncStuck();
    this.updateBlade();
    this.updateBanner();
  }
}
