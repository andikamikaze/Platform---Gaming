/*
 * Stickman Beat 'Em Up - real-time 2D side-scrolling brawler migrated from
 * Gaming/stickman-beat-em-up.js. The campaign keeps the legacy 100
 * handcrafted city blocks and the endless generator for 101+, with progress
 * stored under gamespace.v2.stickman-beat-em-up.
 */
import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import { cheatAction, cheatSection, cheatToggle, type CheatLevelNav } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import { BOONS, DIFFICULTIES, DIFFICULTY_KEYS, MAX_LEVEL } from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { ACHIEVEMENTS, medalCount } from "./session";
import { SKINS, StickmanBeatEmUpScene, keyLabel, type ActionId } from "./scene";

/** Skins are gated behind achievements; index 0 is always free. */
const SKIN_UNLOCKS: readonly (string | null)[] = [null, "combo-20", "flawless", "kingpin-slayer"];

const ACTION_LABELS: Record<ActionId, string> = {
  left: "Move left",
  right: "Move right",
  jump: "Jump",
  attack: "Attack",
  special: "Special",
  guard: "Dash / guard",
};

class StickmanBeatEmUpGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: StickmanBeatEmUpScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new StickmanBeatEmUpScene(shell, {
      onHelp: () => this.help(),
      onCheats: () => this.cheats(),
      onLevels: () => this.openLevels(),
      onMenu: () => this.openMenu(),
      onBoons: () => this.openBoons(),
    });
    this.scenes = [this.scene];
  }

  pause(paused: boolean): void {
    this.scene.setPaused(paused);
  }

  restart(): void {
    this.scene.restartLevel();
  }

  newGame(): void {
    this.scene.newGame();
  }

  help(): void {
    this.shell.hideDialog("cheats");
    this.shell.showDialog("help", {
      title: "How to play \u2014 Stickman Beat 'Em Up",
      wide: true,
      body: helpBody(),
      actions: [{ label: "Got it", variant: "primary" }],
    });
  }

  cheats(): void {
    this.shell.hideDialog("help");
    const scene = this.scene;
    this.shell.showCheats(() => {
      const cheats = scene.session.cheats;
      return {
        note: "Using cheats disables best-score saving for the run.",
        sections: [
          cheatSection("toggles", "Toggles", [
            cheatToggle("god", "God mode", cheats.god, () => scene.toggleCheat("god")),
            cheatToggle("onehit", "One-hit KO", cheats.onehit, () => scene.toggleCheat("onehit")),
            cheatToggle("infSp", "Infinite special", cheats.infSp, () => scene.toggleCheat("infSp")),
            cheatToggle("fast", "Speed x1.5", cheats.fast, () => scene.toggleCheat("fast")),
            cheatToggle("slow", "Slow foes", cheats.slow, () => scene.toggleCheat("slow")),
          ]),
          cheatSection("actions", "Actions", [
            cheatAction("heal", "Full heal / revive", () => scene.cheatAction("heal")),
            cheatAction("weapon", "Give sword", () => scene.cheatAction("weapon")),
            cheatAction("score", "+1000 score", () => scene.cheatAction("score")),
            cheatAction("clear", "Clear this block", () => scene.cheatAction("clear")),
            cheatAction("boss", "Warp to boss", () => scene.cheatAction("boss")),
            cheatAction("restart", "Restart stage (keep cheats)", () => {
              scene.reseedStage();
              this.shell.hideDialog("cheats");
            }),
          ]),
        ],
      };
    });
  }

  cheatLevels(): CheatLevelNav {
    return this.scene.cheatLevels();
  }

  destroy(): void {}

  /* -------------------------------- menus -------------------------------- */

  private openMenu(): void {
    const session = this.scene.session;
    const item = (label: string, run: () => void): HTMLElement =>
      h("button", { class: "shell-button", type: "button", onclick: run }, label);
    this.shell.hideDialog("ready");
    this.shell.showDialog("menu", {
      title: "Menu",
      body: h(
        "div",
        {},
        h("p", {
          class: "shell-cheat-note",
          text: `Level ${session.levelIndex} \u00b7 ${DIFFICULTIES[session.difficulty].label} \u00b7 score ${session.state.score} \u00b7 best ${session.bestScore}.`,
        }),
        h(
          "div",
          { class: "shell-cheats" },
          item("Resume", () => this.shell.hideDialog("menu")),
          item("Campaign levels", () => this.openLevels()),
          item("Daily challenge", () => this.startDaily()),
          item("Achievements", () => this.openAchievements()),
          item("Options", () => this.openOptions()),
          item("Help", () => this.help()),
          item("Cheats", () => this.cheats()),
          item("Restart level", () => {
            this.shell.hideDialog("menu");
            this.scene.restartLevel();
          }),
        ),
      ),
      actions: [{ label: "Resume", variant: "primary", onClick: () => this.shell.hideDialog("menu") }],
    });
  }

  private startDaily(): void {
    this.shell.hideDialog("menu");
    this.shell.hideDialog("levels");
    this.scene.startDaily();
  }

  private openLevels(): void {
    this.shell.hideDialog("cheats");
    this.shell.hideDialog("menu");
    const session = this.scene.session;
    const tile = (index: number, locked: boolean): HTMLElement =>
      h(
        "button",
        {
          class: "shell-button",
          type: "button",
          disabled: locked,
          title: locked ? `Level ${index} - locked` : `Level ${index} - best ${session.bestFor(index)}`,
          style: "display:flex;flex-direction:column;gap:2px;padding:4px 2px;min-width:0;",
          onclick: () => {
            this.shell.hideDialog("levels");
            this.scene.playLevel(index);
          },
        },
        h("b", { text: String(index) }),
        h("span", { text: locked ? "\u2014" : `\u2605${medalCount(session.medalsFor(index))}` }),
      );

    const tiles: HTMLElement[] = [];
    for (let i = 1; i <= CAMPAIGN_LEVELS; i += 1) tiles.push(tile(i, i > session.unlocked));
    const endlessMax = Math.min(Math.max(session.unlocked, CAMPAIGN_LEVELS + 1), CAMPAIGN_LEVELS + 60);
    for (let i = CAMPAIGN_LEVELS + 1; i <= endlessMax; i += 1) tiles.push(tile(i, i > session.unlocked));
    const input = h("input", {
      type: "number",
      min: 1,
      max: MAX_LEVEL,
      value: String(session.levelIndex),
      "aria-label": "Level number",
    });
    const difficultyRow = h(
      "div",
      { class: "shell-cheats" },
      ...DIFFICULTY_KEYS.map((key) =>
        h(
          "button",
          {
            class: `shell-button${key === session.difficulty ? " primary" : ""}`,
            type: "button",
            onclick: () => {
              session.setDifficulty(key);
              this.openLevels();
            },
          },
          DIFFICULTIES[key].label,
        ),
      ),
    );
    this.shell.showDialog("levels", {
      title: "Campaign levels",
      wide: true,
      body: h(
        "div",
        {},
        h("p", {
          class: "shell-cheat-note",
          text: `${CAMPAIGN_LEVELS} handcrafted blocks then a deterministic endless generator. Unlocked ${session.unlocked} \u00b7 best ${session.bestScore} \u00b7 clears ${session.clears} \u00b7 daily streak ${session.dailyStreak}.`,
        }),
        h("p", { class: "shell-cheat-note", text: `Difficulty - score x${DIFFICULTIES[session.difficulty].score}:` }),
        difficultyRow,
        h("div", {
          style: "display:grid;grid-template-columns:repeat(auto-fill,minmax(48px,1fr));gap:3px;max-height:270px;overflow:auto;padding:2px;margin:6px 0;",
        }, tiles),
        h(
          "div",
          { class: "shell-cheats" },
          input,
          h(
            "button",
            {
              class: "shell-button",
              type: "button",
              onclick: () => {
                const index = Number(input.value);
                if (!Number.isFinite(index) || index < 1) return;
                this.shell.hideDialog("levels");
                this.scene.loadLevel(Math.floor(index));
              },
            },
            "Practice jump",
          ),
        ),
      ),
      actions: [{ label: "Close" }],
    });
  }

  private openOptions(): void {
    this.shell.hideDialog("menu");
    const scene = this.scene;
    const session = scene.session;
    const refresh = (): void => this.openOptions();
    const toggle = (label: string, on: boolean, run: () => void): HTMLElement =>
      h(
        "button",
        {
          class: `shell-button${on ? " primary" : ""}`,
          type: "button",
          onclick: () => {
            run();
            refresh();
          },
        },
        `${label}: ${on ? "ON" : "OFF"}`,
      );
    const note = h("p", {
      class: "shell-cheat-note",
      text: "Key bindings: click an action, then press a key. H/C/M/B/R/O/Tab/Enter stay reserved.",
    });
    const keyRow = h(
      "div",
      { class: "shell-cheats" },
      ...(Object.keys(ACTION_LABELS) as ActionId[]).map((action) =>
        h(
          "button",
          {
            class: "shell-button",
            type: "button",
            onclick: () => {
              scene.beginRebind(action);
              note.textContent = `${ACTION_LABELS[action]}: press a key...`;
            },
          },
          `${ACTION_LABELS[action]}: ${scene.keysFor(action).map(keyLabel).join("/")}`,
        ),
      ),
      h(
        "button",
        {
          class: "shell-button",
          type: "button",
          onclick: () => {
            scene.resetKeys();
            refresh();
          },
        },
        "Reset keys",
      ),
    );
    const skinRow = h(
      "div",
      { class: "shell-cheats" },
      ...SKINS.map((skin, index) => {
        const need = SKIN_UNLOCKS[index] ?? null;
        const unlocked = !need || session.achievements.includes(need);
        return h(
          "button",
          {
            class: `shell-button${index === session.skin ? " primary" : ""}`,
            type: "button",
            disabled: !unlocked,
            title: unlocked ? skin.name : `Unlock with the "${need}" achievement`,
            onclick: () => {
              session.setSkin(index);
              refresh();
            },
          },
          unlocked ? skin.name : `${skin.name} (locked)`,
        );
      }),
    );
    this.shell.showDialog("options", {
      title: "Options",
      wide: true,
      body: h(
        "div",
        {},
        h("p", { class: "shell-cheat-note", text: "Feedback & accessibility:" }),
        h(
          "div",
          { class: "shell-cheats" },
          toggle("Screen shake", scene.options.shake, () => scene.setOption("shake", !scene.options.shake)),
          toggle("Damage numbers", scene.options.numbers, () => scene.setOption("numbers", !scene.options.numbers)),
          toggle("Hit sparks", scene.options.sparks, () => scene.setOption("sparks", !scene.options.sparks)),
          toggle("Colorblind palette", scene.options.colorblind, () => scene.setOption("colorblind", !scene.options.colorblind)),
        ),
        h("p", { class: "shell-cheat-note", text: "Difficulty (reloads the current level):" }),
        h(
          "div",
          { class: "shell-cheats" },
          ...DIFFICULTY_KEYS.map((key) =>
            h(
              "button",
              {
                class: `shell-button${key === session.difficulty ? " primary" : ""}`,
                type: "button",
                onclick: () => {
                  session.setDifficulty(key);
                  refresh();
                },
              },
              DIFFICULTIES[key].label,
            ),
          ),
        ),
        h("p", { class: "shell-cheat-note", text: "Controls:" }),
        note,
        keyRow,
        h("p", { class: "shell-cheat-note", text: "Player skin:" }),
        skinRow,
      ),
      actions: [{ label: "Close", variant: "primary" }],
    });
  }

  private openAchievements(): void {
    this.shell.hideDialog("menu");
    const session = this.scene.session;
    const stats = session.stats;
    const rows = ACHIEVEMENTS.map((achievement) => {
      const unlocked = session.achievements.includes(achievement.id);
      return h(
        "div",
        { class: "shell-stat", style: "align-items:flex-start;gap:8px;" },
        h("b", { text: unlocked ? `\u2713 ${achievement.name}` : achievement.name }),
        h("span", { text: `\u2014 ${achievement.desc}` }),
      );
    });
    this.shell.showDialog("achievements", {
      title: "Achievements & stats",
      wide: true,
      body: h(
        "div",
        {},
        h("div", {
          class: "shell-stats",
          style: "grid-template-columns:repeat(auto-fill,minmax(120px,1fr));",
        },
          h("div", { class: "shell-stat" }, h("b", { text: "KO total" }), h("span", { text: String(stats.kos) })),
          h("div", { class: "shell-stat" }, h("b", { text: "Clears" }), h("span", { text: String(stats.clears) })),
          h("div", { class: "shell-stat" }, h("b", { text: "Perfect" }), h("span", { text: String(stats.perfect) })),
          h("div", { class: "shell-stat" }, h("b", { text: "Best combo" }), h("span", { text: String(stats.bestCombo) })),
          h("div", { class: "shell-stat" }, h("b", { text: "Best endless" }), h("span", { text: String(stats.bestEndless) })),
          h("div", { class: "shell-stat" }, h("b", { text: "Played" }), h("span", { text: `${Math.round(stats.playSeconds / 60)} min` })),
        ),
        h("p", {
          class: "shell-cheat-note",
          text: `${session.achievements.length}/${ACHIEVEMENTS.length} unlocked. Daily streak ${session.dailyStreak} days.`,
        }),
        h("div", { class: "shell-cheats", style: "flex-direction:column;align-items:stretch;" }, rows),
      ),
      actions: [{ label: "Close", variant: "primary" }],
    });
  }

  private openBoons(): void {
    const options = this.scene.session.pendingBoons;
    if (!options) return;
    this.shell.showDialog("boons", {
      title: "Choose a boon",
      wide: true,
      body: h(
        "div",
        {},
        h("p", {
          class: "shell-cheat-note",
          text: "Endless milestone: pick one permanent upgrade for this endless run.",
        }),
        h(
          "div",
          { class: "shell-cheats", style: "flex-direction:column;align-items:stretch;" },
          ...options.map((key) =>
            h(
              "button",
              {
                class: "shell-button",
                type: "button",
                onclick: () => {
                  this.shell.hideDialog("boons");
                  this.scene.chooseBoon(key);
                },
              },
              `${BOONS[key].label} \u2014 ${BOONS[key].desc}`,
            ),
          ),
        ),
      ),
      actions: [
        { label: "Skip", onClick: () => {
          this.shell.hideDialog("boons");
          this.scene.startLevel();
        } },
      ],
    });
  }
}

function helpBody(): HTMLElement {
  const section = (title: string, items: string[]): HTMLElement =>
    h("div", {}, h("h3", { text: title }), h("ul", {}, items.map((item) => h("li", { text: item }))));

  return h(
    "div",
    {},
    section("Desktop", [
      "A/D or arrow keys move; W / Space / up jumps.",
      "J / Z or left click attacks (hold to combo); K / X or right click uses the special.",
      "Shift / L taps into a dash and holds into a guard. Guard + attack throws your weapon.",
      "O or Tab opens the menu, H help, C cheats, P/Esc pause, R restart, M sound, B touch pad.",
      "Gamepad: stick/dpad move, A jump, X attack, B special, Y guard.",
    ]),
    section("Mobile", [
      "On-screen pad: left/right to move, JUMP to dodge, HIT to attack, SP for the special, GRD to dash/guard.",
    ]),
    section("Rules", [
      "Hold ATTACK to auto-chain a 3-hit combo; the third hit launches foes into a juggle.",
      "Land 5 hits to charge the SPECIAL - a spin blast that hits both sides.",
      "Dashing gives brief invulnerability. Guarding cuts damage; the first frames PARry and stun the attacker.",
      "Attack a stunned foe to grab and throw them into the crowd.",
      "Walk over crates, apples and barrels. Weapons auto-equip (they wear out); apples heal +30.",
      "Barrels drop power-ups (shield, speed, power, bomb, gem) or explode. Steam vents hurt everyone.",
      'Watch the "!" - attacks are telegraphed. Jump or guard, then punish.',
      "Clear every foe in a block to open the gate, then walk right to the next block.",
      "Campaign: 100 handcrafted blocks, then endless 101+. Clearing a stage unlocks the next; beat its par time to hit the target.",
      "Combo rank D-C-B-A-S multiplies score. Medals: clear, under par, no-hit. Daily challenge seeds by date.",
      "Cheats disable best-score saving. A coin toss decides who strikes first each run.",
    ]),
    section("Campaign", [
      `${CAMPAIGN_LEVELS} levels are the handcrafted table from the legacy game; 101+ is the deterministic endless generator.`,
      "Progress, medals, bests, daily streak and achievements are saved under gamespace.v2.stickman-beat-em-up.",
      "Endless milestones (every 5 stages) offer a permanent boon for that run.",
    ]),
  );
}

export const stickmanBeatEmUpGame: GameDefinition = {
  meta: {
    id: "stickman-beat-em-up",
    name: "Stickman Beat Em Up",
    category: "arcade",
    catLabel: "Arcade",
    description:
      "Brawl through city blocks, chain combos, grab and juggle foes, dethrone the boss. 100 handcrafted levels, endless 101+, medals, daily challenge and boons.",
    modes: ["soloBot"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    pixelArt: true,
    hud: [
      { key: "level", label: "LEVEL", initial: "L1 \u00b7 1/1" },
      { key: "score", label: "SCORE", initial: "0" },
      { key: "best", label: "BEST", initial: "0" },
      { key: "hp", label: "HP", initial: "120/120" },
      { key: "combo", label: "COMBO", initial: "CMB D 0/5" },
      { key: "weapon", label: "WPN", initial: "\u2014" },
      { key: "block", label: "BLOCK", initial: "0/1" },
      { key: "ko", label: "KO", initial: "0/0" },
      { key: "status", label: "STATUS", initial: "READY" },
    ],
    pad: {
      dpad: true,
      actions: [
        { id: "jump", label: "Jump", variant: "primary" },
        { id: "attack", label: "Hit" },
        { id: "special", label: "SP" },
        { id: "guard", label: "Grd" },
      ],
    },
  },
  create({ shell }) {
    return new StickmanBeatEmUpGame(shell);
  },
};
