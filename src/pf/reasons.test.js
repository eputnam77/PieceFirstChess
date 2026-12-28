import { describe, expect, it } from "vitest";

import { explainMove, TERMS } from "@pf/explain.js";

const explain = (fen, pv, cp = 0) =>
  explainMove({ fen, pv: pv.split(" "), cp })?.text ?? null;

describe("what a quiet move is for", () => {
  it.each([
    [
      "a rook on an open file",
      "r2q1rk1/pp3ppp/2n2n2/3p4/3P4/2N2N2/PP3PPP/R2Q1RK1 w - - 0 1",
      "a1c1 a8c8",
      "puts your rook on an open file",
    ],
    [
      "a passed pawn",
      "4k3/8/8/2P5/8/8/8/4K3 w - - 0 1",
      "c5c6 e8d8",
      "pushes your passed pawn",
    ],
    [
      "a king in the endgame",
      "6k1/5ppp/8/8/8/8/5PPP/6K1 w - - 0 1",
      "g1f1 g8f8",
      "brings your king toward the center",
    ],
    [
      "an escape square",
      "r5k1/pp3ppp/8/8/8/8/PP3PPP/R5K1 w - - 0 1",
      "g2g3 g7g6",
      "gives your king an escape square",
    ],
    [
      "opening a path",
      "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
      "e2e3 e7e5",
      "opens a path for your bishop",
    ],
    [
      "a pawn beside the center",
      "rnbqkbnr/ppp1pppp/8/3p4/3P4/8/PPP1PPPP/RNBQKBNR w KQkq - 0 2",
      "c2c3 g8f6",
      "helps control d4",
    ],
    [
      "a pawn trade",
      "rnbqkbnr/ppp2ppp/4p3/3p4/2PP4/8/PP2PPPP/RNBQKBNR w KQkq - 0 3",
      "c4d5 e6d5",
      "trades pawns",
    ],
    [
      "protecting a pawn",
      "r5k1/5ppp/8/4p3/8/2B5/5PPP/6K1 b - - 0 1",
      "f7f6 c3b4",
      "protects your pawn on e5",
    ],
  ])("%s", (_name, fen, pv, expected) => {
    expect(explain(fen, pv)).toBe(expected);
  });

  it.each([
    [
      "a knight that wandered back",
      "4k3/8/8/8/8/8/PP6/4N1K1 w - - 0 1",
      "e1c2",
    ],
    ["a capture in the center", "4k3/8/8/4p3/3P4/8/8/4K3 w - - 0 1", "d4e5"],
  ])("doesn't call it development or space: %s", (_name, fen, uci) => {
    expect(explain(fen, uci) ?? "").not.toMatch(/develops|space/);
  });

  it.each([
    [
      "doubling rooks",
      "3r2k1/5ppp/8/3p4/8/3R3P/5PP1/R5K1 w - - 0 1",
      "a1d1 g8f8",
      /attacks|doubles your rooks on the d-file/,
    ],
    [
      "blocking a check",
      "4r1k1/5ppp/8/8/8/8/3B1PPP/4K2R w - - 0 1",
      "d2e3 g8f8",
      /blocks the check/,
    ],
    [
      "taking the checking piece",
      "6k1/5ppp/8/8/8/2N5/PP3PPP/1Kb1b3 w - - 0 1",
      "b1c1",
      /./,
    ],
  ])("%s", (_name, fen, pv, expected) => {
    expect(explain(fen, pv)).toMatch(expected);
  });

  it("calls a trade a trade only when it is taken back", () => {
    const fen = "3rr1k1/5pp1/7p/8/8/7P/5PP1/3RR1K1 w - - 0 1";
    expect(explain(fen, "d1d8 e8d8")).toBe("trades rooks");
    expect(explain(fen, "e1e8 d8e8")).toBe("trades rooks");
    expect(explain(fen, "d1d8 g8f8") ?? "").not.toContain("trades");
  });

  it("doesn't praise a rook for changing files where one is already open", () => {
    const fen = "4r1k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1";
    expect(explain(fen, "d1c1") ?? "").not.toContain("open file");
  });

  it("says nothing good about a pawn that can simply be taken", () => {
    const fen = "4k3/8/8/2p5/8/8/3P4/4K3 w - - 0 1";
    expect(explain(fen, "d2d4 c5d4")).toBeNull();
  });

  it("explains the words it introduces", () => {
    for (const [fen, uci] of [
      ["4k3/8/8/2P5/8/8/8/4K3 w - - 0 1", "c5c6"],
      ["r2q1rk1/pp3ppp/2n2n2/3p4/3P4/2N2N2/PP3PPP/R2Q1RK1 w - - 0 1", "a1c1"],
    ]) {
      expect(TERMS[explainMove({ fen, pv: [uci], cp: 0 }).term]).toBeTruthy();
    }
  });
});
