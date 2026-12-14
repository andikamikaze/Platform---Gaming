/*
 * Shared pixel-art kit for Action game scenes: VGA-derived palette, integer
 * drawing primitives, pixel typography and texture helpers.
 */
export { VGA, MIX, PALETTE, cartridge, hex, snapToPalette, type Cartridge } from "./palette";
export { DITHER, type DitherPattern } from "./dither";
export {
  bevelRect,
  hardShadow,
  pixelRect,
  pixelEllipse,
  pixelEllipseOutline,
  pixelLine,
  ditherFill,
  ditherEllipse,
  ditherPolygon,
  fillPolygon,
  wellRect,
  type BevelOptions,
  type DitherPolygonOptions,
} from "./graphics";
export {
  UI_FONT,
  DISPLAY_FONT,
  PIXEL_TEXT_SIZES,
  pixelTextStyle,
  waitForFonts,
  type PixelTextSize,
  type PixelTextOptions,
} from "./text";
export { bitmapTexture, patternTexture, stampSprite, type BitmapSpec } from "./sprites";
export { integerScale } from "./scale";
