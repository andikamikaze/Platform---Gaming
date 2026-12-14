---
name: Game Space
description: Retro OS 9x browser-game hub
colors:
  desktop: "#008080"
  desktop-deep: "#006666"
  window: "#C0C0C0"
  window-light: "#DFDFDF"
  surface: "#FFFFFF"
  ink: "#000000"
  ink-muted: "#404040"
  border: "#808080"
  bevel-light: "#FFFFFF"
  bevel-dark: "#404040"
  title: "#000080"
  title-active: "#1084D0"
  primary: "#000080"
  primary-hover: "#0000A0"
  on-primary: "#FFFFFF"
  success: "#006400"
  warning: "#806000"
  danger: "#C00000"
  selection: "#000080"
  tooltip: "#FFFFE1"
typography:
  display:
    fontFamily: "VT323, Departure Mono, monospace"
    fontSize: "40px"
    fontWeight: 400
    lineHeight: 1.05
  headline:
    fontFamily: "VT323, Departure Mono, monospace"
    fontSize: "24px"
    fontWeight: 400
    lineHeight: 1.1
  body:
    fontFamily: "Departure Mono, IBM Plex Mono, Consolas, monospace"
    fontSize: "16px"
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontFamily: "Departure Mono, IBM Plex Mono, Consolas, monospace"
    fontSize: "12px"
    fontWeight: 700
    lineHeight: 1.2
rounded:
  none: "0px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "24px"
  xxl: "32px"
components:
  button:
    backgroundColor: "{colors.window}"
    textColor: "{colors.ink}"
    rounded: "{rounded.none}"
    padding: "2px 12px"
    height: "32px"
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.on-primary}"
    rounded: "{rounded.none}"
    padding: "2px 12px"
    height: "32px"
  button-danger:
    backgroundColor: "{colors.danger}"
    textColor: "{colors.on-primary}"
    rounded: "{rounded.none}"
  field:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.none}"
    height: "30px"
  window:
    backgroundColor: "{colors.window}"
    textColor: "{colors.ink}"
    rounded: "{rounded.none}"
  title-bar:
    backgroundColor: "{colors.title}"
    textColor: "{colors.on-primary}"
    height: "22px"
---

# Design System: Game Space

## Overview

**Creative North Star: "The Teal Desktop"**

Game Space looks like a computer you sat down at in 1995: a teal dithered wallpaper, a silver application window with a navy title bar, a taskbar that never leaves, and pixel icons that look stamped rather than drawn. The interface is a place you operate, not a poster you read. Every surface is square, every edge is a two-pixel bevel, and nothing floats on a blurred shadow.

The design is deliberately flat and mechanical. Depth comes from bevel direction (out for raised chrome, in for wells and fields), not from gradients or blur. Color is scarce and semantic: navy carries titles and primary actions, teal is the world behind the window, silver is the machine, and white is content. Game covers are the only saturated, playful surfaces, and they stay inside the catalog grid.

**Key characteristics:**
- Retro desktop OS 9x metaphor with a persistent taskbar and Start menu.
- 16-color VGA-derived palette; discrete mixes instead of opacity.
- Pixel icons 16×16, monospace type, square corners everywhere.
- Hard two-pixel bevels and 2px offset shadows with no blur.
- Catalog-first: the window is the product, chrome never competes with games.

## Colors

One saturated world color (teal), one neutral machine color (silver), one authority color (navy), and white for content.

### Primary
- **Title Navy** (#000080): title bars, primary buttons, active selection, the Start menu banner. Active title bars may lift to **Bright Navy** (#1084D0).

### Neutral
- **Desktop Teal** (#008080): the wallpaper; dithered with **Deep Teal** (#006666) in a 2px checker.
- **Chrome Silver** (#C0C0C0): windows, taskbar, buttons, tabs, the Start menu.
- **Silver Light** (#DFDFDF): secondary surfaces and hover.
- **Content White** (#FFFFFF): fields, list wells, game-card bodies.
- **Ink** (#000000) and **Muted Ink** (#404040): primary and secondary text.
- **Border Gray** (#808080): dividers and inactive outlines.
- **Bevel Light** (#FFFFFF) and **Bevel Dark** (#404040): the two halves of every bevel.

### Named Rules

**The Silver Rule.** Text on silver is black or #404040; status colors are never text on silver. Success, warning and danger appear as filled icons or as text on white.

**The No-Tint Rule.** Soft states use discrete palette steps (#D8D8E8, #C8E0C8, #E8C0C0), never alpha-blurred color.

Midnight replaces the desktop with #0A0A12 and the chrome with #A0A0A0 while the title bar stays navy. Contrast targets stay identical.

## Typography

**Display / Body / Label-Mono Fonts:** VT323 for display (window-scale headings, big numbers), Departure Mono for everything else, with IBM Plex Mono / Consolas / Courier New as fallbacks.

VT323 gives headings the chunky terminal feel of an old OS splash; Departure Mono keeps body copy and labels crisp at 12–16px. Both are self-hosted WOFF2 with `font-display: swap`; only the UI font is preloaded.

### Hierarchy
- **Display** (400, 40px, 1.05): page-scale headings inside a window.
- **Headline** (400, 24px, 1.1): section headings and card group titles.
- **Title** (700, 16px, 1.2): dialog and panel titles.
- **Body** (400, 16px, 1.5): running copy; measure capped near 70ch.
- **Label** (700, 12px, 1.2, uppercase): eyebrows, status-bar cells, tags and badges.

No text is smaller than 12px. Pixel fonts are used only at tested sizes (12, 14, 16, 24, 32, 40).

## Layout

The desktop is a full-viewport grid: a 104px icon column, a flexible window column, and a taskbar row across both. The application window is capped at 1200px and centered in its column. Its body scrolls internally so the taskbar and status bar stay put.

- **≥1100px:** desktop icons visible, catalog 4 columns.
- **900–1099px:** icons hidden, window fills, catalog 3–4 columns.
- **640–899px:** catalog 2 columns, taskbar 44px.
- **<640px:** window edge-to-edge, taskbar 48px plus safe area, desktop icons hidden (navigation via Start), catalog 2 columns with 1-column minimum on very narrow screens, filters scroll horizontally.

Spacing is a 4px grid: 4, 8, 12, 16, 24, 32. Chrome internals sit on a 2px grid so borders and bevels land on integer pixels. Touch targets stay at least 44×44px even when the visual control is 32px.

## Elevation & Depth

There is no blur in this system. Depth is a two-pixel bevel plus, for floating elements, a hard offset shadow.

- **Raised (outset):** light on top/left, dark on bottom/right. Windows, buttons, taskbar, Start menu, cards.
- **Sunken (inset):** dark on top/left, light on bottom/right. Fields, wells, status cells, progress tracks, cover frames.
- **Floating:** `2px 2px 0 #000000` (windows use `3px 3px 0`); no spread, no blur, no transparency.

Dialogs appear with a stepped scale (0.96 → 1, 160ms, `steps(3)`). Buttons switch bevel on press instantly. No easing curves, parallax or spring motion.

## Shapes

Everything is a rectangle. Radius is 0 for panels, cards, buttons, inputs, dialogs, chips and badges. The only circles allowed are inside game cover art (the orbit ring) and the CRT vignette, which are illustrations rather than chrome.

Borders are 2px. Icons are 16×16 pixel bitmaps rendered as SVG paths with `shape-rendering: crispEdges`. Decorative separators are 2px grooves (dark over light), never hairlines.

## Components

- **Application window:** silver frame, navy title bar with a 16px pixel icon, no non-functional minimize/maximize buttons, an inset white body, and a status bar of sunken cells (version, game count, tagline, About/Privacy).
- **Taskbar:** raised silver strip with a Start button (pixel logo + label), a task button per open window (pressed when minimized), and a tray (connection square, clock, avatar).
- **Start menu:** silver panel with a vertical navy banner, grouped page entries, separators, and keyboard roving focus. Hover/focus inverts to navy.
- **Desktop icon:** 32px white pixel glyph over a 12px label with a 1px black text shadow; selected label is navy with a dotted outline.
- **Catalog card:** mini-window: navy title bar (icon, name, favorite), 4:3 dithered cover, two-line description, flat tags, and a beveled `VIEW GAME ▸` button.
- **Buttons:** 32px beveled silver; primary is navy with white text; danger is #C00000 with white text. Pressed state inverts the bevel. Disabled text is gray with a white text shadow.
- **Fields:** sunken white wells with 2px borders, 30px tall, black text.
- **Filter chips:** small beveled buttons; active is navy with white text.
- **Group boxes / page cards:** raised silver panels with a heading rule (2px groove). Stats and list wells inside are sunken white.
- **Progress:** segmented/blocky bars in a sunken white track, navy fill, green when earned.
- **Dialog:** OS message box with a navy title bar, X button, inset content, and right-aligned beveled actions. Focus is trapped; Escape closes unless persistent.
- **Toast:** small raised silver box with a hard shadow, tinted background by kind.
- **CRT overlay:** decorative, `aria-hidden`, pointer-events none. Off by default; Scanlines is a 1px/3px repeating line pattern; Full adds an aperture mask and vignette (wide screens only) with a ≤3% flicker.
- **Boot splash:** full-screen teal dither with a pixel monitor illustration, VT323 wordmark, and a 20-segment progress bar in a raised silver panel. A Skip button and any key end it; reduced motion shortens it to a quarter second.
- **Lock / login:** a silver OS window over a dimmed desktop with the taskbar inert behind it. It carries a 96px pixel avatar in a sunken frame, "Welcome Back!", an eight-avatar picker strip, a name field, a full-width Login button and "Play as Guest". No password: it selects a local profile, it is not authentication.
- **Pixel avatar:** 16×16 multi-colour face from a fixed VGA palette, rendered as SVG rect runs at 32px (picker) or 96px (portrait).

## Do's and Don'ts

**Do**
- Use bevel direction to communicate state: raised = clickable, sunken = editable or selected well.
- Snap every border, icon and spacing value to the 2px/4px grid.
- Keep the game catalog the visual center; chrome is silver and quiet.
- Pair every status color with text or an icon.
- Test at 360px, 768px, 1366px and 1440px, in Classic and Midnight, with CRT off and on.
- Respect `prefers-reduced-motion`: no flicker, no stepped scale.

**Don't**
- No rounded corners, gradients, glass, backdrop blur or soft shadows on chrome.
- No Unicode glyphs or emoji as icons; use the 16×16 pixel set.
- No decorative window controls that do nothing.
- No gray #808080 text on silver; use #404040 or darker.
- No text below 12px.
- No hover-only affordances; every action works with keyboard and touch.
- No horizontal page scrolling at any breakpoint.
