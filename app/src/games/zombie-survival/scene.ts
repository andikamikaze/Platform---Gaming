/*
 * Phaser view for Zombie Survival. Rules and the simulation live in logic.ts
 * and the campaign state in session.ts; this file draws the arena, zombies,
 * loot, shots and effects, and turns keyboard, pointer and touch-pad input into
 * seat inputs.
 */
import Phaser from "phaser";
import { h } from "../../app/dom";
import type { GameShell } from "../../shell/GameShell";
import {
  CELL,
  COLS,
  H,
  PLAYER_PALETTES,
  RARITY,
  ROWS,
  SKILL_BY_ID,
  W,
  WEAPONS,
  ZTYPES,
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
const UI_FONT = "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";

interface Projection {
  s: number;
  ox: number;
  oy: number;
}

export interface ZombieSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

const COL = {
  bg: 0x171b16,
  arena: 0x161a15,
  arenaEdge: 0x2a3327,
  obstacle: 0x262b24,
  obstacleEdge: 0x3a4136,
  dot: 0xffffff,
  white: 0xffffff,
  danger: 0xef4444,
  boss: 0xa78bfa,
  bossEdge: 0xddd6fe,
  gold: 0xfbbf24,
  green: 0xa3e635,
  cyan: 0x22d3ee,
  blue: 0x38bdf8,
  brown: 0xa16207,
} as const;

export class ZombieSurvivalScene extends Phaser.Scene {
  readonly session: ZombieSession;

  private readonly shell: GameShell;
  private readonly hooks: ZombieSceneHooks;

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
    this.cameras.main.setBackgroundColor(COL.bg);
    this.input.mouse?.disableContextMenu();
    this.bgG = this.add.graphics();
    this.entityG = this.add.graphics();
    this.fxG = this.add.graphics();

    const textStyle = {
      fontFamily: UI_FONT,
      fontStyle: "bold",
      color: "#f5f5f4",
    } as const;
    this.bannerText = this.add.text(0, 0, "", { ...textStyle, fontSize: "30px" }).setOrigin(0.5).setAlpha(0);
    this.bannerSub = this.add.text(0, 0, "", { ...textStyle, fontSize: "13px", color: "#d6d3d1" }).setOrigin(0.5).setAlpha(0);
    this.bossLabel = this.add.text(0, 0, "THE ABOMINATION", { ...textStyle, fontSize: "10px", color: "#e9d5ff" }).setOrigin(0.5).setAlpha(0);
    this.hintText = this.add.text(0, 0, "", { ...textStyle, fontSize: "10px", color: "#d9f99d" }).setOrigin(0, 1).setAlpha(0);
    this.toastText = this.add.text(0, 0, "", { ...textStyle, fontSize: "10px", color: "#fef3c7" }).setOrigin(0, 1).setAlpha(0);

    this.padVisible = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
    this.shell.setPadsVisible(this.padVisible);
    this.layout();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.lastLevel = this.session.levelIndex;
    this.ready = true;
    this.updateHud();
    if (!this.session.online) this.openStartDialog();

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

  private openStartDialog(): void {
    this.started = false;
    this.shell.showDialog("start", {
      title: "Zombie Survival",
      wide: true,
      body: h(
        "div",
        {},
        h("p", {
          text: "Roguelite arena: dodge telegraphed attacks, draft endless skill combos, grab weapon drops and survive the 100-level campaign.",
        }),
        h("p", {
          text: `Progress: unlocked level ${this.session.unlocked}/${CAMPAIGN_LEVELS} - best score ${this.session.bestScore} - best level ${this.session.bestLevel}.`,
        }),
        h(
          "ul",
          {},
          h("li", { text: "Move: WASD / arrows or the touch D-pad. Aim: mouse (auto-aim otherwise)." }),
          h("li", { text: "Attack: click, Space or HIT. Dash: Shift, right-click or DASH." }),
          h("li", { text: "1-3 draft a skill - I hint - H help - C cheats - R restart - P pause." }),
        ),
      ),
      actions: [
        { label: "Start / Continue", variant: "primary", onClick: () => this.startRun(this.session.levelIndex) },
        { label: "Level 1", onClick: () => this.startRun(1) },
        { label: "How to play", onClick: () => this.hooks.onHelp() },
      ],
    });
  }

  private startRun(index: number): void {
    this.shell.hideDialog("start");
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
        { label: "Start menu", onClick: () => this.openStartDialog() },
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
    g.fillStyle(COL.bg, 1);
    g.fillRect(0, 0, width, height);
    g.fillStyle(COL.arena, 1);
    g.fillRect(this.px(0), this.py(0), W * s, H * s);

    for (let r = 0; r < ROWS; r += 1) {
      for (let c = 0; c < COLS; c += 1) {
        g.fillStyle(COL.dot, 0.03);
        g.fillCircle(this.px(c * CELL + CELL / 2), this.py(r * CELL + CELL / 2), 1.3);
      }
    }

    for (const index of this.session.state.blocked) {
      const c = index % COLS;
      const r = (index / COLS) | 0;
      const x = this.px(c * CELL + 3);
      const y = this.py(r * CELL + 3);
      const w = (CELL - 6) * s;
      g.fillStyle(COL.obstacle, 1);
      g.fillRoundedRect(x, y, w, w, 7 * s);
      g.lineStyle(1.5, COL.obstacleEdge, 1);
      g.strokeRoundedRect(x, y, w, w, 7 * s);
      g.fillStyle(COL.white, 0.03);
      g.fillRoundedRect(x + 4 * s, y + 4 * s, w - 8 * s, 4 * s, 2 * s);
    }

    g.lineStyle(2, COL.arenaEdge, 1);
    g.strokeRect(this.px(0), this.py(0), W * s, H * s);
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
      const x = this.px(item.x);
      const y = this.py(item.y + Math.sin(item.t * 3) * 2.5);
      const alpha = item.t > 19 ? (Math.sin(item.t * 12) > 0 ? 1 : 0.25) : 1;
      g.fillStyle(0x000000, 0.25 * alpha);
      g.fillEllipse(x, y + 9 * s, 16 * s, 5 * s);
      this.drawItem(g, item.type, item.wkey, x, y, s, alpha);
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
        const bx = this.px(player.x + Math.cos(a) * 34);
        const by = this.py(player.y + Math.sin(a) * 34);
        g.fillStyle(0xe2e8f0, 1);
        g.beginPath();
        g.moveTo(bx, by - 7 * s);
        g.lineTo(bx + 3 * s, by);
        g.lineTo(bx, by + 7 * s);
        g.lineTo(bx - 3 * s, by);
        g.closePath();
        g.fillPath();
        g.lineStyle(1, 0x94a3b8, 1);
        g.strokePath();
      }
    }

    /* player */
    for (const player of run.players) this.drawPlayer(g, player, s, blink);

    /* shots */
    for (const shot of run.shots) {
      const d = Math.hypot(shot.vx, shot.vy) || 1;
      const x1 = this.px(shot.x - (shot.vx / d) * 6);
      const y1 = this.py(shot.y - (shot.vy / d) * 6);
      const x2 = this.px(shot.x + (shot.vx / d) * 6);
      const y2 = this.py(shot.y + (shot.vy / d) * 6);
      g.lineStyle((shot.pierce > 0 ? 3 : 2.5) * s, Phaser.Display.Color.HexStringToColor(shot.c).color, 1);
      g.lineBetween(x1, y1, x2, y2);
    }

    /* aim reticle */
    const me = this.localPlayer();
    if (this.pointerAim && me?.alive && run.phase === "fight") {
      g.lineStyle(1.5 * s, COL.green, 0.8);
      g.strokeCircle(this.px(this.pointerAim.x), this.py(this.pointerAim.y), 6 * s);
    }

    /* boss bar */
    const boss = run.bossId !== null ? run.zombies.find((z) => z.id === run.bossId) : null;
    if (boss) {
      const barW = Math.min(W * 0.7, 340) * s;
      const barX = this.px(W / 2) - barW / 2;
      const barY = this.py(8);
      g.fillStyle(COL.white, 0.13);
      g.fillRoundedRect(barX, barY, barW, 7 * s, 3.5 * s);
      g.fillStyle(COL.boss, 1);
      g.fillRoundedRect(barX, barY, Math.max(0, barW * clamp(boss.hp / Math.max(1, boss.maxHp), 0, 1)), 7 * s, 3.5 * s);
      g.lineStyle(1, COL.white, 0.25);
      g.strokeRoundedRect(barX, barY, barW, 7 * s, 3.5 * s);
    }
  }

  private drawItem(
    g: Phaser.GameObjects.Graphics,
    type: string,
    wkey: keyof typeof WEAPONS | null,
    x: number,
    y: number,
    s: number,
    alpha: number,
  ): void {
    if (type === "weapon") {
      const weapon = wkey ? WEAPONS[wkey] : WEAPONS.bat;
      const color = Phaser.Display.Color.HexStringToColor(weapon.color).color;
      g.fillStyle(0x1e293b, alpha);
      g.fillRoundedRect(x - 9 * s, y - 8 * s, 18 * s, 16 * s, 3 * s);
      g.lineStyle(1.5 * s, color, alpha);
      g.strokeRoundedRect(x - 9 * s, y - 8 * s, 18 * s, 16 * s, 3 * s);
      g.lineBetween(x - 5 * s, y + 4 * s, x + 6 * s, y - 5 * s);
    } else if (type === "medkit") {
      g.fillStyle(0xfafaf9, alpha);
      g.fillRoundedRect(x - 8 * s, y - 6 * s, 16 * s, 13 * s, 3 * s);
      g.lineStyle(1, 0xd6d3d1, alpha);
      g.strokeRoundedRect(x - 8 * s, y - 6 * s, 16 * s, 13 * s, 3 * s);
      g.fillStyle(0xef4444, alpha);
      g.fillRect(x - 1.5 * s, y - 3.5 * s, 3 * s, 8 * s);
      g.fillRect(x - 4 * s, y - 1 * s, 8 * s, 3 * s);
    } else if (type === "ammo") {
      g.fillStyle(0xfbbf24, alpha);
      g.fillRoundedRect(x - 7 * s, y - 5 * s, 14 * s, 11 * s, 2 * s);
      g.lineStyle(1, 0x92400e, alpha);
      g.strokeRoundedRect(x - 7 * s, y - 5 * s, 14 * s, 11 * s, 2 * s);
      for (const dx of [-3.5, 0, 3.5]) g.lineBetween(x + dx * s, y - 2 * s, x + dx * s, y + 3 * s);
    } else if (type === "gem") {
      g.fillStyle(0x22d3ee, alpha);
      g.beginPath();
      g.moveTo(x, y - 8 * s);
      g.lineTo(x + 7 * s, y);
      g.lineTo(x, y + 8 * s);
      g.lineTo(x - 7 * s, y);
      g.closePath();
      g.fillPath();
      g.lineStyle(1.5 * s, 0xa5f3fc, alpha);
      g.strokePath();
    } else if (type === "nuke") {
      g.fillStyle(0xef4444, alpha);
      g.fillCircle(x, y, 8 * s);
      g.lineStyle(1.5 * s, 0xfecaca, alpha);
      g.strokeCircle(x, y, 8 * s);
      g.fillStyle(0xfecaca, alpha);
      g.fillCircle(x, y, 2.5 * s);
    } else if (type === "shield") {
      g.fillStyle(0x60a5fa, alpha);
      g.beginPath();
      g.moveTo(x, y - 8 * s);
      g.lineTo(x + 7 * s, y - 5 * s);
      g.lineTo(x + 7 * s, y + s);
      g.lineTo(x, y + 9 * s);
      g.lineTo(x - 7 * s, y + s);
      g.lineTo(x - 7 * s, y - 5 * s);
      g.closePath();
      g.fillPath();
      g.lineStyle(1.5 * s, 0xdbeafe, alpha);
      g.strokePath();
    } else if (type === "coffee") {
      g.fillStyle(0xa16207, alpha);
      g.fillRoundedRect(x - 6 * s, y - 4 * s, 11 * s, 10 * s, 2 * s);
      g.lineStyle(1.6 * s, 0x713f12, alpha);
      g.strokeRoundedRect(x - 6 * s, y - 4 * s, 11 * s, 10 * s, 2 * s);
      g.beginPath();
      g.arc(x + 6 * s, y + s, 4 * s, -Math.PI / 2, Math.PI / 2);
      g.strokePath();
    }
  }

  private drawZombie(g: Phaser.GameObjects.Graphics, zombie: ZombieState, s: number): void {
    const def = ZTYPES[zombie.type];
    const fill = Phaser.Display.Color.HexStringToColor(def.fill).color;
    const stroke = Phaser.Display.Color.HexStringToColor(zombie.elite ? "#fbbf24" : def.stroke).color;
    const x = this.px(zombie.x);
    const y = this.py(zombie.y);
    const k = zombie.st === "rise" ? clamp(zombie.t / 0.5, 0, 1) : 1;
    const r = zombie.r * s * (0.3 + 0.7 * k);
    const alpha = k;
    const tele = zombie.st === "windup" || zombie.st === "stompTele" || zombie.st === "chargeTele";

    g.fillStyle(0x000000, 0.28 * alpha);
    g.fillEllipse(x, y + zombie.r * 0.8 * s, zombie.r * 1.8 * s, zombie.r * 0.6 * s);

    /* boss telegraphs */
    if (zombie.type === "boss") {
      if (zombie.st === "stompTele") {
        const ringR = 95 * clamp(zombie.t / 0.8, 0, 1) * s;
        g.lineStyle(2 * s, COL.danger, 0.8);
        g.strokeCircle(x, y, ringR);
        g.fillStyle(COL.danger, 0.12);
        g.fillCircle(x, y, ringR);
      }
      if (zombie.st === "chargeTele" || zombie.st === "charge") {
        const ex = x + Math.cos(zombie.dir) * 240 * s;
        const ey = y + Math.sin(zombie.dir) * 240 * s;
        g.lineStyle(26 * s, COL.danger, zombie.st === "charge" ? 0.3 : 0.16);
        g.lineBetween(x, y, ex, ey);
        g.lineStyle(1.5 * s, COL.danger, 0.7);
        g.lineBetween(x, y, ex, ey);
      }
    }

    /* arms */
    const ax = Math.cos(zombie.dir);
    const ay = Math.sin(zombie.dir);
    const sideX = -ay;
    const sideY = ax;
    g.lineStyle(4.5 * s, fill, alpha);
    for (const side of [-1, 1]) {
      g.lineBetween(
        x + ax * r * 0.35 + sideX * side * r * 0.7,
        y + ay * r * 0.35 + sideY * side * r * 0.7,
        x + ax * (r + 8 * s) + sideX * side * r * 0.45,
        y + ay * (r + 8 * s) + sideY * side * r * 0.45,
      );
    }

    /* body */
    g.fillStyle(fill, alpha);
    g.fillRoundedRect(x - r, y - r, r * 2, r * 2, r * 0.55);
    g.lineStyle(2 * s, stroke, alpha);
    g.strokeRoundedRect(x - r, y - r, r * 2, r * 2, r * 0.55);

    /* eyes / mouth */
    if (zombie.type === "boss") {
      g.fillStyle(0xf0abfc, alpha);
      g.fillCircle(x + ax * r * 0.45 - sideX * r * 0.32, y + ay * r * 0.45 - sideY * r * 0.32, 3 * s);
      g.fillCircle(x + ax * r * 0.45 + sideX * r * 0.32, y + ay * r * 0.45 + sideY * r * 0.32, 3 * s);
    } else {
      g.fillStyle(0x101410, alpha);
      g.fillCircle(x + ax * r * 0.45 - sideX * r * 0.32, y + ay * r * 0.45 - sideY * r * 0.32, 1.8 * s);
      g.fillCircle(x + ax * r * 0.45 + sideX * r * 0.32, y + ay * r * 0.45 + sideY * r * 0.32, 1.8 * s);
    }

    /* hit flash */
    if (zombie.hitT > 0) {
      g.fillStyle(COL.white, 0.6);
      g.fillRoundedRect(x - r, y - r, r * 2, r * 2, r * 0.55);
    }

    /* hp bar */
    if (zombie.hp < zombie.maxHp) {
      const barW = 22 * s;
      g.fillStyle(COL.white, 0.15);
      g.fillRect(x - barW / 2, y - r - 10 * s, barW, 3 * s);
      g.fillStyle(0xf87171, 1);
      g.fillRect(x - barW / 2, y - r - 10 * s, barW * clamp(zombie.hp / zombie.maxHp, 0, 1), 3 * s);
    }

    /* wind-up marker */
    if (tele) {
      g.fillStyle(COL.danger, 1);
      g.fillRect(x - 1.3 * s, y - r - 24 * s, 2.6 * s, 8 * s);
      g.fillCircle(x, y - r - 13 * s, 1.6 * s);
    }

    /* status dots */
    if (zombie.burnT > 0) {
      g.fillStyle(0xfb923c, 1);
      g.fillCircle(x - r - 5 * s, y - r - 5 * s, 2.5 * s);
    }
    if (zombie.slowT > 0) {
      g.fillStyle(0x60a5fa, 1);
      g.fillCircle(x + r + 5 * s, y - r - 5 * s, 2.5 * s);
    }
  }

  private drawPlayer(g: Phaser.GameObjects.Graphics, player: PlayerState, s: number, blink: boolean): void {
    const palette = PLAYER_PALETTES[player.color] ?? PLAYER_PALETTES[0]!;
    const body = Phaser.Display.Color.HexStringToColor(player.alive ? palette.body : "#57534e").color;
    const edge = Phaser.Display.Color.HexStringToColor(player.alive ? palette.edge : "#44403c").color;
    const hood = Phaser.Display.Color.HexStringToColor(player.alive ? palette.hood : "#44403c").color;
    const x = this.px(player.x);
    const y = this.py(player.y);
    const alpha = player.alive ? (player.inv > 0 && blink ? 0.55 : 1) : 0.5;
    const r = 12 * s;

    g.fillStyle(0x000000, 0.3 * alpha);
    g.fillEllipse(x, y + 11 * s, 22 * s, 7 * s);

    /* shield */
    if (player.shield > 0) {
      g.lineStyle(2 * s, COL.blue, 0.9);
      g.strokeCircle(x, y, 17 * s);
    }

    /* weapon behind the body for melee */
    const weapon = WEAPONS[player.weapon];
    const weaponColor = Phaser.Display.Color.HexStringToColor(weapon.color).color;
    if (player.alive) {
      const reach = (weapon.kind === "melee" ? weapon.range + player.stats.rangeAdd : 30) * s;
      g.lineStyle(3 * s, weaponColor, 0.95);
      g.lineBetween(x, y, x + Math.cos(player.face) * reach, y + Math.sin(player.face) * reach);
      if (weapon.kind === "melee" && player.swingT > 0) {
        const half = ((weapon.half + player.stats.arcAdd) * Math.PI) / 180;
        const range = (weapon.range + player.stats.rangeAdd) * s;
        g.fillStyle(0xfef3c7, 0.2);
        g.lineStyle(2 * s, 0xfde68a, 0.9);
        g.beginPath();
        g.moveTo(x, y);
        g.arc(x, y, range, player.face - half, player.face + half);
        g.closePath();
        g.fillPath();
        g.strokePath();
      }
    }

    /* body */
    g.fillStyle(body, alpha);
    g.fillCircle(x, y, r);
    g.lineStyle(2 * s, edge, alpha);
    g.strokeCircle(x, y, r);

    /* hood */
    g.lineStyle(5 * s, hood, alpha);
    g.beginPath();
    g.arc(x, y - 5 * s, 11 * s, Math.PI, 0);
    g.strokePath();

    if (player.alive) {
      g.fillStyle(0x0b1020, alpha);
      const ex = Math.cos(player.face) * 2 * s;
      const ey = Math.sin(player.face) * 2 * s;
      g.fillCircle(x - 3.5 * s + ex, y - 1 * s + ey, 1.9 * s);
      g.fillCircle(x + 3.5 * s + ex, y - 1 * s + ey, 1.9 * s);
    } else {
      g.lineStyle(1.8 * s, 0x0b1020, alpha);
      g.lineBetween(x - 5.5 * s, y - 3 * s, x - 1.5 * s, y + s);
      g.lineBetween(x - 1.5 * s, y - 3 * s, x - 5.5 * s, y + s);
      g.lineBetween(x + 1.5 * s, y - 3 * s, x + 5.5 * s, y + s);
      g.lineBetween(x + 5.5 * s, y - 3 * s, x + 1.5 * s, y + s);
    }

    /* invulnerability shimmer */
    if (player.inv > 0 && blink && player.alive) {
      g.lineStyle(1.5 * s, COL.white, 0.4);
      g.strokeCircle(x, y, 20 * s);
    }
  }

  private drawFx(): void {
    const g = this.fxG;
    if (!g) return;
    g.clear();
    const s = this.projection.s;
    for (const ring of this.session.state.rings) {
      const k = clamp(ring.t / ring.dur, 0, 1);
      const radius = (ring.r0 + (ring.r1 - ring.r0) * k) * s;
      const color = Phaser.Display.Color.HexStringToColor(ring.c).color;
      if (ring.fill) {
        g.fillStyle(color, 0.15 * (1 - k));
        g.fillCircle(this.px(ring.x), this.py(ring.y), radius);
      }
      g.lineStyle(Math.max(0.5, ring.w * (1 - k) + 0.5) * s, color, 0.9 * (1 - k));
      g.strokeCircle(this.px(ring.x), this.py(ring.y), radius);
    }

    /* shake the whole drawn world by offsetting the graphics containers */
    const shake = this.session.state.shake > 0 ? this.session.state.shake * 14 : 0;
    const ox = shake ? (Math.random() - 0.5) * shake : 0;
    const oy = shake ? (Math.random() - 0.5) * shake : 0;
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
      banner.setText(run.banner.txt).setAlpha(k).setFontSize(30 * Math.max(0.7, Math.min(1.4, s)));
      sub.setText(run.banner.sub).setAlpha(k).setFontSize(13 * Math.max(0.7, Math.min(1.4, s)));
    } else {
      banner.setAlpha(0);
      sub.setAlpha(0);
    }
    banner.setPosition(this.px(W / 2), this.py(H * 0.4));
    sub.setPosition(this.px(W / 2), this.py(H * 0.4) + 28 * Math.max(0.7, Math.min(1.4, s)));

    const boss = run.bossId !== null ? run.zombies.find((z) => z.id === run.bossId) : null;
    if (boss) {
      bossLabel.setAlpha(1).setPosition(this.px(W / 2), this.py(2));
    } else {
      bossLabel.setAlpha(0);
    }

    const hintLine = this.session.hintOn ? this.session.hint : "";
    hint
      .setText(hintLine)
      .setAlpha(hintLine ? 0.95 : 0)
      .setFontSize(10 * Math.max(0.85, Math.min(1.4, s)))
      .setPosition(this.px(8), this.py(H - 8));

    toast
      .setText(this.toastT > 0 ? this.toast : "")
      .setAlpha(this.toastT > 0 ? Math.min(1, this.toastT) : 0)
      .setFontSize(10 * Math.max(0.85, Math.min(1.4, s)))
      .setPosition(this.px(8), this.py(H - 24));

    /* floating combat text */
    const seen = new Set<number>();
    for (const entry of run.pops) {
      seen.add(entry.id);
      let node = this.popTexts.get(entry.id);
      if (!node) {
        node = this.add
          .text(0, 0, "", { fontFamily: UI_FONT, fontSize: "11px", fontStyle: "bold", color: "#ffffff" })
          .setOrigin(0.5);
        this.popTexts.set(entry.id, node);
      }
      const k = entry.t / 0.6;
      node
        .setText(entry.txt)
        .setColor(entry.c)
        .setFontSize(Math.max(6, entry.size * Math.max(0.7, Math.min(1.6, s))))
        .setPosition(this.px(entry.x), this.py(entry.y - 24 * k))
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
