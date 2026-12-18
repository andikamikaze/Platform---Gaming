/*
 * Phaser view for Haunted House. All rules live in logic.ts/session.ts; this
 * file draws the side-view house with the shared VGA pixel kit and turns
 * pointer/keyboard/pad input into interactions.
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
import type { GameShell } from "../../shell/GameShell";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import { CAMPAIGN_LEVELS } from "./levels";
import {
  HauntedSession,
  formatTime,
  levelLabel,
  type CheatKey,
  type HauntedTarget,
} from "./session";
import {
  FLOOR_Y,
  ROOM_H,
  STAIR_HALF,
  WORLD_H,
  type HauntedDoor,
  type HauntedFloor,
  type HauntedItem,
  type HauntedRoom,
  type HauntedStair,
} from "./logic";
import { hauntedZoom } from "./view";

const C = cartridge("haunted-house");

/** Warm candle wax, snapped so ad-hoc hexes never leak into the scene. */
const CANDLE = snapToPalette("#f0c060");

/** Scene-local art roles, all on the VGA/MIX steps. */
const ART = {
  ink: VGA.black,
  panel: VGA.silver,
  panelLight: VGA.white,
  panelDark: MIX.inkMuted,
  well: MIX.night,
  text: VGA.white,
  textMuted: VGA.gray,
  moon: VGA.white,
  moonShade: VGA.silver,
  star: VGA.silver,
  starBright: VGA.white,
  wallDark: VGA.black,
  wallTrim: MIX.inkMuted,
  wainscot: MIX.deepMaroon,
  wainscotLight: MIX.brown,
  wainscotDark: MIX.deepOlive,
  floor: MIX.brown,
  floorDark: MIX.deepOlive,
  floorLight: MIX.brownLight,
  stair: MIX.brown,
  stairLight: MIX.brownLight,
  stairDark: MIX.deepOlive,
  door: MIX.brown,
  doorDark: MIX.deepMaroon,
  doorTrim: MIX.brownLight,
  knob: VGA.yellow,
  furniture: MIX.brown,
  furnitureDark: MIX.deepMaroon,
  furnitureLight: MIX.brownLight,
  cloth: VGA.purple,
  clothDark: MIX.deepPurple,
  metal: VGA.gray,
  lamp: VGA.yellow,
  lampShade: VGA.olive,
  lampDark: MIX.deepOlive,
  switchOn: VGA.yellow,
  switchOff: MIX.inkMuted,
  ghost: VGA.silver,
  ghostShade: VGA.purple,
  ghostEye: MIX.deepNavy,
  player: C.accent,
  playerDark: MIX.deepTeal,
  playerFace: VGA.white,
  playerHat: MIX.deepNavy,
  danger: C.danger,
  reward: C.reward,
  code: VGA.yellow,
  dark: MIX.night,
} as const;

const BOOK_COLORS = [VGA.maroon, VGA.navy, VGA.olive, VGA.purple, VGA.teal] as const;

/*
 * Character art is authored as character grids on the 2px chrome grid and
 * stamped at 2x, so every edge lands on an even pixel:
 * - hero: 16x24 cells (32x48 px) with three leg poses
 * - specter: 16x17 cells (32x34 px) with a two-frame hem wave
 */
const PLAYER_PALETTE: Record<string, number> = {
  H: MIX.brown,
  U: VGA.white,
  F: VGA.white,
  S: ART.player,
  T: MIX.brownLight,
  l: VGA.white,
  t: MIX.deepOlive,
  B: VGA.black,
};

/** Chibi night watch: trapper hat, big scarf, short coat; eye and lantern are nodes. */
const PLAYER_BODY = [
  "................",
  "....HHHHHHHH....",
  "...HHHHHHHHHH...",
  "..UUUUUUUUUUUU..",
  "..HHHHHHHHHHHH..",
  "...HFFFFFFFFH...",
  "...HFFFFFFFFH...",
  "...HFFFFFFFFH...",
  "....FFFFFFFF....",
  ".....FFFFFF.....",
  "....SSSSSSSS....",
  "...SSSSSSSSSS...",
  "..SSTTTTTTTT....",
  "..SSTTTTTTTTT...",
  "..TTTTTTTTTTTT..",
  "..TTlTTTTTTlTT..",
  "..TTTTTTTTTTTT..",
  "..TTTTTTTTTTTT..",
  "...TTTTTTTTTT...",
  "....TTTTTTTT....",
] as const;

/** Idle, step left, step right. */
const PLAYER_LEGS: readonly (readonly string[])[] = [
  ["....tt....tt....", "....tt....tt....", "...BBB....BBB...", "................"],
  ["....tt....tt....", "...tt......tt...", "..BBB......BBB..", "................"],
  ["....tt....tt....", ".....tt....tt...", ".....BBB....BBB.", "................"],
];

const GHOST_PALETTE: Record<string, number> = {
  G: VGA.silver,
  K: VGA.black,
  W: VGA.white,
  L: ART.ghostShade,
};

/** Hooded specter: hollow face, silver cloak; the hem waves between frames. */
const GHOST_BODY = [
  "......GGGG......",
  ".....GGGGGG.....",
  "....GGGGGGGG....",
  "...GGGGGGGGGG...",
  "...GGGGGGGGGG...",
  "..GGGGGGGGGGGG..",
  "..GGKKKKKKKKGG..",
  "..GGKWWKKWWKGG..",
  "..GGKWWKKWWKGG..",
  "..GGKKKKKKKKGG..",
  "..GGGKKKKKKGGG..",
  "..GGGGGGGGGGGG..",
  ".GGGGGGGGGGGGGG.",
  ".GGGGGGGGGGGGGG.",
  ".GLLGGGGGGGGLLG.",
] as const;

const GHOST_FRAMES: readonly (readonly string[])[] = [
  [...GHOST_BODY, ".GG.GGG..GGG.GG.", "..G....GG....G.."],
  [...GHOST_BODY, "GG.GGG..GGG.GG..", ".G....GG....G..."],
];

const DEPTH_LABEL = 45;
const DEPTH_ITEMS = 10;
/* Actors sit above the dark layer so the night overlay never hides them;
 * the additive torch glow still renders above (warmth without washout). */
const DEPTH_ACTORS = 35;
const DEPTH_DARK = 30;
const DEPTH_LIGHT = 40;
/** Interaction outline: above the dark layer so it stays white. */
const DEPTH_FOCUS = 36;
const DEPTH_MINIMAP = 100;
const DEPTH_TOAST = 101;

/** Interaction envelopes (world px) shared by pointer hit-test and focus UI. */
const REACH = {
  item: { halfW: 24, top: 50, bottom: 8, r: 54 },
  switch: { halfW: 20, top: 96, bottom: 48, r: 54 },
  door: { halfW: 20, top: 100, bottom: 8, r: 60 },
  exit: { halfW: 34, top: 130, bottom: 8, r: 80 },
  stair: { halfW: 34, top: 70, bottom: 10, r: 38 },
} as const;

export interface HauntedSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
  onJournal: () => void;
  onKeypad: () => void;
  onResult: () => void;
}

interface HitTarget {
  kind: "item" | "switch" | "door" | "exit" | "stair";
  id: string;
  x: number;
  f: number;
  r: number;
  dir?: "up" | "down";
}

interface HeldKeys {
  left: Phaser.Input.Keyboard.Key;
  right: Phaser.Input.Keyboard.Key;
  up: Phaser.Input.Keyboard.Key;
  down: Phaser.Input.Keyboard.Key;
}

/** Phaser view for haunted-house; rules and campaign state live in logic/session. */
export class HauntedHouseScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: HauntedSceneHooks;
  private readonly session: HauntedSession;

  private worldGfx: Phaser.GameObjects.Graphics | null = null;
  private itemLayer: Phaser.GameObjects.Container | null = null;
  private playerNode: Phaser.GameObjects.Container | null = null;
  private ghostNode: Phaser.GameObjects.Container | null = null;
  private playerEye: Phaser.GameObjects.Rectangle | null = null;
  private playerTorch: Phaser.GameObjects.Graphics | null = null;
  private playerMatch: Phaser.GameObjects.Rectangle | null = null;
  private playerGfx: Phaser.GameObjects.Graphics | null = null;
  private ghostGfx: Phaser.GameObjects.Graphics | null = null;
  private playerFrame = -1;
  private ghostFrame = -1;
  private lastPlayerX = 0;
  private ghostZ: Phaser.GameObjects.Text | null = null;
  private darkGfx: Phaser.GameObjects.Graphics | null = null;
  private lightGfx: Phaser.GameObjects.Graphics | null = null;
  private minimapGfx: Phaser.GameObjects.Graphics | null = null;
  private minimapLetters: Phaser.GameObjects.Text[] = [];
  private roomLabels: Phaser.GameObjects.Text[] = [];
  private toastText: Phaser.GameObjects.Text | null = null;
  private toastBox: Phaser.GameObjects.Graphics | null = null;
  private focusGfx: Phaser.GameObjects.Graphics | null = null;
  private actionGfx: Phaser.GameObjects.Graphics | null = null;
  private actionText: Phaser.GameObjects.Text | null = null;
  private actionRect: { x: number; y: number; w: number; h: number } | null = null;
  private lastFocusKey = "";
  private uiCamera: Phaser.Cameras.Scene2D.Camera | null = null;

  private cursors: Phaser.Types.Input.Keyboard.CursorKeys | null = null;
  private wasd: HeldKeys | null = null;

  private lastRevision = -1;
  private lastHudKey = "";
  private toastT = 0;

  private padValue = "";
  private padMessage = "Enter the 4-digit code.";

  constructor(shell: GameShell, hooks: HauntedSceneHooks) {
    super("haunted-house");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new HauntedSession({
      onHud: () => this.updateHud(),
      onWin: () => this.hooks.onResult(),
      onLose: () => this.hooks.onResult(),
      onToast: (message) => this.showToast(message),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(MIX.night);
    this.worldGfx = this.add.graphics().setDepth(0);
    this.itemLayer = this.add.container(0, 0).setDepth(DEPTH_ITEMS);
    this.focusGfx = this.add.graphics().setDepth(DEPTH_FOCUS);
    this.actionGfx = this.add.graphics().setDepth(DEPTH_FOCUS + 1);
    this.actionText = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(ART.ink), { bold: true }))
      .setOrigin(0.5, 0.5)
      .setDepth(DEPTH_FOCUS + 2)
      .setVisible(false);
    this.ghostNode = this.buildGhost();
    this.playerNode = this.buildPlayer();
    this.darkGfx = this.add.graphics().setDepth(DEPTH_DARK);
    this.lightGfx = this.add.graphics().setDepth(DEPTH_LIGHT);
    this.lightGfx.setBlendMode(Phaser.BlendModes.ADD);
    this.minimapGfx = this.add.graphics().setScrollFactor(0).setDepth(DEPTH_MINIMAP);
    this.toastBox = this.add.graphics().setScrollFactor(0).setDepth(DEPTH_TOAST - 1);
    this.toastText = this.add
      .text(0, 0, "", pixelTextStyle(16, hex(ART.ink), { bold: true }))
      .setOrigin(0.5, 0.5)
      .setScrollFactor(0)
      .setDepth(DEPTH_TOAST)
      .setAlpha(0);
    for (let i = 0; i < 4; i += 1) {
      this.minimapLetters.push(
        this.add
          .text(0, 0, ["A", "U", "G", "B"][i] ?? "", pixelTextStyle(12, hex(ART.textMuted)))
          .setScrollFactor(0)
          .setDepth(DEPTH_MINIMAP + 1),
      );
    }

    this.cameras.main.setBounds(0, 0, this.session.level.worldW, WORLD_H);
    this.cameras.main.startFollow(this.playerNode, false, 0.12, 0.12);
    /* Sit the player slightly below centre so the room above stays in view. */
    this.cameras.main.setFollowOffset(0, 60);

    /* Screen-space UI (minimap, toast) on its own 1x camera so gameplay zoom
     * never scales or shifts it. */
    this.uiCamera = this.cameras.add(0, 0, this.scale.width, this.scale.height);
    this.uiCamera.setZoom(1);
    this.uiCamera.setScroll(0, 0);
    this.syncCameras();

    this.bindInput();
    this.scale.on("resize", this.onResize, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.onResize, this);
      this.input.keyboard?.removeAllListeners();
      this.input.removeAllListeners();
    });

    this.layout();
    this.rebuild();
    /* Onboarding once per browser; H reopens the guide anytime. */
    if (!this.session.helpSeen) {
      this.session.markHelpSeen();
      this.hooks.onHelp();
    }
  }

  update(_time: number, delta: number): void {
    const frozen =
      this.shell.isPaused() || this.shell.isDialogOpen() || this.session.phase !== "playing";

    const interactPressed = this.shell.consumePress(0, "interact");
    const flashPressed = this.shell.consumePress(0, "flash");
    const matchPressed = this.shell.consumePress(0, "match");
    const journalPressed = this.shell.consumePress(0, "journal");
    const hintPressed = this.shell.consumePress(0, "hint");

    if (!frozen) {
      if (interactPressed) this.interactKey();
      if (flashPressed) this.session.toggleFlash();
      if (matchPressed) this.session.strikeMatch();
      if (journalPressed) this.hooks.onJournal();
      if (hintPressed) this.showToast(this.session.hint());
      this.session.setInput({
        l: this.held("left", this.cursors?.left, this.wasd?.left),
        r: this.held("right", this.cursors?.right, this.wasd?.right),
        u: this.held("up", this.cursors?.up, this.wasd?.up),
        d: this.held("down", this.cursors?.down, this.wasd?.down),
      });
      this.session.tick(Math.min(0.05, delta / 1000));
    } else {
      this.session.setInput({ l: 0, r: 0, u: 0, d: 0 });
    }

    this.syncActors();
    this.syncFocus();
    if (this.session.revision !== this.lastRevision) {
      this.redrawWorld();
      this.rebuildItems();
    }
    this.drawLighting();
    this.drawMinimap();
    this.updateHud();
    if (this.toastT > 0) {
      this.toastT = Math.max(0, this.toastT - delta / 1000);
      this.toastText?.setAlpha(Math.min(1, this.toastT / 0.4));
      if (this.toastT === 0) this.toastBox?.clear();
    }
  }

  /* ------------------------------ public API ------------------------------- */

  get cheatState(): Readonly<Record<CheatKey, boolean>> {
    return this.session.cheats;
  }

  get padText(): string {
    return this.padValue;
  }

  get padHint(): string {
    return this.padMessage;
  }

  journalLines(): string[] {
    return this.session.journalLines();
  }

  toggleCheat(key: CheatKey): void {
    this.session.toggleCheat(key);
    this.updateHud();
  }

  addTime(): void {
    this.session.addTime();
    this.updateHud();
  }

  openKeypad(): void {
    this.padValue = "";
    this.padMessage = "Enter the 4-digit code.";
    this.hooks.onKeypad();
  }

  pressPadKey(key: string): void {
    if (key === "clr") {
      this.padValue = "";
      this.padMessage = "Enter the 4-digit code.";
    } else if (key === "ok") {
      if (this.padValue.length !== 4) {
        this.padMessage = "You need all 4 digits.";
      } else {
        const outcome = this.session.enterCode(this.padValue);
        if (outcome === "win") {
          this.shell.hideDialog("keypad");
          return;
        }
        this.padValue = "";
        this.padMessage =
          outcome === "wrong" ? "Wrong code - try again." : "Stand at the front door in the Foyer first.";
      }
    } else if (this.padValue.length < 4) {
      this.padValue += key;
    }
    this.hooks.onKeypad();
  }

  resultInfo(): { win: boolean; title: string; body: string; nextLabel: string | null } {
    const win = this.session.phase === "won";
    const level = this.session.levelNum;
    const best = this.session.bestTime;
    const title = win
      ? level >= 100
        ? `Level ${level} cleared!`
        : `Level ${level} escaped!`
      : "The house kept you";
    const body =
      `${this.session.result} Clues ${this.session.foundCount()}/4 \u00b7 Time ${formatTime(this.session.timeUsed)}` +
      (best ? ` \u00b7 Best ${formatTime(best)}` : "") +
      (this.session.cheatsUsed ? " \u00b7 cheats used (no record)" : "");
    const nextLabel = win ? (level + 1 > 100 ? "Next endless" : "Next level") : null;
    return { win, title, body, nextLabel };
  }

  restartLevel(): void {
    this.shell.hideDialog("result");
    this.session.restart();
    this.rebuild();
  }

  /** Pause menu: wipes progress and starts the campaign over at level 1. */
  newGame(): void {
    for (const name of ["result", "help", "cheats", "journal", "keypad"]) this.shell.hideDialog(name);
    this.session.newGame();
    this.rebuild();
  }

  nextLevel(): void {
    this.shell.hideDialog("result");
    this.session.next();
    this.rebuild();
  }

  /** Loads an arbitrary level for practice; progress is never saved. */
  loadLevel(index: number): void {
    this.shell.hideDialog("result");
    this.session.cheatJump(Math.max(1, Math.floor(index)));
    this.rebuild();
  }

  /** Level block for the shared cheat menu. */
  cheatLevels(): CheatLevelNav {
    const session = this.session;
    return {
      level: session.levelNum,
      hint: `Levels 1-${CAMPAIGN_LEVELS} campaign, 101+ endless. Jumps are practice runs.`,
      select: (level) => this.loadLevel(level),
      next: () => this.loadLevel(session.levelNum + 1),
      prev: () => this.loadLevel(session.levelNum - 1),
    };
  }

  setPaused(paused: boolean): void {
    this.session.setPaused(paused);
    if (paused) {
      this.updateHud();
      this.scene.pause();
    } else {
      this.scene.resume();
    }
  }

  /* -------------------------------- input ---------------------------------- */

  private bindInput(): void {
    const keyboard = this.input.keyboard;
    if (!keyboard) return;
    this.cursors = keyboard.createCursorKeys();
    this.wasd = keyboard.addKeys({ left: "A", right: "D", up: "W", down: "S" }) as unknown as HeldKeys;

    keyboard.on("keydown-E", () => this.interactKey());
    keyboard.on("keydown-F", () => {
      if (this.canAct()) this.session.toggleFlash();
    });
    keyboard.on("keydown-M", () => {
      if (this.canAct()) this.session.strikeMatch();
    });
    keyboard.on("keydown-I", () => {
      if (this.canAct()) this.showToast(this.session.hint());
    });
    keyboard.on("keydown-J", () => {
      if (this.shell.isDialogOpen("journal")) {
        this.shell.hideDialog("journal");
        return;
      }
      if (this.canAct()) this.hooks.onJournal();
    });
    keyboard.on("keydown-H", () => {
      if (this.shell.isDialogOpen("help")) this.shell.hideDialog("help");
      else if (!this.shell.isDialogOpen()) this.hooks.onHelp();
    });
    keyboard.on("keydown-C", () => {
      if (this.shell.isDialogOpen("cheats")) this.shell.hideDialog("cheats");
      else if (!this.shell.isDialogOpen()) this.hooks.onCheats();
    });
    keyboard.on("keydown-R", () => {
      if (!this.shell.isDialogOpen()) this.restartLevel();
    });
    keyboard.on("keydown", (event: KeyboardEvent) => this.onKeypadKey(event));
    this.input.on("pointerdown", (pointer: Phaser.Input.Pointer) => this.onPointerDown(pointer));
  }

  private held(
    control: string,
    ...keys: (Phaser.Input.Keyboard.Key | undefined)[]
  ): number {
    if (this.shell.isControlDown(0, control)) return 1;
    return keys.some((key) => key?.isDown) ? 1 : 0;
  }

  private canAct(): boolean {
    return (
      this.session.phase === "playing" && !this.shell.isPaused() && !this.shell.isDialogOpen()
    );
  }

  private interactKey(): void {
    if (!this.canAct()) return;
    const target = this.session.nearestTarget();
    if (target?.kind === "exit") {
      this.openKeypad();
      return;
    }
    this.session.interact(target?.id ?? null);
  }

  private onKeypadKey(event: KeyboardEvent): void {
    if (!this.shell.isDialogOpen("keypad")) return;
    if (/^[0-9]$/.test(event.key)) {
      event.preventDefault();
      this.pressPadKey(event.key);
    } else if (event.code === "Enter") {
      event.preventDefault();
      this.pressPadKey("ok");
    } else if (event.key === "Backspace") {
      event.preventDefault();
      this.pressPadKey("clr");
    }
  }

  private onPointerDown(pointer: Phaser.Input.Pointer): void {
    if (!this.canAct()) return;
    /* Compute from the gameplay camera: pointer.worldX would use the UI camera. */
    const world = this.cameras.main.getWorldPoint(pointer.x, pointer.y);
    const action = this.actionRect;
    if (
      action &&
      world.x >= action.x - 4 &&
      world.x <= action.x + action.w + 4 &&
      world.y >= action.y - 4 &&
      world.y <= action.y + action.h + 4
    ) {
      this.interactKey();
      return;
    }
    const hit = this.hitTest(world.x, world.y);
    if (!hit) return;
    const player = this.session.player;
    if (player.stair) {
      this.showToast("Finish the stairs first.");
      return;
    }
    if (hit.f !== player.f || Math.abs(hit.x - player.x) > hit.r) {
      this.showToast("Move closer to interact.");
      return;
    }
    if (hit.kind === "exit") {
      this.openKeypad();
      return;
    }
    if (hit.kind === "stair" && hit.dir) {
      this.session.tryStair(hit.id, hit.dir);
      return;
    }
    this.session.interact(hit.id);
  }

  private hitTest(wx: number, wy: number): HitTarget | null {
    const level = this.session.level;
    for (const item of level.items) {
      if (item.taken) continue;
      const y = FLOOR_Y[item.f] ?? FLOOR_Y[0];
      const R = REACH.item;
      if (Math.abs(wx - item.x) < R.halfW && wy > y - R.top && wy < y + R.bottom) {
        return { kind: "item", id: item.id, x: item.x, f: item.f, r: R.r };
      }
    }
    for (const room of level.rooms) {
      if (!room.sw) continue;
      const y = FLOOR_Y[room.f] ?? FLOOR_Y[0];
      const R = REACH.switch;
      if (Math.abs(wx - room.sw.x) < R.halfW && wy > y - R.top && wy < y - R.bottom) {
        return { kind: "switch", id: room.id, x: room.sw.x, f: room.f, r: R.r };
      }
    }
    for (const door of level.doors) {
      const y = FLOOR_Y[door.f] ?? FLOOR_Y[0];
      const R = REACH.door;
      if (Math.abs(wx - door.x) < R.halfW && wy > y - R.top && wy < y + R.bottom) {
        return { kind: "door", id: door.id, x: door.x, f: door.f, r: R.r };
      }
    }
    {
      const y = FLOOR_Y[level.exit.f] ?? FLOOR_Y[0];
      const R = REACH.exit;
      if (Math.abs(wx - level.exit.x) < R.halfW && wy > y - R.top && wy < y + R.bottom) {
        return { kind: "exit", id: "exit", x: level.exit.x, f: level.exit.f, r: R.r };
      }
    }
    for (const stair of level.stairs) {
      const yB = FLOOR_Y[stair.fBot] ?? FLOOR_Y[0];
      const yT = FLOOR_Y[stair.fTop] ?? FLOOR_Y[0];
      const R = REACH.stair;
      if (Math.abs(wx - (stair.x - STAIR_HALF)) < R.halfW && wy > yB - R.top && wy < yB + R.bottom) {
        return { kind: "stair", id: stair.id, dir: "up", x: stair.x - STAIR_HALF, f: stair.fBot, r: R.r };
      }
      if (Math.abs(wx - (stair.x + STAIR_HALF)) < R.halfW && wy > yT - R.top && wy < yT + R.bottom) {
        return { kind: "stair", id: stair.id, dir: "down", x: stair.x + STAIR_HALF, f: stair.fTop, r: R.r };
      }
    }
    return null;
  }

  private onResize(): void {
    this.layout();
  }

  /** Recompute the gameplay zoom and keep the UI camera at screen size. */
  private layout(): void {
    const { width, height } = this.scale;
    this.cameras.main.setZoom(hauntedZoom(width, height));
    this.uiCamera?.setSize(width, height);
    this.positionToast();
  }

  /** World objects render on the main camera; HUD objects on the UI camera. */
  private syncCameras(): void {
    const ui = this.uiCamera;
    if (!ui) return;
    const objects = (
      ...items: (Phaser.GameObjects.GameObject | null)[]
    ): Phaser.GameObjects.GameObject[] =>
      items.filter((item): item is Phaser.GameObjects.GameObject => item !== null);
    this.cameras.main.ignore(
      objects(this.minimapGfx, this.toastBox, this.toastText, ...this.minimapLetters),
    );
    ui.ignore(
      objects(
        this.worldGfx,
        this.focusGfx,
        this.actionGfx,
        this.actionText,
        this.itemLayer,
        this.playerNode,
        this.ghostNode,
        this.darkGfx,
        this.lightGfx,
        ...this.roomLabels,
      ),
    );
  }

  private positionToast(): void {
    const text = this.toastText;
    if (!text) return;
    /* Long messages wrap instead of running off small screens. */
    text.setWordWrapWidth(Math.max(160, this.scale.width - 64));
    text.setPosition(Math.round(this.scale.width / 2), Math.round(this.scale.height / 2));
    this.drawToastBox();
  }

  private drawToastBox(): void {
    const box = this.toastBox;
    const text = this.toastText;
    if (!box || !text || !text.text) return;
    box.clear();
    const width = Math.min(this.scale.width - 16, Math.max(200, Math.round(text.width) + 32));
    const height = Math.max(32, Math.round(text.height) + 16);
    const x = Math.round(this.scale.width / 2 - width / 2);
    const y = Math.round(this.scale.height / 2 - height / 2);
    hardShadow(box, x, y, width, height, 2);
    bevelRect(box, x, y, width, height, {
      fill: ART.panel,
      light: ART.panelLight,
      dark: ART.panelDark,
      thickness: 2,
    });
    text.setPosition(Math.round(this.scale.width / 2), Math.round(this.scale.height / 2));
  }

  private showToast(message: string): void {
    this.toastText?.setText(message).setAlpha(1);
    this.drawToastBox();
    this.toastT = 3.4;
  }

  /* -------------------------------- view ----------------------------------- */

  private rebuild(): void {
    this.lastRevision = -1;
    this.lastHudKey = "";
    this.lastFocusKey = "";
    this.focusGfx?.clear();
    this.actionGfx?.clear();
    this.actionText?.setVisible(false);
    this.actionRect = null;
    this.cameras.main.setBounds(0, 0, this.session.level.worldW, WORLD_H);
    /* Jump straight to the player instead of lerping in from the last level. */
    this.cameras.main.centerOn(
      Math.round(this.session.player.x),
      Math.round(this.session.playerY(this.session.player)),
    );
    this.redrawWorld();
    this.rebuildItems();
    this.syncActors();
    this.drawLighting();
    this.drawMinimap();
    this.updateHud();
  }

  private redrawWorld(): void {
    const g = this.worldGfx;
    if (!g) return;
    this.lastRevision = this.session.revision;
    g.clear();
    const level = this.session.level;

    this.drawSky(g, level.worldW);

    for (const room of level.rooms) this.drawRoom(g, room);
    for (const floor of level.floors) this.drawFloorSlab(g, floor);
    this.drawFacade(g);
    for (const stair of level.stairs) this.drawStair(g, stair);
    for (const door of level.doors) this.drawDoor(g, door);
    this.drawExit(g);

    this.rebuildLabels();
  }

  /** Crimson night with a blood moon; the house covers most of it. */
  private drawSky(g: Phaser.GameObjects.Graphics, worldW: number): void {
    g.fillStyle(MIX.deepMaroon, 1);
    g.fillRect(0, 0, worldW, WORLD_H);
    ditherFill(g, 0, 0, worldW, Math.round(WORLD_H * 0.5), MIX.deepMaroon, MIX.night, DITHER.check50, 4);
    // Stars; the blood moon lives on the additive layer (drawSkyGlow).
    for (let i = 0; i < Math.ceil(worldW / 110) + 1; i += 1) {
      const x = 12 + i * 110 + ((i * 37) % 47);
      const y = 8 + ((i * 53) % 60);
      const bright = i % 3 === 0;
      const color = bright ? ART.starBright : ART.star;
      pixelRect(g, x, y, 1, 1, color);
      if (bright) {
        pixelRect(g, x - 1, y, 3, 1, color);
        pixelRect(g, x, y - 1, 1, 3, color);
      }
    }
  }

  /** Blood moon and bright stars on the additive layer, above the night overlay. */
  private drawSkyGlow(light: Phaser.GameObjects.Graphics): void {
    const worldW = this.session.level.worldW;
    const mx = Math.round(worldW * 0.72);
    const my = 30;
    pixelEllipse(light, mx, my, 34, 30, 0x330000);
    pixelEllipse(light, mx, my, 26, 22, 0x660000);
    ditherFill(light, mx - 16, my - 12, 32, 24, 0x660000, 0xaa0000, DITHER.check25, 4);
    pixelEllipse(light, mx, my, 10, 8, 0xaa0000);
    pixelEllipse(light, mx - 8, my - 4, 5, 4, 0x220000);
    pixelEllipse(light, mx + 9, my + 7, 4, 3, 0x220000);
    for (let i = 0; i < 6; i += 1) {
      const sx = 40 + i * Math.max(1, Math.round(worldW / 7));
      const sy = 12 + ((i * 29) % 40);
      pixelRect(light, sx, sy, 1, 1, 0x555555);
    }
  }

  /** Brick facade, balcony rails and slate roof framing the cross-section. */
  private drawFacade(g: Phaser.GameObjects.Graphics): void {
    const level = this.session.level;
    const worldW = level.worldW;
    const mortar = ART.wallDark;
    const brick = MIX.brown;

    // Slate roof above the attic, chimneys breaking the ridge.
    const roofTop = 44;
    const roofBottom = FLOOR_Y[0] - ROOM_H;
    if (roofBottom > roofTop + 8) {
      pixelRect(g, 0, roofTop, worldW, roofBottom - roofTop, MIX.deepGray);
      for (let row = roofTop + 6; row < roofBottom; row += 6) {
        pixelRect(g, 0, row, worldW, 1, ART.wallDark);
      }
      pixelRect(g, 0, roofTop, worldW, 3, ART.wallTrim);
      pixelRect(g, 0, roofBottom - 2, worldW, 2, ART.wallDark);
      for (const cx of [Math.round(worldW * 0.18), Math.round(worldW * 0.62)]) {
        this.drawBrick(g, cx - 9, roofTop - 20, 18, 22, mortar, brick);
        pixelRect(g, cx - 11, roofTop - 22, 22, 3, ART.wallDark);
      }
    }

    for (const floor of level.floors) {
      const y = floor.y;
      const top = y - ROOM_H;
      const h = ROOM_H + 22;
      // Continuous side columns plus per-floor balcony rails and lit windows.
      this.drawBrick(g, 0, top, floor.x0 - 12, h, mortar, brick);
      this.drawBrick(g, floor.x1 + 12, top, worldW - floor.x1 - 12, h, mortar, brick);
      this.drawRail(g, 2, y - 2, floor.x0 - 14);
      this.drawRail(g, floor.x1 + 14, y - 2, worldW - floor.x1 - 16);
      this.drawFacadeWindow(g, Math.round((floor.x0 - 12) / 2), top + 54);
      this.drawFacadeWindow(g, Math.round((floor.x1 + 12 + worldW) / 2), top + 54);
    }

    // Dark soil under the foundation.
    const soilY = (FLOOR_Y[3] ?? FLOOR_Y[0]) + 50;
    if (soilY < WORLD_H) {
      pixelRect(g, 0, soilY, worldW, WORLD_H - soilY, MIX.deepGray);
      ditherFill(g, 0, soilY, worldW, WORLD_H - soilY, MIX.deepGray, ART.wallDark, DITHER.check50, 2);
    }
  }

  private drawBrick(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    w: number,
    h: number,
    mortar: number,
    brick: number,
  ): void {
    if (w <= 0 || h <= 0) return;
    pixelRect(g, x, y, w, h, brick);
    for (let row = 0; row < h; row += 8) {
      pixelRect(g, x, y + row, w, 1, mortar);
      const offset = ((row / 8) % 2) * 7;
      for (let col = offset; col < w; col += 14) {
        pixelRect(g, x + col, y + row, 1, Math.min(8, h - row), mortar);
      }
    }
  }

  private drawRail(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number): void {
    if (w < 8) return;
    pixelRect(g, x, y - 16, w, 2, ART.metal);
    pixelRect(g, x, y - 2, w, 2, ART.metal);
    for (let px = x; px < x + w; px += 6) {
      pixelRect(g, px, y - 16, 1, 16, ART.wallTrim);
    }
  }

  private drawFacadeWindow(g: Phaser.GameObjects.Graphics, cx: number, top: number): void {
    bevelRect(g, cx - 8, top - 2, 16, 24, {
      fill: ART.wallTrim,
      light: ART.panelLight,
      dark: ART.wallDark,
      thickness: 1,
    });
    wellRect(g, cx - 6, top, 12, 20, MIX.night, { light: ART.wallDark, dark: ART.panelLight });
    ditherFill(g, cx - 5, top + 2, 10, 16, MIX.night, MIX.deepGreen, DITHER.check50, 2);
    pixelRect(g, cx - 5, top + 9, 10, 1, ART.wallTrim);
  }

  private wallColors(room: HauntedRoom): { base: number; stripe: number; trim: number } {
    if (room.type === "Foyer") {
      return { base: MIX.deepMaroon, stripe: VGA.maroon, trim: MIX.brownLight };
    }
    if (room.f >= 3) return { base: MIX.deepGray, stripe: MIX.inkMuted, trim: VGA.gray };
    if (room.f === 2) return { base: MIX.deepOlive, stripe: VGA.olive, trim: MIX.brownLight };
    return { base: MIX.deepPurple, stripe: VGA.purple, trim: VGA.silver };
  }

  private drawRoom(g: Phaser.GameObjects.Graphics, room: HauntedRoom): void {
    const y = FLOOR_Y[room.f] ?? FLOOR_Y[0];
    const top = y - ROOM_H;
    const w = room.x1 - room.x0;
    const { base, stripe, trim } = this.wallColors(room);

    pixelRect(g, room.x0, top, w, ROOM_H, base);
    for (let x = room.x0 + 10; x < room.x1 - 6; x += 18) {
      pixelRect(g, x, top + 6, 2, ROOM_H - 70, stripe);
    }
    if (room.lampOn) {
      ditherFill(g, room.x0 + 2, top + 2, w - 4, 34, base, ART.lampShade, DITHER.check25, 2);
    }

    // Ceiling trim, wainscot and baseboard.
    pixelRect(g, room.x0, top, w, 3, trim);
    pixelRect(g, room.x0, top + 3, w, 2, ART.wallDark);
    const wainTop = y - 42;
    pixelRect(g, room.x0, wainTop, w, 42, ART.wainscot);
    pixelRect(g, room.x0, wainTop, w, 2, ART.wainscotLight);
    pixelRect(g, room.x0, wainTop + 2, w, 2, ART.wainscotDark);
    pixelRect(g, room.x0, y - 8, w, 8, ART.wainscotDark);

    if (room.i > 0) {
      pixelRect(g, room.x0 - 2, top, 4, ROOM_H, ART.wallDark);
      pixelRect(g, room.x0, top, 2, ROOM_H, trim);
    }

    this.drawWallDecor(g, room, top);
    this.drawWindow(g, Math.round((room.x0 + room.x1) / 2), top + 36);
    this.drawFurniture(g, room, y);
    this.drawSwitch(g, room, y);
    this.drawCeilingLamp(g, room, y);
  }

  /** Sparse wall dressing: a framed picture and, in some rooms, a sconce. */
  private drawWallDecor(g: Phaser.GameObjects.Graphics, room: HauntedRoom, top: number): void {
    const w = room.x1 - room.x0;
    if (w < 240) return;
    const seed = room.f * 7 + room.i * 13;
    const frameX = room.x0 + 22 + (seed % 3) * 12;
    const frameY = top + 62 + (seed % 2) * 14;
    const pw = 26;
    const ph = 20;
    bevelRect(g, frameX, frameY, pw + 6, ph + 6, {
      fill: ART.furnitureDark,
      light: ART.furnitureLight,
      dark: ART.ink,
      thickness: 2,
    });
    pixelRect(g, frameX + 3, frameY + 3, pw, ph, MIX.deepNavy);
    const art = BOOK_COLORS[seed % BOOK_COLORS.length] ?? VGA.navy;
    pixelRect(g, frameX + 6, frameY + 6, pw - 8, ph - 10, art);
    pixelEllipse(g, frameX + 10, frameY + 12, 4, 5, VGA.white);
    ditherFill(g, frameX + 8, frameY + 14, pw - 12, 6, art, VGA.black, DITHER.check50, 2);
    // Sconce on the other side.
    const sx = room.x1 - 30;
    pixelRect(g, sx, frameY + 2, 4, 14, ART.metal);
    pixelRect(g, sx - 3, frameY + 2, 10, 3, ART.metal);
    pixelEllipse(g, sx + 2, frameY - 2, 3, 4, room.lampOn ? ART.lamp : ART.switchOff);
    if (room.lampOn) pixelRect(g, sx + 1, frameY - 4, 2, 2, VGA.white);
  }

  /** Back-wall window: the moon and stars live here, since the house fills the view. */
  private drawWindow(g: Phaser.GameObjects.Graphics, cx: number, top: number): void {
    const w = 44;
    const h = 32;
    const x = Math.round(cx - w / 2);
    pixelRect(g, x - 4, top - 4, w + 8, h + 8, ART.wallDark);
    bevelRect(g, x - 2, top - 2, w + 4, h + 4, {
      fill: ART.wallTrim,
      light: ART.panelLight,
      dark: ART.wallDark,
      thickness: 1,
    });
    wellRect(g, x, top, w, h, MIX.night, { light: ART.wallDark, dark: ART.panelLight });
    pixelEllipse(g, x + 12, top + 10, 6, 6, ART.moon);
    pixelEllipse(g, x + 15, top + 9, 5, 5, MIX.night);
    pixelRect(g, x + 28, top + 7, 1, 1, ART.starBright);
    pixelRect(g, x + 34, top + 17, 1, 1, ART.star);
    pixelRect(g, x + 22, top + 22, 1, 1, ART.star);
    pixelRect(g, x + Math.floor(w / 2) - 1, top + 2, 2, h - 4, ART.wallTrim);
    pixelRect(g, x + 2, top + Math.floor(h / 2) - 1, w - 4, 2, ART.wallTrim);
  }

  private drawFloorSlab(g: Phaser.GameObjects.Graphics, floor: HauntedFloor): void {
    const y = floor.y;
    const left = floor.x0 - 12;
    const width = floor.x1 - floor.x0 + 24;
    // Joist band between storeys.
    pixelRect(g, left, y + 10, width, 12, ART.wallDark);
    // Plank floor.
    pixelRect(g, left, y, width, 10, ART.floor);
    for (let x = left; x < left + width; x += 24) {
      pixelRect(g, x, y, 1, 10, ART.floorDark);
      pixelRect(g, x + 12, y + 5, 1, 5, ART.floorDark);
    }
    pixelRect(g, left, y, width, 2, ART.floorLight);
    pixelRect(g, left, y + 9, width, 2, ART.wallDark);
    // Outer house posts.
    pixelRect(g, left, y - ROOM_H, 12, ROOM_H + 22, ART.wallDark);
    pixelRect(g, floor.x1, y - ROOM_H, 12, ROOM_H + 22, ART.wallDark);
    pixelRect(g, left + 2, y - ROOM_H, 2, ROOM_H + 22, ART.wallTrim);
    pixelRect(g, floor.x1 + 8, y - ROOM_H, 2, ROOM_H + 22, ART.wallTrim);
    // Foundation under the basement.
    if (floor.f >= 3) {
      const baseY = y + 22;
      pixelRect(g, left, baseY, width, 18, MIX.deepGray);
      for (let x = left; x < left + width; x += 20) {
        pixelRect(g, x, baseY, 1, 18, ART.wallDark);
        pixelRect(g, x + 10, baseY + 9, 1, 9, ART.wallDark);
      }
      pixelRect(g, left, baseY + 16, width, 2, ART.wallDark);
      ditherFill(g, left, baseY + 18, width, 10, MIX.deepGray, ART.wallDark, DITHER.check50, 2);
    }
  }

  private drawStair(g: Phaser.GameObjects.Graphics, stair: HauntedStair): void {
    const yT = FLOOR_Y[stair.fTop] ?? FLOOR_Y[0];
    const yB = FLOOR_Y[stair.fBot] ?? FLOOR_Y[0];
    const x0 = stair.x - STAIR_HALF;
    const steps = 8;
    const stepW = (STAIR_HALF * 2) / steps;
    const stepH = (yB - yT) / steps;
    for (let i = 0; i < steps; i += 1) {
      const sx = Math.round(x0 + i * stepW);
      const sy = Math.round(yB - (i + 1) * stepH);
      const sw = Math.round(stepW) + 1;
      const sh = Math.round(stepH) + 1;
      pixelRect(g, sx, sy, sw, sh, ART.stair);
      pixelRect(g, sx, sy, sw, 2, ART.stairLight);
      pixelRect(g, sx, sy + sh - 1, sw, 1, ART.stairDark);
      pixelRect(g, sx, sy + 2, 2, sh - 2, ART.stairDark);
    }
    // Stringer, railing and posts.
    pixelLine(g, x0, yB - 2, x0 + STAIR_HALF * 2, yT - 2, ART.stairDark, 2);
    pixelLine(g, x0, Math.round(yB - 22), x0 + STAIR_HALF * 2, Math.round(yT - 22), ART.stairLight, 2);
    for (let i = 0; i <= steps; i += 2) {
      const px = Math.round(x0 + i * stepW);
      const py = Math.round(yB - i * stepH);
      pixelRect(g, px, py - 22, 2, 22, ART.stairDark);
    }
    if (stair.locked) {
      const lx = Math.round(x0);
      const ly = Math.round(yB - 14);
      pixelEllipseOutline(g, lx, ly - 8, 6, 6, ART.danger, 2);
      bevelRect(g, lx - 8, ly - 4, 16, 12, {
        fill: ART.danger,
        light: VGA.white,
        dark: MIX.deepMaroon,
        thickness: 2,
      });
      pixelRect(g, lx - 1, ly, 2, 4, VGA.black);
      pixelRect(g, lx - 2, ly + 3, 4, 1, VGA.black);
    }
  }

  private drawDoor(g: Phaser.GameObjects.Graphics, door: HauntedDoor): void {
    const y = FLOOR_Y[door.f] ?? FLOOR_Y[0];
    const x = Math.round(door.x);
    if (door.open) {
      pixelRect(g, x - 10, y - 112, 4, 112, ART.doorTrim);
      pixelRect(g, x + 6, y - 112, 4, 112, ART.doorTrim);
      pixelRect(g, x - 10, y - 112, 20, 4, ART.doorTrim);
      ditherFill(g, x - 6, y - 108, 12, 108, MIX.night, MIX.deepPurple, DITHER.check25, 2);
    } else {
      bevelRect(g, x - 9, y - 110, 18, 110, {
        fill: ART.door,
        light: ART.doorTrim,
        dark: ART.doorDark,
        thickness: 2,
      });
      bevelRect(g, x - 5, y - 100, 10, 38, {
        raised: false,
        fill: ART.doorDark,
        light: ART.panelLight,
        dark: ART.panelDark,
        thickness: 1,
      });
      bevelRect(g, x - 5, y - 56, 10, 38, {
        raised: false,
        fill: ART.doorDark,
        light: ART.panelLight,
        dark: ART.panelDark,
        thickness: 1,
      });
      pixelRect(g, x + 3, y - 54, 3, 3, ART.knob);
    }
  }

  private drawExit(g: Phaser.GameObjects.Graphics): void {
    const exit = this.session.level.exit;
    const y = FLOOR_Y[exit.f] ?? FLOOR_Y[0];
    const x = Math.round(exit.x);
    const won = this.session.phase === "won";
    const leaf = won ? MIX.deepGreen : ART.door;
    const leafLight = won ? VGA.lime : ART.furnitureLight;
    const leafDark = won ? MIX.deepGreen : ART.doorDark;

    pixelRect(g, x - 34, y - 4, 68, 4, ART.floorDark);
    bevelRect(g, x - 28, y - 140, 56, 140, {
      fill: ART.doorTrim,
      light: ART.panelLight,
      dark: ART.panelDark,
      thickness: 3,
    });
    bevelRect(g, x - 22, y - 134, 44, 134, {
      fill: leaf,
      light: leafLight,
      dark: leafDark,
      thickness: 2,
    });
    // Transom with the moon and a star.
    wellRect(g, x - 15, y - 126, 30, 22, MIX.night, {
      light: ART.panelDark,
      dark: ART.panelLight,
    });
    pixelEllipse(g, x - 7, y - 117, 5, 5, ART.moon);
    pixelEllipse(g, x - 5, y - 118, 4, 4, MIX.night);
    pixelRect(g, x + 3, y - 120, 1, 1, ART.starBright);
    pixelRect(g, x + 9, y - 110, 1, 1, ART.star);
    // Panels and knob.
    for (const top of [y - 96, y - 56]) {
      bevelRect(g, x - 15, top, 30, 34, {
        raised: false,
        fill: won ? MIX.deepGreen : ART.doorDark,
        light: ART.panelLight,
        dark: ART.panelDark,
        thickness: 1,
      });
    }
    pixelRect(g, x + 13, y - 76, 3, 3, ART.knob);
    // Keypad beside the door.
    bevelRect(g, x + 22, y - 92, 10, 18, {
      fill: ART.panel,
      light: ART.panelLight,
      dark: ART.panelDark,
      thickness: 1,
    });
    pixelRect(g, x + 24, y - 89, 6, 2, won ? VGA.lime : VGA.red);
    pixelRect(g, x + 24, y - 85, 6, 2, ART.switchOff);
    pixelRect(g, x + 24, y - 81, 6, 2, ART.switchOff);
    // Welcome mat.
    pixelRect(g, x - 18, y - 3, 36, 3, ART.clothDark);
    pixelRect(g, x - 14, y - 2, 28, 1, ART.cloth);
  }

  private drawFurniture(g: Phaser.GameObjects.Graphics, room: HauntedRoom, y: number): void {
    const cx = Math.round((room.x0 + room.x1) / 2);
    const wood = ART.furniture;
    const dark = ART.furnitureDark;
    const light = ART.furnitureLight;
    const cloth = ART.cloth;
    const clothDark = ART.clothDark;
    const metal = ART.metal;
    const box = (x: number, top: number, w: number, h: number, fill: number, l = light, d = dark): void => {
      bevelRect(g, x, top, w, h, { fill, light: l, dark: d, thickness: 2 });
    };
    const legs = (x: number, top: number, w: number, h: number): void => {
      pixelRect(g, x, top, w, h, dark);
      pixelRect(g, x, top, 2, h, light);
    };
    // Worn runner rug against the baseboard.
    const rugW = Math.min(150, room.x1 - room.x0 - 90);
    if (rugW >= 60) {
      const rx = cx - Math.round(rugW / 2);
      pixelRect(g, rx, y - 5, rugW, 5, ART.clothDark);
      pixelRect(g, rx + 3, y - 4, rugW - 6, 3, ART.cloth);
      ditherFill(g, rx + 3, y - 4, rugW - 6, 3, ART.cloth, ART.wainscotLight, DITHER.check25, 2);
    }
    switch (room.type) {
      case "Bedroom": {
        box(cx - 60, y - 26, 120, 26, wood);
        pixelRect(g, cx - 54, y - 22, 108, 8, cloth);
        pixelRect(g, cx - 50, y - 24, 26, 5, VGA.white);
        pixelRect(g, cx - 22, y - 22, 74, 4, clothDark);
        box(cx - 66, y - 42, 12, 42, wood);
        pixelRect(g, cx - 63, y - 38, 6, 8, cloth);
        break;
      }
      case "Study": {
        box(cx - 50, y - 34, 100, 8, wood);
        legs(cx - 44, y - 26, 8, 26);
        legs(cx + 36, y - 26, 8, 26);
        pixelRect(g, cx - 18, y - 44, 20, 4, VGA.maroon);
        pixelRect(g, cx - 14, y - 48, 24, 4, VGA.navy);
        pixelRect(g, cx + 22, y - 48, 4, 14, CANDLE);
        pixelEllipse(g, cx + 24, y - 51, 2, 3, ART.lamp);
        break;
      }
      case "Library": {
        box(cx - 55, y - 72, 110, 72, dark);
        for (let i = 0; i < 5; i += 1) {
          const bx = cx - 47 + i * 20;
          pixelRect(g, bx, y - 64, 12, 24, BOOK_COLORS[i % BOOK_COLORS.length] ?? VGA.navy);
          pixelRect(g, bx, y - 32, 12, 24, BOOK_COLORS[(i + 2) % BOOK_COLORS.length] ?? VGA.maroon);
        }
        pixelRect(g, cx - 53, y - 37, 106, 2, light);
        break;
      }
      case "Bathroom": {
        box(cx - 45, y - 24, 90, 20, VGA.white);
        pixelRect(g, cx - 38, y - 28, 76, 5, MIX.silverLight);
        pixelRect(g, cx - 30, y - 4, 6, 4, metal);
        pixelRect(g, cx + 24, y - 4, 6, 4, metal);
        pixelRect(g, cx + 40, y - 34, 3, 10, metal);
        pixelRect(g, cx + 36, y - 36, 8, 2, metal);
        break;
      }
      case "Kitchen": {
        box(cx - 55, y - 30, 110, 30, wood);
        pixelRect(g, cx - 55, y - 36, 110, 6, ART.panel);
        box(cx - 26, y - 42, 52, 6, metal);
        pixelEllipse(g, cx - 14, y - 43, 4, 2, VGA.black);
        pixelEllipse(g, cx + 14, y - 43, 4, 2, VGA.black);
        pixelEllipse(g, cx - 14, y - 44, 2, 1, VGA.red);
        pixelEllipse(g, cx + 14, y - 44, 2, 1, VGA.red);
        break;
      }
      case "Dining": {
        box(cx - 60, y - 28, 120, 8, wood);
        legs(cx - 50, y - 20, 8, 20);
        legs(cx + 42, y - 20, 8, 20);
        box(cx - 8, y - 44, 16, 16, cloth);
        pixelRect(g, cx - 4, y - 52, 3, 8, VGA.green);
        pixelEllipse(g, cx - 2, y - 54, 2, 2, VGA.red);
        pixelRect(g, cx + 52, y - 32, 4, 24, dark);
        break;
      }
      case "Living Room": {
        box(cx - 60, y - 24, 120, 24, cloth);
        pixelRect(g, cx - 54, y - 20, 108, 8, clothDark);
        box(cx - 66, y - 40, 12, 40, clothDark);
        box(cx + 54, y - 40, 12, 40, clothDark);
        pixelRect(g, cx - 48, y - 28, 22, 6, cloth);
        pixelRect(g, cx + 26, y - 28, 22, 6, cloth);
        break;
      }
      case "Hall": {
        pixelRect(g, cx - 2, y - 60, 4, 60, dark);
        pixelRect(g, cx - 20, y - 58, 20, 3, wood);
        pixelRect(g, cx + 2, y - 52, 18, 3, wood);
        pixelRect(g, cx - 18, y - 55, 8, 20, VGA.purple);
        pixelRect(g, cx - 12, y - 35, 6, 8, VGA.purple);
        break;
      }
      case "Foyer": {
        pixelRect(g, cx - 34, y - 6, 68, 6, clothDark);
        pixelRect(g, cx - 28, y - 5, 56, 4, cloth);
        box(cx - 18, y - 22, 36, 16, wood);
        pixelRect(g, cx - 12, y - 24, 24, 3, light);
        break;
      }
      case "Attic": {
        box(cx - 52, y - 30, 44, 30, dark);
        box(cx + 8, y - 22, 40, 22, dark);
        pixelRect(g, cx - 48, y - 26, 36, 3, light);
        pixelRect(g, cx + 12, y - 18, 32, 3, light);
        pixelRect(g, cx - 30, y - 36, 2, 6, metal);
        break;
      }
      case "Storage":
      case "Cellar": {
        box(cx - 56, y - 28, 40, 28, dark);
        box(cx - 10, y - 38, 42, 38, dark);
        box(cx + 38, y - 20, 26, 20, dark);
        pixelRect(g, cx - 52, y - 24, 32, 3, light);
        pixelRect(g, cx - 6, y - 34, 34, 3, light);
        break;
      }
      case "Crawl Space": {
        pixelEllipse(g, cx, y - 10, 34, 8, VGA.black);
        pixelRect(g, cx - 40, y - 14, 80, 4, dark);
        pixelRect(g, cx - 40, y - 14, 80, 1, light);
        break;
      }
      case "Boiler Room": {
        pixelEllipse(g, cx, y - 26, 22, 22, metal);
        pixelEllipse(g, cx - 6, y - 32, 12, 12, MIX.inkMuted);
        pixelRect(g, cx - 4, y - 66, 8, 20, metal);
        pixelRect(g, cx - 4, y - 50, 8, 4, VGA.red);
        pixelEllipse(g, cx, y - 26, 4, 4, VGA.red);
        break;
      }
      case "Wine Cellar": {
        box(cx - 50, y - 52, 100, 52, dark);
        for (let i = 0; i < 4; i += 1) {
          pixelEllipse(g, cx - 36 + i * 24, y - 40, 6, 6, VGA.maroon);
          pixelEllipse(g, cx - 36 + i * 24, y - 16, 6, 6, VGA.maroon);
        }
        break;
      }
      default: {
        box(cx - 40, y - 24, 80, 24, wood);
      }
    }
  }

  private drawSwitch(g: Phaser.GameObjects.Graphics, room: HauntedRoom, y: number): void {
    const sw = room.sw;
    if (!sw) return;
    const x = Math.round(sw.x);
    bevelRect(g, x - 6, y - 106, 12, 18, {
      fill: ART.panel,
      light: ART.panelLight,
      dark: ART.panelDark,
      thickness: 1,
    });
    pixelRect(g, x - 2, room.lampOn ? y - 101 : y - 96, 4, 7, room.lampOn ? ART.switchOn : ART.switchOff);
    if (room.lampOn) pixelRect(g, x - 1, y - 100, 2, 2, VGA.white);
  }

  private lampX(room: HauntedRoom): number {
    return Math.round((room.x0 + room.x1) / 2) + 70;
  }

  private drawCeilingLamp(g: Phaser.GameObjects.Graphics, room: HauntedRoom, y: number): void {
    const top = y - ROOM_H;
    const cx = this.lampX(room);
    pixelRect(g, cx - 1, top, 2, 14, ART.wallDark);
    pixelRect(g, cx - 4, top + 12, 8, 2, ART.wallTrim);
    pixelRect(g, cx - 14, top + 14, 28, 4, ART.lampDark);
    pixelRect(g, cx - 10, top + 18, 20, 4, room.lampOn ? ART.lampShade : ART.switchOff);
    pixelEllipse(g, cx, top + 25, 4, 4, room.lampOn ? ART.lamp : ART.switchOff);
    if (room.lampOn) pixelRect(g, cx - 1, top + 27, 2, 2, VGA.white);
  }

  private rebuildLabels(): void {
    for (const label of this.roomLabels) label.destroy();
    this.roomLabels = [];
    for (const room of this.session.level.rooms) {
      const y = FLOOR_Y[room.f] ?? FLOOR_Y[0];
      this.roomLabels.push(
        this.add
          .text(room.x0 + 10, y - ROOM_H + 12, room.type.toUpperCase(), pixelTextStyle(
            12,
            hex(room.lampOn ? ART.lamp : VGA.silver),
            { bold: true },
          ))
          .setDepth(DEPTH_LABEL)
          .setShadow(1, 1, "#000000", 0, true, true),
      );
    }
    const exit = this.session.level.exit;
    const exitY = FLOOR_Y[exit.f] ?? FLOOR_Y[0];
    this.roomLabels.push(
      this.add
        .text(exit.x, exitY - 102, "EXIT", pixelTextStyle(12, hex(ART.reward), { bold: true }))
        .setOrigin(0.5, 1)
        .setDepth(DEPTH_LABEL)
        .setShadow(1, 1, "#000000", 0, true, true),
    );
    /* Labels are rebuilt often; keep the UI camera from rendering them. */
    this.syncCameras();
  }

  private rebuildItems(): void {
    const layer = this.itemLayer;
    if (!layer) return;
    layer.removeAll(true);
    for (const item of this.session.level.items) {
      if (item.taken) continue;
      const icon = this.buildItem(item);
      icon.setPosition(Math.round(item.x), Math.round((FLOOR_Y[item.f] ?? FLOOR_Y[0]) - 16));
      layer.add(icon);
    }
  }

  private buildItem(item: HauntedItem): Phaser.GameObjects.Graphics {
    const g = this.add.graphics();
    const kind = item.kind;
    if (kind.startsWith("clue-")) {
      const sub = kind.slice(5);
      bevelRect(g, -9, -9, 18, 18, {
        fill: ART.code,
        light: VGA.white,
        dark: MIX.deepOlive,
        thickness: 2,
      });
      pixelRect(g, -6, -6, 12, 12, MIX.night);
      if (sub === "books") {
        pixelRect(g, -5, -5, 3, 10, VGA.red);
        pixelRect(g, -1, -5, 3, 10, VGA.lime);
        pixelRect(g, 3, -5, 3, 10, VGA.cyan);
      } else if (sub === "clock") {
        pixelEllipseOutline(g, 0, 0, 5, 5, ART.code, 1);
        pixelLine(g, 0, 0, 0, -3, ART.code, 1);
        pixelLine(g, 0, 0, 2, 1, ART.code, 1);
      } else if (sub === "roses") {
        pixelEllipse(g, -3, -2, 2, 2, VGA.magenta);
        pixelEllipse(g, 3, -2, 2, 2, VGA.magenta);
        pixelEllipse(g, 0, 3, 2, 2, VGA.red);
        pixelRect(g, -1, 4, 2, 5, VGA.green);
      } else {
        pixelRect(g, -5, -4, 10, 9, VGA.white);
        pixelRect(g, -5, -4, 10, 3, VGA.red);
        pixelRect(g, -3, 1, 2, 2, VGA.black);
        pixelRect(g, 0, 1, 2, 2, VGA.black);
      }
    } else if (kind === "note") {
      bevelRect(g, -7, -9, 14, 18, {
        fill: VGA.white,
        light: VGA.white,
        dark: MIX.inkMuted,
        thickness: 1,
      });
      pixelRect(g, -4, -5, 8, 1, MIX.inkMuted);
      pixelRect(g, -4, -1, 8, 1, MIX.inkMuted);
      pixelRect(g, -4, 3, 5, 1, MIX.inkMuted);
    } else if (kind === "key") {
      pixelEllipseOutline(g, -4, -3, 4, 4, ART.reward, 2);
      pixelLine(g, 0, 0, 7, 7, ART.reward, 2);
      pixelLine(g, 4, 4, 7, 1, ART.reward, 2);
      pixelLine(g, 6, 6, 8, 4, ART.reward, 2);
    } else if (kind === "battery") {
      bevelRect(g, -6, -8, 12, 16, {
        fill: VGA.green,
        light: VGA.lime,
        dark: MIX.deepGreen,
        thickness: 2,
      });
      pixelRect(g, -2, -11, 4, 3, VGA.silver);
      pixelRect(g, -2, -4, 4, 6, VGA.lime);
    } else if (kind === "matches") {
      bevelRect(g, -7, -6, 14, 12, {
        fill: VGA.maroon,
        light: VGA.red,
        dark: MIX.deepMaroon,
        thickness: 1,
      });
      pixelLine(g, -3, 7, 3, -7, MIX.brownLight, 2);
      pixelEllipse(g, 3, -8, 2, 3, VGA.red);
    } else if (kind === "salts") {
      bevelRect(g, -7, -7, 14, 14, {
        fill: VGA.cyan,
        light: VGA.white,
        dark: MIX.deepTeal,
        thickness: 2,
      });
      pixelRect(g, -4, -2, 8, 4, MIX.night);
    }
    return g;
  }

  private buildPlayer(): Phaser.GameObjects.Container {
    this.playerGfx = this.add.graphics();
    /* Face, eye and props sit as separate nodes so they can track facing. */
    this.playerEye = this.add.rectangle(2, -34, 3, 3, ART.ink);
    this.playerTorch = this.add.graphics().setVisible(false);
    this.drawLantern(this.playerTorch);
    this.playerTorch.setPosition(13, -18);
    this.playerMatch = this.add.rectangle(-13, -18, 3, 7, ART.reward).setVisible(false);
    const label = this.add
      .text(0, -50, "YOU", pixelTextStyle(12, hex(ART.player), { bold: true }))
      .setOrigin(0.5, 1);
    const node = this.add.container(0, 0, [
      this.playerGfx,
      this.playerEye,
      this.playerTorch,
      this.playerMatch,
      label,
    ]);
    node.setDepth(DEPTH_ACTORS);
    return node;
  }

  /** Palm lantern: metal frame and warm glass, toggled with the torch state. */
  private drawLantern(g: Phaser.GameObjects.Graphics): void {
    pixelRect(g, -1, -10, 2, 3, ART.metal);
    bevelRect(g, -4, -7, 8, 11, {
      fill: ART.panel,
      light: ART.panelLight,
      dark: ART.panelDark,
      thickness: 1,
    });
    pixelRect(g, -2, -5, 4, 7, ART.lamp);
    pixelRect(g, -1, -4, 2, 4, VGA.white);
    pixelRect(g, -4, 4, 8, 1, ART.metal);
  }

  /** Stamps a hero pose; only redraws when the pose actually changes. */
  private drawPlayerFrame(frame: number): void {
    const g = this.playerGfx;
    if (!g || frame === this.playerFrame) return;
    this.playerFrame = frame;
    g.clear();
    stampSprite(g, PLAYER_BODY, PLAYER_PALETTE, 0, -28, 2);
    stampSprite(g, PLAYER_LEGS[frame] ?? PLAYER_LEGS[0] ?? [], PLAYER_PALETTE, 0, -4, 2);
  }

  private buildGhost(): Phaser.GameObjects.Container {
    this.ghostGfx = this.add.graphics();
    this.ghostZ = this.add
      .text(22, -46, "Z Z", pixelTextStyle(12, hex(ART.ghostShade), { bold: true }))
      .setVisible(false);
    const node = this.add.container(0, 0, [this.ghostGfx, this.ghostZ]);
    node.setDepth(DEPTH_ACTORS);
    node.setAlpha(0.9);
    return node;
  }

  /** Two-frame tail wave keeps the ghost drifting without an extra tween. */
  private drawGhostFrame(frame: number): void {
    const g = this.ghostGfx;
    if (!g || frame === this.ghostFrame) return;
    this.ghostFrame = frame;
    g.clear();
    stampSprite(g, GHOST_FRAMES[frame] ?? GHOST_FRAMES[0] ?? [], GHOST_PALETTE, 0, -30, 2);
  }

  private syncActors(): void {
    const player = this.session.player;
    const moving = !player.stair && Math.abs(player.x - this.lastPlayerX) > 0.01;
    this.lastPlayerX = player.x;
    const walkTick = Math.floor(this.time.now / 140) % 2;
    this.drawPlayerFrame(moving ? 1 + walkTick : 0);
    this.playerNode?.setPosition(
      Math.round(player.x),
      Math.round(this.session.playerY(player)) - (moving ? walkTick : 0),
    );
    if (this.playerEye) this.playerEye.x = player.face * 2;
    if (this.playerTorch) {
      this.playerTorch.x = player.face * 13;
      this.playerTorch.setVisible(
        player.flash && (player.battery > 0 || this.session.cheats.power),
      );
    }
    this.playerMatch?.setVisible(player.matchT > 0);
    this.playerNode?.setAlpha(
      player.inv > 0 && Math.floor(this.time.now / 80) % 2 === 0 ? 0.35 : 1,
    );

    const ghost = this.session.ghost;
    const bob = Math.round(Math.sin((this.time.now / 1000) * 2.2) * 4);
    this.drawGhostFrame(Math.floor(this.time.now / 420) % 2);
    this.ghostNode?.setPosition(
      Math.round(ghost.x),
      Math.round(this.session.ghostY(ghost)) + bob,
    );
    this.ghostNode?.setAlpha(ghost.dormT > 0 ? 0.35 : 0.9);
    this.ghostZ?.setVisible(ghost.dormT > 0);
  }

  /** White corner brackets plus an action button for the nearest interactable. */
  private syncFocus(): void {
    const g = this.focusGfx;
    if (!g) return;
    const target = this.canAct() ? this.session.nearestTarget() : null;
    const label = target ? this.actionLabel(target) : "";
    const key = target
      ? `${target.kind}:${target.id}:${Math.round(target.x)}:${target.f}:${label}`
      : "";
    if (key === this.lastFocusKey) return;
    this.lastFocusKey = key;
    g.clear();
    this.actionGfx?.clear();
    this.actionText?.setVisible(false);
    this.actionRect = null;
    if (!target) return;
    const box = this.focusBox(target);
    this.drawFocusBox(g, box);
    this.drawActionButton(label, box);
  }

  /** Short verb shown on the action button, reflecting the object's state. */
  private actionLabel(t: HauntedTarget): string {
    const level = this.session.level;
    switch (t.kind) {
      case "item":
        return "TAKE";
      case "switch": {
        const room = level.rooms.find((entry) => entry.id === t.id);
        return room?.lampOn ? "LIGHTS OFF" : "LIGHTS ON";
      }
      case "door": {
        const door = level.doors.find((entry) => entry.id === t.id);
        return door?.open ? "CLOSE" : "OPEN";
      }
      case "hatch":
        return this.session.hasKey ? "UNLOCK" : "LOCKED";
      case "exit":
        return "ENTER CODE";
      default:
        return "USE";
    }
  }

  /** OS-style bevel button above the target box; flips below when near the view top. */
  private drawActionButton(
    label: string,
    box: { x: number; y: number; w: number; h: number },
  ): void {
    const g = this.actionGfx;
    const text = this.actionText;
    if (!g || !text || !label) return;
    text.setText(label).setVisible(true);
    const h = 22;
    const w = Math.max(28, Math.round(text.width) + 16);
    const view = this.cameras.main.worldView;
    let y = Math.round(box.y - h - 6);
    if (view.width > 0 && y < view.y + 4) y = Math.round(box.y + box.h + 6);
    const x = Math.round(box.x + box.w / 2 - w / 2);
    hardShadow(g, x, y, w, h, 2);
    bevelRect(g, x, y, w, h, {
      fill: ART.panel,
      light: ART.panelLight,
      dark: ART.panelDark,
      thickness: 2,
    });
    text.setPosition(x + w / 2, y + h / 2);
    this.actionRect = { x, y, w, h };
  }

  private focusBox(t: HauntedTarget): { x: number; y: number; w: number; h: number } {
    const y = FLOOR_Y[t.f] ?? FLOOR_Y[0];
    if (t.kind === "switch") {
      const R = REACH.switch;
      return { x: t.x - R.halfW, y: y - R.top, w: R.halfW * 2, h: R.top - R.bottom };
    }
    const R =
      t.kind === "item"
        ? REACH.item
        : t.kind === "door"
          ? REACH.door
          : t.kind === "exit"
            ? REACH.exit
            : REACH.stair;
    return { x: t.x - R.halfW, y: y - R.top, w: R.halfW * 2, h: R.top + R.bottom };
  }

  /** 2px white corner brackets snapped to the pixel grid. */
  private drawFocusBox(
    g: Phaser.GameObjects.Graphics,
    box: { x: number; y: number; w: number; h: number },
  ): void {
    const t = 2;
    const len = Math.max(6, Math.min(12, Math.floor(Math.min(box.w, box.h) / 2)));
    const x0 = Math.round(box.x);
    const y0 = Math.round(box.y);
    const x1 = Math.round(box.x + box.w);
    const y1 = Math.round(box.y + box.h);
    pixelRect(g, x0, y0, len, t, VGA.white);
    pixelRect(g, x0, y0, t, len, VGA.white);
    pixelRect(g, x1 - len, y0, len, t, VGA.white);
    pixelRect(g, x1 - t, y0, t, len, VGA.white);
    pixelRect(g, x0, y1 - t, len, t, VGA.white);
    pixelRect(g, x0, y1 - len, t, len, VGA.white);
    pixelRect(g, x1 - len, y1 - t, len, t, VGA.white);
    pixelRect(g, x1 - t, y1 - len, t, len, VGA.white);
  }

  private drawLighting(): void {
    const dark = this.darkGfx;
    const light = this.lightGfx;
    if (!dark || !light) return;
    dark.clear();
    light.clear();
    if (this.session.cheats.light) return;
    const camera = this.cameras.main;
    /* worldView is the visible world rect; scroll is not its top-left at zoom != 1. */
    const view = camera.worldView;
    const vx = Math.round(view.width > 0 ? view.x : camera.scrollX);
    const vy = Math.round(view.width > 0 ? view.y : camera.scrollY);
    const vw = Math.ceil(view.width > 0 ? view.width : camera.width);
    const vh = Math.ceil(view.width > 0 ? view.height : camera.height);
    dark.fillStyle(ART.dark, 0.82);
    dark.fillRect(vx - 10, vy - 10, vw + 20, vh + 20);
    this.drawSkyGlow(light);

    const level = this.session.level;
    for (const room of level.rooms) {
      const y = FLOOR_Y[room.f] ?? FLOOR_Y[0];
      // Moonlight through the back-wall window, even in unlit rooms.
      ditherEllipse(light, Math.round((room.x0 + room.x1) / 2), y - ROOM_H + 54, 26, 20, 0x0c0c1a, {
        cellX: 6,
        cellY: 3,
      });
      if (!room.lampOn) continue;
      light.fillStyle(0x4a3a16, 0.85);
      light.fillRect(room.x0, y - ROOM_H, room.x1 - room.x0, ROOM_H);
      // Stepped dither rings under the ceiling lamp.
      const cx = this.lampX(room);
      ditherEllipse(light, cx, y - ROOM_H + 26, 36, 26, 0x241c0a, { cellX: 6, cellY: 3 });
      ditherEllipse(light, cx, y - ROOM_H + 26, 20, 16, 0x302610, { cellX: 4, cellY: 2 });
    }

    const player = this.session.player;
    const px = Math.round(player.x);
    const py = Math.round(this.session.playerY(player));

    // Torch halo as stepped dither rings.
    ditherEllipse(light, px, py - 22, 110, 90, 0x120e06, { cellX: 8, cellY: 4 });
    ditherEllipse(light, px, py - 22, 70, 56, 0x1e180a, { cellX: 6, cellY: 3 });
    ditherEllipse(light, px, py - 22, 34, 27, 0x2a2110, { cellX: 4, cellY: 2 });
    pixelEllipse(light, px, py - 22, 12, 9, 0x3c2e12);

    if (player.flash && (player.battery > 0 || this.session.cheats.power)) {
      const tipX = px + player.face * 270;
      ditherPolygon(
        light,
        [
          [px, py - 24],
          [tipX, py - 100],
          [tipX, py + 30],
        ],
        0x2a220e,
        { rowStep: 6, period: 12, duty: 5 },
      );
      ditherEllipse(light, px + player.face * 150, py - 26, 50, 38, 0x1a1408, {
        cellX: 8,
        cellY: 4,
      });
    }
    if (player.matchT > 0) {
      const flicker = Math.round(Math.sin(this.time.now / 180) * 4);
      ditherEllipse(light, px, py - 24, 80 + flicker, 64 + flicker, 0x241408, {
        cellX: 8,
        cellY: 4,
      });
      ditherEllipse(light, px, py - 24, 42 + flicker, 32, 0x34200c, { cellX: 4, cellY: 2 });
      pixelEllipse(light, px, py - 28, 6, 8, 0x503010);
    }

    const ghost = this.session.ghost;
    ditherEllipse(
      light,
      Math.round(ghost.x),
      Math.round(this.session.ghostY(ghost)) - 30,
      40,
      32,
      0x101020,
      { cellX: 6, cellY: 3 },
    );
    const exitY = FLOOR_Y[level.exit.f] ?? FLOOR_Y[0];
    ditherEllipse(light, level.exit.x, exitY - 70, 34, 30, 0x201808, { cellX: 6, cellY: 3 });
    for (const item of level.items) {
      if (item.taken) continue;
      pixelRect(
        light,
        Math.round(item.x) - 2,
        Math.round((FLOOR_Y[item.f] ?? FLOOR_Y[0]) - 20),
        4,
        4,
        0x2a220e,
      );
    }
  }

  private drawMinimap(): void {
    const g = this.minimapGfx;
    if (!g) return;
    g.clear();
    const level = this.session.level;
    const width = 150;
    const row = 18;
    const mx = this.scale.width - width - 32;
    const my = 24;
    const scale = width / level.worldW;
    const height = 4 * row + 16;

    hardShadow(g, mx - 12, my - 12, width + 24, height, 2);
    bevelRect(g, mx - 12, my - 12, width + 24, height, {
      fill: ART.panel,
      light: ART.panelLight,
      dark: ART.panelDark,
      thickness: 2,
    });
    wellRect(g, mx - 8, my - 8, width + 16, height - 8, ART.well, {
      light: ART.panelDark,
      dark: ART.panelLight,
    });

    for (const [f, floor] of level.floors.entries()) {
      const letter = this.minimapLetters[f];
      letter?.setPosition(mx - 7, my + f * row - 1);
      for (const id of floor.rooms) {
        const room = level.rooms.find((candidate) => candidate.id === id);
        if (!room) continue;
        const rx = Math.round(mx + room.x0 * scale);
        const rw = Math.max(2, Math.round((room.x1 - room.x0) * scale) - 1);
        pixelRect(g, rx, my + f * row, rw, 10, room.lampOn ? ART.lampShade : MIX.deepNavy);
        pixelRect(g, rx, my + f * row, rw, 2, room.lampOn ? ART.lamp : MIX.inkMuted);
      }
    }
    pixelRect(g, Math.round(mx + level.exit.x * scale) - 1, my + level.exit.f * row, 3, 10, ART.reward);

    const px = Math.round(mx + this.session.player.x * scale);
    const py = my + this.session.player.f * row + 5;
    pixelRect(g, px - 2, py - 1, 5, 3, ART.player);
    pixelRect(g, px - 1, py - 2, 3, 5, ART.player);
    const gx = Math.round(mx + this.session.ghost.x * scale);
    const gy = my + this.session.ghost.f * row + 5;
    ditherFill(g, gx - 2, gy - 2, 5, 5, ART.well, ART.ghost, DITHER.check50, 1);
  }

  private updateHud(): void {
    const session = this.session;
    const ghost = session.ghostStatus();
    const status =
      session.phase === "won"
        ? "Escaped"
        : session.phase === "lost"
          ? "Caught"
          : this.shell.isPaused()
            ? "Paused"
            : "Playing";
    const key = [
      session.levelNum,
      Math.ceil(session.timeLeft),
      session.nerves,
      session.nervesMax,
      Math.round(session.player.battery),
      session.player.matches,
      session.cheats.power,
      session.foundCount(),
      ghost,
      status,
    ].join("|");
    if (key === this.lastHudKey) return;
    this.lastHudKey = key;
    this.shell.setChip("level", levelLabel(session.levelNum));
    this.shell.setChip("time", formatTime(session.timeLeft));
    this.shell.setChip("nerves", `${session.nerves}/${session.nervesMax}`);
    this.shell.setChip("torch", `${Math.round(session.player.battery)}%`);
    this.shell.setChip("matches", session.cheats.power ? "\u221e" : String(session.player.matches));
    this.shell.setChip("clues", `${session.foundCount()}/4`);
    this.shell.setChip("ghost", ghost);
    this.shell.setChip("status", status);
  }
}
