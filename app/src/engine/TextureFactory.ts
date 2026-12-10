import type Phaser from "phaser";
import type { IconName } from "../assets/generated/icon-names";

export const ICON_ATLAS_KEY = "icons";
export const ICON_ATLAS_IMAGE = "assets/icons.png";
export const ICON_ATLAS_DATA = "assets/icons.json";
export const ICON_FRAME_SIZE = 48;

/**
 * Loads the white silhouette atlas once per Phaser game. Call from preload().
 * Frames are tinted at runtime, so one atlas serves every colour and theme.
 */
export function preloadIconAtlas(scene: Phaser.Scene): void {
  if (scene.textures.exists(ICON_ATLAS_KEY)) return;
  scene.load.atlas(ICON_ATLAS_KEY, ICON_ATLAS_IMAGE, ICON_ATLAS_DATA);
}

export interface IconOptions {
  color?: number;
  scale?: number;
  alpha?: number;
  origin?: number;
}

export function addIcon(
  scene: Phaser.Scene,
  name: IconName,
  x: number,
  y: number,
  { color = 0xffffff, scale = 1, alpha = 1, origin = 0.5 }: IconOptions = {},
): Phaser.GameObjects.Image {
  const image = scene.add.image(x, y, ICON_ATLAS_KEY, name).setScale(scale).setAlpha(alpha).setOrigin(origin);
  image.setTint(color);
  return image;
}
