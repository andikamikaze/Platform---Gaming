/*
 * Phaser view for War of Survivors. All rules live in logic.ts and the
 * campaign state in session.ts; this file draws the shelter at night, the
 * survivor cards and the command panel in the shared pixel kit (VGA palette,
 * 2px bevels, stamped sprites, segmented meters), and turns pointer, keyboard
 * and touch-pad input into actions.
 */
import Phaser from "phaser";
import type { RoomContext } from "../../core/rooms/types";
import type { GameShell } from "../../shell/GameShell";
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
  stampSprite,
  wellRect,
  type PixelTextSize,
} from "../../engine/pixel";
import {
  ACTS,
  ACT_META,
  EXH,
  FACILITY_META,
  FACILITY_ORDER,
  MAX_BOARDS,
  SURVIVORS,
  ZONES,
  ZONE_ORDER,
  bunkerChecks,
  bunkerReadiness,
  checklist,
  clamp,
  estimateDefense,
  living,
  raidOn,
  sanitizeAction,
  scoreOf,
  type ActionType,
  type FacilityId,
  type Survivor,
  type ZoneId,
} from "./logic";
import { CAMPAIGN_LEVELS, levelLabel } from "./levels";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import type { OnlineWarAction, OnlineWarState } from "./online";
import { WarSession, type CheatOp, type WarResult } from "./session";

const C = cartridge("war-of-survivors");

/** Scene-local colour roles: the cartridge plus OS 9x chrome from VGA/MIX. */
const COL = {
  bg: C.field,
  bgDeep: C.fieldDeep,
  panel: C.surface,
  panelDeep: C.surfaceDeep,
  ink: C.ink,
  paper: C.paper,
  accent: C.accent,
  rival: C.rival,
  danger: C.danger,
  reward: C.reward,
  prop: C.prop,
  text: C.text,
  chrome: VGA.silver,
  chromeLight: MIX.silverLight,
  chromeDark: MIX.inkMuted,
  gray: VGA.gray,
  deepGray: MIX.deepGray,
  white: VGA.white,
  black: VGA.black,
  blue: VGA.blue,
  cyan: VGA.cyan,
  yellow: VGA.yellow,
  green: VGA.green,
  lime: VGA.lime,
  olive: VGA.olive,
  maroon: VGA.maroon,
  deepMaroon: MIX.deepMaroon,
  brown: MIX.brown,
  brownLight: MIX.brownLight,
  navy: VGA.navy,
  deepNavy: MIX.deepNavy,
  purple: VGA.purple,
  magenta: VGA.magenta,
} as const;

const SKY_KEY = "wos-sky";
const SKY_RAID_KEY = "wos-sky-raid";

const PAD_CONTROLS = [
  "up",
  "down",
  "left",
  "right",
  "rest",
  "scavenge",
  "guard",
  "board",
  "heal",
  "dig",
  "build",
  "scout",
  "end",
  "hint",
] as const;

const ACTION_SHORT: Record<ActionType, string> = {
  rest: "Rest",
  scavenge: "Scav",
  guard: "Guard",
  board: "Board",
  heal: "Heal",
  dig: "Dig",
  build: "Build",
  scout: "Scout",
};

/** Star positions as fractions of the battlefield rect. */
const STARS: ReadonlyArray<readonly [number, number]> = [
  [0.1, 0.2],
  [0.3, 0.12],
  [0.55, 0.18],
  [0.72, 0.1],
  [0.9, 0.24],
  [0.2, 0.32],
  [0.48, 0.28],
];

/* ------------------------------ stamped art ------------------------------- */

interface Glyph {
  rows: readonly string[];
  palette: Record<string, number>;
}

const GLYPH = {
  shield: {
    rows: ["WWWWW", "WBBBW", "WBBBW", "WWWWW", ".WWW.", "..W.."],
    palette: { W: VGA.silver, B: VGA.blue },
  },
  skull: {
    rows: [".WWWWW.", "RWWWWWR", "WKWWWKW", "WWWWWWW", ".WWKWW.", "..WWW..", "..W.W.."],
    palette: { W: VGA.white, K: VGA.black, R: VGA.red },
  },
  bag: {
    rows: [".W.W.", "WWWWW", "WBBBW", "WBKLW", "WBBBW", "WWWWW"],
    palette: { W: MIX.brownLight, B: MIX.brown, K: VGA.black, L: VGA.yellow },
  },
  moon: {
    rows: ["..SS..", ".SS...", "SS....", "SS....", ".SS...", "..SS.."],
    palette: { S: MIX.silverLight },
  },
  hammer: {
    rows: ["..WWW.", ".WWWWW", "..WWW.", "...W..", "...W..", "...W.."],
    palette: { W: VGA.silver },
  },
  cross: {
    rows: ["..RR..", "..RR..", "RRRRRR", "RRRRRR", "..RR..", "..RR.."],
    palette: { R: VGA.red },
  },
  pick: {
    rows: ["W.....W", "WW...WW", ".WW.WW.", "..WWW..", "...W...", "...W..."],
    palette: { W: VGA.silver },
  },
  house: {
    rows: ["...W...", "..WWW..", ".WWWWW.", "WWWWWWW", "WW.W.WW", "WW.W.WW"],
    palette: { W: MIX.brownLight },
  },
  eye: {
    rows: ["..WWW..", ".W...W.", "W..K..W", ".W...W.", "..WWW.."],
    palette: { W: VGA.cyan, K: VGA.black },
  },
  star: {
    rows: ["..Y..", ".YYY.", "YYYYY", ".YYY.", ".Y.Y."],
    palette: { Y: VGA.yellow },
  },
  check: {
    rows: ["....L", "...LL", "L.LL.", "LLL..", ".L..."],
    palette: { L: VGA.lime },
  },
  box: {
    rows: ["MMMMM", "M...M", "M...M", "M...M", "MMMMM"],
    palette: { M: VGA.silver },
  },
  alert: {
    rows: [".R.", ".R.", ".R.", "...", ".R."],
    palette: { R: VGA.red },
  },
  storage: {
    rows: [".WWWWW.", "WBBBBBW", "WBLLLBW", "WBLLLBW", "WBLLLBW", "WBBBBBW", ".WWWWW."],
    palette: { W: MIX.brownLight, B: MIX.brown, L: VGA.olive },
  },
  bed: {
    rows: [".......", "WW.....", "WW.....", "WWWWWWW", "WPPPPWW", "WPPPPWW", "WWWWWWW"],
    palette: { W: MIX.brown, P: VGA.white },
  },
  farm: {
    rows: ["...G...", "..GGG..", "G..G..G", ".G.G.G.", "...G...", "BBBBBBB", ".BBBBB."],
    palette: { G: VGA.lime, B: MIX.brown },
  },
  generator: {
    rows: ["...YY.", "..YY..", ".YY...", "YYYYY.", "..YY..", ".YY...", "YY...."],
    palette: { Y: VGA.yellow },
  },
  radio: {
    rows: ["...W...", "..WWW..", "...W...", "..W.W..", ".W...W.", "...W...", "..WWW.."],
    palette: { W: VGA.cyan },
  },
} satisfies Record<string, Glyph>;

const ACTION_GLYPH: Record<ActionType, Glyph> = {
  rest: GLYPH.moon,
  scavenge: GLYPH.bag,
  guard: GLYPH.shield,
  board: GLYPH.hammer,
  heal: GLYPH.cross,
  dig: GLYPH.pick,
  build: GLYPH.house,
  scout: GLYPH.eye,
};

/** Stamps a character-grid glyph centred on x/y. */
function stamp(g: Phaser.GameObjects.Graphics, glyph: Glyph, x: number, y: number, scale = 1): void {
  stampSprite(g, glyph.rows, glyph.palette, x, y, scale);
}

export interface WarSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface Layout {
  width: number;
  height: number;
  wide: boolean;
  compact: boolean;
  left: Rect;
  right: Rect | null;
}

interface ButtonOptions {
  label: string;
  sub?: string;
  enabled: boolean;
  active?: boolean;
  primary?: boolean;
  glyph?: Glyph;
  onClick: () => void;
}

function statusTags(p: Survivor): string[] {
  if (!p.alive) return ["Fallen"];
  const tags: string[] = [];
  if (p.hp <= 40) tags.push("Wounded");
  if (p.hunger >= 80) tags.push("Starving");
  else if (p.hunger >= 55) tags.push("Hungry");
  if (p.fatigue >= EXH) tags.push("Exhausted");
  else if (p.fatigue >= 55) tags.push("Tired");
  return tags.length ? tags.slice(0, 2) : ["Steady"];
}

function isCritical(p: Survivor): boolean {
  return p.hp <= 40 || p.hunger >= 80 || p.fatigue >= EXH;
}

export class WarOfSurvivorsScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: WarSceneHooks;
  private readonly session: WarSession;
  private root: Phaser.GameObjects.Container | null = null;
  private selected = "marko";
  private lastZone: ZoneId = "market";
  private toastMessage = "";
  private toastTimer: Phaser.Time.TimerEvent | null = null;
  private hint: { pid: string; zone: ZoneId | null } | null = null;
  private hintTimer: Phaser.Time.TimerEvent | null = null;
  private selectedRoom = 0;
  private selectedFacility: FacilityId = "storage";
  private ready = false;

  constructor(shell: GameShell, hooks: WarSceneHooks) {
    super("war-of-survivors");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new WarSession({
      // Never emit HUD updates from the session constructor: this.ready is
      // false until create() has run and the scene is fully wired.
      onHud: () => {
        if (this.ready) this.updateHud();
      },
      onEnd: (result) => this.showResult(result),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(COL.bg);
    this.input.mouse?.disableContextMenu();
    this.root = this.add.container(0, 0);
    this.selected = this.session.state.party[0]?.id ?? "marko";
    this.bindInput();
    this.scale.on("resize", this.onResize, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.onResize, this);
      this.toastTimer?.remove(false);
      this.hintTimer?.remove(false);
      this.input.keyboard?.removeAllListeners();
    });
    this.ready = true;
    this.renderAll();
    this.updateHud();
  }

  update(): void {
    const pressed: Record<string, boolean> = {};
    for (const control of PAD_CONTROLS) pressed[control] = this.shell.consumePress(0, control);
    if (!this.canAct()) return;
    if (pressed.left) this.cycleSurvivor(-1);
    if (pressed.right) this.cycleSurvivor(1);
    if (pressed.up) this.cycleZone(-1);
    if (pressed.down) this.cycleZone(1);
    if (pressed.rest) this.assign({ type: "rest", zone: null });
    if (pressed.scavenge) this.assign({ type: "scavenge", zone: this.lastZone });
    if (pressed.guard) this.assign({ type: "guard", zone: null });
    if (pressed.board) this.assign({ type: "board", zone: null });
    if (pressed.heal) this.assign({ type: "heal", zone: null });
    if (pressed.dig) this.assign({ type: "dig", zone: null, room: this.selectedRoom });
    if (pressed.build)
      this.assign({
        type: "build",
        zone: null,
        facility: this.selectedFacility,
        room: this.selectedRoom,
      });
    if (pressed.scout) this.assign({ type: "scout", zone: null });
    if (pressed.hint) this.showHint();
    if (pressed.end) this.endDay();
  }

  /* ------------------------------- public API ------------------------------- */

  setPaused(paused: boolean): void {
    this.session.setPaused(paused);
    if (paused) {
      // Drop any queued pad presses so they do not fire after resuming.
      for (const control of PAD_CONTROLS) this.shell.consumePress(0, control);
      this.scene.pause();
    } else {
      this.scene.resume();
    }
    this.updateHud();
    this.renderAll();
  }

  restartLevel(): void {
    this.shell.hideDialog("result");
    this.hint = null;
    this.session.restart();
    this.selected = this.session.state.party[0]?.id ?? "marko";
    this.renderAll();
    this.updateHud();
  }

  /** Pause menu: wipe progress and start the campaign over at level 1. */
  newGame(): void {
    if (this.session.onlineMode) return;
    this.shell.hideDialog("result");
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.hint = null;
    this.session.newGame();
    this.selected = this.session.state.party[0]?.id ?? "marko";
    this.renderAll();
    this.updateHud();
  }

  nextLevel(): void {
    this.shell.hideDialog("result");
    this.hint = null;
    this.session.next();
    this.selected = this.session.state.party[0]?.id ?? "marko";
    this.renderAll();
    this.updateHud();
  }

  /** Loads an arbitrary level for practice; progress and bests are never saved. */
  loadLevel(index: number): void {
    this.shell.hideDialog("result");
    this.hint = null;
    this.session.cheat("level", Math.max(1, Math.floor(index)));
    this.selected = this.session.state.party[0]?.id ?? "marko";
    this.renderAll();
    this.updateHud();
  }

  /** Level block for the shared cheat menu. */
  cheatLevels(): CheatLevelNav {
    const session = this.session;
    if (session.onlineMode) {
      return {
        level: 1,
        disabled: true,
        hint: "Level jumps are unavailable in online rooms.",
        select: () => {},
        next: () => {},
        prev: () => {},
      };
    }
    return {
      level: session.levelIndex,
      hint: `Levels 1-${CAMPAIGN_LEVELS} campaign, 101+ endless. Jumps are practice runs.`,
      select: (level) => this.loadLevel(level),
      next: () => this.loadLevel(session.levelIndex + 1),
      prev: () => this.loadLevel(session.levelIndex - 1),
    };
  }

  cheat(op: CheatOp, value?: number): void {
    this.session.cheat(op, value);
    this.hint = null;
    this.renderAll();
    this.updateHud();
  }

  /* -------------------------------- online --------------------------------- */

  get onlineMode(): boolean {
    return this.session.onlineMode;
  }

  enableOnline(room: RoomContext<OnlineWarState, OnlineWarAction>): void {
    this.session.enableOnline(room);
    this.renderAll();
    this.updateHud();
  }

  startRoom(): void {
    this.session.startOnline();
    this.updateHud();
  }

  destroyOnline(): void {
    this.session.destroyOnline();
  }

  /* --------------------------------- input ---------------------------------- */

  private bindInput(): void {
    const keyboard = this.input.keyboard;
    if (!keyboard) return;
    keyboard.on("keydown-H", () => {
      if (!this.keysBlocked()) this.hooks.onHelp();
    });
    keyboard.on("keydown-C", () => {
      if (!this.keysBlocked()) this.hooks.onCheats();
    });
    keyboard.on("keydown-I", () => this.showHint());
    keyboard.on("keydown-R", () => {
      if (!this.keysBlocked()) this.restartLevel();
    });
    keyboard.on("keydown-N", () => {
      if (!this.keysBlocked()) this.nextLevel();
    });
    keyboard.on("keydown-LEFT", () => this.cycleSurvivor(-1));
    keyboard.on("keydown-RIGHT", () => this.cycleSurvivor(1));
    keyboard.on("keydown-UP", () => this.cycleZone(-1));
    keyboard.on("keydown-DOWN", () => this.cycleZone(1));
    keyboard.on("keydown-ENTER", () => this.endDay());
    keyboard.on("keydown-SPACE", () => this.endDay());
    keyboard.on("keydown-Z", () => {
      this.lastZone = "ruins";
      this.assign({ type: "scavenge", zone: "ruins" });
    });
    keyboard.on("keydown-X", () => {
      this.lastZone = "market";
      this.assign({ type: "scavenge", zone: "market" });
    });
    keyboard.on("keydown-V", () => {
      this.lastZone = "clinic";
      this.assign({ type: "scavenge", zone: "clinic" });
    });
    keyboard.on("keydown-G", () => {
      this.assign({ type: "dig", zone: null, room: this.selectedRoom });
    });
    keyboard.on("keydown-B", () => {
      this.assign({
        type: "build",
        zone: null,
        facility: this.selectedFacility,
        room: this.selectedRoom,
      });
    });
    keyboard.on("keydown-T", () => {
      this.assign({ type: "scout", zone: null });
    });
    const digits = ["ONE", "TWO", "THREE", "FOUR", "FIVE"] as const;
    digits.forEach((code, index) => {
      keyboard.on(`keydown-${code}`, () => {
        const action = ACTS[index];
        if (action) this.assign({ type: action, zone: action === "scavenge" ? this.lastZone : null });
      });
    });
    keyboard.addCapture("UP,DOWN,LEFT,RIGHT,ENTER,SPACE");
  }

  private canAct(): boolean {
    return !this.shell.isPaused() && !this.shell.isDialogOpen() && this.session.canAct();
  }

  private keysBlocked(): boolean {
    return this.shell.isPaused() || this.shell.isDialogOpen() || this.shell.isPassDeviceOpen();
  }

  private selectedSurvivor(): Survivor | null {
    const alive = this.session.state.party.filter((p) => p.alive);
    return alive.find((p) => p.id === this.selected) ?? alive[0] ?? null;
  }

  private cycleSurvivor(direction: number): void {
    if (this.keysBlocked()) return;
    const alive = this.session.state.party.filter((p) => p.alive);
    if (!alive.length) return;
    let index = alive.findIndex((p) => p.id === this.selected);
    if (index < 0) index = 0;
    index = (index + direction + alive.length) % alive.length;
    this.selected = alive[index]?.id ?? this.selected;
    this.renderAll();
  }

  private cycleZone(direction: number): void {
    if (this.keysBlocked()) return;
    const index = ZONE_ORDER.indexOf(this.lastZone);
    this.lastZone = ZONE_ORDER[(index + direction + ZONE_ORDER.length) % ZONE_ORDER.length] ?? "market";
    const survivor = this.selectedSurvivor();
    if (survivor && survivor.action.type === "scavenge") {
      this.session.assign(survivor.id, { type: "scavenge", zone: this.lastZone });
    }
    this.renderAll();
    this.updateHud();
  }

  private assign(action: {
    type: ActionType;
    zone: ZoneId | null;
    facility?: FacilityId | null;
    room?: number | null;
  }): void {
    if (!this.canAct()) return;
    const survivor = this.selectedSurvivor();
    if (!survivor) return;
    const clean = sanitizeAction(action);
    if (clean.type === "scavenge" && clean.zone) this.lastZone = clean.zone;
    if (clean.type === "build" && clean.room !== null && clean.room !== undefined) {
      this.selectedRoom = clean.room;
    }
    this.session.assign(survivor.id, clean);
    this.hint = null;
    const alive = this.session.state.party.filter((p) => p.alive);
    const index = alive.findIndex((p) => p.id === survivor.id);
    if (alive.length > 1 && index >= 0) {
      this.selected = alive[(index + 1) % alive.length]?.id ?? this.selected;
    }
    this.renderAll();
    this.updateHud();
  }

  private endDay(): void {
    if (!this.canAct()) return;
    this.hint = null;
    this.session.endDay();
    const alive = this.session.state.party.filter((p) => p.alive);
    if (!alive.some((p) => p.id === this.selected)) this.selected = alive[0]?.id ?? "marko";
    this.renderAll();
    this.updateHud();
  }

  private showHint(): void {
    if (!this.canAct()) return;
    const hint = this.session.hint(this.selectedSurvivor()?.id);
    if (!hint) return;
    this.selected = hint.pid;
    if (
      (hint.action.type === "dig" || hint.action.type === "build") &&
      hint.action.room !== null &&
      hint.action.room !== undefined
    ) {
      this.selectedRoom = hint.action.room;
    }
    if (hint.action.type === "build" && hint.action.facility) {
      this.selectedFacility = hint.action.facility;
    }
    this.hint = {
      pid: hint.pid,
      zone: hint.action.type === "scavenge" ? (hint.action.zone ?? "market") : null,
    };
    this.toast(hint.text);
    this.renderAll();
    this.hintTimer?.remove(false);
    this.hintTimer = this.time.delayedCall(2600, () => {
      this.hint = null;
      this.renderAll();
    });
  }

  private toast(message: string): void {
    this.toastMessage = message;
    this.toastTimer?.remove(false);
    this.toastTimer = this.time.delayedCall(2600, () => {
      this.toastMessage = "";
      this.renderAll();
    });
  }

  private onResize(): void {
    this.renderAll();
  }

  /* --------------------------------- result --------------------------------- */

  private showResult(result: WarResult): void {
    const title = result.won ? "Ceasefire" : "The house fell silent";
    const verdict = result.won
      ? `Score ${result.score} (target ${result.targetScore}) - Alive ${result.alive}/${result.minAlive}+ - Bunker ${result.bunkerReady}% - ${
          result.targetsMet ? "Targets met" : "Survived"
        }.`
      : "The war outlasted you. Adjust the plan and retry.";
    const suffix = result.cheated
      ? " Cheat-assisted run - progress and best score not saved."
      : result.best
        ? " New best score!"
        : "";
    const body = `Level ${levelLabel(result.level)} - ${result.levelName}. ${verdict}${suffix}`;
    const actions: Array<{ label: string; variant?: "primary"; onClick: () => void }> = [
      { label: "Retry level", onClick: () => this.restartLevel() },
    ];
    if (result.won) {
      actions.push({
        label: result.endless ? "Next endless" : "Next level",
        variant: "primary",
        onClick: () => this.nextLevel(),
      });
    }
    this.shell.showDialog("result", { title, body, actions });
  }

  /* ---------------------------------- HUD ----------------------------------- */

  private updateHud(): void {
    const st = this.session.state;
    const online = this.session.onlineMode;
    const status =
      st.phase === "won"
        ? "Ceasefire"
        : st.phase === "lost"
          ? "Fallen"
          : this.shell.isPaused()
            ? "Paused"
            : online && this.session.onlineReady
              ? "Ready - waiting"
              : `Day ${st.day}/${st.level.days}`;
    this.shell.setChip("status", status);
    this.shell.setChip("level", levelLabel(this.session.levelIndex));
    this.shell.setChip("supplies", `F ${st.inv.food} - W ${st.inv.wood} - M ${st.inv.meds}`);
    this.shell.setChip("def", `${estimateDefense(st)} (${st.security}/${MAX_BOARDS})`);
    this.shell.setChip("alive", `${living(st).length}/${SURVIVORS.length}`);
    this.shell.setChip("ready", `${bunkerReadiness(st)}%`);
    this.shell.setChip("siege", `D${st.level.days} 06:00`);
    const score = online
      ? Object.values(st.scores).reduce((sum, value) => sum + value, 0)
      : scoreOf(st);
    this.shell.setChip("score", String(score));
    this.shell.setChip(
      "target",
      online
        ? `Co-op - both seats end the day - ${st.level.target.score} pts`
        : `Survive - ${st.level.target.minAlive}+ alive - ${st.level.target.score} pts`,
    );
    this.shell.setChip("best", String(this.session.bestScore));
    this.shell.setChip("area", online ? `${st.level.name} - ${this.session.onlineCode}` : st.level.name);
    this.shell.setChip("cheat", online ? "offline only" : st.cheats.used ? "used" : "off");
  }

  /* -------------------------------- rendering -------------------------------- */

  private renderAll(): void {
    if (!this.root) return;
    this.root.removeAll(true);
    const layout = this.computeLayout();
    if (layout.wide && layout.right) {
      this.drawLeftColumn(layout.left);
      this.drawRightColumn(layout.right);
    } else {
      this.drawCompactColumn(layout.left);
    }
  }

  private computeLayout(): Layout {
    const width = this.scale.width;
    const height = this.scale.height;
    const margin = 8;
    const wide = width >= 760 && width / Math.max(1, height) >= 1.1;
    if (wide) {
      const leftW = Math.floor(width * 0.62);
      const rightW = width - leftW - margin * 3;
      return {
        width,
        height,
        wide,
        compact: false,
        left: { x: margin, y: margin, w: leftW, h: height - margin * 2 },
        right: { x: margin * 2 + leftW, y: margin, w: rightW, h: height - margin * 2 },
      };
    }
    return {
      width,
      height,
      wide,
      compact: true,
      left: { x: margin, y: margin, w: width - margin * 2, h: height - margin * 2 },
      right: null,
    };
  }

  private drawLeftColumn(rect: Rect): void {
    const gap = 8;
    const battlefieldH = Math.min(190, Math.max(130, rect.h * 0.32));
    this.drawBattlefield({ x: rect.x, y: rect.y, w: rect.w, h: battlefieldH });
    let y = rect.y + battlefieldH + gap;
    const cardH = Math.min(158, Math.max(122, rect.h * 0.24));
    this.drawSurvivors({ x: rect.x, y, w: rect.w, h: cardH });
    y += cardH + gap;
    this.drawReport({ x: rect.x, y, w: rect.w, h: Math.max(0, rect.y + rect.h - y) });
  }

  private drawRightColumn(rect: Rect): void {
    let y = rect.y;
    this.drawForecast({ x: rect.x, y, w: rect.w, h: 36 });
    y += 36 + 6;
    this.drawActions({ x: rect.x, y, w: rect.w, h: 84 });
    y += 84 + 6;
    this.drawZones({ x: rect.x, y, w: rect.w, h: 44 });
    y += 44 + 6;
    this.drawBunker({ x: rect.x, y, w: rect.w, h: 112 });
    y += 112 + 6;
    this.drawEnd({ x: rect.x, y, w: rect.w, h: 44 });
    y += 44 + 6;
    this.drawChecklist({ x: rect.x, y, w: rect.w, h: Math.max(0, rect.y + rect.h - y) });
  }

  private drawCompactColumn(rect: Rect): void {
    let y = rect.y;
    const battlefieldH = 80;
    this.drawBattlefield({ x: rect.x, y, w: rect.w, h: battlefieldH });
    y += battlefieldH + 5;
    const survivorsH = 104;
    this.drawSurvivors({ x: rect.x, y, w: rect.w, h: survivorsH });
    y += survivorsH + 5;
    this.drawForecast({ x: rect.x, y, w: rect.w, h: 26 });
    y += 26 + 5;
    this.drawActions({ x: rect.x, y, w: rect.w, h: 56 });
    y += 56 + 5;
    this.drawZones({ x: rect.x, y, w: rect.w, h: 36 });
    y += 36 + 5;
    this.drawBunker({ x: rect.x, y, w: rect.w, h: 112 });
    y += 112 + 5;
    this.drawEnd({ x: rect.x, y, w: rect.w, h: 36 });
    y += 36 + 5;
    const remaining = Math.max(0, rect.y + rect.h - y);
    const reportH = Math.max(0, remaining * 0.55);
    this.drawReport({ x: rect.x, y, w: rect.w, h: reportH });
    y += reportH + 5;
    this.drawChecklist({ x: rect.x, y, w: rect.w, h: Math.max(0, rect.y + rect.h - y) });
  }

  /** Raised OS 9x panel used by every command section. */
  private panel(g: Phaser.GameObjects.Graphics, rect: Rect): void {
    bevelRect(g, rect.x, rect.y, rect.w, rect.h, {
      fill: COL.panel,
      raised: true,
      light: COL.chromeLight,
      dark: COL.chromeDark,
      thickness: 2,
    });
  }

  private label(
    x: number,
    y: number,
    value: string,
    size: PixelTextSize,
    color: number,
    originX = 0,
    originY = 0,
    bold = false,
  ): Phaser.GameObjects.Text {
    const node = this.add
      .text(x, y, value, pixelTextStyle(size, hex(color), { bold }))
      .setOrigin(originX, originY);
    this.root?.add(node);
    return node;
  }

  private fit(value: string, maxWidth: number, size: number): string {
    const maxChars = Math.max(8, Math.floor(maxWidth / (size * 0.62)));
    if (value.length <= maxChars) return value;
    let cut = maxChars - 1;
    const code = value.charCodeAt(cut - 1);
    // Never split a surrogate pair (emoji icons from logic metadata).
    if (code >= 0xd800 && code <= 0xdbff) cut -= 1;
    return `${value.slice(0, cut)}\u2026`;
  }

  /* ------------------------------- battlefield ------------------------------ */

  private drawBattlefield(rect: Rect): void {
    const st = this.session.state;
    const raid = raidOn(st.level, st.day);
    const defense = estimateDefense(st);

    // Sky: cached two-colour dither tile; raid nights add sparse red.
    const skyKey = raid ? SKY_RAID_KEY : SKY_KEY;
    patternTexture(
      this,
      skyKey,
      COL.bg,
      raid ? COL.deepMaroon : COL.bgDeep,
      raid ? DITHER.check25 : DITHER.check50,
      2,
    );
    const sky = this.add.tileSprite(rect.x, rect.y, rect.w, rect.h, skyKey).setOrigin(0, 0);
    this.root?.add(sky);

    const g = this.add.graphics();
    this.root?.add(g);

    // Ground: dark soil band with a dithered horizon.
    const groundY = rect.y + Math.round(rect.h * 0.78);
    const groundH = rect.y + rect.h - groundY;
    pixelRect(g, rect.x, groundY, rect.w, groundH, COL.panelDeep);
    ditherFill(g, rect.x, groundY, rect.w, Math.max(2, Math.round(rect.h * 0.05)), COL.panelDeep, COL.black, DITHER.check50, 2);

    // Stars and moon.
    for (const [sx, sy] of STARS) {
      pixelRect(g, rect.x + rect.w * sx, rect.y + rect.h * sy, 2, 2, COL.chromeLight);
    }
    const moonX = rect.x + rect.w * 0.9;
    const moonY = rect.y + rect.h * 0.2;
    const moonR = Math.max(4, Math.round(rect.h * 0.06));
    pixelEllipse(g, moonX, moonY, moonR, moonR, raid ? COL.yellow : COL.chromeLight);
    pixelEllipseOutline(g, moonX, moonY, moonR, moonR, COL.gray, 1);
    pixelRect(g, moonX - 2, moonY - 1, 2, 2, COL.gray);

    // The shelter: beveled body, polygon roof with a stepped dither, door.
    const houseW = Math.max(24, rect.w * 0.34);
    const houseH = Math.max(14, rect.h * 0.34);
    const houseX = rect.x + rect.w * 0.33;
    const houseY = rect.y + rect.h * 0.44;
    pixelEllipse(g, houseX + houseW / 2, groundY + 2, houseW * 0.6, Math.max(2, rect.h * 0.03), COL.black);
    bevelRect(g, houseX, houseY, houseW, houseH, {
      fill: COL.brown,
      raised: true,
      light: COL.brownLight,
      dark: COL.black,
      thickness: 2,
    });
    const roof: Array<[number, number]> = [
      [Math.round(houseX - rect.w * 0.02), Math.round(houseY)],
      [Math.round(houseX + houseW / 2), Math.round(houseY - rect.h * 0.2)],
      [Math.round(houseX + houseW + rect.w * 0.02), Math.round(houseY)],
    ];
    fillPolygon(g, roof, COL.deepMaroon);
    ditherPolygon(g, roof, COL.maroon, { rowStep: 4, period: 8, duty: 4 });
    pixelLine(g, roof[0]?.[0] ?? 0, roof[0]?.[1] ?? 0, roof[1]?.[0] ?? 0, roof[1]?.[1] ?? 0, COL.maroon, 2);
    pixelLine(g, roof[1]?.[0] ?? 0, roof[1]?.[1] ?? 0, roof[2]?.[0] ?? 0, roof[2]?.[1] ?? 0, COL.maroon, 2);
    pixelRect(g, houseX + houseW / 2 - houseW * 0.06, houseY + houseH * 0.45, houseW * 0.12, houseH * 0.55, COL.black);

    // Windows: lit well, crossbars, one plank per raised board.
    for (const offset of [0.18, 0.7]) {
      const wx = houseX + houseW * offset;
      const wy = houseY + houseH * 0.2;
      const ww = Math.max(4, houseW * 0.14);
      const wh = Math.max(4, houseH * 0.28);
      wellRect(g, wx, wy, ww, wh, raid ? COL.yellow : COL.cyan, {
        light: COL.chromeLight,
        dark: COL.black,
        thickness: 1,
      });
      pixelLine(g, wx + ww / 2, wy, wx + ww / 2, wy + wh, COL.black, 1);
      pixelLine(g, wx, wy + wh / 2, wx + ww, wy + wh / 2, COL.black, 1);
      for (let i = 0; i < st.security; i += 1) {
        pixelRect(g, wx - 1, wy + 2 + i * 4, ww + 2, 2, COL.brownLight);
      }
    }

    // Guards: stamped shields by the door, plus a label.
    const guards = living(st).filter((p) => p.action.type === "guard");
    guards.forEach((_, index) => {
      stamp(g, GLYPH.shield, houseX + houseW / 2 - 6 + index * 12, houseY + houseH * 0.9, 1);
    });
    if (guards.length) {
      this.label(
        houseX + houseW / 2 + (guards.length - 1) * 6,
        houseY + houseH * 0.6,
        "GUARD",
        12,
        COL.cyan,
        0.5,
        0,
      );
    }

    // Scavengers: stamped packs at the edge of the field with the zone initial.
    const scavengers = living(st).filter((p) => p.action.type === "scavenge");
    scavengers.forEach((p, index) => {
      const sx = rect.x + rect.w * 0.78 + index * 16;
      const sy = rect.y + rect.h * 0.8;
      stamp(g, GLYPH.bag, sx, sy, 1);
      this.label(
        sx,
        sy - 12,
        (p.action.zone ?? "market").charAt(0).toUpperCase(),
        12,
        COL.yellow,
        0.5,
        0,
      );
    });

    // Raiders: a stamped skull column on raid nights.
    if (raid) {
      for (let i = 0; i < 3; i += 1) {
        stamp(g, GLYPH.skull, rect.x + rect.w * 0.08 + i * 14, rect.y + rect.h * 0.8, 1);
      }
      // Black chip behind the label keeps the red readable on the dither.
      const raidText = `RAID ~${raid}`;
      const raidW = Math.round(raidText.length * 7.4) + 8;
      const raidX = Math.round(rect.x + rect.w * 0.08 + 14);
      const raidY = Math.round(rect.y + rect.h * 0.58);
      wellRect(g, raidX - raidW / 2, raidY - 1, raidW, 15, COL.black, {
        light: COL.chromeLight,
        dark: COL.black,
        thickness: 1,
      });
      this.label(raidX, raidY, raidText, 12, COL.danger, 0.5, 0);
    }

    // Title strip and forecast tag.
    this.label(
      rect.x + 8,
      rect.y + 6,
      this.fit(`${st.level.name.toUpperCase()} - DAY ${st.day}/${st.level.days}`, rect.w * 0.55, 12),
      12,
      COL.text,
    );
    this.label(
      rect.x + rect.w - 8,
      rect.y + 6,
      this.fit(raid ? `RAID ${raid} - DEF ${defense}` : `QUIET - DEF ${defense}`, rect.w * 0.42, 12),
      12,
      raid ? (defense >= raid ? COL.lime : COL.danger) : COL.gray,
      1,
      0,
    );

    // Toast strip: a sunken well, no alpha.
    if (this.toastMessage) {
      const stripH = 20;
      wellRect(g, rect.x + 4, rect.y + rect.h - stripH - 4, rect.w - 8, stripH, COL.black, {
        light: COL.panelDeep,
        dark: COL.black,
        thickness: 1,
      });
      this.label(
        rect.x + 9,
        rect.y + rect.h - stripH / 2 - 4,
        this.fit(this.toastMessage, rect.w - 18, 12),
        12,
        COL.text,
        0,
        0.5,
      );
    }

    // Screen frame: sunken metal around the night field.
    bevelRect(g, rect.x, rect.y, rect.w, rect.h, {
      raised: false,
      light: COL.chromeLight,
      dark: COL.black,
      thickness: 2,
    });
  }

  /* ------------------------------ survivor cards ---------------------------- */

  private drawSurvivors(rect: Rect): void {
    const gap = 6;
    const cardW = (rect.w - gap * 2) / 3;
    this.session.state.party.forEach((p, index) => {
      this.drawSurvivorCard({ x: rect.x + index * (cardW + gap), y: rect.y, w: cardW, h: rect.h }, p);
    });
  }

  private drawSurvivorCard(rect: Rect, p: Survivor): void {
    const selected = p.alive && this.selectedSurvivor()?.id === p.id;
    const hinted = this.hint?.pid === p.id;
    const g = this.add.graphics();
    this.root?.add(g);

    // Raised card: dark green ground, gray for the fallen, accent edge when
    // selected and a yellow edge when the hint points here.
    ditherFill(
      g,
      rect.x,
      rect.y,
      rect.w,
      rect.h,
      p.alive ? COL.panel : COL.deepGray,
      p.alive ? COL.bg : COL.black,
      DITHER.check25,
      4,
    );
    bevelRect(g, rect.x, rect.y, rect.w, rect.h, {
      raised: true,
      light: hinted ? COL.reward : selected ? COL.accent : COL.chromeLight,
      dark: COL.chromeDark,
      thickness: 2,
    });

    const pad = 6;
    const contentW = rect.w - pad * 2;
    this.label(rect.x + pad, rect.y + pad, p.name, 14, p.alive ? COL.text : COL.chromeDark, 0, 0, true);
    this.label(
      rect.x + rect.w - pad,
      rect.y + pad,
      this.fit(p.trait.toUpperCase(), rect.w / 2 - pad, 12),
      12,
      COL.chromeLight,
      1,
      0,
    );

    const tags = statusTags(p);
    this.label(
      rect.x + pad,
      rect.y + pad + 16,
      this.fit(tags.join(" - "), contentW, 12),
      12,
      p.alive && isCritical(p) ? COL.yellow : COL.chromeLight,
    );

    let gaugeY = rect.y + pad + 32;
    const pillH = 18;
    const pillY = rect.y + rect.h - pillH - 4;
    const gaugeGap = Math.min(20, Math.max(13, (pillY - gaugeY - 2) / 3));
    const gauges: ReadonlyArray<readonly [string, number, number]> = [
      ["HP", p.hp, COL.green],
      ["HUN", p.hunger, COL.danger],
      ["FAT", p.fatigue, COL.yellow],
    ];
    for (const [name, value, color] of gauges) {
      this.drawGauge(g, rect.x + pad, gaugeY, contentW, name, value, color);
      gaugeY += gaugeGap;
    }

    // Action well: text plus a stamped glyph, never colour alone.
    wellRect(g, rect.x + pad, pillY, contentW, pillH, COL.black, {
      light: COL.panelDeep,
      dark: COL.black,
      thickness: 1,
    });
    const actionText = !p.alive
      ? `Fallen day ${p.deathDay}`
      : p.action.type === "scavenge"
        ? `Scav - ${ZONES[p.action.zone ?? "market"].label}`
        : ACT_META[p.action.type].label;
    stamp(
      g,
      p.alive ? ACTION_GLYPH[p.action.type] : GLYPH.skull,
      rect.x + pad + 7,
      pillY + pillH / 2,
      1,
    );
    this.label(
      rect.x + pad + 15,
      pillY + pillH / 2,
      this.fit(actionText, contentW - 18, 12),
      12,
      p.alive ? COL.text : COL.gray,
      0,
      0.5,
    );

    const zone = this.add.zone(rect.x + rect.w / 2, rect.y + rect.h / 2, rect.w, rect.h).setInteractive({
      useHandCursor: true,
    });
    zone.on("pointerdown", () => {
      if (!p.alive || this.keysBlocked()) return;
      this.selected = p.id;
      this.renderAll();
    });
    this.root?.add(zone);
  }

  /** Segmented meter in a sunken track: HP, hunger or fatigue. */
  private drawGauge(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    width: number,
    name: string,
    value: number,
    color: number,
  ): void {
    const labelW = 26;
    this.label(x, y + 1, name, 12, COL.chromeLight);
    const barX = x + labelW;
    const barW = Math.max(8, width - labelW - 24);
    wellRect(g, barX, y + 2, barW, 8, COL.black, {
      light: COL.panelDeep,
      dark: COL.black,
      thickness: 1,
    });
    const segments = Math.max(1, Math.floor(barW / 4));
    const filled = Math.round(segments * (clamp(value, 0, 100) / 100));
    for (let i = 0; i < filled; i += 1) {
      pixelRect(g, barX + i * 4, y + 3, 3, 6, color);
    }
    this.label(x + width, y + 1, String(Math.round(value)), 12, COL.text, 1, 0);
  }

  /* -------------------------------- forecast -------------------------------- */

  private drawForecast(rect: Rect): void {
    const st = this.session.state;
    const raid = raidOn(st.level, st.day);
    const defense = estimateDefense(st);
    const safe = !raid || defense >= raid;
    const g = this.add.graphics();
    this.root?.add(g);
    ditherFill(
      g,
      rect.x,
      rect.y,
      rect.w,
      rect.h,
      safe ? COL.panel : COL.deepMaroon,
      COL.black,
      DITHER.check25,
      4,
    );
    bevelRect(g, rect.x, rect.y, rect.w, rect.h, {
      raised: true,
      light: safe ? COL.lime : COL.danger,
      dark: COL.black,
      thickness: 2,
    });
    stamp(g, safe ? GLYPH.shield : GLYPH.skull, rect.x + 10, rect.y + rect.h / 2, 1);
    const text = raid
      ? `RAID ~${raid} - DEF ${defense} - ${defense >= raid ? "you can hold" : "guard or board up"}`
      : `QUIET NIGHT - DEF ${defense} - safe to scavenge`;
    this.label(
      rect.x + 20,
      rect.y + rect.h / 2,
      this.fit(text, rect.w - 26, 12),
      12,
      safe ? COL.lime : COL.white,
      0,
      0.5,
    );
  }

  /* --------------------------------- actions -------------------------------- */

  private drawActions(rect: Rect): void {
    const g = this.add.graphics();
    this.root?.add(g);
    this.panel(g, rect);
    const survivor = this.selectedSurvivor();
    this.label(rect.x + 6, rect.y + 4, `COMMAND - ${survivor ? survivor.name : "-"}`, 12, COL.accent);
    const top = rect.y + 20;
    const height = Math.max(20, rect.h - 26);
    const gap = 4;
    const width = (rect.w - 12 - gap * 4) / 5;
    ACTS.forEach((action, index) => {
      this.drawButton(
        g,
        { x: rect.x + 6 + index * (width + gap), y: top, w: width, h: height },
        {
          label: ACTION_SHORT[action],
          sub: height >= 34 ? `${index + 1}` : undefined,
          glyph: ACTION_GLYPH[action],
          enabled: this.canAct() && Boolean(survivor),
          active: survivor?.action.type === action,
          onClick: () =>
            this.assign({ type: action, zone: action === "scavenge" ? this.lastZone : null }),
        },
      );
    });
  }

  private drawZones(rect: Rect): void {
    const g = this.add.graphics();
    this.root?.add(g);
    this.panel(g, rect);
    const survivor = this.selectedSurvivor();
    const gap = 4;
    const width = (rect.w - 12 - gap * 2) / 3;
    ZONE_ORDER.forEach((zoneId, index) => {
      const zone = ZONES[zoneId];
      const active =
        survivor?.action.type === "scavenge" && (survivor.action.zone ?? "market") === zoneId;
      const boosted = this.session.state.level.boost === zoneId;
      const button = { x: rect.x + 6 + index * (width + gap), y: rect.y + 4, w: width, h: Math.max(20, rect.h - 8) };
      this.drawButton(g, button, {
        label: zone.label,
        sub: `${Math.round(zone.risk * 100)}%`,
        enabled: this.canAct() && Boolean(survivor),
        active: active || this.hint?.zone === zoneId,
        onClick: () => {
          this.lastZone = zoneId;
          this.assign({ type: "scavenge", zone: zoneId });
        },
      });
      if (boosted) stamp(g, GLYPH.star, button.x + button.w - 7, button.y + 7, 1);
    });
  }

  private drawBunker(rect: Rect): void {
    if (rect.h < 34) return;
    const g = this.add.graphics();
    this.root?.add(g);
    this.panel(g, rect);
    const st = this.session.state;
    const checks = bunkerChecks(st);
    const ready = bunkerReadiness(st);
    const left = Math.max(0, st.level.days - st.day + 1);
    this.label(
      rect.x + 6,
      rect.y + 4,
      this.fit(`BUNKER - READY ${ready}% - INVASION IN ${left}d`, rect.w - 12, 12),
      12,
      COL.accent,
    );

    const gap = 4;
    const slots = st.bunker.rooms;
    const top = rect.y + 20;
    const slotH = Math.max(18, Math.min(24, rect.h * 0.2));
    const slotW = Math.min(42, (rect.w - 12 - gap * (slots.length - 1)) / slots.length);
    slots.forEach((room, index) => {
      const x = rect.x + 6 + index * (slotW + gap);
      const selected = index === this.selectedRoom;
      // Sunken room well: soil, dug floor or damaged rubble.
      wellRect(g, x, top, slotW, slotH, room.damaged ? COL.deepMaroon : room.dug ? COL.deepNavy : COL.deepGray, {
        light: selected ? COL.accent : room.damaged ? COL.danger : COL.chromeLight,
        dark: COL.black,
        thickness: 2,
      });
      if (!room.dug && !room.damaged) {
        ditherFill(g, x + 2, top + 2, slotW - 4, slotH - 4, COL.deepGray, COL.black, DITHER.check50, 2);
      }
      const cx = x + slotW / 2;
      const cy = top + slotH / 2;
      if (room.damaged) {
        stamp(g, GLYPH.alert, cx, cy, 2);
      } else if (room.facility) {
        stamp(g, GLYPH[room.facility], cx, cy, 2);
      } else if (!room.dug) {
        pixelRect(g, cx - 1, cy - 1, 3, 3, COL.brownLight);
      }
      if (st.bunker.scouted && room.cache) {
        pixelRect(g, x + slotW - 6, top + 3, 3, 3, COL.reward);
      }
      const zone = this.add
        .zone(cx, cy, slotW, slotH)
        .setInteractive({ useHandCursor: true });
      zone.on("pointerdown", () => {
        this.selectedRoom = index;
        this.renderAll();
      });
      this.root?.add(zone);
    });

    const targetY = top + slotH + 4;
    const stock = checks.stock
      .map((entry) => `${entry.res[0]?.toUpperCase()}${entry.have}/${entry.need}`)
      .join(" ");
    this.label(
      rect.x + 6,
      targetY,
      this.fit(
        `DIG ${checks.dug}/${checks.dugTarget} - FAC ${checks.facilities}/${checks.facilityTarget} - ${stock}`,
        rect.w - 12,
        12,
      ),
      12,
      COL.text,
    );

    const rowH = Math.max(18, Math.min(24, rect.h * 0.18));
    const rowY = rect.y + rect.h - rowH - 4;
    const palY = targetY + 16;
    const palH = rowY - palY - 4;
    if (palH >= 16) {
      const palW = (rect.w - 12 - gap * (FACILITY_ORDER.length - 1)) / FACILITY_ORDER.length;
      FACILITY_ORDER.forEach((id, index) => {
        const x = rect.x + 6 + index * (palW + gap);
        const active = this.selectedFacility === id;
        bevelRect(g, x, palY, palW, palH, {
          fill: active ? COL.navy : COL.panel,
          raised: true,
          light: active ? COL.accent : COL.chromeLight,
          dark: COL.chromeDark,
          thickness: active ? 2 : 1,
        });
        stamp(g, GLYPH[id], x + 6, palY + palH / 2, 1);
        this.label(
          x + 12,
          palY + palH / 2,
          this.fit(FACILITY_META[id].label.slice(0, 4), palW - 14, 12),
          12,
          active ? COL.accent : COL.chromeLight,
          0,
          0.5,
        );
        const zone = this.add
          .zone(x + palW / 2, palY + palH / 2, palW, palH)
          .setInteractive({ useHandCursor: true });
        zone.on("pointerdown", () => {
          this.selectedFacility = id;
          this.renderAll();
        });
        this.root?.add(zone);
      });
    }

    const btnW = (rect.w - 12 - gap * 2) / 3;
    const buttons: Array<{ label: string; run: () => void }> = [
      {
        label: "Dig (G)",
        run: () => this.assign({ type: "dig", zone: null, room: this.selectedRoom }),
      },
      {
        label: `Build ${FACILITY_META[this.selectedFacility].label.slice(0, 4)}`,
        run: () =>
          this.assign({
            type: "build",
            zone: null,
            facility: this.selectedFacility,
            room: this.selectedRoom,
          }),
      },
      { label: "Scout (T)", run: () => this.assign({ type: "scout", zone: null }) },
    ];
    buttons.forEach((entry, index) => {
      this.drawButton(
        g,
        { x: rect.x + 6 + index * (btnW + gap), y: rowY, w: btnW, h: rowH },
        { label: entry.label, enabled: this.canAct(), onClick: entry.run },
      );
    });
  }

  private drawEnd(rect: Rect): void {
    const g = this.add.graphics();
    this.root?.add(g);
    const half = (rect.w - 4) / 2;
    this.drawButton(
      g,
      { x: rect.x, y: rect.y, w: half, h: rect.h },
      { label: "Hint (I)", enabled: this.canAct(), onClick: () => this.showHint() },
    );
    this.drawButton(
      g,
      { x: rect.x + half + 4, y: rect.y, w: half, h: rect.h },
      {
        label: this.session.onlineReady ? "Waiting for teammate" : `End Day ${this.session.state.day}`,
        sub: rect.h >= 36 && !this.session.onlineReady ? "Enter / Space" : undefined,
        enabled: this.canAct(),
        primary: true,
        onClick: () => this.endDay(),
      },
    );
  }

  private drawButton(g: Phaser.GameObjects.Graphics, rect: Rect, options: ButtonOptions): void {
    const live = options.enabled || options.active;
    // Disabled controls are dithered, never alpha-faded.
    if (!live) {
      ditherFill(g, rect.x, rect.y, rect.w, rect.h, COL.deepGray, COL.black, DITHER.check50, 2);
    } else {
      pixelRect(g, rect.x, rect.y, rect.w, rect.h, options.active || options.primary ? COL.navy : COL.panel);
    }
    bevelRect(g, rect.x, rect.y, rect.w, rect.h, {
      raised: true,
      light: options.active || options.primary ? COL.accent : COL.chromeLight,
      dark: COL.chromeDark,
      thickness: 2,
    });

    const cx = rect.x + rect.w / 2;
    const hasGlyph = Boolean(options.glyph) && rect.w >= 54 && rect.h >= 24;
    const hasSub = Boolean(options.sub) && rect.h >= 34;
    if (options.glyph && hasGlyph) {
      stamp(g, options.glyph, rect.x + 8, rect.y + rect.h / 2, 1);
    }
    const labelX = options.glyph && hasGlyph ? rect.x + 14 : cx;
    const labelOrigin = options.glyph && hasGlyph ? 0 : 0.5;
    this.label(
      labelX,
      rect.y + rect.h * (hasSub ? 0.34 : 0.5),
      this.fit(options.label, rect.w - (hasGlyph ? 18 : 4), 12),
      12,
      live ? COL.text : COL.gray,
      labelOrigin,
      0.5,
    );
    if (hasSub && options.sub) {
      this.label(
        labelX,
        rect.y + rect.h * 0.72,
        options.sub,
        12,
        COL.chromeLight,
        labelOrigin,
        0.5,
      );
    }
    if (options.enabled) {
      const zone = this.add
        .zone(rect.x + rect.w / 2, rect.y + rect.h / 2, rect.w, rect.h)
        .setInteractive({ useHandCursor: true });
      zone.on("pointerdown", options.onClick);
      this.root?.add(zone);
    }
  }

  /* ---------------------------------- report -------------------------------- */

  private drawReport(rect: Rect): void {
    if (rect.h < 16) return;
    const g = this.add.graphics();
    this.root?.add(g);
    this.panel(g, rect);
    this.label(rect.x + 6, rect.y + 4, "LAST DAY", 12, COL.accent);
    const lines = this.session.state.report.length
      ? this.session.state.report
      : ["Assign one action per survivor, then End Day."];
    const lineHeight = 15;
    const maxLines = Math.max(1, Math.floor((rect.h - 20) / lineHeight));
    const shown = lines.slice(-maxLines);
    shown.forEach((line, index) => {
      this.label(
        rect.x + 7,
        rect.y + 19 + index * lineHeight,
        this.fit(line, rect.w - 14, 12),
        12,
        COL.text,
      );
    });
  }

  private drawChecklist(rect: Rect): void {
    if (rect.h < 16) return;
    const g = this.add.graphics();
    this.root?.add(g);
    this.panel(g, rect);
    this.label(rect.x + 6, rect.y + 4, "PLAN CHECK", 12, COL.accent);
    const items = checklist(this.session.state);
    const lineHeight = 16;
    const maxLines = Math.max(1, Math.floor((rect.h - 20) / lineHeight));
    items.slice(0, maxLines).forEach((item, index) => {
      const y = rect.y + 21 + index * lineHeight;
      stamp(g, item.done ? GLYPH.check : GLYPH.box, rect.x + 10, y + 5, 1);
      this.label(
        rect.x + 18,
        y,
        this.fit(item.text, rect.w - 24, 12),
        12,
        item.done ? COL.lime : COL.chromeLight,
      );
    });
  }
}
