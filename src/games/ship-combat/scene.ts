/*
 * Phaser view for Ship Combat. Rules and the simulation live in logic.ts /
 * session.ts; this file draws the dusk sea, port, ships, raiders,
 * projectiles and effects, and turns keyboard, pointer and touch-pad input into
 * the legacy solo controls. HUD, dialogs, pause and the pad come from GameShell.
 *
 * Visuals follow the project's retro OS 9x pixel kit: VGA teal water in flat
 * bands with dithered seams, beveled hulls with stamped towers, pixel tracers
 * and stepped bursts, and an in-arena instrument bar of sunken wells. Nothing
 * here feeds back into the simulation.
 */
import Phaser from "phaser";
import { h } from "../../app/dom";
import {
  DITHER,
  MIX,
  VGA,
  bevelRect,
  cartridge,
  ditherEllipse,
  ditherFill,
  ditherPolygon,
  fillPolygon,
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
import { cheatAction, cheatSection, cheatToggle, type CheatLevelNav } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import {
  CHEATS,
  H,
  SEA_W,
  SHIPS,
  SHIP_KEYS,
  SPECIAL_LABEL,
  WATER,
  W,
  type CheatId,
  type Cheats,
  type InputState,
  type PlayerState,
  type ShipKey,
  type SoloState,
  clamp,
} from "./logic";
import { shipThumb } from "./art";
import { CAMPAIGN_LEVELS, levelConfig, waveDefinition } from "./levels";
import { ShipCombatSession, type ShipResult } from "./session";

const C = cartridge("ship-combat");

/* Sky, sea and chrome, all VGA steps. */
const SKY = VGA.navy;
const SKY_DEEP = MIX.deepNavy;
const SKY_NIGHT = MIX.night;
const SEA = VGA.teal;
const SEA_DEEP = MIX.deepTeal;
const SEA_NAVY = VGA.navy;
const WAVE = VGA.cyan;
const FOAM = VGA.white;
const CHROME = VGA.silver;
const CHROME_LIGHT = VGA.white;
const CHROME_DARK = MIX.inkMuted;
const INK = VGA.black;

const HUD_INTERVAL_MS = 120;

/** VGA tones for one hull: base deck, lit edge, shaded keel and trim. */
interface HullTones {
  base: number;
  light: number;
  dark: number;
  trim: number;
}

const HULL: Record<ShipKey | "raider", HullTones> = {
  frigate: { base: VGA.cyan, light: VGA.white, dark: VGA.teal, trim: VGA.yellow },
  destroyer: { base: VGA.yellow, light: VGA.white, dark: VGA.olive, trim: VGA.red },
  submarine: { base: VGA.blue, light: VGA.cyan, dark: VGA.navy, trim: VGA.yellow },
  lsd: { base: VGA.magenta, light: VGA.white, dark: VGA.purple, trim: VGA.yellow },
  carrier: { base: VGA.lime, light: VGA.white, dark: VGA.green, trim: VGA.cyan },
  raider: { base: VGA.red, light: VGA.yellow, dark: VGA.maroon, trim: VGA.white },
};

/* ------------------------------- sprite art ------------------------------- */

/** 7x6 raider pennant. */
const FLAG_ROWS = [
  "KKKKKKK",
  "KWWWWWK",
  "KWKWKWK",
  "KWWWWWK",
  "KWKWKWK",
  "KKKKKKK",
] as const;
const FLAG_PALETTE = { K: VGA.black, W: VGA.white } as const;

/** 11x5 spotter plane, nose right. */
const PLANE_ROWS = [
  "........A..",
  "......WWA..",
  "WWWWWWWWWWW",
  "......WWA..",
  "........A..",
] as const;

/** 13x5 landing craft. */
const CRAFT_ROWS = [
  "KKKKKKKKKKKKK",
  "KHHHHHHHHHHHK",
  "KHLHHHHHHHLHK",
  "KHHHHHHHHHHHK",
  ".KKKKKKKKKKK.",
] as const;
const CRAFT_PALETTE = {
  K: VGA.black,
  H: VGA.gray,
  L: MIX.brownLight,
} as const;

/** Trims a label to the character budget of a well; the pixel font is fixed-width. */
function shorten(text: string, max: number): string {
  if (max < 3) return "";
  return text.length <= max ? text : `${text.slice(0, max - 2)}..`;
}

interface Projection {
  s: number;
  ox: number;
  oy: number;
}

export class ShipCombatScene extends Phaser.Scene {
  readonly session: ShipCombatSession;

  private readonly shell: GameShell;
  private seaG: Phaser.GameObjects.Graphics | null = null;
  private worldG: Phaser.GameObjects.Graphics | null = null;
  private screenG: Phaser.GameObjects.Graphics | null = null;
  private toastText: Phaser.GameObjects.Text | null = null;
  private offText: Phaser.GameObjects.Text | null = null;
  private hullText: Phaser.GameObjects.Text | null = null;
  private salvoText: Phaser.GameObjects.Text | null = null;
  private waveText: Phaser.GameObjects.Text | null = null;

  private projection: Projection = { s: 1, ox: 0, oy: 0 };
  private readonly keys = new Set<string>();
  private pointerFire = false;
  private padVisible = false;
  private started = false;
  private hudAccumulator = 0;
  private waveTime = 0;

  constructor(shell: GameShell) {
    super("ship-combat");
    this.shell = shell;
    this.session = new ShipCombatSession({
      onHud: () => this.updateHud(),
      onResult: (result) => this.showResult(result),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(MIX.night);
    this.seaG = this.add.graphics();
    this.worldG = this.add.graphics();
    this.screenG = this.add.graphics();

    this.toastText = this.add
      .text(0, 0, "", pixelTextStyle(14, hex(VGA.white), { bold: true }))
      .setOrigin(0.5)
      .setAlpha(0);
    this.offText = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(VGA.yellow), { bold: true }))
      .setOrigin(1, 0.5);
    this.hullText = this.add.text(0, 0, "", pixelTextStyle(12, hex(VGA.white))).setOrigin(0, 0);
    this.salvoText = this.add.text(0, 0, "", pixelTextStyle(12, hex(VGA.lime))).setOrigin(0, 0);
    this.waveText = this.add.text(0, 0, "", pixelTextStyle(12, hex(MIX.silverLight))).setOrigin(0, 0);

    this.padVisible = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
    this.shell.setPadsVisible(this.padVisible);
    this.layout();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.updateHud();
    this.showShipyard();

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.input.off("pointermove", this.handlePointerMove, this);
      this.input.off("pointerdown", this.handlePointerDown, this);
      this.input.off("pointerup", this.handlePointerUp, this);
      this.input.off("pointerupoutside", this.handlePointerUp, this);
      this.input.keyboard?.off("keydown", this.handleKeyDown, this);
      this.input.keyboard?.off("keyup", this.handleKeyUp, this);
    });
  }

  update(_time: number, delta: number): void {
    if (this.shell.isMainMenuOpen()) return;
    const dt = Math.min(0.1, delta / 1000);
    this.waveTime += dt;
    this.pollPad();
    const frozen = this.shell.isPaused() || this.shell.isDialogOpen();
    if (this.started && !frozen) this.session.advance(dt, this.buildInput());
    this.render();
    this.hudAccumulator += delta;
    if (this.hudAccumulator >= HUD_INTERVAL_MS) {
      this.hudAccumulator = 0;
      this.updateHud();
    }
  }

  /* ------------------------------ public API ------------------------------ */

  setPaused(paused: boolean): void {
    if (paused) {
      this.clearInput();
      this.scene.pause();
    } else {
      this.scene.resume();
    }
  }

  restartLevel(): void {
    this.shell.hideDialog("shipyard");
    this.shell.hideDialog("enemy");
    this.shell.hideDialog("result");
    this.shell.hideDialog("start");
    this.session.restart();
    this.started = true;
    this.clearInput();
    this.updateHud();
  }

  nextLevel(): void {
    this.shell.hideDialog("shipyard");
    this.shell.hideDialog("enemy");
    this.shell.hideDialog("result");
    this.session.next();
    this.started = true;
    this.clearInput();
    this.updateHud();
  }

  loadLevel(index: number): void {
    this.shell.hideDialog("shipyard");
    this.shell.hideDialog("enemy");
    this.shell.hideDialog("result");
    if (!this.session.load(index)) return;
    this.started = true;
    this.clearInput();
    this.updateHud();
  }

  /** Pause menu: wipe progress and start the campaign over. */
  newGame(): void {
    this.shell.hideDialog("shipyard");
    this.shell.hideDialog("enemy");
    this.shell.hideDialog("result");
    this.shell.hideDialog("start");
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.session.newGame();
    this.started = true;
    this.clearInput();
    this.updateHud();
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

  toLobby(): void {
    this.shell.hideDialog("result");
    this.started = false;
    this.session.toLobby();
    this.updateHud();
    this.showShipyard();
  }

  special(): void {
    if (!this.started || this.shell.isPaused() || this.shell.isDialogOpen()) return;
    this.session.special();
  }

  toggleCheat(id: CheatId): void {
    this.session.toggleCheat(id);
  }

  cheatHeal(): void {
    this.session.cheatAction("heal");
  }

  cheatSkip(): void {
    this.shell.hideDialog("cheats");
    this.shell.hideDialog("help");
    this.session.cheatAction("skip");
  }

  get cheats(): Cheats {
    return this.session.cheats;
  }

  get levelIndex(): number {
    return this.session.levelIndex;
  }

  /* -------------------------------- input -------------------------------- */

  private bindInput(): void {
    this.input.on("pointermove", this.handlePointerMove, this);
    this.input.on("pointerdown", this.handlePointerDown, this);
    this.input.on("pointerup", this.handlePointerUp, this);
    this.input.on("pointerupoutside", this.handlePointerUp, this);
    this.input.keyboard?.on("keydown", this.handleKeyDown, this);
    this.input.keyboard?.on("keyup", this.handleKeyUp, this);
    this.input.mouse?.disableContextMenu();
  }

  private handlePointerMove(pointer: Phaser.Input.Pointer): void {
    if (!this.started || this.shell.isPaused() || this.shell.isDialogOpen()) return;
    const st = this.session.state;
    if (st.phase !== "battle") return;
    const p = st.players[0];
    if (!p || p.dived) return;
    const world = this.toWorld(pointer.x, pointer.y);
    const angle = Math.atan2(WATER - 18 - world.y, world.x - p.x);
    if (angle > 0.05) this.session.aimAt(angle);
  }

  private handlePointerDown(pointer: Phaser.Input.Pointer): void {
    if (!this.started || this.shell.isPaused() || this.shell.isDialogOpen()) return;
    if (pointer.rightButtonDown()) {
      this.special();
      return;
    }
    this.pointerFire = true;
    this.handlePointerMove(pointer);
  }

  private handlePointerUp(): void {
    this.pointerFire = false;
  }

  private handleKeyDown(event: KeyboardEvent): void {
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const code = event.code;
    this.keys.add(code);
    if (event.repeat) return;

    if (this.shell.isDialogOpen("shipyard") && this.handleShipyardKey(event)) return;
    if (code === "KeyH") {
      event.preventDefault();
      this.toggleHelp();
      return;
    }
    if (code === "KeyC") {
      event.preventDefault();
      this.toggleCheats();
      return;
    }
    if (code === "Enter") {
      this.handleEnter();
      return;
    }
    if (this.shell.isDialogOpen() || this.shell.isPaused()) return;
    if (code === "KeyR") {
      event.preventDefault();
      this.restartLevel();
      return;
    }
    if (code === "KeyX" || code === "KeyK" || code === "ShiftLeft" || code === "ShiftRight") {
      event.preventDefault();
      this.special();
    }
  }

  /** Shipyard hotkeys: 1-5 pick a hull, Enter sets sail from the window itself. */
  private handleShipyardKey(event: KeyboardEvent): boolean {
    const slot = /^Digit([1-5])$/.exec(event.code);
    if (slot) {
      const key = SHIP_KEYS[Number(slot[1]) - 1];
      if (key) {
        event.preventDefault();
        this.session.selectShip(key);
        this.showShipyard();
      }
      return true;
    }
    if (event.code === "Enter" && !(document.activeElement instanceof HTMLButtonElement)) {
      event.preventDefault();
      this.startRun();
      return true;
    }
    return false;
  }

  private handleKeyUp(event: KeyboardEvent): void {
    this.keys.delete(event.code);
  }

  private handleEnter(): void {
    if (this.shell.isDialogOpen("result")) {
      if (this.session.state.phase === "cleared") this.nextLevel();
      else this.restartLevel();
      return;
    }
    if (this.shell.isDialogOpen()) return;
    if (!this.started) this.showShipyard();
  }

  private pollPad(): void {
    if (this.shell.consumePress(0, "special")) this.special();
  }

  private buildInput(): InputState {
    const key = (...codes: string[]): boolean => codes.some((code) => this.keys.has(code));
    return {
      l: key("KeyA", "ArrowLeft") || this.shell.isControlDown(0, "left"),
      r: key("KeyD", "ArrowRight") || this.shell.isControlDown(0, "right"),
      u: key("KeyW", "ArrowUp") || this.shell.isControlDown(0, "up"),
      d: key("KeyS", "ArrowDown") || this.shell.isControlDown(0, "down"),
      f: key("Space", "KeyF") || this.pointerFire || this.shell.isControlDown(0, "fire"),
    };
  }

  private clearInput(): void {
    this.keys.clear();
    this.pointerFire = false;
  }

  /* -------------------------------- dialogs -------------------------------- */

  /** Ship picker, laid out like the Airplane Combat hangar. */
  private showShipyard(): void {
    const session = this.session;
    const selected = session.ship;
    const spec = SHIPS[selected];
    const mission = session.unlocked;
    const missionLabel = mission > CAMPAIGN_LEVELS ? `ENDLESS ${mission - CAMPAIGN_LEVELS}` : `${mission}/${CAMPAIGN_LEVELS}`;
    const rows = SHIP_KEYS.map((key) => {
      const ship = SHIPS[key];
      const on = key === selected;
      const stat = (label: string, value: string): HTMLElement =>
        h("span", { class: "craft-stat" }, h("span", { class: "craft-stat-key", text: `${label} ` }), value);
      return h(
        "button",
        {
          class: `craft-row${on ? " selected" : ""}`,
          type: "button",
          "aria-pressed": on ? "true" : "false",
          onclick: () => {
            session.selectShip(key);
            this.showShipyard();
          },
        },
        shipThumb(key, HULL[key]),
        h("span", { class: "craft-name", text: ship.label }),
        h("span", { class: "craft-special", text: SPECIAL_LABEL[ship.special] }),
        stat("SPD", String(ship.spd)),
        stat("ARM", String(ship.armor)),
        stat("PWR", String(ship.gun)),
        stat("HP", String(ship.hp)),
        stat("RLD", ship.grate.toFixed(1)),
        h("span", { class: "craft-flag", "aria-hidden": on ? "false" : "true", text: on ? "SELECTED" : "" }),
      );
    });

    this.shell.showDialog("shipyard", {
      title: `Shipyard - ${levelConfig(mission).name}`,
      wide: true,
      body: h(
        "div",
        { class: "craft-picker" },
        h(
          "div",
          { class: "craft-meta" },
          h("span", {}, h("b", { text: "MISSION" }), ` ${missionLabel}`),
          h("span", {}, h("b", { text: "UNLOCKED" }), ` ${session.unlocked}`),
          h("span", {}, h("b", { text: "BEST" }), ` ${session.bestScore}`),
          h("span", {}, h("b", { text: "CLEARS" }), ` ${session.wins}`),
        ),
        h("p", { class: "craft-hint", text: "Pick a ship, inspect the raider fleet or set sail." }),
        h(
          "div",
          { class: "craft-table", role: "group", "aria-label": "Ships" },
          h(
            "div",
            { class: "craft-head", "aria-hidden": "true" },
            h("span", { text: "" }),
            h("span", { text: "Ship" }),
            h("span", { text: "Special" }),
            h("span", { text: "SPD" }),
            h("span", { text: "ARM" }),
            h("span", { text: "PWR" }),
            h("span", { text: "HP" }),
            h("span", { text: "RLD" }),
            h("span", { text: "Status" }),
          ),
          ...rows,
        ),
        h(
          "p",
          { class: "craft-note" },
          h("b", { text: "SELECTED" }),
          ` ${spec.label} · HULL ${spec.hp} · SPECIAL COOLDOWN ${spec.sCd}s · RELOAD ${spec.grate}s`,
        ),
      ),
      actions: [
        { label: "Raider fleet", onClick: () => this.showRaiderFleet() },
        { label: "Set sail", variant: "primary", onClick: () => this.startRun() },
      ],
    });
  }

  /** Enemy intel, mirroring the hangar's "Enemy fleet" window. */
  private showRaiderFleet(): void {
    const mission = this.session.unlocked;
    const wave = waveDefinition(mission, this.session.ship);
    this.shell.showDialog("enemy", {
      title: "Raider fleet",
      wide: true,
      body: h(
        "div",
        { class: "fleet-list" },
        h(
          "div",
          { class: "fleet-row" },
          shipThumb("raider", HULL.raider),
          h(
            "p",
            {},
            h("strong", { text: "Raider · SEA" }),
            h("span", { text: ` · HP ${wave.hp} · DMG ${wave.gun} · FIRE ${wave.rate.toFixed(2)}s · PTS ${20 + mission * 3}` }),
            h("span", { text: " · Closes to broadside range and arcs shells over the sea; the lead two carry torpedoes." }),
            wave.boss ? h("span", { text: " [BOSS]" }) : null,
          ),
        ),
        h("p", {
          text: `Mission ${mission} · ${wave.count} raider${wave.count === 1 ? "" : "s"}${wave.boss ? " + boss" : ""}${
            wave.torp > 0 ? ` · torpedo every ${wave.torp.toFixed(1)}s` : ""
          }.`,
        }),
      ),
      actions: [{ label: "Back to shipyard", variant: "primary", onClick: () => this.showShipyard() }],
    });
  }

  private startRun(): void {
    this.shell.hideDialog("shipyard");
    this.shell.hideDialog("enemy");
    this.shell.hideDialog("result");
    this.started = true;
    this.session.start(this.session.ship, this.session.unlocked);
    this.clearInput();
    this.updateHud();
  }

  toggleHelp(): void {
    if (this.shell.isDialogOpen("help")) {
      this.shell.hideDialog("help");
      return;
    }
    this.clearInput();
    this.shell.hideDialog("cheats");
    this.shell.showDialog("help", {
      title: "How to play - Ship Combat",
      wide: true,
      body: this.helpBody(),
      actions: [{ label: "Got it", variant: "primary" }],
    });
  }

  toggleCheats(): void {
    if (this.shell.isDialogOpen("cheats")) {
      this.shell.hideDialog("cheats");
      return;
    }
    if (this.shell.isDialogOpen("help")) return;
    this.clearInput();
    this.showCheatsDialog();
  }

  private showCheatsDialog(): void {
    this.shell.showCheats(() => {
      const cheats = this.session.cheats;
      return {
        note: "Solo only. Any cheat disables best-score saving for this run.",
        sections: [
          cheatSection("cheats", "Cheats", [
            ...CHEATS.map((cheat) =>
              cheatToggle(cheat.id, cheat.label, cheats[cheat.id], () =>
                this.session.toggleCheat(cheat.id),
              ),
            ),
            cheatAction("repair", "Full repair", () => this.cheatHeal()),
            cheatAction("clear", "Clear wave", () => this.cheatSkip()),
          ]),
        ],
      };
    });
  }

  private helpBody(): HTMLElement {
    const section = (title: string, items: string[]): HTMLElement =>
      h("div", {}, h("h3", { text: title }), h("ul", {}, items.map((item) => h("li", { text: item }))));

    return h(
      "div",
      {},
      section("Desktop", [
        "A/D or arrows - sail. W/S - aim up/down.",
        "Space or F (hold) - fire. X / Shift / right-click - special.",
        "Mouse move - aim. Hold left click - fire.",
        "Shipyard: 1-5 pick a ship, Enter set sail.",
        "H help - C cheats - P/Esc pause - R restart - Enter next/retry.",
      ]),
      section("Mobile", [
        "On-screen buttons: sail, aim, hold fire, special.",
        "Drag on the sea to aim, hold to fire.",
      ]),
      section("Rules", [
        "Sink every raider to clear the level. Bonus points and +20% hull repair between levels.",
        "Campaign: 100 handcrafted sea missions, then endless generated waters from level 101.",
        "A coin flip decides who fires the opening salvo.",
        "Shells arc over the sea; torpedoes run at the waterline and hit dived subs too.",
        "Dived subs are immune to shells and bombs - not to torpedoes.",
        "Using cheats disables best-score saving.",
      ]),
      section("Ships", SHIP_KEYS.map((key) => `${SHIPS[key].label}: ${SHIPS[key].blurb}.`)),
    );
  }

  private showResult(result: ShipResult): void {
    this.clearInput();
    this.updateHud();
    if (result.cleared) {
      const next = result.level + 1;
      const nextText = result.campaignComplete
        ? "Endless waters unlocked - level 101 and beyond."
        : `Next: level ${next} - ${levelConfig(next).name}.`;
      this.shell.showDialog("result", {
        title: result.campaignComplete ? "Campaign complete!" : `Level ${result.level} cleared`,
        wide: true,
        body: h(
          "div",
          {},
          h("p", {
            text: `${result.name} - score ${result.score} (best ${result.best})${result.newBest ? " - new best!" : ""}.`,
          }),
          h("p", {
            text: `+${this.session.state.lastBonus} bonus points - hull patched +20%. ${nextText}`,
          }),
          result.cheated ? h("p", { text: "Cheats were on: this clear does not count for the best score." }) : null,
        ),
        actions: [
          { label: "Replay", onClick: () => this.restartLevel() },
          {
            label: result.campaignComplete ? "Start endless" : "Next level",
            variant: "primary",
            onClick: () => this.nextLevel(),
          },
          { label: "Change ship", onClick: () => this.toLobby() },
        ],
      });
      return;
    }
    this.shell.showDialog("result", {
      title: "Sunk",
      wide: true,
      body: h(
        "div",
        {},
        h("p", { text: result.reason }),
        h("p", { text: `Score ${result.score} - best ${result.best}${result.newBest ? " - new best!" : ""}.` }),
      ),
      actions: [
        { label: "Retry", variant: "primary", onClick: () => this.restartLevel() },
        { label: "Change ship", onClick: () => this.toLobby() },
      ],
    });
  }

  /* -------------------------------- layout -------------------------------- */

  private layout(): void {
    const { width, height } = this.scale;
    const margin = 8;
    const padReserve = this.padVisible ? Math.min(170, height * 0.28) : 0;
    const availableW = Math.max(120, width - margin * 2);
    const availableH = Math.max(160, height - margin * 2 - padReserve);
    const s = clamp(Math.min(availableW / W, availableH / H), 0.1, 4);
    this.projection = {
      s,
      ox: width / 2 - (W * s) / 2,
      oy: margin + (availableH - H * s) / 2,
    };
  }

  private px(x: number): number {
    return Math.round(this.projection.ox + x * this.projection.s);
  }

  private py(y: number): number {
    return Math.round(this.projection.oy + y * this.projection.s);
  }

  private toWorld(px: number, py: number): { x: number; y: number } {
    const { s, ox, oy } = this.projection;
    return { x: (px - ox) / s + this.session.state.camX, y: (py - oy) / s };
  }

  /* ------------------------------- rendering ------------------------------- */

  private render(): void {
    this.drawSea();
    this.drawWorld();
    this.drawScreen();
    this.updateTexts();
  }

  /** Dusk sky, teal sea bands and drifting crests - flat steps, never a gradient. */
  private drawSea(): void {
    const g = this.seaG;
    if (!g) return;
    const { s } = this.projection;
    const left = this.px(0);
    const width = this.px(W) - left;
    const top = this.py(0);
    const waterY = this.py(WATER);
    const bottom = this.py(H);
    const cell = Math.max(1, Math.round(2 * s));
    g.clear();

    /* Sky: three flat VGA bands with dithered seams. */
    pixelRect(g, left, top, width, this.py(36) - top, SKY_NIGHT);
    ditherFill(g, left, this.py(36), width, Math.max(2, Math.round(4 * s)), SKY_NIGHT, SKY_DEEP, DITHER.check50, cell);
    pixelRect(g, left, this.py(40), width, this.py(96) - this.py(40), SKY_DEEP);
    ditherFill(g, left, this.py(96), width, Math.max(2, Math.round(4 * s)), SKY_DEEP, SKY, DITHER.check50, cell);
    pixelRect(g, left, this.py(100), width, waterY - this.py(100), SKY);

    /* Horizon haze, then the waterline. */
    ditherFill(g, left, waterY - Math.max(3, Math.round(8 * s)), width, Math.max(3, Math.round(8 * s)), SKY, SEA_NAVY, DITHER.check25, cell);
    pixelRect(g, left, waterY, width, 1, WAVE);

    /* Sea: teal bands with dithered seams, navy in the deep. */
    pixelRect(g, left, waterY, width, bottom - waterY, SEA);
    for (let y = WATER + 14; y < H - 18; y += 26) {
      ditherFill(g, left, this.py(y), width, Math.max(2, Math.round(3 * s)), SEA, SEA_DEEP, DITHER.check50, cell);
    }
    ditherFill(g, left, this.py(H - 18), width, Math.max(2, Math.round(3 * s)), SEA, SEA_DEEP, DITHER.check50, cell);
    pixelRect(g, left, this.py(H - 15), width, bottom - this.py(H - 15), SEA_DEEP);

    this.drawMoon(g);
    this.drawClouds(g);
    this.drawWaves(g);
  }

  private drawMoon(g: Phaser.GameObjects.Graphics): void {
    const { s } = this.projection;
    const x = this.px(505);
    const y = this.py(52);
    const r = Math.max(3, Math.round(13 * s));
    const cell = Math.max(1, Math.round(2 * s));
    ditherEllipse(g, x, y, r + Math.max(3, Math.round(7 * s)), r + Math.max(3, Math.round(7 * s)), MIX.inkMuted, {
      cellX: cell,
      cellY: cell,
    });
    pixelEllipse(g, x, y, r, r, VGA.silver);
    pixelEllipse(g, x - Math.round(r / 3), y - Math.round(r / 3), Math.max(1, Math.round(r / 2)), Math.max(1, Math.round(r / 2)), VGA.white);
    pixelRect(g, x + Math.round(r / 3), y, Math.max(1, Math.round(r / 4)), Math.max(1, Math.round(r / 4)), VGA.gray);
  }

  private drawClouds(g: Phaser.GameObjects.Graphics): void {
    const { s } = this.projection;
    const clouds: ReadonlyArray<readonly [number, number, number]> = [
      [70, 64, 88],
      [300, 104, 110],
      [430, 70, 60],
    ];
    for (const [cx, cy, cw] of clouds) {
      const x = this.px(cx);
      const y = this.py(cy);
      const w = Math.round(cw * s);
      const h = Math.max(2, Math.round(3 * s));
      pixelRect(g, x, y, w, h, MIX.deepNavy);
      pixelRect(g, x + Math.round(10 * s), y - Math.max(1, Math.round(2 * s)), w - Math.round(28 * s), h, MIX.deepNavy);
    }
  }

  /** Crest dashes in fixed 2px rows; each row drifts in whole steps. */
  private drawWaves(g: Phaser.GameObjects.Graphics): void {
    const { s } = this.projection;
    const h = Math.max(1, Math.round(1.5 * s));
    for (let i = 0; i < 4; i += 1) {
      const y = WATER + 22 + i * 30;
      const drift = Math.floor((this.waveTime * 10 + i * 19) % 64);
      for (let x = -64 + drift; x < W; x += 64) {
        const slot = Math.floor(x / 64);
        const len = 12 + ((((slot + i) % 3) + 3) % 3) * 6;
        pixelRect(g, this.px(x), this.py(y), Math.round(len * s), h, WAVE);
        pixelRect(g, this.px(x + 4), this.py(y + 2), Math.round((len - 6) * s), Math.max(1, Math.round(s)), SEA_DEEP);
        if (((slot + i) % 5 + 5) % 5 === 0) {
          pixelRect(g, this.px(x + len - 6), this.py(y), Math.round(4 * s), h, FOAM);
        }
      }
    }
  }

  private drawWorld(): void {
    const g = this.worldG;
    if (!g) return;
    const st = this.session.state;
    const sx = (x: number): number => this.px(x - st.camX);
    g.clear();

    this.drawPort(g, sx);
    if (st.phase === "lobby") {
      this.drawShip(g, sx(110), this.py(WATER), this.session.ship);
      return;
    }

    for (const foe of st.foes) {
      if (foe.hp <= 0) continue;
      const fx = sx(foe.x);
      if (fx < -80 || fx > this.px(W) + 80) continue;
      this.drawShip(g, fx, this.py(WATER), "raider", Boolean(foe.boss));
      this.drawTurret(g, fx, foe.aim, true);
      this.drawHpBar(g, fx, this.py(WATER - 40), (foe.boss ? 72 : 52) * this.projection.s, foe.hp / foe.maxHp, C.danger);
    }

    const me = st.players[0];
    if (me && me.hp > 0) this.drawPlayer(g, sx(me.x), me);

    this.drawShells(g, st, sx);
    this.drawTorpedoes(g, st, sx);
    this.drawCharges(g, st, sx);
    this.drawCrafts(g, st, sx);
    this.drawPlanes(g, st, sx);
    this.drawEffects(g, st, sx);
  }

  /** Naval base: beveled quay, striped lighthouse with a stepped beam, signal mast. */
  private drawPort(g: Phaser.GameObjects.Graphics, sx: (x: number) => number): void {
    const { s } = this.projection;
    const y = this.py(WATER);
    const quayTop = y - Math.round(10 * s);
    const edge = Math.max(1, Math.round(2 * s));

    bevelRect(g, sx(0), quayTop, Math.round(150 * s), Math.round(12 * s), {
      fill: MIX.brown,
      light: MIX.brownLight,
      dark: MIX.deepMaroon,
      thickness: edge,
    });
    for (const x of [14, 52, 90, 128]) {
      pixelRect(g, sx(x), y + Math.round(2 * s), Math.max(2, Math.round(4 * s)), Math.round(44 * s), MIX.deepMaroon);
      pixelRect(g, sx(x), y + Math.round(2 * s), Math.max(1, Math.round(s)), Math.round(44 * s), MIX.deepOlive);
    }

    /* Lighthouse: capped tower, lamp room, blinking stepped beam. */
    const lx = sx(120);
    const top = y - Math.round(72 * s);
    const half = Math.max(2, Math.round(5 * s));
    const stripe = Math.max(8, Math.round(12 * s));
    const stripeH = Math.max(3, Math.round(5 * s));
    pixelRect(g, lx - half, top, half * 2, quayTop - top, VGA.white);
    for (let yy = top; yy < quayTop; yy += stripe) {
      pixelRect(g, lx - half, yy, half * 2, Math.min(stripeH, quayTop - yy), VGA.red);
    }
    const ink = Math.max(1, Math.round(s));
    pixelRect(g, lx - half, top, ink, quayTop - top, INK);
    pixelRect(g, lx + half - ink, top, ink, quayTop - top, INK);

    const lampW = Math.max(4, Math.round(8 * s));
    const lampH = Math.max(3, Math.round(7 * s));
    pixelRect(g, lx - Math.round(lampW / 2), top - lampH, lampW, lampH, INK);
    const lit = Math.floor(this.waveTime) % 2 === 0;
    pixelRect(g, lx - Math.round(lampW / 2) + 1, top - lampH + 1, lampW - 2, lampH - 2, lit ? VGA.yellow : MIX.deepOlive);
    fillPolygon(
      g,
      [
        [lx - lampW, top - lampH],
        [lx + lampW, top - lampH],
        [lx, top - lampH - Math.max(3, Math.round(5 * s))],
      ],
      VGA.red,
    );

    if (Math.floor(this.waveTime * 0.8) % 2 === 0) {
      const dir = Math.floor(this.waveTime * 0.4) % 2 === 0 ? 1 : -1;
      const end = lx + dir * Math.round(150 * s);
      ditherPolygon(
        g,
        [
          [lx + dir * 2, top - lampH + 2],
          [lx + dir * 2, top - 1],
          [end, top + Math.round(10 * s)],
          [end, top - Math.round(10 * s)],
        ],
        VGA.yellow,
        {
          rowStep: Math.max(2, Math.round(4 * s)),
          period: Math.max(4, Math.round(8 * s)),
          duty: Math.max(2, Math.round(3 * s)),
        },
      );
    }

    /* Signal mast and pennant at the quay's end. */
    const mastX = sx(146);
    const mastTop = y - Math.round(58 * s);
    pixelRect(g, mastX, mastTop, edge, y - mastTop, MIX.inkMuted);
    fillPolygon(
      g,
      [
        [mastX, mastTop],
        [mastX + Math.round(14 * s), mastTop + Math.round(5 * s)],
        [mastX, mastTop + Math.round(10 * s)],
      ],
      C.danger,
    );
  }

  private drawPlayer(g: Phaser.GameObjects.Graphics, x: number, p: PlayerState): void {
    const { s } = this.projection;
    if (p.ship === "submarine") {
      this.drawSub(g, x, this.py(WATER), p.dived);
    } else {
      this.drawShip(g, x, this.py(WATER), p.ship);
      this.drawTurret(g, x, p.aim, false);
    }
    this.drawHpBar(g, x, this.py(WATER - 46), 60 * s, p.hp / p.maxHp, VGA.lime);

    if (!p.dived && this.session.state.phase === "battle" && p.ship !== "submarine") {
      const y = this.py(WATER - 18);
      const cos = Math.cos(p.aim);
      const sin = Math.sin(p.aim);
      const mx = x + cos * 42 * s;
      const my = y - sin * 38 * s;
      for (let i = 0; i < 5; i += 1) {
        const t0 = i / 5;
        const t1 = t0 + 0.5 / 5;
        pixelLine(
          g,
          Math.round(mx + cos * 54 * s * t0),
          Math.round(my - sin * 54 * s * t0),
          Math.round(mx + cos * 54 * s * t1),
          Math.round(my - sin * 54 * s * t1),
          VGA.yellow,
          1,
        );
      }
    }
  }

  /** Chunky hull: integer polygon, light deck edge, dark keel, stamped fittings. */
  private drawShip(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    type: ShipKey | "raider",
    boss = false,
  ): void {
    const { s } = this.projection;
    const raider = type === "raider";
    const tones = raider ? HULL.raider : HULL[type];
    const halfLen = Math.round(
      (boss ? 48 : raider ? 27 : type === "carrier" ? 44 : type === "lsd" ? 38 : 31) * s,
    );
    const deck = y - Math.round(7 * s);
    const keel = y + Math.round(9 * s);
    const stern = x - halfLen;
    const bow = x + halfLen;
    const cut = Math.round(9 * s);
    const edge = Math.max(1, Math.round(2 * s));

    /* Wake: stepped foam trailing the stern. */
    for (let i = 0; i < 4; i += 1) {
      const wx = stern - Math.round((5 + i * 7) * s);
      const wy = y + Math.round((2 + (i % 2) * 2) * s);
      pixelRect(g, wx, wy, Math.max(2, Math.round(6 * s)), Math.max(1, Math.round(s)), i % 2 === 0 ? FOAM : WAVE);
    }

    /* Hull: rasterised polygon with a lit deck line and a shaded keel. */
    fillPolygon(
      g,
      [
        [stern, deck],
        [bow - cut, deck],
        [bow, deck + Math.round(4 * s)],
        [bow - Math.round(8 * s), keel],
        [stern + Math.round(6 * s), keel],
        [stern, keel - Math.round(5 * s)],
      ],
      tones.base,
    );
    pixelLine(g, stern, deck, bow - cut, deck, tones.light, edge);
    pixelLine(g, stern + Math.round(6 * s), keel, bow - Math.round(8 * s), keel, tones.dark, edge);
    pixelLine(g, stern, deck, stern, keel - Math.round(5 * s), tones.light, 1);

    /* Waterline foam dashes. */
    const shift = Math.floor(this.waveTime * 8) % Math.max(6, Math.round(9 * s));
    for (let fx = stern + shift; fx < bow - Math.round(6 * s); fx += Math.max(6, Math.round(9 * s))) {
      pixelRect(g, fx, y + Math.round(3 * s), Math.max(2, Math.round(4 * s)), Math.max(1, Math.round(s)), FOAM);
    }

    if (raider) {
      fillPolygon(
        g,
        [
          [bow - Math.round(6 * s), deck + Math.round(2 * s)],
          [bow + Math.round(5 * s), deck + Math.round(4 * s)],
          [bow - Math.round(4 * s), deck + Math.round(7 * s)],
        ],
        tones.light,
      );
      this.drawRaiderTop(g, x, deck, boss);
      return;
    }
    this.drawShipTop(g, x, deck, type, tones);
  }

  private drawRaiderTop(g: Phaser.GameObjects.Graphics, x: number, deck: number, boss: boolean): void {
    const { s } = this.projection;
    const sailW = Math.round((boss ? 18 : 12) * s);
    const sailH = Math.round((boss ? 16 : 12) * s);
    const sailX = x - Math.round(sailW * 0.6);
    bevelRect(g, sailX, deck - sailH, sailW, sailH, {
      fill: MIX.deepMaroon,
      light: VGA.red,
      dark: INK,
      thickness: Math.max(1, Math.round(1.5 * s)),
    });
    pixelRect(g, sailX + Math.round(2 * s), deck - sailH + Math.round(2 * s), Math.max(2, Math.round(3 * s)), Math.max(2, Math.round(2 * s)), VGA.yellow);
    const mastX = sailX + Math.round(sailW / 2);
    const mastTop = deck - sailH - Math.round(12 * s);
    pixelRect(g, mastX, mastTop, Math.max(1, Math.round(2 * s)), deck - sailH - mastTop, MIX.inkMuted);
    stampSprite(g, FLAG_ROWS, FLAG_PALETTE, mastX + Math.round(5 * s), mastTop + Math.round(5 * s), s >= 1.5 ? 2 : 1);
  }

  private drawShipTop(
    g: Phaser.GameObjects.Graphics,
    x: number,
    deck: number,
    type: ShipKey,
    tones: HullTones,
  ): void {
    const { s } = this.projection;
    const edge = Math.max(1, Math.round(1.5 * s));

    /* Bridge with a lit window, funnel and stepped smoke. */
    const towerW = Math.round((type === "carrier" ? 18 : type === "lsd" ? 16 : 12) * s);
    const towerH = Math.round((type === "carrier" ? 10 : 8) * s);
    const towerX = x - Math.round((type === "carrier" ? 16 : 8) * s);
    bevelRect(g, towerX, deck - towerH, towerW, towerH, {
      fill: tones.base,
      light: tones.light,
      dark: tones.dark,
      thickness: edge,
    });
    pixelRect(g, towerX + Math.round(2 * s), deck - towerH + Math.round(2 * s), Math.max(2, Math.round(3 * s)), Math.max(2, Math.round(2 * s)), VGA.yellow);

    const funnelX = towerX + towerW + Math.round(3 * s);
    const funnelH = Math.round(6 * s);
    bevelRect(g, funnelX, deck - funnelH, Math.max(3, Math.round(5 * s)), funnelH, {
      fill: tones.dark,
      light: tones.light,
      dark: INK,
      thickness: 1,
    });
    const phase = Math.floor(this.waveTime * 3) % 3;
    for (let i = 0; i < 3; i += 1) {
      const step = (phase + i) % 3;
      ditherEllipse(
        g,
        funnelX + Math.round(2 * s) + Math.round(step * 2 * s),
        deck - funnelH - Math.round((2 + i * 3 + step) * s),
        Math.max(1, Math.round((2 + step) * s)),
        Math.max(1, Math.round((1 + step) * s)),
        VGA.gray,
        { cellX: 2, cellY: 2 },
      );
    }

    /* Mast and pennant in the ship's trim colour. */
    const mastX = x + Math.round((type === "carrier" ? 6 : 14) * s);
    const mastTop = deck - Math.round(18 * s);
    pixelRect(g, mastX, mastTop, Math.max(1, Math.round(s)), deck - mastTop, MIX.inkMuted);
    fillPolygon(
      g,
      [
        [mastX + 1, mastTop],
        [mastX + Math.round(8 * s), mastTop + Math.round(2 * s)],
        [mastX + 1, mastTop + Math.round(5 * s)],
      ],
      tones.trim,
    );

    if (type === "carrier") {
      pixelRect(g, x - Math.round(42 * s), deck - Math.round(3 * s), Math.round(70 * s), Math.round(3 * s), tones.dark);
      for (let i = 0; i < 6; i += 1) {
        pixelRect(g, x - Math.round(38 * s) + Math.round(i * 11 * s), deck - Math.round(2 * s), Math.round(5 * s), Math.max(1, Math.round(s)), VGA.white);
      }
    } else if (type === "lsd") {
      pixelRect(g, x - Math.round(36 * s), deck - Math.round(4 * s), Math.round(22 * s), Math.round(3 * s), MIX.deepGray);
      pixelLine(g, x + Math.round(28 * s), deck, x + Math.round(36 * s), deck - Math.round(8 * s), tones.light, edge);
    } else if (type === "destroyer") {
      bevelRect(g, x + Math.round(14 * s), deck - Math.round(5 * s), Math.round(9 * s), Math.round(5 * s), {
        fill: MIX.inkMuted,
        light: VGA.silver,
        dark: INK,
        thickness: 1,
      });
    } else if (type === "frigate") {
      pixelRect(g, mastX - Math.round(3 * s), mastTop - Math.round(3 * s), Math.max(2, Math.round(6 * s)), Math.max(1, Math.round(2 * s)), VGA.silver);
    }
  }

  private drawSub(g: Phaser.GameObjects.Graphics, x: number, y: number, dived: boolean): void {
    const { s } = this.projection;
    const tones = HULL.submarine;
    if (dived) {
      const px = Math.max(1, Math.round(s));
      pixelRect(g, x - px, y - Math.round(24 * s), px * 2, Math.round(20 * s), VGA.silver);
      pixelRect(g, x - Math.round(4 * s), y - Math.round(24 * s), Math.max(3, Math.round(8 * s)), Math.max(1, Math.round(2 * s)), VGA.silver);
      ditherEllipse(g, x, y + Math.round(2 * s), Math.round(22 * s), Math.round(5 * s), WAVE, {
        cellX: Math.max(2, Math.round(3 * s)),
        cellY: Math.max(1, Math.round(2 * s)),
      });
      return;
    }
    const hullY = y + Math.round(2 * s);
    pixelEllipse(g, x, hullY, Math.round(26 * s), Math.round(7 * s), tones.base);
    pixelEllipseOutline(g, x, hullY, Math.round(26 * s), Math.round(7 * s), tones.dark, Math.max(1, Math.round(2 * s)));
    pixelRect(g, x - Math.round(6 * s), y - Math.round(8 * s), Math.round(12 * s), Math.round(8 * s), tones.base);
    pixelRect(g, x - Math.round(6 * s), y - Math.round(8 * s), Math.round(12 * s), Math.max(1, Math.round(s)), tones.light);
    pixelRect(g, x - Math.round(1 * s), y - Math.round(20 * s), Math.max(1, Math.round(2 * s)), Math.round(12 * s), VGA.silver);
    pixelRect(g, x - Math.round(4 * s), y - Math.round(20 * s), Math.round(7 * s), Math.max(1, Math.round(2 * s)), VGA.silver);
    fillPolygon(
      g,
      [
        [x + 1, y - Math.round(20 * s)],
        [x + Math.round(8 * s), y - Math.round(18 * s)],
        [x + 1, y - Math.round(16 * s)],
      ],
      tones.trim,
    );
  }

  /** Stepped turret: pixel barrel, muzzle block, beveled mount. */
  private drawTurret(g: Phaser.GameObjects.Graphics, x: number, aim: number, flip: boolean): void {
    const { s } = this.projection;
    const pivotY = this.py(WATER - 18);
    const dir = flip ? -1 : 1;
    const bx = Math.round(x + dir * Math.cos(aim) * 20 * s);
    const by = Math.round(pivotY - Math.sin(aim) * 20 * s);
    pixelLine(g, Math.round(x), pivotY, bx, by, VGA.silver, Math.max(2, Math.round(2.5 * s)));
    pixelRect(g, bx - Math.max(1, Math.round(s)), by - Math.max(1, Math.round(s)), Math.max(2, Math.round(3 * s)), Math.max(2, Math.round(3 * s)), VGA.white);
    const bw = Math.max(6, Math.round(10 * s));
    const bh = Math.max(4, Math.round(6 * s));
    bevelRect(g, Math.round(x) - Math.round(bw / 2), pivotY - Math.round(bh / 2), bw, bh, {
      fill: MIX.inkMuted,
      light: VGA.silver,
      dark: INK,
      thickness: 1,
    });
  }

  /** Segmented HP track in a sunken well; the fill steps green to amber to red. */
  private drawHpBar(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    w: number,
    frac: number,
    color: number,
  ): void {
    const { s } = this.projection;
    const width = Math.max(10, Math.round(w));
    const h = Math.max(5, Math.round(6 * s));
    const bx = Math.round(x - width / 2);
    const by = Math.round(y);
    wellRect(g, bx, by, width, h, INK, { light: CHROME, dark: CHROME_DARK, thickness: 1 });
    const seg = Math.max(2, Math.round(3 * s));
    const gap = 1;
    const count = Math.max(1, Math.floor((width - 4 + gap) / (seg + gap)));
    const filled = Math.round(clamp(frac, 0, 1) * count);
    const tone = frac > 0.5 ? color : frac > 0.25 ? VGA.yellow : VGA.red;
    for (let i = 0; i < count; i += 1) {
      pixelRect(g, bx + 2 + i * (seg + gap), by + 2, seg, h - 4, i < filled ? tone : MIX.deepGray);
    }
  }

  private drawShells(g: Phaser.GameObjects.Graphics, st: SoloState, sx: (x: number) => number): void {
    const { s } = this.projection;
    for (const sh of st.shells) {
      const color = sh.who === 0 ? VGA.yellow : VGA.red;
      const x = sx(sh.x);
      const y = this.py(sh.y);
      const len = Math.hypot(sh.vx, sh.vy) || 1;
      const tail = Math.round(14 * s);
      pixelLine(
        g,
        Math.round(x - (sh.vx / len) * tail),
        Math.round(y - (sh.vy / len) * tail),
        Math.round(x),
        Math.round(y),
        color,
        Math.max(1, Math.round(1.5 * s)),
      );
      const head = Math.max(2, Math.round((sh.bomb ? 4 : 3) * s));
      pixelRect(g, Math.round(x) - Math.floor(head / 2), Math.round(y) - Math.floor(head / 2), head, head, sh.bomb ? VGA.white : color);
      if (sh.bomb) pixelRect(g, Math.round(x) - 1, Math.round(y) - 1, 2, 2, VGA.black);
    }
  }

  private drawTorpedoes(g: Phaser.GameObjects.Graphics, st: SoloState, sx: (x: number) => number): void {
    const { s } = this.projection;
    const y = this.py(WATER + 16);
    const h = Math.max(2, Math.round(2 * s));
    for (const tp of st.torps) {
      const color = tp.who === 0 ? WAVE : VGA.red;
      const dir = tp.vx < 0 ? -1 : 1;
      const x = Math.round(sx(tp.x));
      for (let i = 1; i <= 5; i += 1) {
        const wakeX = x - dir * Math.round((4 + i * 6) * s);
        pixelRect(g, wakeX, y + (i % 2), Math.max(2, Math.round(4 * s)), 1, i % 2 === 0 ? FOAM : WAVE);
      }
      pixelRect(g, x - Math.max(1, Math.round(2 * s)), y - 1, Math.max(3, Math.round(5 * s)), h + 1, color);
      pixelRect(g, x + (dir > 0 ? Math.round(3 * s) : -Math.round(3 * s)), y - 1, Math.max(1, Math.round(2 * s)), h + 1, VGA.white);
    }
  }

  private drawCharges(g: Phaser.GameObjects.Graphics, st: SoloState, sx: (x: number) => number): void {
    const { s } = this.projection;
    for (const c of st.charges) {
      const x = Math.round(sx(c.x));
      const y = Math.round(this.py(c.y));
      const w = Math.max(4, Math.round(6 * s));
      const h = Math.max(6, Math.round(8 * s));
      pixelRect(g, x - Math.floor(w / 2), y - Math.floor(h / 2), w, h, MIX.inkMuted);
      pixelRect(g, x - Math.floor(w / 2), y - Math.floor(h / 2), w, 1, VGA.silver);
      pixelRect(g, x - Math.floor(w / 2), y - 1, w, Math.max(1, Math.round(2 * s)), VGA.yellow);
      const spark = Math.floor(this.waveTime * 8) % 2 === 0;
      pixelRect(g, x - 1, y - Math.floor(h / 2) - 3, 2, 2, spark ? VGA.yellow : VGA.red);
    }
  }

  private drawCrafts(g: Phaser.GameObjects.Graphics, st: SoloState, sx: (x: number) => number): void {
    const { s } = this.projection;
    const scale = s >= 0.8 ? 2 : 1;
    for (const cr of st.crafts) {
      stampSprite(g, CRAFT_ROWS, CRAFT_PALETTE, Math.round(sx(cr.x)), this.py(WATER) - Math.round(2 * s), scale);
    }
  }

  private drawPlanes(g: Phaser.GameObjects.Graphics, st: SoloState, sx: (x: number) => number): void {
    const { s } = this.projection;
    const scale = s >= 0.8 ? 2 : 1;
    for (const pl of st.planes) {
      const dir = pl.vx < 0 ? -1 : 1;
      const rows = dir < 0 ? PLANE_ROWS.map((row) => [...row].reverse().join("")) : PLANE_ROWS;
      const palette = { W: pl.who === 0 ? VGA.lime : VGA.red, A: VGA.white };
      stampSprite(g, rows, palette, Math.round(sx(pl.x)), Math.round(this.py(pl.y)), scale);
    }
  }

  /** Stepped rings and chunky debris instead of smooth expanding circles. */
  private drawEffects(g: Phaser.GameObjects.Graphics, st: SoloState, sx: (x: number) => number): void {
    const { s } = this.projection;
    const step = Math.max(1, Math.round(4 * s));
    for (const f of st.effects) {
      if (f.kind === "flash") continue;
      const p = clamp(f.t / 0.55, 0, 1);
      const base = f.kind === "splash" ? 4 : f.kind === "muzzle" ? 3 : 8;
      const grow = f.kind === "splash" ? 14 : f.kind === "muzzle" ? 8 : 28;
      const radius = Math.max(step, Math.round(((base + grow * p) * s) / step) * step);
      const color = p < 0.5 ? snapToPalette(f.color) : p < 0.75 ? VGA.white : VGA.silver;
      const x = Math.round(sx(f.x));
      const y = Math.round(this.py(f.y));

      if (f.kind === "muzzle") {
        pixelRect(g, x - radius, y - 1, radius * 2, 2, color);
        pixelRect(g, x - 1, y - radius, 2, radius * 2, color);
        continue;
      }

      pixelEllipseOutline(g, x, y, radius, Math.max(2, Math.round(radius * 0.5)), color, Math.max(1, Math.round(2 * s)));
      if (f.kind === "boom") {
        ditherEllipse(g, x, y, Math.max(2, radius - step), Math.max(2, Math.round(radius * 0.5) - step), p < 0.4 ? VGA.yellow : VGA.red, {
          cellX: step,
          cellY: step,
        });
        for (let i = 0; i < 5; i += 1) {
          const a = i * 1.3 + f.x;
          pixelRect(
            g,
            x + Math.round(Math.cos(a) * radius * 1.3),
            y + Math.round(Math.sin(a) * radius * 0.8),
            2,
            2,
            i % 2 === 0 ? VGA.yellow : VGA.white,
          );
        }
      } else {
        const tick = Math.max(1, Math.round(2 * s));
        for (let i = -2; i <= 2; i += 1) {
          pixelRect(g, x + i * Math.round(radius * 0.5), y - Math.round((i % 2) * tick * 2), tick, tick, FOAM);
        }
      }
    }
  }

  private drawScreen(): void {
    const g = this.screenG;
    if (!g) return;
    const { s } = this.projection;
    const st = this.session.state;
    g.clear();

    /* Damage flash: a stepped red frame, quantised to quarter steps. */
    let flash = 0;
    for (const f of st.effects) if (f.kind === "flash") flash = Math.max(flash, Math.max(0, 1 - f.t / 0.35));
    if (flash > 0) {
      const alpha = (Math.ceil(flash * 4) / 4) * 0.6;
      const t = Math.max(2, Math.round(5 * s));
      g.fillStyle(VGA.red, alpha);
      g.fillRect(this.px(0), this.py(0), this.px(W) - this.px(0), t);
      g.fillRect(this.px(0), this.py(H) - t, this.px(W) - this.px(0), t);
      g.fillRect(this.px(0), this.py(0), t, this.py(H) - this.py(0));
      g.fillRect(this.px(W) - t, this.py(0), t, this.py(H) - this.py(0));
    }

    this.drawInstrumentBar(g);

    if (st.phase !== "battle" && st.phase !== "sailing") {
      this.offText?.setText("");
      return;
    }

    let ahead = 0;
    for (const foe of st.foes) if (foe.hp > 0 && foe.x - st.camX > W - 16) ahead += 1;
    this.offText?.setText(ahead > 0 ? String(ahead) : "").setPosition(this.px(608), this.py(WATER - 62));
    if (ahead > 0) {
      const ax = this.px(616);
      const ay = this.py(WATER - 68);
      const dot = Math.max(2, Math.round(3 * s));
      for (let i = -3; i <= 3; i += 1) {
        pixelRect(g, ax + (3 - Math.abs(i)) * dot, ay + i * dot, dot, dot, VGA.yellow);
      }
    }

    this.drawMinimap(g);
  }

  /** Silver instrument bar: hull, salvo and wave wells, all sunken. */
  private drawInstrumentBar(g: Phaser.GameObjects.Graphics): void {
    const { s } = this.projection;
    const st = this.session.state;
    const me = st.players[0];
    const x = this.px(10);
    const y = this.py(8);
    const w = Math.max(120, this.px(W - 10) - x);
    const h = Math.max(26, Math.round(34 * s));

    hardShadow(g, x, y, w, h, 2);
    bevelRect(g, x, y, w, h, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: Math.max(1, Math.round(2 * s)),
    });

    const pad = Math.max(2, Math.round(4 * s));
    const gap = Math.max(2, Math.round(3 * s));
    const innerX = x + pad;
    const innerY = y + pad;
    const innerW = w - pad * 2;
    const innerH = h - pad * 2;
    const hullW = Math.round(innerW * 0.3);
    const salvoW = Math.round(innerW * 0.3);
    const waveW = innerW - hullW - salvoW - gap * 2;
    const wells = [
      { x: innerX, y: innerY, w: hullW, h: innerH },
      { x: innerX + hullW + gap, y: innerY, w: salvoW, h: innerH },
      { x: innerX + hullW + salvoW + gap * 2, y: innerY, w: waveW, h: innerH },
    ];
    for (const well of wells) {
      wellRect(g, well.x, well.y, well.w, well.h, INK, {
        light: CHROME_DARK,
        dark: CHROME_LIGHT,
        thickness: 1,
      });
    }

    const barH = Math.max(3, Math.round(5 * s));
    const barY = innerY + innerH - barH - Math.max(2, Math.round(3 * s));
    const hull = wells[0]!;
    const hullFrac = me ? clamp(me.hp / Math.max(1, me.maxHp), 0, 1) : 0;
    this.drawMeter(g, hull.x + 3, barY, hull.w - 6, barH, hullFrac, hullFrac > 0.5 ? VGA.lime : hullFrac > 0.25 ? VGA.yellow : VGA.red);
    this.hullText
      ?.setText(shorten(`HP ${me ? Math.max(0, Math.ceil(me.hp)) : 0}/${me?.maxHp ?? 0}`, Math.floor((hull.w - 6) / 7)))
      .setPosition(hull.x + 3, hull.y + 2);

    const salvo = wells[1]!;
    const grate = me ? Math.max(0.1, SHIPS[me.ship].grate) : 1;
    const ready = !me || me.cd <= 0;
    const reload = me ? clamp(1 - me.cd / grate, 0, 1) : 1;
    this.drawMeter(g, salvo.x + 3, barY, salvo.w - 6, barH, ready ? 1 : reload, ready ? VGA.lime : VGA.yellow);
    this.salvoText
      ?.setText(
        shorten(
          ready ? "SALVO READY" : `SALVO ${Math.max(0, me?.cd ?? 0).toFixed(1)}s`,
          Math.floor((salvo.w - 6) / 7),
        ),
      )
      .setPosition(salvo.x + 3, salvo.y + 2);

    const wave = wells[2]!;
    const level = st.wave > 0 ? (st.endless ? `${st.wave}+` : `${st.wave}/${CAMPAIGN_LEVELS}`) : "-";
    const foes = st.foes.filter((foe) => foe.hp > 0).length;
    this.waveText
      ?.setText(
        shorten(
          st.wave > 0 ? `WAVE ${level} · ${foes} FOES` : "PORT · PICK A SHIP",
          Math.floor((wave.w - 6) / 7),
        ),
      )
      .setPosition(wave.x + 3, wave.y + 2);
    const pipW = Math.max(2, Math.round(3 * s));
    for (let i = 0; i < Math.min(8, foes); i += 1) {
      pixelRect(g, wave.x + 4 + i * (pipW + 1), barY, pipW, barH, VGA.red);
    }
  }

  private drawMeter(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    w: number,
    h: number,
    frac: number,
    color: number,
  ): void {
    if (w <= 0) return;
    pixelRect(g, x, y, w, h, MIX.deepGray);
    const seg = Math.max(2, Math.round(3 * this.projection.s));
    const gap = 1;
    const count = Math.max(1, Math.floor((w + gap) / (seg + gap)));
    const lit = Math.round(clamp(frac, 0, 1) * count);
    for (let i = 0; i < count; i += 1) {
      pixelRect(g, x + i * (seg + gap), y, Math.min(seg, w - i * (seg + gap)), h, i < lit ? color : MIX.deepGray);
    }
  }

  private drawMinimap(g: Phaser.GameObjects.Graphics): void {
    const { s } = this.projection;
    const st = this.session.state;
    const x = this.px(12);
    const y = this.py(H - 14);
    const w = this.px(W - 12) - x;
    const h = Math.max(4, Math.round(6 * s));
    bevelRect(g, x - 2, y - 2, w + 4, h + 4, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 1,
    });
    wellRect(g, x, y, w, h, MIX.deepNavy, { light: CHROME_DARK, dark: CHROME_LIGHT, thickness: 1 });
    for (let i = 1; i < 8; i += 1) pixelRect(g, x + Math.round((w * i) / 8), y + 1, 1, h - 2, SEA_DEEP);
    const me = st.players[0];
    if (me) {
      const mx = x + Math.round((me.x / SEA_W) * w);
      pixelRect(g, mx, y + 1, Math.max(2, Math.round(3 * s)), h - 2, WAVE);
      pixelRect(g, mx, y, Math.max(2, Math.round(3 * s)), 1, VGA.white);
    }
    for (const foe of st.foes) {
      if (foe.hp <= 0) continue;
      pixelRect(g, x + Math.round((foe.x / SEA_W) * w), y + 2, Math.max(2, Math.round(2 * s)), Math.max(1, h - 4), VGA.red);
    }
  }

  private updateTexts(): void {
    const text = this.toastText;
    if (!text) return;
    const toast = this.session.state.toast;
    if (!toast) {
      text.setText("").setAlpha(0);
      return;
    }
    const dur = toast.dur || 1.6;
    const alpha = toast.t < 0.25 ? toast.t / 0.25 : toast.t > dur - 0.4 ? Math.max(0, (dur - toast.t) / 0.4) : 1;
    text.setText(toast.text).setAlpha(alpha).setPosition(this.scale.width / 2, this.py(62));
  }

  /* ---------------------------------- HUD ---------------------------------- */

  private updateHud(): void {
    const st = this.session.state;
    const me = st.players[0];
    const level = st.wave > 0 ? (st.endless ? `${st.wave}+` : `${st.wave}/${CAMPAIGN_LEVELS}`) : "-";
    this.shell.setChip("level", level);
    this.shell.setChip("score", String(st.score));
    this.shell.setChip("best", String(this.session.bestScore));
    this.shell.setChip("hull", me ? `${Math.max(0, Math.ceil(me.hp))}/${me.maxHp}` : "-");
    this.shell.setChip("special", this.specialText(me));
    this.shell.setChip("status", this.statusText());
  }

  private specialText(p: PlayerState | undefined): string {
    if (!p) return "Special ready";
    const spec = SHIPS[p.ship];
    if (spec.special === "dive") {
      if (p.dived) return `Dived ${Math.max(0, p.diveT).toFixed(1)}s`;
      if (p.diveCd > 0) return `Dive in ${p.diveCd.toFixed(1)}s`;
      return "Dive ready";
    }
    if (p.sCd > 0) return `Reload ${p.sCd.toFixed(1)}s`;
    return "Special ready";
  }

  private statusText(): string {
    if (!this.started) return "Ready";
    const st = this.session.state;
    if (st.phase === "sailing") return "Set sail";
    if (st.phase === "cleared") return "Level cleared";
    if (st.phase === "over") return "Sunk";
    if (st.phase === "battle") return st.endless ? "Endless battle" : "Battle";
    return "Ready";
  }
}
