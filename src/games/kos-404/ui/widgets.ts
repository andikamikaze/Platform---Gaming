/*
 * Small DOM pieces for the Kos 404 phone: pixel-art placeholders, list rows
 * and section labels. All colours come from the VGA palette so the phone
 * keeps the platform's retro identity without inventing a new palette.
 */
import { h } from "../../../app/dom";
import { icon } from "../../../app/components/icon";

export { h, icon };

interface ArtDef {
  palette: Record<string, string>;
  rows: string[];
}

const VGA = {
  black: "#000000",
  navy: "#000080",
  teal: "#008080",
  silver: "#c0c0c0",
  gray: "#808080",
  white: "#ffffff",
  maroon: "#800000",
  red: "#ff0000",
  olive: "#808000",
  yellow: "#ffff00",
  green: "#008000",
  lime: "#00ff00",
  purple: "#800080",
  magenta: "#ff00ff",
  blue: "#0000ff",
  cyan: "#00ffff",
};

const MIX = {
  night: "#0a0a12",
  deepGray: "#202020",
  inkMuted: "#404040",
  brown: "#804000",
  brownLight: "#a08060",
  deepMaroon: "#400000",
  deepOlive: "#404000",
};

/*
 * Placeholder pixel art. These are deliberately simple scenes, not photo
 * stand-ins: a room with a mirror, a corridor, a blurry selfie. Swap the
 * rows for real artwork later without touching the UI.
 */
export const PIXEL_ART: Record<string, ArtDef> = {
  "room-mirror": {
    palette: {
      w: "#1a1a24",
      m: MIX.inkMuted,
      M: "#303040",
      d: "#05050a",
      f: "#2a2218",
      b: MIX.brown,
      y: VGA.yellow,
    },
    rows: [
      "wwwwwwwwwwww",
      "wwmmmmmmwwww",
      "wwmMMMMmwwww",
      "wwmMddMmwwww",
      "wwmMddMmwwww",
      "wwmMMMMmwwww",
      "wwwwwwwwwwyy",
      "ffffffffffff",
      "ffbbbbffffff",
      "ffffffffffff",
    ],
  },
  corridor: {
    palette: {
      w: "#14141c",
      g: MIX.inkMuted,
      d: "#05050a",
      f: "#241e16",
      y: VGA.yellow,
    },
    rows: [
      "wwwwwwwwwwww",
      "wggwwwwwwggw",
      "wggwwwwwwggw",
      "wggwwwwwwggw",
      "wggwwddwwggw",
      "wggwwddwwggw",
      "wggwwwwwwggw",
      "ffffffffffff",
      "ffffffyyffff",
      "ffffffffffff",
    ],
  },
  selfie: {
    palette: {
      d: "#0a0a12",
      s: VGA.silver,
      g: MIX.inkMuted,
      M: "#303040",
    },
    rows: [
      "dddddddddddd",
      "dddddddddddd",
      "dddssssddddd",
      "ddssddddssdd",
      "ddssdMMdssdd",
      "ddddssssdddd",
      "dddssssssddd",
      "ddddggggdddd",
      "dddddddddddd",
      "dddddddddddd",
    ],
  },
};

export function pixelArt(key: string, className = ""): HTMLElement {
  const art = PIXEL_ART[key] ?? PIXEL_ART.corridor;
  const rows = art?.rows ?? [];
  const cols = rows[0]?.length ?? 1;
  const cells: HTMLElement[] = [];
  for (const row of rows) {
    for (const char of row) {
      const color = art?.palette[char] ?? VGA.black;
      const cell = h("span", { class: "kos404-art-cell" });
      cell.style.background = color;
      cells.push(cell);
    }
  }
  const el = h("div", { class: `kos404-art ${className}`.trim(), "aria-hidden": "true" }, ...cells);
  el.style.gridTemplateColumns = `repeat(${cols}, 1fr)`;
  return el;
}

export function sectionLabel(text: string, extra?: HTMLElement): HTMLElement {
  return h(
    "div",
    { class: "kos404-section" },
    h("span", { class: "kos404-section-text", text }),
    extra ?? null,
  );
}

export interface RowOptions {
  iconName?: string;
  title: string;
  sub?: string;
  meta?: string;
  badge?: string;
  danger?: boolean;
  onClick?: () => void;
}

export function listRow(options: RowOptions): HTMLElement {
  const content = [
    options.iconName ? h("span", { class: "kos404-row-icon" }, icon(options.iconName)) : null,
    h(
      "span",
      { class: "kos404-row-main" },
      h("span", { class: "kos404-row-title", text: options.title }),
      options.sub ? h("span", { class: "kos404-row-sub", text: options.sub }) : null,
    ),
    options.meta ? h("span", { class: "kos404-row-meta", text: options.meta }) : null,
    options.badge ? h("span", { class: "kos404-badge", text: options.badge }) : null,
  ];
  if (!options.onClick) {
    return h("div", { class: `kos404-row${options.danger ? " danger" : ""}` }, ...content);
  }
  return h(
    "button",
    {
      class: `kos404-row${options.danger ? " danger" : ""}`,
      type: "button",
      onclick: options.onClick,
    },
    ...content,
  );
}

export function emptyState(text: string): HTMLElement {
  return h("p", { class: "kos404-empty", text });
}

export function tag(text: string, tone: "ok" | "warn" | "muted" = "muted"): HTMLElement {
  return h("span", { class: `kos404-tag ${tone}`, text });
}
