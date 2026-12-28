import { describe, expect, it } from "vitest";

import { explainMove, TERMS } from "@pf/explain.js";

const explain = (fen, pv, cp = 0, more = {}) =>
  explainMove({ fen, pv: pv.split(" "), cp, ...more })?.text ?? null;

describe("explainMove", () => {
  it.each([
    [
      "a fork",
      "r3k3/8/8/1N6/8/8/8/4K3 w - - 0 1",
      "b5c7 e8d7 c7a8",
      300,
      "forks their king and rook",
    ],
    [
      "a free piece",
      "4k3/8/8/3n4/8/8/8/3RK3 w - - 0 1",
      "d1d5 e8e7",
      500,
      "wins a knight",
    ],
    [
      "more than it costs",
      "4k3/8/4p3/3r4/2B5/8/8/4K3 w - - 0 1",
      "c4d5 e6d5",
      -100,
      "wins a rook for a bishop",
    ],
    [
      "a pin",
      "4k3/8/2n5/8/8/8/4B3/4K3 w - - 0 1",
      "e2b5 e8d7",
      0,
      "pins their knight to the king",
    ],
    [
      "a skewer",
      "q3k3/8/8/8/8/8/8/4K2R w - - 0 1",
      "h1h8 e8e7 h8a8",
      500,
      "skewers their king and queen",
    ],
    [
      "checkmate",
      "6k1/5ppp/8/8/8/8/8/R3K3 w - - 0 1",
      "a1a8",
      0,
      "is checkmate",
    ],
    [
      "a threat of mate",
      "6k1/5ppp/8/8/8/8/8/1R2K3 w - - 0 1",
      "b1a1 g8f8",
      0,
      null,
    ],
    [
      "a rescue",
      "4k3/8/8/2p5/3N4/8/8/4K3 w - - 0 1",
      "d4f3 e8e7",
      200,
      "moves your knight out of danger",
    ],
    [
      "development",
      "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
      "g1f3 d7d5",
      30,
      "develops a knight",
    ],
  ])("%s", (_name, fen, pv, cp, expected) => {
    expect(explain(fen, pv, cp)).toBe(expected);
  });

  it("speaks of the learner's pieces when the opponent moves", () => {
    const fen = "r3k3/8/8/1N6/8/8/8/4K3 w - - 0 1";
    expect(explain(fen, "b5c7 e8d7 c7a8", 300, { isLearner: false })).toBe(
      "forks your king and rook",
    );
    // Good for them, but not what went wrong for the learner.
    const start = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
    expect(explain(start, "g1f3", 30, { isLearner: false })).toBeNull();
  });

  it("names a forced mate", () => {
    const fen = "6k1/5ppp/8/8/8/8/8/R3K3 w - - 0 1";
    expect(explain(fen, "a1a7", 9990, { mate: 3 })).toBe(
      "forces checkmate in 3",
    );
  });

  describe("makes no claim about", () => {
    it("a fork by a piece that can be taken", () => {
      const fen = "r2qk3/8/8/1N6/8/8/8/4K3 w - - 0 1";
      expect(explain(fen, "b5c7 d8c7", -900)).toBeNull();
    });

    it("material the engine's score doesn't back up", () => {
      const fen = "4k3/8/8/3p4/8/8/8/3RK3 w - - 0 1";
      expect(explain(fen, "d1d5 e8e7", 500)).toBe("wins a pawn");
      expect(explain(fen, "d1d5 e8e7", -400)).toBeNull();
    });

    it("an even trade, or a capture that is about to be undone", () => {
      const fen = "4k3/8/4p3/3n4/2B5/8/8/4K3 w - - 0 1";
      expect(explain(fen, "c4d5 e6d5", -200)).toBe(
        "trades your bishop for their knight",
      );
      expect(explain(fen, "c4d5", 200)).toBeNull();
    });

    it("winning what is only being taken back", () => {
      const fen = "4k3/8/4p3/3B4/8/8/8/4K3 b - - 0 1";
      const previous = { to: "d5", captured: "n" };
      expect(explain(fen, "e6d5", 0, { previous })).toBe(
        "takes back the bishop",
      );
      expect(
        explain(fen, "e6d5", 0, { previous, isLearner: false }),
      ).toBeNull();
    });
  });

  it("never speaks of saving a king that is in check", () => {
    const fen = "4k3/8/8/8/8/8/6r1/6K1 w - - 0 1";
    expect(explain(fen, "g1h1 g2d2", -500)).toBeNull();
  });

  it("still counts material when the game is long decided", () => {
    // Engine scores level off, so +15 can go with a 28-pawn lead.
    const fen = "4k3/8/8/3q4/8/8/8/QRRRK3 w - - 0 1";
    expect(explain(fen, "d1d5 e8e7", 1500)).toBe("wins the queen");
  });

  it("can define every term it uses", () => {
    const fen = "r3k3/8/8/1N6/8/8/8/4K3 w - - 0 1";
    const { term } = explainMove({ fen, pv: ["b5c7"], cp: 300 });
    expect(TERMS[term]).toBeTruthy();
  });
});
