/*
 * Phaser view for Piano Tiles: the four-lane board, falling tiles, the note
 * line, strikes and judge popups. Rules and the chart live in
 * logic.ts/session.ts; this file only renders and forwards input.
 */
import Phaser from "phaser";
import { h } from "../../app/dom";
import { tokenColor, tokenValue } from "../../assets/tokens";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import {
  CAMPAIGN_LEVELS,
  LANE_KEYS,
  LANES,
  STRIKES,
  TILE_H,
  ZONE_BOT,
  ZONE_CENTER,
  ZONE_TOP,
  clamp,
} from "./logic";
import { type CheatKey, type PianoTilesResult, PianoTilesSession } from "./session";

const VIEW_W = 320;
const VIEW_H = 480;
const LANE_W = VIEW_W / LANES;

const BACKGROUND = tokenColor("color-bg", "dark") ?? 0x0b1020;
const PANEL = tokenColor("color-surface", "dark") ?? 0x171b23;
const EDGE = tokenColor("color-border", "dark") ?? 0x2b3340;
const ACCENT = tokenColor("color-primary", "dark") ?? 0x7aa7ff;
const SUCCESS = tokenColor("color-success", "dark") ?? 0x3ecf8e;
const DANGER = tokenColor("color-danger", "dark") ?? 0xff6b6b;
const WARN = tokenColor("color-warning", "dark") ?? 0xf0b357;
const MUTED = tokenValue("color-text-muted", "dark") || "#9aa4b5";

/** Legacy P1/P2 identity, lifted for the dark board. */
const P1_COLOR = 0x8b5cf6;
const P2_COLOR = 0x14b8a6;

const MONO_FONT = "ui-monospace, SFMono-Regular, Menlo, monospace";

export interface PianoTilesSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

export class PianoTilesScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: PianoTilesSceneHooks;
  private readonly session: PianoTilesSession;

  private world: Phaser.GameObjects.Container | null = null;
  private boardG: Phaser.GameObjects.Graphics | null = null;
  private tilesG: Phaser.GameObjects.Graphics | null = null;
  private judgeText: Phaser.GameObjects.Text | null = null;
  private toastText: Phaser.GameObjects.Text | null = null;
  private readonly laneZones: Phaser.GameObjects.Rectangle[] = [];
  private judgeTween: Phaser.Tweens.Tween | null = null;
  private toastTween: Phaser.Tweens.Tween | null = null;
  private resultTimer: Phaser.Time.TimerEvent | null = null;
  private lastStatus = "";

  private readonly handleVisibility = (): void => {
    if (document.hidden && !this.session.over && !this.shell.isPaused()) {
      this.shell.setPaused(true);
    }
  };

  constructor(shell: GameShell, hooks: PianoTilesSceneHooks) {
    super("piano-tiles");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new PianoTilesSession({
      onHud: () => this.updateHud(),
      onResult: (result) => this.handleResult(result),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(BACKGROUND);
    this.boardG = this.add.graphics();
    this.tilesG = this.add.graphics();
    this.judgeText = this.add
      .text(VIEW_W / 2, 252, "", {
        fontFamily: MONO_FONT,
        fontStyle: "bold",
        fontSize: "26px",
        color: "#e2e8f0",
      })
      .setOrigin(0.5)
      .setAlpha(0);
    this.toastText = this.add
      .text(VIEW_W / 2, 150, "", {
        fontFamily: MONO_FONT,
        fontStyle: "bold",
        fontSize: "17px",
        color: MUTED,
        align: "center",
        wordWrap: { width: VIEW_W - 32 },
      })
      .setOrigin(0.5)
      .setAlpha(0);

    this.world = this.add.container(0, 0, [
      this.boardG,
      this.tilesG,
      this.judgeText,
      this.toastText,
    ]);

    for (let lane = 0; lane < LANES; lane += 1) {
      const zone = this.add
        .rectangle(lane * LANE_W + LANE_W / 2, VIEW_H / 2, LANE_W, VIEW_H, 0xffffff, 0.001)
        .setInteractive({ useHandCursor: true });
      zone.on("pointerdown", () => this.pressLane(lane));
      this.laneZones.push(zone);
      this.world.add(zone);
    }

    this.layout();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    document.addEventListener("visibilitychange", this.handleVisibility);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      document.removeEventListener("visibilitychange", this.handleVisibility);
      this.input.keyboard?.off("keydown", this.handleKey, this);
      this.cancelResult();
      this.judgeTween?.remove();
      this.toastTween?.remove();
    });

    this.updateHud();
    this.renderDynamic();
    this.toast(`Level ${this.session.levelIndex}`);
  }

  update(_time: number, delta: number): void {
    const frozen = this.isFrozen();
    this.session.setFrozen(frozen);
    this.pollPad(frozen);
    if (!frozen) this.session.tick(Math.min(Math.max(0, delta), 50) / 1000);
    this.renderDynamic();

    const status = this.session.over
      ? "Finished"
      : frozen
        ? "Paused"
        : this.session.simT > 0
          ? "Playing"
          : "Ready";
    if (status !== this.lastStatus) {
      this.lastStatus = status;
      this.updateHud();
    }
  }

  /* ------------------------------ public actions ----------------------------- */

  setPaused(paused: boolean): void {
    this.session.setFrozen(paused);
    this.updateHud();
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  restartLevel(): void {
    this.shell.setPaused(false);
    this.shell.hideDialog("result");
    this.cancelResult();
    this.session.restart();
    this.resetView();
  }

  nextLevel(): void {
    this.shell.hideDialog("result");
    this.cancelResult();
    if (!this.session.next()) {
      this.session.restart();
    }
    this.resetView();
  }

  goLevel(delta: number): void {
    this.shell.hideDialog("result");
    this.cancelResult();
    if (!this.session.goTo(this.session.levelIndex + delta)) return;
    this.resetView();
  }

  toggleMode(): void {
    this.shell.hideDialog("result");
    this.cancelResult();
    this.session.toggleMode();
    this.resetView();
  }

  get mode(): "solo" | "bot" {
    return this.session.mode;
  }

  cheatEnabled(key: CheatKey): boolean {
    return this.session.cheats[key];
  }

  toggleCheat(key: CheatKey): boolean {
    return this.session.toggleCheat(key);
  }

  cheatWin(): void {
    this.session.forceWin();
  }

  private resetView(): void {
    this.lastStatus = "";
    this.renderDynamic();
    this.updateHud();
    this.toast(`Level ${this.session.levelIndex}`);
  }

  /* --------------------------------- input ---------------------------------- */

  private isFrozen(): boolean {
    return this.shell.isPaused() || this.shell.isDialogOpen();
  }

  private bindInput(): void {
    this.input.keyboard?.on("keydown", this.handleKey, this);
  }

  private handleKey(event: KeyboardEvent): void {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) {
      return;
    }

    if (event.code === "KeyH") {
      event.preventDefault();
      this.toggleHelp();
      return;
    }
    if (event.code === "KeyC") {
      event.preventDefault();
      this.toggleCheats();
      return;
    }
    if (event.code === "KeyR") {
      event.preventDefault();
      this.restartLevel();
      return;
    }
    if (this.shell.isPaused()) return;
    if (event.code === "BracketLeft") {
      event.preventDefault();
      this.goLevel(-1);
      return;
    }
    if (event.code === "BracketRight") {
      event.preventDefault();
      this.goLevel(1);
      return;
    }
    if (event.code === "KeyV") {
      event.preventDefault();
      this.toggleMode();
      return;
    }
    if (this.isFrozen()) return;

    const lane = LANE_KEYS.findIndex((key) => event.code === `Key${key}`);
    if (lane >= 0) {
      event.preventDefault();
      this.pressLane(lane);
      return;
    }
    if (event.code === "Space" || event.code === "Enter") {
      const active = document.activeElement;
      if (active instanceof HTMLElement && active.tagName === "BUTTON") return;
      event.preventDefault();
      if (this.session.over) {
        if (this.session.result?.cleared) this.nextLevel();
        else this.restartLevel();
      } else {
        this.shell.togglePause();
      }
    }
  }

  private pressLane(lane: number): void {
    if (this.isFrozen()) return;
    const outcome = this.session.tap(lane, 0);
    if (outcome === "perfect") this.flashJudge("PERFECT", "#a78bfa");
    else if (outcome === "good") this.flashJudge("GOOD", "#2dd4bf");
    else if (outcome === "wrong") this.flashJudge("MISS", "#f87171");
  }

  private pollPad(frozen: boolean): void {
    for (let lane = 0; lane < LANES; lane += 1) {
      const pressed = this.shell.consumePress(0, `lane${lane}`);
      if (pressed && !frozen) this.pressLane(lane);
    }
  }

  private toggleHelp(): void {
    if (this.shell.isDialogOpen("help")) {
      this.shell.hideDialog("help");
      return;
    }
    this.shell.hideDialog("cheats");
    this.hooks.onHelp();
  }

  private toggleCheats(): void {
    if (this.shell.isDialogOpen("cheats")) {
      this.shell.hideDialog("cheats");
      return;
    }
    if (this.shell.isDialogOpen("help")) return;
    this.hooks.onCheats();
  }

  /* --------------------------------- layout ---------------------------------- */

  private layout(): void {
    const width = this.scale.width;
    const height = this.scale.height;
    const margin = 12;
    const topReserve = 10;
    // The touch pad is an overlay on the bottom of the stage.
    const bottomReserve = 92;
    const availableW = Math.max(160, width - margin * 2);
    const availableH = Math.max(200, height - topReserve - bottomReserve);
    const scale = clamp(Math.min(availableW / VIEW_W, availableH / VIEW_H), 0.2, 2.4);
    const originX = (width - VIEW_W * scale) / 2;
    const originY = topReserve + Math.max(0, (availableH - VIEW_H * scale) / 2);
    this.world?.setPosition(originX, originY);
    this.world?.setScale(scale);
    this.renderStatic();
    this.renderDynamic();
  }

  private renderStatic(): void {
    const g = this.boardG;
    if (!g) return;
    g.clear();
    g.fillStyle(PANEL, 1);
    g.fillRoundedRect(0, 0, VIEW_W, VIEW_H, 14);
    g.lineStyle(1, EDGE, 1);
    g.strokeRoundedRect(0, 0, VIEW_W, VIEW_H, 14);

    for (let lane = 1; lane < LANES; lane += 1) {
      g.lineStyle(1, EDGE, 0.7);
      g.lineBetween(lane * LANE_W, 0, lane * LANE_W, VIEW_H);
    }

    g.fillStyle(ACCENT, 0.07);
    g.fillRect(0, ZONE_TOP, VIEW_W, ZONE_BOT - ZONE_TOP + 2);
    g.lineStyle(1, ACCENT, 0.3);
    g.lineBetween(0, ZONE_TOP, VIEW_W, ZONE_TOP);
    g.lineStyle(2, ACCENT, 0.9);
    g.lineBetween(0, ZONE_CENTER, VIEW_W, ZONE_CENTER);
  }

  private renderDynamic(): void {
    const g = this.tilesG;
    if (!g) return;
    g.clear();
    const session = this.session;

    /* Progress bar across the top edge. */
    const ratio = session.chart.length > 0 ? session.resolved / session.chart.length : 0;
    g.fillStyle(EDGE, 0.9);
    g.fillRect(0, 0, VIEW_W, 4);
    g.fillStyle(ACCENT, 1);
    g.fillRect(0, 0, VIEW_W * ratio, 4);

    /* Falling tiles. */
    const hint = session.cheats.hint ? session.hintTile() : null;
    for (const tile of session.tiles) {
      if (tile.done === "gone" || tile.y > VIEW_H + 10) continue;
      const x = tile.lane * LANE_W + 6;
      const w = LANE_W - 12;
      const height = TILE_H - 6;
      if (tile.done === "hit") {
        g.fillStyle(SUCCESS, 0.3);
        g.fillRoundedRect(x, tile.y, w, height, 10);
        g.lineStyle(1, SUCCESS, 0.7);
        g.strokeRoundedRect(x, tile.y, w, height, 10);
        continue;
      }
      const mine = tile.owner === 0;
      g.fillStyle(mine ? P1_COLOR : P2_COLOR, mine ? 0.95 : 0.8);
      g.fillRoundedRect(x, tile.y, w, height, 10);
      g.lineStyle(mine ? 2 : 1, mine ? ACCENT : EDGE, mine ? 1 : 0.8);
      g.strokeRoundedRect(x, tile.y, w, height, 10);
      if (hint && hint.i === tile.i) {
        g.lineStyle(3, WARN, 1);
        g.strokeRoundedRect(x - 2, tile.y - 2, w + 4, height + 4, 12);
      }
    }

    /* Strike dots (top-left, like the legacy board). */
    const strikes = session.players[0].strikes;
    for (let i = 0; i < STRIKES; i += 1) {
      g.fillStyle(i < strikes ? DANGER : EDGE, 1);
      g.fillCircle(18 + i * 20, 20, 6);
    }

    /* Opponent strike dots on the right in VS mode. */
    if (session.mode === "bot") {
      const oppStrikes = session.players[1].strikes;
      for (let i = 0; i < STRIKES; i += 1) {
        g.fillStyle(i < oppStrikes ? DANGER : EDGE, 0.8);
        g.fillCircle(VIEW_W - 18 - i * 20, 20, 6);
      }
    }
  }

  private flashJudge(text: string, color: string): void {
    const node = this.judgeText;
    if (!node) return;
    this.judgeTween?.remove();
    node.setText(text).setColor(color).setAlpha(1).setY(252).setScale(1);
    this.judgeTween = this.tweens.add({
      targets: node,
      alpha: 0,
      y: 228,
      duration: 550,
      ease: "Cubic.easeOut",
    });
  }

  private toast(message: string): void {
    const node = this.toastText;
    if (!node) return;
    this.toastTween?.remove();
    node.setText(message).setAlpha(1);
    this.toastTween = this.tweens.add({
      targets: node,
      alpha: 0,
      duration: 1600,
      ease: "Cubic.easeIn",
    });
  }

  /* ----------------------------------- HUD ----------------------------------- */

  private updateHud(): void {
    const session = this.session;
    const me = session.players[0];
    const opponent = session.players[1];
    const status = session.over
      ? "Finished"
      : this.shell.isPaused() || this.shell.isDialogOpen()
        ? "Paused"
        : session.simT > 0
          ? "Playing"
          : "Ready";
    const levelLabel =
      session.levelIndex > CAMPAIGN_LEVELS
        ? `Endless ${session.levelIndex}`
        : `${session.levelIndex}/${CAMPAIGN_LEVELS}`;
    this.shell.setChip("status", status);
    this.shell.setChip("level", `${session.mode === "bot" ? "VS" : "Solo"} \u00b7 ${levelLabel}`);
    this.shell.setChip("score", String(me.score));
    this.shell.setChip("combo", String(me.combo));
    this.shell.setChip("tiles", `${session.resolved}/${session.chart.length}`);
    this.shell.setChip(
      "bot",
      session.mode === "bot" ? `${opponent.score} \u00b7 ${opponent.strikes} miss` : "-",
    );
    this.shell.setChip("best", String(session.bestScore));
  }

  private handleResult(result: PianoTilesResult): void {
    this.updateHud();
    this.cancelResult();
    this.resultTimer = this.time.delayedCall(420, () => {
      this.resultTimer = null;
      this.showResult(result);
    });
  }

  private showResult(result: PianoTilesResult): void {
    const win = result.winner === 0;
    const title =
      result.reason === "cheat"
        ? "Won with cheat"
        : result.mode === "solo"
          ? win
            ? `Level ${result.level} clear!`
            : `Level ${result.level} failed`
          : result.winner === -1
            ? "Draw"
            : win
              ? "You win!"
              : "Bot wins";

    const lines: string[] = [];
    if (result.reason === "strikes") {
      lines.push(`3 misses ended the song. Target ${result.targetScore}.`);
    } else if (result.reason === "cheat") {
      lines.push("Instant win cheat.");
    } else if (result.mode === "solo") {
      const accuracy = Math.round((result.players[0].hits / Math.max(1, result.song)) * 100);
      lines.push(`Score ${result.players[0].score}/${result.targetScore} - accuracy ${accuracy}%.`);
    } else {
      const [you, bot] = result.players;
      lines.push(`You ${you.score} - Bot ${bot.score}. Target ${result.targetScore}.`);
    }
    lines.push(
      `Perfect ${result.players[0].perfect}, good ${result.players[0].good}, miss ${result.players[0].misses} - best combo ${result.players[0].maxCombo}.`,
    );
    if (result.mode === "bot") {
      lines.push(
        `Bot: perfect ${result.players[1].perfect}, good ${result.players[1].good}, miss ${result.players[1].misses}.`,
      );
    }
    if (result.cheated) lines.push("Cheat run: best score and campaign progress were not saved.");
    else if (result.newBest) lines.push("New best score!");
    lines.push(
      `Best ${this.session.bestScore} - unlocked ${Math.min(this.session.unlocked, CAMPAIGN_LEVELS + 9999)}.`,
    );

    const actions: DialogAction[] = [{ label: "Replay", onClick: () => this.restartLevel() }];
    if (result.cleared) {
      actions.push({
        label: result.level >= CAMPAIGN_LEVELS ? "Start endless" : "Next level",
        variant: "primary",
        onClick: () => this.nextLevel(),
      });
    } else {
      actions.push({
        label: "Try again",
        variant: "primary",
        onClick: () => this.restartLevel(),
      });
    }

    this.shell.showDialog("result", {
      title,
      body: h("div", {}, ...lines.map((line) => h("p", { text: line }))),
      actions,
    });
  }

  private cancelResult(): void {
    this.resultTimer?.remove(false);
    this.resultTimer = null;
  }
}
