/**
 * Hexa Polis - Phaser hex-map view and input. All rules live in `logic.ts`,
 * campaign data in `levels.ts` and progress in `session.ts`. The shared
 * GameShell owns the HUD chips, the touch pad and the help/cheats/result
 * dialogs, so this file only draws the board and translates input into
 * actions.
 *
 * Visuals follow the shared pixel kit: a teal desktop with a drafting-table
 * board well, pointy-top hexes as sunken wells, terrain in discrete VGA steps
 * (fog is a solid dark step, never a tinted overlay), stamped cities and
 * units, a raised resource toolbar and a sunken info panel. Cartridge colours
 * come from `cartridge("hexa-polis")`.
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
import { cheatAction, cheatSection, cheatToggle } from "../../shell/CheatMenu";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import {
  BUILDINGS,
  BUILDING_KINDS,
  CAP_INCOME,
  CITY_INCOME,
  FACTIONS,
  FACTION_IDS,
  HEAL,
  MAP_R,
  NEUTRAL,
  UNITS,
  UNIT_KINDS,
  WALL_MUL,
  applyAction,
  atkOf,
  botTurn,
  byId,
  checkEnd,
  cityAt,
  citiesOf,
  freeSpotNear,
  hexDist,
  hintMove,
  incomeOf,
  key,
  moveOf,
  mulberry32,
  myTurn,
  newGame,
  parseKey,
  passTurn,
  playerAt,
  scoreOf,
  terrainMul,
  unitAt,
  unitReach,
  unitsOf,
  updateExplored,
  visibleNow,
} from "./logic";
import type {
  City,
  FactionId,
  HexOwner,
  HexaAction,
  HexaState,
  Terrain,
  Unit,
  UnitKind,
  UnitOwner,
} from "./logic";
import { LEGACY_LEVEL_COUNT, levelFor } from "./levels";
import { bestFor, loadProgress, recordLoss, recordWin, rememberLevel } from "./session";
import type { CampaignProgress } from "./session";

const SQ3 = Math.sqrt(3);
/** Bottom strip kept clear for the shared touch pad. */
const PAD_RESERVE = 96;
/** Seconds the bot waits between turns. */
const BOT_DELAY = 0.7;
/** Bot RNG salt from the original scene, kept as a plain decimal number. */
const BOT_SALT = 1374496523;

/* Board chrome metrics: header toolbar, board well, resource strip, info. */
const HEADER_H = 64;
const TOOLBAR_Y = 4;
const TOOLBAR_H = 52;
const RES_H = 22;
/** Tall enough for three wrapped 12px info lines on a 360px phone. */
const INFO_H = 50;
const GAP = 4;

const C = cartridge("hexa-polis");

/* Hex city-state table: teal desktop, silver machine, VGA terrain. */
const DESKTOP = C.field;
const DESKTOP_DEEP = C.fieldDeep;
const TABLE = C.surfaceDeep;
const TABLE_LIGHT = C.surface;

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
const CAPTURE_COLOR = C.reward;
const MOVE_COLOR = VGA.white;

const FACTION_COLOR: Record<FactionId, number> = {
  imperia: VGA.blue,
  crimson: VGA.red,
  sylvari: VGA.lime,
  nomad: VGA.yellow,
};
const NEUTRAL_COLOR = VGA.silver;
const UNCLAIMED_COLOR = VGA.gray;

const FOG_FILL = MIX.deepGray;
const FOG_STEP = VGA.black;
const FOG_EDGE = MIX.inkMuted;

interface TerrainSpec {
  fill: number;
  light: number;
  dark: number;
}

const TERRAIN_WELL: Record<Terrain, TerrainSpec> = {
  g: { fill: VGA.green, light: VGA.lime, dark: MIX.deepGreen },
  f: { fill: MIX.deepGreen, light: VGA.green, dark: VGA.black },
  h: { fill: MIX.brown, light: MIX.brownLight, dark: MIX.deepOlive },
  w: { fill: VGA.blue, light: VGA.cyan, dark: MIX.deepNavy },
  m: { fill: VGA.gray, light: VGA.silver, dark: MIX.inkMuted },
  c: { fill: VGA.olive, light: VGA.yellow, dark: MIX.deepOlive },
};

/* Stamped character-grid art: terrain markers, city keep, unit kinds. */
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

const HILL_ART = [
  "...LL...",
  "..LLLL..",
  ".LLLLLL.",
  "DDDDDDDD",
] as const;
const HILL_PALETTE = { L: MIX.brownLight, D: MIX.brown };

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
const CITY_H = 9;

const WARRIOR_ART = [
  "...#...",
  "...#...",
  "...#...",
  "...#...",
  ".#####.",
  "...#...",
  "...#...",
] as const;
const ARCHER_ART = [
  "##.....",
  ".##....",
  "...##..",
  ".....##",
  "...##..",
  ".##....",
  "##.....",
] as const;
const RIDER_ART = [
  "......#",
  ".....##",
  "....##.",
  "...##..",
  "..##...",
  ".##....",
  "##.....",
] as const;
const UNIT_ART: Record<UnitKind, readonly string[]> = {
  warrior: WARRIOR_ART,
  archer: ARCHER_ART,
  rider: RIDER_ART,
};

interface HexPoint {
  x: number;
  y: number;
}

export class HexaPolisScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly progress: CampaignProgress;

  private state: HexaState;
  private levelIndex: number;
  private selected: { type: "unit"; id: number } | { type: "city"; key: string } | null = null;
  private cursorKey: string | null = null;
  private hint: { q: number; r: number; attackId: number | null } | null = null;
  private paused = false;
  private resultShown = false;
  private botClock = 0;
  private botRng: () => number;
  private hudClock = 0;
  private dirty = true;

  private wallpaper: Phaser.GameObjects.TileSprite | null = null;
  private chromeLayer!: Phaser.GameObjects.Graphics;
  private hexLayer!: Phaser.GameObjects.Graphics;
  private cityLayer!: Phaser.GameObjects.Graphics;
  private unitLayer!: Phaser.GameObjects.Graphics;
  private markLayer!: Phaser.GameObjects.Graphics;
  private cursorLayer!: Phaser.GameObjects.Graphics;
  private resTexts: Phaser.GameObjects.Text[] = [];
  private infoText!: Phaser.GameObjects.Text;
  private toastText!: Phaser.GameObjects.Text;
  private headerText!: Phaser.GameObjects.Text;
  private padUnsubscribe: (() => void) | null = null;

  private hexSize = 24;
  private offsetX = 0;
  private offsetY = 0;
  private viewX = 8;
  private viewY = HEADER_H;
  private viewW = 0;
  private viewH = 0;

  constructor(shell: GameShell) {
    super("hexa-polis");
    this.shell = shell;
    this.progress = loadProgress();
    this.levelIndex = Math.min(this.progress.unlocked, Math.max(1, this.progress.last || 1));
    this.state = this.buildLevel(this.levelIndex, null);
    this.botRng = this.makeBotRng();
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
        patternTexture(this, "hexa-polis-desktop", DESKTOP, DESKTOP_DEEP, DITHER.check50, 4),
      )
      .setOrigin(0, 0)
      .setDepth(-10);

    this.chromeLayer = this.add.graphics();
    this.hexLayer = this.add.graphics();
    this.cityLayer = this.add.graphics();
    this.unitLayer = this.add.graphics();
    this.markLayer = this.add.graphics();
    this.cursorLayer = this.add.graphics();

    this.headerText = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(INK), { bold: true }))
      .setOrigin(0.5, 0);
    this.toastText = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(MUTED)))
      .setOrigin(0.5, 0);
    this.infoText = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(INK)))
      .setOrigin(0, 0);
    this.resTexts = Array.from({ length: 4 }, () =>
      this.add.text(0, 0, "", pixelTextStyle(12, hex(INK), { bold: true })).setOrigin(0, 0),
    );

    this.input.on("pointerdown", this.handlePointer);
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
    const fresh = this.progress.wins === 0 && this.progress.losses === 0;
    if (fresh) this.openFactionDialog(true);
  }

  update(_time: number, delta: number): void {
    const st = this.state;
    if (!st) return;
    const dt = Math.min(0.1, delta / 1000);
    if (!this.frozen() && st.phase === "play" && playerAt(st, st.current).bot) {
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
    this.startLevel(this.levelIndex, null);
  }

  nextLevel(): void {
    this.startLevel(this.levelIndex + 1, null);
  }

  previousLevel(): void {
    this.startLevel(Math.max(1, this.levelIndex - 1), null);
  }

  openHelp(): void {
    this.shell.hideDialog("cheats");
    this.shell.showDialog("help", {
      title: "How to play - Hexa Polis",
      wide: true,
      body: this.helpBody(),
      actions: [{ label: "Got it", variant: "primary" }],
    });
  }

  openCheats(): void {
    if (this.state.phase !== "play") return;
    this.shell.hideDialog("help");
    this.shell.showCheats(() => ({
      note: "Using cheats marks the run: a cheated victory does not unlock the next level or save a best score.",
      sections: [
        cheatSection("cheats", `Cheats - Level ${this.levelIndex}`, [
          cheatAction("gold", "+250 Gold", () => this.cheat("gold")),
          cheatAction("heal", "Heal all units", () => this.cheat("heal")),
          cheatAction("reveal", "Reveal map", () => this.cheat("reveal")),
          cheatAction("weaken", "Halve enemy HP", () => this.cheat("weaken")),
          cheatToggle("god", "God mode", this.state.god[this.mySlot()] ?? false, () =>
            this.cheat("god"),
          ),
          cheatAction("hint", "Hint", () => {
            this.shell.hideDialog("cheats");
            this.useHint();
          }),
        ]),
        cheatSection("navigation", "Navigation", [
          cheatAction("prev", "Previous level", () => this.startLevel(this.levelIndex - 1, null)),
          cheatAction("next", "Next level", () => this.startLevel(this.levelIndex + 1, null)),
          cheatAction("pick", "Pick level...", () => this.openLevelPicker()),
          cheatAction("faction", "Change faction...", () => this.openFactionDialog(false)),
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

  private buildLevel(index: number, faction: FactionId | null): HexaState {
    return newGame(levelFor(index), { playerFaction: faction });
  }

  private makeBotRng(): () => number {
    return mulberry32((this.state.seed ^ BOT_SALT) >>> 0);
  }

  private startLevel(index: number, faction: FactionId | null): void {
    this.levelIndex = Math.max(1, Math.floor(index) || 1);
    this.state = this.buildLevel(this.levelIndex, faction);
    this.selected = null;
    this.cursorKey = null;
    this.hint = null;
    this.resultShown = false;
    this.botClock = 0;
    this.botRng = this.makeBotRng();
    this.state.msg = `${FACTIONS[playerAt(this.state, this.state.firstSlot).faction].name} moves first.`;
    rememberLevel(this.progress, this.levelIndex);
    for (const name of ["result", "city", "levels", "faction", "help", "cheats"]) {
      this.shell.hideDialog(name);
    }
    this.updateHud();
    this.renderFrame();
  }

  private showResult(): void {
    const st = this.state;
    if (this.resultShown || st.phase !== "over") return;
    this.resultShown = true;
    const me = this.mySlot();
    const won = st.winner === me;
    if (won && !st.cheated) {
      recordWin(this.progress, this.levelIndex, scoreOf(st, me));
    } else if (!won) {
      recordLoss(this.progress, this.levelIndex);
    }
    const best = bestFor(this.progress, this.levelIndex);
    const body = h("div", {});
    body.append(h("p", { text: st.reason || (won ? "You won the war." : "Your capital has fallen.") }));
    body.append(
      h("p", {
        text:
          `Turns: ${st.turn}${st.targetTurns ? ` / Par ${st.targetTurns}` : ""} · ` +
          `Cities: ${citiesOf(st, me).length} · Units: ${unitsOf(st, me).length} · Gold: ${playerAt(st, me).gold}`,
      }),
    );
    if (st.cheated) {
      body.append(h("p", { text: "Cheats were used - progress and best score were not saved." }));
    } else if (won && best !== null) {
      body.append(h("p", { text: `Best score: ${best}` }));
    }
    const actions: DialogAction[] = [{ label: "Retry", onClick: () => this.restartLevel() }];
    if (won && !st.cheated) {
      actions.push({
        label: this.levelIndex >= LEGACY_LEVEL_COUNT ? "Next endless" : "Next level",
        variant: "primary",
        onClick: () => this.nextLevel(),
      });
    }
    for (const name of ["city", "cheats", "help", "levels", "faction"]) this.shell.hideDialog(name);
    this.shell.showDialog("result", {
      title: won ? "Victory" : "Defeat",
      body,
      actions,
    });
    this.updateHud();
  }

  /* ------------------------------------------------------------------ */
  /* Actions                                                             */
  /* ------------------------------------------------------------------ */

  private doAction(action: HexaAction): void {
    if (this.frozen()) return;
    this.hint = null;
    const applied = applyAction(this.state, this.mySlot(), action);
    if (!applied) {
      this.renderFrame();
      return;
    }
    updateExplored(this.state);
    if (action.type === "end") {
      this.selected = null;
      this.cursorKey = null;
    }
    if (this.state.phase === "over") this.showResult();
    this.updateHud();
    this.renderFrame();
  }

  private cheat(kind: "gold" | "heal" | "reveal" | "weaken" | "god"): void {
    if (this.state.phase !== "play") return;
    applyAction(this.state, this.mySlot(), { type: "cheat", kind });
    updateExplored(this.state);
    this.updateHud();
    this.renderFrame();
  }

  private runBotTurn(): void {
    const st = this.state;
    const slot = st.current;
    if (st.phase !== "play" || !playerAt(st, slot).bot) return;
    st.msg = botTurn(st, slot, this.botRng);
    checkEnd(st);
    if (!this.isOver()) {
      passTurn(st);
      updateExplored(st);
      checkEnd(st);
    }
    if (this.isOver()) this.showResult();
    this.updateHud();
    this.renderFrame();
  }

  private isOver(): boolean {
    return this.state.phase === "over";
  }

  private useHint(): void {
    if (!this.myTurnNow()) return;
    const move = hintMove(this.state, this.mySlot());
    if (!move) {
      this.state.msg = "No unit is ready for a hint.";
      this.renderFrame();
      return;
    }
    this.selected = { type: "unit", id: move.unitId };
    this.cursorKey = key(move.q, move.r);
    this.hint = { q: move.q, r: move.r, attackId: move.attackId ?? null };
    this.state.msg = move.attackId
      ? "Hint: attack this enemy."
      : "Hint: move here toward the enemy capital.";
    this.renderFrame();
  }

  private cycleUnit(): void {
    const list = unitsOf(this.state, this.mySlot());
    if (list.length === 0) return;
    let index = -1;
    const current = this.selectedUnit();
    if (current) index = list.findIndex((u) => u.id === current.id);
    const unit = list[(index + 1) % list.length];
    if (!unit) return;
    this.selected = { type: "unit", id: unit.id };
    this.cursorKey = key(unit.q, unit.r);
    this.hint = null;
    this.renderFrame();
  }

  private moveCursor(dir: "up" | "down" | "left" | "right"): void {
    let dq = 0;
    let dr = 0;
    if (dir === "up") dr = -1;
    else if (dir === "down") dr = 1;
    else if (dir === "left") dq = -1;
    else dq = 1;
    let base = this.cursorKey && this.state.hexes[this.cursorKey] ? this.cursorKey : null;
    if (!base) {
      const capital = this.myCapital();
      base = capital ? capital.key : (Object.keys(this.state.hexes)[0] ?? null);
    }
    if (!base) return;
    const [pq, pr] = parseKey(base);
    const tq = pq + dq;
    const tr = pr + dr;
    if (this.state.hexes[key(tq, tr)]) {
      this.cursorKey = key(tq, tr);
    } else {
      let best: string | null = null;
      let bestDist = Infinity;
      for (const k of Object.keys(this.state.hexes)) {
        const cell = this.state.hexes[k];
        if (!cell) continue;
        const d = hexDist([cell.q, cell.r], [tq, tr]);
        if (d < bestDist) {
          bestDist = d;
          best = k;
        }
      }
      if (best) this.cursorKey = best;
    }
    this.renderFrame();
  }

  private clickHex(k: string): void {
    const st = this.state;
    const cell = st.hexes[k];
    if (!cell) return;
    this.cursorKey = k;
    this.hint = null;
    const me = this.mySlot();
    const selectedUnit = this.selectedUnit();
    const target = unitAt(st, k);
    const city = cityAt(st, k);
    const vis = visibleNow(st, me);

    if (this.myTurnNow() && selectedUnit && selectedUnit.owner === me && !selectedUnit.acted) {
      const d = hexDist([selectedUnit.q, selectedUnit.r], [cell.q, cell.r]);
      if (target && target.owner !== me && d <= UNITS[selectedUnit.kind].range && vis[k]) {
        this.doAction({ type: "attack", id: selectedUnit.id, targetId: target.id });
        return;
      }
      if (!target && !selectedUnit.moved) {
        const reach = unitReach(st, [selectedUnit.q, selectedUnit.r], moveOf(st, selectedUnit), me);
        if (reach.some((p) => key(p[0], p[1]) === k)) {
          this.doAction({ type: "move", id: selectedUnit.id, q: cell.q, r: cell.r });
          return;
        }
      }
    }
    if (target && (target.owner === me || vis[k])) {
      if (city && city.owner === me && selectedUnit && selectedUnit.id === target.id) {
        this.selected = { type: "city", key: k };
        this.openCityDialog(city);
        return;
      }
      this.selected = { type: "unit", id: target.id };
      this.renderFrame();
      return;
    }
    if (city) {
      if (city.owner === me) {
        this.selected = { type: "city", key: k };
        this.openCityDialog(city);
        return;
      }
      if (this.exploredAt(k)) {
        this.selected = { type: "city", key: k };
        this.renderFrame();
        return;
      }
    }
    this.selected = null;
    this.renderFrame();
  }

  /* ------------------------------------------------------------------ */
  /* Dialogs                                                             */
  /* ------------------------------------------------------------------ */

  private openCityDialog(city: City): void {
    const st = this.state;
    const me = this.mySlot();
    if (city.owner !== me) return;
    const faction = playerAt(st, me).faction;
    const income =
      (city.cap === me ? CAP_INCOME : CITY_INCOME) + city.farm + (faction === "imperia" ? 1 : 0);
    const spotFree = Boolean(freeSpotNear(st, city));
    const can = this.myTurnNow();
    const gold = playerAt(st, me).gold;

    const body = h("div", {});
    body.append(
      h("p", {
        text:
          `${city.cap !== null ? "Capital" : "City"} · +${income} gold/turn · ` +
          `Farm ${city.farm} · Wall ${city.wall}`,
      }),
    );
    body.append(h("h3", { text: "Train (ready next turn)" }));
    const trainRow = h("div", { class: "shell-cheats" });
    for (const kind of UNIT_KINDS) {
      const spec = UNITS[kind];
      const ok = can && spotFree && gold >= spec.cost;
      trainRow.append(
        h(
          "button",
          {
            class: "shell-button",
            type: "button",
            disabled: !ok,
            onclick: () => {
              this.doAction({ type: "train", key: city.key, kind });
              this.openCityDialog(city);
            },
          },
          `${spec.label} · ${spec.cost}g`,
        ),
      );
    }
    body.append(trainRow);
    if (!spotFree) body.append(h("p", { text: "No free tile near this city." }));
    body.append(h("h3", { text: "Build" }));
    const buildRow = h("div", { class: "shell-cheats" });
    for (const kind of BUILDING_KINDS) {
      const spec = BUILDINGS[kind];
      const level = city[kind];
      const cost = spec.base * (level + 1);
      const maxed = level >= spec.max;
      const ok = can && !maxed && gold >= cost;
      buildRow.append(
        h(
          "button",
          {
            class: "shell-button",
            type: "button",
            disabled: !ok,
            onclick: () => {
              this.doAction({ type: "build", key: city.key, b: kind });
              this.openCityDialog(city);
            },
          },
          `${spec.label} Lv ${level} · ${maxed ? "Max" : `${cost}g`}`,
        ),
      );
    }
    body.append(buildRow);
    this.shell.showDialog("city", {
      title: "Your city",
      wide: true,
      body,
      actions: [{ label: "Close" }],
    });
  }

  private openLevelPicker(): void {
    const input = h("input", {
      type: "number",
      min: 1,
      max: 9999,
      value: String(this.levelIndex),
      "aria-label": "Level number",
    });
    const load = (index: number): void => {
      if (!Number.isFinite(index) || index < 1) return;
      this.startLevel(Math.floor(index), null);
    };
    this.shell.showDialog("levels", {
      title: "Campaign levels",
      body: h(
        "div",
        {},
        h("p", {
          text:
            `${LEGACY_LEVEL_COUNT} handcrafted levels, then a deterministic endless generator from 101+. ` +
            `Unlocked: ${this.progress.unlocked}.`,
        }),
        h(
          "div",
          { class: "shell-cheats" },
          h("button", { class: "shell-button", type: "button", onclick: () => load(this.levelIndex - 1) }, "Previous"),
          h("button", { class: "shell-button", type: "button", onclick: () => load(this.levelIndex + 1) }, "Next"),
          input,
          h("button", { class: "shell-button", type: "button", onclick: () => load(Number(input.value)) }, "Load level"),
        ),
      ),
      actions: [{ label: "Close" }],
    });
  }

  private openFactionDialog(first: boolean): void {
    this.shell.hideDialog("cheats");
    this.shell.hideDialog("levels");
    const grid = h("div", { class: "shell-cheats" });
    for (const id of FACTION_IDS) {
      const faction = FACTIONS[id];
      grid.append(
        h(
          "button",
          {
            class: "shell-button",
            type: "button",
            onclick: () => {
              this.shell.hideDialog("faction");
              this.startLevel(this.levelIndex, id);
              if (first) this.openHelp();
            },
          },
          `${faction.name} - ${faction.bonus}`,
        ),
      );
    }
    grid.append(
      h(
        "button",
        {
          class: "shell-button",
          type: "button",
          onclick: () => {
            this.shell.hideDialog("faction");
            this.startLevel(this.levelIndex, null);
            if (first) this.openHelp();
          },
        },
        "Use the level's faction",
      ),
    );
    this.shell.showDialog("faction", {
      title: first ? "Choose your faction" : "Change faction",
      body: h(
        "div",
        {},
        h("p", {
          text: "Capture the enemy capital to win. Spawn sides and the first move are decided by the level seed.",
        }),
        grid,
      ),
    });
  }

  private helpBody(): HTMLElement {
    const section = (title: string, items: string[]): HTMLElement =>
      h("div", {}, h("h3", { text: title }), h("ul", {}, items.map((item) => h("li", { text: item }))));
    return h(
      "div",
      {},
      section("Goal", [
        "Capture the enemy capital. If yours falls, you lose.",
        `${LEGACY_LEVEL_COUNT} handcrafted levels, then endless 101+. Progress and best score are saved.`,
      ]),
      section("Desktop", [
        "Click a unit or city to inspect it.",
        "Click a dot to move, a red ring to attack, a green frame to capture a city. Attacking ends that unit's turn.",
        "WASD / Arrows move the cursor, Enter / Space acts on the cursor hex.",
        "H help · C cheats · P pause · R restart · E end turn · N next unit · I hint",
      ]),
      section("Mobile", [
        "Tap a unit, then a highlighted hex or mark.",
        "Pad: d-pad moves the cursor · OK acts · NEXT cycles units · HINT suggests a move · END ends your turn.",
        "HUD buttons: Help, Cheats, Pause, Exit. R restarts the level.",
      ]),
      section("Rules", [
        "Each turn your cities earn gold. Spend it on units, farms and walls.",
        "Move onto an undefended enemy or free city to capture it. Free cities usually have a guard.",
        `Units heal +${HEAL} hp on your city at the start of your turn.`,
        "Forest: +25% defense, 2 move. Hills: +40% defense. Water & mountains block.",
        "Walls give +50% defense to the unit standing in that city.",
        "Factions: Imperia +1 gold per city, Crimson +1 attack, Sylvari forests cost 1 move, Nomad +1 movement.",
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
    const me = this.mySlot();
    this.shell.setChip("level", st.endless ? `${this.levelIndex}+` : String(this.levelIndex));
    this.shell.setChip("turn", String(st.turn));
    this.shell.setChip("gold", String(playerAt(st, me).gold));
    this.shell.setChip("income", `+${incomeOf(st, me)}`);
    this.shell.setChip("units", String(unitsOf(st, me).length));
    this.shell.setChip("cities", String(citiesOf(st, me).length));
    this.shell.setChip("score", String(scoreOf(st, me)));
    const best = bestFor(this.progress, this.levelIndex);
    this.shell.setChip("best", best === null ? "\u2013" : String(best));
    this.shell.setChip("status", this.statusText());
  }

  private statusText(): string {
    const st = this.state;
    if (st.phase === "over") return st.winner === this.mySlot() ? "Victory" : "Defeat";
    if (this.paused || this.shell.isPaused()) return "Paused";
    if (st.current === this.mySlot()) return "Your move";
    return `${FACTIONS[playerAt(st, st.current).faction].name} is moving`;
  }

  private headerLine(): string {
    const level = levelFor(this.levelIndex);
    const par = level.targetTurns ? ` · Par ${level.targetTurns}t` : "";
    return `L${level.id}${level.endless ? "+" : ""} ${level.name}${par}`;
  }

  private infoLine(): string {
    const st = this.state;
    const unit = this.selectedUnit();
    if (unit) {
      const spec = UNITS[unit.kind];
      const cell = st.hexes[key(unit.q, unit.r)];
      const city = cityAt(st, key(unit.q, unit.r));
      const mul =
        terrainMul(cell ? cell.t : "g") *
        (city && city.owner === unit.owner && city.wall > 0 ? WALL_MUL : 1);
      const status =
        unit.owner === NEUTRAL
          ? "free-city guard"
          : unit.fresh
            ? "ready next turn"
            : unit.acted
              ? "done"
              : unit.moved
                ? "moved - can still attack"
                : "ready";
      return (
        `${spec.label} · ${this.ownerName(unit.owner)} · HP ${unit.hp}/${unit.maxHp} · ` +
        `ATK ${atkOf(st, unit)} · DEF ${(spec.def * mul).toFixed(1)} · ` +
        `MOVE ${moveOf(st, unit)} · RNG ${spec.range} · ${status}`
      );
    }
    if (this.selected?.type === "city") {
      const city = cityAt(st, this.selected.key);
      if (city) {
        const guard = unitAt(st, city.key);
        const kind = city.cap !== null ? "capital" : "city";
        return (
          `${this.cityOwnerName(city.owner)} ${kind} · ` +
          `${guard ? `guarded by ${UNITS[guard.kind].label}` : "undefended"} · ` +
          `Farm ${city.farm} · Wall ${city.wall}`
        );
      }
    }
    return "Tap a unit or city · H help · E end turn · N next unit · I hint";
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
    this.viewH = Math.max(80, height - PAD_RESERVE - HEADER_H - RES_H - INFO_H - GAP * 3);
    const spanX = SQ3 * (2 * MAP_R + 1);
    const spanY = 1.5 * 2 * MAP_R + 2;
    this.hexSize = Math.max(8, Math.min((this.viewW - 12) / spanX, (this.viewH - 12) / spanY));
    this.offsetX = this.viewX + this.viewW / 2;
    this.offsetY = this.viewY + this.viewH / 2;
    if (this.wallpaper) this.wallpaper.setSize(width, height);
    if (this.headerText) {
      this.headerText.setPosition(width / 2, 9);
      this.headerText.setWordWrapWidth(Math.max(120, width - 28));
    }
    if (this.toastText) {
      this.toastText.setPosition(width / 2, 27);
      this.toastText.setWordWrapWidth(Math.max(120, width - 28));
    }
    if (this.infoText) {
      this.infoText.setPosition(14, this.infoY() + 4);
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

  private centerOf(q: number, r: number): HexPoint {
    return {
      x: this.offsetX + SQ3 * this.hexSize * (q + r / 2),
      y: this.offsetY + 1.5 * this.hexSize * r,
    };
  }

  private hexCorners(x: number, y: number): HexPoint[] {
    const points: HexPoint[] = [];
    for (let i = 0; i < 6; i += 1) {
      const angle = (Math.PI / 180) * (60 * i - 30);
      points.push({
        x: x + this.hexSize * 0.97 * Math.cos(angle),
        y: y + this.hexSize * 0.97 * Math.sin(angle),
      });
    }
    return points;
  }

  private hexPoints(x: number, y: number): Array<readonly [number, number]> {
    return this.hexCorners(x, y).map((point) => [point.x, point.y] as const);
  }

  private renderFrame(): void {
    if (!this.hexLayer || !this.state) return;
    this.renderChrome();
    this.renderHexes();
    this.renderCities();
    this.renderUnits();
    this.renderMarks();
    this.renderCursor();
    this.renderResources();
    this.setText(this.headerText, this.headerLine());
    this.setText(this.toastText, this.state.msg || "");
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
    ditherFill(g, 10, TOOLBAR_Y + TOOLBAR_H - 8, width - 20, 4, CHROME, CHROME_LIGHT, DITHER.check50, 2);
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
    const swatches = [VGA.yellow, VGA.lime, VGA.cyan, VGA.silver];
    for (let i = 0; i < 4; i += 1) {
      const x = 10 + i * (cellW + 2);
      wellRect(g, x, resY + 2, cellW, RES_H - 4, PAPER, { thickness: 1 });
      pixelRect(g, x + 3, resY + 7, 8, 8, swatches[i] ?? VGA.gray);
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
    const me = this.mySlot();
    const values = [
      `GOLD ${playerAt(st, me).gold}`,
      `INC +${incomeOf(st, me)}`,
      `UNITS ${unitsOf(st, me).length}`,
      `CITIES ${citiesOf(st, me).length}`,
    ];
    const cellW = this.resCellWidth();
    this.resTexts.forEach((node, i) => {
      node.setPosition(10 + i * (cellW + 2) + 14, this.resY() + 4);
      this.setText(node, values[i] ?? "");
    });
  }

  /* -------------------------------- hexes ---------------------------------- */

  private renderHexes(): void {
    const g = this.hexLayer;
    g.clear();
    const me = this.mySlot();
    const explored = this.state.explored[me] ?? {};
    for (const k of Object.keys(this.state.hexes)) {
      const cell = this.state.hexes[k];
      if (!cell) continue;
      const center = this.centerOf(cell.q, cell.r);
      if (!explored[k]) {
        this.drawFogHex(g, center.x, center.y);
        continue;
      }
      this.drawHexWell(g, center.x, center.y, TERRAIN_WELL[cell.t]);
      this.drawTerrainIcon(g, cell.t, center.x, center.y);
      if (cell.owner !== null) this.drawOwnerMark(g, center.x, center.y, cell.owner);
    }
  }

  private drawHexWell(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    spec: TerrainSpec,
  ): void {
    fillPolygon(g, this.hexPoints(x, y), spec.fill);
    const points = this.hexCorners(x, y);
    for (let i = 0; i < 6; i += 1) {
      const a = points[i];
      const b = points[(i + 1) % 6];
      if (!a || !b) continue;
      // Sunken well: dark on the upper-left edges, light on the lower-right.
      pixelLine(g, a.x, a.y, b.x, b.y, i <= 2 ? spec.light : spec.dark, 1);
    }
  }

  private drawFogHex(g: Phaser.GameObjects.Graphics, x: number, y: number): void {
    fillPolygon(g, this.hexPoints(x, y), FOG_FILL);
    ditherPolygon(g, this.hexPoints(x, y), FOG_STEP, { rowStep: 4, period: 4, duty: 2 });
    const points = this.hexCorners(x, y);
    for (let i = 0; i < points.length; i += 1) {
      const a = points[i];
      const b = points[(i + 1) % points.length];
      if (!a || !b) continue;
      pixelLine(g, a.x, a.y, b.x, b.y, FOG_EDGE, 1);
    }
  }

  private drawOwnerMark(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    owner: HexOwner,
  ): void {
    const color = this.ownerColor(owner);
    const s = this.hexSize;
    // Sparse ownership dither plus a solid base band and a flag post: shape+colour.
    ditherPolygon(g, this.hexPoints(x, y), color, { rowStep: 6, period: 8, duty: 2 });
    pixelRect(g, Math.round(x - s * 0.42), Math.round(y + s * 0.58), Math.round(s * 0.84), 2, color);
    const poleX = Math.round(x - s * 0.5);
    const poleTop = Math.round(y - s * 0.7);
    const poleH = Math.max(4, Math.round(s * 0.34));
    pixelRect(g, poleX, poleTop, 1, poleH, INK);
    const flagW = Math.max(4, Math.round(s * 0.3));
    fillPolygon(g, this.flagPoints(this.factionOf(owner), poleX + 1, poleTop, flagW), color);
  }

  /** Per-faction pennant silhouettes, so factions differ by shape, not only colour. */
  private flagPoints(
    faction: FactionId | null,
    x: number,
    y: number,
    w: number,
  ): Array<readonly [number, number]> {
    const hgt = Math.max(4, Math.round(w * 0.66));
    if (faction === "crimson") {
      return [
        [x, y],
        [x + w, y + hgt / 2],
        [x, y + hgt],
      ];
    }
    if (faction === "sylvari") {
      return [
        [x, y],
        [x + w * 0.66, y + hgt * 0.25],
        [x + w, y + hgt / 2],
        [x + w * 0.66, y + hgt * 0.75],
        [x, y + hgt],
      ];
    }
    if (faction === "nomad") {
      return [
        [x, y],
        [x + w, y],
        [x + w * 0.66, y + hgt / 2],
        [x + w, y + hgt],
        [x, y + hgt],
      ];
    }
    if (faction === "imperia") {
      return [
        [x, y],
        [x + w, y],
        [x + w, y + hgt],
        [x, y + hgt],
      ];
    }
    return [
      [x, y],
      [x + w * 0.8, y + hgt / 2],
      [x, y + hgt],
    ];
  }

  private drawTerrainIcon(
    g: Phaser.GameObjects.Graphics,
    terrain: Terrain,
    x: number,
    y: number,
  ): void {
    const s = this.hexSize;
    const scale = Math.max(1, Math.min(2, Math.round(s / 14)));
    if (terrain === "f") {
      stampSprite(g, TREE_ART, TREE_PALETTE, x, y + 1, scale);
    } else if (terrain === "h") {
      stampSprite(g, HILL_ART, HILL_PALETTE, x, y + Math.round(s * 0.1), scale);
    } else if (terrain === "w") {
      const waveW = Math.max(3, Math.round(s * 0.16));
      for (let i = -1; i <= 1; i += 1) {
        const wy = Math.round(y + i * Math.max(3, s * 0.14));
        const off = i % 2 === 0 ? 0 : Math.round(s * 0.08);
        pixelRect(g, Math.round(x - s * 0.28 + off), wy, waveW, 1, VGA.cyan);
        pixelRect(g, Math.round(x - s * 0.02 + off), wy, waveW, 1, VGA.cyan);
        pixelRect(g, Math.round(x + s * 0.24 + off), wy, waveW, 1, VGA.cyan);
      }
    } else if (terrain === "m") {
      stampSprite(g, MOUNTAIN_ART, MOUNTAIN_PALETTE, x, y, scale);
    } else if (terrain === "c") {
      // Plaza: a cross of roads under the city stamp.
      pixelRect(g, Math.round(x - s * 0.5), Math.round(y), Math.round(s), 2, VGA.silver);
      pixelRect(g, Math.round(x), Math.round(y - s * 0.5), 2, Math.round(s), VGA.silver);
    } else {
      // Grass tufts in a darker step.
      pixelRect(g, Math.round(x - s * 0.2), Math.round(y + s * 0.2), 1, 2, MIX.deepGreen);
      pixelRect(g, Math.round(x + s * 0.15), Math.round(y - s * 0.1), 1, 2, MIX.deepGreen);
    }
  }

  /* ------------------------------- cities ---------------------------------- */

  private renderCities(): void {
    const g = this.cityLayer;
    g.clear();
    const me = this.mySlot();
    const explored = this.state.explored[me] ?? {};
    for (const city of this.state.cities) {
      if (!explored[city.key]) continue;
      const center = this.centerOf(city.q, city.r);
      this.drawCity(g, city, center.x, center.y);
    }
  }

  private drawCity(
    g: Phaser.GameObjects.Graphics,
    city: City,
    cx: number,
    cy: number,
  ): void {
    const roof = this.ownerColor(city.owner);
    const s = this.hexSize;
    const scale = Math.max(1, Math.min(3, Math.round(s / 10)));
    if (city.wall > 0) {
      const wallW = Math.round(s * 0.9);
      const wallX = Math.round(cx - wallW / 2);
      const wallY = Math.round(cy + s * 0.34);
      pixelRect(g, wallX, wallY, wallW, 3, MIX.inkMuted);
      for (let wx = wallX; wx < wallX + wallW; wx += 4) {
        pixelRect(g, wx, wallY - 2, 2, 2, VGA.silver);
      }
    }
    pixelEllipse(
      g,
      cx,
      cy + (CITY_H * scale) / 2,
      Math.round(s * 0.22),
      Math.max(1, Math.round(s * 0.05)),
      MIX.deepOlive,
    );
    stampSprite(g, CITY_ART, { R: roof, W: PAPER, D: MIX.deepGray }, cx, cy, scale);
    if (city.cap !== null) {
      const top = Math.round(cy - (CITY_H * scale) / 2 - 1);
      const poleX = Math.round(cx + 3 * scale);
      pixelRect(g, poleX, top - 8, 1, 8, INK);
      fillPolygon(
        g,
        this.flagPoints(this.factionOf(city.owner), poleX + 1, top - 8, Math.max(4, 3 * scale)),
        roof,
      );
    }
    for (let i = 0; i < city.farm; i += 1) {
      pixelRect(g, Math.round(cx - s * 0.35 + i * 5), Math.round(cy + s * 0.44), 3, 3, VGA.lime);
    }
  }

  /* -------------------------------- units ---------------------------------- */

  private renderUnits(): void {
    const g = this.unitLayer;
    g.clear();
    const me = this.mySlot();
    const vis = visibleNow(this.state, me);
    for (const unit of this.state.units) {
      const k = key(unit.q, unit.r);
      if (unit.owner !== me && !vis[k]) continue;
      const center = this.centerOf(unit.q, unit.r);
      this.drawUnit(g, unit, center.x, center.y);
    }
  }

  private drawUnit(
    g: Phaser.GameObjects.Graphics,
    unit: Unit,
    cx: number,
    cy: number,
  ): void {
    const owner = unit.owner;
    const done = unit.acted && unit.moved && !unit.guard;
    const base = this.ownerColor(owner);
    const plate = done ? this.spentColor(owner) : base;
    const r = Math.max(4, Math.round(this.hexSize * 0.28));
    const y = Math.round(cy - this.hexSize * 0.08);

    if (owner === NEUTRAL) {
      // Free-city guard: diamond plate.
      fillPolygon(g, [[cx, y - r - 1], [cx + r + 1, y], [cx, y + r + 1], [cx - r - 1, y]], INK);
      fillPolygon(g, [[cx, y - r], [cx + r, y], [cx, y + r], [cx - r, y]], plate);
    } else if (owner === this.mySlot()) {
      // Player: square plate.
      pixelRect(g, cx - r - 1, y - r - 1, r * 2 + 2, r * 2 + 2, INK);
      pixelRect(g, cx - r, y - r, r * 2, r * 2, plate);
    } else {
      // Rival: stepped round plate, so sides differ by shape as well as colour.
      pixelEllipse(g, cx, y, r + 1, r + 1, INK);
      pixelEllipse(g, cx, y, r, r, plate);
    }

    const glyph = UNIT_ART[unit.kind];
    const glyphScale = Math.max(1, Math.min(2, Math.floor(r / 5)));
    const onPlate = this.glyphOn(plate);
    if (onPlate !== INK) stampSprite(g, glyph, { "#": INK }, cx + 1, y + 1, glyphScale);
    stampSprite(g, glyph, { "#": onPlate }, cx, y, glyphScale);

    if (unit.fresh && owner !== NEUTRAL) {
      pixelEllipseOutline(g, cx, y, r + 3, r + 3, base, 1);
    }
    if (done) {
      pixelLine(g, cx - r, y - r, cx + r, y + r, INK, 1);
      pixelLine(g, cx - r, y + r, cx + r, y - r, INK, 1);
    }

    const barW = Math.max(8, Math.round(this.hexSize * 0.62));
    const barH = 3;
    const bx = Math.round(cx - barW / 2);
    const by = Math.round(cy + this.hexSize * 0.3);
    pixelRect(g, bx - 1, by - 1, barW + 2, barH + 2, INK);
    const frac = unit.maxHp > 0 ? Math.max(0, Math.min(1, unit.hp / unit.maxHp)) : 0;
    const tone = frac > 0.5 ? VGA.lime : frac > 0.25 ? VGA.yellow : VGA.red;
    const segments = Math.max(0, Math.round((barW / 3) * frac));
    for (let i = 0; i < segments; i += 1) {
      pixelRect(g, bx + i * 3, by, 2, barH, tone);
    }
  }

  /* --------------------------------- marks --------------------------------- */

  private renderMarks(): void {
    const g = this.markLayer;
    g.clear();
    const me = this.mySlot();
    const unit = this.selectedUnit();
    const s = this.hexSize;
    if (unit && unit.owner === me && this.state.phase === "play") {
      const center = this.centerOf(unit.q, unit.r);
      this.strokeHex(g, center.x, center.y, SELECT_COLOR, 2);
      if (this.myTurnNow() && !unit.acted) {
        const reach = unit.moved
          ? []
          : unitReach(this.state, [unit.q, unit.r], moveOf(this.state, unit), me);
        for (const p of reach) {
          const c = this.centerOf(p[0], p[1]);
          pixelEllipse(g, c.x, c.y, 2, 2, INK);
          pixelEllipse(g, c.x, c.y, 1, 1, MOVE_COLOR);
        }
        const range = UNITS[unit.kind].range;
        const vis = visibleNow(this.state, me);
        for (const target of this.state.units) {
          if (target.owner === me) continue;
          if (!vis[key(target.q, target.r)]) continue;
          if (hexDist([unit.q, unit.r], [target.q, target.r]) > range) continue;
          const c = this.centerOf(target.q, target.r);
          pixelEllipseOutline(g, c.x, c.y, Math.round(s * 0.52), Math.round(s * 0.52), ATTACK_COLOR, 2);
        }
        if (!unit.moved) {
          for (const p of reach) {
            const city = cityAt(this.state, key(p[0], p[1]));
            if (city && city.owner !== me) {
              const c = this.centerOf(p[0], p[1]);
              this.bracket(g, c.x, c.y, Math.round(s * 0.5), CAPTURE_COLOR);
            }
          }
        }
      }
    }
    if (this.selected?.type === "city") {
      const city = cityAt(this.state, this.selected.key);
      if (city) {
        const center = this.centerOf(city.q, city.r);
        this.strokeHex(g, center.x, center.y, SELECT_COLOR, 2);
      }
    }
    if (this.hint) {
      const center = this.centerOf(this.hint.q, this.hint.r);
      const radius = Math.round(s * 0.6);
      this.diamondOutline(g, center.x, center.y, radius, INK, 4);
      this.diamondOutline(g, center.x, center.y, radius, HINT_COLOR, 2);
      pixelRect(g, Math.round(center.x) - 1, Math.round(center.y) - 1, 3, 3, HINT_COLOR);
    }
  }

  /** Corner brackets: the capture mark, distinct from the round attack ring. */
  private bracket(
    g: Phaser.GameObjects.Graphics,
    cx: number,
    cy: number,
    radius: number,
    color: number,
  ): void {
    const t = 2;
    const arm = Math.max(3, Math.round(radius * 0.6));
    const x0 = Math.round(cx - radius);
    const x1 = Math.round(cx + radius);
    const y0 = Math.round(cy - radius);
    const y1 = Math.round(cy + radius);
    pixelRect(g, x0, y0, arm, t, color);
    pixelRect(g, x0, y0, t, arm, color);
    pixelRect(g, x1 - arm, y0, arm, t, color);
    pixelRect(g, x1 - t, y0, t, arm, color);
    pixelRect(g, x0, y1 - t, arm, t, color);
    pixelRect(g, x0, y1 - arm, t, arm, color);
    pixelRect(g, x1 - arm, y1 - t, arm, t, color);
    pixelRect(g, x1 - t, y1 - arm, t, arm, color);
  }

  private diamondOutline(
    g: Phaser.GameObjects.Graphics,
    cx: number,
    cy: number,
    radius: number,
    color: number,
    width: number,
  ): void {
    const points: Array<readonly [number, number]> = [
      [cx, cy - radius],
      [cx + radius, cy],
      [cx, cy + radius],
      [cx - radius, cy],
    ];
    for (let i = 0; i < points.length; i += 1) {
      const a = points[i];
      const b = points[(i + 1) % points.length];
      if (!a || !b) continue;
      pixelLine(g, a[0], a[1], b[0], b[1], color, width);
    }
  }

  private strokeHex(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    color: number,
    width: number,
  ): void {
    const points = this.hexCorners(x, y);
    for (let i = 0; i < points.length; i += 1) {
      const a = points[i];
      const b = points[(i + 1) % points.length];
      if (!a || !b) continue;
      pixelLine(g, a.x, a.y, b.x, b.y, color, width);
    }
  }

  /* -------------------------------- cursor --------------------------------- */

  private renderCursor(): void {
    const g = this.cursorLayer;
    g.clear();
    if (!this.cursorKey) return;
    const cell = this.state.hexes[this.cursorKey];
    if (!cell) return;
    const center = this.centerOf(cell.q, cell.r);
    this.strokeDashedHex(g, center.x, center.y, HINT_COLOR, 2);
  }

  private strokeDashedHex(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    color: number,
    width: number,
  ): void {
    const points = this.hexCorners(x, y);
    const dash = this.hexSize * 0.22;
    const gap = this.hexSize * 0.16;
    for (let i = 0; i < points.length; i += 1) {
      const a = points[i];
      const b = points[(i + 1) % points.length];
      if (!a || !b) continue;
      const len = Phaser.Math.Distance.Between(a.x, a.y, b.x, b.y);
      let travelled = 0;
      while (travelled < len) {
        const end = Math.min(len, travelled + dash);
        const t0 = travelled / len;
        const t1 = end / len;
        pixelLine(
          g,
          a.x + (b.x - a.x) * t0,
          a.y + (b.y - a.y) * t0,
          a.x + (b.x - a.x) * t1,
          a.y + (b.y - a.y) * t1,
          color,
          width,
        );
        travelled = end + gap;
      }
    }
  }

  /* ------------------------------------------------------------------ */
  /* Input                                                               */
  /* ------------------------------------------------------------------ */

  private readonly handlePointer = (pointer: Phaser.Input.Pointer): void => {
    if (this.frozen() || this.state.phase !== "play") return;
    const cell = this.hexAt(pointer.x, pointer.y);
    if (!cell) {
      this.selected = null;
      this.cursorKey = null;
      this.renderFrame();
      return;
    }
    this.clickHex(key(cell.q, cell.r));
  };

  private hexAt(px: number, py: number): { q: number; r: number } | null {
    let best: { q: number; r: number } | null = null;
    let bestDist = Infinity;
    for (const k of Object.keys(this.state.hexes)) {
      const cell = this.state.hexes[k];
      if (!cell) continue;
      const center = this.centerOf(cell.q, cell.r);
      const d = Phaser.Math.Distance.Between(px, py, center.x, center.y);
      if (d < bestDist) {
        bestDist = d;
        best = { q: cell.q, r: cell.r };
      }
    }
    return bestDist <= this.hexSize ? best : null;
  }

  private handlePad(control: string): void {
    if (this.frozen()) return;
    switch (control) {
      case "up":
      case "down":
      case "left":
      case "right":
        this.moveCursor(control);
        break;
      case "ok":
        if (this.cursorKey) this.clickHex(this.cursorKey);
        break;
      case "cycle":
        this.cycleUnit();
        break;
      case "hint":
        this.useHint();
        break;
      case "end":
        if (this.myTurnNow()) this.doAction({ type: "end" });
        break;
      default:
        break;
    }
  }

  private bindKeyboard(): void {
    const keyboard = this.input.keyboard;
    if (!keyboard) return;
    const on = (code: string, run: () => void): void => {
      keyboard.on(`keydown-${code}`, (event?: KeyboardEvent) => {
        if (this.typing(event)) return;
        run();
      });
    };
    on("H", () => this.toggleHelp());
    on("C", () => this.toggleCheats());
    on("R", () => {
      if (!this.shell.isDialogOpen() || this.shell.isDialogOpen("result")) this.restartLevel();
    });
    on("E", () => {
      if (!this.frozen() && this.myTurnNow()) this.doAction({ type: "end" });
    });
    on("N", () => {
      if (!this.frozen()) this.cycleUnit();
    });
    on("I", () => {
      if (!this.frozen()) this.useHint();
    });
    on("ENTER", () => this.actOnCursor());
    on("SPACE", () => this.actOnCursor());
    const dirs: [string, "up" | "down" | "left" | "right"][] = [
      ["UP", "up"],
      ["DOWN", "down"],
      ["LEFT", "left"],
      ["RIGHT", "right"],
      ["W", "up"],
      ["S", "down"],
      ["A", "left"],
      ["D", "right"],
    ];
    for (const [code, dir] of dirs) {
      on(code, () => {
        if (!this.frozen()) this.moveCursor(dir);
      });
    }
  }

  private typing(event?: KeyboardEvent): boolean {
    const target = event?.target;
    return (
      target instanceof HTMLInputElement ||
      target instanceof HTMLTextAreaElement ||
      target instanceof HTMLSelectElement
    );
  }

  private actOnCursor(): void {
    if (this.frozen()) return;
    if (this.cursorKey) this.clickHex(this.cursorKey);
  }

  /* ------------------------------------------------------------------ */
  /* State helpers                                                       */
  /* ------------------------------------------------------------------ */

  private mySlot(): number {
    return this.state.connToSlot[0];
  }

  private myTurnNow(): boolean {
    return myTurn(this.state, this.mySlot());
  }

  private myCapital(): City | null {
    return this.state.cities.find((c) => c.cap === this.mySlot()) ?? null;
  }

  private selectedUnit(): Unit | null {
    if (!this.selected || this.selected.type !== "unit") return null;
    const unit = byId(this.state, this.selected.id);
    return unit && unit.hp > 0 ? unit : null;
  }

  private exploredAt(k: string): boolean {
    const explored = this.state.explored[this.mySlot()];
    return Boolean(explored && explored[k]);
  }

  private frozen(): boolean {
    return this.paused || this.shell.isPaused() || this.shell.isDialogOpen();
  }

  private ownerColor(owner: HexOwner): number {
    if (owner === null) return UNCLAIMED_COLOR;
    if (owner === NEUTRAL) return NEUTRAL_COLOR;
    const player = this.state.players[owner];
    return player ? FACTION_COLOR[player.faction] : NEUTRAL_COLOR;
  }

  private factionOf(owner: HexOwner): FactionId | null {
    if (owner === null || owner === NEUTRAL) return null;
    return this.state.players[owner]?.faction ?? null;
  }

  /** Glyph colour that keeps contrast on the plate: ink on light VGA steps. */
  private glyphOn(plate: number): number {
    switch (plate) {
      case VGA.yellow:
      case VGA.lime:
      case VGA.cyan:
      case VGA.silver:
      case VGA.gray:
        return VGA.black;
      default:
        return VGA.white;
    }
  }

  private spentColor(owner: UnitOwner): number {
    if (owner === NEUTRAL) return VGA.gray;
    const player = this.state.players[owner];
    if (!player) return VGA.gray;
    switch (player.faction) {
      case "imperia":
        return MIX.deepNavy;
      case "crimson":
        return MIX.deepMaroon;
      case "sylvari":
        return MIX.deepGreen;
      case "nomad":
        return MIX.deepOlive;
      default:
        return VGA.gray;
    }
  }

  private ownerName(owner: UnitOwner): string {
    if (owner === NEUTRAL) return "Free City";
    const player = this.state.players[owner];
    return player ? FACTIONS[player.faction].name : "Unknown";
  }

  private cityOwnerName(owner: HexOwner): string {
    if (owner === null) return "Unclaimed";
    if (owner === NEUTRAL) return "Free";
    const player = this.state.players[owner];
    return player ? FACTIONS[player.faction].name : "Unknown";
  }

  /* ------------------------------------------------------------------ */
  /* Cleanup                                                             */
  /* ------------------------------------------------------------------ */

  private readonly shutdown = (): void => {
    this.padUnsubscribe?.();
    this.padUnsubscribe = null;
    this.input.keyboard?.removeAllListeners();
    this.scale.off("resize", this.handleResize);
    this.input.off("pointerdown", this.handlePointer);
    this.resTexts = [];
    this.wallpaper = null;
  };
}
