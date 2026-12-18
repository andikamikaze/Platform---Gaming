/**
 * Poly Tribes - Phaser square-map view and input. All rules live in
 * `logic.ts`, campaign data in `levels.ts` and progress in `session.ts`.
 * The shared GameShell owns the HUD chips, the touch pad and the
 * help/cheats/result dialogs, so this file only draws the board and
 * translates input into actions.
 *
 * Visuals follow the shared pixel kit: a teal desktop with a drafting-table
 * board well, square map tiles as sunken wells, terrain in discrete VGA
 * steps (fog is a solid dark step, never a tinted overlay), stamped cities
 * and units, a raised resource toolbar and a sunken info panel. Cartridge
 * colours come from `cartridge("poly-tribes")`.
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
} from "../../engine/pixel";
import { h } from "../../app/dom";
import { cheatAction, cheatSection, type CheatLevelNav } from "../../shell/CheatMenu";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import {
  MAX_LEVEL,
  TECHS,
  TECH_IDS,
  TRIBES,
  UNITS,
  UNIT_KINDS,
  WORKSHOP_COST,
  applyAction,
  cityAt,
  clamp,
  dist,
  endTurnFor,
  hasTech,
  hintMove,
  incomeOf,
  isExplored,
  myCityCount,
  newState,
  objectiveShort,
  pushLog,
  reachableTiles,
  runBot,
  scoreOf,
  slotName,
  spawnSpot,
  starsOf,
  tileAt,
  unitAt,
  unitById,
  unitCostOf,
} from "./logic";
import type { City, PolyAction, PolyState, Unit } from "./logic";
import { LEGACY_LEVEL_COUNT, levelFor } from "./levels";
import { bestFor, loadProgress, recordLoss, recordWin, rememberLevel, resetProgress } from "./session";
import type { CampaignProgress } from "./session";

/** Bottom strip kept clear for the shared touch pad. */
const PAD_RESERVE = 108;
/** Seconds the bot waits between turns. */
const BOT_DELAY = 0.55;
const ZOOMS: readonly number[] = [1, 1.4, 1.9, 2.5];

/* Board chrome metrics: header toolbar, board well, resource strip, info. */
const HEADER_H = 64;
const TOOLBAR_Y = 4;
const TOOLBAR_H = 52;
const RES_H = 22;
const INFO_H = 34;
const GAP = 4;

const C = cartridge("poly-tribes");

/* Drafting table: green desktop, brown table, paper map, yellow player. */
const DESKTOP = C.field;
const DESKTOP_DEEP = C.fieldDeep;
const TABLE = C.surfaceDeep;
const TABLE_LIGHT = C.surface;
const PLAYER_COLOR = C.accent;
const PLAYER_SPENT = VGA.olive;
const RIVAL_COLOR = C.rival;
const RIVAL_SPENT = MIX.deepPurple;
const NEUTRAL_COLOR = C.prop;

/* OS 9x chrome: silver machine, white paper, hard bevels. */
const CHROME = VGA.silver;
const CHROME_LIGHT = VGA.white;
const CHROME_DARK = MIX.inkMuted;
const PAPER = VGA.white;
const INK = VGA.black;
const MUTED = MIX.inkMuted;
const TITLE = VGA.navy;

const HINT_COLOR = C.accent;
const SELECT_COLOR = VGA.white;
const ATTACK_COLOR = C.danger;
const MOVE_COLOR = VGA.white;

const FOG_FILL = MIX.deepGray;
const FOG_STEP = VGA.black;
const FOG_EDGE = MIX.inkMuted;

interface TerrainSpec {
  fill: number;
  light: number;
  dark: number;
}

const TERRAIN_PLAIN: TerrainSpec = { fill: PAPER, light: CHROME_LIGHT, dark: VGA.gray };

const TERRAIN_WELL: Record<string, TerrainSpec> = {
  ".": TERRAIN_PLAIN,
  f: { fill: VGA.green, light: VGA.lime, dark: MIX.deepGreen },
  m: { fill: VGA.gray, light: VGA.silver, dark: MIX.inkMuted },
  w: { fill: VGA.blue, light: VGA.cyan, dark: MIX.deepNavy },
  F: TERRAIN_PLAIN,
  R: TERRAIN_PLAIN,
};

/* Stamped character-grid art: terrain markers, city, unit kinds. */
const TREE_ART = [
  "...L...",
  "..LGL..",
  ".LGGGL.",
  ".GGGGG.",
  "..GGG..",
  "...B...",
  "...B...",
] as const;
const TREE_PALETTE = { L: VGA.lime, G: MIX.deepGreen, B: MIX.brown };

const MOUNTAIN_ART = [
  "....W....",
  "...WWW...",
  "..WWLWW..",
  ".WWWLLWW.",
  ".WWLLLLW.",
  "WWWLLLLWW",
  "DDDDDDDDD",
] as const;
const MOUNTAIN_PALETTE = { W: VGA.white, L: VGA.silver, D: MIX.inkMuted };

const FRUIT_ART = [
  "...L...",
  ".RR.RR.",
  "RRRRRRR",
  ".RRRRR.",
  "RRRRRRR",
  ".RR.RR.",
] as const;
const FRUIT_PALETTE = { L: VGA.lime, R: VGA.red };

const RUINS_ART = [
  "W.W.W.B",
  "W.W.W.B",
  "W.W.WBB",
  "W.W.WBB",
  "WWWWWBB",
  "DDDDDDD",
] as const;
const RUINS_PALETTE = { W: VGA.silver, B: MIX.brown, D: MIX.inkMuted };

const CITY_ART = [
  "...RRRR...",
  "..RRRRRR..",
  ".RRRRRRRR.",
  "RRRRRRRRRR",
  "WWWWWWWWWW",
  "WWDDWWDDWW",
  "WWDDWWDDWW",
  "WWWWWWWWWW",
  "WWWWWWWWWW",
] as const;
const CITY_W = 10;
const CITY_H = 9;

const UNIT_GLYPH: Record<Unit["t"], readonly string[]> = {
  warrior: [
    "....##..",
    "...####.",
    "...####.",
    "....##..",
    "....##..",
    "....##..",
    "....##..",
    "....##..",
  ],
  rider: [
    "..##....",
    ".####...",
    ".####...",
    ".###....",
    ".###....",
    ".##.....",
    ".##.....",
    ".#......",
  ],
  archer: [
    "......##",
    ".....##.",
    "....##..",
    "...##...",
    "..##....",
    ".##.....",
    "##......",
    "#.......",
  ],
  swordsman: [
    "......##",
    ".....##.",
    "....##..",
    "...##...",
    "..##....",
    ".##.....",
    "####....",
    ".##.....",
  ],
};

type Selection = { kind: "unit"; id: number } | { kind: "city"; x: number; y: number };
interface Point {
  x: number;
  y: number;
}

export class PolyTribesScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly progress: CampaignProgress;

  private state: PolyState;
  private levelIndex: number;
  private selected: Selection | null = null;
  private cityPick: Point | null = null;
  private cursor: Point = { x: 1, y: 1 };
  private showCursor = false;
  private hint: Point | null = null;
  private zoomIdx = 0;
  private panX = 0;
  private panY = 0;
  private paused = false;
  private resultShown = false;
  private practice = false;
  private botClock = 0;
  private hudClock = 0;
  private dirty = true;

  private dragStart: { px: number; py: number; panX: number; panY: number } | null = null;
  private dragged = false;
  private padUnsubscribe: (() => void) | null = null;

  private wallpaper: Phaser.GameObjects.TileSprite | null = null;
  private chromeLayer!: Phaser.GameObjects.Graphics;
  private tileLayer!: Phaser.GameObjects.Graphics;
  private entityLayer!: Phaser.GameObjects.Graphics;
  private markLayer!: Phaser.GameObjects.Graphics;
  private headerText!: Phaser.GameObjects.Text;
  private toastText!: Phaser.GameObjects.Text;
  private infoText!: Phaser.GameObjects.Text;
  private resTexts: Phaser.GameObjects.Text[] = [];

  private cellSize = 24;
  private baseCell = 24;
  private viewX = 0;
  private viewY = HEADER_H;
  private viewW = 0;
  private viewH = 0;
  private boardW = 0;
  private boardH = 0;

  constructor(shell: GameShell) {
    super("poly-tribes");
    this.shell = shell;
    this.progress = loadProgress();
    this.levelIndex = Math.min(this.progress.unlocked, Math.max(1, this.progress.last || 1));
    this.state = this.buildLevel(this.levelIndex);
  }

  /* ------------------------------------------------------------------ */
  /* Lifecycle                                                           */
  /* ------------------------------------------------------------------ */

  create(): void {
    this.cameras.main.setBackgroundColor(DESKTOP_DEEP);
    this.wallpaper = this.add
      .tileSprite(
        0,
        0,
        this.scale.width,
        this.scale.height,
        patternTexture(this, "poly-tribes-desktop", DESKTOP, DESKTOP_DEEP, DITHER.check50, 4),
      )
      .setOrigin(0, 0)
      .setDepth(-10);

    this.chromeLayer = this.add.graphics();
    this.tileLayer = this.add.graphics();
    this.entityLayer = this.add.graphics();
    this.markLayer = this.add.graphics();

    this.headerText = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(INK), { bold: true }))
      .setOrigin(0.5, 0);
    this.toastText = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(MUTED)))
      .setOrigin(0.5, 0);
    this.infoText = this.add.text(0, 0, "", pixelTextStyle(12, hex(INK))).setOrigin(0, 0);
    this.resTexts = Array.from({ length: 4 }, () =>
      this.add.text(0, 0, "", pixelTextStyle(12, hex(INK), { bold: true })).setOrigin(0, 0),
    );

    this.input.on("pointerdown", this.handlePointerDown);
    this.input.on("pointermove", this.handlePointerMove);
    this.input.on("pointerup", this.handlePointerUp);
    this.input.on("pointerupoutside", this.handlePointerUp);
    this.scale.on("resize", this.handleResize);

    this.layout();
    this.padUnsubscribe = this.shell.onPad((event) => {
      if (event.pressed) this.handlePad(event.control);
    });
    this.bindKeyboard();

    this.events.once("shutdown", this.shutdown);
    this.events.once("destroy", this.shutdown);

    this.updateHud();
    this.renderFrame();
    const fresh =
      this.progress.wins === 0 && this.progress.losses === 0 && this.progress.unlocked === 1;
    if (fresh) this.openLevelPicker();
  }

  update(_time: number, delta: number): void {
    const st = this.state;
    if (!st) return;
    const dt = Math.min(0.1, delta / 1000);
    if (!this.frozen() && st.phase === "playing" && st.active === 1) {
      this.botClock += dt;
      if (this.botClock >= BOT_DELAY) {
        this.botClock = 0;
        this.runBotTurn();
      }
    } else {
      this.botClock = 0;
    }
    if (this.dirty) this.renderFrame();
    this.hudClock += dt;
    if (this.hudClock >= 0.25) {
      this.hudClock = 0;
      this.updateHud();
    }
  }

  /* ------------------------------------------------------------------ */
  /* GameInstance API                                                    */
  /* ------------------------------------------------------------------ */

  setPaused(paused: boolean): void {
    this.paused = paused;
    this.botClock = 0;
    this.updateHud();
    this.renderFrame();
  }

  restartLevel(): void {
    this.startLevel(this.levelIndex);
  }

  /** Pause menu: wipe campaign progress and start over at level 1. */
  newGame(): void {
    resetProgress(this.progress);
    this.startLevel(1);
  }

  nextLevel(): void {
    this.startLevel(this.levelIndex + 1);
  }

  openHelp(): void {
    this.shell.hideDialog("cheats");
    this.shell.showDialog("help", {
      title: "How to play - Poly Tribes",
      wide: true,
      body: this.helpBody(),
      actions: [{ label: "Got it", variant: "primary" }],
    });
  }

  openCheats(): void {
    if (this.state.phase !== "playing") return;
    this.shell.hideDialog("help");
    this.shell.showCheats(() => ({
      note: `Cheats are available in the campaign vs the bot. Stars: ${starsOf(this.state, 0)}.`,
      sections: [
        cheatSection("cheats", "Cheats", [
          cheatAction("stars", "+25 Stars", () => this.act({ type: "cheat", kind: "stars" }, true)),
          cheatAction("reveal", "Reveal map", () => this.act({ type: "cheat", kind: "reveal" }, true)),
          cheatAction("refresh", "Refresh units", () =>
            this.act({ type: "cheat", kind: "refresh" }, true),
          ),
          cheatAction("level", "City level up", () => this.act({ type: "cheat", kind: "level" }, true)),
          cheatAction("smite", "Smite enemy", () => this.act({ type: "cheat", kind: "smite" }, true)),
        ]),
        cheatSection("levels", "Levels", [
          cheatAction("hint", "Hint", () => {
            this.shell.hideDialog("cheats");
            this.useHint();
          }),
          cheatAction("retry", "Retry level", () => this.restartLevel()),
        ]),
      ],
    }));
  }

  dispose(): void {
    this.shutdown();
  }

  /* ------------------------------------------------------------------ */
  /* Level flow                                                          */
  /* ------------------------------------------------------------------ */

  private buildLevel(index: number): PolyState {
    return newState(levelFor(index));
  }

  /** Loads any level for practice; the run never saves progress or bests. */
  loadLevel(index: number): void {
    this.startLevel(index, true);
  }

  /** Level block for the shared cheat menu. */
  cheatLevels(): CheatLevelNav {
    return {
      level: this.levelIndex,
      hint: `Levels 1-${LEGACY_LEVEL_COUNT} campaign, ${LEGACY_LEVEL_COUNT + 1}+ endless. Jumps are practice runs.`,
      select: (level) => this.loadLevel(level),
      next: () => this.loadLevel(this.levelIndex + 1),
      prev: () => this.loadLevel(this.levelIndex - 1),
    };
  }

  private startLevel(index: number, practice = false): void {
    this.levelIndex = Math.max(1, Math.floor(index) || 1);
    this.state = this.buildLevel(this.levelIndex);
    this.practice = practice;
    this.selected = null;
    this.cityPick = null;
    this.cursor = { x: 1, y: 1 };
    this.showCursor = false;
    this.hint = null;
    this.resultShown = false;
    this.botClock = 0;
    this.zoomIdx = 0;
    this.panX = 0;
    this.panY = 0;
    if (!practice) rememberLevel(this.progress, this.levelIndex);
    for (const name of ["result", "city", "tech", "levels", "help", "cheats"]) {
      this.shell.hideDialog(name);
    }
    this.layout();
    const cap = this.state.cities.find((c) => c.cap && c.owner === 0);
    if (cap) this.centerOn(cap.x, cap.y);
    this.updateHud();
    this.renderFrame();
  }

  private showResult(): void {
    const st = this.state;
    if (this.resultShown || st.phase !== "over") return;
    this.resultShown = true;
    const me = 0;
    const won = st.winner === me;
    if (!this.practice) {
      if (won) recordWin(this.progress, this.levelIndex, scoreOf(st, me));
      else recordLoss(this.progress, this.levelIndex);
    }
    const best = bestFor(this.progress, this.levelIndex);
    const body = h("div", {});
    body.append(h("p", { text: st.reason || (won ? "You won the war." : "Your capital has fallen.") }));
    body.append(
      h("p", {
        text:
          `Turns: ${st.turn}${st.turnLimit ? ` / ${st.turnLimit}` : ""} \u00b7 ` +
          `Cities: ${myCityCount(st, me)} \u00b7 Units: ${st.units.filter((u) => u.owner === me).length} \u00b7 ` +
          `Stars: ${starsOf(st, me)}`,
      }),
    );
    if (won && best !== null) body.append(h("p", { text: `Best score: ${best}` }));
    const actions: DialogAction[] = [{ label: "Retry", onClick: () => this.restartLevel() }];
    if (won) {
      actions.push({
        label: this.levelIndex >= LEGACY_LEVEL_COUNT ? "Next endless" : "Next level",
        variant: "primary",
        onClick: () => this.nextLevel(),
      });
    }
    actions.push({
      label: "Pick level",
      onClick: () => this.openLevelPicker(),
    });
    for (const name of ["city", "tech", "cheats", "help", "levels"]) this.shell.hideDialog(name);
    this.shell.showDialog("result", { title: won ? "Victory" : "Defeat", body, actions });
    this.updateHud();
  }

  /* ------------------------------------------------------------------ */
  /* Actions                                                             */
  /* ------------------------------------------------------------------ */

  private act(action: PolyAction, fromDialog = false): void {
    if (!fromDialog && this.frozen()) return;
    this.hint = null;
    const changed = applyAction(this.state, 0, action);
    if (!changed) {
      this.renderFrame();
      return;
    }
    if (action.type === "end") this.selected = null;
    if (this.state.phase === "over") this.showResult();
    this.updateHud();
    this.renderFrame();
  }

  private runBotTurn(): void {
    const st = this.state;
    if (st.phase !== "playing" || st.active !== 1) return;
    runBot(st);
    if (st.phase === "playing") endTurnFor(st);
    this.showResult();
    this.updateHud();
    this.renderFrame();
  }

  private useHint(): void {
    if (!this.myTurnNow()) return;
    const move = hintMove(this.state, 0);
    if (!move) {
      pushLog(this.state, "No unit is ready for a hint.");
      this.renderFrame();
      return;
    }
    this.selected = { kind: "unit", id: move.unitId };
    this.cursor = { x: move.x, y: move.y };
    this.showCursor = false;
    this.hint = { x: move.x, y: move.y };
    pushLog(
      this.state,
      move.attackId
        ? "Hint: attack this enemy."
        : "Hint: move here toward the enemy capital.",
    );
    this.centerOn(move.x, move.y);
    this.renderFrame();
  }

  private cycleUnit(): void {
    const mine = this.state.units.filter((u) => u.owner === 0);
    if (mine.length === 0) {
      pushLog(this.state, "You have no units yet.");
      this.renderFrame();
      return;
    }
    const ready = mine.filter((u) => !u.attacked);
    const list = ready.length > 0 ? ready : mine;
    const current = this.selectedUnit();
    const index = current ? list.findIndex((u) => u.id === current.id) : -1;
    const next = list[(index + 1) % list.length];
    if (!next) return;
    this.selected = { kind: "unit", id: next.id };
    this.showCursor = false;
    this.hint = null;
    this.centerOn(next.x, next.y);
    this.renderFrame();
  }

  private moveCursor(dx: number, dy: number): void {
    if (!this.state) return;
    this.showCursor = true;
    this.cursor = {
      x: clamp(this.cursor.x + dx, 0, this.state.w - 1),
      y: clamp(this.cursor.y + dy, 0, this.state.h - 1),
    };
    this.centerOn(this.cursor.x, this.cursor.y);
    this.renderFrame();
  }

  private actOnCursor(): void {
    if (this.frozen()) return;
    this.showCursor = true;
    this.tileClicked(this.cursor.x, this.cursor.y);
  }

  private tileClicked(x: number, y: number): void {
    if (!this.state) return;
    this.cursor = { x, y };
    this.showCursor = false;
    if (!isExplored(this.state, 0, x, y)) {
      this.selected = null;
      this.renderFrame();
      return;
    }
    const u = unitAt(this.state, x, y);
    const c = cityAt(this.state, x, y);
    const su = this.selectedUnit();
    if (su && su.owner === 0) {
      if (u && u.id === su.id) {
        if (c && c.owner === 0) {
          this.selected = { kind: "city", x, y };
          this.cityPick = { x, y };
          this.openCity();
        } else {
          this.selected = null;
          this.renderFrame();
        }
        return;
      }
      if (this.myTurnNow()) {
        if (u && u.owner !== 0 && !su.attacked && dist(su.x, su.y, x, y) <= UNITS[su.t].range) {
          this.act({ type: "attack", unitId: su.id, targetId: u.id });
          return;
        }
        if (
          !u &&
          !su.moved &&
          !su.attacked &&
          reachableTiles(this.state, su).some((p) => p.x === x && p.y === y)
        ) {
          this.act({ type: "move", unitId: su.id, x, y });
          return;
        }
      }
    }
    if (u) {
      this.selected = { kind: "unit", id: u.id };
      this.renderFrame();
      return;
    }
    if (c) {
      this.selected = { kind: "city", x, y };
      if (c.owner === 0) {
        this.cityPick = { x, y };
        this.openCity();
      } else {
        this.renderFrame();
      }
      return;
    }
    this.selected = null;
    this.renderFrame();
  }

  /* ------------------------------------------------------------------ */
  /* Dialogs                                                             */
  /* ------------------------------------------------------------------ */

  private openTech(): void {
    const me = 0;
    const body = h("div");
    body.append(
      h("p", {
        text: `Your stars: ${starsOf(this.state, me)}${this.myTurnNow() ? "" : " - research only on your turn"}`,
      }),
    );
    for (const tech of TECH_IDS) {
      const spec = TECHS[tech];
      const owned = hasTech(this.state, me, tech);
      const disabled = owned || !this.myTurnNow() || starsOf(this.state, me) < spec.cost;
      body.append(
        h(
          "div",
          { class: "shell-overlay-actions" },
          h("span", { text: `${spec.label} - ${spec.desc}` }),
          owned
            ? h("b", { text: "Owned" })
            : h(
                "button",
                {
                  class: "shell-button",
                  type: "button",
                  disabled,
                  onclick: () => {
                    this.act({ type: "tech", tech }, true);
                    this.openTech();
                  },
                },
                `Research ${spec.cost}`,
              ),
        ),
      );
    }
    this.shell.showDialog("tech", {
      title: "Technologies",
      wide: true,
      body,
      actions: [{ label: "Close" }],
    });
  }

  private openCity(): void {
    const me = 0;
    const mine = this.state.cities.filter((c) => c.owner === me);
    if (mine.length === 0) {
      this.shell.showDialog("city", {
        title: "Cities",
        body: h("p", { text: "You have no cities yet." }),
        actions: [{ label: "Close" }],
      });
      return;
    }
    let picked = this.cityPick ? cityAt(this.state, this.cityPick.x, this.cityPick.y) : null;
    if (!picked || picked.owner !== me) {
      const sel =
        this.selected?.kind === "city"
          ? cityAt(this.state, this.selected.x, this.selected.y)
          : null;
      picked = sel && sel.owner === me ? sel : (mine[0] ?? null);
    }
    if (!picked) return;
    const city: City = picked;
    this.cityPick = { x: city.x, y: city.y };

    const body = h("div");
    const chips = h("div", { class: "shell-overlay-actions" });
    for (const c of mine) {
      chips.append(
        h(
          "button",
          {
            class: `shell-button${c.id === city.id ? " primary" : ""}`,
            type: "button",
            onclick: () => {
              this.cityPick = { x: c.x, y: c.y };
              this.openCity();
            },
          },
          `${c.name}${c.cap ? " \u2605" : ""} L${c.level}`,
        ),
      );
    }
    body.append(chips);
    body.append(
      h("p", {
        text: `${city.name}${city.cap ? " (capital)" : ""} - level ${city.level}, +${city.level} stars/turn`,
      }),
    );

    const hasFarm = hasTech(this.state, me, "farming");
    const workshopOk =
      hasFarm &&
      this.myTurnNow() &&
      city.level < MAX_LEVEL &&
      starsOf(this.state, me) >= WORKSHOP_COST;
    body.append(
      h(
        "div",
        { class: "shell-overlay-actions" },
        h(
          "button",
          {
            class: "shell-button",
            type: "button",
            disabled: !workshopOk,
            onclick: () => {
              this.act({ type: "workshop", x: city.x, y: city.y }, true);
              this.openCity();
            },
          },
          `Workshop ${WORKSHOP_COST}${hasFarm ? "" : " (needs Farming)"}${city.level >= MAX_LEVEL ? " (max level)" : ""}`,
        ),
      ),
    );

    body.append(h("h3", { text: "Train (ready next turn)" }));
    const spot = spawnSpot(this.state, city);
    const trainRow = h("div", { class: "shell-overlay-actions" });
    for (const kind of UNIT_KINDS) {
      const spec = UNITS[kind];
      const cost = unitCostOf(this.state, me, kind);
      const techOk = !spec.tech || hasTech(this.state, me, spec.tech);
      const why = !techOk
        ? `needs ${spec.tech ? TECHS[spec.tech].label : "tech"}`
        : !this.myTurnNow()
          ? "not your turn"
          : starsOf(this.state, me) < cost
            ? "not enough stars"
            : !spot
              ? "no free tile"
              : "";
      trainRow.append(
        h(
          "button",
          {
            class: "shell-button",
            type: "button",
            disabled: why !== "",
            onclick: () => {
              this.act({ type: "train", x: city.x, y: city.y, unit: kind }, true);
              this.openCity();
            },
          },
          `${spec.label} - ${cost} stars${why ? ` (${why})` : ""}`,
        ),
      );
    }
    body.append(trainRow);
    this.shell.showDialog("city", {
      title: "Your city",
      wide: true,
      body,
      actions: [{ label: "Close" }],
    });
  }

  private openLevelPicker(): void {
    const pageSize = 20;
    const maxUnlocked = Math.max(1, this.progress.unlocked);
    const pages = Math.max(5, Math.ceil(Math.max(maxUnlocked, 100) / pageSize));
    let page = clamp(Math.floor((this.levelIndex - 1) / pageSize), 0, pages - 1);
    const body = h("div");

    const render = (): void => {
      body.replaceChildren();
      body.append(
        h("p", {
          text:
            `${LEGACY_LEVEL_COUNT} handcrafted levels, then a deterministic endless generator from 101+. ` +
            `Unlocked: ${maxUnlocked}.`,
        }),
      );
      const pageRow = h("div", { class: "shell-overlay-actions" });
      for (let p = 0; p < pages; p += 1) {
        const a = p * pageSize + 1;
        const b = Math.min(100, a + pageSize - 1);
        const label = b >= 100 && p === pages - 1 ? `${a}+` : `${a}-${b}`;
        pageRow.append(
          h(
            "button",
            {
              class: `shell-button${p === page ? " primary" : ""}`,
              type: "button",
              onclick: () => {
                page = p;
                render();
              },
            },
            label,
          ),
        );
      }
      body.append(pageRow);

      const levelRow = h("div", { class: "shell-overlay-actions" });
      const start = page * pageSize + 1;
      const end = Math.min(100, start + pageSize - 1);
      for (let n = start; n <= end; n += 1) {
        levelRow.append(
          h(
            "button",
            {
              class: `shell-button${n === this.levelIndex ? " primary" : ""}`,
              type: "button",
              disabled: n > maxUnlocked,
              onclick: () => {
                this.levelIndex = n;
                render();
              },
            },
            String(n),
          ),
        );
      }
      if (maxUnlocked >= 101 && page === pages - 1) {
        const endlessLevel = Math.max(101, this.levelIndex >= 101 ? this.levelIndex : 101);
        levelRow.append(
          h(
            "button",
            {
              class: `shell-button${this.levelIndex >= 101 ? " primary" : ""}`,
              type: "button",
              onclick: () => {
                this.levelIndex = endlessLevel;
                render();
              },
            },
            `Endless ${endlessLevel}`,
          ),
        );
      }
      body.append(levelRow);

      body.append(
        h(
          "div",
          { class: "shell-overlay-actions" },
          h(
            "button",
            {
              class: "shell-button primary",
              type: "button",
              onclick: () => {
                this.shell.hideDialog("levels");
                this.startLevel(this.levelIndex);
              },
            },
            `Play level ${this.levelIndex}`,
          ),
          h(
            "button",
            {
              class: "shell-button",
              type: "button",
              onclick: () => {
                this.shell.hideDialog("levels");
                this.openHelp();
              },
            },
            "How to play",
          ),
        ),
      );
    };

    render();
    this.shell.hideDialog("result");
    this.shell.showDialog("levels", {
      title: "Poly Tribes - Campaign",
      wide: true,
      body,
      actions: [{ label: "Close" }],
    });
  }

  private helpBody(): HTMLElement {
    const section = (title: string, items: string[]): HTMLElement =>
      h("div", {}, h("h3", { text: title }), h("ul", {}, items.map((item) => h("li", { text: item }))));

    return h(
      "div",
      {},
      section("Goal", [
        "100 handcrafted campaign levels, then endless levels from 101+. Every level has an objective: capture the capital, control cities, survive, or eliminate the enemy.",
        "Capture the enemy capital (flag). You lose if your capital falls or the level's turn limit runs out.",
      ]),
      section("Turn flow", [
        "At the start of a turn your cities pay stars (city level = stars per turn).",
        "Select a unit, then tap a white dot to move or a red ring to attack.",
        "Units may move and then attack. Attacking ends that unit's action.",
        "Press End Turn when you are done.",
      ]),
      section("Map", [
        "Forest gives a x1.5 defence bonus. Mountains and water cannot be crossed.",
        "Fruit (+2 stars) and ruins (+5 stars) are picked up by stepping on them.",
        "Fog of war lifts around your units and cities; dark tiles are still unexplored.",
      ]),
      section("Stars & cities", [
        `Step on an empty village/city to capture it. Neutral villages have no guard.`,
        `Open City to train units (ready next turn) or, with Farming, build a Workshop (+1 city level, max ${MAX_LEVEL}).`,
        "Open Tech to unlock new units and the Workshop.",
      ]),
      section("Combat", [
        "Wounded units hit weaker.",
        "Survivors counter-attack when the attacker is in range - Archers (range 2) can strike without being hit back.",
      ]),
      section("Desktop controls", [
        "Click a tile to select or act \u00b7 Esc closes dialogs \u00b7 P pauses",
        "WASD / Arrows move the cursor \u00b7 Enter / Space acts",
        "N next unit \u00b7 E end turn \u00b7 T tech \u00b7 K city \u00b7 I hint \u00b7 M levels",
        "H help \u00b7 C cheats \u00b7 R restart \u00b7 +/\u2212 zoom",
      ]),
      section("Mobile controls", [
        "Tap a unit, then a highlighted tile or ring.",
        "Use the pad below the map: d-pad moves the cursor; NEXT, HINT, TECH, CITY, ZOOM and END match the keyboard shortcuts.",
        "ZOOM cycles the map scale; drag the map when zoomed in.",
      ]),
      section("HUD", [
        "LEVEL: campaign level (101+ is endless) \u00b7 TURN: turn number \u00b7 STARS: your treasury \u00b7 INCOME: stars per turn.",
        "CITIES / UNITS: what you own \u00b7 BEST: best score on this level \u00b7 STATUS: whose move, paused or result.",
      ]),
    );
  }

  private toggleHelp(): void {
    if (this.shell.isDialogOpen("help")) this.shell.hideDialog("help");
    else this.openHelp();
  }

  private toggleCheats(): void {
    if (this.shell.isDialogOpen("cheats")) this.shell.hideDialog("cheats");
    else this.openCheats();
  }

  /* ------------------------------------------------------------------ */
  /* HUD                                                                 */
  /* ------------------------------------------------------------------ */

  private updateHud(): void {
    const st = this.state;
    if (!st) return;
    this.shell.setChip("level", st.endless ? `${this.levelIndex}+` : String(this.levelIndex));
    this.shell.setChip("turn", String(st.turn));
    this.shell.setChip("stars", String(starsOf(st, 0)));
    this.shell.setChip("income", `+${incomeOf(st, 0)}`);
    this.shell.setChip("cities", String(myCityCount(st, 0)));
    this.shell.setChip("units", String(st.units.filter((u) => u.owner === 0).length));
    const best = bestFor(this.progress, this.levelIndex);
    this.shell.setChip("best", best === null ? "\u2013" : String(best));
    this.shell.setChip("status", this.statusText());
  }

  private statusText(): string {
    const st = this.state;
    if (st.phase === "over") return st.winner === 0 ? "Victory" : "Defeat";
    if (this.paused || this.shell.isPaused()) return "Paused";
    if (st.active === 0) return "Your move";
    return `${TRIBES[st.tribes[1]].label} is moving`;
  }

  private headerLine(): string {
    const level = levelFor(this.levelIndex);
    const limit = this.state.turnLimit > 0 ? ` \u00b7 Turn ${this.state.turn}/${this.state.turnLimit}` : "";
    return `L${level.id}${level.endless ? "+" : ""} ${level.name} \u00b7 ${objectiveShort(level.objective)}${limit}`;
  }

  private infoLine(): string {
    const st = this.state;
    const unit = this.selectedUnit();
    if (unit) {
      const spec = UNITS[unit.t];
      const status =
        unit.owner !== 0
          ? "enemy"
          : unit.attacked
            ? "done"
            : unit.moved
              ? "moved - can still attack"
              : this.myTurnNow()
                ? "ready"
                : "waiting for your turn";
      return `${spec.label} ${slotName(unit.owner)} \u00b7 HP ${unit.hp}/${spec.hp} \u00b7 ATK ${spec.atk} \u00b7 DEF ${spec.def} \u00b7 MOVE ${spec.move} \u00b7 RNG ${spec.range} \u00b7 ${status}`;
    }
    if (this.selected?.kind === "city") {
      const city = cityAt(st, this.selected.x, this.selected.y);
      if (city) {
        const owner = city.owner === -1 ? "neutral" : city.owner === 0 ? "yours" : "enemy";
        return `${city.name}${city.cap ? " \u2605" : ""} \u00b7 level ${city.level} \u00b7 ${owner} \u00b7 +${city.level} stars/turn`;
      }
    }
    return "Tap a unit or city \u00b7 H help \u00b7 E end turn \u00b7 N next unit \u00b7 I hint";
  }

  /* ------------------------------------------------------------------ */
  /* Rendering                                                           */
  /* ------------------------------------------------------------------ */

  private readonly handleResize = (): void => {
    this.layout();
    this.renderFrame();
  };

  private layout(): void {
    const { width, height } = this.scale;
    this.viewX = 8;
    this.viewY = HEADER_H;
    this.viewW = Math.max(120, width - 16);
    this.viewH = Math.max(
      80,
      height - PAD_RESERVE - HEADER_H - RES_H - INFO_H - GAP * 3,
    );
    const w = this.state.w;
    const hgt = this.state.h;
    this.baseCell = Math.max(8, Math.floor(Math.min(this.viewW / w, this.viewH / hgt)));
    this.cellSize = Math.max(8, Math.round(this.baseCell * (ZOOMS[this.zoomIdx] ?? 1)));
    this.boardW = w * this.cellSize;
    this.boardH = hgt * this.cellSize;
    this.clampPan();
    if (this.wallpaper) this.wallpaper.setSize(width, height);
    if (this.headerText) {
      this.headerText.setPosition(width / 2, 8);
      this.headerText.setWordWrapWidth(Math.max(120, width - 28));
    }
    if (this.toastText) {
      this.toastText.setPosition(width / 2, 40);
      this.toastText.setWordWrapWidth(Math.max(120, width - 28));
    }
    if (this.infoText) {
      this.infoText.setPosition(14, this.infoY() + 3);
      this.infoText.setWordWrapWidth(Math.max(120, width - 28));
    }
  }

  private resY(): number {
    return this.scale.height - PAD_RESERVE - INFO_H - GAP - RES_H;
  }

  private infoY(): number {
    return this.scale.height - PAD_RESERVE - INFO_H;
  }

  private resCellWidth(): number {
    return Math.floor((this.scale.width - 26) / 4);
  }

  private clampPan(): void {
    if (this.boardW <= this.viewW) {
      this.panX = Math.round(this.viewX + (this.viewW - this.boardW) / 2);
    } else {
      this.panX = Math.round(clamp(this.panX, this.viewX + this.viewW - this.boardW, this.viewX));
    }
    if (this.boardH <= this.viewH) {
      this.panY = Math.round(this.viewY + (this.viewH - this.boardH) / 2);
    } else {
      this.panY = Math.round(clamp(this.panY, this.viewY + this.viewH - this.boardH, this.viewY));
    }
  }

  private centerOn(x: number, y: number): void {
    if (this.boardW > this.viewW) {
      this.panX = this.viewX + this.viewW / 2 - (x + 0.5) * this.cellSize;
    }
    if (this.boardH > this.viewH) {
      this.panY = this.viewY + this.viewH / 2 - (y + 0.5) * this.cellSize;
    }
    this.clampPan();
  }

  private tileRect(x: number, y: number): { x: number; y: number; w: number; h: number } {
    return {
      x: this.panX + x * this.cellSize,
      y: this.panY + y * this.cellSize,
      w: this.cellSize,
      h: this.cellSize,
    };
  }

  private centerOf(x: number, y: number): Point {
    return {
      x: this.panX + (x + 0.5) * this.cellSize,
      y: this.panY + (y + 0.5) * this.cellSize,
    };
  }

  private tileAtPointer(px: number, py: number): Point | null {
    const x = Math.floor((px - this.panX) / this.cellSize);
    const y = Math.floor((py - this.panY) / this.cellSize);
    if (x < 0 || y < 0 || x >= this.state.w || y >= this.state.h) return null;
    return { x, y };
  }

  private renderFrame(): void {
    if (!this.tileLayer || !this.state) return;
    this.renderChrome();
    this.renderTiles();
    this.renderEntities();
    this.renderMarks();
    this.renderResources();
    this.setText(this.headerText, this.headerLine());
    this.setText(this.toastText, this.state.log[0] ?? "");
    this.setText(this.infoText, this.infoLine());
    this.dirty = false;
  }

  private setText(node: Phaser.GameObjects.Text, value: string): void {
    if (node.text !== value) node.setText(value);
  }

  /* ------------------------------- chrome ---------------------------------- */

  private renderChrome(): void {
    const g = this.chromeLayer;
    g.clear();
    const width = this.scale.width;

    // Header toolbar: raised silver slab with the level line and last event.
    bevelRect(g, 8, TOOLBAR_Y, width - 16, TOOLBAR_H, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    pixelRect(g, 10, TOOLBAR_Y + TOOLBAR_H - 4, width - 20, 2, TITLE);

    // Drafting table: raised silver frame around a sunken board well.
    hardShadow(g, this.viewX - 4, this.viewY - 4, this.viewW + 8, this.viewH + 8, 2, INK);
    bevelRect(g, this.viewX - 4, this.viewY - 4, this.viewW + 8, this.viewH + 8, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    wellRect(g, this.viewX, this.viewY, this.viewW, this.viewH, TABLE, {
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    this.drawTableMarks(g);

    // Raised resource toolbar: four sunken readout cells.
    const resY = this.resY();
    bevelRect(g, 8, resY, width - 16, RES_H, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    const cellW = this.resCellWidth();
    for (let i = 0; i < 4; i += 1) {
      const x = 10 + i * (cellW + 2);
      wellRect(g, x, resY + 2, cellW, RES_H - 4, PAPER, { thickness: 1 });
      pixelRect(g, x + 3, resY + 7, 8, 8, [VGA.yellow, VGA.lime, VGA.blue, VGA.navy][i] ?? VGA.gray);
    }

    // Sunken info panel for the selected unit/city or the control legend.
    wellRect(g, 8, this.infoY(), width - 16, INFO_H, PAPER, {
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
  }

  /** Registration crosses and ruler ticks on the empty drafting table. */
  private drawTableMarks(g: Phaser.GameObjects.Graphics): void {
    const inset = 10;
    const mark = 5;
    for (const [mx, my] of [
      [this.viewX + inset, this.viewY + inset],
      [this.viewX + this.viewW - inset, this.viewY + inset],
      [this.viewX + inset, this.viewY + this.viewH - inset],
      [this.viewX + this.viewW - inset, this.viewY + this.viewH - inset],
    ] as const) {
      pixelLine(g, mx - mark, my, mx + mark, my, TABLE_LIGHT, 1);
      pixelLine(g, mx, my - mark, mx, my + mark, TABLE_LIGHT, 1);
    }
    for (let tick = 0; tick < this.viewW; tick += 16) {
      pixelRect(g, this.viewX + tick + 4, this.viewY + 4, 1, tick % 64 === 0 ? 5 : 2, TABLE_LIGHT);
    }
  }

  private renderResources(): void {
    const st = this.state;
    const values = [
      `STARS ${starsOf(st, 0)}`,
      `INCOME +${incomeOf(st, 0)}`,
      `CITIES ${myCityCount(st, 0)}`,
      `UNITS ${st.units.filter((u) => u.owner === 0).length}`,
    ];
    const cellW = this.resCellWidth();
    this.resTexts.forEach((node, i) => {
      node.setPosition(10 + i * (cellW + 2) + 14, this.resY() + 4);
      this.setText(node, values[i] ?? "");
    });
  }

  /* -------------------------------- tiles ---------------------------------- */

  private renderTiles(): void {
    const g = this.tileLayer;
    g.clear();
    for (let y = 0; y < this.state.h; y += 1) {
      for (let x = 0; x < this.state.w; x += 1) this.drawTile(g, x, y);
    }
  }

  private drawTile(g: Phaser.GameObjects.Graphics, x: number, y: number): void {
    const rect = this.tileRect(x, y);
    const px = Math.round(rect.x);
    const py = Math.round(rect.y);
    const s = Math.round(rect.w);
    if (s <= 2) return;

    if (!isExplored(this.state, 0, x, y)) {
      wellRect(g, px + 1, py + 1, s - 2, s - 2, FOG_FILL, {
        light: FOG_EDGE,
        dark: FOG_STEP,
        thickness: 1,
      });
      ditherFill(g, px + 2, py + 2, s - 4, s - 4, FOG_FILL, FOG_STEP, DITHER.check25, 4);
      return;
    }

    const ch = tileAt(this.state, x, y);
    const spec = TERRAIN_WELL[ch] ?? TERRAIN_PLAIN;
    wellRect(g, px + 1, py + 1, s - 2, s - 2, spec.fill, {
      light: spec.light,
      dark: spec.dark,
      thickness: 1,
    });
    this.drawTerrain(g, ch, px, py, s);
    this.drawFogEdges(g, x, y, px, py, s);
  }

  private drawTerrain(
    g: Phaser.GameObjects.Graphics,
    ch: string,
    px: number,
    py: number,
    s: number,
  ): void {
    const cx = px + s / 2;
    const cy = py + s / 2;
    if (ch === "f") {
      stampSprite(g, TREE_ART, TREE_PALETTE, cx, cy + 1, this.stampScale(s, 7, 3));
    } else if (ch === "m") {
      ditherFill(
        g,
        Math.round(cx - s * 0.3),
        Math.round(cy + s * 0.2),
        Math.round(s * 0.6),
        Math.max(2, Math.round(s * 0.1)),
        VGA.gray,
        MIX.inkMuted,
        DITHER.check50,
        2,
      );
      stampSprite(g, MOUNTAIN_ART, MOUNTAIN_PALETTE, cx, cy, this.stampScale(s, 9, 3));
    } else if (ch === "w") {
      ditherPolygon(
        g,
        [
          [px + 2, py + Math.round(s * 0.62)],
          [px + s - 2, py + Math.round(s * 0.62)],
          [px + s - 2, py + s - 2],
          [px + 2, py + s - 2],
        ],
        MIX.deepNavy,
        { rowStep: 3, period: 4, duty: 2 },
      );
      const waveW = Math.max(3, Math.round(s * 0.16));
      for (let i = -1; i <= 1; i += 1) {
        const wy = Math.round(cy + i * Math.max(3, s * 0.14));
        const off = i % 2 === 0 ? 0 : Math.round(s * 0.08);
        pixelRect(g, Math.round(cx - s * 0.28 + off), wy, waveW, 1, VGA.cyan);
        pixelRect(g, Math.round(cx - s * 0.02 + off), wy, waveW, 1, VGA.cyan);
        pixelRect(g, Math.round(cx + s * 0.24 + off), wy, waveW, 1, VGA.cyan);
      }
    } else if (ch === "F") {
      stampSprite(g, FRUIT_ART, FRUIT_PALETTE, cx, cy, this.stampScale(s, 7, 3));
    } else if (ch === "R") {
      stampSprite(g, RUINS_ART, RUINS_PALETTE, cx, cy, this.stampScale(s, 7, 3));
    }
  }

  /** Unexplored neighbours bleed a dithered shadow step onto explored tiles. */
  private drawFogEdges(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    px: number,
    py: number,
    s: number,
  ): void {
    const depth = Math.max(3, Math.round(s * 0.14));
    const options = { rowStep: 2, period: 4, duty: 2 } as const;
    if (!isExplored(this.state, 0, x, y - 1)) {
      ditherPolygon(g, [[px + 1, py + 1], [px + s - 1, py + 1], [px + s - 1, py + depth], [px + 1, py + depth]], FOG_EDGE, options);
    }
    if (!isExplored(this.state, 0, x, y + 1)) {
      ditherPolygon(g, [[px + 1, py + s - depth], [px + s - 1, py + s - depth], [px + s - 1, py + s - 1], [px + 1, py + s - 1]], FOG_EDGE, options);
    }
    if (!isExplored(this.state, 0, x - 1, y)) {
      ditherPolygon(g, [[px + 1, py + 1], [px + depth, py + 1], [px + depth, py + s - 1], [px + 1, py + s - 1]], FOG_EDGE, options);
    }
    if (!isExplored(this.state, 0, x + 1, y)) {
      ditherPolygon(g, [[px + s - depth, py + 1], [px + s - 1, py + 1], [px + s - 1, py + s - 1], [px + s - depth, py + s - 1]], FOG_EDGE, options);
    }
  }

  private stampScale(size: number, artWidth: number, cap: number): number {
    return Math.max(1, Math.min(cap, Math.floor((size * 0.55) / artWidth)));
  }

  /* ------------------------------- entities -------------------------------- */

  private renderEntities(): void {
    const g = this.entityLayer;
    g.clear();
    for (const city of this.state.cities) {
      if (!isExplored(this.state, 0, city.x, city.y)) continue;
      const c = this.centerOf(city.x, city.y);
      this.drawCity(g, city, c.x, c.y, this.cellSize);
    }
    for (const unit of this.state.units) {
      if (!isExplored(this.state, 0, unit.x, unit.y)) continue;
      const c = this.centerOf(unit.x, unit.y);
      this.drawUnit(g, unit, c.x, c.y, this.cellSize);
    }
  }

  private drawCity(
    g: Phaser.GameObjects.Graphics,
    city: City,
    cx: number,
    cy: number,
    size: number,
  ): void {
    const roof = this.ownerColor(city.owner);
    if (size < 16) {
      pixelRect(g, Math.round(cx - 3), Math.round(cy - 3), 7, 7, roof);
      return;
    }
    const scale = Math.max(1, Math.min(3, Math.floor((size * 0.7) / CITY_W)));
    pixelEllipse(
      g,
      cx,
      cy + (CITY_H * scale) / 2,
      Math.round(size * 0.22),
      Math.max(1, Math.round(size * 0.05)),
      MIX.deepOlive,
    );
    stampSprite(g, CITY_ART, { R: roof, W: PAPER, D: MIX.deepGray }, cx, cy, scale);
    if (city.cap) {
      const top = Math.round(cy - (CITY_H * scale) / 2 - 1);
      const poleX = Math.round(cx + 3 * scale);
      pixelRect(g, poleX, top - 8, 1, 8, INK);
      fillPolygon(
        g,
        [
          [poleX + 1, top - 8],
          [poleX + 7, top - 6],
          [poleX + 1, top - 4],
        ],
        roof,
      );
    }
    for (let i = 0; i < city.level; i += 1) {
      pixelRect(
        g,
        Math.round(cx - city.level * 2 + i * 4),
        Math.round(cy + (CITY_H * scale) / 2 + 2),
        3,
        3,
        roof,
      );
    }
  }

  private drawUnit(
    g: Phaser.GameObjects.Graphics,
    unit: Unit,
    cx: number,
    cy: number,
    size: number,
  ): void {
    const owner = unit.owner;
    const spent = owner === 0 && unit.attacked;
    const color =
      owner === 0 ? (spent ? PLAYER_SPENT : PLAYER_COLOR) : spent ? RIVAL_SPENT : RIVAL_COLOR;
    if (size < 16) {
      pixelRect(g, Math.round(cx - 2), Math.round(cy - 2), 5, 5, color);
      return;
    }
    const r = Math.max(5, Math.round(size * 0.28));

    if (owner === 0) {
      // Player: square plate.
      pixelRect(g, Math.round(cx - r - 1), Math.round(cy - r - 1), r * 2 + 3, r * 2 + 3, INK);
      pixelRect(g, Math.round(cx - r), Math.round(cy - r), r * 2 + 1, r * 2 + 1, color);
    } else {
      // Rival: stepped round plate, so factions differ by shape as well as colour.
      pixelEllipse(g, cx, cy, r + 1, r + 1, INK);
      pixelEllipse(g, cx, cy, r, r, color);
    }

    const glyph = UNIT_GLYPH[unit.t];
    const scale = Math.max(1, Math.min(3, Math.floor((size * 0.5) / 8)));
    stampSprite(g, glyph, { "#": INK }, cx + 1, cy + 1, scale);
    stampSprite(g, glyph, { "#": VGA.white }, cx, cy, scale);

    if (spent) {
      pixelLine(g, cx - r, cy - r, cx + r, cy + r, INK, 1);
      pixelLine(g, cx - r, cy + r, cx + r, cy - r, INK, 1);
    }

    const maxHp = UNITS[unit.t].hp;
    if (unit.hp < maxHp) {
      const frac = clamp(unit.hp / maxHp, 0, 1);
      const barW = Math.max(10, Math.round(size * 0.62));
      const barH = 3;
      const bx = Math.round(cx - barW / 2);
      const by = Math.round(cy - r - 7);
      pixelRect(g, bx - 1, by - 1, barW + 2, barH + 2, INK);
      const tone = frac > 0.5 ? VGA.lime : frac > 0.25 ? VGA.yellow : VGA.red;
      const segments = Math.round((barW * frac) / 3);
      for (let i = 0; i < segments; i += 1) {
        pixelRect(g, bx + i * 3, by, 2, barH, tone);
      }
    }
  }

  /* --------------------------------- marks --------------------------------- */

  private renderMarks(): void {
    const g = this.markLayer;
    g.clear();
    const su = this.selectedUnit();
    if (su && su.owner === 0) {
      const rect = this.tileRect(su.x, su.y);
      this.frame(g, rect.x + 2, rect.y + 2, rect.w - 4, rect.h - 4, SELECT_COLOR, 2);
      if (this.myTurnNow() && !su.attacked) {
        if (!su.moved) {
          for (const p of reachableTiles(this.state, su)) {
            const c = this.centerOf(p.x, p.y);
            const dot = Math.max(2, Math.round(this.cellSize * 0.08));
            pixelEllipse(g, c.x, c.y, dot, dot, INK);
            pixelEllipse(g, c.x, c.y, Math.max(1, dot - 1), Math.max(1, dot - 1), MOVE_COLOR);
          }
        }
        for (const target of this.state.units) {
          if (target.owner === su.owner) continue;
          if (!isExplored(this.state, 0, target.x, target.y)) continue;
          if (dist(su.x, su.y, target.x, target.y) > UNITS[su.t].range) continue;
          const c = this.centerOf(target.x, target.y);
          pixelEllipseOutline(
            g,
            c.x,
            c.y,
            Math.round(this.cellSize * 0.38),
            Math.round(this.cellSize * 0.38),
            ATTACK_COLOR,
            2,
          );
        }
      }
    }
    if (this.selected?.kind === "city") {
      const rect = this.tileRect(this.selected.x, this.selected.y);
      this.frame(g, rect.x + 2, rect.y + 2, rect.w - 4, rect.h - 4, SELECT_COLOR, 2);
    }
    if (this.hint) {
      const c = this.centerOf(this.hint.x, this.hint.y);
      const radius = Math.round(this.cellSize * 0.36);
      pixelEllipseOutline(g, c.x, c.y, radius + 1, radius + 1, INK, 4);
      pixelEllipseOutline(g, c.x, c.y, radius, radius, HINT_COLOR, 2);
    }
    if (this.showCursor) {
      const rect = this.tileRect(this.cursor.x, this.cursor.y);
      this.frame(g, rect.x + 2, rect.y + 2, rect.w - 4, rect.h - 4, HINT_COLOR, 2);
      const tick = 4;
      for (const [tx, ty] of [
        [rect.x + 2, rect.y + 2],
        [rect.x + rect.w - 2 - tick, rect.y + 2],
        [rect.x + 2, rect.y + rect.h - 2 - tick],
        [rect.x + rect.w - 2 - tick, rect.y + rect.h - 2 - tick],
      ] as const) {
        pixelRect(g, tx, ty, tick, 2, INK);
        pixelRect(g, tx, ty, 2, tick, INK);
      }
    }
  }

  private frame(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    width: number,
    height: number,
    color: number,
    thickness = 2,
  ): void {
    const px = Math.round(x);
    const py = Math.round(y);
    const w = Math.round(width);
    const ht = Math.round(height);
    pixelRect(g, px, py, w, thickness, color);
    pixelRect(g, px, py + ht - thickness, w, thickness, color);
    pixelRect(g, px, py, thickness, ht, color);
    pixelRect(g, px + w - thickness, py, thickness, ht, color);
  }

  /* ------------------------------------------------------------------ */
  /* Input                                                               */
  /* ------------------------------------------------------------------ */

  private readonly handlePointerDown = (pointer: Phaser.Input.Pointer): void => {
    this.dragStart = { px: pointer.x, py: pointer.y, panX: this.panX, panY: this.panY };
    this.dragged = false;
  };

  private readonly handlePointerMove = (pointer: Phaser.Input.Pointer): void => {
    if (!this.dragStart || !pointer.isDown) return;
    const dx = pointer.x - this.dragStart.px;
    const dy = pointer.y - this.dragStart.py;
    if (!this.dragged && Math.abs(dx) + Math.abs(dy) > 8) this.dragged = true;
    if (!this.dragged) return;
    this.panX = this.dragStart.panX + dx;
    this.panY = this.dragStart.panY + dy;
    this.clampPan();
    this.renderFrame();
  };

  private readonly handlePointerUp = (pointer: Phaser.Input.Pointer): void => {
    const wasDrag = this.dragged;
    this.dragStart = null;
    this.dragged = false;
    if (wasDrag || this.frozen()) return;
    const tile = this.tileAtPointer(pointer.x, pointer.y);
    if (!tile) {
      this.selected = null;
      this.renderFrame();
      return;
    }
    this.tileClicked(tile.x, tile.y);
  };

  private handlePad(control: string): void {
    if (this.frozen()) return;
    switch (control) {
      case "up":
      case "down":
      case "left":
      case "right":
        this.moveCursor(
          control === "left" ? -1 : control === "right" ? 1 : 0,
          control === "up" ? -1 : control === "down" ? 1 : 0,
        );
        break;
      case "next":
        this.cycleUnit();
        break;
      case "hint":
        this.useHint();
        break;
      case "tech":
        this.openTech();
        break;
      case "city":
        this.openCity();
        break;
      case "end":
        if (this.myTurnNow()) this.act({ type: "end" });
        break;
      case "zoom":
        this.cycleZoom();
        break;
      default:
        break;
    }
  }

  private cycleZoom(direction = 1): void {
    const count = ZOOMS.length;
    this.zoomIdx = (this.zoomIdx + direction + count) % count;
    this.layout();
    const focus = this.selectedUnit();
    if (focus) this.centerOn(focus.x, focus.y);
    else this.centerOn(this.cursor.x, this.cursor.y);
    this.renderFrame();
  }

  private bindKeyboard(): void {
    const keyboard = this.input.keyboard;
    if (!keyboard) return;
    keyboard.on("keydown", (event?: KeyboardEvent) => {
      if (!event || this.typing(event)) return;
      const lower = event.key.toLowerCase();
      if (lower === "h" || event.key === "?") {
        if (!event.repeat) this.toggleHelp();
        return;
      }
      if (lower === "c") {
        if (!event.repeat) this.toggleCheats();
        return;
      }
      if (lower === "r") {
        if (!event.repeat && (!this.shell.isDialogOpen() || this.shell.isDialogOpen("result"))) {
          this.restartLevel();
        }
        return;
      }
      if (this.frozen()) return;
      if (lower === "w" || event.key === "ArrowUp") this.moveCursor(0, -1);
      else if (lower === "s" || event.key === "ArrowDown") this.moveCursor(0, 1);
      else if (lower === "a" || event.key === "ArrowLeft") this.moveCursor(-1, 0);
      else if (lower === "d" || event.key === "ArrowRight") this.moveCursor(1, 0);
      else if (event.key === "Enter" || event.key === " ") this.actOnCursor();
      else if (lower === "n") this.cycleUnit();
      else if (lower === "e") {
        if (this.myTurnNow()) this.act({ type: "end" });
      } else if (lower === "i") this.useHint();
      else if (lower === "t") this.openTech();
      else if (lower === "k") this.openCity();
      else if (lower === "m") this.openLevelPicker();
      else if (event.key === "+" || event.key === "=") this.cycleZoom(1);
      else if (event.key === "-") this.cycleZoom(-1);
    });
  }

  private typing(event?: KeyboardEvent): boolean {
    const target = event?.target;
    return (
      target instanceof HTMLInputElement ||
      target instanceof HTMLTextAreaElement ||
      target instanceof HTMLSelectElement
    );
  }

  /* ------------------------------------------------------------------ */
  /* State helpers                                                       */
  /* ------------------------------------------------------------------ */

  private myTurnNow(): boolean {
    return this.state.phase === "playing" && this.state.active === 0;
  }

  private selectedUnit(): Unit | null {
    if (!this.selected || this.selected.kind !== "unit") return null;
    const unit = unitById(this.state, this.selected.id);
    return unit && unit.hp > 0 ? unit : null;
  }

  private ownerColor(owner: number): number {
    if (owner === 0) return PLAYER_COLOR;
    if (owner === 1) return RIVAL_COLOR;
    return NEUTRAL_COLOR;
  }

  private frozen(): boolean {
    return this.paused || this.shell.isPaused() || this.shell.isDialogOpen();
  }

  /* ------------------------------------------------------------------ */
  /* Cleanup                                                             */
  /* ------------------------------------------------------------------ */

  private readonly shutdown = (): void => {
    this.padUnsubscribe?.();
    this.padUnsubscribe = null;
    this.input.keyboard?.removeAllListeners();
    this.scale.off("resize", this.handleResize);
    this.input.off("pointerdown", this.handlePointerDown);
    this.input.off("pointermove", this.handlePointerMove);
    this.input.off("pointerup", this.handlePointerUp);
    this.input.off("pointerupoutside", this.handlePointerUp);
    this.resTexts = [];
  };
}
