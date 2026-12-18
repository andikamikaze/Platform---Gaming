/*
 * Phaser view for Nusantara RPG prototype: top-down island village and
 * forest, elder dialog overlay, then a turn-based battle panel.
 * Rules live in logic.ts/session.ts. Logical space 480x270.
 */
import Phaser from "phaser";
import { VGA, MIX, hex } from "../../engine/pixel";
import type { GameShell } from "../../shell/GameShell";
import {
  CREATURE,
  ELDER,
  HERB,
  SHRINE,
  MAP_H,
  MAP_W,
  TREES_TILES,
  activeHero,
  type BattleAction,
  type Direction,
} from "./logic";
import { NusantaraSession } from "./session";

export interface NusantaraHooks {
  onHelp: () => void;
  onCheats: () => void;
}

const CELL = 32;
const TOP = 14;
// Water/trees are re-derived here for drawing only (rules stay in logic).
const WATER = new Set(["7,2", "7,3", "7,5", "7,6"]);

export class NusantaraScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: NusantaraHooks;
  readonly session: NusantaraSession;
  private layer: Phaser.GameObjects.Container | null = null;
  private created = false;
  private destroyed = false;

  constructor(shell: GameShell, hooks: NusantaraHooks) {
    super("nusantara-rpg");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new NusantaraSession({
      onHud: () => this.layout(),
      onResult: (score, won) => this.showResult(score, won),
    });
  }

  create(): void {
    this.created = true;
    this.cameras.main.setBackgroundColor(hex(MIX.deepTeal));
    this.layout();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.shutdown());
    this.refreshHud();
  }

  update(_time: number, _delta: number): void {
    void _time;
    void _delta;
    const s = this.session;
    if (s.mode === "explore") {
      if (this.shell.consumePress(0, "up")) s.move("up");
      if (this.shell.consumePress(0, "down")) s.move("down");
      if (this.shell.consumePress(0, "left")) s.move("left");
      if (this.shell.consumePress(0, "right")) s.move("right");
      if (this.shell.consumePress(0, "attack")) s.interact();
    } else if (s.mode === "battle") {
      if (this.shell.consumePress(0, "attack")) this.battleAction("attack");
      if (this.shell.consumePress(0, "special")) this.battleAction("pusaka");
      if (this.shell.consumePress(0, "heal")) this.battleAction("heal");
      if (this.shell.consumePress(0, "talk")) this.battleAction("diplomacy");
    } else if (s.mode === "dialog") {
      if (this.shell.consumePress(0, "attack")) s.chooseDialog(1);
      if (this.shell.consumePress(0, "talk")) s.chooseDialog(2);
    }
  }

  setPaused(paused: boolean): void {
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  restartLevel(): void {
    this.shell.hideDialog("result");
    this.session.restart();
    this.layout();
    this.refreshHud();
  }

  /** Pause menu: wipes progress and starts the story over at level 1. */
  newGame(): void {
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.shell.hideDialog("result");
    this.session.newGame();
    this.layout();
    this.refreshHud();
  }

  private shutdown(): void {
    this.destroyed = true;
    this.layer?.destroy(true);
    this.layer = null;
  }

  private refreshHud(): void {
    const s = this.session;
    const partySize = s.battle?.party.length ?? 5;
    const hp = s.battle ? s.battle.party.filter((h) => h.hp > 0).length : partySize;
    this.shell.setChip("party", `${hp}/${partySize}`);
    this.shell.setChip("mode", s.mode.toUpperCase());
    this.shell.setChip("herbs", `${s.herbs}`);
    this.shell.setChip("clue", s.clueKnown ? "TAHU" : "-");
    this.shell.setChip("best", `${s.bestScore}`);
  }

  private showResult(score: number, won: boolean): void {
    this.refreshHud();
    this.shell.showDialog("result", {
      title: won ? "Pusaka Hutan Diperoleh" : "Pasukan Mundur",
      body: won
        ? `Desa aman kembali. Skor: ${score}. Terbaik: ${this.session.bestScore}.`
        : "Kembali ke desa, pulihkan diri, lalu coba lagi rute hutan itu.",
      actions: [
        {
          label: won ? "Main Lagi" : "Coba Lagi",
          variant: "primary",
          onClick: () => (won ? this.restartLevel() : this.session.retryBattle()),
        },
      ],
    });
  }

  private battleAction(preferred: BattleAction): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    const battle = this.session.battle;
    if (!battle) return;
    let action = preferred;
    if (preferred === "heal") {
      const hero = activeHero(battle);
      action = hero.id === "sinta" ? "heal" : "herb";
    }
    this.session.act(action);
  }

  private bindInput(): void {
    const kb = this.input.keyboard;
    if (!kb) return;
    const move = (dir: Direction) => () => {
      if (this.session.mode === "explore") this.session.move(dir);
    };
    kb.on("keydown-UP", move("up"));
    kb.on("keydown-DOWN", move("down"));
    kb.on("keydown-LEFT", move("left"));
    kb.on("keydown-RIGHT", move("right"));
    kb.on("keydown-W", move("up"));
    kb.on("keydown-S", move("down"));
    kb.on("keydown-A", move("left"));
    kb.on("keydown-D", move("right"));
    kb.on("keydown-SPACE", (event: KeyboardEvent) => {
      event.preventDefault();
      if (!this.shell.isPaused() && !this.shell.isDialogOpen()) this.session.interact();
    });
    kb.on("keydown-ONE", () => this.numberKey(1));
    kb.on("keydown-TWO", () => this.numberKey(2));
    kb.on("keydown-THREE", () => this.numberKey(3));
    kb.on("keydown-FOUR", () => this.numberKey(4));
    kb.on("keydown-H", () => this.toggle("help", this.hooks.onHelp));
    kb.on("keydown-C", () => this.toggle("cheats", this.hooks.onCheats));
    kb.on("keydown-R", () => {
      if (!this.shell.isPaused() && !this.shell.isDialogOpen()) this.restartLevel();
    });
  }

  private numberKey(n: number): void {
    const s = this.session;
    if (s.mode === "dialog") s.chooseDialog(n);
    else if (s.mode === "battle") {
      const actions: BattleAction[] = ["attack", "pusaka", "heal", "diplomacy"];
      const action = actions[n - 1];
      if (action) this.battleAction(action);
    }
  }

  private toggle(name: "help" | "cheats", open: () => void): void {
    if (this.shell.isDialogOpen(name)) this.shell.hideDialog(name);
    else if (!this.shell.isDialogOpen()) open();
  }

  private layout(): void {
    if (!this.created || this.destroyed) return;
    this.layer?.destroy(true);
    const layer = this.add.container(0, 0).setDepth(0);
    this.layer = layer;
    const W = this.scale.width || 480;
    const H = this.scale.height || 270;
    const u = Math.max(0.5, Math.min(W / 480, H / 270));
    const ox = (W - 480 * u) / 2;
    const oy = (H - 270 * u) / 2;
    const X = (x: number) => ox + x * u;
    const Y = (y: number) => oy + y * u;
    const g = this.add.graphics().setDepth(1);
    layer.add(g);
    const text = (x: number, y: number, str: string, size: number, color = "#ffffff", wrap = 0) => {
      const style: Phaser.Types.GameObjects.Text.TextStyle = {
        fontFamily: "monospace",
        fontSize: `${Math.max(8, Math.round(size * u))}px`,
        color,
      };
      if (wrap > 0) style.wordWrap = { width: wrap * u };
      const t = this.add.text(X(x), Y(y), str, style).setDepth(3);
      layer.add(t);
      return t;
    };
    const button = (x: number, y: number, w: number, h: number, label: string, color: number, cb: () => void) => {
      g.fillStyle(color, 1);
      g.fillRect(X(x), Y(y), w * u, h * u);
      text(x + 8, y + h / 2 - 6, label, 11, "#ffffff");
      const zone = this.add.zone(X(x + w / 2), Y(y + h / 2), w * u, h * u).setDepth(4).setInteractive({ useHandCursor: true });
      zone.on("pointerdown", cb);
      layer.add(zone);
    };

    const s = this.session;
    if (s.mode === "battle" || s.mode === "done") {
      this.drawBattle(g, layer, X, Y, u, text, button);
    } else {
      this.drawExplore(g, layer, X, Y, u, text, button);
    }
    this.refreshHud();
  }

  private drawExplore(
    g: Phaser.GameObjects.Graphics,
    _layer: Phaser.GameObjects.Container,
    X: (v: number) => number,
    Y: (v: number) => number,
    u: number,
    text: (x: number, y: number, str: string, size: number, color?: string, wrap?: number) => Phaser.GameObjects.Text,
    button: (x: number, y: number, w: number, h: number, label: string, color: number, cb: () => void) => void,
  ): void {
    const s = this.session;
    g.fillStyle(MIX.deepGreen, 1);
    g.fillRect(X(0), Y(TOP), 480 * u, MAP_H * CELL * u);
    for (let ty = 0; ty < MAP_H; ty += 1) {
      for (let tx = 0; tx < MAP_W; tx += 1) {
        const px = X(tx * CELL);
        const py = Y(TOP + ty * CELL);
        const key = `${tx},${ty}`;
        if (WATER.has(key)) {
          g.fillStyle(VGA.blue, 1);
          g.fillRect(px, py, CELL * u, CELL * u);
        } else if (TREES_TILES.has(key) || tx === 0 || ty === 0 || tx === MAP_W - 1 || ty === MAP_H - 1) {
          g.fillStyle(MIX.deepOlive, 1);
          g.fillRect(px + 6 * u, py + 4 * u, 20 * u, 24 * u);
          g.fillStyle(VGA.green, 1);
          g.fillCircle(px + 16 * u, py + 12 * u, 9 * u);
        } else if (tx <= 4) {
          g.fillStyle(MIX.brown, 1);
          g.fillRect(px + 4 * u, py + 10 * u, 24 * u, 18 * u);
          g.fillStyle(VGA.maroon, 1);
          g.fillRect(px + 2 * u, py + 4 * u, 28 * u, 10 * u);
        }
      }
    }
    // Bridge at (7,4)
    g.fillStyle(MIX.brown, 1);
    g.fillRect(X(7 * CELL), Y(TOP + 4 * CELL + 10), CELL * u, 12 * u);
    // Elder
    g.fillStyle(VGA.yellow, 1);
    g.fillRect(X(ELDER.x * CELL + 8), Y(TOP + ELDER.y * CELL + 8), 16 * u, 20 * u);
    // Herb
    if (!s.herbTaken) {
      g.fillStyle(VGA.green, 1);
      g.fillCircle(X(HERB.x * CELL + 16), Y(TOP + HERB.y * CELL + 16), 6 * u);
    }
    // Encounter marker: creature on stage 1, shrine guardian on stage 2.
    const enc = s.stage === 1 ? CREATURE : SHRINE;
    g.fillStyle(s.stage === 1 ? VGA.purple : VGA.yellow, 1);
    g.fillCircle(X(enc.x * CELL + 16), Y(TOP + enc.y * CELL + 16), 11 * u);
    g.fillStyle(VGA.white, 1);
    g.fillCircle(X(enc.x * CELL + 12), Y(TOP + enc.y * CELL + 12), 3 * u);
    g.fillCircle(X(enc.x * CELL + 20), Y(TOP + enc.y * CELL + 12), 3 * u);
    // Player party avatar
    const px = X(s.pos.x * CELL + 8);
    const py = Y(TOP + s.pos.y * CELL + 6);
    g.fillStyle(VGA.blue, 1);
    g.fillRect(px, py, 16 * u, 20 * u);
    g.fillStyle(VGA.white, 1);
    g.fillCircle(px + 8 * u, py + 4 * u, 5 * u);

    text(6, 2, "DESA — HUTAN KABUT DI TIMUR", 10, "#ffe27a");
    const bottomY = TOP + MAP_H * CELL; // 270 — panel overlays bottom of map
    void bottomY;
    if (s.mode === "dialog") {
      g.fillStyle(VGA.black, 0.85);
      g.fillRect(X(20), Y(168), X(460) - X(20), Y(258) - Y(168));
      text(32, 176, s.notice, 12, "#ffffff", 420);
      button(32, 210, 200, 34, "1 Hutan adalah rumahnya", VGA.blue, () => s.chooseDialog(1));
      button(248, 210, 200, 34, "2 Tanam jagung di sana", VGA.maroon, () => s.chooseDialog(2));
    } else {
      text(6, 206, s.notice, 10, "#ffffff", 468);
    }
  }

  private drawBattle(
    g: Phaser.GameObjects.Graphics,
    layer: Phaser.GameObjects.Container,
    X: (v: number) => number,
    Y: (v: number) => number,
    u: number,
    text: (x: number, y: number, str: string, size: number, color?: string, wrap?: number) => Phaser.GameObjects.Text,
    button: (x: number, y: number, w: number, h: number, label: string, color: number, cb: () => void) => void,
  ): void {
    void layer;
    const battle = this.session.battle;
    g.fillStyle(MIX.deepOlive, 1);
    g.fillRect(X(0), Y(0), 480 * u, 270 * u);
    if (!battle) return;
    // Enemy
    g.fillStyle(VGA.purple, 1);
    g.fillCircle(X(360), Y(92), 42 * u);
    g.fillStyle(VGA.white, 1);
    g.fillCircle(X(346), Y(82), 7 * u);
    g.fillCircle(X(374), Y(82), 7 * u);
    text(272, 30, `${battle.enemy.name}  ${Math.ceil(battle.enemy.hp)}/${battle.enemy.maxHp}`, 13, "#ffffff");
    g.fillStyle(VGA.black, 1);
    g.fillRect(X(272), Y(50), 176 * u, 10 * u);
    g.fillStyle(VGA.red, 1);
    g.fillRect(X(274), Y(52), 172 * u * Math.max(0, battle.enemy.hp / battle.enemy.maxHp), 6 * u);

    const hero = activeHero(battle);
    battle.party.forEach((h, i) => {
      const y = 56 + i * 24;
      const active = h.id === hero.id && !battle.over;
      g.fillStyle(active ? VGA.yellow : VGA.white, 1);
      g.fillRect(X(16), Y(y), 190 * u, 21 * u);
      text(22, y + 3, `${h.name} — ${h.role}  ${Math.ceil(h.hp)}/${h.maxHp}  Pusaka ${h.charge}`, 9, "#111111");
      g.fillStyle(VGA.black, 1);
      g.fillRect(X(22), Y(y + 15), 178 * u, 5 * u);
      g.fillStyle(VGA.green, 1);
      g.fillRect(X(23), Y(y + 16), 176 * u * Math.max(0, h.hp / h.maxHp), 3 * u);
    });

    text(16, 178, battle.notice, 11, "#ffe27a", 448);
    if (!battle.over) {
      button(16, 216, 108, 40, "1 Serang", VGA.red, () => this.battleAction("attack"));
      button(132, 216, 108, 40, "2 Pusaka", VGA.purple, () => this.battleAction("pusaka"));
      button(248, 216, 108, 40, hero.id === "sinta" ? "3 Sembuh" : "3 Daun Obat", VGA.green, () => this.battleAction("heal"));
      button(364, 216, 100, 40, "4 Diplomasi", VGA.blue, () => this.battleAction("diplomacy"));
    } else {
      text(16, 216, this.session.notice, 12, "#ffffff", 448);
    }
  }
}
