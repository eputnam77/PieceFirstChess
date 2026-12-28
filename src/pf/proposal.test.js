import { describe, expect, it } from "vitest";

import {
  REASON_CHIPS,
  describePrediction,
  isReasonStep,
  parseCandidate,
  uciToSan,
} from "@pf/proposal.js";

/** Italian Game, after 3...Nf6 — Bxf7+ and Ng5 are both real tries here. */
const ITALIAN =
  "r1bqkb1r/pppp1ppp/2n2n2/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4";

const line = (overrides = {}) => ({
  pvIdx: 1,
  depth: 14,
  scoreCp: 0,
  isMate: false,
  mateIn: null,
  pv: ["e1g1"],
  ...overrides,
});

describe("parseCandidate", () => {
  it("accepts SAN as a learner would type it", () => {
    expect(parseCandidate(ITALIAN, "Ng5")).toEqual({ uci: "f3g5", san: "Ng5" });
    expect(parseCandidate(ITALIAN, "O-O")).toEqual({ uci: "e1g1", san: "O-O" });
    expect(parseCandidate(ITALIAN, "  d3  ")).toEqual({
      uci: "d2d3",
      san: "d3",
    });
  });

  it("accepts raw UCI too, because a learner mid-game types whichever is faster", () => {
    expect(parseCandidate(ITALIAN, "f3g5")).toEqual({
      uci: "f3g5",
      san: "Ng5",
    });
    expect(parseCandidate(ITALIAN, "C4F7")).toEqual({
      uci: "c4f7",
      san: "Bxf7+",
    });
  });

  it("reads a bare pawn push as the move, not as a square name", () => {
    // "b4" is legal SAN here; treating it as a UCI fragment would lose it.
    expect(parseCandidate(ITALIAN, "b4")?.san).toBe("b4");
  });

  it("rejects an illegal or unparseable move", () => {
    expect(parseCandidate(ITALIAN, "Qh8")).toBeNull();
    expect(parseCandidate(ITALIAN, "e9e9")).toBeNull();
    expect(parseCandidate(ITALIAN, "banana")).toBeNull();
    expect(parseCandidate(ITALIAN, "")).toBeNull();
    expect(parseCandidate("", "Ng5")).toBeNull();
  });

  it("never mutates the position it is given", () => {
    parseCandidate(ITALIAN, "Ng5");
    // The FEN is a string, so the only way to check is that a second parse of
    // the same move still succeeds from the same starting position.
    expect(parseCandidate(ITALIAN, "Ng5")?.san).toBe("Ng5");
  });
});

describe("uciToSan", () => {
  it("names a legal move and refuses an illegal one", () => {
    expect(uciToSan(ITALIAN, "c4f7")).toBe("Bxf7+");
    expect(uciToSan(ITALIAN, "a1a8")).toBeNull();
    expect(uciToSan(ITALIAN, null)).toBeNull();
  });
});

describe("describePrediction", () => {
  const lines = [
    line({ pvIdx: 1, scoreCp: 60, pv: ["d2d3", "d7d6"] }),
    line({ pvIdx: 2, scoreCp: 20, pv: ["e1g1"] }),
    line({ pvIdx: 3, scoreCp: -110, pv: ["f3g5"] }),
  ];

  it("reads rank and loss straight off the search when the move is in it", () => {
    const prediction = describePrediction({
      fen: ITALIAN,
      playedUci: "f3g5",
      lines,
    });
    expect(prediction).toMatchObject({
      playedSan: "Ng5",
      bestSan: "d3",
      inSpread: true,
      rank: 3,
      of: 3,
      cpLoss: 170,
      verdict: "Mistake",
      matchedBest: false,
    });
  });

  it("recognizes the learner finding the engine's own move", () => {
    const prediction = describePrediction({
      fen: ITALIAN,
      playedUci: "d2d3",
      lines,
    });
    expect(prediction.matchedBest).toBe(true);
    expect(prediction.cpLoss).toBe(0);
    expect(prediction.rank).toBe(1);
  });

  it("reports an honest null loss for a move outside the returned lines", () => {
    // The common case for a real mistake: the engine gave three lines and the
    // learner played a fourth move. Guessing a loss here would be a lie.
    const prediction = describePrediction({
      fen: ITALIAN,
      playedUci: "h2h4",
      lines,
    });
    expect(prediction.inSpread).toBe(false);
    expect(prediction.rank).toBeNull();
    expect(prediction.cpLoss).toBeNull();
    expect(prediction.verdict).toBe("Good"); // the no-answer default
  });

  it("prices an outside move once a second evaluation is supplied", () => {
    const prediction = describePrediction({
      fen: ITALIAN,
      playedUci: "h2h4",
      lines,
      afterCp: -260,
    });
    expect(prediction.cpLoss).toBe(320);
    expect(prediction.verdict).toBe("Blunder");
  });

  it("survives a search that returned nothing", () => {
    const prediction = describePrediction({
      fen: ITALIAN,
      playedUci: "d2d3",
      lines: [],
    });
    expect(prediction.bestSan).toBeNull();
    expect(prediction.cpLoss).toBeNull();
    expect(prediction.matchedBest).toBe(false);
  });
});

describe("REASON_CHIPS", () => {
  it("covers the protocol steps a single position can actually answer for", () => {
    expect(REASON_CHIPS.map((chip) => chip.step)).toEqual([
      "PF2",
      "PF3",
      "PF4",
      "PF5",
      "PF6",
      "PF7",
    ]);
    expect(isReasonStep("PF3")).toBe(true);
    expect(isReasonStep("PF9")).toBe(false);
  });
});
