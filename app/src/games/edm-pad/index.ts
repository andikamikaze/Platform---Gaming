import { h } from "../../app/dom";
import type { RoomContext } from "../../core/rooms/types";
import type { GameDefinition, GameInstance } from "../../engine/types";
import type { GameShell } from "../../shell/GameShell";
import { EdmPadOnline } from "./online-controller";
import type { EdmPadOnlineAction, EdmPadOnlineState } from "./online";
import { EdmPadScene } from "./scene";
import type { BattleResult, CheatKey } from "./session";

class EdmPadGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: EdmPadScene;
  private readonly online: EdmPadOnline | null;

  constructor(shell: GameShell, room?: RoomContext) {
    this.shell = shell;
    this.scene = new EdmPadScene(shell, {
      onHelp: () => this.help(),
      onCheats: () => this.cheats(),
      onLoops: () => this.showLoops(),
      onResult: (result) => this.showResult(result),
    });
    this.online = room
      ? new EdmPadOnline(
          room as RoomContext<EdmPadOnlineState, EdmPadOnlineAction>,
          this.scene.padSession,
        )
      : null;
    this.scenes = [this.scene];
  }

  startRoom(): void {
    this.online?.start();
  }

  pause(paused: boolean): void {
    this.scene.setPaused(paused);
  }

  restart(): void {
    this.scene.restart();
  }

  help(): void {
    this.shell.hideDialog("cheats");
    this.shell.showDialog("help", {
      title: "How to play",
      wide: true,
      body: helpBody(),
      actions: [{ label: "Got it", variant: "primary" }],
    });
  }

  cheats(): void {
    this.shell.hideDialog("help");
    const rows: Array<{ key: CheatKey; label: string }> = [
      { key: "lives", label: "Infinite lives (you)" },
      { key: "slow", label: "Slow tempo" },
      { key: "lenient", label: "Lenient timing (3 steps)" },
      { key: "reveal", label: "Reveal pattern on grid" },
      { key: "auto", label: "Auto-echo (plays for you)" },
    ];
    const grid = h("div", { class: "shell-cheats" });
    for (const row of rows) {
      const button = h(
        "button",
        { class: "shell-button", type: "button" },
        `${row.label}: ${this.scene.cheatEnabled(row.key) ? "ON" : "OFF"}`,
      );
      button.addEventListener("click", () => {
        const on = this.scene.toggleCheat(row.key);
        button.textContent = `${row.label}: ${on ? "ON" : "OFF"}`;
      });
      grid.append(button);
    }

    this.shell.showDialog("cheats", {
      title: "Cheats",
      body: h(
        "div",
        {},
        h("p", {
          class: "shell-cheat-note",
          text: "Cheat runs are not saved as campaign progress or best scores.",
        }),
        grid,
      ),
    });
  }

  destroy(): void {
    this.online?.destroy();
  }

  private showLoops(): void {
    const list = h("div", { class: "shell-cheats" });
    const renderList = (): void => {
      list.replaceChildren();
      const loops = this.scene.savedLoops();
      if (loops.length === 0) {
        list.append(
          h("p", {
            class: "shell-cheat-note",
            text: "No recordings yet - make a loop in Loop mode and press Save.",
          }),
        );
        return;
      }
      for (const loop of loops) {
        const play = h("button", { class: "shell-button", type: "button" }, `Play ${loop.name} (${loop.hits.length} hits)`);
        play.addEventListener("click", () => {
          this.scene.playSavedLoop(loop.id);
          this.shell.hideDialog("loops");
        });
        const remove = h("button", { class: "shell-button", type: "button" }, "Delete");
        remove.addEventListener("click", () => {
          this.scene.deleteSavedLoop(loop.id);
          renderList();
        });
        list.append(h("div", {}, play, remove));
      }
    };
    renderList();
    this.shell.showDialog("loops", { title: "Recordings", body: list });
  }

  private showResult(result: BattleResult): void {
    const parts = [
      `You reached level ${result.level} with ${result.score} points.`,
      `Best: level ${result.bestLevel} · ${result.bestScore} points.`,
    ];
    if (result.reachedEndless) parts.push("The 100-level campaign is cleared - endless 101+ is open!");
    if (result.cheated) parts.push("Cheat used: this run was not saved.");

    this.shell.showDialog("result", {
      title: "Game over",
      body: parts.join(" "),
      actions: [
        { label: "Free jam", onClick: () => this.scene.setMode("free") },
        { label: "Play again", variant: "primary", onClick: () => this.scene.restart() },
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
    section("Controls", [
      "Keys 1-8 or tap a pad to play a sound (records a hit in Loop and Battle).",
      "Space - play/pause the loop, or retry after game over.",
      "S - stop the loop · R - restart · M - switch Free / Loop / Battle.",
      "L - saved recordings · H help · C cheats · P or Esc pause.",
      "The touch pad offers Hint, Mode, Play, Rec and Loops on mobile.",
    ]),
    section("Rules", [
      "Free - tap pads to jam; the visualizer reacts to every hit.",
      "Loop - keep Rec on and tap pads: hits snap to the 16-step grid and replay. Save stores the loop.",
      "Battle/Campaign - listen to the pattern, then echo it back by tapping the same pads near the same steps.",
      "Match the target score to clear a level. A miss costs one of your 3 lives and repeats the level.",
    ]),
    section("Campaign", [
      "Levels 1-100 are the handcrafted patterns from the original game.",
      "Level 101+ is the deterministic endless generator (BPM and pattern size keep rising).",
      "Progress and best score are saved under gamespace.v2.edm-pad.",
    ]),
    section("Cheats", [
      "Infinite lives, slow tempo, lenient timing, reveal and auto-echo are available from the Cheats dialog.",
      "Cheat runs never overwrite saved progress.",
    ]),
  );
}

export const edmPadGame: GameDefinition = {
  meta: {
    id: "edm-pad",
    name: "EDM Pad",
    category: "music",
    catLabel: "Music",
    description:
      "Jam on 8 synth pads, record 16-step loops and echo beat patterns against the bot. 100 handcrafted levels, endless 101+.",
    modes: ["soloBot", "room"],
    layouts: ["single"],
    maxPlayers: 4,
    hiddenInfo: false,
    hud: [
      { key: "mode", label: "MODE", initial: "VS Bot" },
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "score", label: "SCORE", initial: "0" },
      { key: "lives", label: "LIVES", initial: "♥♥♥" },
      { key: "target", label: "TARGET", initial: "2" },
      { key: "best", label: "BEST", initial: "—" },
    ],
    pad: {
      dpad: false,
      actions: [
        { id: "hint", label: "Hint" },
        { id: "mode", label: "Mode" },
        { id: "play", label: "Play" },
        { id: "rec", label: "Rec", variant: "ghost" },
        { id: "loops", label: "Loops", variant: "ghost" },
      ],
    },
  },
  create({ shell, room }) {
    return new EdmPadGame(shell, room);
  },
};
