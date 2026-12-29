import { describe, expect, it } from "vitest";

import { winHistory } from "@pf/win-history.js";

const history = ["e4", "e5", "Qh5", "Nc6", "Qxe5+", "Nxe5"].map((san) => ({
  san,
}));
const row = (ply, san, final, gameId = "a") => ({
  gameId,
  ply,
  final: { san, cp: 0, mate: null, verdict: "Good", ...final },
});

describe("winHistory", () => {
  it("follows this game's moves in order, and marks real mistakes", () => {
    const points = winHistory(
      [
        row(4, "Qxe5+", { cp: -800, verdict: "Blunder" }),
        row(0, "e4", { cp: 30 }),
        row(2, "Qh5", { verdict: "Mistake", changesNothing: true }),
        row(0, "d4", {}),
        row(0, "e4", {}, "another game"),
      ],
      "a",
      history,
    );
    expect(points.map(({ index }) => index)).toEqual([0, 2, 4]);
    expect(points.map(({ isMistake }) => isMistake)).toEqual([
      false,
      false,
      true,
    ]);
    expect(points[0].win).toBeGreaterThan(0.5);
    expect(points[2].win).toBeLessThan(0.1);
  });

  it("ends on the result, and leaves out moves that couldn't be read", () => {
    const rows = [row(0, "e4", { cp: null }), row(2, "Qh5", {})];
    expect(winHistory(rows, "a", history, 0)).toEqual([
      { index: 2, win: 0.5, isMistake: false },
      { index: 5, win: 0, isMistake: false },
    ]);
    expect(winHistory([], "a", [], null)).toEqual([]);
  });
});
