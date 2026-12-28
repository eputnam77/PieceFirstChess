import { Chess } from "chess.js";
import { describe, expect, it } from "vitest";

import { SAMPLE_FENS } from "@pf/fixtures/sample-positions.js";
import { isCritical, pickQuestions, weighSteps } from "@pf/question-picker.js";

/** A small repeatable random source. */
const seeded = (seed) => {
  let state = seed;
  return () => {
    state = (state * 16_807) % 2_147_483_647;
    return state / 2_147_483_647;
  };
};
const contextAfter = (...sans) => {
  const game = new Chess();
  for (const san of sans) game.move(san);
  return {
    fen: game.fen(),
    lastMove: game.history({ verbose: true }).at(-1) ?? null,
    ply: sans.length,
    lines: [],
  };
};
const QUIET = contextAfter(
  ...["e4", "e5", "Nf3", "Nc6", "Bb5", "a6", "Ba4", "Nf6", "d3", "d6"],
);
// The bishop on c4 is attacked by a pawn.
const DANGER = contextAfter("e4", "e5", "Bc4", "d5");

const stepsOf = ({ questions, verify }) => [
  ...questions.map(({ step }) => step),
  ...(verify ? ["PF7"] : []),
];
const sample = (context, count = 400) => {
  const random = seeded(42);
  const odds = weighSteps(context);
  return Array.from({ length: count }, () =>
    stepsOf(pickQuestions(context, random, odds)),
  );
};
/** The same seed always gives the same turns, so the tests can share them. */
let quietTurns;
const sampleQuiet = () => (quietTurns ??= sample(QUIET));
const share = (turns, test) => turns.filter(test).length / turns.length;

describe("pickQuestions", () => {
  it("asks one to three different questions, on any position", () => {
    const random = seeded(7);
    for (const fen of SAMPLE_FENS) {
      const context = { fen, lastMove: null, ply: 30, lines: [] };
      const odds = weighSteps(context);
      const isForced = new Chess(fen).moves().length < 2;
      for (let turn = 0; turn < 5; turn += 1) {
        const steps = stepsOf(pickQuestions(context, random, odds));
        expect(steps.length, fen).toBeGreaterThanOrEqual(isForced ? 0 : 1);
        expect(steps.length, fen).toBeLessThanOrEqual(3);
        expect(new Set(steps).size).toBe(steps.length);
      }
    }
  });

  it("asks something on the very first move", () => {
    for (const steps of sample(contextAfter(), 50)) {
      expect(steps.length).toBeGreaterThan(0);
      expect(steps).not.toContain("PF1");
    }
  });

  it("asks more at critical moments, but sometimes in quiet ones too", () => {
    expect(isCritical(DANGER)).toBe(true);
    expect(isCritical(QUIET)).toBe(false);
    const several = (steps) => steps.length > 1;
    expect(share(sample(DANGER), several)).toBeGreaterThan(0.7);
    const quiet = share(sampleQuiet(), several);
    expect(quiet).toBeGreaterThan(0.15);
    expect(quiet).toBeLessThan(0.6);
  });

  it("goes through candidates only on a turn of their own", () => {
    const withCandidates = sampleQuiet().filter((s) => s.includes("PF6"));
    expect(withCandidates.length).toBeGreaterThan(0);
    for (const steps of withCandidates) expect(steps).toEqual(["PF6"]);
  });

  const asksSafety = (steps) => steps.includes("PF2");

  it("leaves recent steps alone", () => {
    const normal = share(sampleQuiet(), asksSafety);
    const recent = share(sample({ ...QUIET, recent: ["PF2"] }), asksSafety);
    expect(recent).toBeLessThan(normal / 2);
  });

  it("returns to steps often missed", () => {
    const normal = share(sampleQuiet(), asksSafety);
    const missed = share(sample({ ...QUIET, misses: { PF2: 4 } }), asksSafety);
    expect(missed).toBeGreaterThan(normal * 1.5);
  });

  it("asks nothing when only one move is legal", () => {
    const fen = "7k/8/8/8/8/8/6q1/7K w - - 0 1";
    const context = { fen, lastMove: null, ply: 60, lines: [] };
    expect(pickQuestions(context)).toEqual({ questions: [], verify: false });
  });
});

describe("isCritical", () => {
  const line = (uci, scoreCp) => ({ pv: [uci], scoreCp, isMate: false });

  it("sees one move standing out, and a mistake by the opponent", () => {
    const only = { ...QUIET, lines: [line("e1g1", 200), line("a2a3", 0)] };
    expect(isCritical(only)).toBe(true);
    const lines = [line("e1g1", 200), line("a2a3", 190)];
    expect(isCritical({ ...QUIET, lines, lastCp: 180 })).toBe(false);
    expect(isCritical({ ...QUIET, lines, lastCp: -50 })).toBe(true);
  });
});
