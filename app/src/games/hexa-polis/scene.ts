/**
 * Hexa Polis - Phaser hex-map view and input. All rules live in `logic.ts`,
 * campaign data in `levels.ts` and progress in `session.ts`. The shared
 * GameShell owns the HUD chips, the touch pad and the help/cheats/result
 * dialogs, so this file only draws the board and translates input into
 * actions.
 */
import Phaser from "phaser";
import { h } from "../../app/dom";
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
const BACKGROUND = 0x0b1220;
const TEXT_COLOR = "#e2e8f0";
const MUTED_COLOR = "#94a3b8";

const TERRAIN_FILL: Record<Terrain, number> = {
  g: 0xe7efdd,
  f: 0xd5e5cc,
  h: 0xefe6d3,
  w: 0xd9e8f4,
  m: 0xe4e6ec,
  c: 0xe7efdd,
};
const FOG_FILL = 0x1b2536;
const FOG_LINE = 0x2b3a52;
const HEX_LINE = 0xf6f7f9;
const CURSOR_COLOR = 0xf8fafc;
const HINT_COLOR = 0xf59e0b;

interface HexPoint {
  x: number;
  y: number;
}

function hexColor(hex: string): number {
  return Number.parseInt(hex.replace("#", ""), 16) || 0x94a3b8;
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

  private hexLayer!: Phaser.GameObjects.Graphics;
  private cityLayer!: Phaser.GameObjects.Graphics;
  private unitLayer!: Phaser.GameObjects.Graphics;
  private markLayer!: Phaser.GameObjects.Graphics;
  private cursorLayer!: Phaser.GameObjects.Graphics;
  private unitTexts: Phaser.GameObjects.Text[] = [];
  private infoText!: Phaser.GameObjects.Text;
  private toastText!: Phaser.GameObjects.Text;
  private headerText!: Phaser.GameObjects.Text;
  private padUnsubscribe: (() => void) | null = null;

  private hexSize = 24;
  private offsetX = 0;
  private offsetY = 0;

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
    this.cameras.main.setBackgroundColor(BACKGROUND);
    this.hexLayer = this.add.graphics();
    this.cityLayer = this.add.graphics();
    this.unitLayer = this.add.graphics();
    this.markLayer = this.add.graphics();
    this.cursorLayer = this.add.graphics();

    this.headerText = this.add
      .text(0, 0, "", {
        fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
        fontSize: "14px",
        fontStyle: "bold",
        color: TEXT_COLOR,
      })
      .setOrigin(0.5, 0);
    this.toastText = this.add
      .text(0, 0, "", {
        fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
        fontSize: "12px",
        color: MUTED_COLOR,
        align: "center",
      })
      .setOrigin(0.5, 0);
    this.infoText = this.add
      .text(0, 0, "", {
        fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
        fontSize: "12px",
        color: TEXT_COLOR,
      })
      .setOrigin(0, 1);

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
    const me = this.mySlot();
    const godOn = this.state.god[me] ?? false;
    const button = (label: string, run: () => void): HTMLElement =>
      h("button", { class: "shell-button", type: "button", onclick: run }, label);
    const body = h(
      "div",
      {},
      h("p", {
        class: "shell-cheat-note",
        text: "Using cheats marks the run: a cheated victory does not unlock the next level or save a best score.",
      }),
      h(
        "div",
        { class: "shell-cheats" },
        button("+250 Gold", () => {
          this.cheat("gold");
          this.openCheats();
        }),
        button("Heal all units", () => {
          this.cheat("heal");
          this.openCheats();
        }),
        button("Reveal map", () => {
          this.cheat("reveal");
          this.openCheats();
        }),
        button("Halve enemy HP", () => {
          this.cheat("weaken");
          this.openCheats();
        }),
        button(`God mode: ${godOn ? "ON" : "OFF"}`, () => {
          this.cheat("god");
          this.openCheats();
        }),
        button("Hint", () => {
          this.shell.hideDialog("cheats");
          this.useHint();
        }),
      ),
      h(
        "div",
        { class: "shell-cheats" },
        button("Previous level", () => this.startLevel(this.levelIndex - 1, null)),
        button("Next level", () => this.startLevel(this.levelIndex + 1, null)),
        button("Pick level...", () => this.openLevelPicker()),
        button("Change faction...", () => this.openFactionDialog(false)),
      ),
    );
    this.shell.showDialog("cheats", {
      title: `Cheats - Level ${this.levelIndex}`,
      wide: true,
      body,
      actions: [{ label: "Close" }],
    });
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
    return mulberry32((this.state.seed ^ 0x51ed270b) >>> 0);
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
        "Click a dot to move, a red ring to attack. Attacking ends that unit's turn.",
        "WASD / Arrows move the cursor, Enter acts on the cursor hex.",
        "H help · C cheats · P pause · R restart · E end turn · N next unit · I hint",
      ]),
      section("Mobile", [
        "Tap a unit, then a highlighted hex or ring.",
        "Use the pad below the map to move the cursor and act.",
        "HUD buttons: Help, Cheats, Pause, Restart, Exit.",
      ]),
      section("Rules", [
        "Each turn your cities earn gold. Spend it on units, farms and walls.",
        "Move onto an undefended enemy or free city to capture it. Free cities have a guard.",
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
    const availW = Math.max(120, width - 20);
    const availH = Math.max(120, height - PAD_RESERVE - 56);
    const spanX = SQ3 * (2 * MAP_R + 1);
    const spanY = 1.5 * 2 * MAP_R + 2;
    this.hexSize = Math.max(8, Math.min(availW / spanX, availH / spanY));
    this.offsetX = width / 2;
    this.offsetY = 50 + availH / 2;
    if (this.headerText) this.headerText.setPosition(width / 2, 6);
    if (this.toastText) {
      this.toastText.setPosition(width / 2, 28);
      this.toastText.setWordWrapWidth(Math.max(120, width - 24));
    }
    if (this.infoText) {
      this.infoText.setPosition(12, height - PAD_RESERVE - 6);
      this.infoText.setWordWrapWidth(Math.max(120, width - 24));
    }
  }

  private centerOf(q: number, r: number): HexPoint {
    return {
      x: this.offsetX + SQ3 * this.hexSize * (q + r / 2),
      y: this.offsetY + 1.5 * this.hexSize * r,
    };
  }

  private hexPath(g: Phaser.GameObjects.Graphics, x: number, y: number): void {
    g.beginPath();
    for (let i = 0; i < 6; i += 1) {
      const angle = (Math.PI / 180) * (60 * i - 30);
      const px = x + this.hexSize * 0.97 * Math.cos(angle);
      const py = y + this.hexSize * 0.97 * Math.sin(angle);
      if (i === 0) g.moveTo(px, py);
      else g.lineTo(px, py);
    }
    g.closePath();
  }

  private fillHex(g: Phaser.GameObjects.Graphics, x: number, y: number, color: number, alpha = 1): void {
    g.fillStyle(color, alpha);
    this.hexPath(g, x, y);
    g.fillPath();
  }

  private strokeHex(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    color: number,
    width: number,
    alpha = 1,
  ): void {
    g.lineStyle(width, color, alpha);
    this.hexPath(g, x, y);
    g.strokePath();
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

  private strokeDashedHex(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    color: number,
    width: number,
    alpha: number,
  ): void {
    const points = this.hexCorners(x, y);
    g.lineStyle(width, color, alpha);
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
        g.lineBetween(
          a.x + (b.x - a.x) * t0,
          a.y + (b.y - a.y) * t0,
          a.x + (b.x - a.x) * t1,
          a.y + (b.y - a.y) * t1,
        );
        travelled = end + gap;
      }
    }
  }

  private renderFrame(): void {
    if (!this.hexLayer || !this.state) return;
    this.renderHexes();
    this.renderCities();
    this.renderUnits();
    this.renderMarks();
    this.renderCursor();
    this.setText(this.headerText, this.headerLine());
    this.setText(this.toastText, this.state.msg || "");
    this.setText(this.infoText, this.infoLine());
    this.dirty = false;
  }

  private setText(node: Phaser.GameObjects.Text, value: string): void {
    if (node.text !== value) node.setText(value);
  }

  private renderHexes(): void {
    const g = this.hexLayer;
    g.clear();
    const me = this.mySlot();
    const explored = this.state.explored[me] ?? {};
    for (const k of Object.keys(this.state.hexes)) {
      const cell = this.state.hexes[k];
      if (!cell) continue;
      const center = this.centerOf(cell.q, cell.r);
      const known = Boolean(explored[k]);
      this.fillHex(g, center.x, center.y, known ? TERRAIN_FILL[cell.t] : FOG_FILL);
      this.strokeHex(g, center.x, center.y, known ? HEX_LINE : FOG_LINE, 1.5);
      if (!known) continue;
      this.drawTerrainIcon(g, cell.t, center.x, center.y);
      if (cell.owner !== null) {
        const color = this.ownerColor(cell.owner);
        this.fillHex(g, center.x, center.y, color, 0.12);
        this.strokeHex(g, center.x, center.y, color, 1.5, 0.45);
      }
    }
  }

  private drawTerrainIcon(
    g: Phaser.GameObjects.Graphics,
    terrain: Terrain,
    x: number,
    y: number,
  ): void {
    const s = this.hexSize;
    if (terrain === "f") {
      g.fillStyle(0xa7c49b, 1);
      g.fillTriangle(x - s * 0.34, y + s * 0.24, x - s * 0.12, y - s * 0.26, x + s * 0.1, y + s * 0.24);
      g.fillStyle(0x8fae84, 1);
      g.fillTriangle(x, y + s * 0.24, x + s * 0.2, y - s * 0.16, x + s * 0.4, y + s * 0.24);
    } else if (terrain === "h") {
      g.lineStyle(Math.max(1, s * 0.08), 0xcdbd97, 1);
      g.beginPath();
      g.arc(x - s * 0.14, y + s * 0.16, s * 0.22, Math.PI, 0, false);
      g.strokePath();
      g.beginPath();
      g.arc(x + s * 0.18, y + s * 0.16, s * 0.22, Math.PI, 0, false);
      g.strokePath();
    } else if (terrain === "w") {
      g.lineStyle(Math.max(1, s * 0.07), 0xa9c9e2, 1);
      for (const row of [-0.12, 0.12]) {
        const yy = y + s * row;
        g.beginPath();
        g.moveTo(x - s * 0.32, yy);
        g.lineTo(x - s * 0.12, yy - s * 0.08);
        g.lineTo(x + s * 0.08, yy);
        g.lineTo(x + s * 0.28, yy - s * 0.08);
        g.strokePath();
      }
    } else if (terrain === "m") {
      g.fillStyle(0xc3c8d4, 1);
      g.fillTriangle(x - s * 0.3, y + s * 0.24, x - s * 0.02, y - s * 0.28, x + s * 0.26, y + s * 0.24);
      g.fillStyle(0xffffff, 1);
      g.fillTriangle(x - s * 0.12, y - s * 0.05, x - s * 0.02, y - s * 0.28, x + s * 0.08, y - s * 0.05);
    }
  }

  private renderCities(): void {
    const g = this.cityLayer;
    g.clear();
    const me = this.mySlot();
    const explored = this.state.explored[me] ?? {};
    for (const city of this.state.cities) {
      if (!explored[city.key]) continue;
      const center = this.centerOf(city.q, city.r);
      const color = this.ownerColor(city.owner);
      const s = this.hexSize * 0.42;
      if (city.wall > 0) {
        g.fillStyle(0x94a3b8, 1);
        g.fillRect(center.x - s, center.y + s * 0.7, s * 2, Math.max(2, s * 0.24));
      }
      g.fillStyle(color, 1);
      g.fillRoundedRect(center.x - s, center.y - s, s * 2, s * 2, s * 0.4);
      g.fillStyle(0xffffff, 1);
      g.fillRect(center.x - s * 0.18, center.y, s * 0.36, s * 0.9);
      if (city.cap !== null) {
        g.lineStyle(Math.max(1, s * 0.12), color, 1);
        g.lineBetween(center.x, center.y - s, center.x, center.y - s * 1.9);
        g.fillStyle(color, 1);
        g.fillTriangle(
          center.x,
          center.y - s * 1.9,
          center.x + s * 0.7,
          center.y - s * 1.65,
          center.x,
          center.y - s * 1.4,
        );
      }
    }
  }

  private renderUnits(): void {
    const g = this.unitLayer;
    g.clear();
    const me = this.mySlot();
    const vis = visibleNow(this.state, me);
    let textIndex = 0;
    for (const unit of this.state.units) {
      const k = key(unit.q, unit.r);
      if (unit.owner !== me && !vis[k]) continue;
      const center = this.centerOf(unit.q, unit.r);
      const color = this.ownerColor(unit.owner);
      const radius = this.hexSize * 0.4;
      const done = unit.acted && unit.moved && !unit.guard;
      g.fillStyle(0xffffff, done ? 0.55 : 1);
      g.fillCircle(center.x, center.y - this.hexSize * 0.08, radius);
      g.lineStyle(Math.max(1.5, this.hexSize * 0.09), color, done ? 0.55 : 1);
      g.strokeCircle(center.x, center.y - this.hexSize * 0.08, radius);
      if (unit.fresh && unit.owner !== NEUTRAL) {
        g.lineStyle(1, color, 0.6);
        g.strokeCircle(center.x, center.y - this.hexSize * 0.08, radius + 3);
      }
      const width = Math.max(0, (unit.hp / unit.maxHp) * this.hexSize * 0.7);
      const barY = center.y + this.hexSize * 0.38;
      g.fillStyle(0xe5e7eb, 1);
      g.fillRect(center.x - this.hexSize * 0.35, barY, this.hexSize * 0.7, Math.max(2, this.hexSize * 0.08));
      g.fillStyle(unit.owner === me ? 0x10b981 : unit.owner === NEUTRAL ? 0x94a3b8 : 0xef4444, 1);
      g.fillRect(center.x - this.hexSize * 0.35, barY, width, Math.max(2, this.hexSize * 0.08));

      let label = this.unitTexts[textIndex];
      if (!label) {
        label = this.add
          .text(0, 0, "", {
            fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
            fontSize: "10px",
            fontStyle: "bold",
            color: TEXT_COLOR,
          })
          .setOrigin(0.5);
        this.unitTexts.push(label);
      }
      label
        .setVisible(true)
        .setPosition(center.x, center.y - this.hexSize * 0.08)
        .setFontSize(Math.max(8, Math.floor(this.hexSize * 0.42)))
        .setColor(`#${color.toString(16).padStart(6, "0")}`)
        .setAlpha(done ? 0.55 : 1);
      this.setText(label, UNITS[unit.kind].glyph);
      textIndex += 1;
    }
    for (let i = textIndex; i < this.unitTexts.length; i += 1) this.unitTexts[i]?.setVisible(false);
  }

  private renderMarks(): void {
    const g = this.markLayer;
    g.clear();
    const me = this.mySlot();
    const unit = this.selectedUnit();
    if (unit && unit.owner === me && this.state.phase === "play") {
      const center = this.centerOf(unit.q, unit.r);
      this.strokeHex(g, center.x, center.y, 0x111827, 2.5);
      if (this.myTurnNow() && !unit.acted) {
        const reach = unit.moved
          ? []
          : unitReach(this.state, [unit.q, unit.r], moveOf(this.state, unit), me);
        for (const p of reach) {
          const c = this.centerOf(p[0], p[1]);
          g.fillStyle(0x111827, 0.3);
          g.fillCircle(c.x, c.y, Math.max(2, this.hexSize * 0.12));
        }
        const range = UNITS[unit.kind].range;
        const vis = visibleNow(this.state, me);
        for (const target of this.state.units) {
          if (target.owner === me) continue;
          if (!vis[key(target.q, target.r)]) continue;
          if (hexDist([unit.q, unit.r], [target.q, target.r]) > range) continue;
          const c = this.centerOf(target.q, target.r);
          g.lineStyle(2.5, 0xef4444, 1);
          g.strokeCircle(c.x, c.y, this.hexSize * 0.52);
        }
        if (!unit.moved) {
          for (const p of reach) {
            const city = cityAt(this.state, key(p[0], p[1]));
            if (city && city.owner !== me) {
              const c = this.centerOf(p[0], p[1]);
              g.lineStyle(2, 0x10b981, 0.9);
              g.strokeCircle(c.x, c.y, this.hexSize * 0.52);
            }
          }
        }
      }
    }
    if (this.selected?.type === "city") {
      const city = cityAt(this.state, this.selected.key);
      if (city) {
        const center = this.centerOf(city.q, city.r);
        this.strokeHex(g, center.x, center.y, 0x111827, 2.5);
      }
    }
    if (this.hint) {
      const center = this.centerOf(this.hint.q, this.hint.r);
      g.lineStyle(2.5, HINT_COLOR, 1);
      g.strokeCircle(center.x, center.y, this.hexSize * 0.6);
    }
  }

  private renderCursor(): void {
    const g = this.cursorLayer;
    g.clear();
    if (!this.cursorKey) return;
    const cell = this.state.hexes[this.cursorKey];
    if (!cell) return;
    const center = this.centerOf(cell.q, cell.r);
    this.strokeDashedHex(g, center.x, center.y, CURSOR_COLOR, 2, 0.5);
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
    if (owner === null) return 0x64748b;
    if (owner === NEUTRAL) return 0x94a3b8;
    const player = this.state.players[owner];
    return player ? hexColor(FACTIONS[player.faction].color) : 0x94a3b8;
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
    this.unitTexts = [];
  };
}
