/*
 * Phaser view for Count Master. All rules live in logic.ts/session.ts; this
 * file draws the runner inside a retro OS 9x window - silver chrome, a sunken
 * play well, chunky pixel sprites and VT323 readouts - and turns keyboard,
 * pointer and touch-pad input into session actions.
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
  fillPolygon,
  hardShadow,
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
  type PixelTextSize,
} from "../../engine/pixel";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import {
  COUNTDOWN,
  CROWD_Y,
  type BossType,
  type CheatId,
  type EnemyType,
  OFFS,
  type RunEvent,
  TRACK_W,
  UNIT_SLOTS,
  VIEW_H,
  type WeaponType,
  bestWeapon,
  clamp,
  entityY,
  isGoodOp,
} from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { CountMasterSession, type CountMasterResult } from "./session";

const C = cartridge("count-master");

/* Desktop teal, silver application chrome, black wells: the OS 9x frame. */
const DESK = VGA.teal;
const DESK_DEEP = MIX.deepTeal;
const CHROME = VGA.silver;
const CHROME_LIGHT = VGA.white;
const CHROME_DARK = MIX.inkMuted;
const TITLE = VGA.navy;
const TITLE_DEEP = MIX.deepNavy;
const WELL = VGA.black;
const INK = VGA.black;

/* Runner world: cartridge roles plus the VGA steps they shade against. */
const YOU = C.accent;
const FOE = C.rival;
const FOE_DARK = VGA.purple;
const GOLD = C.reward;
const WHITE = VGA.white;
const GOOD = VGA.green;
const GOOD_LIGHT = VGA.lime;
const GOOD_DARK = MIX.deepGreen;
const BAD = VGA.maroon;
const BAD_LIGHT = VGA.red;
const BAD_DARK = MIX.deepMaroon;
const HAZARD = VGA.olive;
const HAZARD_LIGHT = VGA.yellow;

const TEXT_GOLD = hex(GOLD);
const TEXT_GOOD = hex(VGA.lime);
const TEXT_BAD = hex(VGA.red);

const MAX_GATES = 12;
const MAX_ENEMIES = 4;
const MAX_FX_TEXTS = 12;

/* Window chrome metrics; the play well takes whatever height is left. */
const FRAME = 6;
const TITLE_H = 18;
const HUD_ROW_H = 44;
const PROGRESS_H = 18;
const STATUS_H = 20;
const GAP = 6;
const WELL_BORDER = 2;
const OVERHEAD =
  3 + TITLE_H + GAP + HUD_ROW_H + 4 + PROGRESS_H + GAP + WELL_BORDER * 2 + GAP + STATUS_H + 3;

/* --------------------------------- sprites --------------------------------- */

/** Crowd runner, 5x8: helmet and body. */
const RUNNER_SPRITE = [
  ".HHH.",
  "HHHHH",
  ".HHH.",
  "BBBBB",
  "BBBBB",
  "B.B.B",
  "B.B.B",
  ".B.B.",
] as const;

/** Enemy imp, 8x7: horns, eyes, feet. */
const IMP_SPRITE = [
  "..X..X..",
  ".XXXXXX.",
  "XEEXXEEX",
  "XEPXXEPX",
  "XXXXXXXX",
  "XxXXXXxX",
  ".X.XX.X.",
] as const;

/** Boss, 16x14: horns, eyes, heavy feet. */
const BOSS_SPRITE = [
  "G..............G",
  ".GG..........GG.",
  "..GGXXXXXXXXGG..",
  "...XXXXXXXXXX...",
  "..XXEXXXXXXEXX..",
  "..XXPXXXXXXPXX..",
  "..XXXXXXXXXXXX..",
  "..XXXxXXXXxXXX..",
  "..XXXXXXXXXXXX..",
  "...XX.XXXX.XX...",
  "....XXXXXXXX....",
  "...XXxXXXXxXX...",
  "..XX..XXXX..XX..",
  ".XX....XX....XX.",
] as const;

/** Title-bar icon, 8x8: a little crowd. */
const CROWD_ICON = [
  "..WW....",
  "..WW....",
  ".WWWW...",
  "WWWWWW..",
  "WWWWWW..",
  "..WW....",
  ".W..W...",
  "W....W..",
] as const;

interface WeaponSprite {
  rows: readonly string[];
  palette: Record<string, number>;
}

const WEAPON_SPRITES: Record<WeaponType, WeaponSprite> = {
  sword: { rows: [".W.", ".W.", ".W.", "GWG", ".G.", ".G."], palette: { W: WHITE, G: MIX.brown } },
  spear: { rows: [".W.", ".W.", "GWG", ".G.", ".G.", ".G."], palette: { W: WHITE, G: MIX.brown } },
  bow: { rows: ["GG.", "G.W", "G.W", "G.W", "GG."], palette: { W: WHITE, G: MIX.brown } },
  magic: { rows: [".M.", "MMM", ".M.", ".S.", ".S.", ".S."], palette: { M: VGA.magenta, S: MIX.brown } },
};

const ENEMY_SKINS: Record<EnemyType, { base: number; dark: number }> = {
  melee: { base: FOE, dark: FOE_DARK },
  ranged: { base: VGA.cyan, dark: VGA.teal },
  armored: { base: VGA.silver, dark: MIX.inkMuted },
};

/* ---------------------------------- types ---------------------------------- */

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface WorldMetrics {
  originX: number;
  originY: number;
  scale: number;
}

interface GateLabels {
  left: Phaser.GameObjects.Text;
  right: Phaser.GameObjects.Text;
  weapon: Phaser.GameObjects.Text;
}

interface EnemyLabels {
  count: Phaser.GameObjects.Text;
  icon: Phaser.GameObjects.Text;
}

interface SpringUnit {
  ox: number;
  oy: number;
  vx: number;
  vy: number;
}

type ParticleKind = "circle" | "spark" | "star" | "blood";

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: number;
  gravity: number;
  kind: ParticleKind;
}

interface FloatFx {
  text: Phaser.GameObjects.Text;
  life: number;
}

interface AttackFx {
  t: number;
  x: number;
  y: number;
  weapon: WeaponType | null;
}

interface HudBoxes {
  crowd: Box;
  boss: Box;
  weapon: Box;
  progress: Box;
}

export interface CountMasterSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

export class CountMasterScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: CountMasterSceneHooks;
  private readonly session: CountMasterSession;

  private desk: Phaser.GameObjects.TileSprite | null = null;
  private chromeG: Phaser.GameObjects.Graphics | null = null;
  private hudG: Phaser.GameObjects.Graphics | null = null;
  private maskG: Phaser.GameObjects.Graphics | null = null;
  private world: Phaser.GameObjects.Container | null = null;
  private staticG: Phaser.GameObjects.Graphics | null = null;
  private dynG: Phaser.GameObjects.Graphics | null = null;
  private metrics: WorldMetrics = { originX: 0, originY: 0, scale: 1 };

  private winBox: Box = { x: 0, y: 0, w: 0, h: 0 };
  private hudBoxes: HudBoxes = {
    crowd: { x: 0, y: 0, w: 0, h: 0 },
    boss: { x: 0, y: 0, w: 0, h: 0 },
    weapon: { x: 0, y: 0, w: 0, h: 0 },
    progress: { x: 0, y: 0, w: 0, h: 0 },
  };
  private statusBox: Box = { x: 0, y: 0, w: 0, h: 0 };
  private padVisible = false;

  private titleText: Phaser.GameObjects.Text | null = null;
  private levelText: Phaser.GameObjects.Text | null = null;
  private crowdHudLabel: Phaser.GameObjects.Text | null = null;
  private crowdHudValue: Phaser.GameObjects.Text | null = null;
  private bossHudLabel: Phaser.GameObjects.Text | null = null;
  private bossHudValue: Phaser.GameObjects.Text | null = null;
  private weaponHudLabel: Phaser.GameObjects.Text | null = null;
  private weaponHudValue: Phaser.GameObjects.Text | null = null;
  private trackHudLabel: Phaser.GameObjects.Text | null = null;
  private trackHudValue: Phaser.GameObjects.Text | null = null;
  private statusLine: Phaser.GameObjects.Text | null = null;
  private hintLine: Phaser.GameObjects.Text | null = null;

  private gateLabels: GateLabels[] = [];
  private enemyLabels: EnemyLabels[] = [];
  private bossCount: Phaser.GameObjects.Text | null = null;
  private bossLabel: Phaser.GameObjects.Text | null = null;
  private bossTypeText: Phaser.GameObjects.Text | null = null;
  private crowdCount: Phaser.GameObjects.Text | null = null;
  private finishText: Phaser.GameObjects.Text | null = null;
  private countText: Phaser.GameObjects.Text | null = null;
  private fxTexts: FloatFx[] = [];

  private springs: SpringUnit[] = [];
  private particles: Particle[] = [];
  private attacks: AttackFx[] = [];
  private resultTimer: Phaser.Time.TimerEvent | null = null;
  private hudT = 0;

  private keyLeft = false;
  private keyRight = false;
  private dragging = false;

  constructor(shell: GameShell, hooks: CountMasterSceneHooks) {
    super("count-master");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new CountMasterSession({
      onHud: () => this.updateHud(),
      onEvents: (events) => this.handleEvents(events),
      onResult: (result) => this.handleResult(result),
    });
    this.resetVisuals();
  }

  create(): void {
    this.cameras.main.setBackgroundColor(DESK);
    this.desk = this.add
      .tileSprite(
        0,
        0,
        this.scale.width,
        this.scale.height,
        patternTexture(this, "count-master-desk", DESK, DESK_DEEP, DITHER.check50, 4),
      )
      .setOrigin(0, 0)
      .setDepth(-1);
    this.chromeG = this.add.graphics().setDepth(0);
    this.staticG = this.add.graphics();
    this.dynG = this.add.graphics();
    this.world = this.add.container(0, 0, [this.staticG, this.dynG]).setDepth(1);
    this.maskG = this.make.graphics({}, false);
    this.world.setMask(this.maskG.createGeometryMask());
    this.hudG = this.add.graphics().setDepth(2);
    this.createTexts();
    this.layout();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.updateHud();

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.cancelResult();
      this.input.keyboard?.off("keydown", this.handleKeyDown, this);
      this.input.keyboard?.off("keyup", this.handleKeyUp, this);
      this.input.off("pointerdown", this.handlePointerDown, this);
      this.input.off("pointermove", this.handlePointerMove, this);
      this.input.off("pointerup", this.handlePointerUp, this);
      this.input.off("pointerupoutside", this.handlePointerUp, this);
      this.maskG?.destroy();
      window.removeEventListener("blur", this.clearKeys);
    });
  }

  update(_time: number, delta: number): void {
    const dt = Math.min(0.05, delta / 1000);
    const frozen = this.shell.isPaused() || this.shell.isDialogOpen();
    this.session.setFrozen(frozen);
    if (!frozen) {
      const left = this.keyLeft || this.shell.isControlDown(0, "left");
      const right = this.keyRight || this.shell.isControlDown(0, "right");
      this.session.steer((right ? 1 : 0) - (left ? 1 : 0));
      this.session.tick(dt);
      this.updateSprings(dt);
      this.updateParticles(dt);
      this.updateFx(dt);
    }
    this.draw();
    this.hudT += dt;
    if (this.hudT >= 0.1) {
      this.hudT = 0;
      this.updateHud();
    }
  }

  /* ------------------------------ public actions ----------------------------- */

  restartLevel(): void {
    this.shell.setPaused(false);
    this.shell.hideDialog("result");
    this.cancelResult();
    this.session.restart();
    this.resetVisuals();
    this.updateHud();
  }

  /** Pause menu: wipe progress and start the campaign over. */
  newGame(): void {
    this.shell.setPaused(false);
    this.shell.hideDialog("result");
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.cancelResult();
    this.session.newGame();
    this.resetVisuals();
    this.updateHud();
  }

  retryLevel(): void {
    this.shell.setPaused(false);
    this.shell.hideDialog("result");
    this.cancelResult();
    this.session.retry();
    this.resetVisuals();
    this.updateHud();
  }

  nextLevel(): void {
    this.shell.setPaused(false);
    this.shell.hideDialog("result");
    this.cancelResult();
    this.session.next();
    this.resetVisuals();
    this.updateHud();
  }

  newRun(): void {
    this.shell.setPaused(false);
    this.shell.hideDialog("result");
    this.cancelResult();
    this.session.newRun();
    this.resetVisuals();
    this.updateHud();
  }

  goLevel(delta: number): void {
    const target = this.session.levelIndex + delta;
    if (!this.session.canNavigate(target)) return;
    this.shell.setPaused(false);
    this.shell.hideDialog("result");
    this.cancelResult();
    this.session.goTo(target);
    this.resetVisuals();
    this.updateHud();
  }

  /** Loads an arbitrary level for practice; progress is never saved. */
  loadLevel(index: number): void {
    this.shell.setPaused(false);
    this.shell.hideDialog("result");
    this.cancelResult();
    this.session.cheatJump(index);
    this.resetVisuals();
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

  setPaused(paused: boolean): void {
    this.session.setPaused(paused);
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  applyCheat(id: CheatId): boolean {
    const ok = this.session.applyCheat(id);
    this.updateHud();
    return ok;
  }

  cheatOn(id: "inv" | "slow"): boolean {
    return this.session.cheatEnabled(id);
  }

  /* --------------------------------- input ---------------------------------- */

  private bindInput(): void {
    this.input.keyboard?.on("keydown", this.handleKeyDown, this);
    this.input.keyboard?.on("keyup", this.handleKeyUp, this);
    this.input.on("pointerdown", this.handlePointerDown, this);
    this.input.on("pointermove", this.handlePointerMove, this);
    this.input.on("pointerup", this.handlePointerUp, this);
    this.input.on("pointerupoutside", this.handlePointerUp, this);
    window.addEventListener("blur", this.clearKeys);
  }

  private readonly clearKeys = (): void => {
    this.keyLeft = false;
    this.keyRight = false;
  };

  private handleKeyDown(event: KeyboardEvent): void {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) return;

    if (event.code === "KeyH") {
      if (event.repeat) return;
      event.preventDefault();
      if (this.shell.isDialogOpen("help")) this.shell.hideDialog("help");
      else this.hooks.onHelp();
      return;
    }
    if (event.code === "KeyC") {
      if (event.repeat || this.shell.isDialogOpen("help")) return;
      event.preventDefault();
      if (this.shell.isDialogOpen("cheats")) this.shell.hideDialog("cheats");
      else this.hooks.onCheats();
      return;
    }
    if (event.code === "Enter" && this.shell.isDialogOpen("result")) {
      if (!event.repeat) {
        event.preventDefault();
        this.confirmResult();
      }
      return;
    }
    if (this.shell.isDialogOpen()) return;

    switch (event.code) {
      case "ArrowLeft":
      case "KeyA":
        event.preventDefault();
        this.keyLeft = true;
        break;
      case "ArrowRight":
      case "KeyD":
        event.preventDefault();
        this.keyRight = true;
        break;
      case "KeyR":
        if (!event.repeat) {
          event.preventDefault();
          this.restartLevel();
        }
        break;
      case "ArrowUp":
      case "ArrowDown":
      case "Space":
        event.preventDefault();
        break;
      default:
        break;
    }
  }

  private handleKeyUp(event: KeyboardEvent): void {
    switch (event.code) {
      case "ArrowLeft":
      case "KeyA":
        this.keyLeft = false;
        break;
      case "ArrowRight":
      case "KeyD":
        this.keyRight = false;
        break;
      default:
        break;
    }
  }

  private handlePointerDown(pointer: Phaser.Input.Pointer): void {
    if (!pointer.leftButtonDown()) return;
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    this.dragging = true;
    this.aimAt(pointer);
  }

  private handlePointerMove(pointer: Phaser.Input.Pointer): void {
    if (!this.dragging) return;
    this.aimAt(pointer);
  }

  private readonly handlePointerUp = (): void => {
    if (!this.dragging) return;
    this.dragging = false;
    this.session.aim(null);
  };

  private aimAt(pointer: Phaser.Input.Pointer): void {
    const point = this.pointerToWorld(pointer);
    if (!point) return;
    this.session.aim(clamp(point.x, 26, TRACK_W - 26));
  }

  private pointerToWorld(pointer: Phaser.Input.Pointer): { x: number; y: number } | null {
    const { originX, originY, scale } = this.metrics;
    const x = (pointer.x - originX) / scale;
    const y = (pointer.y - originY) / scale;
    if (x < 0 || x > TRACK_W || y < 0 || y > VIEW_H) return null;
    return { x, y };
  }

  private confirmResult(): void {
    const result = this.session.result;
    if (!result || !this.shell.isDialogOpen("result")) return;
    if (result.won && !result.cheated) this.nextLevel();
    else this.retryLevel();
  }

  /* --------------------------------- layout ---------------------------------- */

  private readonly layout = (): void => {
    const { width, height } = this.scale;
    const margin = 8;

    this.padVisible =
      typeof matchMedia === "function" &&
      (matchMedia("(pointer: coarse)").matches ||
        matchMedia("(max-width: 639px)").matches ||
        matchMedia("(max-height: 480px)").matches);
    this.shell.setPadsVisible(this.padVisible);
    // Only landscape overlays the pad on the canvas; portrait keeps a footer.
    const padReserve =
      this.padVisible && height < width ? Math.min(90, Math.round(height * 0.18)) : 0;

    const availableW = Math.max(120, width - margin * 2);
    const availableH = Math.max(160, height - margin * 2 - padReserve);
    const scale = clamp(
      Math.min(
        (availableW - FRAME * 2 - WELL_BORDER * 2) / TRACK_W,
        (availableH - OVERHEAD) / VIEW_H,
      ),
      0.15,
      2.4,
    );

    const wellW = Math.round(TRACK_W * scale);
    const wellH = Math.round(VIEW_H * scale);
    const winW = wellW + FRAME * 2 + WELL_BORDER * 2;
    const winH = OVERHEAD + wellH;
    const winX = Math.round((width - winW) / 2);
    const winY = Math.round(
      margin + Math.max(0, (height - margin * 2 - padReserve - winH) / 2),
    );
    this.winBox = { x: winX, y: winY, w: winW, h: winH };

    const innerX = winX + FRAME;
    const innerW = winW - FRAME * 2;
    const hudY = winY + 3 + TITLE_H + GAP;
    const crowdW = Math.round(innerW * 0.38);
    const bossW = Math.round(innerW * 0.24);
    const weaponW = innerW - crowdW - bossW - 4;
    this.hudBoxes = {
      crowd: { x: innerX, y: hudY, w: crowdW, h: HUD_ROW_H },
      boss: { x: innerX + crowdW + 2, y: hudY, w: bossW, h: HUD_ROW_H },
      weapon: { x: innerX + crowdW + bossW + 4, y: hudY, w: weaponW, h: HUD_ROW_H },
      progress: { x: innerX, y: hudY + HUD_ROW_H + 4, w: innerW, h: PROGRESS_H },
    };

    const wellLeft = innerX + WELL_BORDER;
    const wellTop = hudY + HUD_ROW_H + 4 + PROGRESS_H + GAP + WELL_BORDER;
    this.metrics = { originX: wellLeft, originY: wellTop, scale };
    this.statusBox = {
      x: innerX,
      y: wellTop + wellH + WELL_BORDER + GAP,
      w: innerW,
      h: STATUS_H,
    };

    this.desk?.setPosition(0, 0).setSize(width, height);
    this.world?.setPosition(wellLeft, wellTop);
    this.world?.setScale(scale);

    const titleMid = winY + 3 + Math.floor(TITLE_H / 2);
    this.titleText?.setPosition(winX + FRAME + 14, titleMid);
    this.levelText?.setPosition(winX + winW - FRAME - 4, titleMid);

    const wells = this.hudBoxes;
    this.crowdHudLabel?.setPosition(wells.crowd.x + 4, wells.crowd.y + 2);
    this.crowdHudValue?.setPosition(wells.crowd.x + 4, wells.crowd.y + 10);
    this.bossHudLabel?.setPosition(wells.boss.x + 4, wells.boss.y + 2);
    this.bossHudValue?.setPosition(wells.boss.x + 4, wells.boss.y + 10);
    this.weaponHudLabel?.setPosition(wells.weapon.x + 4, wells.weapon.y + 2);
    this.weaponHudValue?.setPosition(wells.weapon.x + 4, wells.weapon.y + 18);
    this.trackHudLabel?.setPosition(wells.progress.x + 4, wells.progress.y + 3);
    this.trackHudValue?.setPosition(wells.progress.x + wells.progress.w - 4, wells.progress.y + 3);
    this.statusLine?.setPosition(this.statusBox.x + 5, this.statusBox.y + 4);
    this.hintLine?.setPosition(this.statusBox.x + this.statusBox.w - 5, this.statusBox.y + 4);
    this.levelText?.setVisible(winW >= 250);
    this.hintLine?.setVisible(this.statusBox.w >= 170);

    this.drawChrome();
    this.drawMask();
    this.drawStatic();
    this.draw();
    this.updateHud();
  };

  /** Clips the scaled track to the play well so sprites never touch the chrome. */
  private drawMask(): void {
    const mask = this.maskG;
    if (!mask) return;
    const { originX, originY, scale } = this.metrics;
    mask.clear();
    mask.fillStyle(0xffffff, 1);
    mask.fillRect(
      originX,
      originY,
      Math.round(TRACK_W * scale),
      Math.round(VIEW_H * scale),
    );
  }

  /* -------------------------------- text setup ------------------------------- */

  private createTexts(): void {
    this.gateLabels = [];
    for (let index = 0; index < MAX_GATES; index += 1) {
      this.gateLabels.push({
        left: this.makeWorldText(24, WHITE, { family: "display", bold: true }),
        right: this.makeWorldText(24, WHITE, { family: "display", bold: true }),
        weapon: this.makeWorldText(12, GOLD, { bold: true }),
      });
    }

    this.enemyLabels = [];
    for (let index = 0; index < MAX_ENEMIES; index += 1) {
      this.enemyLabels.push({
        count: this.makeWorldText(14, WHITE, { bold: true }),
        icon: this.makeWorldText(12, GOLD, { bold: true }),
      });
    }

    this.bossCount = this.makeWorldText(24, WHITE, { family: "display" });
    this.bossLabel = this.makeWorldText(12, GOLD, { bold: true });
    this.bossTypeText = this.makeWorldText(12, WHITE, { bold: true });
    this.crowdCount = this.makeWorldText(24, WHITE, { family: "display" });
    this.finishText = this.makeWorldText(12, GOLD, { bold: true });
    this.finishText.setText("FINISH");

    this.countText = this.add
      .text(0, 0, "", {
        ...pixelTextStyle(32, hex(WHITE), { family: "display" }),
        backgroundColor: hex(TITLE),
        padding: { left: 10, right: 10, top: 2, bottom: 2 },
      })
      .setOrigin(0.5);
    this.world?.add(this.countText);

    this.fxTexts = [];
    for (let index = 0; index < MAX_FX_TEXTS; index += 1) {
      const text = this.makeWorldText(14, WHITE, { bold: true });
      text.setVisible(false);
      this.fxTexts.push({ text, life: 0 });
    }

    this.titleText = this.makeUiText(12, WHITE, 0, 0.5, { bold: true }).setText("COUNT MASTER");
    this.levelText = this.makeUiText(12, GOLD, 1, 0.5, { bold: true });

    this.crowdHudLabel = this.makeUiText(12, CHROME_DARK, 0, 0, { bold: true }).setText("CROWD");
    this.crowdHudValue = this.makeUiText(32, INK, 0, 0, { family: "display" }).setText("0");
    this.bossHudLabel = this.makeUiText(12, CHROME_DARK, 0, 0, { bold: true }).setText("BOSS");
    this.bossHudValue = this.makeUiText(32, INK, 0, 0, { family: "display" }).setText("0");
    this.weaponHudLabel = this.makeUiText(12, CHROME_DARK, 0, 0, { bold: true }).setText("WEAPON");
    this.weaponHudValue = this.makeUiText(16, TITLE, 0, 0, { bold: true }).setText("NONE");
    this.trackHudLabel = this.makeUiText(12, CHROME_DARK, 0, 0, { bold: true }).setText("TRACK");
    this.trackHudValue = this.makeUiText(12, INK, 1, 0, { bold: true }).setText("0/0");
    this.statusLine = this.makeUiText(12, INK, 0, 0).setText("Ready");
    this.hintLine = this.makeUiText(12, CHROME_DARK, 1, 0).setText("DRAG TO STEER");
  }

  private makeWorldText(
    size: PixelTextSize,
    color: number,
    options: { family?: "ui" | "display"; bold?: boolean } = {},
  ): Phaser.GameObjects.Text {
    const text = this.add
      .text(0, 0, "", pixelTextStyle(size, hex(color), options))
      .setOrigin(0.5);
    this.world?.add(text);
    return text;
  }

  private makeUiText(
    size: PixelTextSize,
    color: number,
    originX = 0,
    originY = 0,
    options: { family?: "ui" | "display"; bold?: boolean } = {},
  ): Phaser.GameObjects.Text {
    return this.add
      .text(0, 0, "", pixelTextStyle(size, hex(color), options))
      .setOrigin(originX, originY)
      .setDepth(5);
  }

  /* ------------------------------ window chrome ------------------------------ */

  private drawChrome(): void {
    const g = this.chromeG;
    const win = this.winBox;
    if (!g || win.w <= 0) return;
    g.clear();

    hardShadow(g, win.x, win.y, win.w, win.h, 3);
    bevelRect(g, win.x, win.y, win.w, win.h, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });

    // Title bar: navy strip with a 1px deep edge, no decorative controls.
    pixelRect(g, win.x + 3, win.y + 3, win.w - 6, TITLE_H, TITLE);
    pixelRect(g, win.x + 3, win.y + 3 + TITLE_H - 1, win.w - 6, 1, TITLE_DEEP);
    stampSprite(
      g,
      CROWD_ICON,
      { W: CHROME_LIGHT },
      win.x + FRAME + 5,
      win.y + 3 + Math.floor(TITLE_H / 2),
      1,
    );

    // HUD and status fields: sunken white wells with 2px borders.
    const wells = this.hudBoxes;
    for (const box of [wells.crowd, wells.boss, wells.weapon, wells.progress, this.statusBox]) {
      if (box.w <= 0) continue;
      wellRect(g, box.x, box.y, box.w, box.h, VGA.white, {
        light: CHROME_LIGHT,
        dark: CHROME_DARK,
        thickness: 2,
      });
    }

    // Play well: the black screen the runner lives on.
    const { originX, originY, scale } = this.metrics;
    const wellW = Math.round(TRACK_W * scale);
    const wellH = Math.round(VIEW_H * scale);
    wellRect(
      g,
      originX - WELL_BORDER,
      originY - WELL_BORDER,
      wellW + WELL_BORDER * 2,
      wellH + WELL_BORDER * 2,
      WELL,
      { light: CHROME_LIGHT, dark: CHROME_DARK, thickness: 2 },
    );

    // A light lip under the title bar keeps the chrome reading as raised.
    pixelRect(g, win.x + 3, win.y + 3 + TITLE_H, win.w - 6, 1, CHROME_LIGHT);
  }

  private drawHudMeter(): void {
    const g = this.hudG;
    if (!g) return;
    g.clear();
    const box = this.hudBoxes.progress;
    if (box.w <= 0) return;
    const run = this.session.run;
    const fraction = clamp(run.runner.dist / Math.max(1, run.course.len), 0, 1);
    const barX = box.x + 42;
    const barW = Math.max(8, box.w - 42 - 64);
    const barY = box.y + 6;
    pixelRect(g, barX, barY, barW, 6, MIX.deepGray);
    const segment = 4;
    const segments = Math.max(1, Math.floor(barW / segment));
    const filled = Math.min(segments, Math.round(fraction * segments));
    for (let index = 0; index < filled; index += 1) {
      pixelRect(g, barX + index * segment, barY, segment - 1, 6, fraction >= 1 ? VGA.green : TITLE);
    }
    // Boss marker at the end of the track.
    pixelRect(g, barX + barW - 2, barY - 2, 2, 10, VGA.red);
  }

  /* ------------------------------ track rendering ---------------------------- */

  private drawStatic(): void {
    const g = this.staticG;
    if (!g) return;
    g.clear();

    pixelRect(g, 0, 0, TRACK_W, VIEW_H, WELL);

    // Side rails: navy dither with silver posts, never a smooth wall.
    const rail = 10;
    ditherFill(g, 0, 0, rail, VIEW_H, TITLE, TITLE_DEEP, DITHER.check50, 2);
    ditherFill(g, TRACK_W - rail, 0, rail, VIEW_H, TITLE, TITLE_DEEP, DITHER.check50, 2);
    pixelRect(g, rail, 0, 2, VIEW_H, MIX.inkMuted);
    pixelRect(g, TRACK_W - rail - 2, 0, 2, VIEW_H, MIX.inkMuted);
    for (let y = 0; y < VIEW_H; y += 48) {
      pixelRect(g, 0, y, rail, 2, CHROME);
      pixelRect(g, TRACK_W - rail, y, rail, 2, CHROME);
      pixelRect(g, 0, y + 2, rail, 2, MIX.inkMuted);
      pixelRect(g, TRACK_W - rail, y + 2, rail, 2, MIX.inkMuted);
    }

    // Centre lane dashes and a start grid at the bottom of the well.
    for (let y = 12; y < VIEW_H; y += 32) {
      pixelRect(g, Math.round(TRACK_W / 2) - 1, y, 2, 12, MIX.deepGray);
    }
    for (let x = rail + 6, k = 0; x < TRACK_W - rail - 6; x += 14, k += 1) {
      pixelRect(g, x, VIEW_H - 10, 10, 4, k % 2 ? MIX.deepGray : MIX.inkMuted);
    }
  }

  private draw(): void {
    const g = this.dynG;
    if (!g) return;
    const run = this.session.run;
    const runner = run.runner;
    const course = run.course;
    g.clear();

    // Distance markers: dotted ruler lines receding up the lane.
    for (let dd = 250; dd < course.len; dd += 250) {
      const y = Math.round(entityY(dd, runner.dist));
      if (y < -20 || y > VIEW_H + 20) continue;
      for (let x = 16; x < TRACK_W - 16; x += 16) {
        pixelRect(g, x, y, 8, 2, MIX.deepGray);
      }
    }

    this.drawFinish(g);
    this.drawGates(g);
    this.drawObstacles(g);
    this.drawEnemies(g);
    this.drawBoss(g);
    this.drawCrowd(g);
    this.drawAttacks(g);
    this.drawParticles(g);
    this.drawCountdown();
    this.drawHudMeter();
  }

  private drawFinish(g: Phaser.GameObjects.Graphics): void {
    const run = this.session.run;
    const y = Math.round(entityY(run.course.len, run.runner.dist));
    if (y < -20 || y > VIEW_H + 20) {
      this.finishText?.setVisible(false);
      return;
    }
    const left = 12;
    const right = TRACK_W - 12;
    for (let bx = left, k = 0; bx < right; bx += 12, k += 1) {
      const width = Math.min(12, right - bx);
      pixelRect(g, bx, y - 5, width, 10, k % 2 ? WHITE : WELL);
      pixelRect(g, bx, y - 5, width, 1, k % 2 ? CHROME_LIGHT : MIX.inkMuted);
    }
    pixelRect(g, left, y - 7, right - left, 2, CHROME);
    pixelRect(g, left, y + 5, right - left, 2, CHROME_DARK);
    this.finishText?.setVisible(true).setPosition(Math.round(TRACK_W / 2), y - 16);
  }

  private drawGates(g: Phaser.GameObjects.Graphics): void {
    const run = this.session.run;
    const runner = run.runner;
    const cx = TRACK_W / 2;

    run.course.gates.forEach((gate, index) => {
      const labels = this.gateLabels[index];
      if (!labels) return;
      const y = entityY(gate.d, runner.dist);
      if (y < -80 || y > VIEW_H + 40) {
        labels.left.setVisible(false);
        labels.right.setVisible(false);
        labels.weapon.setVisible(false);
        return;
      }
      const done = index < runner.gateIdx;
      const sc = this.depth(y);
      const sx = (x: number): number => Math.round(cx + (x - cx) * sc);
      const gateH = Math.max(10, Math.round(70 * sc));
      const panelW = Math.max(8, Math.round((cx - 12) * sc));
      const top = Math.round(y - gateH / 2);

      this.drawGatePanel(g, sx(6), top, panelW, gateH, gate.left, done, sc);
      this.drawGatePanel(g, sx(cx + 6), top, panelW, gateH, gate.right, done, sc);

      // Centre post: a sunken groove rather than a rounded pillar.
      const postW = Math.max(2, Math.round(6 * sc));
      const postH = Math.max(8, Math.round(76 * sc));
      const postX = Math.round(cx - postW / 2);
      const postY = Math.round(y - postH / 2);
      pixelRect(g, postX, postY, postW, postH, TITLE_DEEP);
      pixelRect(g, postX + 1, postY, Math.max(1, postW - 2), postH, MIX.inkMuted);

      labels.left
        .setVisible(true)
        .setPosition(sx(cx / 2), Math.round(y))
        .setText(gate.left)
        .setAlpha(done ? 0.45 : 1);
      labels.right
        .setVisible(true)
        .setPosition(sx(cx * 1.5), Math.round(y))
        .setText(gate.right)
        .setAlpha(done ? 0.45 : 1);

      if (gate.weapon && !done) {
        const wx = isGoodOp(gate.left) ? sx(cx / 2) : sx(cx * 1.5);
        const wy = Math.round(top - 9);
        bevelRect(g, Math.round(wx - 22), wy - 7, 44, 14, {
          fill: GOLD,
          light: WHITE,
          dark: MIX.deepOlive,
          thickness: 1,
        });
        labels.weapon
          .setVisible(true)
          .setPosition(wx, wy)
          .setText(gate.weapon.toUpperCase())
          .setAlpha(1);
      } else {
        labels.weapon.setVisible(false);
      }
    });

    for (let index = run.course.gates.length; index < this.gateLabels.length; index += 1) {
      const labels = this.gateLabels[index];
      labels?.left.setVisible(false);
      labels?.right.setVisible(false);
      labels?.weapon.setVisible(false);
    }
  }

  /** One gate side as a chunky keycap; passed gates stay pressed (sunken). */
  private drawGatePanel(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    w: number,
    h: number,
    op: string,
    done: boolean,
    sc: number,
  ): void {
    const good = isGoodOp(op);
    const face = good ? GOOD : BAD;
    const light = good ? GOOD_LIGHT : BAD_LIGHT;
    const dark = good ? GOOD_DARK : BAD_DARK;
    const t = Math.max(1, Math.round(3 * sc));

    if (done) {
      bevelRect(g, x, y, w, h, {
        fill: MIX.inkMuted,
        light,
        dark,
        thickness: t,
        raised: false,
      });
      ditherFill(g, x + t, y + t, w - t * 2, h - t * 2, MIX.inkMuted, dark, DITHER.check25, 2);
      return;
    }

    hardShadow(g, x, y, w, h, Math.max(1, Math.round(3 * sc)));
    bevelRect(g, x, y, w, h, { fill: face, light, dark, thickness: t });
    pixelRect(g, x + t, y + t, w - t * 2, Math.max(1, Math.round(3 * sc)), light);
    pixelRect(
      g,
      x + t,
      y + h - t - Math.max(1, Math.round(2 * sc)),
      w - t * 2,
      Math.max(1, Math.round(2 * sc)),
      dark,
    );
  }

  private depth(y: number): number {
    return clamp((y + 140) / (CROWD_Y + 140), 0.42, 1.12);
  }

  private drawObstacles(g: Phaser.GameObjects.Graphics): void {
    const run = this.session.run;
    const runner = run.runner;
    for (const obstacle of run.course.obstacles) {
      const y = entityY(obstacle.d, runner.dist);
      if (y < -50 || y > VIEW_H + 50) continue;
      const sc = this.depth(y);
      const angle = (((run.t * (obstacle.type === "spinner" ? 360 : 200)) % 360) * Math.PI) / 180;

      // Chrome post.
      const postW = Math.max(2, Math.round(10 * sc));
      bevelRect(g, Math.round(obstacle.x - postW / 2), Math.round(y - 35 * sc), postW, Math.round(70 * sc), {
        fill: CHROME,
        light: CHROME_LIGHT,
        dark: CHROME_DARK,
        thickness: 1,
      });

      if (obstacle.type === "spinner") {
        for (let blade = 0; blade < 4; blade += 1) {
          const a = angle + (blade * Math.PI) / 2;
          const tipX = obstacle.x + Math.cos(a) * 38 * sc;
          const tipY = y + Math.sin(a) * 38 * sc;
          const px = Math.cos(a + Math.PI / 2) * 8 * sc;
          const py = Math.sin(a + Math.PI / 2) * 8 * sc;
          fillPolygon(
            g,
            [
              [Math.round(obstacle.x), Math.round(y)],
              [Math.round(tipX + px), Math.round(tipY + py)],
              [Math.round(tipX - px), Math.round(tipY - py)],
            ],
            HAZARD,
          );
          pixelRect(g, Math.round(tipX) - 1, Math.round(tipY) - 1, Math.max(2, Math.round(3 * sc)), Math.max(2, Math.round(3 * sc)), HAZARD_LIGHT);
        }
      } else {
        const dx = Math.cos(angle) * 45 * sc;
        const dy = Math.sin(angle) * 45 * sc;
        pixelLine(
          g,
          obstacle.x - dx,
          y - dy,
          obstacle.x + dx,
          y + dy,
          MIX.brown,
          Math.max(2, Math.round(8 * sc)),
        );
        const hx = obstacle.x + dx;
        const hy = y + dy;
        const hw = Math.max(4, Math.round(16 * sc));
        const hh = Math.max(3, Math.round(10 * sc));
        bevelRect(g, Math.round(hx - hw / 2), Math.round(hy - hh / 2), hw, hh, {
          fill: CHROME,
          light: CHROME_LIGHT,
          dark: CHROME_DARK,
          thickness: 1,
        });
      }

      // Hub.
      const hub = Math.max(2, Math.round(8 * sc));
      pixelEllipse(g, obstacle.x, y, hub, hub, MIX.deepGray);
      pixelEllipseOutline(g, obstacle.x, y, hub, hub, HAZARD_LIGHT, Math.max(1, Math.round(2 * sc)));
    }
  }

  private drawEnemies(g: Phaser.GameObjects.Graphics): void {
    const run = this.session.run;
    const runner = run.runner;
    const cx = TRACK_W / 2;

    run.course.enemies.forEach((enemy, index) => {
      const labels = this.enemyLabels[index];
      if (!labels) return;
      const y = entityY(enemy.d, runner.dist);
      if (index < runner.enemyIdx || y < -100 || y > VIEW_H + 60) {
        labels.count.setVisible(false);
        labels.icon.setVisible(false);
        return;
      }
      const sc = this.depth(y);
      const show = Math.min(enemy.n, 20);
      const skin = ENEMY_SKINS[enemy.type];
      const cell = Math.max(1, Math.round(1.5 * sc));
      for (let k = 0; k < show; k += 1) {
        const row = Math.floor(k / 5);
        const col = k % 5;
        const ex = cx + ((col - 2) * 15 + (row % 2 ? 5 : -3)) * sc;
        const ey = y + (10 + row * 13) * sc;
        stampSprite(
          g,
          IMP_SPRITE,
          { X: skin.base, x: skin.dark, E: WHITE, P: VGA.black },
          ex,
          ey,
          cell,
        );
      }

      // Count plate: a small navy nameplate above the squad.
      bevelRect(g, Math.round(cx - 23), Math.round(y - 34), 46, 16, {
        fill: TITLE,
        light: CHROME_LIGHT,
        dark: TITLE_DEEP,
        thickness: 1,
      });
      labels.count.setVisible(true).setPosition(cx - 10, y - 26).setText(String(enemy.n));
      labels.icon
        .setVisible(true)
        .setPosition(cx + 9, y - 26)
        .setText(enemy.type === "armored" ? "ARM" : enemy.type === "ranged" ? "RNG" : "MEL");
    });

    for (let index = run.course.enemies.length; index < this.enemyLabels.length; index += 1) {
      const labels = this.enemyLabels[index];
      labels?.count.setVisible(false);
      labels?.icon.setVisible(false);
    }
  }

  private drawBoss(g: Phaser.GameObjects.Graphics): void {
    const run = this.session.run;
    const runner = run.runner;
    const hide = (): void => {
      this.bossCount?.setVisible(false);
      this.bossLabel?.setVisible(false);
      this.bossTypeText?.setVisible(false);
    };
    if (!runner.alive || runner.finished) {
      hide();
      return;
    }
    const y = entityY(run.course.len, runner.dist);
    if (y <= -100 || y >= VIEW_H + 100) {
      hide();
      return;
    }
    const sc = this.depth(y);
    const cx = TRACK_W / 2;
    const bossSize = (30 + Math.sin(run.t * 2) * 3) * sc;
    const color = this.bossColor(run.course.bossType);

    // Dithered aura instead of an alpha glow.
    ditherEllipse(g, cx, y, Math.round(bossSize + 14 * sc), Math.round(bossSize + 14 * sc), color, {
      cellX: 4,
      cellY: 2,
    });
    const spriteScale = Math.max(1, Math.round(2 * sc));
    stampSprite(g, BOSS_SPRITE, this.bossPalette(run.course.bossType), cx, y, spriteScale);

    bevelRect(g, Math.round(cx - 26), Math.round(y - 13), 52, 26, {
      fill: WELL,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    this.bossCount?.setVisible(true).setPosition(cx, y).setText(String(run.course.boss));
    this.bossLabel
      ?.setVisible(true)
      .setPosition(cx, Math.round(y - bossSize - 18))
      .setText("BOSS");
    this.bossTypeText
      ?.setVisible(true)
      .setPosition(cx, Math.round(y - bossSize - 6))
      .setText(run.course.bossType.toUpperCase());
  }

  private bossColor(type: BossType): number {
    const raw = type === "fire" ? VGA.red : type === "ice" ? VGA.cyan : VGA.purple;
    return snapToPalette(raw);
  }

  private bossPalette(type: BossType): Record<string, number> {
    if (type === "fire") {
      return { X: VGA.red, x: MIX.deepMaroon, G: VGA.yellow, E: WHITE, P: VGA.black };
    }
    if (type === "ice") {
      return { X: VGA.cyan, x: VGA.navy, G: WHITE, E: WHITE, P: VGA.navy };
    }
    return { X: VGA.purple, x: MIX.deepPurple, G: VGA.magenta, E: VGA.yellow, P: VGA.black };
  }

  private drawCrowd(g: Phaser.GameObjects.Graphics): void {
    const run = this.session.run;
    const runner = run.runner;

    if (!runner.alive) {
      this.crowdCount?.setVisible(false);
      pixelLine(g, runner.x - 14, CROWD_Y - 14, runner.x + 14, CROWD_Y + 14, VGA.red, 4);
      pixelLine(g, runner.x + 14, CROWD_Y - 14, runner.x - 14, CROWD_Y + 14, VGA.red, 4);
      return;
    }

    let hitShake = 0;
    const hitAge = run.t - runner.hitT;
    if (hitAge >= 0 && hitAge < 0.35) hitShake = Math.sin(hitAge * 50) * 6 * (1 - hitAge / 0.35);

    let lungeX = 0;
    let attackOffset = 0;
    if (runner.attackAnim && run.t - runner.attackT < 0.5) {
      const age = run.t - runner.attackT;
      const dir = TRACK_W / 2 - runner.x >= 0 ? 1 : -1;
      lungeX = dir * Math.sin(clamp(age / 0.34, 0, 1) * Math.PI) * 17;
      attackOffset = Math.sin(age * Math.PI * 2.5) * 5;
    }

    const show = Math.max(1, Math.min(runner.n, UNIT_SLOTS));
    const weapon = bestWeapon(runner);
    for (let k = 0; k < show; k += 1) {
      const offset = OFFS[k];
      const unit = this.springs[k];
      if (!offset || !unit) continue;
      const ux = Math.round(runner.x + offset[0] + unit.ox + hitShake + lungeX);
      const uy = Math.round(CROWD_Y + offset[1] + unit.oy + attackOffset);
      stampSprite(g, RUNNER_SPRITE, { H: GOLD, B: YOU }, ux, uy, 1);
      if (weapon && (k < 6 || k % 3 === 0)) {
        const sprite = WEAPON_SPRITES[weapon];
        stampSprite(g, sprite.rows, sprite.palette, ux + 6, uy - 6, 1);
      }
    }

    // Count plate above the crowd, the big readout of the run.
    bevelRect(g, Math.round(runner.x - 28), CROWD_Y - 42, 56, 24, {
      fill: TITLE,
      light: CHROME_LIGHT,
      dark: TITLE_DEEP,
      thickness: 2,
    });
    this.crowdCount
      ?.setVisible(true)
      .setPosition(Math.round(runner.x), CROWD_Y - 30)
      .setText(String(runner.n));
  }

  private drawAttacks(g: Phaser.GameObjects.Graphics): void {
    const t = this.session.run.t;
    for (let index = this.attacks.length - 1; index >= 0; index -= 1) {
      const attack = this.attacks[index];
      if (!attack) continue;
      const age = t - attack.t;
      if (age > 0.6) {
        this.attacks.splice(index, 1);
        continue;
      }
      const shrink = clamp(1 - age / 0.6, 0, 1);
      if (attack.weapon === "sword") {
        const len = 30 + age * 60;
        pixelLine(
          g,
          attack.x - len / 2,
          attack.y,
          attack.x + len / 2,
          attack.y - len / 2,
          WHITE,
          Math.max(1, Math.round(4 * shrink)),
        );
      } else if (attack.weapon === "spear") {
        pixelLine(g, attack.x, attack.y - 40, attack.x, attack.y + 20, CHROME, Math.max(1, Math.round(3 * shrink)));
        pixelEllipse(
          g,
          attack.x,
          attack.y - 40,
          Math.max(1, Math.round(5 * shrink)),
          Math.max(1, Math.round(5 * shrink)),
          CHROME,
        );
      } else if (attack.weapon === "bow") {
        const dir = attack.x < TRACK_W / 2 ? 1 : -1;
        const arrowX = Math.round(attack.x + dir * age * 130);
        pixelLine(g, arrowX - dir * 15, attack.y, arrowX, attack.y, MIX.brown, 2);
        fillPolygon(
          g,
          [
            [arrowX + dir * 8, attack.y],
            [arrowX - dir * 3, attack.y - 3],
            [arrowX - dir * 3, attack.y + 3],
          ],
          CHROME,
        );
      } else if (attack.weapon === "magic") {
        pixelEllipseOutline(
          g,
          attack.x,
          attack.y,
          Math.round(10 + age * 40),
          Math.round(10 + age * 40),
          VGA.purple,
          Math.max(1, Math.round(3 * shrink)),
        );
      } else {
        pixelEllipseOutline(
          g,
          attack.x,
          attack.y,
          Math.round(5 + age * 15),
          Math.round(5 + age * 15),
          YOU,
          2,
        );
      }
    }
  }

  private drawParticles(g: Phaser.GameObjects.Graphics): void {
    for (const particle of this.particles) {
      const fade = clamp(particle.life / particle.maxLife, 0, 1);
      const size = Math.max(1, Math.round(particle.size * (0.5 + fade * 0.5)));
      if (particle.kind === "spark") {
        pixelLine(
          g,
          particle.x - particle.vx * 0.02,
          particle.y - particle.vy * 0.02,
          particle.x,
          particle.y,
          particle.color,
          Math.max(1, Math.round(size * 0.6)),
        );
      } else if (particle.kind === "star") {
        pixelRect(g, Math.round(particle.x) - size, Math.round(particle.y), size * 3, size, particle.color);
        pixelRect(g, Math.round(particle.x), Math.round(particle.y) - size, size, size * 3, particle.color);
      } else {
        pixelRect(g, Math.round(particle.x), Math.round(particle.y), size, size, particle.color);
      }
    }
  }

  private drawCountdown(): void {
    const run = this.session.run;
    const show =
      !this.shell.isPaused() &&
      !this.shell.isDialogOpen() &&
      (run.phase === "count" || (run.phase === "running" && run.t < COUNTDOWN + 0.6));
    this.countText?.setVisible(show);
    if (!show || !this.countText) return;
    const label =
      run.phase === "count" ? String(Math.max(1, Math.ceil(COUNTDOWN - run.t))) : "GO!";
    this.countText.setText(label).setPosition(Math.round(TRACK_W / 2), 300);
    // Stepped pop: four discrete sizes per count, never a smooth tween.
    const step = Math.floor(clamp((COUNTDOWN - run.t) % 1, 0, 1) * 4) / 4;
    this.countText.setScale(1 + step * 0.25);
  }

  /* -------------------------------- effects ---------------------------------- */

  private handleEvents(events: readonly RunEvent[]): void {
    const runner = this.session.run.runner;
    for (const event of events) {
      if (event.type === "gate") {
        if (event.good) {
          this.impulse(0, 0, 95);
          this.burst(event.x, CROWD_Y - 20, GOLD, 10, "star");
          this.spawnFx(`${event.op} \u2192 ${event.n}`, event.x, CROWD_Y - 55, TEXT_GOOD);
        } else {
          this.impulse(event.x < TRACK_W / 2 ? -1 : 1, 110, 70);
          this.burst(event.x, CROWD_Y - 20, BAD_LIGHT, 8, "spark");
          this.burst(event.x, CROWD_Y, GOLD, 8, "spark");
          this.spawnFx(`${event.op} \u2192 ${event.n}`, event.x, CROWD_Y - 55, TEXT_BAD);
        }
      } else if (event.type === "weapon") {
        this.spawnFx(`+${event.gained} ${event.weapon}!`, event.x, CROWD_Y - 70, TEXT_GOLD);
        this.burst(event.x, CROWD_Y - 40, GOLD, 8, "star");
      } else if (event.type === "obstacle") {
        this.impulse(event.x < runner.x ? -1 : 1, 240, 150);
        this.burst(event.x, CROWD_Y, HAZARD, 16, "spark");
        this.burst(runner.x, CROWD_Y - 20, BAD_LIGHT, 8, "blood");
        this.spawnFx(`-${event.lost}`, runner.x, CROWD_Y - 55, TEXT_BAD);
      } else if (event.type === "enemy") {
        this.attacks.push({
          t: this.session.run.t,
          x: event.x,
          y: event.y,
          weapon: event.weapon,
        });
        this.burst(TRACK_W / 2, event.y, GOLD, 12, "spark");
        if (event.won) {
          this.spawnFx(
            `Won! -${event.enemyN}${event.bonus ? ` (+${event.bonus})` : ""}`,
            event.x,
            CROWD_Y - 55,
            TEXT_GOOD,
          );
          this.burst(TRACK_W / 2, CROWD_Y, BAD_LIGHT, 12, "blood");
          this.impulse(Math.sign(event.x - TRACK_W / 2) * 0.6, 85, 50);
        } else {
          this.spawnFx("Overrun!", event.x, CROWD_Y - 55, TEXT_BAD);
          this.burst(event.x, CROWD_Y, BAD_LIGHT, 18, "blood");
          this.impulse(Math.sign(event.x - TRACK_W / 2), 260, 170);
        }
      } else if (event.type === "combo") {
        this.spawnFx(`${event.combo}x COMBO!`, runner.x, CROWD_Y - 70, TEXT_GOLD);
        this.burst(runner.x, CROWD_Y - 40, GOLD, 10, "star");
      } else if (event.type === "victory") {
        this.burst(TRACK_W / 2, CROWD_Y - 60, GOLD, 30, "star");
        this.burst(TRACK_W / 2, CROWD_Y, GOLD, 20, "star");
      } else if (event.type === "death") {
        this.burst(runner.x, CROWD_Y, BAD_LIGHT, 20, "blood");
      } else if (event.type === "cheat") {
        this.spawnFx(event.label, runner.x, CROWD_Y - 70, TEXT_GOLD);
      }
    }
  }

  private impulse(dirX: number, power: number, lift = 0): void {
    this.springs.forEach((unit, index) => {
      const falloff = 1 - Math.abs(index - 17) / 40;
      const jitter = (((index * 2654435761) >>> 0) % 1000) / 1000;
      unit.vx += dirX * power * (0.7 + jitter * 0.6) * falloff + (jitter - 0.5) * power * 0.35;
      unit.vy -= (lift + jitter * power * 0.45) * falloff;
    });
  }

  private updateSprings(dt: number): void {
    for (const unit of this.springs) {
      unit.vx += (-unit.ox * 72 - unit.vx * 9) * dt;
      unit.vy += (-unit.oy * 72 - unit.vy * 9) * dt;
      unit.ox += unit.vx * dt;
      unit.oy += unit.vy * dt;
    }
  }

  private burst(
    x: number,
    y: number,
    color: number,
    count: number,
    kind: ParticleKind = "circle",
  ): void {
    const snapped = snapToPalette(color);
    for (let index = 0; index < count; index += 1) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 40 + Math.random() * 120;
      const life = 0.5 + Math.random() * 0.6;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - (kind === "star" ? 40 : 0),
        life,
        maxLife: life,
        size: 1.5 + Math.random() * 3,
        color: snapped,
        gravity: kind === "blood" ? 350 : 200,
        kind,
      });
    }
    if (this.particles.length > 220) this.particles.splice(0, this.particles.length - 220);
  }

  private updateParticles(dt: number): void {
    for (let index = this.particles.length - 1; index >= 0; index -= 1) {
      const particle = this.particles[index];
      if (!particle) continue;
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;
      particle.vy += particle.gravity * dt;
      particle.vx *= 0.98;
      particle.vy *= 0.98;
      particle.life -= dt;
      if (particle.life <= 0) this.particles.splice(index, 1);
    }
  }

  private spawnFx(label: string, x: number, y: number, color: string): void {
    const slot = this.fxTexts.find((entry) => entry.life <= 0);
    if (!slot) return;
    slot.life = 1;
    slot.text.setText(label).setColor(color).setPosition(x, y).setAlpha(1).setVisible(true);
  }

  private updateFx(dt: number): void {
    for (const entry of this.fxTexts) {
      if (entry.life <= 0) continue;
      entry.life -= dt;
      entry.text.y -= 20 * dt;
      entry.text.setAlpha(clamp(entry.life, 0, 1));
      if (entry.life <= 0) entry.text.setVisible(false);
    }
  }

  private resetVisuals(): void {
    this.springs = Array.from({ length: UNIT_SLOTS }, () => ({ ox: 0, oy: 0, vx: 0, vy: 0 }));
    this.particles = [];
    this.attacks = [];
    for (const entry of this.fxTexts) {
      entry.life = 0;
      entry.text.setVisible(false);
    }
  }

  /* ----------------------------------- HUD ----------------------------------- */

  private statusLabel(): string {
    const run = this.session.run;
    if (this.shell.isPaused()) return "Paused";
    if (this.shell.isDialogOpen()) return "Menu";
    if (run.phase === "count") return "Starting";
    if (run.phase === "running") return run.t > run.mods.time ? "Time!" : "Racing";
    return run.winner ? "You won!" : "You lost";
  }

  private hintLabel(): string {
    const run = this.session.run;
    if (this.shell.isPaused()) return "P RESUME";
    if (this.shell.isDialogOpen()) return "ESC CLOSE";
    if (run.phase === "count") return "GET READY";
    if (run.phase === "running") return "DRAG \u00b7 \u2190 \u2192";
    return "R RESTART";
  }

  private updateHud(): void {
    const run = this.session.run;
    const runner = run.runner;
    this.shell.setChip("level", run.level > CAMPAIGN_LEVELS ? `${run.level} \u221e` : String(run.level));
    this.shell.setChip("crowd", String(runner.n));
    this.shell.setChip("best", this.session.bestScore > 0 ? String(this.session.bestScore) : "\u2013");
    this.shell.setChip("dist", `${Math.floor(Math.min(runner.dist, run.course.len))}/${run.course.len}`);
    this.shell.setChip("target", String(run.course.boss + 1));
    this.shell.setChip("boss", String(run.course.boss));
    this.shell.setChip("weapon", bestWeapon(runner) ?? "\u2013");
    this.shell.setChip("status", this.statusLabel());

    this.levelText?.setText(run.level > CAMPAIGN_LEVELS ? `LV ${run.level} \u221e` : `LV ${run.level}`);
    this.crowdHudValue?.setText(String(runner.n));
    this.bossHudValue?.setText(String(run.course.boss));
    this.weaponHudValue?.setText((bestWeapon(runner) ?? "none").toUpperCase());
    this.trackHudValue?.setText(
      `${Math.floor(Math.min(runner.dist, run.course.len))}/${run.course.len}`,
    );
    this.statusLine?.setText(this.statusLabel());
    this.hintLine?.setText(this.hintLabel());
    this.drawHudMeter();
  }

  /* --------------------------------- dialogs --------------------------------- */

  private handleResult(result: CountMasterResult): void {
    this.updateHud();
    this.cancelResult();
    this.resultTimer = this.time.delayedCall(450, () => {
      this.resultTimer = null;
      const lines: string[] = [];
      if (result.won) {
        lines.push(
          `Level ${result.level} cleared with ${result.crowd} runners (target ${result.target}).`,
        );
        lines.push(
          result.level >= CAMPAIGN_LEVELS
            ? "Endless generator unlocked."
            : `Next: level ${result.level + 1}.`,
        );
      } else {
        lines.push(
          `Boss ${result.boss} survived: you needed ${result.target} runners and had ${result.crowd}.`,
        );
        if (result.reason) lines.push(result.reason + ".");
      }
      if (result.cheated) lines.push("Assisted run: best score and campaign progress were not saved.");
      else if (result.best) lines.push("New best score!");
      if (result.campaignComplete) lines.push("Campaign complete!");

      const actions: DialogAction[] = [];
      if (result.won) {
        actions.push({ label: "Replay", onClick: () => this.retryLevel() });
        if (!result.cheated) {
          actions.push({
            label: result.level >= CAMPAIGN_LEVELS ? "Enter endless" : "Next level",
            variant: "primary",
            onClick: () => this.nextLevel(),
          });
        }
      } else {
        actions.push({ label: "New run", onClick: () => this.newRun() });
        actions.push({ label: "Race again", variant: "primary", onClick: () => this.retryLevel() });
      }

      this.shell.showDialog("result", {
        title: result.won ? "Victory!" : "Defeat",
        body: lines.join(" "),
        actions,
      });
    });
  }

  private cancelResult(): void {
    this.resultTimer?.remove(false);
    this.resultTimer = null;
  }
}
