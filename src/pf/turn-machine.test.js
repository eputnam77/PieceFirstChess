import { Chess } from "chess.js";
import { describe, expect, it } from "vitest";

import { canPropose, initialTurn, turnReducer } from "@pf/turn-machine.js";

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
    expect(done.feedback.text).toBe("That's the best move.");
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
