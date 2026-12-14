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
import {
  HauntedSession,
  formatTime,
  levelLabel,
  type CheatKey,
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

/** Classic sheet ghost, 20x15 cells stamped at 2x. */
const GHOST_ROWS = [
  "......GGGGGGGG......",
  "....GGWWGGGGGGGG....",
  "...GGWGGGGGGGGGGG...",
  "..GGGGGGGGGGGGGGGG..",
  ".GGGGGGGGGGGGGGGGGG.",
  ".GGGGGGGGGGGGGGGGGG.",
  ".GGEEGGGGGGGGGGEEGG.",
  ".GGEEGGGGGGGGGGEEGG.",
  ".GGGGGGGGGGGGGGGGGG.",
  ".GGGGGGGGGGGGGGGGGG.",
  ".GGGLLGGGGGGGGLLGGG.",
  ".GGGGGGGGGGGGGGGGLL.",
  ".GGGGGGGGGGGGGGGGGG.",
  ".GG.GG.GG.GG.GG.GGG.",
  "..G..G..G..G..G..G..",
] as const;

const DEPTH_LABEL = 45;
const DEPTH_ITEMS = 10;
const DEPTH_ACTORS = 20;
const DEPTH_DARK = 30;
const DEPTH_LIGHT = 40;
const DEPTH_MINIMAP = 100;
const DEPTH_TOAST = 101;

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
  private playerTorch: Phaser.GameObjects.Rectangle | null = null;
  private playerMatch: Phaser.GameObjects.Rectangle | null = null;
  private ghostZ: Phaser.GameObjects.Text | null = null;
  private darkGfx: Phaser.GameObjects.Graphics | null = null;
  private lightGfx: Phaser.GameObjects.Graphics | null = null;
  private minimapGfx: Phaser.GameObjects.Graphics | null = null;
  private minimapLetters: Phaser.GameObjects.Text[] = [];
  private roomLabels: Phaser.GameObjects.Text[] = [];
  private toastText: Phaser.GameObjects.Text | null = null;
  private toastBox: Phaser.GameObjects.Graphics | null = null;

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
    this.ghostNode = this.buildGhost();
    this.playerNode = this.buildPlayer();
    this.darkGfx = this.add.graphics().setDepth(DEPTH_DARK);
    this.lightGfx = this.add.graphics().setDepth(DEPTH_LIGHT);
    this.lightGfx.setBlendMode(Phaser.BlendModes.ADD);
    this.minimapGfx = this.add.graphics().setScrollFactor(0).setDepth(DEPTH_MINIMAP);
    this.toastBox = this.add.graphics().setScrollFactor(0).setDepth(DEPTH_TOAST - 1);
    this.toastText = this.add
      .text(0, 16, "", pixelTextStyle(12, hex(ART.ink), { bold: true }))
      .setOrigin(0.5, 0)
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

    this.bindInput();
    this.scale.on("resize", this.onResize, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.onResize, this);
      this.input.keyboard?.removeAllListeners();
      this.input.removeAllListeners();
    });

    this.positionToast();
    this.rebuild();
    /* Legacy opens the guide on every entry; the game is frozen while it is open. */
    this.hooks.onHelp();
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

  nextLevel(): void {
    this.shell.hideDialog("result");
    this.session.next();
    this.rebuild();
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
    const hit = this.hitTest(pointer.worldX, pointer.worldY);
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
      const y = FLOOR_Y[item.f] ?? 110;
      if (Math.abs(wx - item.x) < 20 && wy > y - 42 && wy < y + 6) {
        return { kind: "item", id: item.id, x: item.x, f: item.f, r: 42 };
      }
    }
    for (const room of level.rooms) {
      if (!room.sw) continue;
      const y = FLOOR_Y[room.f] ?? 110;
      if (Math.abs(wx - room.sw.x) < 16 && wy > y - 82 && wy < y - 40) {
        return { kind: "switch", id: room.id, x: room.sw.x, f: room.f, r: 42 };
      }
    }
    for (const door of level.doors) {
      const y = FLOOR_Y[door.f] ?? 110;
      if (Math.abs(wx - door.x) < 16 && wy > y - 80 && wy < y + 6) {
        return { kind: "door", id: door.id, x: door.x, f: door.f, r: 46 };
      }
    }
    {
      const y = FLOOR_Y[level.exit.f] ?? 110;
      if (Math.abs(wx - level.exit.x) < 28 && wy > y - 104 && wy < y + 6) {
        return { kind: "exit", id: "exit", x: level.exit.x, f: level.exit.f, r: 62 };
      }
    }
    for (const stair of level.stairs) {
      const yB = FLOOR_Y[stair.fBot] ?? 110;
      const yT = FLOOR_Y[stair.fTop] ?? 110;
      if (Math.abs(wx - (stair.x - STAIR_HALF)) < 26 && wy > yB - 60 && wy < yB + 8) {
        return { kind: "stair", id: stair.id, dir: "up", x: stair.x - STAIR_HALF, f: stair.fBot, r: 30 };
      }
      if (Math.abs(wx - (stair.x + STAIR_HALF)) < 26 && wy > yT - 60 && wy < yT + 8) {
        return { kind: "stair", id: stair.id, dir: "down", x: stair.x + STAIR_HALF, f: stair.fTop, r: 30 };
      }
    }
    return null;
  }

  private onResize(): void {
    this.positionToast();
  }

  private positionToast(): void {
    this.toastText?.setPosition(Math.round(this.cameras.main.width / 2), 16);
    this.drawToastBox();
  }

  private drawToastBox(): void {
    const box = this.toastBox;
    const text = this.toastText;
    if (!box || !text || !text.text) return;
    box.clear();
    const width = Math.max(160, Math.round(text.width) + 24);
    const height = 24;
    const x = Math.round(this.cameras.main.width / 2 - width / 2);
    const y = 12;
    hardShadow(box, x, y, width, height, 2);
    bevelRect(box, x, y, width, height, {
      fill: ART.panel,
      light: ART.panelLight,
      dark: ART.panelDark,
      thickness: 2,
    });
    text.setPosition(Math.round(this.cameras.main.width / 2), y + 5);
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
    this.cameras.main.setBounds(0, 0, this.session.level.worldW, WORLD_H);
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
    for (const stair of level.stairs) this.drawStair(g, stair);
    for (const door of level.doors) this.drawDoor(g, door);
    this.drawExit(g);

    this.rebuildLabels();
  }

  /** Sparse star field; the house covers most of it, the margins keep the night. */
  private drawSky(g: Phaser.GameObjects.Graphics, worldW: number): void {
    for (let i = 0; i < Math.ceil(worldW / 110) + 1; i += 1) {
      const x = 12 + i * 110 + ((i * 37) % 47);
      const y = 20 + ((i * 53) % 84);
      const bright = i % 3 === 0;
      const color = bright ? ART.starBright : ART.star;
      pixelRect(g, x - 1, y, 3, 1, color);
      pixelRect(g, x, y - 1, 1, 3, color);
      if (bright) {
        pixelRect(g, x - 2, y + 2, 1, 1, ART.star);
        pixelRect(g, x + 2, y + 2, 1, 1, ART.star);
      }
    }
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
    const y = FLOOR_Y[room.f] ?? 110;
    const top = y - ROOM_H;
    const w = room.x1 - room.x0;
    const { base, stripe, trim } = this.wallColors(room);

    pixelRect(g, room.x0, top, w, ROOM_H, base);
    for (let x = room.x0 + 10; x < room.x1 - 6; x += 18) {
      pixelRect(g, x, top + 6, 2, ROOM_H - 46, stripe);
    }
    if (room.lampOn) {
      ditherFill(g, room.x0 + 2, top + 2, w - 4, 26, base, ART.lampShade, DITHER.check25, 2);
    }

    // Ceiling trim, wainscot and baseboard.
    pixelRect(g, room.x0, top, w, 3, trim);
    pixelRect(g, room.x0, top + 3, w, 2, ART.wallDark);
    const wainTop = y - 30;
    pixelRect(g, room.x0, wainTop, w, 30, ART.wainscot);
    pixelRect(g, room.x0, wainTop, w, 2, ART.wainscotLight);
    pixelRect(g, room.x0, wainTop + 2, w, 2, ART.wainscotDark);
    pixelRect(g, room.x0, y - 6, w, 6, ART.wainscotDark);

    if (room.i > 0) {
      pixelRect(g, room.x0 - 2, top, 4, ROOM_H, ART.wallDark);
      pixelRect(g, room.x0, top, 2, ROOM_H, trim);
    }

    this.drawWindow(g, Math.round((room.x0 + room.x1) / 2), top + 26);
    this.drawFurniture(g, room, y);
    this.drawSwitch(g, room, y);
    this.drawCeilingLamp(g, room, y);
  }

  /** Back-wall window: the moon and stars live here, since the house fills the view. */
  private drawWindow(g: Phaser.GameObjects.Graphics, cx: number, top: number): void {
    const w = 30;
    const h = 22;
    const x = Math.round(cx - w / 2);
    pixelRect(g, x - 3, top - 3, w + 6, h + 6, ART.wallDark);
    bevelRect(g, x - 2, top - 2, w + 4, h + 4, {
      fill: ART.wallTrim,
      light: ART.panelLight,
      dark: ART.wallDark,
      thickness: 1,
    });
    wellRect(g, x, top, w, h, MIX.night, { light: ART.wallDark, dark: ART.panelLight });
    pixelEllipse(g, x + 8, top + 7, 4, 4, ART.moon);
    pixelEllipse(g, x + 10, top + 6, 3, 3, MIX.night);
    pixelRect(g, x + 19, top + 5, 1, 1, ART.starBright);
    pixelRect(g, x + 23, top + 12, 1, 1, ART.star);
    pixelRect(g, x + 15, top + 15, 1, 1, ART.star);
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
    const yT = FLOOR_Y[stair.fTop] ?? 110;
    const yB = FLOOR_Y[stair.fBot] ?? 110;
    const x0 = stair.x - STAIR_HALF;
    const steps = 6;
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
    const y = FLOOR_Y[door.f] ?? 110;
    const x = Math.round(door.x);
    if (door.open) {
      pixelRect(g, x - 8, y - 78, 3, 78, ART.doorTrim);
      pixelRect(g, x + 5, y - 78, 3, 78, ART.doorTrim);
      pixelRect(g, x - 8, y - 78, 16, 3, ART.doorTrim);
      ditherFill(g, x - 5, y - 75, 10, 75, MIX.night, MIX.deepPurple, DITHER.check25, 2);
    } else {
      bevelRect(g, x - 7, y - 76, 14, 76, {
        fill: ART.door,
        light: ART.doorTrim,
        dark: ART.doorDark,
        thickness: 2,
      });
      bevelRect(g, x - 4, y - 68, 8, 24, {
        raised: false,
        fill: ART.doorDark,
        light: ART.panelLight,
        dark: ART.panelDark,
        thickness: 1,
      });
      bevelRect(g, x - 4, y - 38, 8, 24, {
        raised: false,
        fill: ART.doorDark,
        light: ART.panelLight,
        dark: ART.panelDark,
        thickness: 1,
      });
      pixelRect(g, x + 2, y - 36, 3, 3, ART.knob);
    }
  }

  private drawExit(g: Phaser.GameObjects.Graphics): void {
    const exit = this.session.level.exit;
    const y = FLOOR_Y[exit.f] ?? 110;
    const x = Math.round(exit.x);
    const won = this.session.phase === "won";
    const leaf = won ? MIX.deepGreen : ART.door;
    const leafLight = won ? VGA.lime : ART.furnitureLight;
    const leafDark = won ? MIX.deepGreen : ART.doorDark;

    pixelRect(g, x - 30, y - 4, 60, 4, ART.floorDark);
    bevelRect(g, x - 24, y - 100, 48, 100, {
      fill: ART.doorTrim,
      light: ART.panelLight,
      dark: ART.panelDark,
      thickness: 3,
    });
    bevelRect(g, x - 19, y - 95, 38, 95, {
      fill: leaf,
      light: leafLight,
      dark: leafDark,
      thickness: 2,
    });
    // Transom with the moon and a star.
    wellRect(g, x - 13, y - 89, 26, 18, MIX.night, {
      light: ART.panelDark,
      dark: ART.panelLight,
    });
    pixelEllipse(g, x - 6, y - 82, 4, 4, ART.moon);
    pixelEllipse(g, x - 4, y - 83, 3, 3, MIX.night);
    pixelRect(g, x + 3, y - 84, 1, 1, ART.starBright);
    pixelRect(g, x + 8, y - 76, 1, 1, ART.star);
    // Panels and knob.
    for (const top of [y - 64, y - 32]) {
      bevelRect(g, x - 13, top, 26, 24, {
        raised: false,
        fill: won ? MIX.deepGreen : ART.doorDark,
        light: ART.panelLight,
        dark: ART.panelDark,
        thickness: 1,
      });
    }
    pixelRect(g, x + 11, y - 52, 3, 3, ART.knob);
    // Keypad beside the door.
    bevelRect(g, x + 18, y - 60, 9, 15, {
      fill: ART.panel,
      light: ART.panelLight,
      dark: ART.panelDark,
      thickness: 1,
    });
    pixelRect(g, x + 20, y - 57, 5, 2, won ? VGA.lime : VGA.red);
    pixelRect(g, x + 20, y - 53, 5, 2, ART.switchOff);
    pixelRect(g, x + 20, y - 49, 5, 2, ART.switchOff);
    // Welcome mat.
    pixelRect(g, x - 16, y - 3, 32, 3, ART.clothDark);
    pixelRect(g, x - 12, y - 2, 24, 1, ART.cloth);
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
    bevelRect(g, x - 5, y - 66, 10, 16, {
      fill: ART.panel,
      light: ART.panelLight,
      dark: ART.panelDark,
      thickness: 1,
    });
    pixelRect(g, x - 2, room.lampOn ? y - 62 : y - 58, 4, 6, room.lampOn ? ART.switchOn : ART.switchOff);
    if (room.lampOn) pixelRect(g, x - 1, y - 61, 2, 2, VGA.white);
  }

  private lampX(room: HauntedRoom): number {
    return Math.round((room.x0 + room.x1) / 2) + 70;
  }

  private drawCeilingLamp(g: Phaser.GameObjects.Graphics, room: HauntedRoom, y: number): void {
    const top = y - ROOM_H;
    const cx = this.lampX(room);
    pixelRect(g, cx - 1, top, 2, 10, ART.wallDark);
    pixelRect(g, cx - 3, top + 8, 6, 2, ART.wallTrim);
    pixelRect(g, cx - 10, top + 10, 20, 3, ART.lampDark);
    pixelRect(g, cx - 7, top + 13, 14, 3, room.lampOn ? ART.lampShade : ART.switchOff);
    pixelEllipse(g, cx, top + 18, 3, 3, room.lampOn ? ART.lamp : ART.switchOff);
    if (room.lampOn) pixelRect(g, cx - 1, top + 20, 2, 2, VGA.white);
  }

  private rebuildLabels(): void {
    for (const label of this.roomLabels) label.destroy();
    this.roomLabels = [];
    for (const room of this.session.level.rooms) {
      const y = FLOOR_Y[room.f] ?? 110;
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
    const exitY = FLOOR_Y[exit.f] ?? 110;
    this.roomLabels.push(
      this.add
        .text(exit.x, exitY - 102, "EXIT", pixelTextStyle(12, hex(ART.reward), { bold: true }))
        .setOrigin(0.5, 1)
        .setDepth(DEPTH_LABEL)
        .setShadow(1, 1, "#000000", 0, true, true),
    );
  }

  private rebuildItems(): void {
    const layer = this.itemLayer;
    if (!layer) return;
    layer.removeAll(true);
    for (const item of this.session.level.items) {
      if (item.taken) continue;
      const icon = this.buildItem(item);
      icon.setPosition(Math.round(item.x), Math.round((FLOOR_Y[item.f] ?? 110) - 16));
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
    const g = this.add.graphics();
    // Boots and legs.
    pixelRect(g, -6, -10, 4, 8, ART.playerDark);
    pixelRect(g, 2, -10, 4, 8, ART.playerDark);
    pixelRect(g, -7, -3, 6, 3, ART.ink);
    pixelRect(g, 1, -3, 6, 3, ART.ink);
    // Coat with a bevel, scarf and arm.
    bevelRect(g, -8, -30, 16, 22, {
      fill: ART.player,
      light: VGA.white,
      dark: ART.playerDark,
      thickness: 2,
    });
    pixelRect(g, -8, -31, 16, 3, ART.reward);
    pixelRect(g, 7, -28, 4, 10, ART.playerDark);
    // Head and hat.
    pixelEllipse(g, 0, -38, 7, 7, ART.playerFace);
    pixelRect(g, -8, -46, 16, 3, ART.playerHat);
    pixelRect(g, -5, -51, 10, 5, ART.playerHat);
    pixelRect(g, -5, -47, 2, 2, MIX.deepPurple);

    this.playerEye = this.add.rectangle(2, -39, 3, 3, ART.ink);
    this.playerTorch = this.add.rectangle(9, -24, 7, 5, ART.lamp).setVisible(false);
    this.playerMatch = this.add.rectangle(-11, -26, 4, 6, ART.reward).setVisible(false);
    const label = this.add
      .text(0, -54, "YOU", pixelTextStyle(12, hex(ART.player), { bold: true }))
      .setOrigin(0.5, 1);
    const node = this.add.container(0, 0, [
      g,
      this.playerEye,
      this.playerTorch,
      this.playerMatch,
      label,
    ]);
    node.setDepth(DEPTH_ACTORS);
    return node;
  }

  private buildGhost(): Phaser.GameObjects.Container {
    const g = this.add.graphics();
    stampSprite(
      g,
      GHOST_ROWS,
      { G: ART.ghost, L: ART.ghostShade, W: VGA.white, E: ART.ghostEye },
      0,
      -26,
      2,
    );
    this.ghostZ = this.add
      .text(22, -44, "Z Z", pixelTextStyle(12, hex(ART.ghostShade), { bold: true }))
      .setVisible(false);
    const node = this.add.container(0, 0, [g, this.ghostZ]);
    node.setDepth(DEPTH_ACTORS);
    node.setAlpha(0.9);
    return node;
  }

  private syncActors(): void {
    const player = this.session.player;
    this.playerNode?.setPosition(
      Math.round(player.x),
      Math.round(this.session.playerY(player)),
    );
    if (this.playerEye) this.playerEye.x = player.face * 2;
    if (this.playerTorch) {
      this.playerTorch.x = player.face * 9;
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
    this.ghostNode?.setPosition(
      Math.round(ghost.x),
      Math.round(this.session.ghostY(ghost)) + bob,
    );
    this.ghostNode?.setAlpha(ghost.dormT > 0 ? 0.35 : 0.9);
    this.ghostZ?.setVisible(ghost.dormT > 0);
  }

  private drawLighting(): void {
    const dark = this.darkGfx;
    const light = this.lightGfx;
    if (!dark || !light) return;
    dark.clear();
    light.clear();
    if (this.session.cheats.light) return;
    const camera = this.cameras.main;
    dark.fillStyle(ART.dark, 0.9);
    dark.fillRect(
      Math.round(camera.scrollX) - 10,
      Math.round(camera.scrollY) - 10,
      camera.width + 20,
      camera.height + 20,
    );

    const level = this.session.level;
    for (const room of level.rooms) {
      const y = FLOOR_Y[room.f] ?? 110;
      // Moonlight through the back-wall window, even in unlit rooms.
      ditherEllipse(light, Math.round((room.x0 + room.x1) / 2), y - ROOM_H + 37, 18, 14, 0x0c0c1a, {
        cellX: 6,
        cellY: 3,
      });
      if (!room.lampOn) continue;
      light.fillStyle(0x4a3a16, 0.85);
      light.fillRect(room.x0, y - ROOM_H, room.x1 - room.x0, ROOM_H);
      // Stepped dither rings under the ceiling lamp.
      const cx = this.lampX(room);
      ditherEllipse(light, cx, y - ROOM_H + 20, 26, 18, 0x241c0a, { cellX: 6, cellY: 3 });
      ditherEllipse(light, cx, y - ROOM_H + 20, 14, 10, 0x302610, { cellX: 4, cellY: 2 });
    }

    const player = this.session.player;
    const px = Math.round(player.x);
    const py = Math.round(this.session.playerY(player));

    // Torch halo as stepped dither rings.
    ditherEllipse(light, px, py - 22, 64, 52, 0x120e06, { cellX: 8, cellY: 4 });
    ditherEllipse(light, px, py - 22, 40, 32, 0x1e180a, { cellX: 6, cellY: 3 });
    ditherEllipse(light, px, py - 22, 20, 16, 0x332a12, { cellX: 4, cellY: 2 });
    pixelEllipse(light, px, py - 22, 9, 7, 0x4a3a16);

    if (player.flash && (player.battery > 0 || this.session.cheats.power)) {
      const tipX = px + player.face * 235;
      ditherPolygon(
        light,
        [
          [px, py - 24],
          [tipX, py - 78],
          [tipX, py + 26],
        ],
        0x2a220e,
        { rowStep: 6, period: 12, duty: 5 },
      );
      ditherEllipse(light, px + player.face * 120, py - 26, 40, 30, 0x1a1408, {
        cellX: 8,
        cellY: 4,
      });
    }
    if (player.matchT > 0) {
      const flicker = Math.round(Math.sin(this.time.now / 180) * 4);
      ditherEllipse(light, px, py - 24, 60 + flicker, 48 + flicker, 0x241408, {
        cellX: 8,
        cellY: 4,
      });
      ditherEllipse(light, px, py - 24, 32 + flicker, 24, 0x34200c, { cellX: 4, cellY: 2 });
      pixelEllipse(light, px, py - 28, 4, 6, 0x503010);
    }

    const ghost = this.session.ghost;
    ditherEllipse(
      light,
      Math.round(ghost.x),
      Math.round(this.session.ghostY(ghost)) - 26,
      30,
      24,
      0x101020,
      { cellX: 6, cellY: 3 },
    );
    const exitY = FLOOR_Y[level.exit.f] ?? 110;
    ditherEllipse(light, level.exit.x, exitY - 50, 28, 24, 0x201808, { cellX: 6, cellY: 3 });
    for (const item of level.items) {
      if (item.taken) continue;
      pixelRect(
        light,
        Math.round(item.x) - 1,
        Math.round((FLOOR_Y[item.f] ?? 110) - 17),
        3,
        3,
        0x2a220e,
      );
    }
  }

  private drawMinimap(): void {
    const g = this.minimapGfx;
    if (!g) return;
    g.clear();
    const level = this.session.level;
    const camera = this.cameras.main;
    const width = 150;
    const row = 18;
    const mx = camera.width - width - 32;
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
