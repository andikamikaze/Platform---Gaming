/*
 * Cat Crash - slingshot physics campaign migrated from Gaming/cat-crash.js.
 * 100 handcrafted legacy stages plus the deterministic endless generator for
 * 101+, with progress stored under gamespace.v2.cat-crash.
 */
import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import type { GameShell } from "../../shell/GameShell";
import { CHEAT_KEYS, type CheatKey } from "./logic";
import { CatCrashScene } from "./scene";

const CHEAT_LABELS: Record<CheatKey, string> = {
  ammo: "Infinite ammo",
  onehit: "One-hit KO",
  power: "Max power +35%",
  slow: "Slow motion",
  arc: "Long trajectory",
};

class CatCrashGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: CatCrashScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new CatCrashScene(shell, {
      onHelp: () => this.help(),
      onCheats: () => this.cheats(),
    });
    this.scenes = [this.scene];
  }

  pause(paused: boolean): void {
    this.scene.setPaused(paused);
  }

  restart(): void {
    this.scene.restartLevel();
  }

  help(): void {
    this.shell.hideDialog("cheats");
    this.shell.showDialog("help", {
      title: "How to play \u2014 Cat Crash",
      wide: true,
      body: helpBody(),
      actions: [{ label: "Got it", variant: "primary" }],
    });
  }

  cheats(): void {
    this.shell.hideDialog("help");
    const session = this.scene.session;
    const grid = h("div", { class: "shell-cheats" });
    const action = (label: string, run: () => void, keepOpen = true): void => {
      const button = h("button", { class: "shell-button", type: "button" }, label);
      button.addEventListener("click", () => {
        run();
        if (keepOpen) this.cheats();
      });
      grid.append(button);
    };
    const onOff = (value: boolean): string => (value ? "ON" : "OFF");

    for (const key of CHEAT_KEYS) {
      action(`${CHEAT_LABELS[key]}: ${onOff(session.cheats[key])}`, () => session.toggleCheat(key));
    }
    action("+ Ammo", () => session.addAmmo());
    action(
      "Clear dogs",
      () => {
        this.shell.hideDialog("cheats");
        session.cheatClear();
      },
      false,
    );
    action(
      "Skip level",
      () => {
        this.shell.hideDialog("cheats");
        session.cheatSkip();
      },
      false,
    );
    action("Previous level", () => this.scene.goToLevel(session.levelIndex - 1), false);
    action("Next level", () => this.scene.goToLevel(session.levelIndex + 1), false);

    this.shell.showDialog("cheats", {
      title: "Cheats",
      body: h(
        "div",
        {},
        h("p", {
          class: "shell-cheat-note",
          text: "Cheats still score, but the best score only ever goes up.",
        }),
        grid,
      ),
    });
  }

  destroy(): void {}
}

function helpBody(): HTMLElement {
  const section = (title: string, items: string[]): HTMLElement =>
    h(
      "div",
      {},
      h("h3", { text: title }),
      h("ul", {}, items.map((item) => h("li", { text: item }))),
    );

  return h(
    "div",
    {},
    section("Desktop", [
      "Drag the cat back from the slingshot and release to launch.",
      "A D or the mouse wheel pans the camera \u00b7 Home recenters.",
      "\u2191 \u2193 / W S changes angle \u00b7 \u2190 \u2192 changes power.",
      "1-4 picks a cat \u00b7 Space fires or triggers the flying cat's ability.",
      "H help \u00b7 C cheats \u00b7 P pause \u00b7 R restart.",
    ]),
    section("Mobile", [
      "Drag on the arena to aim and launch; drag elsewhere to pan.",
      "Tap the flying cat (or the Ability pad key) to use its power.",
      "Pick a cat with the ammo pills or the Cat pad key.",
    ]),
    section("Rules", [
      "Knock out every dog before your cats run out.",
      "Heavy chunk cats smash stone; the white boom cat explodes on impact.",
      "The zip cat can dash once mid-flight; the boom cat can be detonated early.",
      "Clear a level for a +1000 bonus plus +250 per spare cat.",
      "100 handcrafted stages, then endless 101+.",
    ]),
    section("Campaign", [
      "Progress and best score are saved under gamespace.v2.cat-crash.",
      "Win a level to unlock the next one.",
    ]),
  );
}

export const catCrashGame: GameDefinition = {
  meta: {
    id: "cat-crash",
    name: "Cat Crash",
    category: "arcade",
    catLabel: "Arcade",
    description:
      "Sling cats, topple the kennels, and knock out every dog across 100 handcrafted campaign stages, then endless 101+.",
    modes: ["solo"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    hud: [
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "score", label: "SCORE", initial: "0" },
      { key: "best", label: "BEST", initial: "0" },
      { key: "ammo", label: "AMMO", initial: "1\u00b71\u00b71\u00b71" },
      { key: "status", label: "STATUS", initial: "Your turn" },
    ],
    pad: {
      dpad: true,
      actions: [
        { id: "fire", label: "Fire", variant: "primary" },
        { id: "ability", label: "Ability", variant: "ghost" },
        { id: "cat", label: "Cat" },
        { id: "powU", label: "P+" },
        { id: "powD", label: "P\u2212" },
        { id: "home", label: "Home", variant: "ghost" },
      ],
    },
  },
  create({ shell }) {
    return new CatCrashGame(shell);
  },
};
