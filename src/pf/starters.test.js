import { Chess } from "chess.js";
import { describe, expect, it } from "vitest";

import { startersFor } from "@pf/starters.js";

const START = new Chess().fen();
const line = (uci, scoreCp) => ({ pv: [uci], scoreCp, isMate: false });
const squares = (fen, lines) =>
  startersFor(fen, lines).map(({ square }) => square);

describe("startersFor", () => {
  it("includes the best move's piece, in board order rather than by rank", () => {
    const lines = [line("g1f3", 40), line("e2e4", 35), line("b1c3", 20)];
    expect(squares(START, lines)).toEqual(["b1", "e2", "g1"]);
    expect(squares(START, lines.toReversed())).toEqual(["b1", "e2", "g1"]);
  });

  it("fills up when the engine only likes one piece", () => {
    const lines = [line("g1f3", 40), line("g1h3", 30), line("a2a3", -300)];
    const found = squares(START, lines);
    expect(found).toHaveLength(3);
    expect(found).toContain("g1");
    expect(found).not.toContain("a2");
  });

  it("names no moves, and gives every piece a fact", () => {
    const fen = "r3k3/8/8/1N6/8/8/P7/4K2R w K - 0 1";
    const starters = startersFor(fen, [line("b5c7", 300)]);
    expect(starters).toContainEqual({
      square: "b5",
      name: "Knight on b5",
      fact: "can give check",
    });
    for (const { fact } of starters) {
      expect(fact).toMatch(/^(can|could|is) /);
      expect(fact).not.toMatch(/[a-h][1-8]/);
    }
  });

  it("works without the engine", () => {
    expect(startersFor(START)).toHaveLength(3);
  });

  it("points at one piece only when nothing else can move", () => {
    // In check from the rook, with only the king able to answer.
    expect(squares("4k3/8/8/8/8/8/P7/r3K3 w - - 0 1", [])).toEqual(["e1"]);
  });
});
