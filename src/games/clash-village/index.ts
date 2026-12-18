/*
 * Clash Village - base builder / raider migrated from Gaming/clash-village.js.
 * The campaign keeps the legacy 100 missions plus the endless generator, and
 * the GBIS lab (analysis, generator, optimizer, templates, battle log) is
 * wired through the shared shell dialogs.
 */
import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import { cheatAction, cheatSection, cheatToggle } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import {
  ARCH,
  DEFAULT_WEIGHTS,
  DEF,
  METRICS,
  analyze,
  battleConfidence,
  generateLayout,
  type MetricKey,
} from "./logic";
import { ClashVillageScene } from "./scene";

type GbisTab = "analysis" | "generate" | "optimize" | "templates" | "battles" | "data";

class ClashVillageGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: ClashVillageScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new ClashVillageScene(shell, {
      onHelp: () => this.help(),
      onCheats: () => this.cheats(),
      onGbis: () => this.openGbis("analysis"),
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
      title: "How to play - Clash Village",
      wide: true,
      body: helpBody(),
      actions: [{ label: "Got it", variant: "primary" }],
    });
  }

  cheats(): void {
    this.shell.hideDialog("help");
    const session = this.scene.session;
    this.shell.showCheats(() => ({
      note: "Singleplayer only: using cheats stops best-score updates.",
      sections: [
        cheatSection("toggles", "Toggles", [
          cheatToggle("god", "God mode", session.flags.god, () => {
            session.toggleFlag("god");
            this.scene.refresh();
          }),
          cheatToggle("onehit", "One-hit buildings", session.flags.onehit, () => {
            session.toggleFlag("onehit");
            this.scene.refresh();
          }),
          cheatToggle("freeze", "Freeze battle time", session.flags.freeze, () => {
            session.toggleFlag("freeze");
            this.scene.refresh();
          }),
        ]),
        cheatSection("actions", "Actions", [
          cheatAction("res", "Max resources", () => {
            session.cheat("res");
            this.scene.refresh();
          }),
          cheatAction("maxv", "Max village + army", () => {
            session.cheat("maxv");
            this.scene.refresh();
          }),
          cheatAction("army", "Full army", () => {
            session.cheat("army");
            this.scene.refresh();
          }),
          cheatAction("hall", "+1 hall level", () => {
            session.cheat("hall");
            this.scene.refresh();
          }),
          cheatAction("win", "Win current battle", () => {
            session.cheat("win");
            this.scene.refresh();
          }),
        ]),
      ],
    }));
  }

  openGbis(tab: GbisTab = "analysis"): void {
    openGbisDialog(this.shell, this.scene, tab);
  }

  destroy(): void {}
}

/* ------------------------------- GBIS dialog ----------------------------- */

function bar(value: number): string {
  const blocks = Math.max(0, Math.min(10, Math.round(value / 10)));
  return `${"#".repeat(blocks)}${".".repeat(10 - blocks)}`;
}

function openGbisDialog(shell: GameShell, scene: ClashVillageScene, tab: GbisTab): void {
  const session = scene.session;
  const rerender = (next: GbisTab = tab): void => openGbisDialog(shell, scene, next);
  const mutate = (run: () => void): void => {
    run();
    scene.refresh();
    rerender();
  };
  const button = (label: string, onClick: () => void, variant = false): HTMLElement => {
    const node = h("button", { class: `shell-button${variant ? " primary" : ""}`, type: "button" }, label);
    node.addEventListener("click", onClick);
    return node;
  };
  const row = (...children: (HTMLElement | null)[]): HTMLElement => {
    const node = h("div", { class: "shell-row" }, ...children);
    node.style.display = "flex";
    node.style.flexWrap = "wrap";
    node.style.gap = "6px";
    node.style.margin = "6px 0";
    return node;
  };

  const tabsRow = h("div", { class: "shell-row" });
  tabsRow.style.display = "flex";
  tabsRow.style.flexWrap = "wrap";
  tabsRow.style.gap = "4px";
  const tabs: { id: GbisTab; label: string }[] = [
    { id: "analysis", label: "Analysis" },
    { id: "generate", label: "Generate" },
    { id: "optimize", label: "Optimize" },
    { id: "templates", label: "Templates" },
    { id: "battles", label: "Battles" },
    { id: "data", label: "Data" },
  ];
  for (const entry of tabs) {
    tabsRow.append(button(entry.label, () => rerender(entry.id), entry.id === tab));
  }

  const analysis = session.analysis();
  const status = h(
    "p",
    {},
    `Key ${session.currentKey} - rating ${analysis.rating} (${analysis.grade[0]}) - confidence ${session.confidence()}% ${session.confidenceStatus()}`,
  );
  const body = h("div", {}, tabsRow, status);

  if (tab === "analysis") {
    for (const metric of METRICS) {
      body.append(h("div", {}, `${metric.label}: ${bar(analysis.scores[metric.k])} ${analysis.scores[metric.k]}`));
    }
    body.append(
      h("h4", {}, "Recommendations"),
      h("ul", {}, ...analysis.recs.slice(0, 5).map((rec) => h("li", {}, rec))),
      h("h4", {}, "Attack matrix"),
      h("ul", {}, ...analysis.matrix.map((entry) => h("li", {}, `${entry.name}: ${entry.val} (${entry.label})`))),
    );
  } else if (tab === "generate") {
    const archSelect = h(
      "select",
      {},
      ...ARCH.map((entry) => h("option", { value: entry.id }, entry.name)),
      h("option", { value: "mix" }, "Mix"),
    );
    const seedInput = h("input", { type: "text", value: `cv-${session.currentKey}` });
    body.append(
      h("p", {}, "Generate a GBIS layout for the current mode/level/district, preview its rating, then apply it."),
      row(archSelect, seedInput),
      row(
        button("Generate preview", () => {
          session.generateForCurrent(archSelect.value || "ring", seedInput.value || `cv-${session.currentKey}`);
          rerender();
        }),
        session.hasPreview
          ? button("Apply to current layout", () => mutate(() => session.applyPreview()), true)
          : null,
      ),
    );
    const preview = session.previewAnalysis();
    if (preview) body.append(h("p", {}, `Preview rating ${preview.rating} (${preview.grade[0]}).`));
  } else if (tab === "optimize") {
    const focusSelect = h(
      "select",
      {},
      h("option", { value: "overall" }, "Overall"),
      ...METRICS.map((metric) => h("option", { value: metric.k }, metric.label)),
    );
    const stepsSelect = h(
      "select",
      {},
      h("option", { value: "60" }, "60 steps"),
      h("option", { value: "120", selected: true }, "120 steps"),
      h("option", { value: "240" }, "240 steps"),
    );
    body.append(
      h("p", {}, "Hill-climb the current layout. Longer runs usually score higher but take a moment."),
      row(focusSelect, stepsSelect),
      row(
        button(
          "Optimize now",
          () =>
            mutate(() => {
              const focus = (focusSelect.value || "overall") as MetricKey | "overall";
              session.optimize(focus, Number(stepsSelect.value) || 120);
            }),
          true,
        ),
      ),
    );
  } else if (tab === "templates") {
    body.append(
      h("p", {}, `Templates are stored per mode-level-district under ${session.currentKey}.`),
      row(
        button("Save current layout", () => {
          session.saveTemplate();
          rerender();
        }),
        button("Load saved template", () => mutate(() => session.loadTemplate())),
      ),
    );
  } else if (tab === "battles") {
    const logs = session.battlesForCurrent().slice(0, 20);
    body.append(h("p", {}, `Battle log for ${session.currentKey} (${logs.length}).`));
    if (!logs.length) body.append(h("p", {}, "No campaign battles recorded for this layout yet."));
    else {
      body.append(
        h(
          "ul",
          {},
          ...logs.map((entry) =>
            h("li", {}, `${entry.defenseWin ? "DEF WIN" : "DEF LOSS"} - ${entry.dest}% ${entry.stars}* - ${entry.date} (${entry.attacker})`),
          ),
        ),
      );
    }
  } else {
    const weights = session.weightsFor();
    body.append(h("p", {}, `Weights for ${session.gbis.profile} profile.`));
    for (const metric of METRICS) {
      const slider = h("input", { type: "range", min: "0", max: "50", value: String(weights[metric.k]) });
      slider.addEventListener("input", () => session.setWeight(metric.k, Number(slider.value)));
      const value = h("b", {}, String(weights[metric.k]));
      slider.addEventListener("input", () => {
        value.textContent = slider.value;
      });
      const line = h("label", {}, `${metric.label} `, slider, " ", value);
      line.style.display = "block";
      body.append(line);
    }
    const selfTest = h("p", {});
    body.append(
      row(
        button("Reset weights", () => mutate(() => session.resetWeights())),
        button(
          `Profile: ${session.gbis.profile}`,
          () =>
            mutate(() => session.setProfile(session.gbis.profile === "war" ? "farm" : "war")),
        ),
        button("Run self test", () => {
          selfTest.textContent = runSelfTest();
        }),
      ),
      selfTest,
    );
  }

  shell.showDialog("gbis", {
    title: "GBIS Lab",
    wide: true,
    body,
    actions: [{ label: "Close" }],
  });
}

function runSelfTest(): string {
  const tests: [string, boolean][] = [];
  const check = (name: string, run: () => void): void => {
    try {
      run();
      tests.push([name, true]);
    } catch {
      tests.push([name, false]);
    }
  };
  check("catalog hv", () => {
    if (Object.keys(DEF.hv).length < 20) throw new Error("small");
  });
  check("catalog bb", () => {
    if (Object.keys(DEF.bb).length < 10) throw new Error("small");
  });
  check("catalog cc", () => {
    if (Object.keys(DEF.cc).length < 10) throw new Error("small");
  });
  check("generate hv", () => {
    if (!generateLayout("hv", 6, "peak", "ring", "test").length) throw new Error("empty");
  });
  check("analyze", () => {
    const result = analyze(generateLayout("hv", 6, "peak", "comp", "t2"), "hv", 6, "peak", DEFAULT_WEIGHTS.hvWar);
    if (typeof result.rating !== "number") throw new Error("bad");
  });
  check("confidence", () => {
    const value = battleConfidence(
      [
        { key: "k", result: "win", defenseWin: true, dest: 30 },
        { key: "k", result: "win", defenseWin: true, dest: 20 },
        { key: "k", result: "win", defenseWin: true, dest: 10 },
      ],
      "k",
    );
    if (value < 70) throw new Error(String(value));
  });
  const passed = tests.filter((entry) => entry[1]).length;
  const failed = tests.filter((entry) => !entry[1]).map((entry) => entry[0]);
  return `Self test: ${passed}/${tests.length} passed${failed.length ? ` (failed: ${failed.join(", ")})` : ""}.`;
}

/* --------------------------------- help ---------------------------------- */

function helpBody(): HTMLElement {
  const section = (title: string, items: string[]): HTMLElement =>
    h("div", {}, h("h3", {}, title), h("ul", {}, ...items.map((item) => h("li", {}, item))));

  return h(
    "div",
    {},
    section("Campaign", [
      "Goal: build your village, raid the enemy, defend your base and grow every hall.",
      "100 handcrafted missions from the legacy campaign, then endless raids 101+.",
      "Each round is Build -> Attack (or Defend) -> Report -> Build. Raids are scored by destruction and stars; a lost defense ends the campaign.",
      "Missions need a minimum star count and destruction percentage.",
    ]),
    section("Build", [
      "Pick a building from the catalog, then click/tap the grid to place it.",
      "Select a placed building to upgrade, move or delete it.",
      "Barracks and Army Camps raise the army cap; train troops in the Army tab.",
      "The Hall cannot be deleted. Watch your gold and elixir.",
    ]),
    section("Battle", [
      "Attack: deploy troops on the empty outer ring, 1-4 selects a troop, D deploys all, F rages the hero, X ends the raid.",
      "Defense: the AI raids your best base; if the hall falls the campaign ends.",
      "Hero joins attacks automatically; rage doubles nearby troop damage for a few seconds.",
    ]),
    section("GBIS Lab", [
      "Analyze your layout (ground/air coverage, blind spots, lanes, resource risk).",
      "Generate a seeded layout, optimize it, save/load templates and review the battle log.",
      "Confidence becomes Verified after 3+ battles and 70% confidence.",
    ]),
    section("Controls", [
      "Arrows or W/S/D move the cursor (D deploys all during a raid); Enter/Space confirms; A is the primary action.",
      "G heatmap, T ranges, B GBIS, H help, C cheats, I hint, R restart, Ctrl+Z undo, Ctrl+Y redo.",
      "P/Esc pauses. The touch pad mirrors the cursor, A/B, Heat, Range and Hint.",
    ]),
    section("HUD", [
      "LEVEL: campaign level (101+ is endless) - BASE: HV home village, BB builder base, CC clan capital.",
      "GOLD / ELIXIR / ARMY: stores and troops - ROUND: campaign round - BEST: best hall score.",
      "GBIS: layout rating and grade - BATTLE: raid destruction, stars and seconds left.",
    ]),
    section("Progress", [
      "Progress and best score are stored under gamespace.v2.clash-village.",
      "Cheats disable best-score updates for the run.",
    ]),
  );
}

export const clashVillageGame: GameDefinition = {
  meta: {
    id: "clash-village",
    name: "Clash Village",
    category: "strategy",
    catLabel: "Strategy",
    description:
      "Build a village, raid 100 campaign bases, defend your hall and tune layouts with the GBIS lab. Endless raids after 100.",
    modes: ["soloBot"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    pixelArt: true,
    hud: [
      { key: "level", label: "LEVEL", initial: "1" },
      { key: "mode", label: "BASE", initial: "HV" },
      { key: "gold", label: "GOLD", initial: "1200" },
      { key: "elixir", label: "ELIXIR", initial: "1200" },
      { key: "army", label: "ARMY", initial: "0/8" },
      { key: "round", label: "ROUND", initial: "1" },
      { key: "best", label: "BEST", initial: "0" },
      { key: "gbis", label: "GBIS", initial: "-" },
      { key: "battle", label: "BATTLE", initial: "-" },
    ],
    pad: {
      dpad: true,
      actions: [
        { id: "ok", label: "A", variant: "primary" },
        { id: "cancel", label: "B" },
        { id: "heat", label: "Heat" },
        { id: "range", label: "Range" },
        { id: "hint", label: "Hint", variant: "ghost" },
      ],
    },
  },
  create({ shell }) {
    return new ClashVillageGame(shell);
  },
};
