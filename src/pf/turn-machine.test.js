import { Chess } from "chess.js";
import { describe, expect, it } from "vitest";

import { buildQuestion } from "@pf/questions.js";
import {
  canAskWhere,
  canPropose,
  currentQuestion,
  initialTurn,
  isReadingBest,
  questionToRead,
  turnReducer,
  visibleBestMoves,
  visibleStarters,
} from "@pf/turn-machine.js";

const FEN = new Chess().fen();
const move = (uci, san) => ({
  uci,
  san,
  from: uci.slice(0, 2),
  to: uci.slice(2, 4),
});
const F3 = move("f2f3", "f3");
const E4 = move("e2e4", "e4");
const G4 = move("g2g4", "g4");

const priced = ({ uci, san }, verdict = "Brilliant", cpLoss = 0) => ({
  uci,
  san,
  ending: null,
  isOnlyMove: false,
  cp: -cpLoss,
  mate: null,
  cpLoss,
  verdict,
  isBest: cpLoss === 0,
  bestUci: "e2e4",
  bestSan: "e4",
  bestCp: 0,
  changesNothing: false,
  replyUci: "e7e5",
  replySan: "e5",
});
const bad = (proposal) => priced(proposal, "Blunder", 400);

const run = (events, from = initialTurn) => events.reduce(turnReducer, from);
const start = [
  { type: "TURN_STARTED", fen: FEN },
  { type: "READ", fen: FEN, lines: [] },
];
const propose = (proposal) => ({ type: "PROPOSED", proposal });
const checked = (check, fen = FEN) => ({ type: "CHECKED", fen, check });
const confirm = { type: "CONFIRMED", reason: null };
const tryBad = (proposal) => [
  propose(proposal),
  checked(bad(proposal)),
  confirm,
];

describe("a coached turn", () => {
  it("plays a sound move and gives feedback", () => {
    const playing = run([...start, propose(E4), checked(priced(E4)), confirm]);
    expect(playing.stage).toBe("playing");
    expect(playing.feedback).toBeNull();
    const done = run([{ type: "PLAYED" }], playing);
    expect(done.stage).toBe("waiting");
    expect(done.feedback.text).toBe("Best. Nothing was stronger.");
  });

  it("waits for the check when the learner confirms first", () => {
    const checking = run([...start, propose(E4), confirm]);
    expect(checking.stage).toBe("checking");
    expect(run([checked(priced(E4))], checking).stage).toBe("playing");
  });

  it("gives nothing away when a check finishes before the learner confirms", () => {
    const state = run([...start, propose(F3), checked(bad(F3))]);
    expect(state.stage).toBe("proposed");
    expect(state.challenge).toBeNull();
    expect(state.attempts).toEqual([]);
  });

  it("challenges twice, then lets the move stand", () => {
    const once = run([...start, ...tryBad(F3)]);
    expect(once.stage).toBe("challenged");
    const twice = run(tryBad(G4), once);
    expect(twice.stage).toBe("challenged");
    expect(twice.challenge.text).not.toBe(once.challenge.text);
    const third = run(tryBad(F3), twice);
    expect(third.stage).toBe("playing");
    expect(third.attempts.map((attempt) => attempt.san)).toEqual([
      "f3",
      "g4",
      "f3",
    ]);
  });

  it("lets the learner insist after either challenge", () => {
    const once = run([...start, ...tryBad(F3)]);
    expect(run([{ type: "INSISTED" }], once).stage).toBe("playing");
    const twice = run(tryBad(G4), once);
    expect(run([{ type: "INSISTED" }], twice).stage).toBe("playing");
  });

  it("keeps the first choice and its reason on record after a retry", () => {
    const state = run([
      ...start,
      propose(F3),
      checked(bad(F3)),
      { type: "CONFIRMED", reason: "PF5" },
      propose(E4),
      checked(priced(E4)),
      confirm,
    ]);
    expect(state.stage).toBe("playing");
    expect(state.attempts[0]).toMatchObject({ san: "f3", reason: "PF5" });
    expect(state.attempts[1]).toMatchObject({ san: "e4", reason: null });
  });

  it("doesn't record a move that was taken back", () => {
    const state = run([...start, propose(F3), { type: "WITHDRAWN" }]);
    expect(state).toMatchObject({ stage: "choosing", proposal: null });
    expect(state.attempts).toEqual([]);
  });
});

describe("questions before the move", () => {
  const ask = (steps, verify = false) => [
    { type: "TURN_STARTED", fen: FEN },
    {
      type: "READ",
      fen: FEN,
      lines: [],
      questions: steps.map((step) => buildQuestion(step, { fen: FEN })),
      verify,
    },
  ];
  const pick = (item) => ({ type: "PICKED", item });

  it("asks each question before letting a move be proposed", () => {
    const first = run(ask(["PF2", "PF5"]));
    expect(currentQuestion(first).step).toBe("PF2");
    expect(run([propose(E4)], first)).toBe(first);
    const second = run([{ type: "ANSWERED_NONE" }], first);
    expect(second.response.result).toBe("right");
    expect(currentQuestion(second).step).toBe("PF5");
    // Advice waits for the engine too.
    const lines = [{ pv: ["b1c3"], scoreCp: 0, isMate: false }];
    const read = {
      type: "QUESTION_READ",
      fen: FEN,
      question: questionToRead(second),
      lines,
    };
    const ready = run([pick("b1"), read], second);
    expect(ready.response.text).toContain("I agree");
    expect(ready.stage).toBe("choosing");
    expect(ready.answers.map(({ step, result }) => [step, result])).toEqual([
      ["PF2", "right"],
      ["PF5", "advice"],
    ]);
  });

  it("records a skip as a skip, with no comment", () => {
    const state = run([...ask(["PF2"]), { type: "SKIPPED" }]);
    expect(state.stage).toBe("choosing");
    expect(state.answers[0].result).toBe("skipped");
    expect(state.response).toBeNull();
  });

  it("collects several squares, and un-picks one picked twice", () => {
    const picked = run([...ask(["PF2"]), pick("a2"), pick("b2"), pick("a2")]);
    expect(picked.draft).toEqual(["b2"]);
    const done = run([{ type: "SUBMITTED" }], picked);
    expect(done.answers[0].answer).toEqual({ items: ["b2"] });
    expect(done.answers[0].result).toBe("wrong");
  });

  it("goes through each candidate, waiting for the engine if it must", () => {
    const named = run([...ask(["PF6"]), pick(E4), pick(G4)]);
    // Two is enough to submit, and one is not.
    expect(run([...ask(["PF6"]), pick(E4), { type: "SUBMITTED" }]).stage).toBe(
      "asking",
    );
    const first = run([{ type: "SUBMITTED" }], named);
    expect(currentQuestion(first).text).toContain("e4");
    expect(questionToRead(first).move.uci).toBe("e2e4");

    const e5 = move("e7e5", "e5");
    const waiting = run([pick(e5)], first);
    expect(waiting.pendingAnswer).not.toBeNull();
    const lines = [{ pv: ["e7e5"], scoreCp: 0, isMate: false }];
    const second = run(
      [
        {
          type: "QUESTION_READ",
          fen: FEN,
          question: currentQuestion(waiting),
          lines,
        },
      ],
      waiting,
    );
    expect(second.answers.at(-1).result).toBe("right");
    expect(currentQuestion(second).text).toContain("g4");
    expect(run([{ type: "SKIPPED" }], second).stage).toBe("choosing");
  });
});

describe("PF7, after a move is proposed", () => {
  const reply = move("e7e5", "e5");
  const verifying = run([
    { type: "TURN_STARTED", fen: FEN },
    { type: "READ", fen: FEN, lines: [], questions: [], verify: true },
    propose(E4),
  ]);

  it("takes the answer without comment, then judges it in the feedback", () => {
    expect(verifying.stage).toBe("verifying");
    const answered = run([{ type: "PICKED", item: reply }], verifying);
    expect(answered.stage).toBe("proposed");
    expect(answered.response).toBeNull();
    const check = {
      ...priced(E4),
      replyLines: [{ pv: ["e7e5"], scoreCp: 0, isMate: false }],
    };
    const done = run([checked(check), confirm, { type: "PLAYED" }], answered);
    expect(done.feedback.text).toContain("You saw e5 coming.");
    expect(done.recent).toEqual([["PF7"]]);
  });

  it("takes plain words, whether or not they match a move", () => {
    const e5Lines = [{ pv: ["e7e5"], scoreCp: 0, isMate: false }];
    const check = { ...priced(E4), replyLines: e5Lines };
    const after = (event) =>
      run([event, checked(check), confirm, { type: "PLAYED" }], verifying)
        .feedback.text;
    const matched = { type: "WORDED", items: [reply], said: "pawn to e5" };
    expect(after(matched)).toContain("You saw e5 coming.");
    const unmatched = { type: "WORDED", items: [], said: "it gets messy" };
    expect(after(unmatched)).toContain(
      "You said: “it gets messy”. Their best reply was e5.",
    );
  });

  it("shows the learner's own reason with the feedback", () => {
    const { feedback } = run(
      [
        { type: "SKIPPED" },
        checked(priced(E4)),
        { type: "CONFIRMED", said: "takes the center" },
        { type: "PLAYED" },
      ],
      verifying,
    );
    expect(feedback.said).toBe("takes the center");
  });

  it("asks once a turn, even after a challenge", () => {
    const state = run(
      [{ type: "SKIPPED" }, checked(bad(E4)), confirm, propose(F3)],
      verifying,
    );
    expect(state.stage).toBe("proposed");
  });

  it("still asks if the move was taken back unanswered", () => {
    const state = run([{ type: "WITHDRAWN" }, propose(F3)], verifying);
    expect(state.stage).toBe("verifying");
    expect(state.verifyQuestion.text).toContain("f3");
  });
});

describe("late or out-of-place events", () => {
  it("ignores answers about another position or another move", () => {
    const state = run([...start, propose(E4)]);
    expect(run([checked(priced(F3))], state)).toBe(state);
    expect(run([checked(priced(E4), "other")], state)).toBe(state);
    expect(run([{ type: "READ", fen: "other", lines: [1] }], state)).toBe(
      state,
    );
  });

  it("doesn't accept a proposal while checking or waiting", () => {
    expect(canPropose(initialTurn)).toBe(false);
    const checking = run([...start, propose(E4), confirm]);
    expect(run([propose(F3)], checking)).toBe(checking);
  });

  it("can't insist or play without reaching that stage", () => {
    const state = run([...start, propose(E4)]);
    expect(run([{ type: "INSISTED" }, { type: "PLAYED" }], state)).toBe(state);
  });
});

describe("asking where to start", () => {
  const stuck = { type: "STUCK" };

  it("points at pieces while choosing, and still does after a challenge", () => {
    const asked = run([...start, stuck]);
    expect(asked.stage).toBe("choosing");
    expect(asked.starters).toHaveLength(3);
    const challenged = run(tryBad(F3), asked);
    expect(canAskWhere(challenged)).toBe(true);
    expect(challenged.starters).toBe(asked.starters);
  });

  const asking = (...steps) =>
    run([
      start[0],
      {
        type: "READ",
        fen: FEN,
        lines: [],
        questions: steps.map((step) => buildQuestion(step, { fen: FEN })),
        verify: true,
      },
    ]);

  it("helps to name candidates without skipping that question", () => {
    const asked = run([stuck], asking("PF6"));
    expect(currentQuestion(asked).kind).toBe("candidates");
    expect(visibleStarters(asked)).toHaveLength(3);
  });

  it("skips other questions, so the pieces can't answer them", () => {
    const before = asking("PF2", "PF5");
    expect(canAskWhere(before)).toBe(true);
    const asked = run([stuck], before);
    expect(asked).toMatchObject({ stage: "choosing", verify: true });
    expect(visibleStarters(asked)).toHaveLength(3);
    expect(asked.answers).toMatchObject([{ step: "PF2", result: "skipped" }]);
  });

  it("hides the pieces while a question is asked about each candidate", () => {
    const asked = run(
      [stuck, { type: "PICKED", item: E4 }, { type: "PICKED", item: F3 }],
      asking("PF6"),
    );
    const replying = run([{ type: "SUBMITTED" }], asked);
    expect(currentQuestion(replying).kind).toBe("reply");
    expect(visibleStarters(replying)).toBeNull();
  });

  it("puts the pieces away, and brings back the same ones", () => {
    const asked = run([...start, stuck]);
    const hidden = run([{ type: "STARTERS_HIDDEN" }], asked);
    expect(visibleStarters(hidden)).toBeNull();
    expect(canAskWhere(hidden)).toBe(true);
    // Still on record, and still hidden after a challenge.
    expect(hidden.starters).toBe(asked.starters);
    expect(visibleStarters(run(tryBad(F3), hidden))).toBeNull();
    expect(visibleStarters(run([stuck], hidden))).toBe(asked.starters);
  });

  it("does nothing once a move is on the table, and is forgotten next turn", () => {
    expect(run([...start, propose(E4), stuck]).starters).toBeNull();
    const next = run([...start, stuck, { type: "WAIT" }]);
    expect(next.starters).toBeNull();
  });
});

describe("asking for the best moves", () => {
  const ask = { type: "BEST_ASKED" };
  const shown = [{ ...E4, isBest: true, why: null }];
  const ready = { type: "BEST_READ", fen: FEN, moves: shown };

  it("shows nothing until asked, then waits for the check", () => {
    const choosing = run(start);
    expect(visibleBestMoves(run([ready], choosing))).toBeNull();
    const asked = run([ask], choosing);
    expect(isReadingBest(asked)).toBe(true);
    expect(visibleBestMoves(asked)).toBeNull();
    const seen = run([ready], asked);
    expect(isReadingBest(seen)).toBe(false);
    expect(visibleBestMoves(seen)).toBe(shown);
    expect(visibleBestMoves(run([{ type: "BEST_HIDDEN" }], seen))).toBeNull();
  });

  it("skips the questions left, including naming candidates", () => {
    const asking = run([
      start[0],
      {
        type: "READ",
        fen: FEN,
        lines: [],
        questions: [buildQuestion("PF6", { fen: FEN })],
      },
    ]);
    const asked = run([ask], asking);
    expect(asked).toMatchObject({ stage: "choosing", questions: [] });
    expect(asked.answers).toMatchObject([{ step: "PF6", result: "skipped" }]);
  });

  it("helps after a challenge, and knows the move was looked up", () => {
    const playing = run([
      ...start,
      ...tryBad(F3),
      ask,
      ready,
      propose(E4),
      checked(priced(E4)),
      confirm,
    ]);
    expect(playing.attempts.map(({ isShown }) => isShown)).toEqual([
      false,
      true,
    ]);
    const { feedback } = run([{ type: "PLAYED" }], playing);
    expect(feedback.text).not.toContain("Good second look");
  });

  it("does nothing with a move on the table, and is forgotten next turn", () => {
    expect(run([...start, propose(E4), ask]).hasAskedBest).toBe(false);
    const next = run([...start, ask, ready, { type: "WAIT" }]);
    expect(next).toMatchObject({ hasAskedBest: false, bestMoves: null });
  });
});

describe("naming candidate moves", () => {
  const asked = [
    start[0],
    {
      type: "READ",
      fen: FEN,
      lines: [],
      questions: [buildQuestion("PF6", { fen: FEN })],
      verify: true,
    },
  ];
  const pick = (item) => ({ type: "PICKED", item });

  it("keeps a move that is made twice, until it is taken off", () => {
    const twice = run([...asked, pick(E4), pick(E4)]);
    expect(twice.draft).toEqual([E4]);
    expect(run([{ type: "UNPICKED", item: E4 }], twice).draft).toEqual([]);
  });

  it("lets a learner who is sure go straight to the move", () => {
    const decided = run([...asked, pick(E4), { type: "DECIDED" }]);
    // Going with it still gets the "what will they do?" question.
    expect(decided).toMatchObject({ stage: "verifying", proposal: E4 });
    expect(decided.answers).toMatchObject([
      { step: "PF6", answer: { items: [E4] } },
    ]);
    expect(run([...asked, { type: "DECIDED" }]).stage).toBe("asking");
  });
});
