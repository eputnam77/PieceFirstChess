import { describe, expect, it } from "vitest";

import { recordTurn } from "@pf/turn-record.js";

// 1.e4 e5 2.Qh5 Nc6: 3.Qxe5+ loses the queen to the knight.
const FEN = "r1bqkbnr/pppp1ppp/2n5/4p2Q/4P3/8/PPPP1PPP/RNB1KBNR w KQkq - 2 3";
const BLUNDER = {
  uci: "h5e5",
  san: "Qxe5+",
  ending: null,
  isOnlyMove: false,
  cp: -900,
  mate: null,
  cpLoss: 900,
  verdict: "Blunder",
  isBest: false,
  changesNothing: false,
  bestUci: "g1f3",
  bestSan: "Nf3",
  bestIdea: { text: "develops your knight" },
  replyUci: "c6e5",
  replySan: "Nxe5",
  replyIdea: { text: "wins your queen for a pawn" },
  replyLines: [],
};
const BETTER = {
  ...BLUNDER,
  uci: "g1f3",
  san: "Nf3",
  cp: 0,
  cpLoss: 0,
  verdict: "Brilliant",
  isBest: true,
  replyUci: "g8f6",
  replySan: "Nf6",
  replyIdea: null,
};
const turn = {
  fen: FEN,
  attempts: [BLUNDER, BETTER],
  answers: [
    { step: "PF2", kind: "loose", result: "right", answer: {} },
    { step: "PF7", kind: "reply", result: "pending", answer: { none: true } },
  ],
  expectation: null,
  starters: null,
};
const about = { gameId: "g", ply: 4, at: 1 };

describe("recordTurn", () => {
  it("keeps the first choice, the final move and what was missed", () => {
    const row = recordTurn(turn, about);
    expect(row).toMatchObject({
      id: "g|4",
      tries: 2,
      missedStep: "PF7",
      first: { san: "Qxe5+", cpLoss: 900 },
      final: { san: "Nf3" },
      askedWhere: false,
    });
    expect(row.text).toContain("Good second look");
    // The browser has to be able to store it.
    expect(structuredClone(row)).toEqual(row);
  });

  it("judges a prediction only if it was about the move played", () => {
    const question = { fen: FEN, move: { uci: "h5e5" } };
    const expectation = { question, answer: { none: true } };
    const resultOf = (changes) =>
      recordTurn({ ...turn, expectation, ...changes }, about).answers[1].result;
    expect(resultOf({})).toBeNull();
    expect(resultOf({ attempts: [BLUNDER] })).toBe("wrong");
  });

  it("finds nothing missed in a sound move", () => {
    const row = recordTurn({ ...turn, attempts: [BETTER] }, about);
    expect(row.missedStep).toBeNull();
  });
});
