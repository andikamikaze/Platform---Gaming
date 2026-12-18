/*
 * Phaser view for Port Empire. Rules live in logic.ts and campaign state in
 * session.ts; this file draws the harbor, ships, queue and ledger panels, and
 * turns pointer, keyboard and touch-pad input into session actions.
 *
 * Visuals follow the shared pixel kit: an OS 9x harbor control office on a
 * dithered teal desktop. The harbor is a sunken navy field with stamped
 * container ships over a teal pier, the ledger panels are raised silver with
 * numbers in sunken wells, and the build/advance bar is a row of beveled
 * buttons. Rules, economy and HUD cadence stay in the session/logic modules.
 */
import Phaser from "phaser";
import {
  DITHER,
  MIX,
  VGA,
  bevelRect,
  cartridge,
  ditherFill,
  ditherPolygon,
  fillPolygon,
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
  type PixelTextSize,
} from "../../engine/pixel";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import {
  cargoCapacity,
  clamp,
  craneCost,
  dailyUpkeep,
  formatMoney,
  levelLabel,
  shipsByStatus,
  warehouseCost,
  type PortResult,
  type PortState,
  type Ship,
} from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { PortEmpireSession, type CheatKind, type PortSessionResult } from "./session";

const VIEW_W = 960;
const VIEW_H = 540;

/* Cartridge roles: navy field, teal surface, yellow accent. */
const C = cartridge("port-empire-tycoon");
const FIELD = C.field;
const FIELD_DEEP = C.fieldDeep;
const SURFACE = C.surface;
const SURFACE_DEEP = C.surfaceDeep;
const INK = C.ink;
const PAPER = C.paper;
const ACCENT = C.accent;
const RIVAL = C.rival;
const DANGER = C.danger;
const REWARD = C.reward;
const PROP = C.prop;
const TEXT = C.text;

/* VGA chrome for the OS 9x office. */
const CHROME = VGA.silver;
const CHROME_LIGHT = PAPER;
const CHROME_DARK = MIX.inkMuted;
const MUTED = MIX.inkMuted;
const TITLE = VGA.navy;
const TITLE_DEEP = MIX.deepNavy;

/* Cached dither tiles: the desktop and the sea are baked once, not per frame. */
const TEX_WALL = "port-empire-tycoon-wall";
const TEX_SEA = "port-empire-tycoon-sea";

/* Layout in world space: a 960x540 office scaled to fit the host. */
const MESSAGE_H = 36;
const PROGRESS = { x: 10, y: 44, w: 940, h: 16 } as const;
const PANEL = { y: 68, w: 330, h: 130 } as const;
const LEFT_X = 10;
const RIGHT_X = 620;
const WATER = { y: 204, h: 196 } as const;
const PIER = { y: 400, h: 26 } as const;
const QUEUE = { y: 426, h: 58 } as const;
const BUTTONS = { y: 488, h: 44 } as const;
const SHIP_Y = 300;
const CRANE_X: readonly number[] = [120, 260, 400, 540, 680, 820];

/* Chunky 1-bit stamps, drawn through stampSprite(). */
const ICONS = {
  anchor: [
    "..#####..",
    "..#...#..",
    "..#####..",
    "....#....",
    "#########",
    "....#....",
    "#...#...#",
    ".#####...",
  ],
  gull: ["#.......#", ".#.....#.", "..#...#..", "...###..."],
} as const;

interface ButtonSpec {
  id: string;
  /** Keyboard hint stamped in the button's key cap. */
  hint: string;
  title: string;
  detail: string;
  enabled: boolean;
  primary: boolean;
  onClick: () => void;
}

export interface PortSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

function ellipsize(value: string, max: number): string {
  return value.length > max ? `${value.slice(0, max - 1)}…` : value;
}

export class PortEmpireScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: PortSceneHooks;
  private readonly session: PortEmpireSession;
  private world: Phaser.GameObjects.Container | null = null;
  private wall: Phaser.GameObjects.TileSprite | null = null;
  private fit = 1;
  private offset = { x: 0, y: 0 };
  private ready = false;
  private renderSignature = "";
  private hudSignature = "";
  private toastText: Phaser.GameObjects.Text | null = null;
  private toastTimer: Phaser.Time.TimerEvent | null = null;

  constructor(shell: GameShell, hooks: PortSceneHooks) {
    super("port-empire-tycoon");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new PortEmpireSession({
      onHud: () => {
        if (this.ready) this.sync();
      },
      onResult: (result) => {
        if (this.ready) this.handleResult(result);
      },
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(SURFACE_DEEP);
    const wallKey = patternTexture(this, TEX_WALL, SURFACE, SURFACE_DEEP, DITHER.check50, 2);
    this.wall = this.add
      .tileSprite(0, 0, this.scale.width, this.scale.height, wallKey)
      .setOrigin(0, 0)
      .setDepth(-1);
    this.world = this.add.container(0, 0);
    this.bindKeyboard();
    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.toastTimer?.remove(false);
      this.input.keyboard?.removeAllListeners();
    });
    this.ready = true;
    this.layout();
    this.updateHud(true);
  }

  update(): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    this.consumePad();
  }

  /* ------------------------------- public API ------------------------------- */

  setPaused(paused: boolean): void {
    this.session.setPaused(paused);
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  restartLevel(): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("cheats");
    this.shell.hideDialog("help");
    this.session.restart();
    this.sync(true);
  }

  nextLevel(): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("cheats");
    this.shell.hideDialog("help");
    this.session.next();
    this.sync(true);
  }

  /** Pause menu: wipe progress and start the campaign over at level 1. */
  newGame(): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("cheats");
    this.shell.hideDialog("help");
    this.session.newGame();
    this.sync(true);
  }

  /** Loads an arbitrary level for practice; progress is never saved. */
  loadLevel(index: number): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("cheats");
    this.shell.hideDialog("help");
    this.session.cheatLoad(Math.max(1, Math.floor(index)));
    this.sync(true);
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

  cheat(kind: CheatKind): void {
    this.session.cheat(kind);
    this.sync(true);
    if (this.session.over) this.shell.hideDialog("cheats");
  }

  /* --------------------------------- input ---------------------------------- */

  private bindKeyboard(): void {
    const keyboard = this.input.keyboard;
    if (!keyboard) return;
    keyboard.on("keydown", (event: KeyboardEvent) => this.onKeyDown(event));
    keyboard.addCapture("ONE,TWO,SPACE,ENTER");
  }

  private onKeyDown(event: KeyboardEvent): void {
    if (event.code === "KeyH") {
      if (this.shell.isDialogOpen("help")) this.shell.hideDialog("help");
      else if (!this.shell.isDialogOpen()) this.hooks.onHelp();
      return;
    }
    if (event.code === "KeyC") {
      if (this.shell.isDialogOpen("cheats")) this.shell.hideDialog("cheats");
      else if (!this.shell.isDialogOpen()) this.hooks.onCheats();
      return;
    }
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    switch (event.code) {
      case "Digit1":
        this.act("build_crane");
        break;
      case "Digit2":
        this.act("build_warehouse");
        break;
      case "Space":
      case "Enter":
        if (this.session.over) this.nextLevel();
        else this.act("next_day");
        break;
      case "KeyR":
        this.restartLevel();
        break;
      case "KeyN":
        if (this.session.over) this.nextLevel();
        break;
      default:
        return;
    }
    event.preventDefault();
  }

  private consumePad(): void {
    const controls: ReadonlyArray<readonly [string, string]> = [
      ["crane", "build_crane"],
      ["warehouse", "build_warehouse"],
      ["next_day", "next_day"],
    ];
    for (const [control, action] of controls) {
      if (this.shell.consumePress(0, control)) this.act(action);
    }
  }

  private act(action: string): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    const outcome = this.session.act(action);
    if (!outcome.ok) this.toast(outcome.message);
    this.sync(true);
  }

  /* ------------------------------- lifecycle -------------------------------- */

  private layout(): void {
    if (!this.world) return;
    const width = this.scale.width;
    const height = this.scale.height;
    this.wall?.setSize(width, height);
    this.fit = Math.min(width / VIEW_W, height / VIEW_H);
    this.offset = { x: (width - VIEW_W * this.fit) / 2, y: (height - VIEW_H * this.fit) / 2 };
    this.world.setScale(this.fit).setPosition(this.offset.x, this.offset.y);
    this.sync(true);
  }

  private stateSignature(): string {
    const state = this.session.state;
    const ships = state.ships
      .map(
        (ship) =>
          `${ship.id}:${ship.status}:${ship.cargoToUnload}:${ship.cargoToLoad}:${ship.daysWaiting}:${ship.daysInPort}:${ship.noDockDay}`,
      )
      .join(",");
    return [
      this.session.levelIndex,
      state.money,
      state.day,
      state.daysPlayed,
      state.reputation,
      state.portCargo,
      state.cranes,
      state.warehouses,
      state.docks,
      state.rivalMoney,
      state.gameOver ? 1 : 0,
      state.result ?? "",
      state.message,
      ships,
    ].join("|");
  }

  private sync(force = false): void {
    this.updateHud(force);
    const signature = this.stateSignature();
    if (!force && signature === this.renderSignature) return;
    this.renderSignature = signature;
    this.renderAll();
  }

  private updateHud(force = false): void {
    const state = this.session.state;
    const signature = [
      this.session.levelIndex,
      state.money,
      state.day,
      state.daysPlayed,
      state.reputation,
      state.portCargo,
      state.rivalMoney,
      state.gameOver ? 1 : 0,
    ].join("|");
    if (!force && signature === this.hudSignature) return;
    this.hudSignature = signature;
    this.shell.setChip("level", levelLabel(this.session.levelIndex));
    this.shell.setChip(
      "day",
      state.dayLimit > 0 ? `${state.daysPlayed}/${state.dayLimit}` : String(state.day),
    );
    this.shell.setChip("money", formatMoney(state.money));
    this.shell.setChip("target", formatMoney(state.targetMoney));
    this.shell.setChip("rep", String(state.reputation));
    this.shell.setChip("cargo", `${state.portCargo}/${cargoCapacity(state)}`);
    this.shell.setChip("rival", state.rivalEnabled ? formatMoney(state.rivalMoney) : "—");
  }

  private handleResult(result: PortSessionResult): void {
    this.updateHud(true);
    const finished = this.session.state;
    this.time.delayedCall(350, () => {
      // A restart or level change replaces the state; drop the stale dialog.
      if (this.session.state !== finished) return;
      const won = result.won;
      const titles: Record<PortResult, string> = {
        won: result.cheated ? "Target reached (assisted)" : "Level cleared!",
        bankrupt: "Port bankrupt",
        rival: "Rival port won the race",
        timeout: "Time is up",
      };
      const why = won
        ? `Level ${result.level} cleared with ${formatMoney(result.money)}.`
        : result.result === "rival"
          ? "The rival port reached the target first. Invest earlier or clear the queue faster."
          : result.result === "bankrupt"
            ? "Reputation hit zero or the port went too deep into debt."
            : "The day limit ended before the target was reached.";
      const stats =
        `${formatMoney(result.money)} / target ${formatMoney(result.target)} · ` +
        `day ${result.daysPlayed}/${result.dayLimit} · rival ${formatMoney(result.rivalMoney)}.`;
      const note =
        won && !result.cheated
          ? result.bestNew
            ? "Progress saved - new best money!"
            : "Progress saved."
          : "Retry the level to try again.";
      this.shell.showDialog("result", {
        title: titles[result.result] ?? "Level over",
        body: `${why}\n${stats}\n${note}`,
        actions: won
          ? [
              { label: "Replay", onClick: () => this.restartLevel() },
              {
                label:
                  result.level >= CAMPAIGN_LEVELS ? "Next: endless 101+" : "Next level",
                variant: "primary",
                onClick: () => this.nextLevel(),
              },
            ]
          : [{ label: "Retry", variant: "primary", onClick: () => this.restartLevel() }],
      });
    });
  }

  /* -------------------------------- rendering -------------------------------- */

  private renderAll(): void {
    if (!this.world) return;
    this.world.removeAll(true);
    const state = this.session.state;

    // Sea: one cached dither tile stretched across the harbor field.
    const seaKey = patternTexture(this, TEX_SEA, FIELD, FIELD_DEEP, DITHER.check50, 2);
    this.world.add(this.add.tileSprite(0, WATER.y, VIEW_W, WATER.h, seaKey).setOrigin(0, 0));

    const g = this.add.graphics();
    this.world.add(g);
    this.drawHarbor(g, state);
    this.drawShips(g, state);
    this.drawQueue(g, state);
    this.drawMessage(g, state);
    this.drawProgress(g, state);
    this.drawNameplate(g);
    this.drawStats(g, state);
    this.drawCampaign(g, state);
    this.drawButtons(g, state);
  }

  /** The harbor: water dressing, the pier, cranes, containers and berths. */
  private drawHarbor(g: Phaser.GameObjects.Graphics, state: PortState): void {
    // Horizon seam under the ledger panels.
    pixelRect(g, 0, WATER.y, VIEW_W, 2, TITLE_DEEP);

    // Wave dashes in two phases; discrete runs, never a gradient.
    for (let row = 0; row < 5; row += 1) {
      const y = WATER.y + 20 + row * 30;
      const shift = row % 2 === 0 ? 0 : 33;
      for (let x = shift; x < VIEW_W; x += 99) {
        pixelRect(g, x, y, 33, 2, row % 2 === 0 ? SURFACE_DEEP : MIX.deepTeal);
      }
    }

    // Quay reflection just above the pier: a stepped dither, not a fade.
    ditherPolygon(
      g,
      [
        [0, 382],
        [VIEW_W, 382],
        [VIEW_W, PIER.y],
        [0, PIER.y],
      ],
      SURFACE,
      { rowStep: 4, period: 12, duty: 3 },
    );

    // Pier deck: teal planks with a hard light top and a dark underside.
    pixelRect(g, 0, PIER.y, VIEW_W, PIER.h, SURFACE);
    pixelRect(g, 0, PIER.y, VIEW_W, 2, CHROME_LIGHT);
    pixelRect(g, 0, PIER.y + 2, VIEW_W, 2, SURFACE_DEEP);
    pixelRect(g, 0, PIER.y + PIER.h - 2, VIEW_W, 2, TITLE_DEEP);
    for (let x = 16; x < VIEW_W; x += 32) {
      pixelRect(g, x, PIER.y + 6, 2, PIER.h - 10, SURFACE_DEEP);
    }
    for (let x = 120; x < 880; x += 64) {
      pixelRect(g, x, PIER.y + 8, 4, 8, INK);
      pixelRect(g, x, PIER.y + 8, 4, 2, CHROME);
    }

    this.drawContainerStacks(g, state.warehouses);
    this.drawCranes(g, state.cranes);
    this.drawDockTags(g, state.docks);
    this.drawLighthouse(g);
    this.drawGulls(g);
  }

  /** Warehouse space as stamped container stacks on the quay. */
  private drawContainerStacks(g: Phaser.GameObjects.Graphics, warehouses: number): void {
    const colors = [ACCENT, REWARD, RIVAL, PROP];
    const stacks = Math.min(4, Math.max(0, warehouses));
    for (let i = 0; i < stacks; i += 1) {
      const x = 10 + i * 26;
      for (let row = 0; row < 3; row += 1) {
        const color = colors[(i + row) % colors.length] ?? PROP;
        pixelRect(g, x, PIER.y - 2 - row * 8, 22, 7, color);
        pixelRect(g, x, PIER.y - 2 - row * 8, 22, 2, CHROME_LIGHT);
      }
    }
  }

  /** One gantry crane per crane, capped; the ledger carries the exact count. */
  private drawCranes(g: Phaser.GameObjects.Graphics, cranes: number): void {
    const count = Math.min(cranes, CRANE_X.length);
    for (let i = 0; i < count; i += 1) {
      const x = CRANE_X[i] ?? 120;
      const top = PIER.y - 44;
      pixelRect(g, x - 14, top + 8, 4, 36, ACCENT);
      pixelRect(g, x + 10, top + 8, 4, 36, ACCENT);
      pixelLine(g, x - 12, PIER.y - 2, x + 12, top + 10, ACCENT, 2);
      pixelLine(g, x + 12, PIER.y - 2, x - 12, top + 10, ACCENT, 2);
      pixelRect(g, x - 24, top + 4, 48, 4, ACCENT);
      pixelRect(g, x - 42, top, 60, 4, ACCENT);
      bevelRect(g, x - 9, top + 10, 18, 10, {
        fill: SURFACE,
        light: CHROME_LIGHT,
        dark: SURFACE_DEEP,
        thickness: 2,
      });
      pixelLine(g, x - 40, top + 4, x - 40, top + 14, PAPER, 2);
      pixelRect(g, x - 48, top + 14, 16, 8, REWARD);
      pixelRect(g, x - 18, PIER.y - 4, 12, 4, CHROME_DARK);
      pixelRect(g, x + 6, PIER.y - 4, 12, 4, CHROME_DARK);
    }
  }

  private drawDockTags(g: Phaser.GameObjects.Graphics, docks: number): void {
    const bay = VIEW_W / Math.max(1, docks);
    for (let i = 0; i < docks; i += 1) {
      const x = Math.round(bay * (i + 0.5));
      wellRect(g, x - 14, PIER.y + 4, 28, 16, PAPER, {
        light: CHROME_LIGHT,
        dark: SURFACE_DEEP,
        thickness: 1,
      });
      this.label(x, PIER.y + 6, `D${i + 1}`, 12, INK, 0.5, 0, true);
    }
  }

  private drawLighthouse(g: Phaser.GameObjects.Graphics): void {
    const x = 918;
    pixelRect(g, x, PIER.y - 36, 16, 36, PAPER);
    pixelRect(g, x, PIER.y - 36, 16, 2, CHROME_DARK);
    pixelRect(g, x, PIER.y - 28, 16, 6, DANGER);
    pixelRect(g, x, PIER.y - 14, 16, 6, DANGER);
    bevelRect(g, x - 4, PIER.y - 48, 24, 12, {
      fill: ACCENT,
      light: CHROME_LIGHT,
      dark: TITLE_DEEP,
      thickness: 2,
    });
    pixelEllipse(g, x + 8, PIER.y - 42, 3, 3, PAPER);
    pixelEllipseOutline(g, x + 8, PIER.y - 42, 7, 7, ACCENT, 1);
    fillPolygon(
      g,
      [
        [x - 6, PIER.y - 48],
        [x + 26, PIER.y - 48],
        [x + 10, PIER.y - 56],
      ],
      DANGER,
    );
  }

  private drawGulls(g: Phaser.GameObjects.Graphics): void {
    const gulls: ReadonlyArray<readonly [number, number, number]> = [
      [180, 236, 2],
      [228, 250, 1],
      [648, 232, 2],
      [706, 248, 1],
    ];
    for (const [x, y, scale] of gulls) {
      stampSprite(g, ICONS.gull, { "#": CHROME_LIGHT }, x, y, scale);
    }
  }

  /* ---------------------------------- ships --------------------------------- */

  private drawShips(g: Phaser.GameObjects.Graphics, state: PortState): void {
    const docked = shipsByStatus(state, "docked");
    const bay = VIEW_W / Math.max(1, state.docks);
    docked.forEach((ship, index) => {
      this.drawShip(g, bay * (index + 0.5), SHIP_Y, ship);
    });
    if (docked.length === 0) {
      this.label(
        VIEW_W / 2,
        SHIP_Y - 32,
        "NO SHIPS DOCKED - PRESS NEXT DAY",
        12,
        MIX.silverLight,
        0.5,
        0,
      );
    }
  }

  private drawShip(
    g: Phaser.GameObjects.Graphics,
    cx: number,
    cy: number,
    ship: Ship,
  ): void {
    const width = 110;
    // Waterline shadow, then the hull as a hard trapezoid.
    pixelEllipse(g, cx, cy + 30, 56, 5, TITLE_DEEP);
    fillPolygon(
      g,
      [
        [cx - width / 2, cy],
        [cx + width / 2, cy],
        [cx + 37, cy + 26],
        [cx - 37, cy + 26],
      ],
      PAPER,
    );
    fillPolygon(
      g,
      [
        [cx - 46, cy + 16],
        [cx + 46, cy + 16],
        [cx + 37, cy + 26],
        [cx - 37, cy + 26],
      ],
      CHROME,
    );
    // Deck edge.
    pixelRect(g, cx - width / 2, cy - 4, width, 6, CHROME);
    pixelRect(g, cx - width / 2, cy - 4, width, 2, CHROME_LIGHT);
    // Cabin, windows, funnel.
    bevelRect(g, cx - 20, cy - 24, 40, 20, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    pixelRect(g, cx - 14, cy - 20, 10, 6, ACCENT);
    pixelRect(g, cx + 4, cy - 20, 10, 6, ACCENT);
    pixelRect(g, cx - 32, cy - 18, 8, 14, DANGER);
    pixelRect(g, cx - 32, cy - 18, 8, 3, INK);
    // Deck containers scale with the ship's manifest.
    const count = clamp(1 + Math.round((ship.cargoToUnload + ship.cargoToLoad) / 30), 1, 3);
    for (let i = 0; i < count; i += 1) {
      const color = [ACCENT, REWARD, RIVAL][i] ?? ACCENT;
      pixelRect(g, cx + 6 + i * 18, cy - 12, 16, 9, color);
      pixelRect(g, cx + 6 + i * 18, cy - 12, 16, 2, CHROME_LIGHT);
    }
    // Manifest label under the hull.
    this.label(cx, cy + 32, ellipsize(ship.name, 16), 12, PAPER, 0.5, 0);
    this.label(
      cx,
      cy + 46,
      `U ${ship.cargoToUnload} · L ${ship.cargoToLoad} · D${ship.daysInPort}`,
      12,
      MIX.silverLight,
      0.5,
      0,
    );
  }

  /* ---------------------------------- queue --------------------------------- */

  private drawQueue(g: Phaser.GameObjects.Graphics, state: PortState): void {
    pixelRect(g, 0, QUEUE.y, VIEW_W, QUEUE.h, TITLE);
    pixelRect(g, 0, QUEUE.y, VIEW_W, 2, TITLE_DEEP);
    this.label(12, QUEUE.y + 4, "WAITING QUEUE", 12, ACCENT, 0, 0, true);

    const waiting = shipsByStatus(state, "waiting");
    if (waiting.length === 0) {
      this.label(170, QUEUE.y + 4, "Harbor clear.", 12, MIX.silverLight);
      return;
    }

    const cardW = 146;
    const gap = 6;
    const maxCards = 6;
    const top = QUEUE.y + 20;
    waiting.slice(0, maxCards).forEach((ship, index) => {
      const x = 12 + index * (cardW + gap);
      const fill = ship.daysWaiting >= 5 ? VGA.maroon : ship.daysWaiting >= 3 ? MIX.brown : ACCENT;
      const ink = fill === ACCENT ? INK : PAPER;
      bevelRect(g, x, top, cardW, 34, {
        fill,
        light: CHROME_LIGHT,
        dark: TITLE_DEEP,
        thickness: 2,
      });
      this.label(x + 6, top + 3, ellipsize(ship.name, 18), 12, ink, 0, 0, true);
      this.label(
        x + 6,
        top + 19,
        `U${ship.cargoToUnload} L${ship.cargoToLoad} · wait ${ship.daysWaiting}d`,
        12,
        ink,
      );
    });
    if (waiting.length > maxCards) {
      this.label(
        12 + maxCards * (cardW + gap),
        top + 10,
        `+${waiting.length - maxCards}`,
        14,
        PAPER,
        0,
        0,
        true,
      );
    }
  }

  /* --------------------------------- chrome --------------------------------- */

  private drawMessage(g: Phaser.GameObjects.Graphics, state: PortState): void {
    pixelRect(g, 0, 0, VIEW_W, MESSAGE_H, TITLE);
    pixelRect(g, 0, MESSAGE_H - 2, VIEW_W, 2, TITLE_DEEP);
    stampSprite(g, ICONS.anchor, { "#": ACCENT }, 22, 18, 2);
    this.label(38, 10, "PORT CONTROL", 12, ACCENT, 0, 0, true);
    pixelRect(g, 150, 8, 2, 20, TITLE_DEEP);
    this.label(160, 10, ellipsize(state.message, 105), 12, TEXT);
  }

  private drawProgress(g: Phaser.GameObjects.Graphics, state: PortState): void {
    if (state.targetMoney <= 0) return;
    const { x, y, w, h } = PROGRESS;

    wellRect(g, x, y, 240, h, PAPER, {
      light: CHROME_LIGHT,
      dark: SURFACE_DEEP,
      thickness: 1,
    });
    this.label(x + 6, y + 2, `TARGET ${formatMoney(state.targetMoney)}`, 12, INK, 0, 0, true);

    const barX = x + 248;
    const barW = w - 248;
    wellRect(g, barX, y, barW, h, FIELD_DEEP, {
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 1,
    });
    const seg = 8;
    const gap = 2;
    const count = Math.floor((barW - 4 + gap) / (seg + gap));
    const filled = Math.round(clamp(state.money / state.targetMoney, 0, 1) * count);
    const fillColor = state.money >= state.targetMoney ? REWARD : ACCENT;
    for (let i = 0; i < count; i += 1) {
      pixelRect(g, barX + 2 + i * (seg + gap), y + 3, seg, h - 6, i < filled ? fillColor : MIX.deepGray);
    }
    if (state.rivalEnabled) {
      const rivalFrac = clamp(state.rivalMoney / state.targetMoney, 0, 1);
      const markerX = Math.round(barX + 2 + rivalFrac * (barW - 4));
      pixelRect(g, markerX - 1, y - 3, 3, h + 6, DANGER);
      fillPolygon(
        g,
        [
          [markerX - 5, y - 3],
          [markerX + 5, y - 3],
          [markerX, y + 3],
        ],
        DANGER,
      );
    }
  }

  /* --------------------------------- ledgers -------------------------------- */

  /** Center nameplate between the two ledgers: the office's front desk. */
  private drawNameplate(g: Phaser.GameObjects.Graphics): void {
    const x = 392;
    const y = 84;
    const w = 176;
    const h = 66;
    hardShadow(g, x, y, w, h, 3, INK);
    bevelRect(g, x, y, w, h, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    pixelRect(g, x + 2, y + 2, w - 4, 16, TITLE);
    this.label(x + w / 2, y + 4, "HARBOR CONTROL", 12, TEXT, 0.5, 0, true);
    stampSprite(g, ICONS.anchor, { "#": TITLE }, x + w / 2, y + 40, 3);
    pixelRect(g, x + 8, y + h - 10, w - 16, 2, CHROME_DARK);
  }

  private drawStats(g: Phaser.GameObjects.Graphics, state: PortState): void {
    const x = LEFT_X;
    const y = PANEL.y;
    const w = PANEL.w;
    this.panel(g, x, y, w, PANEL.h, "PORT LEDGER");

    this.label(x + 8, y + 26, "MONEY", 12, MUTED);
    this.valueWell(g, x + 60, y + 24, 156, formatMoney(state.money), state.money < 0 ? VGA.maroon : INK, 14);
    this.label(x + 224, y + 26, "REP", 12, MUTED);
    this.valueWell(g, x + 256, y + 24, 66, String(state.reputation), state.reputation <= 30 ? VGA.maroon : INK, 14);

    this.label(x + 8, y + 46, "CARGO", 12, MUTED);
    this.valueWell(g, x + 60, y + 44, 156, `${state.portCargo}/${cargoCapacity(state)}`, INK, 14);
    this.label(x + 224, y + 46, "RIVAL", 12, MUTED);
    this.valueWell(
      g,
      x + 256,
      y + 44,
      66,
      state.rivalEnabled ? formatMoney(state.rivalMoney) : "OFF",
      state.rivalEnabled ? VGA.maroon : MUTED,
      12,
    );

    // Cargo hold meter: segmented cells, no gradient.
    wellRect(g, x + 8, y + 64, w - 16, 12, PAPER, {
      light: CHROME_LIGHT,
      dark: SURFACE_DEEP,
      thickness: 1,
    });
    const capacity = Math.max(1, cargoCapacity(state));
    this.segmentedBar(g, x + 12, y + 67, w - 24, 6, state.portCargo / capacity, SURFACE);

    const docked = shipsByStatus(state, "docked").length;
    const waiting = shipsByStatus(state, "waiting").length;
    this.label(
      x + 8,
      y + 82,
      `CRANES ${state.cranes} · WARES ${state.warehouses} · DOCKS ${state.docks}`,
      12,
      INK,
      0,
      0,
      true,
    );
    this.label(x + 8, y + 98, `UPKEEP ${formatMoney(dailyUpkeep(state))}/DAY`, 12, MUTED);
    this.label(x + 8, y + 114, `DOCKED ${docked}/${state.docks} · QUEUE ${waiting}`, 12, INK);
  }

  private drawCampaign(g: Phaser.GameObjects.Graphics, state: PortState): void {
    const x = RIGHT_X;
    const y = PANEL.y;
    const w = PANEL.w;
    this.panel(g, x, y, w, PANEL.h, `CAMPAIGN · LEVEL ${levelLabel(this.session.levelIndex)}`);
    this.label(x + 8, y + 24, ellipsize(state.levelName, 34), 14, INK, 0, 0, true);

    this.valueWell(g, x + 8, y + 44, 182, `TARGET ${formatMoney(state.targetMoney)}`, INK, 12);
    this.valueWell(
      g,
      x + 196,
      y + 44,
      126,
      state.dayLimit > 0 ? `DAYS ${state.daysPlayed}/${state.dayLimit}` : `DAY ${state.day}`,
      INK,
      12,
    );
    const best = this.session.best;
    this.valueWell(g, x + 8, y + 66, 182, `BEST ${best === null ? "-" : formatMoney(best)}`, MUTED, 12);
    this.valueWell(
      g,
      x + 196,
      y + 66,
      126,
      state.rivalEnabled ? `RIVAL ${formatMoney(state.rivalMoney)}` : "RIVAL OFF",
      state.rivalEnabled ? VGA.maroon : MUTED,
      12,
    );

    this.label(x + 8, y + 88, ellipsize(state.note, 42), 12, MUTED);

    pixelRect(g, x + 8, y + 108, 8, 8, state.rivalEnabled ? DANGER : MUTED);
    this.label(
      x + 20,
      y + 106,
      state.rivalEnabled ? "Rival port is racing you." : "No rival this level.",
      12,
      INK,
    );
  }

  /* -------------------------------- buttons --------------------------------- */

  private drawButtons(g: Phaser.GameObjects.Graphics, state: PortState): void {
    const specs = this.buttonSpecs(state);
    const margin = 14;
    const gap = 8;
    const width = Math.floor((VIEW_W - margin * 2 - gap * (specs.length - 1)) / specs.length);
    const top = BUTTONS.y;
    const height = BUTTONS.h;

    specs.forEach((spec, index) => {
      const x = margin + index * (width + gap);
      hardShadow(g, x, top, width, height, 2, INK);
      bevelRect(g, x, top, width, height, {
        fill: spec.primary ? TITLE : CHROME,
        light: spec.primary ? ACCENT : CHROME_LIGHT,
        dark: spec.primary ? TITLE_DEEP : CHROME_DARK,
        thickness: 2,
      });
      if (!spec.enabled && !spec.primary) {
        ditherFill(g, x + 2, top + 2, width - 4, height - 4, CHROME, SURFACE_DEEP, DITHER.check25, 2);
      }

      const capW = spec.hint.length > 1 ? 26 : 18;
      const capX = x + width - capW - 8;
      wellRect(g, capX, top + 8, capW, 18, PAPER, {
        light: CHROME_LIGHT,
        dark: SURFACE_DEEP,
        thickness: 1,
      });
      this.label(capX + capW / 2, top + 10, spec.hint, 12, INK, 0.5, 0, true);

      this.label(
        x + 10,
        top + 6,
        spec.title,
        14,
        spec.primary ? TEXT : spec.enabled ? INK : MUTED,
        0,
        0,
        true,
      );
      this.label(
        x + 10,
        top + 24,
        spec.detail,
        12,
        spec.primary ? ACCENT : spec.enabled ? TITLE : MUTED,
      );
      pixelRect(
        g,
        x + width - 14,
        top + 30,
        6,
        6,
        spec.primary ? REWARD : spec.enabled ? VGA.green : SURFACE_DEEP,
      );

      const zone = this.add
        .zone(x + width / 2, top + height / 2, width, height)
        .setInteractive({ useHandCursor: spec.enabled });
      if (spec.enabled) zone.on("pointerdown", spec.onClick);
      this.world?.add(zone);
    });
  }

  private buttonSpecs(state: PortState): ButtonSpec[] {
    const over = state.gameOver;
    const crane = craneCost(state);
    const warehouse = warehouseCost(state);
    return [
      {
        id: "crane",
        hint: "1",
        title: "BUILD CRANE",
        detail: formatMoney(crane),
        enabled: !over && state.money >= crane,
        primary: false,
        onClick: () => this.act("build_crane"),
      },
      {
        id: "warehouse",
        hint: "2",
        title: "BUILD WAREHOUSE",
        detail: formatMoney(warehouse),
        enabled: !over && state.money >= warehouse,
        primary: false,
        onClick: () => this.act("build_warehouse"),
      },
      {
        id: "next",
        hint: "SP",
        title: "NEXT DAY",
        detail: over ? "Level over" : `Day ${state.day + 1}`,
        enabled: !over,
        primary: true,
        onClick: () => this.act("next_day"),
      },
    ];
  }

  /* --------------------------------- helpers -------------------------------- */

  private panel(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    w: number,
    h: number,
    title: string,
  ): void {
    hardShadow(g, x, y, w, h, 3, INK);
    bevelRect(g, x, y, w, h, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    pixelRect(g, x + 2, y + 2, w - 4, 18, TITLE);
    pixelRect(g, x + 2, y + 20, w - 4, 1, TITLE_DEEP);
    this.label(x + 8, y + 3, title, 12, TEXT, 0, 0, true);
  }

  private valueWell(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    w: number,
    value: string,
    color: number,
    size: PixelTextSize,
  ): void {
    wellRect(g, x, y, w, 18, PAPER, {
      light: CHROME_LIGHT,
      dark: SURFACE_DEEP,
      thickness: 1,
    });
    this.label(x + 6, y + 2, value, size, color, 0, 0, true);
  }

  /** Blocky meter: discrete segments, never a smooth gradient. */
  private segmentedBar(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    w: number,
    h: number,
    pct: number,
    color: number,
  ): void {
    const seg = 6;
    const gap = 2;
    const count = Math.max(1, Math.floor((w + gap) / (seg + gap)));
    const filled = Math.round(clamp(pct, 0, 1) * count);
    for (let i = 0; i < count; i += 1) {
      pixelRect(g, x + i * (seg + gap), y, seg, h, i < filled ? color : MIX.deepGray);
    }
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
    this.world?.add(node);
    return node;
  }

  private toast(message: string): void {
    this.toastTimer?.remove(false);
    this.toastTimer = null;
    if (!this.toastText) {
      this.toastText = this.add
        .text(0, 0, "", {
          ...pixelTextStyle(12, hex(PAPER), { bold: true }),
          backgroundColor: hex(TITLE),
          padding: { left: 12, right: 12, top: 6, bottom: 6 },
        })
        .setOrigin(0.5)
        .setDepth(30);
    }
    this.toastText.setText(message).setVisible(true);
    this.toastText.setPosition(this.scale.width / 2, this.scale.height - 18);
    this.toastTimer = this.time.delayedCall(2200, () => {
      this.toastTimer = null;
      this.toastText?.setVisible(false);
    });
  }
}
