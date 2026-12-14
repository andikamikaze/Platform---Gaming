/*
 * Phaser view for Space Shooter. Rules and the simulation live in
 * logic.ts/session.ts; this file draws the arena, ships, drones, bullets,
 * bombs, the flagship and effects in the shared pixel-art style, and turns
 * keyboard, pointer and touch-pad input into seat inputs.
 */
import Phaser from "phaser";
import { h } from "../../app/dom";
import type { GameMenuData } from "../../engine/types";
import {
  MIX,
  VGA,
  bevelRect,
  cartridge,
  hex,
  pixelEllipseOutline,
  pixelRect,
  pixelTextStyle,
} from "../../engine/pixel";
import { cheatAction, cheatSection, cheatToggle } from "../../shell/CheatMenu";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import {
  ARENA_H,
  ARENA_W,
  type CheatFlags,
  type InputState,
  type MatchMode,
  NO_INPUT,
  SHIP_Y,
  clamp,
} from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { SpaceSession, type SpaceResult } from "./session";

const HUD_INTERVAL_MS = 120;
const C = cartridge("space-shooter");

const ART = {
  frame: VGA.silver,
  frameLight: VGA.white,
  frameDark: MIX.inkMuted,
  starFar: MIX.inkMuted,
  starMid: VGA.gray,
  starNear: VGA.white,
  ship: C.accent,
  shipDark: MIX.deepTeal,
  shipAlt: C.reward,
  shipAltDark: VGA.olive,
  enemy: C.rival,
  boss: VGA.purple,
  bossEye: VGA.red,
  bossGlass: VGA.magenta,
  bullet: C.reward,
  bomb: VGA.red,
  bombCore: VGA.magenta,
  hull: VGA.magenta,
  hullLow: VGA.red,
} as const;

/** Player ship bitmap: 15x12, nose up. */
const SHIP_ROWS = [
  ".......C.......",
  "......CCC......",
  "......CCC......",
  ".....CCCCC.....",
  ".....CWWWC.....",
  "....CCWWWCC....",
  "....CCCCCCC....",
  "...CCCCCCCCC...",
  "..CCCCCCCCCCC..",
  "..CD.CCCCC.DC..",
  ".CD...CCC...DC.",
  "......D.D......",
] as const;

/** Drone bitmap: 13x9, magenta saucer. */
const ENEMY_ROWS = [
  "......E......",
  ".....EEE.....",
  ".....EEE.....",
  "....EEEEE....",
  "...EEWWWEE...",
  "..EEEEEEEEE..",
  ".EEEEEEEEEEE.",
  "E.EEEEEEEEE.E",
  "...E.....E...",
] as const;

/** Flagship bitmap: 29x13, purple hull with a magenta canopy. */
const BOSS_ROWS = [
  ".............BBB.............",
  "...........BBBBBBB...........",
  ".........BBBBBBBBBBB.........",
  "........BBBBBDDBBBBBB........",
  "..BBBBBBBBBBBBBBBBBBBBBBBBB..",
  "BBBBBBBBBBBBBBBBBBBBBBBBBBBBB",
  "BBBBBBBBBBBBBWWWBBBBBBBBBBBBB",
  "BBBBBBBBBBBBBBBBBBBBBBBBBBBBB",
  ".BBBBBBBBBBBBBBBBBBBBBBBBBBB.",
  "..BBBBBBBBBBB...BBBBBBBBBBB..",
  "....BBBBBBB.......BBBBBBB....",
  "......BBB...........BBB......",
  ".............BBB.............",
] as const;

interface Projection {
  s: number;
  ox: number;
  oy: number;
}

interface Star {
  x: number;
  y: number;
  /** 0 = far, 1 = mid, 2 = near; each layer is one flat colour. */
  layer: number;
}

interface Poof {
  x: number;
  y: number;
  t: number;
  max: number;
  col: number;
  r0: number;
}

function mulberrySeeded(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state |= 0;
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class SpaceShooterScene extends Phaser.Scene {
  readonly session: SpaceSession;

  private readonly shell: GameShell;

  private bgG: Phaser.GameObjects.Graphics | null = null;
  private entityG: Phaser.GameObjects.Graphics | null = null;
  private fxG: Phaser.GameObjects.Graphics | null = null;
  private bannerText: Phaser.GameObjects.Text | null = null;
  private bannerSub: Phaser.GameObjects.Text | null = null;
  private hintText: Phaser.GameObjects.Text | null = null;

  private projection: Projection = { s: 1, ox: 0, oy: 0 };
  private stars: Star[] = [];
  private poofs: Poof[] = [];
  private padVisible = false;
  private hudAccumulator = 0;
  private clockMs = 0;
  private started = false;

  private readonly keys = new Set<string>();
  private pointerX: number | null = null;
  private pointerFire = false;

  private lastEnemies = new Map<number, { x: number; y: number }>();
  private lastBoss: { x: number; y: number } | null = null;
  private prevAlive: boolean[] = [];

  constructor(shell: GameShell, private readonly openMenu?: () => void) {
    super("space-shooter");
    this.shell = shell;
    this.session = new SpaceSession({
      onHud: () => this.updateHud(),
      onResult: (result) => this.showResult(result),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(VGA.black);
    this.bgG = this.add.graphics();
    this.entityG = this.add.graphics();
    this.fxG = this.add.graphics();

    this.bannerText = this.add
      .text(0, 0, "", pixelTextStyle(32, hex(VGA.white), { family: "display" }))
      .setOrigin(0.5)
      .setAlpha(0);
    this.bannerSub = this.add
      .text(0, 0, "", pixelTextStyle(14, hex(C.accent)))
      .setOrigin(0.5)
      .setAlpha(0);
    this.hintText = this.add.text(0, 0, "", pixelTextStyle(12, hex(VGA.gray))).setOrigin(0, 1);

    const rng = mulberrySeeded(0x5eed);
    this.stars = Array.from({ length: 110 }, () => {
      const roll = rng();
      return {
        x: rng() * ARENA_W,
        y: rng() * ARENA_H,
        layer: roll < 0.5 ? 0 : roll < 0.85 ? 1 : 2,
      };
    });

    this.padVisible = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
    this.shell.setPadsVisible(this.padVisible);
    this.layout();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.updateHud();

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.input.off("pointerdown", this.handlePointerDown, this);
      this.input.off("pointermove", this.handlePointerMove, this);
      this.input.off("pointerup", this.handlePointerUp, this);
      this.input.off("pointerupoutside", this.handlePointerUp, this);
      this.input.keyboard?.off("keydown", this.handleKeyDown, this);
      this.input.keyboard?.off("keyup", this.handleKeyUp, this);
    });
  }

  update(_time: number, delta: number): void {
    if (this.shell.isMainMenuOpen()) return;
    this.clockMs += delta;
    const dt = Math.min(0.1, delta / 1000);
    this.pollPad();
    const frozen = this.shell.isPaused() || this.shell.isDialogOpen();
    if (this.started && !frozen) this.session.advance(dt, this.buildInputs());
    this.stepPoofs(dt);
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
      this.keys.clear();
      this.pointerFire = false;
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
    this.resetView();
    this.updateHud();
  }

  nextLevel(): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("start");
    this.session.next();
    this.started = true;
    this.resetView();
    this.updateHud();
  }

  loadLevel(index: number): void {
    this.shell.hideDialog("levels");
    this.shell.hideDialog("result");
    if (!this.session.load(index)) return;
    this.started = true;
    this.resetView();
    this.updateHud();
  }

  hint(): void {
    if (this.shell.isPaused()) return;
    this.session.toggleHint();
    this.updateHud();
  }

  toggleCheat(key: keyof CheatFlags): void {
    this.session.toggleCheat(key);
  }

  cheatHeal(): void {
    this.session.cheatHeal();
  }

  cheatSkip(): void {
    this.shell.hideDialog("cheats");
    this.shell.hideDialog("help");
    this.session.cheatSkip();
  }

  get cheats(): CheatFlags {
    return this.session.state.cheats;
  }

  get levelIndex(): number {
    return this.session.levelIndex;
  }

  get unlocked(): number {
    return this.session.unlocked;
  }

  get best(): number {
    return this.session.bestScore;
  }

  /* -------------------------------- input -------------------------------- */

  private bindInput(): void {
    this.input.on("pointerdown", this.handlePointerDown, this);
    this.input.on("pointermove", this.handlePointerMove, this);
    this.input.on("pointerup", this.handlePointerUp, this);
    this.input.on("pointerupoutside", this.handlePointerUp, this);
    this.input.keyboard?.on("keydown", this.handleKeyDown, this);
    this.input.keyboard?.on("keyup", this.handleKeyUp, this);
  }

  private handlePointerDown(pointer: Phaser.Input.Pointer): void {
    if (this.shell.isMainMenuOpen()) return;
    if (!this.started) {
      this.startMode("solo");
      return;
    }
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    this.pointerFire = true;
    this.pointerX = this.toArenaX(pointer.x);
  }

  private handlePointerMove(pointer: Phaser.Input.Pointer): void {
    this.pointerX = this.toArenaX(pointer.x);
  }

  private handlePointerUp(): void {
    this.pointerFire = false;
  }

  private handleKeyDown(event: KeyboardEvent): void {
    if (this.shell.isMainMenuOpen()) return;
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const code = event.code;
    this.keys.add(code);
    if (event.repeat) return;
    switch (code) {
      case "Space":
        event.preventDefault();
        if (!this.started) this.startMode("solo");
        break;
      case "KeyH":
        event.preventDefault();
        this.toggleHelp();
        break;
      case "KeyC":
        event.preventDefault();
        this.toggleCheats();
        break;
      case "KeyI":
        event.preventDefault();
        this.hint();
        break;
      case "KeyR":
        event.preventDefault();
        this.restartLevel();
        break;
      default:
        break;
    }
  }

  private handleKeyUp(event: KeyboardEvent): void {
    this.keys.delete(event.code);
  }

  private pollPad(): void {
    if (this.shell.isMainMenuOpen()) return;
    if (this.shell.consumePress(0, "hint")) this.hint();
    if (!this.started && this.shell.isControlDown(0, "fire")) this.startMode("solo");
  }

  private buildInputs(): InputState[] {
    const left = this.keys.has("KeyA") || this.keys.has("ArrowLeft") || this.shell.isControlDown(0, "left");
    const right = this.keys.has("KeyD") || this.keys.has("ArrowRight") || this.shell.isControlDown(0, "right");
    const fire = this.keys.has("Space") || this.pointerFire || this.shell.isControlDown(0, "fire");
    const tx = !left && !right ? this.pointerX : null;
    return [{ left, right, fire, tx }, NO_INPUT];
  }

  private toArenaX(px: number): number {
    const { s, ox } = this.projection;
    return clamp((px - ox) / s, 0, ARENA_W);
  }

  /* -------------------------------- panels -------------------------------- */

  menuData(): GameMenuData {
    return {
      eyebrow: "Action",
      title: "Space Shooter",
      tagline: "Clear enemy sectors or destroy the flagship. One sector per level, endless after 100.",
      badges: ["Solo", "VS Bot"],
      stats: [
        { label: "LEVEL", value: String(this.session.unlocked) },
        { label: "BEST", value: String(this.session.bestScore) },
      ],
      actions: [
        { id: "solo", label: "Solo campaign", primary: true, onSelect: () => this.startMode("solo") },
        { id: "duel", label: "VS Bot", onSelect: () => this.startMode("duel") },
      ],
      note: "H help · C cheats · I hint · R restart · P pause.",
    };
  }

  private startMode(mode: MatchMode): void {
    this.started = true;
    this.shell.hideDialog("result");
    this.session.start(mode);
    this.resetView();
    this.updateHud();
  }

  toggleHelp(): void {
    if (this.shell.isDialogOpen("help")) {
      this.shell.hideDialog("help");
      return;
    }
    this.shell.hideDialog("cheats");
    this.shell.showDialog("help", {
      title: "How to play - Space Shooter",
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
    this.showCheatsDialog();
  }

  private showCheatsDialog(): void {
    const session = this.session;
    this.shell.showCheats(() => {
      const cheats = session.state.cheats;
      return {
        note: "Local only. Using cheats marks the run: no campaign unlock or best score for this sector.",
        sections: [
          cheatSection("toggles", "Toggles", [
            cheatToggle("god", "God mode", cheats.god, () => session.toggleCheat("god")),
            cheatToggle("rapid", "Rapid fire", cheats.rapid, () => session.toggleCheat("rapid")),
            cheatToggle("triple", "Triple shot", cheats.triple, () => session.toggleCheat("triple")),
            cheatToggle("slow", "Slow motion", cheats.slow, () => session.toggleCheat("slow")),
          ]),
          cheatSection("actions", "Actions", [
            cheatAction("heal", "Full heal", () => session.cheatHeal()),
            cheatAction("skip", "Skip sector", () => this.cheatSkip()),
            cheatAction("hint", "Hint", () => {
              this.shell.hideDialog("cheats");
              this.hint();
            }),
          ]),
          cheatSection("levels", "Levels", [
            cheatAction("prev", "Previous level", () => {
              this.shell.hideDialog("cheats");
              this.loadLevel(session.levelIndex - 1);
            }),
            cheatAction("next", "Next level", () => {
              this.shell.hideDialog("cheats");
              this.loadLevel(session.levelIndex + 1);
            }),
            cheatAction("pick", "Pick level...", () => {
              this.shell.hideDialog("cheats");
              this.showLevelsDialog();
            }),
          ]),
        ],
      };
    });
  }

  private showLevelsDialog(): void {
    const input = h("input", {
      type: "number",
      min: 1,
      max: 9999,
      value: String(this.session.levelIndex),
      "aria-label": "Level number",
    });
    const load = (index: number): void => {
      if (!Number.isFinite(index) || index < 1) return;
      this.loadLevel(Math.floor(index));
    };
    this.shell.showDialog("levels", {
      title: "Campaign sectors",
      body: h(
        "div",
        {},
        h("p", {
          class: "shell-cheat-note",
          text: `${CAMPAIGN_LEVELS} handcrafted sectors, then a deterministic endless generator from 101+. Unlocked: ${this.session.unlocked}. Best score: ${this.session.bestScore}.`,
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
      section("Goal", [
        "Wave sectors: clear every drone. Flagship sectors: destroy the flagship.",
        "One sector per level. Level 100 is Flagship Omega; 101+ is endless.",
        "A cleared sector unlocks the next one. Progress saves in gamespace.v2.space-shooter.",
      ]),
      section("Controls - desktop", [
        "A/D or arrow keys move, Space fires, hold the mouse button to fire at the pointer.",
        "H help, C cheats, I hint, R restart, P or Esc pause.",
      ]),
      section("Controls - touch", [
        "Drag on the arena to steer and hold to fire.",
        "Pad: left/right + FIRE; the hint button toggles tactical tips.",
      ]),
      section("Rules", [
        "Drones have 1 HP and drift in a sine wave. A collision costs 25 HP, a leaked drone 10 HP.",
        "The flagship strafes and drops aimed bombs (18 HP). Its hull takes 30+ hits.",
        "You get 1.6 s of invulnerability after a collision. Scoring: drone 15, flagship hit 5, kill 300.",
        "VS Bot: two ships, a coin flip gives the first strike, and a destroyed ship loses.",
        "Every sector passes the legacy fairness guard: spawn rate, on-screen count, fall speed and drift.",
      ]),
    );
  }

  private showResult(result: SpaceResult): void {
    this.updateHud();
    const title =
      result.mode === "solo"
        ? result.win
          ? "Sector clear!"
          : "Ship destroyed"
        : result.draw
          ? "Draw"
          : result.win
            ? "You win!"
            : "Bot wins";
    const lines: string[] = [
      `Level ${result.level}${result.endless ? " (endless)" : `/${CAMPAIGN_LEVELS}`} - ${result.name}`,
      result.reason,
      `Score ${result.score} - best ${result.best}`,
    ];
    if (result.newBest) lines.push("New best score!");
    if (result.cheated) lines.push("Cheats were on: this run did not unlock anything.");
    if (result.campaignComplete) lines.push("Campaign complete! Endless sectors are next.");

    const actions: DialogAction[] = [{ label: "Replay", onClick: () => this.restartLevel() }];
    if (result.win) {
      actions.push({
        label: result.level >= CAMPAIGN_LEVELS ? "Start endless" : "Next level",
        variant: "primary",
        onClick: () => this.nextLevel(),
      });
    } else if (result.draw) {
      actions.push({ label: "Rematch", variant: "primary", onClick: () => this.restartLevel() });
    } else {
      actions.push({ label: "Try again", variant: "primary", onClick: () => this.restartLevel() });
    }
    actions.push({
      label: "Change mode",
      onClick: () => {
        this.shell.hideDialog("result");
        this.openMenu?.();
      },
    });

    this.shell.showDialog("result", {
      title,
      wide: true,
      body: h("div", {}, ...lines.map((line) => h("p", { text: line }))),
      actions,
    });
  }

  /* -------------------------------- layout -------------------------------- */

  private layout(): void {
    const { width, height } = this.scale;
    const margin = 8;
    const padReserve = this.padVisible ? Math.min(170, height * 0.28) : 0;
    const availableW = Math.max(120, width - margin * 2);
    const availableH = Math.max(160, height - margin * 2 - padReserve);
    const s = clamp(Math.min(availableW / ARENA_W, availableH / ARENA_H), 0.1, 4);
    this.projection = {
      s,
      ox: width / 2 - (ARENA_W * s) / 2,
      oy: margin + (availableH - ARENA_H * s) / 2,
    };
  }

  private px(x: number): number {
    return Math.round(this.projection.ox + x * this.projection.s);
  }

  private py(y: number): number {
    return Math.round(this.projection.oy + y * this.projection.s);
  }

  /* ------------------------------- rendering ------------------------------- */

  private render(): void {
    this.drawBackground();
    this.drawEntities();
    this.drawPoofs();
    this.drawTexts();
  }

  private drawBackground(): void {
    const g = this.bgG;
    if (!g) return;
    g.clear();
    const { width, height } = this.scale;
    pixelRect(g, 0, 0, width, height, VGA.black);

    const s = this.projection.s;
    const x0 = this.px(0);
    const y0 = this.py(0);
    const w = Math.round(ARENA_W * s);
    const hh = Math.round(ARENA_H * s);

    // Raised silver frame around a sunken starfield well.
    bevelRect(g, x0 - 8, y0 - 8, w + 16, hh + 16, {
      fill: ART.frame,
      light: ART.frameLight,
      dark: ART.frameDark,
      thickness: 4,
    });
    bevelRect(g, x0, y0, w, hh, {
      raised: false,
      fill: VGA.black,
      light: ART.frameLight,
      dark: ART.frameDark,
      thickness: 2,
    });

    // Starfield: three flat layers of single-pixel stars.
    for (const star of this.stars) {
      const sx = this.px(star.x);
      const sy = this.py(star.y);
      if (sx < x0 + 2 || sx >= x0 + w - 2 || sy < y0 + 2 || sy >= y0 + hh - 2) continue;
      const color = star.layer === 0 ? ART.starFar : star.layer === 1 ? ART.starMid : ART.starNear;
      pixelRect(g, sx, sy, 1, 1, color);
    }

    // Defence line above the ship lane, dotted like the old hairline.
    for (let x = 0; x < ARENA_W; x += 10) {
      pixelRect(g, this.px(x), this.py(SHIP_Y + 22), 4, 1, MIX.deepNavy);
    }
  }

  private drawEntities(): void {
    const g = this.entityG;
    if (!g) return;
    g.clear();
    const st = this.session.state;
    const s = this.projection.s;
    const blink = Math.floor(this.clockMs * 0.012) % 2 === 0;

    /* drones */
    const seen = new Map<number, { x: number; y: number }>();
    const droneScale = Math.max(1, Math.round((28 * s) / 13));
    for (const enemy of st.enemies) {
      seen.set(enemy.id, { x: enemy.x, y: enemy.y });
      const ex = this.px(enemy.x);
      const ey = this.py(enemy.y);
      this.stamp(g, ENEMY_ROWS, { E: ART.enemy, W: VGA.white }, ex, ey, droneScale);
      pixelRect(g, ex - 1, ey + Math.round(4.5 * droneScale), 3, 2, VGA.white);
    }
    for (const [id, pos] of this.lastEnemies) {
      if (!seen.has(id)) this.poof(pos.x, pos.y, VGA.magenta, 4);
    }
    this.lastEnemies = seen;

    /* flagship */
    if (st.boss) {
      const boss = st.boss;
      const bx = this.px(boss.x);
      const by = this.py(boss.y);
      const bossScale = Math.max(1, Math.round((60 * s) / 29));
      this.stamp(
        g,
        BOSS_ROWS,
        { B: ART.boss, D: ART.bossEye, W: ART.bossGlass },
        bx,
        by,
        bossScale,
      );

      /* hull bar above the flagship: sunken track, segmented fill */
      const barW = Math.max(40, Math.round(160 * s));
      const barX = this.px(ARENA_W / 2) - Math.floor(barW / 2);
      const barY = this.py(44);
      bevelRect(g, barX, barY, barW, 9, {
        raised: false,
        fill: VGA.black,
        light: ART.frameLight,
        dark: ART.frameDark,
        thickness: 1,
      });
      const frac = clamp(boss.hp / Math.max(1, boss.hpMax), 0, 1);
      const segs = 20;
      const segW = Math.max(1, Math.floor((barW - 4) / segs) - 1);
      for (let i = 0; i < segs; i += 1) {
        if ((i + 1) / segs > frac + 0.0001) break;
        pixelRect(g, barX + 2 + i * (segW + 1), barY + 2, segW, 5, i < 7 ? ART.hullLow : ART.hull);
      }
      this.lastBoss = { x: boss.x, y: boss.y };
    } else if (this.lastBoss) {
      this.poof(this.lastBoss.x, this.lastBoss.y, VGA.purple, 8);
      this.poof(this.lastBoss.x, this.lastBoss.y, VGA.yellow, 5);
      this.lastBoss = null;
    }

    /* player bullets: a 2px tracer with a hot tip */
    for (const bullet of st.bullets) {
      const bx = this.px(bullet.x);
      const by = this.py(bullet.y);
      pixelRect(g, bx - 1, by, 2, Math.max(3, Math.round(8 * s)), ART.bullet);
      pixelRect(g, bx - 1, by, 2, 2, VGA.white);
    }

    /* boss bombs: a hard pixel diamond */
    for (const bomb of st.bombs) {
      const bx = this.px(bomb.x);
      const by = this.py(bomb.y);
      pixelRect(g, bx - 2, by - 1, 5, 3, ART.bomb);
      pixelRect(g, bx - 1, by - 2, 3, 5, ART.bomb);
      pixelRect(g, bx - 1, by - 1, 3, 3, ART.bombCore);
      pixelRect(g, bx, by, 1, 1, VGA.white);
    }

    /* ships */
    const alive = st.players.map((player) => player.alive);
    const shipScale = Math.max(1, Math.round((32 * s) / 15));
    st.players.forEach((player, index) => {
      if (this.prevAlive[index] && !player.alive) this.poof(player.x, SHIP_Y, VGA.red, 7);
      this.prevAlive[index] = player.alive;
      const x = this.px(player.x);
      const y = this.py(SHIP_Y);
      if (!player.alive) {
        pixelRect(g, x - 4, y, 9, 2, MIX.inkMuted);
        pixelRect(g, x, y - 4, 2, 9, MIX.inkMuted);
        return;
      }
      if (player.invuln > 0 && blink) {
        pixelEllipseOutline(g, x, y, Math.max(6, Math.round(20 * s)), Math.max(4, Math.round(12 * s)), VGA.white, 1);
      }
      const main = index === 0 ? ART.ship : ART.shipAlt;
      const dark = index === 0 ? ART.shipDark : ART.shipAltDark;
      this.stamp(g, SHIP_ROWS, { C: main, D: dark, W: VGA.white }, x, y, shipScale);
      const flame = Math.floor(this.clockMs / 90) % 2 === 0 ? 3 : 5;
      pixelRect(g, x - 1, y + 6 * shipScale, 3, flame, ART.bullet);
    });
    this.prevAlive = alive;
  }

  private drawPoofs(): void {
    const g = this.fxG;
    if (!g) return;
    g.clear();
    const s = this.projection.s;
    for (const poof of this.poofs) {
      const k = poof.t / poof.max;
      // Four hard steps: the blast never eases between frames.
      const step = Math.min(3, Math.floor(k * 4));
      const radius = (poof.r0 + 15 * (step + 1)) * Math.max(0.4, s);
      const size = Math.max(1, 3 - step);
      const color = step < 2 ? poof.col : VGA.silver;
      for (let i = 0; i < 8; i += 1) {
        const angle = (i / 8) * Math.PI * 2;
        const x = Math.round(this.px(poof.x) + Math.cos(angle) * radius);
        const y = Math.round(this.py(poof.y) + Math.sin(angle) * radius);
        pixelRect(g, x - Math.floor(size / 2), y - Math.floor(size / 2), size, size, color);
      }
    }
  }

  private drawTexts(): void {
    const st = this.session.state;
    const banner = this.bannerText;
    const sub = this.bannerSub;
    const hint = this.hintText;
    if (!banner || !sub || !hint) return;

    const width = this.scale.width;
    let bannerText = "";
    let subText = "";
    if (!this.started) {
      bannerText = "SPACE SHOOTER";
      subText = "Tap or press FIRE to start - move with A/D";
    } else if (st.phase === "intro") {
      bannerText = this.session.endless ? `ENDLESS ${this.session.levelIndex}` : `SECTOR ${this.session.levelIndex}`;
      subText =
        st.mode === "duel" && st.firstMover >= 0 && st.firstT > 0
          ? `${st.players[st.firstMover]?.name ?? "P1"} moves first`
          : st.levelType === "boss"
            ? "Flagship - destroy it"
            : "Clear all drones";
    } else if (st.phase === "over") {
      bannerText = st.winner === 0 ? "SECTOR CLEAR" : st.winner === -1 ? "DRAW" : "SHIP DOWN";
      subText = st.reason;
    }
    const bannerY = this.py(ARENA_H * 0.42);
    banner.setText(bannerText).setAlpha(bannerText ? 1 : 0);
    banner.setPosition(Math.round(width / 2), bannerY);
    sub.setText(subText).setAlpha(subText ? 1 : 0);
    sub.setPosition(Math.round(width / 2), bannerY + 30);

    const hintLineText = this.started && this.session.hintOn ? this.session.hint : "";
    hint
      .setText(hintLineText)
      .setAlpha(hintLineText ? 1 : 0)
      .setPosition(this.px(8), this.py(ARENA_H - 8));
    hint.setVisible(hintLineText.length > 0);
  }

  /* --------------------------------- helpers -------------------------------- */

  /** Stamps a character-grid bitmap at an integer scale, centred on (cx, cy). */
  private stamp(
    g: Phaser.GameObjects.Graphics,
    rows: readonly string[],
    palette: Record<string, number>,
    cx: number,
    cy: number,
    scale: number,
  ): void {
    const width = Math.max(0, ...rows.map((row) => row.length));
    const height = rows.length;
    const ox = Math.round(cx - (width * scale) / 2);
    const oy = Math.round(cy - (height * scale) / 2);
    const s = Math.max(1, Math.round(scale));
    for (let ry = 0; ry < height; ry += 1) {
      const row = rows[ry] ?? "";
      for (let rx = 0; rx < row.length; rx += 1) {
        const color = palette[row[rx] ?? ""];
        if (color === undefined) continue;
        g.fillStyle(color, 1);
        g.fillRect(ox + rx * s, oy + ry * s, s, s);
      }
    }
  }

  private poof(x: number, y: number, col: number, r0: number): void {
    this.poofs.push({ x, y, t: 0, max: 0.32, col, r0 });
    if (this.poofs.length > 120) this.poofs.shift();
  }

  private stepPoofs(dt: number): void {
    for (let i = this.poofs.length - 1; i >= 0; i -= 1) {
      const poof = this.poofs[i];
      if (!poof) continue;
      poof.t += dt;
      if (poof.t >= poof.max) this.poofs.splice(i, 1);
    }
  }

  private resetView(): void {
    this.poofs = [];
    this.lastEnemies = new Map();
    this.lastBoss = null;
    this.prevAlive = [];
    this.pointerFire = false;
    this.keys.clear();
  }

  /* ---------------------------------- HUD ---------------------------------- */

  private updateHud(): void {
    const st = this.session.state;
    const me = st.players[0];
    const other = st.players[1];
    this.shell.setChip("level", this.session.endless ? `E${this.session.levelIndex}` : `${this.session.levelIndex}/${CAMPAIGN_LEVELS}`);
    this.shell.setChip("score", other ? `${me?.score ?? 0} : ${other.score}` : String(me?.score ?? 0));
    this.shell.setChip("hp", me ? (me.alive ? String(Math.round(me.hp)) : "DOWN") : "-");
    this.shell.setChip("best", String(this.session.bestScore));
    this.shell.setChip("status", this.statusText());
  }

  private statusText(): string {
    if (!this.started) return "Ready";
    const st = this.session.state;
    if (st.phase === "intro") return `Sector ${this.session.levelIndex}`;
    if (st.phase === "over") {
      if (st.mode === "solo") return st.winner === 0 ? "Sector clear" : "Game over";
      return st.winner === -1 ? "Draw" : st.winner === 0 ? "You win" : "Bot wins";
    }
    return st.mode === "duel" ? "Duel" : "Playing";
  }
}
