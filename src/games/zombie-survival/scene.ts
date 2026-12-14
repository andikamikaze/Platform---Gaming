/*
 * Phaser view for Zombie Survival. Rules and the simulation live in logic.ts
 * and the campaign state in session.ts; this file draws the arena in the
 * shared pixel kit (VGA palette, beveled tiles, stepped sprites), and turns
 * keyboard, pointer and touch-pad input into seat inputs.
 */
import Phaser from "phaser";
import { h } from "../../app/dom";
import type { GameMenuData } from "../../engine/types";
import {
  DITHER,
  MIX,
  VGA,
  bevelRect,
  cartridge,
  hex,
  patternTexture,
  pixelEllipse,
  pixelEllipseOutline,
  pixelLine,
  pixelRect,
  pixelTextStyle,
  wellRect,
} from "../../engine/pixel";
import type { GameShell } from "../../shell/GameShell";
import {
  CELL,
  COLS,
  H,
  RARITY,
  ROWS,
  SKILL_BY_ID,
  W,
  WEAPONS,
  clamp,
  type CheatAction,
  type CheatFlags,
  type CheatKey,
  type InputState,
  type PlayerState,
  type SkillId,
  type ZombieState,
  tryDash,
} from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import type { ZombieOnlineInput } from "./online";
import { ZombieSession, type ZombieResult } from "./session";

const HUD_INTERVAL_MS = 120;

interface Projection {
  s: number;
  ox: number;
  oy: number;
}

export interface ZombieSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
  onMenu: () => void;
}

const C = cartridge("zombie-survival");

/** Scene-local prop colours; the cartridge covers the game's identity. */
const ART = {
  outer: MIX.night,
  frame: VGA.silver,
  frameLight: VGA.white,
  frameDark: MIX.inkMuted,
  field: C.field,
  fieldDeep: C.fieldDeep,
  grid: MIX.deepOlive,
  obstacle: C.surface,
  obstacleLight: VGA.olive,
  obstacleDark: MIX.deepGray,
  ink: VGA.black,
  white: VGA.white,
  danger: VGA.red,
  dangerDeep: MIX.deepMaroon,
  boss: VGA.purple,
  bossLight: VGA.magenta,
  gold: VGA.yellow,
  green: VGA.lime,
  cyan: VGA.cyan,
  blue: VGA.blue,
  blueDeep: MIX.deepNavy,
  brown: MIX.brown,
  brownLight: MIX.brownLight,
  gray: VGA.gray,
  silver: VGA.silver,
  silverLight: MIX.silverLight,
  olive: VGA.olive,
  magenta: VGA.magenta,
  yellow: VGA.yellow,
} as const;

/** Every palette entry a snapped colour may land on. */
const PALETTE: readonly number[] = [...Object.values(VGA), ...Object.values(MIX)];

/** Nearest VGA/MIX colour, so every drawn pixel stays on the shared palette. */
function snap(css: string): number {
  const value = Number.parseInt(css.replace("#", ""), 16);
  if (!Number.isFinite(value)) return VGA.white;
  const r = (value >> 16) & 0xff;
  const green = (value >> 8) & 0xff;
  const b = value & 0xff;
  let best: number = VGA.white;
  let bestD = Number.POSITIVE_INFINITY;
  for (const candidate of PALETTE) {
    const dr = ((candidate >> 16) & 0xff) - r;
    const dg = ((candidate >> 8) & 0xff) - green;
    const db = (candidate & 0xff) - b;
    const d = dr * dr + dg * dg + db * db;
    if (d < bestD) {
      bestD = d;
      best = candidate;
    }
  }
  return best;
}

function zSkin(type: string): { fill: number; stroke: number } {
  switch (type) {
    case "runner":
      return { fill: VGA.lime, stroke: VGA.yellow };
    case "brute":
      return { fill: VGA.olive, stroke: VGA.green };
    case "boss":
      return { fill: VGA.purple, stroke: VGA.magenta };
    default:
      return { fill: VGA.green, stroke: VGA.lime };
  }
}

const PSKIN = [
  { body: VGA.blue, edge: VGA.cyan, hood: MIX.deepNavy },
  { body: VGA.yellow, edge: VGA.white, hood: MIX.deepOlive },
] as const;

const WCOLOR: Record<string, number> = {
  bat: VGA.yellow,
  katana: VGA.silver,
  hammer: VGA.gray,
  spear: MIX.brown,
  pistol: VGA.cyan,
  shotgun: VGA.magenta,
  smg: VGA.lime,
  rifle: VGA.purple,
};

export class ZombieSurvivalScene extends Phaser.Scene {
  readonly session: ZombieSession;

  private readonly shell: GameShell;
  private readonly hooks: ZombieSceneHooks;

  private fieldTile: Phaser.GameObjects.TileSprite | null = null;
  private bgG: Phaser.GameObjects.Graphics | null = null;
  private entityG: Phaser.GameObjects.Graphics | null = null;
  private fxG: Phaser.GameObjects.Graphics | null = null;
  private bannerText: Phaser.GameObjects.Text | null = null;
  private bannerSub: Phaser.GameObjects.Text | null = null;
  private bossLabel: Phaser.GameObjects.Text | null = null;
  private hintText: Phaser.GameObjects.Text | null = null;
  private toastText: Phaser.GameObjects.Text | null = null;
  private readonly popTexts = new Map<number, Phaser.GameObjects.Text>();

  private projection: Projection = { s: 1, ox: 0, oy: 0 };
  private padVisible = false;
  private hudAccumulator = 0;
  private clockMs = 0;
  private started = false;
  private ready = false;

  private readonly keys = new Set<string>();
  private pointerAim: { x: number; y: number } | null = null;
  private pointerAttack = false;

  private draftSig = "";
  private draftTimerEl: HTMLElement | null = null;
  private toast = "";
  private toastT = 0;
  private lastCleared = 0;
  private lastWave = 0;
  private lastLevel = 0;
  private dashQueued = false;
  private onlineResultShown = false;

  constructor(shell: GameShell, hooks: ZombieSceneHooks) {
    super("zombie-survival");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new ZombieSession({
      // Never emit HUD updates from the session constructor: `ready` is false
      // until create() has run and the scene is fully wired.
      onHud: () => {
        if (this.ready) this.updateHud();
      },
      onResult: (result) => this.showResult(result),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(ART.outer);
    this.input.mouse?.disableContextMenu();
    this.fieldTile = this.add
      .tileSprite(0, 0, 1, 1, patternTexture(this, "zs-field", C.field, C.fieldDeep, DITHER.check50, 2))
      .setOrigin(0, 0);
    this.bgG = this.add.graphics();
    this.entityG = this.add.graphics();
    this.fxG = this.add.graphics();

    this.bannerText = this.add
      .text(0, 0, "", pixelTextStyle(24, hex(VGA.white), { family: "display" }))
      .setOrigin(0.5)
      .setAlpha(0);
    this.bannerSub = this.add
      .text(0, 0, "", pixelTextStyle(14, hex(ART.silverLight)))
      .setOrigin(0.5)
      .setAlpha(0);
    this.bossLabel = this.add
      .text(0, 0, "THE ABOMINATION", pixelTextStyle(12, hex(VGA.magenta), { family: "display" }))
      .setOrigin(0.5)
      .setAlpha(0);
    this.hintText = this.add
      .text(0, 0, "", pixelTextStyle(14, hex(VGA.lime)))
      .setOrigin(0, 1)
      .setAlpha(0);
    this.toastText = this.add
      .text(0, 0, "", pixelTextStyle(14, hex(VGA.yellow)))
      .setOrigin(0, 1)
      .setAlpha(0);

    this.padVisible = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
    this.shell.setPadsVisible(this.padVisible);
    this.layout();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.lastLevel = this.session.levelIndex;
    this.ready = true;
    this.updateHud();

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.input.off("pointerdown", this.handlePointerDown, this);
      this.input.off("pointermove", this.handlePointerMove, this);
      this.input.off("pointerup", this.handlePointerUp, this);
      this.input.off("pointerupoutside", this.handlePointerUp, this);
      this.input.keyboard?.off("keydown", this.handleKeyDown, this);
      this.input.keyboard?.off("keyup", this.handleKeyUp, this);
      this.input.keyboard?.off("blur", this.handleBlur, this);
    });
  }

  update(_time: number, delta: number): void {
    if (this.shell.isMainMenuOpen()) return;
    this.clockMs += delta;
    const dt = Math.min(0.1, delta / 1000);
    this.pollPad();
    const run = this.session.state;
    const draft = run.phase === "draft";
    const frozen = this.shell.isPaused() || (this.shell.isDialogOpen() && !draft);
    const online = this.session.online;
    if (online) {
      if (this.started && !frozen) {
        online.sendLocalInput(this.buildOnlineInput());
        online.update();
      }
      if (this.session.state.phase === "over" && !this.onlineResultShown) {
        this.onlineResultShown = true;
        this.showOnlineResult();
      }
    } else if (this.started && !frozen) {
      this.session.advance(dt, this.buildInput());
    }
    if (this.session.state.phase === "draft") this.syncDraftDialog();
    else if (this.shell.isDialogOpen("draft")) {
      this.shell.hideDialog("draft");
      this.draftSig = "";
      this.draftTimerEl = null;
    }
    this.noticeTransitions();
    if (this.toastT > 0) this.toastT = Math.max(0, this.toastT - dt);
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
      this.pointerAttack = false;
      this.scene.pause();
    } else {
      this.scene.resume();
    }
    this.updateHud();
  }

  restartLevel(): void {
    if (this.session.online) return;
    this.shell.hideDialog("result");
    this.shell.hideDialog("start");
    this.shell.hideDialog("draft");
    this.draftSig = "";
    this.session.restart();
    this.started = true;
    this.resetView();
    this.updateHud();
  }

  nextLevel(): void {
    if (this.session.online) return;
    this.shell.hideDialog("result");
    this.shell.hideDialog("start");
    this.shell.hideDialog("draft");
    this.draftSig = "";
    this.session.next();
    this.started = true;
    this.resetView();
    this.updateHud();
  }

  loadLevel(index: number): void {
    if (this.session.online) return;
    this.shell.hideDialog("levels");
    this.shell.hideDialog("result");
    this.shell.hideDialog("draft");
    this.draftSig = "";
    if (!this.session.load(index)) return;
    this.started = true;
    this.resetView();
    this.updateHud();
  }

  /** Host pressed Start in the room lobby. */
  startRoom(): void {
    this.shell.hideDialog("start");
    this.shell.hideDialog("result");
    this.shell.hideDialog("draft");
    this.draftSig = "";
    this.started = true;
    this.resetView();
    this.updateHud();
  }

  hint(): void {
    if (this.shell.isPaused()) return;
    this.session.toggleHint();
    this.updateHud();
  }

  get cheats(): CheatFlags {
    return this.session.state.cheats;
  }

  toggleCheat(key: CheatKey): void {
    if (this.session.online) return;
    this.session.setCheat(key);
    this.updateHud();
  }

  runCheatAction(action: CheatAction): void {
    if (this.session.online) return;
    this.session.runCheat(action);
    this.updateHud();
  }

  /* -------------------------------- input --------------------------------- */

  private bindInput(): void {
    this.input.on("pointerdown", this.handlePointerDown, this);
    this.input.on("pointermove", this.handlePointerMove, this);
    this.input.on("pointerup", this.handlePointerUp, this);
    this.input.on("pointerupoutside", this.handlePointerUp, this);
    this.input.keyboard?.on("keydown", this.handleKeyDown, this);
    this.input.keyboard?.on("keyup", this.handleKeyUp, this);
    this.input.keyboard?.on("blur", this.handleBlur, this);
    this.input.keyboard?.addCapture("UP,DOWN,LEFT,RIGHT,SPACE");
  }

  private handlePointerDown(pointer: Phaser.Input.Pointer): void {
    if (this.shell.isMainMenuOpen()) return;
    if (!this.started && !this.session.online) {
      this.startRun(this.session.levelIndex);
      return;
    }
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    this.pointerAim = this.toArena(pointer.x, pointer.y);
    if (pointer.rightButtonDown()) this.dash();
    else this.pointerAttack = true;
  }

  private handlePointerMove(pointer: Phaser.Input.Pointer): void {
    this.pointerAim = this.toArena(pointer.x, pointer.y);
  }

  private handlePointerUp(): void {
    this.pointerAttack = false;
  }

  private handleKeyDown(event: KeyboardEvent): void {
    if (this.shell.isMainMenuOpen()) return;
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    this.keys.add(event.code);
    if (event.repeat) return;
    switch (event.code) {
      case "Space":
      case "Enter":
        event.preventDefault();
        if (!this.started && !this.session.online) this.startRun(this.session.levelIndex);
        break;
      case "KeyH":
        event.preventDefault();
        this.hooks.onHelp();
        break;
      case "KeyC":
        event.preventDefault();
        this.hooks.onCheats();
        break;
      case "KeyI":
        event.preventDefault();
        this.hint();
        break;
      case "KeyR":
        event.preventDefault();
        this.restartLevel();
        break;
      case "ShiftLeft":
      case "ShiftRight":
        this.dash();
        break;
      case "Digit1":
      case "Digit2":
      case "Digit3": {
        const run = this.session.state;
        if (run.phase === "draft" && run.draft) {
          const id = run.draft.options[Number(event.code.slice(5)) - 1];
          if (id) this.pickSkill(id);
        }
        break;
      }
      default:
        break;
    }
  }

  private handleKeyUp(event: KeyboardEvent): void {
    this.keys.delete(event.code);
  }

  private handleBlur(): void {
    this.keys.clear();
    this.pointerAttack = false;
  }

  private pollPad(): void {
    if (this.shell.isMainMenuOpen()) return;
    if (this.shell.consumePress(0, "hint")) this.hint();
    if (this.shell.consumePress(0, "dash")) this.dash();
    if (!this.started && !this.session.online && this.shell.isControlDown(0, "hit")) {
      this.startRun(this.session.levelIndex);
    }
  }

  private buildInput(): InputState {
    const left = this.keys.has("KeyA") || this.keys.has("ArrowLeft") || this.shell.isControlDown(0, "left");
    const right = this.keys.has("KeyD") || this.keys.has("ArrowRight") || this.shell.isControlDown(0, "right");
    const up = this.keys.has("KeyW") || this.keys.has("ArrowUp") || this.shell.isControlDown(0, "up");
    const down = this.keys.has("KeyS") || this.keys.has("ArrowDown") || this.shell.isControlDown(0, "down");
    const me = this.localPlayer();
    let aim: number | null = null;
    let aimMode: InputState["aimMode"] = "auto";
    if (this.pointerAim && me) {
      aim = Math.atan2(this.pointerAim.y - me.y, this.pointerAim.x - me.x);
      aimMode = "mouse";
    }
    return {
      mx: (right ? 1 : 0) - (left ? 1 : 0),
      my: (down ? 1 : 0) - (up ? 1 : 0),
      aim,
      atk: this.keys.has("Space") || this.pointerAttack || this.shell.isControlDown(0, "hit"),
      aimMode,
    };
  }

  /** Scene input to the online wire format; a queued dash fires once. */
  private buildOnlineInput(): ZombieOnlineInput {
    const input = this.buildInput();
    const dash = this.dashQueued;
    this.dashQueued = false;
    return {
      type: "move",
      mx: input.mx,
      my: input.my,
      aim: input.aim,
      atk: input.atk,
      aimMode: input.aimMode,
      dash,
    };
  }

  private dash(): void {
    if (this.session.online) {
      this.dashQueued = true;
      return;
    }
    const run = this.session.state;
    const me = run.players[0];
    if (me) tryDash(run, me);
  }

  private toArena(px: number, py: number): { x: number; y: number } {
    const { s, ox, oy } = this.projection;
    return { x: clamp((px - ox) / s, 0, W), y: clamp((py - oy) / s, 0, H) };
  }

  /* -------------------------------- dialogs ------------------------------- */

  menuData(): GameMenuData {
    return {
      eyebrow: "Action",
      title: "Zombie Survival",
      tagline:
        "Roguelite arena: dodge telegraphed attacks, draft endless skill combos, grab weapon drops and survive the 100-level campaign.",
      badges: ["Solo", "Co-op Room"],
      stats: [
        { label: "TERBUKA", value: `${this.session.unlocked}/${CAMPAIGN_LEVELS}` },
        { label: "BEST", value: String(this.session.bestScore) },
      ],
      actions: [
        {
          id: "continue",
          label: "Start / Continue",
          hint: `Level ${this.session.levelIndex}`,
          primary: true,
          onSelect: () => this.startRun(this.session.levelIndex),
        },
        { id: "level-1", label: "Level 1", onSelect: () => this.startRun(1) },
        { id: "help", label: "How to play", keepOpen: true, onSelect: () => this.hooks.onHelp() },
      ],
      note: `Best level ${this.session.bestLevel} · progress tersimpan otomatis.`,
    };
  }

  private startRun(index: number): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("draft");
    this.draftSig = "";
    this.session.start(index);
    this.started = true;
    this.resetView();
    this.updateHud();
  }

  private syncDraftDialog(): void {
    const run = this.session.state;
    const draft = run.draft;
    if (!draft) return;
    const sig = `${draft.options.join(",")}|${JSON.stringify(draft.picks)}|${run.wave}|${run.levelNum}|${draft.nextAction.type}`;
    if (sig !== this.draftSig || !this.shell.isDialogOpen("draft")) {
      this.draftSig = sig;
      const me = this.localPlayer();
      const timer = h("p", { class: "shell-cheat-note", text: "" });
      this.draftTimerEl = timer;
      this.shell.showDialog("draft", {
        title: "Choose a skill",
        wide: true,
        body: h(
          "div",
          {},
          h("p", { class: "shell-cheat-note", text: `Level ${this.session.levelIndex} - wave cleared. Every skill stacks without limit.` }),
          h(
            "div",
            { class: "shell-cheats" },
            ...draft.options.map((id, position) => {
              const skill = SKILL_BY_ID[id];
              const lv = me?.skills[id] ?? 0;
              const button = h(
                "button",
                { class: "shell-button", type: "button" },
                `${skill.icon} ${skill.name} ${lv > 0 ? `Lv${lv}->${lv + 1}` : "(new)"} - ${skill.desc} [${RARITY[skill.rarity].label}] (key ${position + 1})`,
              );
              button.addEventListener("click", () => this.pickSkill(id));
              return button;
            }),
          ),
          timer,
        ),
      });
    }
    if (this.draftTimerEl) {
      const next =
        draft.nextAction.type === "nextLevel"
          ? `Next: level ${draft.nextAction.levelNum}`
          : `Next: wave ${run.waveIndex + 2}/${run.levelDef.waves.length}`;
      this.draftTimerEl.textContent = `${next} - auto-pick in ${Math.max(0, Math.ceil(draft.timer))}s (keys 1-3).`;
    }
  }

  private pickSkill(id: SkillId): void {
    if (this.session.online) {
      this.session.online.sendLocalInput({ type: "draft", skill: id });
      this.shell.hideDialog("draft");
      this.draftSig = "";
      this.draftTimerEl = null;
      return;
    }
    this.session.pickDraft(id);
    this.shell.hideDialog("draft");
    this.draftSig = "";
    this.draftTimerEl = null;
    this.updateHud();
  }

  private showResult(result: ZombieResult): void {
    this.started = false;
    this.updateHud();
    const lines = [
      `Level ${result.level}${result.endless ? " (endless)" : `/${CAMPAIGN_LEVELS}`} - ${result.name}`,
      `Score ${result.score} - best ${result.best} - kills ${result.kills} - skills ${result.skills}`,
      result.newBest ? "New best score!" : "",
      result.cheated ? "Cheats were used - best score was not saved." : "",
      `Unlocked level ${this.session.unlocked}.`,
    ].filter(Boolean);
    this.shell.showDialog("result", {
      title: "The horde got you",
      wide: true,
      body: h("div", {}, ...lines.map((line) => h("p", { text: line }))),
      actions: [
        { label: "Retry level", variant: "primary", onClick: () => this.restartLevel() },
        {
          label: "Start menu",
          onClick: () => {
            this.shell.hideDialog("result");
            this.hooks.onMenu();
          },
        },
      ],
    });
  }

  private showOnlineResult(): void {
    const run = this.session.state;
    const over = run.over;
    this.started = false;
    this.shell.showDialog("result", {
      title: over?.win ? "Arena cleared" : "The horde got you",
      wide: true,
      body: h(
        "div",
        {},
        h("p", {
          text: `Level ${run.levelNum} - score ${over?.score ?? run.score} - kills ${over?.kills ?? run.kills}.`,
        }),
        h("p", { text: "The room run has ended. Leave the room to start another one." }),
      ),
      actions: [{ label: "Close", onClick: () => this.shell.hideDialog("result") }],
    });
    this.updateHud();
  }

  /* -------------------------------- layout -------------------------------- */

  private layout(): void {
    const { width, height } = this.scale;
    const margin = 8;
    const padReserve = this.padVisible ? Math.min(170, height * 0.26) : 0;
    const availableW = Math.max(120, width - margin * 2);
    const availableH = Math.max(160, height - margin * 2 - padReserve);
    const s = clamp(Math.min(availableW / W, availableH / H), 0.1, 4);
    this.projection = {
      s,
      ox: width / 2 - (W * s) / 2,
      oy: margin + (availableH - H * s) / 2,
    };
    this.fieldTile
      ?.setPosition(Math.round(this.px(0)), Math.round(this.py(0)))
      .setSize(Math.max(1, Math.round(W * s)), Math.max(1, Math.round(H * s)));
  }

  private px(x: number): number {
    return this.projection.ox + x * this.projection.s;
  }

  private py(y: number): number {
    return this.projection.oy + y * this.projection.s;
  }

  /* ------------------------------- rendering ------------------------------- */

  private render(): void {
    this.drawBackground();
    this.drawWorld();
    this.drawFx();
    this.drawTexts();
  }

  private drawBackground(): void {
    const g = this.bgG;
    if (!g) return;
    g.clear();
    const { width, height } = this.scale;
    const s = this.projection.s;
    const ax = Math.round(this.px(0));
    const ay = Math.round(this.py(0));
    const aw = Math.max(1, Math.round(W * s));
    const ah = Math.max(1, Math.round(H * s));

    // Desktop behind the arena window.
    pixelRect(g, 0, 0, Math.round(width), Math.round(height), ART.outer);

    // Arena floor studs on the dithered field.
    for (let r = 0; r < ROWS; r += 1) {
      for (let c = 0; c < COLS; c += 1) {
        pixelRect(
          g,
          Math.round(this.px(c * CELL + CELL / 2)),
          Math.round(this.py(r * CELL + CELL / 2)),
          2,
          2,
          ART.grid,
        );
      }
    }

    // Obstacle blocks: raised beveled tiles with rivets.
    for (const index of this.session.state.blocked) {
      const c = index % COLS;
      const r = (index / COLS) | 0;
      const x = Math.round(this.px(c * CELL + 3));
      const y = Math.round(this.py(r * CELL + 3));
      const w = Math.max(2, Math.round((CELL - 6) * s));
      bevelRect(g, x, y, w, w, {
        fill: ART.obstacle,
        light: ART.obstacleLight,
        dark: ART.obstacleDark,
        thickness: 2,
      });
      pixelRect(g, x + 2, y + 2, Math.max(0, w - 4), 2, ART.obstacleDark);
      pixelRect(g, x + 3, y + 3, 2, 2, ART.obstacleLight);
      pixelRect(g, x + w - 5, y + w - 5, 2, 2, ART.obstacleDark);
    }

    // Raised chrome frame around the sunken playfield well.
    bevelRect(g, ax - 4, ay - 4, aw + 8, ah + 8, {
      raised: true,
      light: ART.frameLight,
      dark: ART.frameDark,
      thickness: 3,
    });
    bevelRect(g, ax, ay, aw, ah, {
      raised: false,
      light: ART.frameLight,
      dark: ART.frameDark,
      thickness: 2,
    });
  }

  private drawWorld(): void {
    const g = this.entityG;
    if (!g) return;
    g.clear();
    const run = this.session.state;
    const s = this.projection.s;
    const blink = Math.floor(this.clockMs * 0.012) % 2 === 0;

    /* items */
    for (const item of run.items) {
      if (item.t > 19 && Math.sin(item.t * 12) <= 0) continue;
      const x = Math.round(this.px(item.x));
      const y = Math.round(this.py(item.y + Math.sin(item.t * 3) * 2.5));
      pixelEllipse(
        g,
        x,
        Math.round(this.py(item.y) + Math.max(1, Math.round(9 * s))),
        Math.max(2, Math.round(8 * s)),
        Math.max(1, Math.round(2.5 * s)),
        ART.ink,
      );
      this.drawItem(g, item.type, item.wkey, x, y, s);
    }

    /* zombies */
    for (const zombie of run.zombies) {
      if (zombie.dead) continue;
      this.drawZombie(g, zombie, s);
    }

    /* orbiting blades */
    for (const player of run.players) {
      if (!player.alive || player.stats.orbits <= 0) continue;
      const n = player.stats.orbits;
      for (let i = 0; i < n; i += 1) {
        const a = run.time * 3.2 + (i * Math.PI * 2) / n;
        const bx = Math.round(this.px(player.x + Math.cos(a) * 34));
        const by = Math.round(this.py(player.y + Math.sin(a) * 34));
        const rr = Math.max(2, Math.round(7 * s));
        for (let dy = -rr; dy <= rr; dy += 2) {
          const span = Math.max(0, Math.round((1 - Math.abs(dy) / rr) * 2));
          pixelRect(g, bx - span, by + dy, span * 2 + 1, 2, dy < 0 ? ART.white : ART.silver);
        }
      }
    }

    /* player */
    for (const player of run.players) this.drawPlayer(g, player, s, blink);

    /* shots */
    for (const shot of run.shots) {
      const d = Math.hypot(shot.vx, shot.vy) || 1;
      const x1 = Math.round(this.px(shot.x - (shot.vx / d) * 6));
      const y1 = Math.round(this.py(shot.y - (shot.vy / d) * 6));
      const x2 = Math.round(this.px(shot.x + (shot.vx / d) * 6));
      const y2 = Math.round(this.py(shot.y + (shot.vy / d) * 6));
      pixelLine(g, x1, y1, x2, y2, snap(shot.c), Math.max(1, Math.round((shot.pierce > 0 ? 3 : 2.5) * s)));
    }

    /* aim reticle */
    const me = this.localPlayer();
    if (this.pointerAim && me?.alive && run.phase === "fight") {
      const rx = Math.round(this.px(this.pointerAim.x));
      const ry = Math.round(this.py(this.pointerAim.y));
      const rr = Math.max(3, Math.round(6 * s));
      pixelEllipseOutline(g, rx, ry, rr, rr, ART.green, 2);
      pixelRect(g, rx - 1, ry - 1, 3, 3, ART.green);
    }

    /* boss bar */
    const boss = run.bossId !== null ? run.zombies.find((z) => z.id === run.bossId) : null;
    if (boss) {
      const barW = Math.max(24, Math.round(Math.min(W * 0.7, 340) * s));
      const barH = Math.max(4, Math.round(6 * s));
      const barX = Math.round(this.px(W / 2) - barW / 2);
      const barY = Math.round(this.py(8));
      wellRect(g, barX - 2, barY - 2, barW + 4, barH + 4, ART.ink, {
        thickness: 1,
        light: ART.frameLight,
        dark: ART.frameDark,
      });
      pixelRect(g, barX, barY, barW, barH, ART.dangerDeep);
      pixelRect(g, barX, barY, Math.round(barW * clamp(boss.hp / Math.max(1, boss.maxHp), 0, 1)), barH, ART.bossLight);
    }
  }

  private drawItem(
    g: Phaser.GameObjects.Graphics,
    type: string,
    wkey: keyof typeof WEAPONS | null,
    x: number,
    y: number,
    s: number,
  ): void {
    const unit = Math.max(1, Math.round(2 * s));
    if (type === "weapon") {
      const color = WCOLOR[wkey ?? "bat"] ?? ART.gold;
      const half = Math.round(8 * s);
      bevelRect(g, x - half, y - Math.round(7 * s), half * 2, Math.round(14 * s), {
        fill: ART.ink,
        light: ART.silver,
        dark: ART.frameDark,
        thickness: 1,
      });
      pixelLine(g, x - Math.round(5 * s), y + Math.round(4 * s), x + Math.round(6 * s), y - Math.round(5 * s), color, unit);
    } else if (type === "medkit") {
      const w = Math.max(6, Math.round(14 * s));
      const hgt = Math.max(5, Math.round(11 * s));
      bevelRect(g, x - Math.round(w / 2), y - Math.round(hgt / 2), w, hgt, {
        fill: ART.white,
        light: ART.white,
        dark: ART.gray,
        thickness: 1,
      });
      pixelRect(g, x - 1, y - Math.round(hgt / 3), 2, Math.round(hgt / 1.6), ART.danger);
      pixelRect(g, x - Math.round(w / 3), y - 1, Math.round(w / 1.6), 2, ART.danger);
    } else if (type === "ammo") {
      const w = Math.max(6, Math.round(13 * s));
      const hgt = Math.max(5, Math.round(10 * s));
      bevelRect(g, x - Math.round(w / 2), y - Math.round(hgt / 2), w, hgt, {
        fill: ART.gold,
        light: ART.yellow,
        dark: ART.brown,
        thickness: 1,
      });
      for (const dx of [-0.25, 0, 0.25]) {
        pixelRect(g, Math.round(x + dx * w), y - Math.round(hgt / 4), 1, Math.round(hgt / 2), ART.brown);
      }
    } else if (type === "gem") {
      const rr = Math.max(3, Math.round(7 * s));
      for (let dy = -rr; dy <= rr; dy += 2) {
        const span = Math.max(0, Math.round((1 - Math.abs(dy) / rr) * rr));
        pixelRect(g, x - span, y + dy, span * 2 + 1, 2, dy < 0 ? ART.cyan : ART.blue);
      }
    } else if (type === "nuke") {
      const rr = Math.max(3, Math.round(8 * s));
      pixelEllipse(g, x, y, rr, rr, ART.danger);
      pixelEllipseOutline(g, x, y, rr, rr, ART.magenta, 1);
      pixelEllipse(g, x, y, Math.max(1, Math.round(rr / 3)), Math.max(1, Math.round(rr / 3)), ART.white);
    } else if (type === "shield") {
      const rr = Math.max(3, Math.round(7 * s));
      for (let row = -rr; row <= rr; row += 2) {
        const span =
          row < rr * 0.4
            ? rr
            : Math.max(1, Math.round(rr * (1 - (row - rr * 0.4) / (rr * 0.8))));
        pixelRect(g, x - span, y + row, span * 2, 2, row < 0 ? ART.cyan : ART.blue);
      }
    } else if (type === "coffee") {
      const w = Math.max(5, Math.round(10 * s));
      const hgt = Math.max(4, Math.round(9 * s));
      bevelRect(g, x - Math.round(w / 2), y - Math.round(hgt / 2), w, hgt, {
        fill: ART.brown,
        light: ART.brownLight,
        dark: ART.ink,
        thickness: 1,
      });
      pixelRect(g, x + Math.round(w / 2) - 1, y - Math.round(hgt / 4), unit + 1, Math.max(2, Math.round(hgt / 2)), ART.brownLight);
    }
  }

  private drawZombie(g: Phaser.GameObjects.Graphics, zombie: ZombieState, s: number): void {
    const skin = zSkin(zombie.type);
    const edge = zombie.elite ? ART.gold : skin.stroke;
    const x = Math.round(this.px(zombie.x));
    const y = Math.round(this.py(zombie.y));
    const k = zombie.st === "rise" ? clamp(zombie.t / 0.5, 0, 1) : 1;
    if (k <= 0.34) return;
    const r = Math.max(2, Math.round(zombie.r * s * (0.3 + 0.7 * k)));
    const tele = zombie.st === "windup" || zombie.st === "stompTele" || zombie.st === "chargeTele";

    // Ground shadow.
    pixelEllipse(
      g,
      x,
      Math.round(y + zombie.r * 0.8 * s),
      Math.max(2, Math.round(zombie.r * 0.9 * s)),
      Math.max(1, Math.round(zombie.r * 0.3 * s)),
      ART.ink,
    );

    /* boss telegraphs */
    if (zombie.type === "boss") {
      if (zombie.st === "stompTele") {
        const ringR = Math.max(3, Math.round(95 * clamp(zombie.t / 0.8, 0, 1) * s));
        pixelEllipseOutline(g, x, y, ringR, ringR, ART.danger, Math.max(1, Math.round(2 * s)));
        pixelEllipseOutline(g, x, y, Math.max(2, ringR - 6), Math.max(2, ringR - 6), ART.dangerDeep, 1);
      }
      if (zombie.st === "chargeTele" || zombie.st === "charge") {
        const ex = Math.round(x + Math.cos(zombie.dir) * 240 * s);
        const ey = Math.round(y + Math.sin(zombie.dir) * 240 * s);
        pixelLine(g, x, y, ex, ey, ART.dangerDeep, Math.max(2, Math.round(8 * s)));
        pixelLine(g, x, y, ex, ey, ART.danger, Math.max(1, Math.round(2 * s)));
      }
    }

    /* arms */
    const ax = Math.cos(zombie.dir);
    const ay = Math.sin(zombie.dir);
    const sideX = -ay;
    const sideY = ax;
    const armW = Math.max(1, Math.round(4.5 * s));
    for (const side of [-1, 1]) {
      pixelLine(
        g,
        Math.round(x + ax * r * 0.35 + sideX * side * r * 0.7),
        Math.round(y + ay * r * 0.35 + sideY * side * r * 0.7),
        Math.round(x + ax * (r + 8 * s) + sideX * side * r * 0.45),
        Math.round(y + ay * (r + 8 * s) + sideY * side * r * 0.45),
        skin.fill,
        armW,
      );
    }

    /* body */
    pixelEllipse(g, x, y, r, r, skin.fill);
    pixelEllipseOutline(g, x, y, r, r, edge, Math.max(1, Math.round(2 * s)));

    /* eyes / mouth */
    const eye = Math.max(1, Math.round(2 * s));
    const eyeX = Math.round(x + ax * r * 0.45);
    const eyeY = Math.round(y + ay * r * 0.45);
    const eyeOffX = Math.round(sideX * r * 0.32);
    const eyeOffY = Math.round(sideY * r * 0.32);
    if (zombie.type === "boss") {
      pixelRect(g, eyeX - eyeOffX, eyeY - eyeOffY, eye + 1, eye + 1, ART.bossLight);
      pixelRect(g, eyeX + eyeOffX, eyeY + eyeOffY, eye + 1, eye + 1, ART.bossLight);
    } else {
      pixelRect(g, eyeX - eyeOffX, eyeY - eyeOffY, eye, eye, ART.ink);
      pixelRect(g, eyeX + eyeOffX, eyeY + eyeOffY, eye, eye, ART.ink);
    }

    /* hit flash */
    if (zombie.hitT > 0) pixelEllipse(g, x, y, r, r, ART.white);

    /* hp bar */
    if (zombie.hp < zombie.maxHp) {
      const barW = Math.max(6, Math.round(22 * s));
      const barY = Math.round(y - r - 10 * s);
      pixelRect(g, x - Math.round(barW / 2) - 1, barY - 1, barW + 2, 5, ART.ink);
      pixelRect(g, x - Math.round(barW / 2), barY, barW, 3, ART.dangerDeep);
      pixelRect(g, x - Math.round(barW / 2), barY, Math.round(barW * clamp(zombie.hp / zombie.maxHp, 0, 1)), 3, ART.danger);
    }

    /* wind-up marker */
    if (tele) {
      const top = Math.round(y - r - 24 * s);
      pixelRect(g, x - 1, top, 3, Math.max(4, Math.round(7 * s)), ART.danger);
      pixelRect(g, x - 1, top + Math.max(6, Math.round(9 * s)), 3, 3, ART.danger);
    }

    /* status dots */
    if (zombie.burnT > 0) {
      pixelRect(g, x - r - Math.max(2, Math.round(5 * s)), y - r - Math.max(2, Math.round(5 * s)), 3, 3, ART.yellow);
    }
    if (zombie.slowT > 0) {
      pixelRect(g, x + r + Math.max(1, Math.round(3 * s)), y - r - Math.max(2, Math.round(5 * s)), 3, 3, ART.cyan);
    }
  }

  private drawPlayer(g: Phaser.GameObjects.Graphics, player: PlayerState, s: number, blink: boolean): void {
    const skin = PSKIN[player.color] ?? PSKIN[0];
    const alive = player.alive;
    const body = alive ? skin.body : ART.gray;
    const edge = alive ? skin.edge : ART.frameDark;
    const hood = alive ? skin.hood : ART.frameDark;
    const x = Math.round(this.px(player.x));
    const y = Math.round(this.py(player.y));
    const r = Math.max(3, Math.round(12 * s));
    const blinkNow = player.inv > 0 && blink;

    // Ground shadow.
    pixelEllipse(
      g,
      x,
      Math.round(y + 11 * s),
      Math.max(3, Math.round(11 * s)),
      Math.max(1, Math.round(3.5 * s)),
      ART.ink,
    );

    /* shield */
    if (player.shield > 0) {
      pixelEllipseOutline(g, x, y, r + 5, r + 5, ART.cyan, 2);
    }

    /* weapon behind the body for melee */
    const weapon = WEAPONS[player.weapon];
    const weaponColor = WCOLOR[player.weapon] ?? ART.gold;
    if (alive) {
      const reach = Math.max(2, Math.round((weapon.kind === "melee" ? weapon.range + player.stats.rangeAdd : 30) * s));
      const hx = Math.round(x + Math.cos(player.face) * reach);
      const hy = Math.round(y + Math.sin(player.face) * reach);
      pixelLine(g, x, y, hx, hy, weaponColor, Math.max(1, Math.round(2.5 * s)));
      if (weapon.kind === "melee" && player.swingT > 0) {
        const half = ((weapon.half + player.stats.arcAdd) * Math.PI) / 180;
        const range = Math.max(3, Math.round((weapon.range + player.stats.rangeAdd) * s));
        for (let i = 0; i <= 8; i += 1) {
          const a = player.face - half + (half * 2 * i) / 8;
          pixelRect(
            g,
            Math.round(x + Math.cos(a) * range),
            Math.round(y + Math.sin(a) * range),
            2,
            2,
            i % 2 === 0 ? ART.yellow : ART.olive,
          );
        }
      }
    }

    /* body */
    if (!blinkNow) {
      pixelEllipse(g, x, y, r, r, body);
      pixelEllipseOutline(g, x, y, r, r, edge, Math.max(1, Math.round(2 * s)));
      for (let dy = -r; dy <= -1; dy += 2) {
        const span = Math.floor(Math.sqrt(Math.max(0, r * r - dy * dy)));
        pixelRect(g, x - span, y + dy, span * 2 + 1, 2, hood);
      }
    }

    /* face */
    const ex = Math.round(Math.cos(player.face) * 2 * s);
    const ey = Math.round(Math.sin(player.face) * 2 * s);
    if (alive) {
      const eye = Math.max(1, Math.round(2 * s));
      pixelRect(g, x - Math.round(3.5 * s) + ex, y - Math.round(1 * s) + ey, eye, eye, ART.ink);
      pixelRect(g, x + Math.round(3.5 * s) + ex, y - Math.round(1 * s) + ey, eye, eye, ART.ink);
    } else {
      const arm = Math.max(2, Math.round(3 * s));
      pixelLine(g, x - Math.round(5 * s), y - Math.round(3 * s), x - Math.round(2 * s), y, ART.ink, 1);
      pixelLine(g, x - Math.round(2 * s), y - Math.round(3 * s), x - Math.round(5 * s), y, ART.ink, 1);
      pixelLine(g, x + arm, y - Math.round(3 * s), x + arm + Math.round(3 * s), y, ART.ink, 1);
      pixelLine(g, x + arm + Math.round(3 * s), y - Math.round(3 * s), x + arm, y, ART.ink, 1);
    }

    /* invulnerability shimmer */
    if (blinkNow && alive) {
      pixelEllipseOutline(g, x, y, r + 6, r + 6, ART.white, 1);
    }
  }

  private drawFx(): void {
    const g = this.fxG;
    if (!g) return;
    g.clear();
    const s = this.projection.s;
    for (const ring of this.session.state.rings) {
      const k = clamp(ring.t / ring.dur, 0, 1);
      const radius = Math.max(2, Math.round((ring.r0 + (ring.r1 - ring.r0) * k) * s));
      const thickness = Math.max(1, Math.round(ring.w * (1 - k) + 1));
      pixelEllipseOutline(g, Math.round(this.px(ring.x)), Math.round(this.py(ring.y)), radius, radius, snap(ring.c), thickness);
    }

    /* shake the whole drawn world by offsetting the graphics containers */
    const shake = this.session.state.shake > 0 ? this.session.state.shake * 14 : 0;
    const ox = shake ? Math.round((Math.random() - 0.5) * shake) : 0;
    const oy = shake ? Math.round((Math.random() - 0.5) * shake) : 0;
    if (this.entityG) this.entityG.setPosition(ox, oy);
    if (this.fxG) this.fxG.setPosition(ox, oy);
  }

  private drawTexts(): void {
    const run = this.session.state;
    const s = this.projection.s;
    const banner = this.bannerText;
    const sub = this.bannerSub;
    const bossLabel = this.bossLabel;
    const hint = this.hintText;
    const toast = this.toastText;
    if (!banner || !sub || !bossLabel || !hint || !toast) return;

    if (run.banner) {
      const k = clamp(run.banner.t / 0.4, 0, 1);
      banner.setText(run.banner.txt).setAlpha(k);
      sub.setText(run.banner.sub).setAlpha(k);
    } else {
      banner.setAlpha(0);
      sub.setAlpha(0);
    }
    banner.setPosition(Math.round(this.px(W / 2)), Math.round(this.py(H * 0.4)));
    sub.setPosition(Math.round(this.px(W / 2)), Math.round(this.py(H * 0.4) + 28 * Math.max(0.7, Math.min(1.4, s))));

    const boss = run.bossId !== null ? run.zombies.find((z) => z.id === run.bossId) : null;
    if (boss) {
      bossLabel.setAlpha(1).setPosition(Math.round(this.px(W / 2)), Math.round(this.py(2)));
    } else {
      bossLabel.setAlpha(0);
    }

    const hintLine = this.session.hintOn ? this.session.hint : "";
    hint
      .setText(hintLine)
      .setAlpha(hintLine ? 0.95 : 0)
      .setPosition(Math.round(this.px(8)), Math.round(this.py(H - 8)));

    toast
      .setText(this.toastT > 0 ? this.toast : "")
      .setAlpha(this.toastT > 0 ? Math.min(1, this.toastT) : 0)
      .setPosition(Math.round(this.px(8)), Math.round(this.py(H - 24)));

    /* floating combat text */
    const seen = new Set<number>();
    for (const entry of run.pops) {
      seen.add(entry.id);
      let node = this.popTexts.get(entry.id);
      if (!node) {
        node = this.add.text(0, 0, "", pixelTextStyle(12, hex(VGA.white), { bold: true })).setOrigin(0.5);
        this.popTexts.set(entry.id, node);
      }
      const k = entry.t / 0.6;
      node
        .setText(entry.txt)
        .setColor(hex(snap(entry.c)))
        .setPosition(Math.round(this.px(entry.x)), Math.round(this.py(entry.y - 24 * k)))
        .setAlpha(1 - k);
    }
    for (const [id, node] of this.popTexts) {
      if (!seen.has(id)) {
        node.destroy();
        this.popTexts.delete(id);
      }
    }
  }

  /* -------------------------------- helpers -------------------------------- */

  /** Seat this client controls: the room seat online, seat 0 offline. */
  private localSeat(): number {
    const seat = this.session.online?.seat ?? 0;
    return seat >= 0 && seat < this.session.state.players.length ? seat : 0;
  }

  private localPlayer(): PlayerState | null {
    return this.session.state.players[this.localSeat()] ?? null;
  }

  private resetView(): void {
    this.keys.clear();
    this.pointerAttack = false;
    this.pointerAim = null;
    this.dashQueued = false;
    this.onlineResultShown = false;
    for (const node of this.popTexts.values()) node.destroy();
    this.popTexts.clear();
    this.lastCleared = 0;
    this.lastWave = 0;
    this.lastLevel = this.session.levelIndex;
    this.toast = "";
    this.toastT = 0;
  }

  private noticeTransitions(): void {
    const run = this.session.state;
    if (run.clearedLevel !== null && run.clearedLevel !== this.lastCleared) {
      this.lastCleared = run.clearedLevel;
      this.showToast(
        run.clearedLevel >= CAMPAIGN_LEVELS
          ? run.clearedLevel === CAMPAIGN_LEVELS
            ? "Level 100 cleared! Endless mode unlocked (101+)."
            : `Endless level ${run.clearedLevel} cleared!`
          : `Level ${run.clearedLevel} cleared!`,
      );
    }
    if (run.wave !== this.lastWave && run.wave > 1) {
      this.lastWave = run.wave;
      this.showToast(`Wave ${run.wave}/${run.levelDef.waves.length}`);
    } else if (run.wave > this.lastWave) {
      this.lastWave = run.wave;
    }
    if (this.session.levelIndex !== this.lastLevel) {
      this.lastLevel = this.session.levelIndex;
      this.lastCleared = 0;
      this.lastWave = 0;
      this.showToast(`Level ${this.session.levelIndex}: ${run.levelDef.name}`);
    }
  }

  private showToast(message: string): void {
    this.toast = message;
    this.toastT = 2.6;
  }

  /* ---------------------------------- HUD ---------------------------------- */

  private updateHud(): void {
    const run = this.session.state;
    const me = this.localPlayer();
    const level = this.session.levelIndex;
    this.shell.setChip("level", this.session.endless ? `E${level}` : `${level}/${CAMPAIGN_LEVELS}`);
    this.shell.setChip("wave", `${Math.min(run.wave, run.levelDef.waves.length)}/${run.levelDef.waves.length}`);
    this.shell.setChip("hp", me ? (me.alive ? String(Math.round(me.hp)) : "DOWN") : "-");
    this.shell.setChip("score", String(run.score));
    this.shell.setChip("best", String(this.session.bestScore));
    this.shell.setChip("kills", `${run.levelKills}/${run.levelDef.target.kills}`);
    this.shell.setChip("status", this.statusText());
    const anyCheat = Object.values(run.cheats).some(Boolean) || run.cheated;
    this.shell.setChip("cheat", anyCheat ? "on" : "off");
  }

  private statusText(): string {
    const run = this.session.state;
    if (run.phase === "over") return "Game over";
    if (!this.started) return "Ready";
    if (run.phase === "draft") return "Draft";
    if (this.shell.isPaused()) return "Paused";
    if (run.bossId !== null) return "Boss fight";
    return "Fighting";
  }
}
