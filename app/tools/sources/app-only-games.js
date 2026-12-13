/**
 * Games that only exist in the rewrite: there is no legacy module in
 * JS/games-manifest.js. build-games-data.mjs appends this list to the
 * generated catalog so the app, audit page and dashboard see them.
 */
export const APP_ONLY_GAMES = [
  {
    id: "word-finder",
    name: "Word Finder",
    category: "words",
    catLabel: "Word",
    description:
      "Swipe letters on the wheel to fill the crossword. 100 handcrafted levels, then endless 101+.",
    kind: "esm",
    bestKey: null,
    module: "app-only",
  },
];
