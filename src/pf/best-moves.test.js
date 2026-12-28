import { Chess } from "chess.js";
import { describe, expect, it } from "vitest";

import { bestMovesFor, movesToConfirm } from "@pf/best-moves.js";
import { shouldChallenge } from "@pf/challenge.js";
import { priceMove } from "@pf/move-check.js";

const FEN = new Chess().fen();
const line = (uci, scoreCp) => ({ pv: [uci], scoreCp, isMate: false });
const LINES = [line("e2e4", 40), line("g1f3", 20), line("f2f3", -60)];
const show = (confirmed, lines = LINES) =>
  bestMovesFor({ fen: FEN, lines, confirmed });

describe("best moves", () => {
  it("looks again only at moves close to the best", () => {
    expect(movesToConfirm(LINES)).toEqual(["e2e4", "g1f3"]);
    expect(movesToConfirm([])).toEqual([]);
  });

  it("shows each with a label and a reason", () => {
    expect(show([line("e2e4", 35), line("g1f3", 30)])).toMatchObject([
      { san: "e4", isBest: true, why: "takes space in the center" },
      { san: "Nf3", isBest: false, why: "develops a knight" },
    ]);
  });

  it("drops a move the deeper search doesn't like, even the first", () => {
    expect(show([line("e2e4", 35), line("g1f3", -40)])).toHaveLength(1);
    const other = show([line("g1f3", 30), line("e2e4", -40)]);
    expect(other).toMatchObject([{ san: "Nf3", isBest: false }]);
  });

  it("keeps calling the move it will be graded as best the best", () => {
    const shown = show([line("g1f3", 45), line("e2e4", 35)]);
    expect(shown.map(({ san, isBest }) => [san, isBest])).toEqual([
      ["e4", true],
      ["Nf3", false],
    ]);
  });

  it("shows nothing when nothing could be confirmed", () => {
    expect(show([])).toEqual([]);
  });

  it("never shows a move that would be challenged", () => {
    for (const move of show([line("e2e4", 35), line("g1f3", 30)])) {
      const check = priceMove({ fen: FEN, move, lines: LINES });
      expect(shouldChallenge(check)).toBe(false);
      expect(check.isBest).toBe(move.isBest);
    }
  });
});
