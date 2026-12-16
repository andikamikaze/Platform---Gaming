# Word Finder

Swipe letters on a wheel to build words; target words fill a crossword above the
wheel. 100 handcrafted levels ship in `levels.ts`, 101+ come from the
deterministic generator in `logic.ts`.

## Files

| File | Role |
|---|---|
| `logic.ts` | Headless rules: wheel matching, grid runs, validation, solver, endless generator |
| `levels.ts` | `LEVELS` (100 static levels), the `LevelCampaign`, `levelConfig()` |
| `session.ts` | Selection, submissions, coins, hints, rewards, progress + settings persistence |
| `scene.ts` | Phaser view: crossword, preview pill, letter wheel, swipe trail, effects |
| `index.ts` | `wordFinderGame` definition, HUD/pad meta and shell dialogs |
| `words.ts` | Dictionary loader and the anagram index used by the wheel rules |
| `dictionary.txt` | Vendored English word list, one word per line, most common first |

## Level data

```ts
interface WordFinderLevelData {
  letters: string; // 3-7 lowercase wheel letters, wheel order, duplicates allowed
  grid: string[];  // crossword rows: A-Z letters or "#" blocks, tightly cropped
  words: string[]; // target words, uppercase, longest first
}
```

Every level is checked by `validateWordFinderLevel()`:

- the wheel is 3-7 lowercase letters;
- the grid is rectangular, at most 11x11, tightly cropped and single connected;
- every target is 3+ letters, unique, in the dictionary and buildable from the
  wheel without reusing a wheel letter;
- every maximal run of two or more cells is exactly one target word, each target
  appears exactly once, and every letter cell belongs to a target (so crossings
  share the same letter).

`solveGrid()` can refill the grid shape with other dictionary words; it is used
by the tests to prove the shape is solvable.

## Dictionary

`dictionary.txt` was built once from public word lists
([dolph/dictionary](https://github.com/dolph/dictionary) "popular" cross-checked
against "enable1"), then filtered:

- lowercase `a-z` only, length 3-10;
- proper nouns removed (case-sensitive book-corpus check plus a manual list);
- offensive words removed;
- ordered by English frequency (most common first) from the en_50k subtitle
  list, so the generator can prefer common words and the UI can rank targets.

`words.ts` exposes `DICTIONARY`, `isDictionaryWord()`, `wordRank()` and
`wordsFromLetters()`. The last one uses an anagram index: a word is buildable
from a wheel when its sorted letters are a sub-multiset of the wheel letters.

## Level data

The 100 campaign levels are the frozen JSON block between
`WORD_FINDER_LEVELS_BEGIN` and `WORD_FINDER_LEVELS_END` in `levels.ts`
(levels are connected crossing grids where every target is buildable from
its wheel; 101+ comes from the deterministic generator in `logic.ts`). The
former generator script was retired together with the top-level `tools/`
folder — edit the block directly when a level must change, then re-run
`npx vitest run src/games/word-finder` to validate.

## Session and storage

Progress and settings live in `gamespace.v2.word-finder` (schema 2):

- wallet `coins` and `unlocked` level;
- one record per level: found targets, bonus words, hints, revealed cells,
  completion and the reward flags that stop replays from paying twice;
- `settings`: sound, vibration, reduced motion (dark mode is the app theme).

Rewards: level +10, bonus word +2, no hint +5, every bonus word +10. Hints cost
15 coins (one letter) or 40 coins (one word) and are refused when the wallet is
too small.

## Shared wiring

`src/data/games.generated.ts` contains the game as a frozen snapshot entry.
`src/games/registry.ts` still needs the lazy loader entry
(`"word-finder": () => import("./word-finder").then((module) => module.wordFinderGame)`)
before the app can route to it.
