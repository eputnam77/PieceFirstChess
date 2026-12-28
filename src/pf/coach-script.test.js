import { Chess } from "chess.js";
import { describe, expect, it } from "vitest";

import { resultText, spokenLines, toSpeech } from "@pf/coach-script.js";

describe("toSpeech", () => {
  it.each([
    ["You want Nf3. Why?", "You want knight to F3. Why?"],
    ["Nxf3+", "knight takes F3, check"],
    [
      "Nxc3+ forces checkmate in 3.",
      "knight takes C3, check, forces checkmate in 3.",
    ],
    ["dxc6 wins a pawn.", "pawn takes C6 wins a pawn."],
    ["e4 was stronger: it helps.", "E4 was stronger: it helps."],
    [
      "Rad1, or R1e2, or Qh4xe1?",
      "rook from the A-file to D1, or rook from rank 1 to E2, or queen from H4 takes E1?",
    ],
    ["exd8=Q#", "pawn takes D8, promoting to a queen, checkmate"],
    [
      "O-O was stronger. O-O-O+ too.",
      "kingside castling was stronger. queenside castling, check, too.",
    ],
    ["Look again at your knight on f6.", "Look again at your knight on F6."],
    ["A bishop on a5 beats a pawn.", "A bishop on A5 beats a pawn."],
  ])("reads %s", (text, spoken) => {
    expect(toSpeech(text)).toBe(spoken);
  });

  it("leaves ordinary words alone", () => {
    const text = "Good second look. You said: “trade 2 knights”.";
    expect(toSpeech(text)).toBe(text);
  });
});

describe("spokenLines", () => {
  const turn = { stage: "choosing", feedback: null, response: null };
  const shown = {
    turn,
    question: null,
    starters: null,
    promotion: null,
    theirMove: null,
    result: null,
  };
  const texts = (changes) =>
    spokenLines({ ...shown, ...changes }).map((l) => l.text);

  it("goes in the order things happened", () => {
    expect(
      texts({
        turn: {
          ...turn,
          feedback: { san: "e4", text: "Good move.", term: null },
        },
        theirMove: { san: "Nf6", ply: 2 },
        question: { text: "What does it attack?" },
      }),
    ).toEqual(["Good move.", "They played Nf6.", "What does it attack?"]);
  });

  it("never says what the engine found", () => {
    const check = { bestSan: "Qh7#", replySan: "Nf3", bestIdea: "wins" };
    const stage = "checking";
    expect(texts({ turn: { ...turn, stage, check } })).toEqual([]);
    const proposal = { san: "e4" };
    expect(
      texts({ turn: { ...turn, stage: "proposed", proposal, check } }),
    ).toEqual(["You want e4. Why?"]);
  });

  it("tells two of the opponent's moves apart", () => {
    const keyAt = (ply) =>
      spokenLines({ ...shown, theirMove: { san: "Kg8", ply } })[0].key;
    expect(keyAt(40)).not.toBe(keyAt(42));
  });
});

describe("resultText", () => {
  it("says who won", () => {
    const game = new Chess();
    expect(resultText(game, "white")).toBeNull();
    for (const san of ["f3", "e5", "g4", "Qh4"]) game.move(san);
    expect(resultText(game, "white")).toContain("They won");
    expect(resultText(game, "black")).toContain("You won");
    expect(
      resultText(new Chess("7k/5Q2/8/8/8/8/8/K7 b - - 0 1"), "white"),
    ).toContain("draw");
  });
});
