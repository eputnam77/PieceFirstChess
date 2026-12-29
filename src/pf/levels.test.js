import { describe, expect, it } from "vitest";

import { labelOf, LEVELS, levelFor, pickLoosely } from "@pf/levels.js";

describe("levels", () => {
  it("run from weakest to strongest, each with something to tell the learner", () => {
    for (const levels of Object.values(LEVELS)) {
      const ratings = levels.map(({ rating }) => rating);
      expect(ratings).toEqual([...ratings].sort((a, b) => a - b));
      expect(levels.every(({ blurb }) => blurb.length > 0)).toBe(true);
    }
    expect(labelOf(levelFor("engine", 900))).toBe("~900");
  });

  it("reads older saves, and keeps the strength when the opponent changes", () => {
    expect(levelFor("engine", "easy").rating).toBe(1700);
    expect(labelOf(levelFor("engine", "hard"))).toBe("Max");
    expect(levelFor("ai", "easy").depth).toBe(0);
    expect(levelFor("ai", 2000)).toBe(LEVELS.ai.at(-1));
    for (const broken of [undefined, null, "", "x", -5]) {
      expect(levelFor("engine", broken).rating).toBe(900);
    }
  });
});

describe("pickLoosely", () => {
  const moves = [
    { uci: "a2a3", scoreCp: 0, mateIn: null },
    { uci: "e2e4", scoreCp: 100, mateIn: null },
    { uci: "h2h4", scoreCp: null, mateIn: -2 },
  ];

  it("prefers better moves, more so with a smaller spread", () => {
    const rate = (spread) =>
      Array.from({ length: 100 }, (_, i) =>
        pickLoosely(moves, spread, () => i / 100),
      ).filter((uci) => uci === "e2e4").length;
    expect(rate(20)).toBeGreaterThan(95);
    expect(rate(100)).toBeGreaterThan(60);
    expect(rate(100)).toBeLessThan(85);
  });

  it("returns null when there is no move", () => {
    expect(pickLoosely([], 100)).toBeNull();
  });
});
