import { Chess } from "chess.js";
import { describe, expect, it } from "vitest";

import {
  buildChallenge,
  buildFeedback,
  gradeExpectation,
  shouldChallenge,
} from "@pf/challenge.js";

const after = (...sans) => {
  const game = new Chess();
  for (const san of sans) game.move(san);
  return game.fen();
};

/** Qxe5+ here loses the queen to the knight on c6. */
const QUEEN_FEN = after("e4", "e5", "Qh5", "Nc6");
const QUEEN = {
  uci: "h5e5",
  san: "Qxe5+",
  ending: null,
  cp: -850,
  mate: null,
  cpLoss: 880,
  verdict: "Blunder",
  isBest: false,
  isOnlyMove: false,
  changesNothing: false,
  bestUci: "f1c4",
  bestSan: "Bc4",
  replyUci: "c6e5",
  replySan: "Nxe5",
};
const BISHOP = {
  ...QUEEN,
  uci: "f1c4",
  san: "Bc4",
  cp: 30,
  cpLoss: 0,
  verdict: "Brilliant",
  isBest: true,
  replyUci: "g7g6",
  replySan: "g6",
};

describe("shouldChallenge", () => {
  it.each([
    ["a blunder", {}, true],
    ["a mistake", { verdict: "Mistake" }, true],
    ["an inaccuracy", { verdict: "Inaccuracy" }, false],
    ["a move that changes nothing", { changesNothing: true }, false],
    ["a move it couldn't price", { cpLoss: null }, false],
  ])("%s: %s", (_name, fields, expected) => {
    expect(shouldChallenge({ ...QUEEN, ...fields })).toBe(expected);
  });
});

describe("buildChallenge", () => {
  const challenge = (attempt, check = QUEEN, fen = QUEEN_FEN) =>
    buildChallenge({ fen, check, attempt });

  it("asks first, without giving the problem away", () => {
    const { text, squares, step } = challenge(1);
    expect(step).toBe("PF7");
    expect(text).toBe("Before you play Qxe5+: what could their knight take?");
    expect(squares).toEqual([]);
  });

  it("then points at the pieces involved", () => {
    const { text, squares } = challenge(2);
    expect(text).toBe("Their knight on c6 can take your queen on e5.");
    expect(squares).toEqual(["c6", "e5"]);
  });

  it("warns about the king when the move allows mate", () => {
    const fen = after("f3", "e5");
    const check = {
      ...QUEEN,
      uci: "g2g4",
      san: "g4",
      mate: -1,
      bestUci: "e2e4",
      bestSan: "e4",
      replyUci: "d8h4",
      replySan: "Qh4#",
    };
    expect(challenge(1, check, fen).text).toContain("Look at your king");
    expect(challenge(2, check, fen).squares).toEqual(["d8"]);
  });

  it("explains a draw thrown away", () => {
    const check = { ...QUEEN, ending: "stalemate", replyUci: null };
    expect(challenge(2, check).text).toContain("stalemate");
  });

  it("never names the best move, whichever step was missed", () => {
    const cases = [
      [QUEEN_FEN, QUEEN],
      // A missed capture (PF3), and a quiet mistake (PF5).
      [
        after("e4", "d5"),
        {
          ...QUEEN,
          uci: "a2a3",
          san: "a3",
          bestUci: "e4d5",
          bestSan: "exd5",
          replyUci: "d5e4",
        },
      ],
      [
        after(),
        {
          ...QUEEN,
          uci: "f2f3",
          san: "f3",
          bestUci: "e2e4",
          bestSan: "e4",
          replyUci: "e7e5",
        },
      ],
    ];
    for (const [fen, check] of cases) {
      for (const attempt of [1, 2]) {
        const words = challenge(attempt, check, fen).text.split(/[\s.,:?]+/);
        expect(words).not.toContain(check.bestSan);
      }
    }
  });
});

describe("gradeExpectation", () => {
  const game = new Chess(QUEEN_FEN);
  game.move("Qxe5+");
  const question = { step: "PF7", kind: "reply", fen: game.fen() };
  const line = (uci, scoreCp) => ({ pv: [uci], scoreCp, isMate: false });
  const check = {
    ...QUEEN,
    replyLines: [line("c6e5", 850), line("g8e7", 0)],
  };
  const expected = (uci, san) => ({
    question,
    answer: { items: [{ uci, san }] },
  });

  it("credits seeing the reply", () => {
    expect(gradeExpectation(check, expected("c6e5", "Nxe5"))).toEqual({
      result: "right",
      text: "You saw Nxe5 coming.",
    });
  });

  it("names the reply that was missed", () => {
    expect(gradeExpectation(check, expected("g8e7", "Nge7"))).toEqual({
      result: "wrong",
      text: "You expected Nge7, but Nxe5 was their best reply.",
    });
  });

  it("judges 'nothing to worry about' by the move itself", () => {
    const none = { question, answer: { none: true } };
    expect(gradeExpectation(check, none).result).toBe("wrong");
    expect(gradeExpectation(BISHOP, none).result).toBe("right");
  });
});

describe("buildFeedback", () => {
  it("praises the best move", () => {
    expect(buildFeedback([BISHOP])).toEqual({
      san: "Bc4",
      said: null,
      tone: "good",
      grade: { key: "best", label: "Best" },
      points: ["Nothing was stronger."],
      better: null,
      text: "Best. Nothing was stronger.",
      term: null,
    });
  });

  it("explains a blunder that was played anyway", () => {
    expect(buildFeedback([QUEEN])).toMatchObject({
      tone: "bad",
      grade: { label: "Big mistake" },
      points: ["Allows Nxe5."],
      better: { name: "Bc4", why: null },
      text: "Big mistake. Allows Nxe5. Better: Bc4.",
    });
  });

  it("doesn't call a move strong when everything loses", () => {
    const check = {
      ...QUEEN,
      isBest: false,
      cpLoss: 10,
      cp: -900,
      mate: null,
      changesNothing: true,
    };
    const { tone, text } = buildFeedback([check]);
    expect(tone).toBe("neutral");
    expect(text).toContain("Nothing was much better");
  });

  it("tells apart two moves with the same name", () => {
    const check = { ...QUEEN, bestSan: "a4", replySan: "a4" };
    expect(buildFeedback([check]).text).toContain("play a4 yourself");
  });

  it("credits a second look and says what it avoided", () => {
    const { text, tone } = buildFeedback([QUEEN, BISHOP]);
    expect(tone).toBe("good");
    expect(text).toBe(
      "Best. Good second look. Nothing was stronger. Qxe5+ would have allowed Nxe5.",
    );
  });

  it("gives no credit for swapping one blunder for another", () => {
    const { text } = buildFeedback([QUEEN, { ...QUEEN, uci: "h5f7" }]);
    expect(text).not.toContain("Good second look");
  });

  it("says so when the move couldn't be checked", () => {
    expect(buildFeedback([{ ...QUEEN, cpLoss: null }]).text).toBe(
      "Not checked. I couldn't check this move.",
    );
  });

  it("says what the moves do, and explains a new word once", () => {
    const check = {
      ...QUEEN,
      replyIdea: { text: "wins your queen" },
      bestIdea: { text: "forks their king and rook", term: "fork" },
    };
    const { text, term } = buildFeedback([check]);
    expect(text).toBe(
      "Big mistake. Nxe5 wins your queen. Better: Bc4. Forks their king and rook.",
    );
    expect(term).toMatchObject({ name: "fork" });
    expect(buildFeedback([check], null, ["fork"]).term).toBeNull();
    expect(buildFeedback([check, BISHOP]).text).toContain(
      "After Qxe5+, Nxe5 wins your queen.",
    );
  });

  it("doesn't scold when the game was already decided", () => {
    const winning = { ...QUEEN, changesNothing: true, cp: 900 };
    expect(buildFeedback([winning])).toMatchObject({
      tone: "neutral",
      text: "Not the best. You're still winning. Better: Bc4.",
    });
  });
});
