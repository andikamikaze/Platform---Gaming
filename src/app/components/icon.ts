import { PIXEL_ICON_ROWS, type PixelIconName } from "../../assets/generated/pixel-icons.generated";

const SVG_NS = "http://www.w3.org/2000/svg";

/** Pixel icon 16x16 from the generated bitmap set (single source of truth). */
export function icon(name: string, className = ""): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("viewBox", "0 0 16 16");
  svg.setAttribute("fill", "currentColor");
  svg.setAttribute("shape-rendering", "crispEdges");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("focusable", "false");
  svg.classList.add("icon");
  for (const part of className.split(/\s+/)) if (part) svg.classList.add(part);

  const rows: readonly string[] = PIXEL_ICON_ROWS[name as PixelIconName] ?? PIXEL_ICON_ROWS.gamepad2;

  let path = "";
  rows.forEach((row, y) => {
    let x = 0;
    while (x < row.length) {
      if (row[x] !== "#") {
        x += 1;
        continue;
      }
      const start = x;
      while (x < row.length && row[x] === "#") x += 1;
      const width = x - start;
      path += `M${start} ${y}h${width}v1h-${width}z`;
    }
  });

  const shape = document.createElementNS(SVG_NS, "path");
  shape.setAttribute("d", path);
  svg.append(shape);
  return svg;
}
