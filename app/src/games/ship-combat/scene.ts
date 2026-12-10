/*
 * Phaser view for Ship Combat. Rules and the simulation live in logic.ts /
 * session.ts; this file draws the scrolling sea, port, ships, raiders,
 * projectiles and effects, and turns keyboard, pointer and touch-pad input into
 * the legacy solo controls. HUD, dialogs, pause and the pad come from GameShell.
 */
import Phaser from "phaser";
import { h } from "../../app/dom";
import type { GameShell } from "../../shell/GameShell";
import {
  H,
  SEA_W,
  SHIPS,
  SHIP_KEYS,
  WATER,
  W,
  type CheatId,
  type Cheats,
  type InputState,
  type PlayerState,
  type ShipKey,
  clamp,
} from "./logic";
import { CAMPAIGN_LEVELS, levelConfig } from "./levels";
import { ShipCombatSession, type ShipResult } from "./session";

const COL = {
  sky: 0x0d1826,
  seaTop: 0x0a2836,
  seaBottom: 0x071c26,
  hull: 0x122536,
  deck: 0x1a3348,
  ink: 0xe2e8f0,
  dim: 0x8fa3b8,
  accent: 0x22d3ee,
  enemy: 0xfb923c,
  playerHp: 0x4ade80,
  foeHp: 0xf87171,
  shell: 0xfde047,
  foeShell: 0xfb923c,
  bomb: 0xfca5a5,
  torp: 0xf0abfc,
  foeTorp: 0xfb7185,
  charge: 0xe2e8f0,
  craft: 0xf9a8d4,
  plane: 0x86efac,
  splash: 0x7dd3fc,
  boom: 0xf97316,
  danger: 0xef4444,
  port: 0x3d5570,
} as const;

const SHIP_COLORS: Record<ShipKey, number> = {
  frigate: 0x67e8f9,
  destroyer: 0xfbbf24,
  submarine: 0xa5b4fc,
  lsd: 0xf9a8d4,
  carrier: 0x86efac,
};

const HUD_INTERVAL_MS = 120;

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

  private projection: Projection = { s: 1, ox: 0, oy: 0 };
  private readonly keys = new Set<string>();
  private pointerFire = false;
  private padVisible = false;
  private started = false;
  private selectedShip: ShipKey = "frigate";
  private hudAccumulator = 0;

  constructor(shell: GameShell) {
    super("ship-combat");
    this.shell = shell;
    this.session = new ShipCombatSession({
      onHud: () => this.updateHud(),
      onResult: (result) => this.showResult(result),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(COL.sky);
    this.seaG = this.add.graphics();
    this.worldG = this.add.graphics();
    this.screenG = this.add.graphics();

    const textStyle = {
      fontFamily: "monospace",
      fontStyle: "bold",
      color: "#e2e8f0",
    } as const;
    this.toastText = this.add.text(0, 0, "", { ...textStyle, fontSize: "14px" }).setOrigin(0.5).setAlpha(0);
    this.offText = this.add.text(0, 0, "", { ...textStyle, fontSize: "12px", color: "#fb923c" }).setOrigin(1, 0.5);

    this.padVisible = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
    this.shell.setPadsVisible(this.padVisible);
    this.layout();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.updateHud();
    this.openStartDialog();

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
    const dt = Math.min(0.1, delta / 1000);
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
    this.shell.hideDialog("result");
    this.shell.hideDialog("start");
    this.session.restart();
    this.started = true;
    this.clearInput();
    this.updateHud();
  }

  nextLevel(): void {
    this.shell.hideDialog("result");
    this.session.next();
    this.started = true;
    this.clearInput();
    this.updateHud();
  }

  loadLevel(index: number): void {
    this.shell.hideDialog("levels");
    this.shell.hideDialog("result");
    if (!this.session.load(index)) return;
    this.started = true;
    this.clearInput();
    this.updateHud();
  }

  toLobby(): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("start");
    this.selectedShip = this.session.ship;
    this.started = false;
    this.session.toLobby();
    this.updateHud();
    this.openStartDialog();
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
    if (code === "KeyX" || code === "KeyK") {
      event.preventDefault();
      this.special();
    }
  }

  private handleKeyUp(event: KeyboardEvent): void {
    this.keys.delete(event.code);
  }

  private handleEnter(): void {
    if (this.shell.isDialogOpen("start")) {
      this.startRun();
      return;
    }
    if (this.shell.isDialogOpen("result")) {
      if (this.session.state.phase === "cleared") this.nextLevel();
      else this.restartLevel();
      return;
    }
    if (this.shell.isDialogOpen()) return;
    if (!this.started) this.openStartDialog();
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
      f: key("Space") || this.pointerFire || this.shell.isControlDown(0, "fire"),
    };
  }

  private clearInput(): void {
    this.keys.clear();
    this.pointerFire = false;
  }

  /* -------------------------------- dialogs -------------------------------- */

  private openStartDialog(): void {
    this.started = false;
    const picker = h("div", { class: "shell-cheats" });
    for (const key of SHIP_KEYS) {
      const spec = SHIPS[key];
      const button = h(
        "button",
        { class: `shell-button${this.selectedShip === key ? " primary" : ""}`, type: "button" },
        `${spec.label} - HP ${spec.hp} / DMG ${spec.gun} / SPD ${spec.spd}`,
      );
      button.addEventListener("click", () => {
        this.selectedShip = key;
        this.openStartDialog();
      });
      picker.append(button);
    }
    const spec = SHIPS[this.selectedShip];
    const unlocked = this.session.unlocked;
    this.shell.showDialog("start", {
      title: "Ship Combat",
      wide: true,
      body: h(
        "div",
        {},
        h("p", {
          text:
            unlocked > CAMPAIGN_LEVELS
              ? `Endless waters - level ${unlocked}. Pick a ship and keep sailing.`
              : `Campaign level ${unlocked}/${CAMPAIGN_LEVELS} unlocked. Pick a ship and set sail.`,
        }),
        picker,
        h("p", { text: `${spec.label}: ${spec.blurb}. Special: ${spec.special}.` }),
        h("p", {
          text: "Sink every raider to clear the level. A clear pays a bonus and patches 20% hull. Levels 1-100 are handcrafted, 101+ is endless.",
        }),
      ),
      actions: [
        { label: "Set sail", variant: "primary", onClick: () => this.startRun() },
        { label: "How to play", onClick: () => this.toggleHelp() },
      ],
    });
  }

  private startRun(): void {
    this.shell.hideDialog("start");
    this.shell.hideDialog("result");
    this.started = true;
    this.session.start(this.selectedShip, this.session.unlocked);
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
    const cheats = this.session.cheats;
    const button = (label: string, run: () => void): HTMLElement => {
      const node = h("button", { class: "shell-button", type: "button" }, label);
      node.addEventListener("click", run);
      return node;
    };
    const toggle = (id: CheatId, label: string): HTMLElement =>
      button(`${label}: ${cheats[id] ? "ON" : "OFF"}`, () => {
        this.session.toggleCheat(id);
        this.showCheatsDialog();
      });

    this.shell.showDialog("cheats", {
      title: "Cheats",
      body: h(
        "div",
        {},
        h("p", {
          class: "shell-cheat-note",
          text: "Solo only. Any cheat disables best-score saving for this run.",
        }),
        h(
          "div",
          { class: "shell-cheats" },
          toggle("god", "God mode"),
          toggle("rapid", "Rapid fire"),
          toggle("instant", "Instant special"),
          toggle("power", "Overcharged"),
          toggle("slow", "Slow raiders"),
          button("Full repair", () => this.cheatHeal()),
          button("Clear wave", () => this.cheatSkip()),
        ),
        h(
          "div",
          { class: "shell-cheats" },
          button("Previous level", () => this.loadLevel(this.session.levelIndex - 1)),
          button("Next level", () => this.loadLevel(this.session.levelIndex + 1)),
          button("Pick level...", () => this.showLevelsDialog()),
        ),
      ),
    });
  }

  private showLevelsDialog(): void {
    this.shell.hideDialog("cheats");
    const input = h("input", {
      type: "number",
      min: 1,
      max: 9999,
      value: String(this.session.levelIndex),
      "aria-label": "Level number",
    });
    const load = (index: number): void => {
      if (!Number.isFinite(index) || index < 1) return;
      this.shell.hideDialog("levels");
      this.loadLevel(Math.floor(index));
    };
    this.shell.showDialog("levels", {
      title: "Campaign missions",
      body: h(
        "div",
        {},
        h("p", {
          class: "shell-cheat-note",
          text: `${CAMPAIGN_LEVELS} handcrafted sea missions, then the deterministic endless generator from 101+. Unlocked: ${this.session.unlocked}. Best score: ${this.session.bestScore}.`,
        }),
        h(
          "div",
          { class: "shell-cheats" },
          h("button", { class: "shell-button", type: "button", onclick: () => load(this.session.levelIndex - 1) }, "Previous"),
          h("button", { class: "shell-button", type: "button", onclick: () => load(this.session.levelIndex + 1) }, "Next"),
          input,
          h("button", { class: "shell-button", type: "button", onclick: () => load(Number(input.value)) }, "Load level"),
        ),
      ),
    });
  }

  private helpBody(): HTMLElement {
    const section = (title: string, items: string[]): HTMLElement =>
      h("div", {}, h("h3", { text: title }), h("ul", {}, items.map((item) => h("li", { text: item }))));

    return h(
      "div",
      {},
      section("Desktop", [
        "A/D or arrows - sail. W/S - gun elevation.",
        "Space (hold) - fire. X - special weapon.",
        "Mouse move - aim. Hold click - fire. Right-click - special.",
        "H help - C cheats - P pause - R restart - Enter next/retry.",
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
    this.toastText?.setFontSize(Math.max(10, Math.round(14 * Math.max(0.7, Math.min(1.5, s)))));
    this.offText?.setFontSize(Math.max(9, Math.round(12 * Math.max(0.7, Math.min(1.5, s)))));
  }

  private px(x: number): number {
    return this.projection.ox + x * this.projection.s;
  }

  private py(y: number): number {
    return this.projection.oy + y * this.projection.s;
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

  private drawSea(): void {
    const g = this.seaG;
    if (!g) return;
    const { s } = this.projection;
    g.clear();
    g.fillStyle(COL.sky, 1);
    g.fillRect(this.px(0), this.py(0), W * s, WATER * s);
    g.fillGradientStyle(COL.seaTop, COL.seaTop, COL.seaBottom, COL.seaBottom, 1);
    g.fillRect(this.px(0), this.py(WATER), W * s, (H - WATER) * s);
    g.fillStyle(0xe8e2cf, 0.35);
    g.fillCircle(this.px(505), this.py(52), 16 * s);

    g.lineStyle(Math.max(1, 1.6 * s), 0x2dd4bf, 0.28);
    this.waveLine(g, WATER, 60, 5);
    for (const y of [305, 350, 385]) {
      g.lineStyle(Math.max(1, 1.6 * s), 0x14384a, 0.7);
      this.waveLine(g, y, 80, 4);
    }
  }

  private waveLine(g: Phaser.GameObjects.Graphics, y: number, period: number, amp: number): void {
    g.beginPath();
    g.moveTo(this.px(0), this.py(y));
    for (let x = 8; x <= W; x += 8) {
      g.lineTo(this.px(x), this.py(y + Math.sin((x / period) * Math.PI * 2) * amp));
    }
    g.strokePath();
  }

  private drawWorld(): void {
    const g = this.worldG;
    if (!g) return;
    const { s } = this.projection;
    const st = this.session.state;
    const sx = (x: number): number => this.px(x - st.camX);
    g.clear();

    this.drawPort(g, sx);
    if (st.phase === "lobby") {
      this.drawShip(g, sx(110), this.py(WATER), this.selectedShip);
      return;
    }

    for (const foe of st.foes) {
      if (foe.hp <= 0) continue;
      this.drawShip(g, sx(foe.x), this.py(WATER), "raider", Boolean(foe.boss));
      this.drawTurret(g, sx(foe.x), foe.aim, true);
      this.drawHpBar(g, sx(foe.x), this.py(WATER - 40), (foe.boss ? 72 : 52) * s, foe.hp / foe.maxHp, COL.foeHp);
    }

    const me = st.players[0];
    if (me && me.hp > 0) this.drawPlayer(g, sx(me.x), me);

    for (const sh of st.shells) {
      g.fillStyle(sh.who === 0 ? COL.shell : COL.foeShell, 1);
      g.fillCircle(sx(sh.x), this.py(sh.y), (sh.bomb ? 4.4 : 3.4) * s);
    }
    for (const tp of st.torps) {
      const color = tp.who === 0 ? COL.torp : COL.foeTorp;
      g.lineStyle(4.6 * s, color, 1);
      g.lineBetween(sx(tp.x - Math.sign(tp.vx) * 10), this.py(WATER + 16), sx(tp.x), this.py(WATER + 16));
      g.fillStyle(0xbae6fd, 0.55);
      g.fillCircle(sx(tp.x - Math.sign(tp.vx) * 16), this.py(WATER + 16), 2.2 * s);
    }
    for (const c of st.charges) {
      g.fillStyle(COL.charge, 1);
      g.fillCircle(sx(c.x), this.py(c.y), 4.6 * s);
      g.fillStyle(0xbae6fd, 0.5);
      g.fillCircle(sx(c.x + 3), this.py(c.y - 7), 1.8 * s);
    }
    for (const cr of st.crafts) {
      const x = sx(cr.x);
      const y = this.py(WATER);
      g.fillStyle(0x3d1f33, 1);
      g.lineStyle(1.8 * s, COL.craft, 1);
      g.beginPath();
      g.moveTo(x - 12 * s, y - 3 * s);
      g.lineTo(x + 12 * s, y - 3 * s);
      g.lineTo(x + 8 * s, y + 4 * s);
      g.lineTo(x - 8 * s, y + 4 * s);
      g.closePath();
      g.fillPath();
      g.strokePath();
      g.lineBetween(x, y - 3 * s, x, y - 9 * s);
    }
    for (const pl of st.planes) {
      const x = sx(pl.x);
      const y = this.py(pl.y);
      const dir = pl.vx < 0 ? -1 : 1;
      g.lineStyle(2.2 * s, pl.who === 0 ? COL.plane : COL.foeHp, 1);
      g.lineBetween(x - 12 * s * dir, y, x + 8 * s * dir, y);
      g.beginPath();
      g.moveTo(x + 12 * s * dir, y);
      g.lineTo(x + 17 * s * dir, y - 3 * s);
      g.lineTo(x + 17 * s * dir, y + 3 * s);
      g.closePath();
      g.fillPath();
      g.lineBetween(x, y, x - 8 * s * dir, y - 8 * s);
      g.lineBetween(x, y, x - 8 * s * dir, y + 8 * s);
    }
    for (const f of st.effects) {
      if (f.kind === "flash") continue;
      const p = f.t / 0.55;
      const radius = (f.kind === "splash" ? 4 + 12 * p : f.kind === "muzzle" ? 3 + 7 * p : 8 + 26 * p) * s;
      const color = Number.parseInt(f.color.slice(1), 16);
      g.lineStyle(Math.max(1, (f.kind === "boom" ? 2.6 : 1.6) * s), color, Math.max(0, 1 - p));
      g.strokeCircle(sx(f.x), this.py(f.y), radius);
    }
  }

  private drawPort(g: Phaser.GameObjects.Graphics, sx: (x: number) => number): void {
    const { s } = this.projection;
    const y = this.py(WATER);
    g.fillStyle(0x16283a, 1);
    g.fillRect(sx(0), y - 16 * s, 150 * s, 10 * s);
    for (const x of [18, 58, 98, 138]) g.fillRect(sx(x) - 3 * s, y - 6 * s, 6 * s, 48 * s);
    g.lineStyle(3 * s, COL.port, 1);
    g.lineBetween(sx(120), y - 16 * s, sx(120), y - 72 * s);
    g.lineBetween(sx(120), y - 72 * s, sx(62), y - 54 * s);
    g.lineBetween(sx(62), y - 54 * s, sx(62), y - 40 * s);
    g.lineBetween(sx(146), y - 16 * s, sx(146), y - 58 * s);
    g.fillStyle(COL.accent, 0.8);
    g.fillTriangle(sx(146), y - 58 * s, sx(162), y - 53 * s, sx(146), y - 48 * s);
  }

  private drawPlayer(g: Phaser.GameObjects.Graphics, x: number, p: PlayerState): void {
    const { s } = this.projection;
    const color = SHIP_COLORS[p.ship];
    if (p.ship === "submarine") {
      this.drawSub(g, x, this.py(WATER), p.dived, color);
    } else {
      this.drawShip(g, x, this.py(WATER), p.ship);
      this.drawTurret(g, x, p.aim, false);
    }
    this.drawHpBar(g, x, this.py(WATER - 46), 60 * s, p.hp / p.maxHp, COL.playerHp);

    if (!p.dived && this.session.state.phase === "battle" && p.ship !== "submarine") {
      const y = this.py(WATER - 18);
      const cos = Math.cos(p.aim);
      const sin = Math.sin(p.aim);
      const mx = x + cos * 42 * s;
      const my = y - sin * 38 * s;
      g.lineStyle(1.6 * s, COL.shell, 0.3);
      for (let i = 0; i < 5; i += 1) {
        const t0 = i / 5;
        const t1 = t0 + 0.5 / 5;
        g.lineBetween(mx + cos * 54 * s * t0, my - sin * 54 * s * t0, mx + cos * 54 * s * t1, my - sin * 54 * s * t1);
      }
    }
  }

  private drawShip(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    type: ShipKey | "raider",
    boss = false,
  ): void {
    const { s } = this.projection;
    const raider = type === "raider";
    const big = boss;
    const hw = big ? 46 : type === "carrier" ? 46 : raider ? 26 : 30;
    const color = raider ? COL.enemy : SHIP_COLORS[type];

    g.lineStyle(2 * s, color, 1);
    g.fillStyle(COL.hull, 1);
    g.beginPath();
    g.moveTo(x - hw * s, y - 6 * s);
    g.lineTo(x + hw * s, y - 6 * s);
    g.lineTo(x + (hw - 10) * s, y + 8 * s);
    g.lineTo(x + (-hw + 8) * s, y + 8 * s);
    g.closePath();
    g.fillPath();
    g.strokePath();

    g.fillStyle(COL.deck, 1);
    if (raider) {
      g.fillRect(x - 10 * s, y - 16 * s, 20 * s, 9 * s);
      g.lineStyle(1.6 * s, color, 1);
      g.lineBetween(x + 2 * s, y - 16 * s, x + 2 * s, y - 23 * s);
    } else if (type === "carrier") {
      g.fillRect(x + (-hw + 6) * s, y - 24 * s, (hw * 2 - 14) * s, 10 * s);
      g.lineStyle(1.4 * s, color, 0.7);
      for (let i = 0; i < 6; i += 1) {
        g.lineBetween(x + (-hw + 10 + i * 12) * s, y - 19 * s, x + (-hw + 14 + i * 12) * s, y - 19 * s);
      }
      g.fillStyle(COL.deck, 1);
      g.fillRect(x + (hw - 16) * s, y - 34 * s, 7 * s, 11 * s);
    } else if (type === "lsd") {
      g.fillRect(x - 16 * s, y - 22 * s, 40 * s, 14 * s);
      g.fillRect(x + 10 * s, y - 30 * s, 12 * s, 9 * s);
      g.lineStyle(1.6 * s, color, 1);
      g.lineBetween(x + 16 * s, y - 30 * s, x + 16 * s, y - 38 * s);
    } else {
      g.fillRect(x - 13 * s, y - 20 * s, 26 * s, 12 * s);
      g.fillRect(x - 4 * s, y - 30 * s, 10 * s, 10 * s);
    }
  }

  private drawSub(g: Phaser.GameObjects.Graphics, x: number, y: number, dived: boolean, color: number): void {
    const { s } = this.projection;
    if (dived) {
      g.lineStyle(3 * s, color, 1);
      g.lineBetween(x - 4 * s, y - 2 * s, x - 4 * s, y - 22 * s);
      g.lineBetween(x - 8 * s, y - 22 * s, x, y - 22 * s);
      g.lineStyle(2 * s, 0x38bdf8, 0.4);
      g.beginPath();
      g.arc(x, y + 6 * s, 20 * s, Math.PI, Math.PI * 2, false);
      g.strokePath();
      return;
    }
    g.fillStyle(COL.hull, 1);
    g.lineStyle(2 * s, color, 1);
    g.fillEllipse(x, y + 2 * s, 52 * s, 16 * s);
    g.strokeEllipse(x, y + 2 * s, 52 * s, 16 * s);
    g.lineBetween(x - 2 * s, y - 8 * s, x - 2 * s, y - 20 * s);
    g.lineBetween(x - 6 * s, y - 20 * s, x + 2 * s, y - 20 * s);
  }

  private drawTurret(g: Phaser.GameObjects.Graphics, x: number, aim: number, flip: boolean): void {
    const { s } = this.projection;
    const pivotY = this.py(WATER - 18);
    const dir = flip ? -1 : 1;
    const bx = x + dir * Math.cos(aim) * 20 * s;
    const by = pivotY - Math.sin(aim) * 20 * s;
    g.lineStyle(4 * s, 0xcbd5e1, 1);
    g.lineBetween(x, pivotY, bx, by);
    g.fillStyle(0x233649, 1);
    g.fillCircle(x, pivotY, 5 * s);
    g.lineStyle(1.6 * s, 0xcbd5e1, 1);
    g.strokeCircle(x, pivotY, 5 * s);
  }

  private drawHpBar(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, frac: number, color: number): void {
    g.fillStyle(0x22364a, 1);
    g.fillRect(x - w / 2, y, w, Math.max(3, 4 * this.projection.s));
    g.fillStyle(color, 1);
    g.fillRect(x - w / 2, y, w * clamp(frac, 0, 1), Math.max(3, 4 * this.projection.s));
  }

  private drawScreen(): void {
    const g = this.screenG;
    if (!g) return;
    const { s } = this.projection;
    const st = this.session.state;
    g.clear();

    let flash = 0;
    for (const f of st.effects) if (f.kind === "flash") flash = Math.max(flash, Math.max(0, 1 - f.t / 0.35));
    if (flash > 0) {
      g.lineStyle(5 * s, COL.danger, flash);
      g.strokeRect(this.px(3), this.py(3), (W - 6) * s, (H - 6) * s);
    }

    if (st.phase !== "battle" && st.phase !== "sailing") {
      this.offText?.setText("");
      return;
    }
    let ahead = 0;
    for (const foe of st.foes) if (foe.hp > 0 && foe.x - st.camX > W - 16) ahead += 1;
    this.offText?.setText(ahead > 0 ? String(ahead) : "").setPosition(this.px(608), this.py(WATER - 62));
    if (ahead > 0) {
      g.lineStyle(2.6 * s, COL.enemy, 1);
      g.beginPath();
      g.moveTo(this.px(616), this.py(WATER - 74));
      g.lineTo(this.px(626), this.py(WATER - 66));
      g.lineTo(this.px(616), this.py(WATER - 58));
      g.strokePath();
    }

    const mw = W - 24;
    const barY = this.py(H - 13);
    g.fillStyle(0xffffff, 0.07);
    g.fillRect(this.px(12), barY, mw * s, 3 * s);
    g.lineStyle(1, 0xffffff, 0.13);
    g.strokeRect(this.px(12 + (st.camX / SEA_W) * mw), this.py(H - 15), (W / SEA_W) * mw * s, 7 * s);
    const me = st.players[0];
    if (me) {
      g.fillStyle(COL.accent, 1);
      g.fillCircle(this.px(12 + (me.x / SEA_W) * mw), this.py(H - 11.5), 2.6 * s);
    }
    for (const foe of st.foes) {
      if (foe.hp <= 0) continue;
      g.fillStyle(COL.enemy, 1);
      g.fillCircle(this.px(12 + (foe.x / SEA_W) * mw), this.py(H - 11.5), 2.2 * s);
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
