import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import type { GameShell } from "../../shell/GameShell";
import { colorOf, generateRound } from "./logic";
import { levelConfig } from "./levels";
import { ReflexRaceScene, shapeSvg } from "./scene";
import { CHEAT_KEYS, CHEAT_LABELS } from "./session";

class ReflexRaceGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: ReflexRaceScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new ReflexRaceScene(shell, {
      onHelp: () => this.help(),
      onCheats: () => this.cheats(),
    });
    this.scenes = [this.scene];
  }

  pause(paused: boolean): void {
    this.scene.setPaused(paused);
  }

  restart(): void {
    this.scene.restartMatch();
  }

  help(): void {
    this.scene.markHelpSeen();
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
    const grid = h("div", { class: "shell-cheats" });
    for (const key of CHEAT_KEYS) {
      const button = h(
        "button",
        { class: "shell-button", type: "button" },
        `${CHEAT_LABELS[key]}: ${this.scene.cheatEnabled(key) ? "ON" : "OFF"}`,
      );
      button.addEventListener("click", () => {
        const on = this.scene.toggleCheat(key);
        button.textContent = `${CHEAT_LABELS[key]}: ${on ? "ON" : "OFF"}`;
      });
      grid.append(button);
    }

    const sound = h(
      "button",
      { class: "shell-button", type: "button" },
      `Sound: ${this.scene.soundEnabled ? "ON" : "OFF"}`,
    );
    sound.addEventListener("click", () => {
      const on = this.scene.toggleSound();
      sound.textContent = `Sound: ${on ? "ON" : "OFF"}`;
    });
    const vibration = h(
      "button",
      { class: "shell-button", type: "button" },
      `Vibrate: ${this.scene.vibrationEnabled ? "ON" : "OFF"}`,
    );
    vibration.addEventListener("click", () => {
      const on = this.scene.toggleVibration();
      vibration.textContent = `Vibrate: ${on ? "ON" : "OFF"}`;
    });

    this.shell.showDialog("cheats", {
      title: "Cheats & settings",
      body: h(
        "div",
        {},
        h("p", {
          class: "shell-cheat-note",
          text: "Cheated matches do not unlock levels or save progress.",
        }),
        grid,
        h("h3", { text: "Settings" }),
        h("div", { class: "shell-cheats" }, sound, vibration),
      ),
    });
  }

  destroy(): void {}
}

function shapeBox(shape: number, color: number, size: number, answer = false): HTMLElement {
  const box = h("span", {
    style:
      `display:inline-flex;width:${size}px;height:${size}px;padding:2px;box-sizing:border-box;` +
      `border:${answer ? "2px solid #22c55e" : "1px solid #d4d4d8"};border-radius:8px;background:#fff`,
  });
  box.innerHTML = shapeSvg(shape, colorOf(color).hex);
  return box;
}

function tutorialCard(
  seed: number,
  forceMatch: boolean,
  no: number,
  title: string,
  sub: string,
): HTMLElement {
  const round = generateRound(levelConfig(1), seed, forceMatch);
  return h(
    "div",
    { style: "border:1px solid #e4e4e7;border-radius:10px;padding:8px;margin:0 0 8px" },
    h(
      "div",
      { style: "display:flex;align-items:center;gap:6px" },
      h(
        "span",
        {
          style:
            "display:inline-flex;align-items:center;justify-content:center;width:20px;height:20px;" +
            "border-radius:6px;background:#18181b;color:#fff;font-size:11px;font-weight:700",
        },
        String(no),
      ),
      h("b", { text: title }),
    ),
    h("p", { style: "margin:2px 0 6px;font-size:12px;opacity:.75", text: sub }),
    h(
      "div",
      { style: "display:flex;align-items:center;gap:8px;flex-wrap:wrap" },
      shapeBox(round.card.shape, round.card.color, 38, true),
      h("span", { text: "\u2192" }),
      h(
        "span",
        { style: "display:flex;gap:4px;flex-wrap:wrap;align-items:center" },
        ...round.objects.map((entry, index) =>
          shapeBox(entry.shape, entry.color, 28, index === round.answerIndex),
        ),
      ),
    ),
  );
}

function helpBody(): HTMLElement {
  const section = (title: string, items: Array<string | HTMLElement>): HTMLElement =>
    h("div", {}, h("h3", { text: title }), h("ul", {}, items.map((item) => h("li", {}, item))));

  return h(
    "div",
    {},
    section("Tutorial", [
      tutorialCard(
        0x1234567,
        true,
        1,
        "MATCH round",
        "Exactly one object matches BOTH shape and color. Tap it fast.",
      ),
      tutorialCard(
        0x7654321,
        false,
        2,
        "NO MATCH round",
        "No object matches both. Tap the only one matching NEITHER.",
      ),
      tutorialCard(
        0x2468ace,
        true,
        3,
        "Race the bot",
        "First correct tap scores 1. Wrong tap: -1 point and a 1.5s lockout.",
      ),
    ]),
    section("Rules", [
      "Each round shows a card (one shape + one color) and a board of objects.",
      "MATCH round: exactly one object matches the card in both shape and color. Every other object shares exactly one attribute.",
      "NO MATCH round: no object matches both. Tap the only object that matches neither attribute.",
      "First correct tap scores 1 point. Wrong tap: -1 point (never below 0) and a 1.5s lockout.",
      "First to the target score wins. A round timeout gives no point. A tie at the safety cap goes to sudden death.",
    ]),
    section("Controls", [
      "Tap or click an object. Keyboard: 1-9 taps an object.",
      "Touch pad: the d-pad moves the selection, Tap confirms.",
      "H help, C cheats, P/Esc pause, R restart.",
    ]),
    section("Campaign", [
      "100 handcrafted levels from the legacy campaign, then a deterministic endless generator from 101.",
      "Win a level to unlock the next. Progress is saved under gamespace.v2.reflex-race.",
      "Cheats do not unlock levels or save progress.",
    ]),
  );
}

export const reflexRaceGame: GameDefinition = {
  meta: {
    id: "reflex-race",
    name: "Reflex Race",
    category: "arcade",
    catLabel: "Arcade",
    description:
      "Tap the object that matches the card before the bot does. 100 handcrafted campaign levels, then endless 101+.",
    modes: ["soloBot"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    hud: [
      { key: "level", label: "LEVEL", initial: "1" },
      { key: "you", label: "YOU", initial: "0" },
      { key: "bot", label: "BOT", initial: "0" },
      { key: "target", label: "TARGET", initial: "3" },
      { key: "round", label: "ROUND", initial: "\u2013" },
      { key: "best", label: "BEST LV", initial: "1" },
      { key: "status", label: "STATUS", initial: "Ready" },
    ],
    pad: {
      dpad: true,
      actions: [{ id: "tap", label: "Tap", variant: "primary" }],
    },
  },
  create({ shell }) {
    return new ReflexRaceGame(shell);
  },
};
