/**
 * Poly Tribes - Phaser square-map view and input. All rules live in
 * `logic.ts`, campaign data in `levels.ts` and progress in `session.ts`.
 * The shared GameShell owns the HUD chips, the touch pad and the
 * help/cheats/result dialogs, so this file only draws the board and
 * translates input into actions.
 */
import Phaser from "phaser";
import { h } from "../../app/dom";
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
import { bestFor, loadProgress, recordLoss, recordWin, rememberLevel } from "./session";
import type { CampaignProgress } from "./session";

/** Bottom strip kept clear for the shared touch pad. */
const PAD_RESERVE = 108;
/** Seconds the bot waits between turns. */
const BOT_DELAY = 0.55;
const ZOOMS: readonly number[] = [1, 1.4, 1.9, 2.5];
const BACKGROUND = 0x0b1220;
const SLOT_COLORS: readonly number[] = [0x4f8df0, 0xef6a5e];
const NEUTRAL_COLOR = 0xaeb6c2;
const TEXT_COLOR = "#e2e8f0";
const MUTED_COLOR = "#94a3b8";
const HINT_COLOR = 0xf59e0b;
const SELECT_COLOR = 0xf8fafc;
const ATTACK_COLOR = 0xef4444;
const MOVE_COLOR = 0xffffff;
const FOG_FILL = 0x141a24;
const FOG_LINE = 0x1f2937;
const TERRAIN_FILL: Record<string, number> = {
  ".": 0xe9efdb,
  f: 0xd6e4c0,
  m: 0xe2e5eb,
  w: 0xb9d9ee,
  F: 0xe9efdb,
  R: 0xe9efdb,
};

type Selection = { kind: "unit"; id: number } | { kind: "city"; x: number; y: number };
interface Point {
  x: number;
  y: number;
}

function glyphOf(kind: Unit["t"]): string {
  const spec = UNITS[kind];
  return spec.label.slice(0, 1).toUpperCase();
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
  private botClock = 0;
  private hudClock = 0;
  private dirty = true;

  private dragStart: { px: number; py: number; panX: number; panY: number } | null = null;
  private dragged = false;
  private padUnsubscribe: (() => void) | null = null;

  private tileLayer!: Phaser.GameObjects.Graphics;
  private entityLayer!: Phaser.GameObjects.Graphics;
  private markLayer!: Phaser.GameObjects.Graphics;
  private unitTexts: Phaser.GameObjects.Text[] = [];
  private headerText!: Phaser.GameObjects.Text;
  private infoText!: Phaser.GameObjects.Text;
  private toastText!: Phaser.GameObjects.Text;

  private cellSize = 24;
  private baseCell = 24;
  private viewX = 0;
  private viewY = 48;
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
    this.cameras.main.setBackgroundColor(BACKGROUND);
    this.tileLayer = this.add.graphics();
    this.entityLayer = this.add.graphics();
    this.markLayer = this.add.graphics();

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
    const button = (label: string, run: () => void): HTMLElement =>
      h("button", { class: "shell-button", type: "button", onclick: run }, label);
    const body = h(
      "div",
      {},
      h("p", {
        text: `Cheats are available in the campaign vs the bot. Stars: ${starsOf(this.state, 0)}.`,
      }),
      h(
        "div",
        { class: "shell-overlay-actions" },
        button("+25 Stars", () => {
          this.act({ type: "cheat", kind: "stars" }, true);
          this.openCheats();
        }),
        button("Reveal map", () => {
          this.act({ type: "cheat", kind: "reveal" }, true);
          this.openCheats();
        }),
        button("Refresh units", () => {
          this.act({ type: "cheat", kind: "refresh" }, true);
          this.openCheats();
        }),
        button("City level up", () => {
          this.act({ type: "cheat", kind: "level" }, true);
          this.openCheats();
        }),
        button("Smite enemy", () => {
          this.act({ type: "cheat", kind: "smite" }, true);
          this.openCheats();
        }),
      ),
      h(
        "div",
        { class: "shell-overlay-actions" },
        button("Hint", () => {
          this.shell.hideDialog("cheats");
          this.useHint();
        }),
        button("Previous level", () => this.startLevel(this.levelIndex - 1)),
        button("Next level", () => this.startLevel(this.levelIndex + 1)),
        button("Pick level...", () => {
          this.shell.hideDialog("cheats");
          this.openLevelPicker();
        }),
        button("Retry level", () => this.restartLevel()),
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

  private buildLevel(index: number): PolyState {
    return newState(levelFor(index));
  }

  private startLevel(index: number): void {
    this.levelIndex = Math.max(1, Math.floor(index) || 1);
    this.state = this.buildLevel(this.levelIndex);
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
    rememberLevel(this.progress, this.levelIndex);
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
    if (won) recordWin(this.progress, this.levelIndex, scoreOf(st, me));
    else recordLoss(this.progress, this.levelIndex);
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
      section("Stars & cities", [
        `Step on fruit (+${2} stars) or ruins (+${5} stars) - picked up automatically.`,
        "Step on an empty village/city to capture it. Neutral villages have no guard.",
        `Open City to train units (ready next turn) or build a Workshop (+1 level, max ${MAX_LEVEL}).`,
        "Open Tech to unlock new units and the Workshop.",
      ]),
      section("Combat", [
        "Wounded units hit weaker. Forest gives a x1.5 defence bonus.",
        "Survivors counter-attack when the attacker is in range - Archers (range 2) can strike without being hit back.",
        "Fog of war lifts around your units and cities.",
      ]),
      section("Desktop controls", [
        "Click to select/act \u00b7 right click / Esc cancels (Esc also pauses)",
        "WASD / Arrows move the cursor \u00b7 Enter / Space acts",
        "N next unit \u00b7 E end turn \u00b7 T tech \u00b7 K city \u00b7 I hint \u00b7 M levels",
        "H help \u00b7 C cheats \u00b7 P pause \u00b7 R restart \u00b7 +/\u2212 zoom",
      ]),
      section("Mobile controls", [
        "Tap a unit, then a highlighted tile or ring.",
        "Use the pad below the map: d-pad to move the cursor, NEXT, HINT, TECH, CITY and END.",
        "The ZOOM pad action cycles the map scale; drag the map when zoomed in.",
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
    const availW = Math.max(120, width - 16);
    const availH = Math.max(120, height - PAD_RESERVE - 64);
    const w = this.state.w;
    const hgt = this.state.h;
    this.baseCell = Math.max(8, Math.min(availW / w, availH / hgt));
    this.cellSize = this.baseCell * (ZOOMS[this.zoomIdx] ?? 1);
    this.boardW = w * this.cellSize;
    this.boardH = hgt * this.cellSize;
    this.viewW = availW;
    this.viewH = availH;
    this.viewX = (width - availW) / 2;
    this.viewY = 48;
    this.clampPan();
    if (this.headerText) {
      this.headerText.setPosition(width / 2, 5);
      this.headerText.setWordWrapWidth(Math.max(120, width - 24));
    }
    if (this.toastText) {
      this.toastText.setPosition(width / 2, 25);
      this.toastText.setWordWrapWidth(Math.max(120, width - 24));
    }
    if (this.infoText) {
      this.infoText.setPosition(12, height - PAD_RESERVE - 6);
      this.infoText.setWordWrapWidth(Math.max(120, width - 24));
    }
  }

  private clampPan(): void {
    if (this.boardW <= this.viewW) {
      this.panX = this.viewX + (this.viewW - this.boardW) / 2;
    } else {
      this.panX = clamp(this.panX, this.viewX + this.viewW - this.boardW, this.viewX);
    }
    if (this.boardH <= this.viewH) {
      this.panY = this.viewY + (this.viewH - this.boardH) / 2;
    } else {
      this.panY = clamp(this.panY, this.viewY + this.viewH - this.boardH, this.viewY);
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
    this.renderTiles();
    this.renderMarks();
    this.syncUnitTexts();
    this.setText(this.headerText, this.headerLine());
    this.setText(this.toastText, this.state.log[0] ?? "");
    this.setText(this.infoText, this.infoLine());
    this.dirty = false;
  }

  private setText(node: Phaser.GameObjects.Text, value: string): void {
    if (node.text !== value) node.setText(value);
  }

  private renderTiles(): void {
    const g = this.tileLayer;
    g.clear();
    const me = 0;
    for (let y = 0; y < this.state.h; y += 1) {
      for (let x = 0; x < this.state.w; x += 1) {
        const rect = this.tileRect(x, y);
        const cx = rect.x + rect.w / 2;
        const cy = rect.y + rect.h / 2;
        if (!isExplored(this.state, me, x, y)) {
          g.fillStyle(FOG_FILL, 1);
          g.fillRoundedRect(rect.x + 1, rect.y + 1, rect.w - 2, rect.h - 2, 4);
          g.lineStyle(1, FOG_LINE, 1);
          g.strokeRect(rect.x + 1, rect.y + 1, rect.w - 2, rect.h - 2);
          continue;
        }
        const ch = tileAt(this.state, x, y);
        g.fillStyle(TERRAIN_FILL[ch] ?? 0xe9efdb, 1);
        g.fillRoundedRect(rect.x + 1, rect.y + 1, rect.w - 2, rect.h - 2, 4);
        g.lineStyle(1, 0x000000, 0.08);
        g.strokeRect(rect.x + 1, rect.y + 1, rect.w - 2, rect.h - 2);
        this.drawTerrainIcon(g, ch, cx, cy, this.cellSize);

        const city = cityAt(this.state, x, y);
        if (city) this.drawCity(g, city, cx, cy, this.cellSize);
        const unit = unitAt(this.state, x, y);
        if (unit) this.drawUnit(g, unit, cx, cy, this.cellSize);
      }
    }
  }

  private drawTerrainIcon(
    g: Phaser.GameObjects.Graphics,
    ch: string,
    cx: number,
    cy: number,
    size: number,
  ): void {
    const s = size;
    if (ch === "f") {
      g.fillStyle(0x7ba368, 1);
      g.fillTriangle(cx - s * 0.3, cy + s * 0.22, cx - s * 0.1, cy - s * 0.22, cx + s * 0.1, cy + s * 0.22);
      g.fillStyle(0x6a9459, 1);
      g.fillTriangle(cx - s * 0.02, cy + s * 0.24, cx + s * 0.16, cy - s * 0.14, cx + s * 0.34, cy + s * 0.24);
    } else if (ch === "m") {
      g.fillStyle(0xa7b0bf, 1);
      g.fillTriangle(cx - s * 0.34, cy + s * 0.22, cx, cy - s * 0.28, cx + s * 0.34, cy + s * 0.22);
      g.fillStyle(0xf4f6f9, 1);
      g.fillTriangle(cx - s * 0.1, cy - s * 0.02, cx, cy - s * 0.28, cx + s * 0.1, cy - s * 0.02);
    } else if (ch === "w") {
      g.lineStyle(Math.max(1, s * 0.05), 0xffffff, 0.7);
      for (const row of [-0.12, 0.1]) {
        const yy = cy + s * row;
        g.beginPath();
        g.moveTo(cx - s * 0.3, yy);
        g.lineTo(cx - s * 0.1, yy - s * 0.07);
        g.lineTo(cx + s * 0.1, yy);
        g.lineTo(cx + s * 0.3, yy - s * 0.07);
        g.strokePath();
      }
    } else if (ch === "F") {
      g.fillStyle(0xe26d75, 1);
      g.fillCircle(cx - s * 0.16, cy - s * 0.04, s * 0.11);
      g.fillCircle(cx + s * 0.13, cy - s * 0.15, s * 0.11);
      g.fillCircle(cx + s * 0.08, cy + s * 0.15, s * 0.11);
    } else if (ch === "R") {
      g.fillStyle(0xcfc19b, 1);
      g.fillRect(cx - s * 0.32, cy - s * 0.2, s * 0.15, s * 0.45);
      g.fillRect(cx + s * 0.12, cy - s * 0.08, s * 0.15, s * 0.33);
    }
  }

  private drawCity(
    g: Phaser.GameObjects.Graphics,
    city: City,
    cx: number,
    cy: number,
    size: number,
  ): void {
    const s = size * 0.3;
    const color = this.ownerColor(city.owner);
    g.fillStyle(color, 1);
    g.fillTriangle(cx - s, cy + s * 0.1, cx, cy - s * 1.1, cx + s, cy + s * 0.1);
    g.fillStyle(0xd9b98c, 1);
    g.fillRect(cx - s * 0.72, cy + s * 0.1, s * 1.44, s * 0.85);
    g.fillStyle(0x6b4f33, 1);
    g.fillRect(cx - s * 0.2, cy + s * 0.45, s * 0.4, s * 0.5);
    if (city.cap) {
      g.lineStyle(Math.max(1, s * 0.12), 0x22303c, 1);
      g.lineBetween(cx, cy - s * 1.1, cx, cy - s * 1.9);
      g.fillStyle(color, 1);
      g.fillTriangle(cx, cy - s * 1.9, cx + s * 0.7, cy - s * 1.6, cx, cy - s * 1.3);
    }
    for (let i = 0; i < city.level; i += 1) {
      g.fillStyle(0xffffff, 1);
      g.fillCircle(cx - s * 0.5 + i * s * 0.5, cy + s * 1.15, Math.max(1.2, s * 0.14));
    }
  }

  private drawUnit(
    g: Phaser.GameObjects.Graphics,
    unit: Unit,
    cx: number,
    cy: number,
    size: number,
  ): void {
    const r = size * 0.28;
    const spent = unit.owner === 0 && unit.attacked;
    g.fillStyle(this.ownerColor(unit.owner), spent ? 0.55 : 1);
    g.fillCircle(cx, cy, r);
    g.lineStyle(Math.max(1.5, size * 0.05), 0x101826, spent ? 0.55 : 1);
    g.strokeCircle(cx, cy, r);
    const maxHp = UNITS[unit.t].hp;
    if (unit.hp < maxHp) {
      const frac = clamp(unit.hp / maxHp, 0, 1);
      const barW = size * 0.6;
      const barH = Math.max(2, size * 0.07);
      const barY = cy - r - barH - 2;
      g.fillStyle(0x0b1020, 0.7);
      g.fillRect(cx - barW / 2, barY, barW, barH);
      g.fillStyle(frac > 0.5 ? 0x3ecf8e : frac > 0.25 ? 0xf5b84f : 0xff5d52, 1);
      g.fillRect(cx - barW / 2, barY, barW * frac, barH);
    }
  }

  private syncUnitTexts(): void {
    const g = this.entityLayer;
    g.clear();
    let index = 0;
    for (const unit of this.state.units) {
      if (!isExplored(this.state, 0, unit.x, unit.y)) continue;
      const center = this.centerOf(unit.x, unit.y);
      let label = this.unitTexts[index];
      if (!label) {
        label = this.add
          .text(0, 0, "", {
            fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
            fontSize: "10px",
            fontStyle: "bold",
            color: "#ffffff",
          })
          .setOrigin(0.5);
        this.unitTexts.push(label);
      }
      const spent = unit.owner === 0 && unit.attacked;
      label
        .setVisible(true)
        .setPosition(center.x, center.y)
        .setFontSize(Math.max(8, Math.floor(this.cellSize * 0.34)))
        .setAlpha(spent ? 0.55 : 1);
      this.setText(label, glyphOf(unit.t));
      index += 1;
    }
    for (let i = index; i < this.unitTexts.length; i += 1) this.unitTexts[i]?.setVisible(false);
  }

  private renderMarks(): void {
    const g = this.markLayer;
    g.clear();
    const su = this.selectedUnit();
    if (su && su.owner === 0) {
      const rect = this.tileRect(su.x, su.y);
      g.lineStyle(2.5, SELECT_COLOR, 0.9);
      g.strokeRect(rect.x + 2, rect.y + 2, rect.w - 4, rect.h - 4);
      if (this.myTurnNow() && !su.attacked) {
        if (!su.moved) {
          for (const p of reachableTiles(this.state, su)) {
            const c = this.centerOf(p.x, p.y);
            g.fillStyle(MOVE_COLOR, 0.9);
            g.fillCircle(c.x, c.y, Math.max(2.5, this.cellSize * 0.09));
          }
        }
        for (const target of this.state.units) {
          if (target.owner === su.owner) continue;
          if (!isExplored(this.state, 0, target.x, target.y)) continue;
          if (dist(su.x, su.y, target.x, target.y) > UNITS[su.t].range) continue;
          const c = this.centerOf(target.x, target.y);
          g.lineStyle(2.5, ATTACK_COLOR, 1);
          g.strokeCircle(c.x, c.y, this.cellSize * 0.38);
        }
      }
    }
    if (this.selected?.kind === "city") {
      const rect = this.tileRect(this.selected.x, this.selected.y);
      g.lineStyle(2.5, SELECT_COLOR, 0.9);
      g.strokeRect(rect.x + 2, rect.y + 2, rect.w - 4, rect.h - 4);
    }
    if (this.hint) {
      const c = this.centerOf(this.hint.x, this.hint.y);
      g.lineStyle(3, HINT_COLOR, 1);
      g.strokeCircle(c.x, c.y, this.cellSize * 0.42);
    }
    if (this.showCursor) {
      const rect = this.tileRect(this.cursor.x, this.cursor.y);
      g.lineStyle(2, HINT_COLOR, 0.9);
      g.strokeRect(rect.x + 2, rect.y + 2, rect.w - 4, rect.h - 4);
    }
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
    if (owner === 0 || owner === 1) return SLOT_COLORS[owner] ?? NEUTRAL_COLOR;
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
    this.unitTexts = [];
  };
}
