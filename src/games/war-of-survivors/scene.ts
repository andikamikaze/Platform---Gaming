/*
 * Phaser view for War of Survivors. All rules live in logic.ts and the
 * campaign state in session.ts; this file draws the shelter at night, the
 * survivor cards and the command panel, and turns pointer/keyboard/pad input
 * into actions.
 */
import Phaser from "phaser";
import { tokenColor, tokenValue } from "../../assets/tokens";
import type { RoomContext } from "../../core/rooms/types";
import type { GameShell } from "../../shell/GameShell";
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
import { levelLabel } from "./levels";
import type { OnlineWarAction, OnlineWarState } from "./online";
import { WarSession, type CheatOp, type WarResult } from "./session";

const UI_FONT = "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";

const BACKGROUND = tokenColor("color-bg", "dark") ?? 0x0b1020;
const PANEL = tokenColor("color-surface", "dark") ?? 0x111a30;
const EDGE = tokenColor("color-border", "dark") ?? 0x334155;
const TEXT = tokenValue("color-text", "dark");
const MUTED = tokenValue("color-text-muted", "dark");

const AMBER = 0xf59e0b;
const BLUE = 0x38bdf8;
const GREEN = 0x34d399;
const RED = 0xf87171;
const AMBER_CSS = "#f59e0b";
const BLUE_CSS = "#38bdf8";
const GREEN_CSS = "#34d399";
const RED_CSS = "#f87171";

const SKY_RAID = 0x10141d;
const SKY_QUIET = 0x141a26;
const GROUND = 0x1b2230;
const HOUSE = 0x232c3d;
const ROOF = 0x4a5a74;
const WINDOW = 0x7fb0ff;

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
    this.cameras.main.setBackgroundColor(BACKGROUND);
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

  nextLevel(): void {
    this.shell.hideDialog("result");
    this.hint = null;
    this.session.next();
    this.selected = this.session.state.party[0]?.id ?? "marko";
    this.renderAll();
    this.updateHud();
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
    const battlefieldH = Math.min(190, Math.max(120, rect.h * 0.32));
    this.drawBattlefield({ x: rect.x, y: rect.y, w: rect.w, h: battlefieldH });
    let y = rect.y + battlefieldH + gap;
    const cardH = Math.min(150, Math.max(120, rect.h * 0.24));
    this.drawSurvivors({ x: rect.x, y, w: rect.w, h: cardH });
    y += cardH + gap;
    this.drawReport({ x: rect.x, y, w: rect.w, h: Math.max(0, rect.y + rect.h - y) });
  }

  private drawRightColumn(rect: Rect): void {
    let y = rect.y;
    this.drawForecast({ x: rect.x, y, w: rect.w, h: 34 });
    y += 34 + 6;
    this.drawActions({ x: rect.x, y, w: rect.w, h: 78 });
    y += 78 + 6;
    this.drawZones({ x: rect.x, y, w: rect.w, h: 40 });
    y += 40 + 6;
    this.drawBunker({ x: rect.x, y, w: rect.w, h: 104 });
    y += 104 + 6;
    this.drawEnd({ x: rect.x, y, w: rect.w, h: 40 });
    y += 40 + 6;
    this.drawChecklist({ x: rect.x, y, w: rect.w, h: Math.max(0, rect.y + rect.h - y) });
  }

  private drawCompactColumn(rect: Rect): void {
    let y = rect.y;
    const battlefieldH = 74;
    this.drawBattlefield({ x: rect.x, y, w: rect.w, h: battlefieldH });
    y += battlefieldH + 5;
    const survivorsH = 92;
    this.drawSurvivors({ x: rect.x, y, w: rect.w, h: survivorsH });
    y += survivorsH + 5;
    this.drawForecast({ x: rect.x, y, w: rect.w, h: 22 });
    y += 22 + 5;
    this.drawActions({ x: rect.x, y, w: rect.w, h: 52 });
    y += 52 + 5;
    this.drawZones({ x: rect.x, y, w: rect.w, h: 30 });
    y += 30 + 5;
    this.drawBunker({ x: rect.x, y, w: rect.w, h: 96 });
    y += 96 + 5;
    this.drawEnd({ x: rect.x, y, w: rect.w, h: 32 });
    y += 32 + 5;
    const remaining = Math.max(0, rect.y + rect.h - y);
    const reportH = Math.max(0, remaining * 0.55);
    this.drawReport({ x: rect.x, y, w: rect.w, h: reportH });
    y += reportH + 5;
    this.drawChecklist({ x: rect.x, y, w: rect.w, h: Math.max(0, rect.y + rect.h - y) });
  }

  private panel(g: Phaser.GameObjects.Graphics, rect: Rect, fill = PANEL, stroke = EDGE): void {
    g.fillStyle(fill, 0.94);
    g.fillRoundedRect(rect.x, rect.y, rect.w, rect.h, 8);
    g.lineStyle(1, stroke, 1);
    g.strokeRoundedRect(rect.x, rect.y, rect.w, rect.h, 8);
  }

  private label(
    x: number,
    y: number,
    value: string,
    size: number,
    color: string,
    originX = 0,
    originY = 0,
  ): Phaser.GameObjects.Text {
    const node = this.add
      .text(x, y, value, {
        fontFamily: UI_FONT,
        fontSize: `${Math.max(6, size)}px`,
        color,
        fontStyle: "bold",
      })
      .setOrigin(originX, originY);
    this.root?.add(node);
    return node;
  }

  private fit(value: string, maxWidth: number, size: number): string {
    const maxChars = Math.max(8, Math.floor(maxWidth / (size * 0.62)));
    if (value.length <= maxChars) return value;
    let cut = maxChars - 1;
    const code = value.charCodeAt(cut - 1);
    // Never split a surrogate pair (emoji icons).
    if (code >= 0xd800 && code <= 0xdbff) cut -= 1;
    return `${value.slice(0, cut)}\u2026`;
  }

  /* ------------------------------- battlefield ------------------------------ */

  private drawBattlefield(rect: Rect): void {
    const st = this.session.state;
    const raid = raidOn(st.level, st.day);
    const defense = estimateDefense(st);
    const g = this.add.graphics();
    this.root?.add(g);

    g.fillStyle(raid ? SKY_RAID : SKY_QUIET, 1);
    g.fillRoundedRect(rect.x, rect.y, rect.w, rect.h, 8);

    const stars: ReadonlyArray<readonly [number, number]> = [
      [0.1, 0.2],
      [0.3, 0.12],
      [0.55, 0.18],
      [0.72, 0.1],
      [0.9, 0.24],
      [0.2, 0.32],
      [0.48, 0.28],
    ];
    for (const [sx, sy] of stars) {
      g.fillStyle(0xcbd5e1, 0.5);
      g.fillCircle(rect.x + rect.w * sx, rect.y + rect.h * sy, 1);
    }

    const moonX = rect.x + rect.w * 0.9;
    const moonY = rect.y + rect.h * 0.2;
    g.fillStyle(0xe8eaee, 1);
    g.fillCircle(moonX, moonY, Math.max(4, rect.h * 0.06));
    g.fillStyle(raid ? SKY_RAID : SKY_QUIET, 1);
    g.fillCircle(moonX - 2, moonY - 2, Math.max(3, rect.h * 0.05));

    g.fillStyle(GROUND, 1);
    g.fillRect(rect.x, rect.y + rect.h * 0.78, rect.w, rect.h * 0.22);

    const houseW = rect.w * 0.34;
    const houseH = rect.h * 0.34;
    const houseX = rect.x + rect.w * 0.33;
    const houseY = rect.y + rect.h * 0.44;
    g.fillStyle(HOUSE, 1);
    g.fillRect(houseX, houseY, houseW, houseH);
    g.fillStyle(ROOF, 1);
    g.fillTriangle(
      houseX - rect.w * 0.02,
      houseY,
      houseX + houseW / 2,
      houseY - rect.h * 0.2,
      houseX + houseW + rect.w * 0.02,
      houseY,
    );
    g.fillStyle(0x0d1118, 1);
    g.fillRect(houseX + houseW / 2 - houseW * 0.06, houseY + houseH * 0.45, houseW * 0.12, houseH * 0.55);

    for (const offset of [0.18, 0.7]) {
      const wx = houseX + houseW * offset;
      const wy = houseY + houseH * 0.2;
      const ww = houseW * 0.14;
      const wh = houseH * 0.28;
      g.fillStyle(raid ? AMBER : WINDOW, 0.25);
      g.fillRect(wx, wy, ww, wh);
      g.lineStyle(1, 0x3a465c, 1);
      g.strokeRect(wx, wy, ww, wh);
      for (let i = 0; i < st.security; i += 1) {
        g.fillStyle(0x8a5a2b, 1);
        g.fillRect(wx - 1, wy + 2 + i * 4, ww + 2, 2.4);
      }
    }

    const guards = living(st).filter((p) => p.action.type === "guard");
    guards.forEach((_, index) => {
      g.fillStyle(BLUE, 1);
      g.fillCircle(houseX + houseW / 2 - 6 + index * 10, houseY + houseH * 0.9, 3);
    });
    if (guards.length) {
      this.label(
        houseX + houseW / 2 + (guards.length - 1) * 5,
        houseY + houseH * 0.68,
        "guard",
        Math.max(6, rect.h * 0.05),
        BLUE_CSS,
        0.5,
        0,
      );
    }

    const scavengers = living(st).filter((p) => p.action.type === "scavenge");
    scavengers.forEach((p, index) => {
      const sx = rect.x + rect.w * 0.78 + index * 13;
      const sy = rect.y + rect.h * 0.8;
      g.fillStyle(AMBER, 1);
      g.fillCircle(sx, sy, 3);
      this.label(
        sx,
        sy - 10,
        (p.action.zone ?? "market").charAt(0).toUpperCase(),
        Math.max(6, rect.h * 0.05),
        AMBER_CSS,
        0.5,
        0,
      );
    });

    if (raid) {
      for (let i = 0; i < 3; i += 1) {
        g.fillStyle(0xe46a6a, 1);
        g.fillCircle(rect.x + rect.w * 0.08 + i * 12, rect.y + rect.h * 0.8, 3);
      }
      this.label(
        rect.x + rect.w * 0.08 + 12,
        rect.y + rect.h * 0.6,
        `raid ~${raid}`,
        Math.max(6, rect.h * 0.055),
        RED_CSS,
        0.5,
        0,
      );
    }

    this.label(
      rect.x + 8,
      rect.y + 6,
      this.fit(`${st.level.name.toUpperCase()} - DAY ${st.day}/${st.level.days}`, rect.w * 0.55, 8),
      8,
      TEXT,
    );
    this.label(
      rect.x + rect.w - 8,
      rect.y + 6,
      raid ? `RAID ${raid} - DEF ${defense}` : `QUIET - DEF ${defense}`,
      8,
      raid ? (defense >= raid ? GREEN_CSS : RED_CSS) : MUTED,
      1,
      0,
    );

    if (this.toastMessage) {
      const size = 8;
      const stripH = size + 8;
      g.fillStyle(0x0b101f, 0.9);
      g.fillRoundedRect(rect.x + 4, rect.y + rect.h - stripH - 4, rect.w - 8, stripH, 4);
      this.label(
        rect.x + 9,
        rect.y + rect.h - stripH / 2 - 4,
        this.fit(this.toastMessage, rect.w - 18, size),
        size,
        TEXT,
        0,
        0.5,
      );
    }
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
    g.fillStyle(p.alive ? 0x131c30 : 0x10141c, 1);
    g.fillRoundedRect(rect.x, rect.y, rect.w, rect.h, 7);
    g.lineStyle(selected || hinted ? 2 : 1, hinted ? AMBER : selected ? BLUE : EDGE, selected || hinted ? 1 : 0.7);
    g.strokeRoundedRect(rect.x, rect.y, rect.w, rect.h, 7);

    const pad = 6;
    const size = Math.max(8, Math.min(11, rect.w * 0.1));
    this.label(rect.x + pad, rect.y + pad, p.name, size, p.alive ? TEXT : MUTED);
    this.label(
      rect.x + rect.w - pad,
      rect.y + pad,
      p.trait.toUpperCase(),
      Math.max(6, size - 3),
      MUTED,
      1,
      0,
    );

    const tags = statusTags(p);
    this.label(
      rect.x + pad,
      rect.y + pad + size + 3,
      tags.join(" - "),
      Math.max(6, size - 3),
      !p.alive ? RED_CSS : isCritical(p) ? RED_CSS : MUTED,
    );

    let gaugeY = rect.y + pad + size + 14;
    const pillH = Math.max(14, rect.h * 0.13);
    const pillY = rect.y + rect.h - pillH - 5;
    const gaugeGap = Math.min(20, Math.max(11, (pillY - gaugeY - 4) / 3));
    const gauges: ReadonlyArray<readonly [string, number, number]> = [
      ["HP", p.hp, GREEN],
      ["HUN", p.hunger, RED],
      ["FAT", p.fatigue, AMBER],
    ];
    for (const [name, value, color] of gauges) {
      this.drawGauge(g, rect.x + pad, gaugeY, rect.w - pad * 2, name, value, color);
      gaugeY += gaugeGap;
    }

    g.fillStyle(0x0d1420, 1);
    g.fillRoundedRect(rect.x + pad, pillY, rect.w - pad * 2, pillH, 4);
    const actionText = !p.alive
      ? `Fallen day ${p.deathDay}`
      : p.action.type === "scavenge"
        ? `${ACT_META.scavenge.icon} ${ZONES[p.action.zone ?? "market"].label}`
        : `${ACT_META[p.action.type].icon} ${ACT_META[p.action.type].label}`;
    this.label(
      rect.x + rect.w / 2,
      pillY + pillH / 2,
      actionText,
      Math.max(6, size - 3),
      p.alive ? TEXT : MUTED,
      0.5,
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

  private drawGauge(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    width: number,
    name: string,
    value: number,
    color: number,
  ): void {
    const labelW = Math.max(18, width * 0.2);
    this.label(x, y, name, 6.5, MUTED);
    const barX = x + labelW;
    const barW = Math.max(8, width - labelW - 18);
    g.fillStyle(0x334155, 1);
    g.fillRoundedRect(barX, y + 2, barW, 4, 2);
    g.fillStyle(color, 1);
    g.fillRoundedRect(barX, y + 2, Math.max(1, (barW * Math.max(0, Math.min(100, value))) / 100), 4, 2);
    this.label(x + width, y, String(Math.round(value)), 6.5, TEXT, 1, 0);
  }

  /* -------------------------------- forecast -------------------------------- */

  private drawForecast(rect: Rect): void {
    const st = this.session.state;
    const raid = raidOn(st.level, st.day);
    const defense = estimateDefense(st);
    const safe = !raid || defense >= raid;
    const g = this.add.graphics();
    this.root?.add(g);
    g.fillStyle(safe ? 0x0f2418 : 0x2a1414, 1);
    g.fillRoundedRect(rect.x, rect.y, rect.w, rect.h, 6);
    g.lineStyle(1, safe ? 0x1f6f43 : 0x7a2e2e, 1);
    g.strokeRoundedRect(rect.x, rect.y, rect.w, rect.h, 6);
    const text = raid
      ? `RAID ~${raid} - DEF ${defense} - ${defense >= raid ? "you can hold" : "guard or board up"}`
      : `QUIET NIGHT - DEF ${defense} - safe to scavenge`;
    this.label(
      rect.x + 8,
      rect.y + rect.h / 2,
      this.fit(text, rect.w - 16, Math.max(6.5, Math.min(9, rect.h * 0.32))),
      Math.max(6.5, Math.min(9, rect.h * 0.32)),
      safe ? GREEN_CSS : RED_CSS,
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
    this.label(rect.x + 6, rect.y + 4, `COMMAND - ${survivor ? survivor.name : "-"}`, 7, MUTED);
    const top = rect.y + 16;
    const height = Math.max(18, rect.h - 20);
    const gap = 4;
    const width = (rect.w - 12 - gap * 4) / 5;
    ACTS.forEach((action, index) => {
      const meta = ACT_META[action];
      this.drawButton(
        g,
        { x: rect.x + 6 + index * (width + gap), y: top, w: width, h: height },
        {
          label: `${meta.icon} ${ACTION_SHORT[action]}`,
          sub: height >= 30 ? `${index + 1}` : undefined,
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
      this.drawButton(
        g,
        { x: rect.x + 6 + index * (width + gap), y: rect.y + 4, w: width, h: Math.max(16, rect.h - 8) },
        {
          label: `${zone.label}${boosted ? " \u2605" : ""}`,
          sub: `${Math.round(zone.risk * 100)}%`,
          enabled: this.canAct() && Boolean(survivor),
          active: active || this.hint?.zone === zoneId,
          onClick: () => {
            this.lastZone = zoneId;
            this.assign({ type: "scavenge", zone: zoneId });
          },
        },
      );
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
      this.fit(`BUNKER - READY ${ready}% - INVASION IN ${left}d`, rect.w - 12, 7),
      7,
      MUTED,
    );

    const gap = 4;
    const slots = st.bunker.rooms;
    const top = rect.y + 15;
    const slotH = Math.max(14, Math.min(22, rect.h * 0.2));
    const slotW = Math.min(38, (rect.w - 12 - gap * (slots.length - 1)) / slots.length);
    slots.forEach((room, index) => {
      const x = rect.x + 6 + index * (slotW + gap);
      const selected = index === this.selectedRoom;
      g.fillStyle(room.damaged ? 0x3a1d1d : room.dug ? 0x16233c : 0x241c14, 1);
      g.fillRoundedRect(x, top, slotW, slotH, 3);
      g.lineStyle(1, selected ? BLUE : room.damaged ? RED : EDGE, 1);
      g.strokeRoundedRect(x, top, slotW, slotH, 3);
      const center = { x: x + slotW / 2, y: top + slotH / 2 };
      if (room.damaged) {
        this.label(center.x, center.y, "!", Math.min(10, slotH * 0.6), RED_CSS, 0.5, 0.5);
      } else if (room.facility) {
        this.label(
          center.x,
          center.y,
          FACILITY_META[room.facility].icon,
          Math.min(10, slotH * 0.6),
          TEXT,
          0.5,
          0.5,
        );
      } else if (!room.dug) {
        this.label(center.x, center.y, "\u00b7", 8, "#6b7280", 0.5, 0.5);
      }
      if (st.bunker.scouted && room.cache) {
        this.label(x + slotW - 4, top + 3, "\u25cf", 5, AMBER_CSS, 0.5, 0.5);
      }
      const zone = this.add
        .zone(center.x, center.y, slotW, slotH)
        .setInteractive({ useHandCursor: true });
      zone.on("pointerdown", () => {
        this.selectedRoom = index;
        this.renderAll();
      });
      this.root?.add(zone);
    });

    const targetY = top + slotH + 4;
    const stock = checks.stock.map((entry) => `${entry.res[0]?.toUpperCase()}${entry.have}/${entry.need}`).join(" ");
    this.label(
      rect.x + 6,
      targetY,
      this.fit(
        `DIG ${checks.dug}/${checks.dugTarget} - FAC ${checks.facilities}/${checks.facilityTarget} - ${stock}`,
        rect.w - 12,
        6.5,
      ),
      6.5,
      TEXT,
    );

    const rowH = Math.max(16, Math.min(22, rect.h * 0.18));
    const rowY = rect.y + rect.h - rowH - 4;
    const palY = targetY + 11;
    const palH = rowY - palY - 3;
    if (palH >= 10) {
      const palW = (rect.w - 12 - gap * (FACILITY_ORDER.length - 1)) / FACILITY_ORDER.length;
      FACILITY_ORDER.forEach((id, index) => {
        const x = rect.x + 6 + index * (palW + gap);
        const active = this.selectedFacility === id;
        g.fillStyle(active ? 0x1e3a5f : 0x16233c, 1);
        g.fillRoundedRect(x, palY, palW, palH, 3);
        g.lineStyle(1, active ? BLUE : EDGE, 1);
        g.strokeRoundedRect(x, palY, palW, palH, 3);
        const meta = FACILITY_META[id];
        this.label(
          x + palW / 2,
          palY + palH / 2,
          this.fit(`${meta.icon}${meta.label.slice(0, 4)}`, palW - 2, Math.max(5.5, Math.min(7.5, palH * 0.5))),
          Math.max(5.5, Math.min(7.5, palH * 0.5)),
          active ? TEXT : MUTED,
          0.5,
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
        label: `Build ${FACILITY_META[this.selectedFacility].icon}`,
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
        label: this.session.onlineReady ? "Waiting for teammate" : `End Day ${this.session.state.day} \u23CE`,
        enabled: this.canAct(),
        primary: true,
        onClick: () => this.endDay(),
      },
    );
  }

  private drawButton(g: Phaser.GameObjects.Graphics, rect: Rect, options: ButtonOptions): void {
    g.fillStyle(options.active ? 0x1e3a5f : options.primary ? 0x1d4ed8 : 0x16233c, options.enabled || options.active ? 1 : 0.4);
    g.fillRoundedRect(rect.x, rect.y, rect.w, rect.h, 5);
    g.lineStyle(1, options.active || options.primary ? BLUE : EDGE, options.enabled || options.active ? 1 : 0.3);
    g.strokeRoundedRect(rect.x, rect.y, rect.w, rect.h, 5);
    const mainSize = Math.max(6, Math.min(9.5, rect.h * 0.32));
    this.label(
      rect.x + rect.w / 2,
      rect.y + rect.h * (options.sub ? 0.34 : 0.5),
      this.fit(options.label, rect.w - 4, mainSize),
      mainSize,
      options.enabled || options.active ? TEXT : "#64748b",
      0.5,
      0.5,
    );
    if (options.sub) {
      this.label(
        rect.x + rect.w / 2,
        rect.y + rect.h * 0.7,
        options.sub,
        Math.max(5.5, mainSize * 0.75),
        MUTED,
        0.5,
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
    this.label(rect.x + 6, rect.y + 4, "LAST DAY", 7, MUTED);
    const lines = this.session.state.report.length
      ? this.session.state.report
      : ["Assign one action per survivor, then End Day."];
    const size = 7;
    const lineHeight = Math.max(9, size + 3);
    const maxLines = Math.max(1, Math.floor((rect.h - 16) / lineHeight));
    const shown = lines.slice(-maxLines);
    shown.forEach((line, index) => {
      this.label(
        rect.x + 7,
        rect.y + 15 + index * lineHeight,
        this.fit(line, rect.w - 14, size),
        size,
        TEXT,
      );
    });
  }

  private drawChecklist(rect: Rect): void {
    if (rect.h < 16) return;
    const g = this.add.graphics();
    this.root?.add(g);
    this.panel(g, rect);
    this.label(rect.x + 6, rect.y + 4, "PLAN CHECK", 7, MUTED);
    const items = checklist(this.session.state);
    const lineHeight = 10;
    const maxLines = Math.max(1, Math.floor((rect.h - 16) / lineHeight));
    items.slice(0, maxLines).forEach((item, index) => {
      this.label(
        rect.x + 7,
        rect.y + 15 + index * lineHeight,
        this.fit(`${item.done ? "\u2713" : "\u25CB"} ${item.text}`, rect.w - 14, 7),
        7,
        item.done ? GREEN_CSS : MUTED,
      );
    });
  }
}
