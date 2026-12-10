import Phaser from "phaser";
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
  type HauntedItem,
  type HauntedRoom,
} from "./logic";

const BACKGROUND = 0x0a0e17;
const HOUSE_FLOOR = 0x141a2b;
const HOUSE_EDGE = 0x26304a;
const ROOM_LIT = 0x221d10;
const FURNITURE_DARK = 0x1d2537;
const FURNITURE_LIGHT = 0x2c3852;
const PLAYER_COLOR = 0x22d3ee;
const GHOST_COLOR = 0xc7d2fe;
const LAMP_COLOR = 0xfde68a;

const DEPTH_LABEL = 5;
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
  private playerMatch: Phaser.GameObjects.Arc | null = null;
  private ghostZ: Phaser.GameObjects.Text | null = null;
  private darkGfx: Phaser.GameObjects.Graphics | null = null;
  private lightGfx: Phaser.GameObjects.Graphics | null = null;
  private minimapGfx: Phaser.GameObjects.Graphics | null = null;
  private minimapLetters: Phaser.GameObjects.Text[] = [];
  private roomLabels: Phaser.GameObjects.Text[] = [];
  private toastText: Phaser.GameObjects.Text | null = null;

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
    this.cameras.main.setBackgroundColor(BACKGROUND);
    this.worldGfx = this.add.graphics().setDepth(0);
    this.itemLayer = this.add.container(0, 0).setDepth(DEPTH_ITEMS);
    this.ghostNode = this.buildGhost();
    this.playerNode = this.buildPlayer();
    this.darkGfx = this.add.graphics().setDepth(DEPTH_DARK);
    this.lightGfx = this.add.graphics().setDepth(DEPTH_LIGHT);
    this.lightGfx.setBlendMode(Phaser.BlendModes.ADD);
    this.minimapGfx = this.add.graphics().setScrollFactor(0).setDepth(DEPTH_MINIMAP);
    this.toastText = this.add
      .text(0, 16, "", {
        fontFamily: "system-ui, sans-serif",
        fontSize: "13px",
        fontStyle: "bold",
        color: "#e7eaf2",
        align: "center",
      })
      .setOrigin(0.5, 0)
      .setScrollFactor(0)
      .setDepth(DEPTH_TOAST)
      .setAlpha(0);
    for (let i = 0; i < 4; i += 1) {
      this.minimapLetters.push(
        this.add
          .text(0, 0, ["A", "U", "G", "B"][i] ?? "", {
            fontFamily: "monospace",
            fontSize: "9px",
            color: "#4d5670",
          })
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
    this.toastText?.setPosition(this.cameras.main.width / 2, 16);
  }

  private showToast(message: string): void {
    this.toastText?.setText(message).setAlpha(1);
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

    for (const floor of level.floors) {
      g.fillStyle(HOUSE_FLOOR, 1);
      g.fillRect(floor.x0 - 10, floor.y, floor.x1 - floor.x0 + 20, 10);
      g.lineStyle(2, HOUSE_EDGE, 1);
      g.strokeRect(floor.x0 - 10, floor.y - ROOM_H, floor.x1 - floor.x0 + 20, ROOM_H + 10);
    }
    const attic = level.floors[0];
    if (attic) {
      g.lineStyle(2, HOUSE_EDGE, 1);
      g.beginPath();
      g.moveTo(attic.x0 - 24, attic.y - ROOM_H);
      g.lineTo((attic.x0 + attic.x1) / 2, attic.y - ROOM_H - 42);
      g.lineTo(attic.x1 + 24, attic.y - ROOM_H);
      g.strokePath();
    }

    for (const room of level.rooms) {
      const y = FLOOR_Y[room.f] ?? 110;
      if (room.lampOn) {
        g.fillStyle(ROOM_LIT, 1);
        g.fillRect(room.x0, y - ROOM_H, room.x1 - room.x0, ROOM_H);
      }
      if (room.i > 0) {
        g.lineStyle(2, HOUSE_EDGE, 1);
        g.lineBetween(room.x0, y - ROOM_H, room.x0, y);
      }
      this.drawFurniture(g, room, y);
      if (room.sw) {
        g.fillStyle(FURNITURE_LIGHT, 1);
        g.fillRect(room.sw.x - 5, y - 66, 10, 16);
        g.fillStyle(room.lampOn ? LAMP_COLOR : 0x4d5670, 1);
        g.fillRect(room.sw.x - 3, room.lampOn ? y - 64 : y - 56, 6, 6);
      }
      if (room.lampOn) {
        const cx = (room.x0 + room.x1) / 2;
        g.lineStyle(2, 0x4d5670, 1);
        g.lineBetween(cx, y - ROOM_H, cx, y - ROOM_H + 14);
        g.fillStyle(LAMP_COLOR, 1);
        g.fillCircle(cx, y - ROOM_H + 20, 6);
      }
    }

    for (const stair of level.stairs) {
      const yT = FLOOR_Y[stair.fTop] ?? 110;
      const yB = FLOOR_Y[stair.fBot] ?? 110;
      g.lineStyle(3, stair.locked ? 0x3d3050 : 0x33405f, 1);
      g.beginPath();
      const steps = 6;
      for (let i = 0; i <= steps; i += 1) {
        const sx = stair.x - STAIR_HALF + (2 * STAIR_HALF * i) / steps;
        const sy = yB + ((yT - yB) * i) / steps;
        if (i === 0) g.moveTo(sx, sy);
        else {
          g.lineTo(sx, sy + (yT - yB) / steps);
          g.lineTo(sx, sy);
        }
      }
      g.strokePath();
      if (stair.locked) {
        const lx = stair.x - STAIR_HALF;
        const ly = yB - 14;
        g.lineStyle(2.5, 0xf87171, 1);
        g.strokeRect(lx - 7, ly - 4, 14, 11);
        g.beginPath();
        g.arc(lx, ly - 4, 5, Math.PI, 0);
        g.strokePath();
      }
    }

    for (const door of level.doors) {
      const y = FLOOR_Y[door.f] ?? 110;
      if (door.open) {
        g.lineStyle(2, 0x3b476b, 1);
        g.strokeRect(door.x - 5, y - 72, 10, 72);
        g.fillStyle(0x3b476b, 0.5);
        g.fillRect(door.x - 5, y - 72, 3, 72);
      } else {
        g.fillStyle(0x46536f, 1);
        g.fillRoundedRect(door.x - 6, y - 74, 12, 74, 3);
        g.fillStyle(LAMP_COLOR, 1);
        g.fillCircle(door.x + 2, y - 36, 2);
      }
    }

    {
      const y = FLOOR_Y[level.exit.f] ?? 110;
      const x = level.exit.x;
      const won = this.session.phase === "won";
      g.fillStyle(won ? 0x14532d : 0x3f2d12, 1);
      g.fillRoundedRect(x - 22, y - 96, 44, 96, 5);
      g.lineStyle(2, won ? 0x4ade80 : 0xa16207, 1);
      g.strokeRoundedRect(x - 22, y - 96, 44, 96, 5);
      g.fillStyle(BACKGROUND, 1);
      g.fillRect(x - 9, y - 72, 18, 24);
      g.fillStyle(LAMP_COLOR, 1);
      for (let i = 0; i < 6; i += 1) {
        g.fillRect(x - 6 + (i % 3) * 5, y - 68 + Math.floor(i / 3) * 8, 3, 3);
      }
    }

    this.rebuildLabels();
  }

  private drawFurniture(g: Phaser.GameObjects.Graphics, room: HauntedRoom, y: number): void {
    const cx = (room.x0 + room.x1) / 2;
    const c1 = FURNITURE_DARK;
    const c2 = FURNITURE_LIGHT;
    const rect = (x: number, top: number, w: number, height: number, color: number): void => {
      g.fillStyle(color, 1);
      g.fillRect(x, top, w, height);
    };
    switch (room.type) {
      case "Bedroom":
        rect(cx - 60, y - 26, 120, 26, c1);
        rect(cx - 66, y - 42, 12, 42, c2);
        rect(cx - 48, y - 34, 28, 10, c2);
        break;
      case "Study":
        rect(cx - 50, y - 30, 100, 8, c2);
        rect(cx - 44, y - 22, 8, 22, c1);
        rect(cx + 36, y - 22, 8, 22, c1);
        rect(cx - 18, y - 46, 36, 16, c1);
        break;
      case "Library":
        rect(cx - 55, y - 72, 110, 72, c1);
        for (let i = 0; i < 5; i += 1) {
          rect(cx - 47 + i * 20, y - 64, 12, 26, c2);
          rect(cx - 47 + i * 20, y - 32, 12, 24, c2);
        }
        break;
      case "Bathroom":
        rect(cx - 45, y - 24, 90, 24, c2);
        rect(cx - 38, y - 30, 76, 8, c1);
        break;
      case "Kitchen":
        rect(cx - 55, y - 30, 110, 30, c1);
        rect(cx - 55, y - 36, 110, 6, c2);
        g.lineStyle(3, c2, 1);
        g.strokeCircle(cx - 18, y - 46, 9);
        break;
      case "Dining":
        rect(cx - 60, y - 28, 120, 8, c2);
        rect(cx - 50, y - 20, 8, 20, c1);
        rect(cx + 42, y - 20, 8, 20, c1);
        rect(cx - 8, y - 44, 16, 16, c1);
        break;
      case "Living Room":
        rect(cx - 60, y - 24, 120, 24, c1);
        rect(cx - 66, y - 40, 12, 40, c2);
        rect(cx + 54, y - 40, 12, 40, c2);
        break;
      case "Hall":
        rect(cx - 40, y - 62, 80, 4, c2);
        rect(cx - 30, y - 58, 4, 22, c2);
        rect(cx + 26, y - 58, 4, 22, c2);
        break;
      case "Foyer":
        rect(cx - 34, y - 4, 68, 4, c2);
        break;
      case "Attic":
        rect(cx - 52, y - 30, 44, 30, c1);
        rect(cx + 8, y - 22, 40, 22, c1);
        break;
      case "Storage":
      case "Cellar":
        rect(cx - 56, y - 28, 40, 28, c1);
        rect(cx - 10, y - 38, 42, 38, c1);
        rect(cx + 38, y - 20, 26, 20, c1);
        break;
      case "Crawl Space":
        rect(cx - 40, y - 14, 80, 14, c1);
        break;
      case "Boiler Room":
        g.fillStyle(c1, 1);
        g.fillCircle(cx, y - 26, 24);
        rect(cx - 4, y - 66, 8, 22, c2);
        break;
      case "Wine Cellar":
        rect(cx - 50, y - 52, 100, 52, c1);
        g.fillStyle(c2, 1);
        for (let i = 0; i < 4; i += 1) g.fillCircle(cx - 36 + i * 24, y - 26, 7);
        break;
      default:
        rect(cx - 40, y - 24, 80, 24, c1);
    }
  }

  private rebuildLabels(): void {
    for (const label of this.roomLabels) label.destroy();
    this.roomLabels = [];
    for (const room of this.session.level.rooms) {
      const y = FLOOR_Y[room.f] ?? 110;
      this.roomLabels.push(
        this.add
          .text(room.x0 + 10, y - ROOM_H + 16, room.type.toUpperCase(), {
            fontFamily: "system-ui, sans-serif",
            fontSize: "10px",
            fontStyle: "bold",
            color: room.lampOn ? "#a89968" : "#4d5670",
          })
          .setDepth(DEPTH_LABEL),
      );
    }
    const exit = this.session.level.exit;
    const exitY = FLOOR_Y[exit.f] ?? 110;
    this.roomLabels.push(
      this.add
        .text(exit.x, exitY - 102, "EXIT", {
          fontFamily: "system-ui, sans-serif",
          fontSize: "10px",
          fontStyle: "bold",
          color: "#fde68a",
        })
        .setOrigin(0.5, 1)
        .setDepth(DEPTH_LABEL),
    );
  }

  private rebuildItems(): void {
    const layer = this.itemLayer;
    if (!layer) return;
    layer.removeAll(true);
    for (const item of this.session.level.items) {
      if (item.taken) continue;
      const icon = this.buildItem(item);
      icon.setPosition(item.x, (FLOOR_Y[item.f] ?? 110) - 16);
      layer.add(icon);
    }
  }

  private buildItem(item: HauntedItem): Phaser.GameObjects.Graphics {
    const g = this.add.graphics();
    const kind = item.kind;
    if (kind.startsWith("clue-")) {
      const sub = kind.slice(5);
      g.fillStyle(0xfbbf24, 1);
      g.fillRoundedRect(-9, -9, 18, 18, 4);
      g.fillStyle(BACKGROUND, 1);
      if (sub === "books") {
        g.fillRect(-5, -5, 3, 10);
        g.fillRect(-1, -5, 3, 10);
        g.fillRect(3, -5, 3, 10);
      } else if (sub === "clock") {
        g.fillCircle(0, 0, 5);
        g.lineStyle(1.5, 0xfbbf24, 1);
        g.lineBetween(0, 0, 0, -3);
      } else if (sub === "roses") {
        g.fillCircle(-3, -2, 2.4);
        g.fillCircle(3, -2, 2.4);
        g.fillCircle(0, 3, 2.4);
      } else {
        g.fillRect(-5, -5, 10, 10);
        g.fillStyle(0xfbbf24, 1);
        g.fillRect(-5, -5, 10, 3);
      }
    } else if (kind === "note") {
      g.fillStyle(0xe7eaf2, 1);
      g.fillRect(-7, -9, 14, 18);
      g.lineStyle(1.5, 0x8b93a7, 1);
      g.lineBetween(-4, -4, 4, -4);
      g.lineBetween(-4, 0, 4, 0);
      g.lineBetween(-4, 4, 2, 4);
    } else if (kind === "key") {
      g.lineStyle(2.5, 0xfde68a, 1);
      g.strokeCircle(-3, -3, 4);
      g.lineBetween(0, 0, 7, 7);
      g.lineBetween(4, 4, 7, 1);
    } else if (kind === "battery") {
      g.fillStyle(0x34d399, 1);
      g.fillRoundedRect(-6, -8, 12, 16, 3);
      g.fillRect(-2, -11, 4, 3);
    } else if (kind === "matches") {
      g.lineStyle(2.5, 0xd6b98c, 1);
      g.lineBetween(-4, 8, 4, -6);
      g.fillStyle(0xf87171, 1);
      g.fillCircle(4, -6, 3);
    } else if (kind === "salts") {
      g.fillStyle(0x38bdf8, 1);
      g.fillRoundedRect(-7, -7, 14, 14, 3);
      g.fillStyle(BACKGROUND, 1);
      g.fillRect(-4, -2, 8, 4);
    }
    return g;
  }

  private buildPlayer(): Phaser.GameObjects.Container {
    const body = this.add.rectangle(0, -16, 16, 28, PLAYER_COLOR);
    const head = this.add.circle(0, -37, 7, 0xe7eaf2);
    this.playerEye = this.add.rectangle(2, -39, 3, 3, BACKGROUND);
    this.playerTorch = this.add.rectangle(9, -24, 7, 5, LAMP_COLOR).setVisible(false);
    this.playerMatch = this.add.circle(-11, -26, 3.5, 0xfb923c).setVisible(false);
    const label = this.add
      .text(0, -50, "You", {
        fontFamily: "system-ui, sans-serif",
        fontSize: "10px",
        color: "#22d3ee",
      })
      .setOrigin(0.5, 1);
    const node = this.add.container(0, 0, [
      body,
      head,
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
    g.fillStyle(GHOST_COLOR, 1);
    g.fillCircle(0, -30, 20);
    g.fillRect(-20, -30, 40, 22);
    for (let i = 0; i < 4; i += 1) g.fillCircle(-15 + i * 10, -8, 5);
    g.fillStyle(0x1e1b4b, 1);
    g.fillCircle(-7, -32, 3);
    g.fillCircle(7, -32, 3);
    this.ghostZ = this.add
      .text(22, -44, "z z", {
        fontFamily: "system-ui, sans-serif",
        fontSize: "12px",
        fontStyle: "bold",
        color: "#8b93a7",
      })
      .setVisible(false);
    const node = this.add.container(0, 0, [g, this.ghostZ]);
    node.setDepth(DEPTH_ACTORS);
    node.setAlpha(0.8);
    return node;
  }

  private syncActors(): void {
    const player = this.session.player;
    this.playerNode?.setPosition(player.x, this.session.playerY(player));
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
    const bob = Math.sin((this.time.now / 1000) * 2.2) * 5;
    this.ghostNode?.setPosition(ghost.x, this.session.ghostY(ghost) + bob);
    this.ghostNode?.setAlpha(ghost.dormT > 0 ? 0.35 : 0.8);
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
    dark.fillStyle(0x04060d, 0.93);
    dark.fillRect(camera.scrollX - 10, camera.scrollY - 10, camera.width + 20, camera.height + 20);

    const level = this.session.level;
    for (const room of level.rooms) {
      if (!room.lampOn) continue;
      const y = FLOOR_Y[room.f] ?? 110;
      light.fillStyle(0x6b5320, 0.85);
      light.fillRect(room.x0, y - ROOM_H, room.x1 - room.x0, ROOM_H);
    }

    const player = this.session.player;
    const px = player.x;
    const py = this.session.playerY(player);
    light.fillStyle(0xffe9b0, 0.55);
    light.fillCircle(px, py - 22, 68);
    if (player.flash && (player.battery > 0 || this.session.cheats.power)) {
      light.fillStyle(0xfff2c0, 0.08);
      light.fillTriangle(px, py - 24, px + player.face * 235, py - 78, px + player.face * 235, py + 26);
      light.fillStyle(0xfff2c0, 0.2);
      light.fillCircle(px + player.face * 90, py - 24, 120);
    }
    if (player.matchT > 0) {
      light.fillStyle(0xffb066, 0.35);
      light.fillCircle(px, py - 24, 120 + Math.sin(this.time.now / 180) * 6);
    }

    const ghost = this.session.ghost;
    light.fillStyle(GHOST_COLOR, 0.12);
    light.fillCircle(ghost.x, this.session.ghostY(ghost) - 26, 44);
    const exitY = FLOOR_Y[level.exit.f] ?? 110;
    light.fillStyle(0xfde68a, 0.12);
    light.fillCircle(level.exit.x, exitY - 50, 42);
    for (const item of level.items) {
      if (item.taken) continue;
      light.fillStyle(0xffd27a, 0.1);
      light.fillCircle(item.x, (FLOOR_Y[item.f] ?? 110) - 16, 17);
    }
  }

  private drawMinimap(): void {
    const g = this.minimapGfx;
    if (!g) return;
    g.clear();
    const level = this.session.level;
    const camera = this.cameras.main;
    const width = 150;
    const mx = camera.width - width - 26;
    const my = 22;
    const scale = width / level.worldW;
    g.fillStyle(0x0d1220, 0.85);
    g.fillRoundedRect(mx - 10, my - 10, width + 20, 4 * 16 + 14, 8);
    for (const [f, floor] of level.floors.entries()) {
      const letter = this.minimapLetters[f];
      letter?.setPosition(mx - 8, my + f * 16);
      for (const id of floor.rooms) {
        const room = level.rooms.find((candidate) => candidate.id === id);
        if (!room) continue;
        g.fillStyle(room.lampOn ? 0x3a331a : 0x1b2236, 1);
        g.fillRect(mx + room.x0 * scale, my + f * 16, (room.x1 - room.x0) * scale - 1, 10);
      }
    }
    g.fillStyle(0xfde68a, 1);
    g.fillRect(mx + level.exit.x * scale - 1, my + level.exit.f * 16, 3, 10);
    g.fillStyle(0x22d3ee, 1);
    g.fillCircle(mx + this.session.player.x * scale, my + this.session.player.f * 16 + 5, 3);
    g.fillStyle(0xf87171, 1);
    g.fillCircle(
      mx + this.session.ghost.x * scale,
      my + this.session.ghost.f * 16 + 5,
      3 + Math.sin(this.time.now / 180),
    );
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
