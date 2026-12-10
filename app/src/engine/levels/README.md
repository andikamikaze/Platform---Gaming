# Level system

Every game ships **100 handcrafted levels** (`LEVELS[100]`) plus a **deterministic generator** for level 101+.

## Envelope

```ts
interface LevelEnvelope<TData> {
  id: string;        // stable, e.g. "water-sort-001"
  index: number;     // 1-based
  difficulty?: number; // 1-10
  data: TData;       // game-specific payload
}
```

## Campaign

```ts
interface LevelCampaign<TData> {
  gameId: string;
  levels: readonly LevelEnvelope<TData>[]; // exactly 100
  generate(index: number): LevelEnvelope<TData>; // 101+
}
```

`validateCampaign(campaign, validator)` checks:

- exactly 100 static levels, indexes 1-100, unique ids;
- generator determinism: `generate(n)` returns the same level twice;
- generated ids do not collide with static ids;
- game validator problems;
- solvability when `isSolvable` is provided;
- exactly one solution for static levels when `countSolutions` is provided.

## Rules for authors and migration agents

1. Never use `Math.random()` in level data or generators. Use a seeded RNG.
2. Level 1-100 must be static data; 101+ must be generated.
3. Every puzzle game must provide a solver; provide a solution counter when uniqueness is checkable.
4. Keep `logic.ts` free of Phaser so levels can be validated headlessly.
5. Add levels to the game's `levels.ts`; do not create a new file per level.
6. Progress uses the `gamespace.v2.*` namespace; legacy keys are ignored.

## Puzzle category

Shared shape (`PuzzleLevelData`):

```ts
{
  board?: { rows: number; cols: number; cells: string[] };
  objective: { type: "clear" | "solve" | "sort" | "target-score" | "merge"; target?: number };
  limits?: { moves?: number; timeSeconds?: number };
}
```

`createPuzzleValidator({ solve, countSolutions })` adds game-specific hooks on top of the shared structural checks.
