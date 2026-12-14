/**
 * Pixel avatars: 16x16 character grids mapped to a per-avatar VGA palette.
 * `.` transparent, h hair, s skin, e eye, m mouth, c clothes, a accent.
 */

const TEMPLATE = [
  "................",
  ".....hhhhhh.....",
  "....hhhhhhhh....",
  "...hhhhhhhhhh...",
  "...hhsssssshh...",
  "..hhsssssssshh..",
  "..hsssssssssshh.",
  "..hsseessseessh.",
  "..hsseessseessh.",
  "..hsssssssssssh.",
  "..hsssmmmmssssh.",
  "...hsssssssssh..",
  "....ssssssss....",
  "...cccccccccc...",
  "..cccccccccccc..",
  "..cccccccccccc..",
];

interface AvatarDef {
  palette: Record<string, string>;
  rows: string[];
}

const base = (overrides: Partial<AvatarDef> = {}): AvatarDef => ({
  palette: { h: "#0000A8", s: "#FFC0A0", e: "#000000", m: "#A00000", c: "#008080", a: "#FFFF00" },
  rows: TEMPLATE,
  ...overrides,
});

const AVATARS: AvatarDef[] = [
  base(),
  base({
    palette: { h: "#A00000", s: "#FFC0A0", e: "#000000", m: "#800000", c: "#008000", a: "#C00000" },
    rows: [
      "................",
      ".....aaaaaa.....",
      "....aaaaaaaa....",
      "...hhhhhhhhhh...",
      "...hhsssssshh...",
      "..hhsssssssshh..",
      "..hsssssssssshh.",
      "..hsseessseessh.",
      "..hsseessseessh.",
      "..hsssssssssssh.",
      "..hsssmmmmssssh.",
      "...hsssssssssh..",
      "....ssssssss....",
      "...cccccccccc...",
      "..cccccccccccc..",
      "..cccccccccccc..",
    ],
  }),
  base({
    palette: { h: "#000000", s: "#E0A080", e: "#000000", m: "#800000", c: "#800080", a: "#FFFFFF" },
    rows: [
      "................",
      ".....hhhhhh.....",
      "....hhhhhhhh....",
      "...hhhhhhhhhh...",
      "...hhsssssshh...",
      "..hhsssssssshh..",
      "..hsssssssssshh.",
      "..hsaaassaaassh.",
      "..hsaeeasaeeash.",
      "..hsssssssssssh.",
      "..hsssmmmmssssh.",
      "...hsssssssssh..",
      "....ssssssss....",
      "...cccccccccc...",
      "..cccccccccccc..",
      "..cccccccccccc..",
    ],
  }),
  base({
    palette: { h: "#C0A000", s: "#FFC0A0", e: "#000000", m: "#A00000", c: "#0000A8", a: "#404040" },
    rows: [
      "................",
      ".....hhhhhh.....",
      "....hhhhhhhh....",
      "...hhhhhhhhhh...",
      "...hhsssssshh...",
      "..hhsssssssshh..",
      "..hsssssssssshh.",
      "..hsseessseessh.",
      "..hsseessseessh.",
      "..hsssssssssssh.",
      "..hsssmmmmssssh.",
      "...hsssssssssh..",
      "....ssssssss....",
      "...cccccccccc...",
      "..cccccccccccc..",
      "..cccccccccccc..",
    ],
  }),
  base({
    palette: { h: "#C00080", s: "#A06040", e: "#000000", m: "#800000", c: "#C0A000", a: "#FFFF00" },
    rows: [
      "................",
      ".....hhhhhh.....",
      "....hhhhhhhh....",
      "...hhhhhhhhhh...",
      "...hhsssssshh...",
      "..hhsssssssshh..",
      "..hsssssssssshh.",
      "..hsseessseessh.",
      "..hsseessseessh.",
      "..hsssssssssssh.",
      "..hsssmmmmssssh.",
      "...hsssssssssh..",
      "....ssssssss....",
      "...cccccccccc...",
      "..cccccccccccc..",
      "..cccccccccccc..",
    ],
  }),
  base({
    palette: { h: "#008000", s: "#FFC0A0", e: "#000000", m: "#A00000", c: "#FF8000", a: "#404040" },
    rows: [
      "................",
      ".....hhhhhh.....",
      "....hhhhhhhh....",
      "...hhhhhhhhhh...",
      "...hhsssssshh...",
      "..hhsssssssshh..",
      "..hsssssssssshh.",
      "..hsseessseessh.",
      "..hsseessseessh.",
      "..hsssssssssssh.",
      "..hsssmmmmssssh.",
      "...hssammmash...",
      "....saaaaaas....",
      "...cccccccccc...",
      "..cccccccccccc..",
      "..cccccccccccc..",
    ],
  }),
  base({
    palette: { h: "#800080", s: "#FFC0A0", e: "#000000", m: "#A00000", c: "#C00000", a: "#FFFF00" },
    rows: [
      "......aa........",
      ".....ahhaa......",
      "....hhhhhhh.....",
      "...hhhhhhhhhh...",
      "...hhsssssshh...",
      "..hhsssssssshh..",
      "..hsssssssssshh.",
      "..hsseessseessh.",
      "..hsseessseessh.",
      "..hsssssssssssh.",
      "..hsssmmmmssssh.",
      "...hsssssssssh..",
      "....ssssssss....",
      "...cccccccccc...",
      "..cccccccccccc..",
      "..cccccccccccc..",
    ],
  }),
  base({
    palette: { h: "#808080", s: "#FFC0A0", e: "#000000", m: "#A00000", c: "#000080", a: "#FFFFFF" },
    rows: [
      "................",
      ".....hhhhhh.....",
      "....hhhhhhhh....",
      "...hhhhhhhhhh...",
      "...hhsssssshh...",
      "..hhsssssssshh..",
      "..hsssssssssshh.",
      "..hsseessseessh.",
      "..hsseessseessh.",
      "..hsssssssssssh.",
      "..hssaaaaaaash..",
      "...hsssssssssh..",
      "....ssssssss....",
      "...cccccccccc...",
      "..cccccccccccc..",
      "..cccccccccccc..",
    ],
  }),
];

export const AVATAR_COUNT = AVATARS.length;

const SVG_NS = "http://www.w3.org/2000/svg";

/** Multi-colour pixel avatar; `index` wraps into the set. */
export function avatarSVG(index: number, className = ""): SVGSVGElement {
  const avatar = AVATARS[((index % AVATAR_COUNT) + AVATAR_COUNT) % AVATAR_COUNT] ?? AVATARS[0]!;
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("viewBox", "0 0 16 16");
  svg.setAttribute("shape-rendering", "crispEdges");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("focusable", "false");
  svg.classList.add("avatar-art");
  for (const part of className.split(/\s+/)) if (part) svg.classList.add(part);

  const runsByColor = new Map<string, string>();
  avatar.rows.forEach((row, y) => {
    let x = 0;
    while (x < row.length) {
      const key = row[x] ?? ".";
      if (key === ".") {
        x += 1;
        continue;
      }
      const start = x;
      while (x < row.length && row[x] === key) x += 1;
      const color = avatar.palette[key] ?? "#000000";
      runsByColor.set(color, (runsByColor.get(color) ?? "") + `M${start} ${y}h${x - start}v1h-${x - start}z`);
    }
  });

  for (const [color, path] of runsByColor) {
    const shape = document.createElementNS(SVG_NS, "path");
    shape.setAttribute("d", path);
    shape.setAttribute("fill", color);
    svg.append(shape);
  }
  return svg;
}

/** Stable default avatar for a name, so a fresh profile is never blank. */
export function defaultAvatarFor(name: string): number {
  let hash = 0;
  for (const char of name) hash = (hash * 31 + char.codePointAt(0)!) >>> 0;
  return hash % AVATAR_COUNT;
}
