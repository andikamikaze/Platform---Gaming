import { ICON_PATHS, type IconName } from "../../assets/generated/icons.generated";

const SVG_NS = "http://www.w3.org/2000/svg";

/** Inline SVG from the generated legacy icon set (single source of truth). */
export function icon(name: string, className = ""): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", "2");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("focusable", "false");
  svg.classList.add("icon");
  for (const part of className.split(/\s+/)) if (part) svg.classList.add(part);

  const paths: readonly string[] = ICON_PATHS[name as IconName] ?? ICON_PATHS.gamepad2 ?? [];
  for (const d of paths) {
    const path = document.createElementNS(SVG_NS, "path");
    path.setAttribute("d", d);
    svg.append(path);
  }
  return svg;
}
