/**
 * What the saved turns add up to: which questions to ask more, the review after
 * a game, and the one thing to work on next.
 *
 * Nothing here is stored. It is worked out from the rows each time. Pure.
 */

import { STEP_NAMES } from "@pf/questions.js";
import { isError } from "@pf/verdict.js";

/** Turns that count as "lately": about three games. */
const RECENT_TURNS = 100;
/** How many moments a debrief shows. */
const MOMENTS = 3;

/** What to do about each step, in words to remember during a game. */
const HABITS = Object.freeze({
  PF1: "After each of their moves, ask what it attacks.",
  PF2: "Before anything else, ask which of your pieces they could take.",
  PF3: "Look at every check and capture you have before choosing a move.",
  PF4: "Look for pawn moves that open the position.",
  "PF4.5": "Ask what they would play if it were their move again.",
  PF5: "When nothing is urgent, improve your worst piece.",
  PF6: "Compare two moves, and work out their best reply to each.",
  PF7: "Before you play a move, ask what they can do about it.",
});
const STEPS = Object.keys(HABITS);

/** A mistake in a real game says more than a wrong answer to a question. */
const MISTAKE_WEIGHT = 2;
const ANSWER_WEIGHTS = { wrong: 1, partial: 0.5 };

/** Per step: how often it was answered, and how much was missed. */
const tally = (rows) => {
  const steps = Object.fromEntries(
    STEPS.map((step) => [
      step,
      { step, right: 0, answered: 0, skipped: 0, mistakes: 0, missed: 0 },
    ]),
  );
  for (const { answers, missedStep } of rows) {
    if (steps[missedStep]) {
      steps[missedStep].mistakes += 1;
      steps[missedStep].missed += MISTAKE_WEIGHT;
    }
    for (const { step, result } of answers) {
      const entry = steps[step];
      if (!entry) continue;
      if (result === "skipped") entry.skipped += 1;
      // Advice has no right or wrong, so it says nothing about the learner.
      if (!["right", "wrong", "partial"].includes(result)) continue;
      entry.answered += 1;
      if (result === "right") entry.right += 1;
      entry.missed += ANSWER_WEIGHTS[result] ?? 0;
    }
  }
  return steps;
};

/** Most of the way to this with a few misses; right answers bring it down. */
const EXTRA_WEIGHT = 3;
const STEADINESS = 3;

/**
 * How much more to ask about each step, from recent turns.
 * @param {object[]} rows saved turns, oldest first
 * @returns {Record<string, number>} 1 for normal, up to 4
 */
export const missWeights = (rows) =>
  Object.fromEntries(
    Object.values(tally(rows.slice(-RECENT_TURNS))).map(
      ({ step, right, missed }) => [
        step,
        1 + (EXTRA_WEIGHT * missed) / (missed + right + STEADINESS),
      ],
    ),
  );

const mostMissed = (rows) => {
  const [worst] = Object.values(tally(rows)).sort(
    (a, b) => b.missed - a.missed,
  );
  return worst.missed > 0 ? worst.step : null;
};

/**
 * The one thing to work on after a game.
 * @param {object[]} rows saved turns, oldest first
 * @param {string} gameId the game to learn from; if it went well, recent games
 *   are used
 * @returns {{step: string, name: string, habit: string}|null} the focus, or
 *   null when nothing has been missed
 */
export const focusAfter = (rows, gameId) => {
  const step =
    mostMissed(rows.filter((row) => row.gameId === gameId)) ??
    mostMissed(rows.slice(-RECENT_TURNS));
  return step && { step, name: STEP_NAMES[step], habit: HABITS[step] };
};

/** The focus to open a game with: what the game before it showed. */
export const focusFor = (rows, gameId) => {
  const earlier = rows.filter((row) => row.gameId !== gameId);
  return earlier.length > 0 ? focusAfter(earlier, earlier.at(-1).gameId) : null;
};

/** What a turn could have cost. Nothing, if the game was already decided. */
const costOf = ({ first }) => (first.changesNothing ? 0 : (first.cpLoss ?? 0));
const isSlip = ({ first }) =>
  ["Inaccuracy", "Mistake", "Blunder"].includes(first.verdict);

const kindOf = (row) => {
  if (!isSlip(row)) return "good";
  if (!row.missedStep) return "slip";
  // Swapping one mistake for another is not catching it.
  if (isError(row.final.verdict)) return "mistake";
  return row.final.isShown ? "helped" : "caught";
};

/** The turns that mattered most: costly ones first, then the best finds. */
const momentsIn = (rows) => {
  const costly = rows
    .filter((row) => isSlip(row) && costOf(row) > 0)
    .toSorted((a, b) => costOf(b) - costOf(a));
  const finds = rows
    .filter(
      ({ first, tries, hasReason }) =>
        first.isBest &&
        tries === 1 &&
        hasReason &&
        !first.isOnlyMove &&
        // Being shown a move is not finding it.
        !first.isShown,
    )
    .toReversed();
  return [...costly, ...finds]
    .slice(0, MOMENTS)
    .toSorted((a, b) => a.ply - b.ply)
    .map((row) => ({
      ply: row.ply,
      moveNumber: Math.floor(row.ply / 2) + 1,
      kind: kindOf(row),
      first: row.first.san,
      san: row.final.san,
      text: row.text,
    }));
};

/** How often the learner asked for each kind of help. */
const helpIn = (rows) => ({
  clues: rows.filter(({ askedWhere }) => askedWhere).length,
  bestMoves: rows.filter(({ askedBest }) => askedBest).length,
  turns: rows.length,
});

/**
 * Review a game.
 * @param {object[]} rows saved turns, oldest first, from any games
 * @param {string} gameId the game to review
 * @param {Array<{san: string}>} history its moves, so that turns from another
 *   version of the game are left out
 * @returns {object|null} the review, or null when no turn of it was saved
 */
export const debriefOf = (rows, gameId, history) => {
  const played = rows
    .filter(
      (row) => row.gameId === gameId && history[row.ply]?.san === row.final.san,
    )
    .toSorted((a, b) => a.ply - b.ply);
  if (played.length === 0) return null;

  const earlier = rows.filter((row) => row.gameId !== gameId);
  const before = earlier.filter((row) => row.gameId === earlier.at(-1).gameId);
  return {
    turns: played.length,
    focus: focusAfter(rows, gameId),
    moments: momentsIn(played),
    steps: Object.values(tally(played))
      .filter(({ answered, mistakes }) => answered + mistakes > 0)
      .map((entry) => ({ ...entry, name: STEP_NAMES[entry.step] })),
    skipped: played
      .flatMap(({ answers }) => answers)
      .filter(({ result }) => result === "skipped").length,
    help: helpIn(played),
    helpBefore: before.length > 0 ? helpIn(before) : null,
  };
};
