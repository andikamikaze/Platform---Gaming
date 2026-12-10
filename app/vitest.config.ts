import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // Solver-heavy game tests (chess, parking-jam, screw-out, tangram) can
    // exceed the 5s default when the whole suite runs in parallel.
    testTimeout: 30_000,
    hookTimeout: 30_000,
  },
});
