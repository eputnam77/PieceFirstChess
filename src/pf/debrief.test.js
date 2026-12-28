import { Chess } from "chess.js";
import { describe, expect, it } from "vitest";

import { debriefOf, focusAfter, focusFor, missWeights } from "@pf/debrief.js";
import { pickQuestions } from "@pf/question-picker.js";

const sound = {
  uci: "e2e4",
  san: "e4",
  verdict: "Good",
  cpLoss: 20,
  isBest: false,
  isOnlyMove: false,
  changesNothing: false,
};
const blunder = { ...sound, verdict: "Blunder", cpLoss: 500 };
const row = (gameId, ply, changes = {}) => ({
  id: `${gameId}|${ply}`,
  gameId,
  ply,
  at: ply,
  first: sound,
  final: sound,
  tries: 1,
  missedStep: null,
  answers: [],
  askedWhere: false,
  hasReason: false,
  text: "Good move.",
  ...changes,
});
const answered = (step, result) => ({ answers: [{ step, result }] });
const missed = (step) => ({ first: blunder, final: blunder, missedStep: step });
const history = Array.from({ length: 40 }, () => ({ san: "e4" }));

describe("missWeights", () => {
  it("asks no more than usual without a reason to", () => {
    const rows = [
      row("a", 0, answered("PF2", "right")),
      row("a", 2, answered("PF5", "advice")),
      row("a", 4, answered("PF3", "skipped")),
    ];
    expect(new Set(Object.values(missWeights(rows)))).toEqual(new Set([1]));
    expect(missWeights([]).PF2).toBe(1);
  });

  it("rises with misses, falls with right answers, and has a limit", () => {
    const wrong = [0, 2, 4].map((ply) =>
      row("a", ply, answered("PF2", "wrong")),
    );
    const right = [6, 8, 10].map((ply) =>
      row("a", ply, answered("PF2", "right")),
    );
    const { PF2: high } = missWeights(wrong);
    const { PF2: lower } = missWeights([...wrong, ...right]);
    expect(high).toBeGreaterThan(2);
    expect(lower).toBeLessThan(high);
    expect(lower).toBeGreaterThan(1);
    const always = Array.from({ length: 90 }, (_, ply) =>
      row("a", ply, missed("PF7")),
    );
    expect(missWeights(always).PF7).toBeLessThan(4);
  });

  it("makes a step they keep missing come up more next game", () => {
    const game = new Chess();
    for (const san of ["e4", "e5", "Nf3", "Nc6", "Bb5", "a6", "Ba4", "Nf6"]) {
      game.move(san);
    }
    const context = {
      fen: game.fen(),
      lastMove: game.history({ verbose: true }).at(-1),
      ply: 8,
      lines: [],
    };
    const timesAsked = (rows) => {
      let state = 11;
      const random = () => {
        state = (state * 16_807) % 2_147_483_647;
        return state / 2_147_483_647;
      };
      const misses = missWeights(rows);
      return Array.from({ length: 150 }, () =>
        pickQuestions({ ...context, misses }, random),
      ).filter(({ questions }) => questions.some(({ step }) => step === "PF2"))
        .length;
    };
    const lastGame = [0, 2, 4, 6].map((ply) => row("a", ply, missed("PF2")));
    expect(timesAsked(lastGame)).toBeGreaterThan(timesAsked([]) * 1.4);
  });
});

describe("the focus", () => {
  it("comes from the game's own misses, a mistake counting most", () => {
    const rows = [
      row("old", 0, missed("PF7")),
      row("old", 2, missed("PF7")),
      row("new", 0, answered("PF3", "wrong")),
      row("new", 2, missed("PF2")),
    ];
    expect(focusAfter(rows, "new").step).toBe("PF2");
    // After a clean game, what went wrong lately still stands.
    expect(focusAfter([...rows, row("clean", 0)], "clean").step).toBe("PF7");
    expect(focusAfter([row("a", 0)], "a")).toBeNull();
  });

  it("opens the next game with what the last debrief said", () => {
    const rows = [row("one", 0, missed("PF7")), row("two", 0, missed("PF3"))];
    const { focus } = debriefOf(rows, "two", history);
    expect(focusFor(rows, "three")).toEqual(focus);
    // This game's own turns don't change it.
    expect(
      focusFor([...rows, row("three", 0, missed("PF2"))], "three"),
    ).toEqual(focus);
    expect(focusFor([], "first")).toBeNull();
  });
});

describe("debriefOf", () => {
  it("picks the costliest three moments, in the order they happened", () => {
    const costing = (cpLoss) => ({
      first: { ...blunder, cpLoss },
      final: { ...blunder, cpLoss },
      missedStep: "PF7",
    });
    const rows = [
      row("a", 0, costing(200)),
      row("a", 2, costing(900)),
      row("a", 4, costing(160)),
      row("a", 6, costing(400)),
      row("a", 8, {
        first: { ...blunder, cpLoss: 990, changesNothing: true },
      }),
    ];
    const { moments } = debriefOf(rows, "a", history);
    expect(moments.map(({ ply }) => ply)).toEqual([0, 2, 6]);
    expect(moments[1]).toMatchObject({ moveNumber: 2, kind: "mistake" });
  });

  it("gives credit for a second look and for good finds", () => {
    const other = { ...sound, uci: "d2d4", san: "e4" };
    const best = { ...sound, verdict: "Brilliant", cpLoss: 0, isBest: true };
    const rows = [
      row("a", 0, {
        first: blunder,
        final: other,
        tries: 2,
        missedStep: "PF2",
      }),
      row("a", 2, { first: best, final: best, hasReason: true }),
      row("a", 4, { first: best, final: best }),
    ];
    const { moments } = debriefOf(rows, "a", history);
    expect(moments.map(({ kind }) => kind)).toEqual(["caught", "good"]);
    // A second mistake is still a mistake.
    const worse = { ...rows[0], final: { ...blunder, uci: "d2d4", san: "e4" } };
    expect(debriefOf([worse], "a", history).moments[0].kind).toBe("mistake");
  });

  it("doesn't credit a move that was looked up", () => {
    const shown = { ...sound, uci: "d2d4", san: "e4", isShown: true };
    const best = { ...shown, verdict: "Brilliant", cpLoss: 0, isBest: true };
    const rows = [
      row("a", 0, {
        first: blunder,
        final: shown,
        tries: 2,
        missedStep: "PF2",
      }),
      row("a", 2, { first: best, final: best, hasReason: true }),
    ];
    const { moments } = debriefOf(rows, "a", history);
    expect(moments.map(({ kind }) => kind)).toEqual(["helped"]);
  });

  it("counts the questions and how often they asked for help", () => {
    const rows = [
      row("before", 0, { askedWhere: true }),
      row("a", 0, {
        ...answered("PF2", "right"),
        askedWhere: true,
        askedBest: true,
      }),
      row("a", 2, { ...missed("PF2"), ...answered("PF2", "wrong") }),
      row("a", 4, answered("PF1", "skipped")),
    ];
    const debrief = debriefOf(rows, "a", history);
    expect(debrief.steps).toHaveLength(1);
    expect(debrief.steps[0]).toMatchObject({
      name: "Safety",
      right: 1,
      answered: 2,
      mistakes: 1,
    });
    expect(debrief).toMatchObject({
      skipped: 1,
      help: { clues: 1, bestMoves: 1, turns: 3 },
      helpBefore: { clues: 1, bestMoves: 0, turns: 1 },
    });
  });

  it("leaves out turns from another version of the game", () => {
    expect(debriefOf([row("a", 0)], "a", [{ san: "d4" }])).toBeNull();
    expect(debriefOf([], "a", history)).toBeNull();
  });
});
