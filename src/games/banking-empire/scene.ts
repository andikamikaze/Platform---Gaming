/*
 * Phaser view for Banking Empire. Rules live in logic.ts and campaign state
 * in session.ts; this file draws the branch hall, the bank ledger, the vault
 * and the action bar, and turns pointer, keyboard and pad input into session
 * actions.
 *
 * Visuals follow the shared pixel kit: an OS 9x bank manager's office on a
 * dithered teal desktop. Ledger panels are raised silver with figures in
 * sunken wells, the branch hall is a teller floor plan with stamped booths,
 * the vault is a pixel dial, and reputation/interest read as segmented
 * meters. Colours are VGA/MIX steps from the cartridge; no alpha, no
 * gradients, no rounded chrome.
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
  integerScale,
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
import { h } from "../../app/dom";
import { cheatAction, cheatSection, type CheatLevelNav } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import {
  BRANCH_CAPACITY,
  BRANCH_COST,
  MARKETING_COST,
  MAX_INTEREST,
  MIN_INTEREST,
  OPERATING_COST_PER_BRANCH,
  formatMoney,
  levelParams,
  marginPerCustomer,
  type BankState,
} from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { BankingEmpireSession, type BankingResult, type CheatKind } from "./session";

const VIEW_W = 960;
const VIEW_H = 540;

/* Cartridge roles: navy field, silver surface, yellow accent. */
const C = cartridge("banking-empire");
const FIELD = C.field;
const FIELD_DEEP = C.fieldDeep;
const SURFACE = C.surface;
const SURFACE_DEEP = C.surfaceDeep;
const ACCENT = C.accent;
const RIVAL = C.rival;
const DANGER = C.danger;
const REWARD = C.reward;
const PROP = C.prop;
const TEXT = C.text;

/* OS 9x chrome. */
const INK = VGA.black;
const PAPER = VGA.white;
const CHROME_LIGHT = VGA.white;
const CHROME_DARK = MIX.inkMuted;
const MUTED = MIX.inkMuted;
const TITLE = VGA.navy;
const TITLE_DEEP = MIX.deepNavy;
const DESK = VGA.teal;
const DESK_DEEP = MIX.deepTeal;

/* Cached dither tiles: the desktop and the teller floor are baked once. */
const TEX_DESK = "banking-empire-desk";
const TEX_FLOOR = "banking-empire-floor";

/* Office geometry, in world space. */
const PANEL_LEDGER = { x: 8, y: 8, w: 306, h: 130 } as const;
const PANEL_VAULT = { x: 322, y: 8, w: 226, h: 130 } as const;
const PANEL_CAMPAIGN = { x: 556, y: 8, w: 396, h: 130 } as const;
const PANEL_MAP = { x: 8, y: 146, w: 944, h: 200 } as const;
const PANEL_LOG = { x: 8, y: 354, w: 944, h: 104 } as const;
const BUTTON_ROW = { x: 8, y: 466, w: 944, h: 58 } as const;

/* Teller hall interior. */
const BOARD = { x: 20, y: 176, w: 920, h: 156 } as const;
const CELL = 58;
const BOOTH = 34;
const BOOTH_ROWS = 3;

/* Chunky 1-bit stamps, drawn through stampSprite(). */
const ICONS = {
  coin: [
    "..####..",
    ".######.",
    "##.##.##",
    "##.##.##",
    "##.##.##",
    ".######.",
    "..####..",
  ],
  customer: [
    ".##.",
    "####",
    ".##.",
    ".##.",
    ".##.",
  ],
  note: [
    "############",
    "#..........#",
    "#.##..##...#",
    "#.#....#...#",
    "#.##..##...#",
    "#..........#",
    "############",
  ],
} as const;

type BankUiAction = "branch" | "rateDown" | "rateUp" | "marketing" | "next";

const PAD_CONTROLS: ReadonlyArray<readonly [string, BankUiAction]> = [
  ["branch", "branch"],
  ["rate-down", "rateDown"],
  ["rate-up", "rateUp"],
  ["marketing", "marketing"],
  ["next", "next"],
];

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

export interface BankingSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

const clamp = (value: number, min: number, max: number): number => Math.max(min, Math.min(max, value));

function ellipsize(value: string, max: number): string {
  return value.length > max ? `${value.slice(0, max - 1)}…` : value;
}

export class BankingEmpireScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: BankingSceneHooks;
  private readonly session: BankingEmpireSession;
  private world: Phaser.GameObjects.Container | null = null;
  private wall: Phaser.GameObjects.TileSprite | null = null;
  private fit = 1;
  private offset = { x: 0, y: 0 };
  private ready = false;
  private renderSignature = "";
  private hudSignature = "";
  private toastText: Phaser.GameObjects.Text | null = null;
  private toastTimer: Phaser.Time.TimerEvent | null = null;

  constructor(shell: GameShell, hooks: BankingSceneHooks) {
    super("banking-empire");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new BankingEmpireSession({
      onHud: () => {
        if (this.ready) this.sync();
      },
      onResult: (result) => {
        if (this.ready) this.handleResult(result);
      },
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(DESK_DEEP);
    const deskKey = patternTexture(this, TEX_DESK, DESK, DESK_DEEP, DITHER.check50, 2);
    this.wall = this.add
      .tileSprite(0, 0, this.scale.width, this.scale.height, deskKey)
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
    if (this.keysBlocked()) return;
    for (const [control, action] of PAD_CONTROLS) {
      if (this.shell.consumePress(0, control)) this.act(action);
    }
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

  /** Pause menu: wipes progress and starts the campaign over at level 1. */
  newGame(): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("cheats");
    this.shell.hideDialog("help");
    this.session.newGame();
    this.sync(true);
  }

  nextLevel(): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("cheats");
    this.shell.hideDialog("help");
    this.session.next();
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

  openCheatDialog(): void {
    this.shell.showCheats({
      note: "Cheats mark this level: progress and best wealth are not saved.",
      sections: [
        cheatSection("actions", "Actions", [
          cheatAction("money", "+25% target money", () => this.runCheat("money")),
          cheatAction("reputation", "Reputation 100", () => this.runCheat("reputation")),
          cheatAction("win", "Instant win", () => this.runCheat("win"), { variant: "primary" }),
        ]),
      ],
    });
  }

  /* --------------------------------- input ---------------------------------- */

  private bindKeyboard(): void {
    const keyboard = this.input.keyboard;
    if (!keyboard) return;
    keyboard.on("keydown", (event: KeyboardEvent) => this.onKeyDown(event));
    keyboard.addCapture("SPACE,ENTER");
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
    if (this.keysBlocked()) return;
    switch (event.code) {
      case "KeyB":
        this.act("branch");
        break;
      case "Minus":
        this.act("rateDown");
        break;
      case "Equal":
        this.act("rateUp");
        break;
      case "KeyM":
        this.act("marketing");
        break;
      case "Space":
      case "Enter":
      case "KeyN":
        this.act("next");
        break;
      case "KeyR":
        this.restartLevel();
        break;
      default:
        return;
    }
    event.preventDefault();
  }

  private keysBlocked(): boolean {
    return this.shell.isPaused() || this.shell.isDialogOpen() || this.shell.isPassDeviceOpen();
  }

  private act(action: BankUiAction): void {
    if (this.keysBlocked()) return;
    let ok = true;
    if (action === "branch") ok = this.session.openBranch();
    else if (action === "rateUp") ok = this.session.adjustInterest(1);
    else if (action === "rateDown") ok = this.session.adjustInterest(-1);
    else if (action === "marketing") ok = this.session.marketing();
    else this.session.nextDay();
    if (!ok) this.toast(this.session.state.message);
    this.sync(true);
  }

  private runCheat(kind: CheatKind): void {
    this.session.cheat(kind);
    this.sync(true);
    if (this.session.over) this.shell.hideDialog("cheats");
    else this.openCheatDialog();
  }

  /* ------------------------------- lifecycle -------------------------------- */

  private layout(): void {
    if (!this.world) return;
    const width = this.scale.width;
    const height = this.scale.height;
    this.wall?.setSize(width, height);
    this.fit = integerScale(Math.min(width / VIEW_W, height / VIEW_H));
    this.offset = { x: (width - VIEW_W * this.fit) / 2, y: (height - VIEW_H * this.fit) / 2 };
    this.world.setScale(this.fit).setPosition(this.offset.x, this.offset.y);
    this.sync(true);
  }

  private stateSignature(): string {
    const state = this.session.state;
    return [
      this.session.levelIndex,
      state.money,
      state.branches,
      state.interestRate,
      state.reputation,
      state.customers,
      state.day,
      state.message,
      this.session.over ? 1 : 0,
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
    const def = this.session.level;
    const signature = [
      this.session.levelIndex,
      state.money,
      state.branches,
      state.interestRate,
      state.reputation,
      state.customers,
      state.day,
      this.session.over ? 1 : 0,
    ].join("|");
    if (!force && signature === this.hudSignature) return;
    this.hudSignature = signature;
    this.shell.setChip(
      "level",
      this.session.endless ? `E${this.session.levelIndex - CAMPAIGN_LEVELS}` : `${this.session.levelIndex}/${CAMPAIGN_LEVELS}`,
    );
    this.shell.setChip("day", `${Math.min(state.day, def.dayLimit)}/${def.dayLimit}`);
    this.shell.setChip("money", formatMoney(state.money));
    this.shell.setChip("target", formatMoney(def.targetMoney));
    this.shell.setChip("branches", String(state.branches));
    this.shell.setChip("customers", String(state.customers));
    this.shell.setChip("rep", `${state.reputation}%`);
    this.shell.setChip("interest", `${state.interestRate}%`);
  }

  /* --------------------------------- result --------------------------------- */

  private handleResult(result: BankingResult): void {
    this.updateHud(true);
    const finished = this.session.state;
    this.time.delayedCall(350, () => {
      // A restart or level change replaces the state; drop the stale dialog.
      if (this.session.state !== finished) return;
      const title = result.won
        ? result.cheated
          ? "Target reached (assisted)"
          : "Level complete!"
        : "Level failed";
      const why = result.won
        ? `Wealth target reached with ${formatMoney(result.money)}.`
        : result.reason === "bankrupt"
          ? "The bank ran out of money."
          : "The day limit ran out before the target was reached.";
      const stats =
        `${formatMoney(result.money)} / ${formatMoney(result.target)} · day ${result.day}/${result.dayLimit} · ` +
        `${result.branches} branches · ${result.customers} customers · reputation ${result.reputation}%.`;
      const note = result.cheated
        ? "Cheats were used: progress was not saved."
        : result.won
          ? result.bestNew
            ? "Progress saved - new best wealth!"
            : "Progress saved."
          : "Retry the level to try again.";
      const actions: Array<{ label: string; variant?: "primary"; onClick: () => void }> =
        result.won && !result.cheated
          ? [
              { label: "Replay", onClick: () => this.restartLevel() },
              {
                label: result.endless ? "Next endless" : "Next level",
                variant: "primary",
                onClick: () => this.nextLevel(),
              },
            ]
          : [{ label: "Retry", variant: "primary", onClick: () => this.restartLevel() }];
      this.shell.showDialog("result", {
        title,
        body: h("div", {}, h("p", { text: why }), h("p", { text: stats }), h("p", { text: note })),
        actions,
      });
    });
  }

  /* -------------------------------- rendering -------------------------------- */

  private renderAll(): void {
    if (!this.world) return;
    this.world.removeAll(true);
    const state = this.session.state;

    const chrome = this.add.graphics();
    this.world.add(chrome);
    this.drawPanels(chrome);

    const floorKey = patternTexture(this, TEX_FLOOR, FIELD, FIELD_DEEP, DITHER.check25, 4);
    this.world.add(
      this.add.tileSprite(BOARD.x, BOARD.y, BOARD.w, BOARD.h, floorKey).setOrigin(0, 0),
    );

    const g = this.add.graphics();
    this.world.add(g);
    this.drawLedger(g, state);
    this.drawVault(g);
    this.drawCampaign(g, state);
    this.drawMap(g, state);
    this.drawReport(g, state);
    this.drawButtons(g);
  }

  /** Raised silver window with a navy title bar, like the OS chrome. */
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
      fill: SURFACE,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    pixelRect(g, x + 2, y + 2, w - 4, 18, TITLE);
    pixelRect(g, x + 2, y + 20, w - 4, 1, TITLE_DEEP);
    this.label(x + 8, y + 3, title, 12, TEXT, 0, 0, true);
  }

  private drawPanels(g: Phaser.GameObjects.Graphics): void {
    const def = this.session.level;
    this.panel(g, PANEL_LEDGER.x, PANEL_LEDGER.y, PANEL_LEDGER.w, PANEL_LEDGER.h, "BANK LEDGER");
    stampSprite(
      g,
      ICONS.coin,
      { "#": ACCENT },
      PANEL_LEDGER.x + PANEL_LEDGER.w - 14,
      PANEL_LEDGER.y + 11,
      1,
    );
    this.panel(g, PANEL_VAULT.x, PANEL_VAULT.y, PANEL_VAULT.w, PANEL_VAULT.h, "VAULT · RESERVE");
    this.panel(
      g,
      PANEL_CAMPAIGN.x,
      PANEL_CAMPAIGN.y,
      PANEL_CAMPAIGN.w,
      PANEL_CAMPAIGN.h,
      `CAMPAIGN · LEVEL ${def.id}${def.endless ? " · ENDLESS" : ""}`,
    );
    this.panel(g, PANEL_MAP.x, PANEL_MAP.y, PANEL_MAP.w, PANEL_MAP.h, "BRANCH HALL · TELLER MAP");
    this.panel(g, PANEL_LOG.x, PANEL_LOG.y, PANEL_LOG.w, PANEL_LOG.h, "MANAGER'S LOG");
  }

  /* --------------------------------- ledger ---------------------------------- */

  private drawLedger(g: Phaser.GameObjects.Graphics, state: BankState): void {
    const params = levelParams(this.session.level);
    const cost = Math.round(state.branches * OPERATING_COST_PER_BRANCH * params.costMul);
    const margin = marginPerCustomer(state.interestRate, params);
    const capacity = state.branches * BRANCH_CAPACITY;
    const left = PANEL_LEDGER.x + 8;
    const right = PANEL_LEDGER.x + 158;
    const width = 140;

    this.ledgerCell(g, left, PANEL_LEDGER.y + 28, width, "BRANCHES", String(state.branches));
    this.ledgerCell(g, right, PANEL_LEDGER.y + 28, width, "CUSTOMERS", `${state.customers}/${capacity}`);
    this.ledgerCell(g, left, PANEL_LEDGER.y + 58, width, "REPUTATION", `${state.reputation}%`, VGA.green);
    this.ledgerCell(g, right, PANEL_LEDGER.y + 58, width, "DEPOSIT RATE", `${state.interestRate}%`, MIX.deepOlive);
    this.ledgerCell(g, left, PANEL_LEDGER.y + 88, width, "OP COST/DAY", formatMoney(cost), VGA.maroon);
    this.ledgerCell(g, right, PANEL_LEDGER.y + 88, width, "MARGIN/CUST", formatMoney(margin));
  }

  /** Label above a sunken paper well holding one ledger figure. */
  private ledgerCell(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    w: number,
    name: string,
    value: string,
    color: number = INK,
  ): void {
    this.label(x, y, name, 12, MUTED);
    wellRect(g, x, y + 13, w, 18, PAPER, {
      light: CHROME_LIGHT,
      dark: SURFACE_DEEP,
      thickness: 1,
    });
    this.label(x + w - 5, y + 16, value, 12, color, 1, 0, true);
  }

  /* ---------------------------------- vault ---------------------------------- */

  private drawVault(g: Phaser.GameObjects.Graphics): void {
    const { x, y, w } = PANEL_VAULT;
    const cx = x + w / 2;
    const cy = y + 78;

    hardShadow(g, x + 36, y + 26, 154, 98, 3, INK);
    bevelRect(g, x + 36, y + 26, 154, 98, {
      fill: SURFACE,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    wellRect(g, x + 40, y + 30, 146, 90, FIELD_DEEP, {
      light: CHROME_LIGHT,
      dark: SURFACE_DEEP,
      thickness: 2,
    });

    /* Hinges on the door edge. */
    pixelRect(g, x + 44, y + 42, 6, 12, PROP);
    pixelRect(g, x + 44, y + 86, 6, 12, PROP);

    /* Bolt ring. */
    for (let i = 0; i < 8; i += 1) {
      const angle = (Math.PI / 4) * i;
      pixelRect(
        g,
        Math.round(cx + Math.cos(angle) * 34) - 2,
        Math.round(cy + Math.sin(angle) * 34) - 2,
        4,
        4,
        PROP,
      );
    }

    /* Wheel: spokes, rings and hub. */
    pixelLine(g, cx - 17, cy, cx + 17, cy, PROP, 2);
    pixelLine(g, cx, cy - 17, cx, cy + 17, PROP, 2);
    pixelLine(g, cx - 12, cy - 12, cx + 12, cy + 12, PROP, 2);
    pixelLine(g, cx - 12, cy + 12, cx + 12, cy - 12, PROP, 2);
    pixelEllipseOutline(g, cx, cy, 30, 30, ACCENT, 2);
    pixelEllipseOutline(g, cx, cy, 20, 20, PROP, 1);
    pixelEllipse(g, cx, cy, 7, 7, PAPER);
    pixelEllipse(g, cx, cy, 3, 3, TITLE);
    pixelRect(g, cx + 20, cy - 2, 16, 4, ACCENT);

    /* Stamped reserve marks either side of the door: coin in, banknote out. */
    stampSprite(g, ICONS.coin, { "#": ACCENT }, x + 18, y + 84, 2);
    stampSprite(g, ICONS.note, { "#": ACCENT }, x + w - 18, y + 84, 2);
  }

  /* --------------------------------- campaign -------------------------------- */

  private drawCampaign(g: Phaser.GameObjects.Graphics, state: BankState): void {
    const def = this.session.level;
    const { x, y, w } = PANEL_CAMPAIGN;

    this.label(x + 8, y + 26, ellipsize(def.name, 42), 14, INK, 0, 0, true);

    const best = this.session.best;
    this.infoWell(g, x + 8, y + 44, 186, `TARGET ${formatMoney(def.targetMoney)}`, INK);
    this.infoWell(g, x + 202, y + 44, 186, `BEST ${best === null ? "—" : formatMoney(best)}`, MUTED);

    const moneyPct = clamp(state.money / def.targetMoney, 0, 1);
    this.label(x + 8, y + 70, "WEALTH", 12, MUTED);
    wellRect(g, x + 70, y + 70, 250, 14, FIELD_DEEP, {
      light: CHROME_LIGHT,
      dark: SURFACE_DEEP,
      thickness: 1,
    });
    this.segmentedBar(g, x + 74, y + 73, 242, 8, moneyPct, moneyPct >= 1 ? REWARD : ACCENT);
    this.label(x + w - 8, y + 70, `${Math.round(moneyPct * 100)}%`, 12, INK, 1, 0, true);

    const dayPct = clamp((state.day - 1) / def.dayLimit, 0, 1);
    this.label(x + 8, y + 90, "DAYS", 12, MUTED);
    wellRect(g, x + 70, y + 90, 250, 14, FIELD_DEEP, {
      light: CHROME_LIGHT,
      dark: SURFACE_DEEP,
      thickness: 1,
    });
    this.segmentedBar(g, x + 74, y + 93, 242, 8, dayPct, dayPct > 0.8 ? DANGER : PROP);
    this.label(x + w - 8, y + 90, `${Math.min(state.day, def.dayLimit)}/${def.dayLimit}`, 12, INK, 1, 0, true);
  }

  private infoWell(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    w: number,
    value: string,
    color: number,
  ): void {
    wellRect(g, x, y, w, 18, PAPER, { light: CHROME_LIGHT, dark: SURFACE_DEEP, thickness: 1 });
    this.label(x + 5, y + 3, value, 12, color, 0, 0, true);
  }

  /** Blocky meter: discrete segments on a 2px grid, never a smooth gradient. */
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
      pixelRect(g, x + i * (seg + gap), y, seg, h, i < filled ? color : MUTED);
    }
  }

  /* ----------------------------------- map ----------------------------------- */

  private drawMap(g: Phaser.GameObjects.Graphics, state: BankState): void {
    const { x, y, w, h } = BOARD;
    this.label(
      PANEL_MAP.x + PANEL_MAP.w - 8,
      PANEL_MAP.y + 3,
      `BRANCHES ${state.branches}`,
      12,
      TEXT,
      1,
      0,
      true,
    );

    /* Ceiling light over the hall, a stepped dither instead of a gradient. */
    ditherPolygon(
      g,
      [
        [x + w / 2, y],
        [x + w / 2 - 150, y + h],
        [x + w / 2 + 150, y + h],
      ],
      ACCENT,
      { rowStep: 8, period: 12, duty: 2 },
    );

    const maxCols = Math.floor((w - 12) / CELL);
    const maxVisible = maxCols * BOOTH_ROWS;
    const visible = Math.min(state.branches, maxVisible);
    for (let i = 0; i < visible; i += 1) {
      const col = i % maxCols;
      const row = Math.floor(i / maxCols);
      this.drawBooth(g, x + 6 + col * CELL, y + 6 + row * 38);
    }
    if (state.branches > visible) {
      this.label(x + w - 8, y + 4, `+${state.branches - visible} MORE`, 12, ACCENT, 1, 0, true);
    }
    /* Empty plots keep the hall reading as a floor plan the network grows into. */
    const reserved = Math.min(6, maxVisible - visible);
    for (let i = 0; i < reserved; i += 1) {
      const slot = visible + i;
      const col = slot % maxCols;
      const row = Math.floor(slot / maxCols);
      this.drawPlot(g, x + 6 + col * CELL, y + 6 + row * 38);
    }

    const capacity = Math.max(1, state.branches * BRANCH_CAPACITY);
    const ratio = clamp(state.customers / capacity, 0, 1);
    const railY = y + h - 14;
    const slots = Math.floor((w - 136) / 13);
    const filled = Math.round(ratio * slots);
    pixelRect(g, x + 118, railY + 9, w - 126, 2, PROP);
    for (let i = 0; i < slots; i += 1) {
      const sx = x + 122 + i * 13;
      stampSprite(g, ICONS.customer, { "#": i < filled ? RIVAL : SURFACE_DEEP }, sx + 2, railY + 5, 1);
    }
    this.label(x + 6, y + h - 24, `QUEUE ${state.customers}/${capacity}`, 12, TEXT, 0, 0, true);
  }

  /** One branch: a stamped teller booth with a coin sign and a window. */
  private drawBooth(g: Phaser.GameObjects.Graphics, x: number, y: number): void {
    fillPolygon(
      g,
      [
        [x - 3, y + 3],
        [x + BOOTH / 2, y - 7],
        [x + BOOTH + 3, y + 3],
      ],
      TITLE,
    );
    hardShadow(g, x, y + 3, BOOTH, 26, 2, INK);
    bevelRect(g, x, y + 3, BOOTH, 26, {
      fill: SURFACE,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    pixelRect(g, x + 3, y + 6, BOOTH - 6, 8, TITLE);
    wellRect(g, x + BOOTH / 2 - 6, y + 16, 12, 11, FIELD_DEEP, { thickness: 1 });
    stampSprite(g, ICONS.coin, { "#": ACCENT }, x + BOOTH - 6, y + 10, 1);
  }

  /** Empty teller plot: a dashed footprint with a plus, never interactive. */
  private drawPlot(g: Phaser.GameObjects.Graphics, x: number, y: number): void {
    const top = y + 3;
    const height = 26;
    for (let dx = 0; dx < BOOTH; dx += 6) {
      const run = Math.min(3, BOOTH - dx);
      pixelRect(g, x + dx, top, run, 2, SURFACE_DEEP);
      pixelRect(g, x + dx, top + height - 2, run, 2, SURFACE_DEEP);
    }
    for (let dy = 0; dy < height; dy += 6) {
      const run = Math.min(3, height - dy);
      pixelRect(g, x, top + dy, 2, run, SURFACE_DEEP);
      pixelRect(g, x + BOOTH - 2, top + dy, 2, run, SURFACE_DEEP);
    }
    pixelRect(g, x + BOOTH / 2 - 4, top + 12, 8, 2, SURFACE_DEEP);
    pixelRect(g, x + BOOTH / 2 - 1, top + 9, 2, 8, SURFACE_DEEP);
  }

  /* ---------------------------------- report --------------------------------- */

  private drawReport(g: Phaser.GameObjects.Graphics, state: BankState): void {
    const def = this.session.level;
    const { x, y, w } = PANEL_LOG;
    this.label(
      x + w - 8,
      y + 3,
      `DAY ${Math.min(state.day, def.dayLimit)}/${def.dayLimit}`,
      12,
      TEXT,
      1,
      0,
      true,
    );

    this.label(x + 8, y + 26, ellipsize(state.message, 124), 12, INK);

    this.label(x + 8, y + 46, "REPUTATION", 12, MUTED);
    wellRect(g, x + 92, y + 46, 340, 14, FIELD_DEEP, {
      light: CHROME_LIGHT,
      dark: SURFACE_DEEP,
      thickness: 1,
    });
    this.segmentedBar(g, x + 96, y + 49, 332, 8, state.reputation / 100, REWARD);
    this.label(x + 436, y + 46, `${state.reputation}%`, 12, INK, 1, 0, true);

    this.label(x + 460, y + 46, "DEPOSIT RATE", 12, MUTED);
    wellRect(g, x + 560, y + 46, 280, 14, FIELD_DEEP, {
      light: CHROME_LIGHT,
      dark: SURFACE_DEEP,
      thickness: 1,
    });
    const ratePct = clamp((state.interestRate - MIN_INTEREST) / (MAX_INTEREST - MIN_INTEREST), 0, 1);
    this.segmentedBar(g, x + 564, y + 49, 272, 8, ratePct, ACCENT);
    this.label(x + 844, y + 46, `${state.interestRate}%`, 12, INK, 1, 0, true);

    pixelRect(g, x + 8, y + 66, w - 16, 1, SURFACE_DEEP);
    this.label(
      x + 8,
      y + 74,
      "B branch · -/+ rate · M marketing · Space/Enter/N next day · R restart · H help · C cheats",
      12,
      MUTED,
    );
  }

  /* --------------------------------- buttons --------------------------------- */

  private drawButtons(g: Phaser.GameObjects.Graphics): void {
    const specs = this.buttonSpecs();
    const gap = 8;
    const width = (BUTTON_ROW.w - gap * (specs.length - 1)) / specs.length;

    specs.forEach((spec, index) => {
      const x = BUTTON_ROW.x + index * (width + gap);
      const y = BUTTON_ROW.y;
      const height = BUTTON_ROW.h;

      hardShadow(g, x, y, width, height, 2, INK);
      bevelRect(g, x, y, width, height, {
        fill: spec.primary ? TITLE : SURFACE,
        light: spec.primary ? ACCENT : CHROME_LIGHT,
        dark: spec.primary ? TITLE_DEEP : CHROME_DARK,
        thickness: 2,
      });
      if (!spec.enabled && !spec.primary) {
        ditherFill(g, x + 2, y + 2, width - 4, height - 4, SURFACE, SURFACE_DEEP, DITHER.check25, 2);
      }

      const titleColor = spec.primary ? TEXT : spec.enabled ? INK : MUTED;
      const detailColor = spec.primary ? ACCENT : spec.enabled ? TITLE : MUTED;
      this.label(x + 8, y + 8, spec.title, 14, titleColor, 0, 0, true);
      this.label(x + 8, y + 30, spec.detail, 12, detailColor, 0, 0, true);

      const capW = spec.hint.length > 1 ? 26 : 18;
      wellRect(g, x + width - capW - 8, y + 8, capW, 18, PAPER, {
        light: CHROME_LIGHT,
        dark: SURFACE_DEEP,
        thickness: 1,
      });
      this.label(x + width - capW / 2 - 8, y + 11, spec.hint, 12, INK, 0.5, 0, true);

      const zone = this.add
        .zone(x + width / 2, y + height / 2, width, height)
        .setInteractive({ useHandCursor: spec.enabled });
      zone.on("pointerdown", spec.onClick);
      this.world?.add(zone);
    });
  }

  private buttonSpecs(): ButtonSpec[] {
    const state = this.session.state;
    const def = this.session.level;
    const over = this.session.over;
    return [
      {
        id: "branch",
        hint: "B",
        title: "OPEN BRANCH",
        detail: formatMoney(BRANCH_COST),
        enabled: !over,
        primary: false,
        onClick: () => this.act("branch"),
      },
      {
        id: "rate-down",
        hint: "-",
        title: "RATE -1",
        detail: `now ${state.interestRate}%`,
        enabled: !over,
        primary: false,
        onClick: () => this.act("rateDown"),
      },
      {
        id: "rate-up",
        hint: "+",
        title: "RATE +1",
        detail: `now ${state.interestRate}%`,
        enabled: !over,
        primary: false,
        onClick: () => this.act("rateUp"),
      },
      {
        id: "marketing",
        hint: "M",
        title: "MARKETING",
        detail: formatMoney(MARKETING_COST),
        enabled: !over,
        primary: false,
        onClick: () => this.act("marketing"),
      },
      {
        id: "next",
        hint: "SP",
        title: "NEXT DAY",
        detail: `day ${Math.min(state.day, def.dayLimit)}/${def.dayLimit}`,
        enabled: !over,
        primary: true,
        onClick: () => this.act("next"),
      },
    ];
  }

  /* --------------------------------- helpers --------------------------------- */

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
