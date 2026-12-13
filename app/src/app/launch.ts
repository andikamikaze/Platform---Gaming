import { h } from "./dom";
import { icon } from "./components/icon";
import { LAUNCH_MODE_INFO } from "../data/game-modes.generated";
import { playModes } from "./game-modes";
import type { PageContext } from "./context";
import type { GameEntry } from "../data/types";
import type { DialogHandle } from "./components/dialog";

interface LaunchOption {
  value: string;
  icon: string;
  title: string;
  description: string;
}

/**
 * Legacy launch dialog: pick how to play. Modes map to the existing routes -
 * solo/local start the game directly, room modes open the Rooms workspace.
 */
export function openLaunchDialog(game: GameEntry, context: PageContext): void {
  const seen = new Set<string>();
  const options: LaunchOption[] = [];
  for (const token of playModes(game.id)) {
    const info = LAUNCH_MODE_INFO[token];
    if (!info || seen.has(info.value)) continue;
    seen.add(info.value);
    options.push(info);
  }
  if (options.length === 0) {
    options.push({ value: "solo", icon: "user", title: "Solo", description: "Main sendiri di perangkat ini." });
  }

  let handle: DialogHandle | null = null;
  const body = h(
    "div",
    { class: "mode-options" },
    ...options.map((info) =>
      h(
        "button",
        {
          class: "mode-option",
          type: "button",
          onclick: () => {
            handle?.close();
            if (info.value === "room" || info.value === "coop") context.navigate("/rooms");
            else context.navigate(`/play/${game.id}`);
          },
        },
        h("span", { class: `mode-icon mode-icon-${info.value}` }, icon(info.icon)),
        h("span", {}, h("strong", { text: info.title }), h("small", { text: info.description })),
        h("span", { class: "mode-arrow" }, icon("arrowRight")),
      ),
    ),
  );

  handle = context.dialogs.open({
    eyebrow: "NEW SESSION",
    title: `Play ${game.name}`,
    subtitle: `Mode tersedia: ${options.map((option) => option.title).join(" · ")}.`,
    body,
    wide: true,
  });
}
