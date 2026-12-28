import { Chess } from "chess.js";
import { describe, expect, it } from "vitest";

import { SAMPLE_FENS } from "@pf/fixtures/sample-positions.js";
import {
  attackedFrom,
  buildQuestion,
  buildReplyQuestion,
  gradeAnswer,
  loosePieces,
} from "@pf/questions.js";

const NONE = { none: true };
const items = (...list) => ({ items: list });
const after = (...sans) => {
  const game = new Chess();
  for (const san of sans) game.move(san);
  return game;
};
const moveIn = (fen, san) => {
  const { lan: uci, from, to, san: name } = new Chess(fen).move(san);
  return { uci, san: name, from, to };
};
const ask = (step, game, options = {}) =>
  buildQuestion(step, {
    fen: game.fen(),
    lastMove: game.history({ verbose: true }).at(-1) ?? null,
    random: () => 0,
    ...options,
  });

describe("PF1, what their last move attacks", () => {
  // The knight on f6 attacks e4.
  const question = ask("PF1", after("e4", "Nf6"));

  it.each([
    [items("e4"), "right"],
    [items("e4", "a2"), "partial"],
    [items("d2"), "wrong"],
    [NONE, "wrong"],
  ])("%j is %s", (answer, result) => {
    expect(gradeAnswer(question, answer).result).toBe(result);
  });

  it("accepts none when that is true, and says so when it isn't", () => {
    const quiet = ask("PF1", after("e4", "a6"));
    expect(gradeAnswer(quiet, NONE).result).toBe("right");
    expect(gradeAnswer(quiet, items("e4")).result).toBe("wrong");
  });

  it("isn't asked before the opponent has moved", () => {
    expect(ask("PF1", after())).toBeNull();
  });
});

describe("PF2, which pieces are in danger", () => {
  // e4 is attacked by the knight and undefended.
  const question = ask("PF2", after("e4", "Nf6"));

  it.each([
    [items("e4"), "right"],
    [items("e4", "a2"), "partial"],
    [items("a2"), "wrong"],
    [NONE, "wrong"],
  ])("%j is %s", (answer, result) => {
    expect(gradeAnswer(question, answer).result).toBe(result);
  });

  it("accepts none when everything is safe", () => {
    expect(gradeAnswer(ask("PF2", after("e4", "e5")), NONE).result).toBe(
      "right",
    );
  });

  it("doesn't call an attacked but defended piece wrong", () => {
    const game = after("e4", "Nf6", "d3", "e5");
    expect(gradeAnswer(ask("PF2", game), items("e4")).result).toBe("advice");
  });

  it("knows a pinned piece can't take anything", () => {
    // The knight on e4 is pinned to its king, so the bishop on c3 is safe.
    const game = new Chess("4k3/8/8/8/4n3/2B5/8/4RK2 w - - 0 1");
    expect(loosePieces(game)).toEqual([]);
  });

  it("isn't asked in check", () => {
    expect(ask("PF2", new Chess("4k3/8/8/8/8/8/4r3/4K3 w - - 0 1"))).toBeNull();
  });
});

describe("PF3, checks and captures", () => {
  it("wants every check", () => {
    // Bxf7+ and Qxf7# are both checks.
    const game = after("e4", "e5", "Bc4", "Nc6", "Qh5", "Nf6");
    const question = ask("PF3", game);
    expect(question.kind).toBe("checks");
    const [queen, bishop, quiet] = ["Qxf7#", "Bxf7+", "a3"].map((san) =>
      moveIn(game.fen(), san),
    );
    const grade = (...picked) => gradeAnswer(question, items(...picked));
    expect(grade(queen, bishop, moveIn(game.fen(), "Qxe5+")).result).toBe(
      "right",
    );
    expect(grade(queen)).toMatchObject({ result: "partial" });
    expect(grade(quiet).result).toBe("wrong");
    expect(gradeAnswer(question, NONE).result).toBe("wrong");
  });

  it("accepts none when there are none", () => {
    const question = ask("PF3", after("e4", "e5"));
    expect(question.targets).toEqual([]);
    expect(gradeAnswer(question, NONE).result).toBe("right");
  });
});

describe("PF4, PF4.5 and PF5 give advice, never a verdict", () => {
  const game = after("e4", "Nf6");
  /** Engine lines that give each move this cost, in centipawns. */
  const costing = (position, moves) =>
    Object.entries(moves).map(([san, cost]) => ({
      pv: [moveIn(position.fen(), san).uci],
      scoreCp: -cost,
      isMate: false,
    }));
  const LINES = costing(game, { e5: 0, Nf3: 10, Nc3: 5 });
  const cases = [
    ["PF4", moveIn(game.fen(), "e5"), "Yes|break"],
    ["PF4", moveIn(game.fen(), "a3"), "break"],
    ["PF5", "g1", "knight|king"],
  ];
  it.each(cases)("%s with %j", (step, item, words) => {
    const { result, text } = gradeAnswer(ask(step, game), items(item), LINES);
    expect(result).toBe("advice");
    expect(text).toMatch(new RegExp(words));
  });

  it("handles 'no' and 'nothing' too", () => {
    for (const step of ["PF4", "PF4.5"]) {
      expect(gradeAnswer(ask(step, game), NONE).result).toBe("advice");
    }
  });

  it("accepts either knight when neither has moved", () => {
    const question = ask("PF5", after());
    const lines = costing(after(), { Nf3: 0, Nc3: 20 });
    for (const square of ["b1", "g1"]) {
      expect(gradeAnswer(question, items(square), lines).text).toContain(
        "I agree",
      );
    }
    const { text } = gradeAnswer(question, items("d1"), lines);
    expect(text).toContain("That one has no moves yet. I'd pick your knight");
  });

  it("suggests a piece only if it has a sound move", () => {
    const question = ask("PF5", after());
    const suggestion = (moves) =>
      gradeAnswer(question, items("e1"), costing(after(), moves)).text;
    expect(suggestion({ e4: 0, Nc3: 200, Nf3: 20 })).toContain("g1");
    expect(suggestion({ e4: 0, Nc3: 20, Nf3: 200 })).toContain("b1");
    expect(suggestion({ e4: 0, Nc3: 200, Nf3: 200 })).toContain("I don't see");
    // The search failed, so there is nothing to go on.
    expect(gradeAnswer(question, items("e1")).text).toContain("I don't see");
  });

  it("suggests a break only if it is sound, and says when one isn't", () => {
    const open = after("e4", "e5");
    const question = ask("PF4", open);
    const d4 = items(moveIn(open.fen(), "d4"));
    const a3 = items(moveIn(open.fen(), "a3"));
    const say = (answer, moves) =>
      gradeAnswer(question, answer, costing(open, moves)).text;
    const good = { Nf3: 0, d4: 30, f4: 200 };
    const bad = { Nf3: 0, d4: 200, f4: 200 };
    expect(say(NONE, good)).toBe("I'd consider d4.");
    expect(say(d4, good)).toBe("Yes, d4 is a good break.");
    expect(say(a3, good)).toContain("I'd look at d4");
    expect(say(NONE, bad)).not.toContain("consider");
    expect(say(d4, bad)).toContain("it would cost you");
    expect(say(a3, bad)).not.toContain("I'd look at");
    expect(gradeAnswer(question, d4).text).toBe("Yes, d4 is a break.");
  });

  it("doesn't suggest the queen before the minor pieces", () => {
    const opening = after("Nf3", "Nf6", "Nc3", "e6", "Ng5", "d5");
    // Both bishops are shut in, and both knights are out and have plenty to do.
    expect(ask("PF5", opening)).toBeNull();
    opening.move("d4");
    opening.move("Be7");
    const lines = costing(opening, { Bf4: 0, Qd3: 0 });
    const { text } = gradeAnswer(ask("PF5", opening), items("g5"), lines);
    expect(text).toContain("bishop on c1");
  });

  it("agrees when the learner names the real threat", () => {
    const question = ask("PF4.5", game);
    const take = moveIn(question.fen, "Nxe4");
    expect(gradeAnswer(question, items(take)).text).toContain("Yes, Nxe4");
    expect(gradeAnswer(question, NONE).text).toContain("Nxe4");
  });
});

describe("PF6 and PF7, their best reply", () => {
  const start = new Chess().fen();
  const question = buildReplyQuestion("PF6", start, moveIn(start, "e4"));
  const line = (uci, scoreCp) => ({ pv: [uci], scoreCp, isMate: false });
  const reply = (san) => items(moveIn(question.fen, san));
  const lines = [line("e7e5", 0), line("c7c5", -30), line("a7a5", -120)];

  it.each([
    ["e5", "right"],
    ["c5", "right"],
    ["a5", "wrong"],
    // Not listed, and even the worst listed move is out of tolerance.
    ["h5", "wrong"],
  ])("%s is %s", (san, result) => {
    expect(gradeAnswer(question, reply(san), lines).result).toBe(result);
  });

  it("gives a phrase that fits several moves its best reading", () => {
    const both = items(moveIn(question.fen, "a5"), moveIn(question.fen, "e5"));
    expect(gradeAnswer(question, both, lines)).toMatchObject({
      result: "right",
      san: "e5",
    });
  });

  it("won't call an unlisted reply wrong without proof", () => {
    const close = lines.slice(0, 2);
    expect(gradeAnswer(question, reply("h5"), close).result).toBe("advice");
    expect(gradeAnswer(question, reply("h5"), []).result).toBe("advice");
  });

  it("has nothing to ask when the move ends the game", () => {
    const { fen } = { fen: after("f3", "e5", "g4").fen() };
    expect(buildReplyQuestion("PF7", fen, moveIn(fen, "Qh4#"))).toBeNull();
  });
});

describe("answer keys, on every sample position", () => {
  const steps = ["PF1", "PF2", "PF3", "PF4", "PF4.5", "PF5", "PF6"];

  it("builds and judges every question without failing", () => {
    for (const fen of SAMPLE_FENS) {
      const game = new Chess(fen);
      for (const step of steps) {
        const question = ask(step, game);
        if (question?.noneLabel) {
          expect(gradeAnswer(question, NONE).text).toBeTruthy();
        }
      }
    }
  });

  it("accepts its own answer, and rejects 'none' when there is one", () => {
    for (const fen of SAMPLE_FENS) {
      const game = new Chess(fen);
      const loose = loosePieces(game);
      if (loose) {
        const squares = loose.map(({ square }) => square);
        const answer = squares.length > 0 ? items(...squares) : NONE;
        const question = ask("PF2", game);
        expect(gradeAnswer(question, answer).result, fen).toBe("right");
        if (squares.length > 0) {
          expect(gradeAnswer(question, NONE).result, fen).toBe("wrong");
        }
      }
      // Try each enemy piece as the one that has just moved.
      const enemies = game
        .board()
        .flat()
        .filter((piece) => piece && piece.color !== game.turn());
      for (const { square } of enemies) {
        const question = ask("PF1", game, {
          lastMove: { to: square, san: "x" },
        });
        const attacked = attackedFrom(game, square);
        const answer = attacked.length > 0 ? items(...attacked) : NONE;
        expect(gradeAnswer(question, answer).result, fen).toBe("right");
      }
      const forcing = ask("PF3", game);
      if (forcing) {
        const answer =
          forcing.targets.length > 0 ? items(...forcing.targets) : NONE;
        expect(gradeAnswer(forcing, answer).result, fen).toBe("right");
      }
    }
  });
});
