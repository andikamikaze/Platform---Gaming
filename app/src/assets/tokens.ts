import { darkTokens, lightTokens } from "./generated/tokens.generated";

export type ThemeName = "light" | "dark";
export type TokenName = keyof typeof lightTokens;

const cache = new Map<ThemeName, Record<string, string>>();

/** Light tokens merged with the dark overrides (dark only overrides a subset). */
export function themeTokens(theme: ThemeName = "light"): Record<string, string> {
  const cached = cache.get(theme);
  if (cached) return cached;
  const merged: Record<string, string> = theme === "dark" ? { ...lightTokens, ...darkTokens } : { ...lightTokens };
  cache.set(theme, merged);
  return merged;
}

export function tokenValue(name: TokenName, theme: ThemeName = "light"): string {
  return themeTokens(theme)[name] ?? "";
}

/** Phaser wants 0xRRGGBB numbers. Returns null for non-hex tokens (var/color-mix). */
export function tokenColor(name: TokenName, theme: ThemeName = "light"): number | null {
  const raw = tokenValue(name, theme).trim();
  const match = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(raw);
  const hexPart = match?.[1];
  if (!hexPart) return null;
  const hex = hexPart.length === 3 ? [...hexPart].map((char) => char + char).join("") : hexPart;
  return Number.parseInt(hex, 16);
}
