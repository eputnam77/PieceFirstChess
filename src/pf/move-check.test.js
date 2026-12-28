import { Chess } from "chess.js";
import { describe, expect, it } from "vitest";

import { endingAfter, priceMove } from "@pf/move-check.js";
import { MATE_SCORE_CP } from "@pf/verdict.js";

const START = new Chess().fen();
const line = (pv, scoreCp, mateIn = null) => ({
  pvIdx: 1,
  depth: 12,
  scoreCp: mateIn === null ? scoreCp : null,
  isMate: mateIn !== null,
  mateIn,
  pv,
});
const E4 = { uci: "e2e4", san: "e4" };
const F3 = { uci: "f2f3", san: "f3" };

describe("priceMove", () => {
  it("reads a listed move straight from its line", () => {
    const check = priceMove({
      fen: START,
      move: E4,
      lines: [line(["d2d4", "d7d5"], 40), line(["e2e4", "e7e5"], 30)],
    });
    expect(check).toMatchObject({
      cp: 30,
      cpLoss: 10,
      isBest: false,
      bestSan: "d4",
      replySan: "e5",
    });
  });

  it("flips the score of a move that needed its own search", () => {
    const check = priceMove({
      fen: START,
      move: F3,
      lines: [line(["e2e4"], 40)],
      after: { lines: [line(["e7e5"], 200)] },
    });
    expect(check).toMatchObject({ cp: -200, cpLoss: 240, verdict: "Mistake" });
    expect(check.replySan).toBe("e5");
  });

  it("counts mate against the learner as negative", () => {
    const check = priceMove({
      fen: START,
      move: F3,
      lines: [line(["e2e4"], 40)],
      after: { lines: [line(["e7e5"], null, 3)] },
    });
    expect(check.mate).toBe(-3);
    expect(check.verdict).toBe("Blunder");
  });

  it("admits when it can't price a move", () => {
    const check = priceMove({ fen: START, move: E4, lines: [] });
    expect(check.cpLoss).toBeNull();
    expect(check.cp).toBeNull();
  });

  it("never faults checkmate", () => {
    const game = new Chess();
    for (const san of ["f3", "e5", "g4"]) game.move(san);
    const check = priceMove({
      fen: game.fen(),
      move: { uci: "d8h4", san: "Qh4#" },
      lines: [line(["d8h4"], null, 1)],
      ending: "checkmate",
    });
    expect(check).toMatchObject({ cp: MATE_SCORE_CP, cpLoss: 0, isBest: true });
  });

  it("prices a draw as zero, whatever the engine line said", () => {
    const check = priceMove({
      fen: START,
      move: E4,
      lines: [line(["d2d4"], 500), line(["e2e4"], 450)],
      ending: "draw",
    });
    expect(check).toMatchObject({ cp: 0, cpLoss: 500 });
  });
});

describe("endingAfter", () => {
  it("sees a threefold repetition, which a FEN alone would hide", () => {
    const game = new Chess();
    const shuffle = ["Nf3", "Nf6", "Ng1", "Ng8"];
    for (const san of [...shuffle, ...shuffle].slice(0, 7)) game.move(san);
    expect(endingAfter(game.pgn(), "Ng8")).toBe("draw");
    expect(endingAfter(game.pgn(), "e5")).toBeNull();
  });
});
