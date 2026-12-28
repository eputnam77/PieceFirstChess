/** Turns a finished turn into the row that is saved about it. Pure. */

import {
  buildChallenge,
  buildFeedback,
  gradeExpectation,
  shouldChallenge,
} from "@pf/challenge.js";

const KEPT = [
  "uci",
  "san",
  "cp",
  "mate",
  "cpLoss",
  "verdict",
  "isBest",
  "isOnlyMove",
  "changesNothing",
  "bestSan",
  "replySan",
  "isShown",
];
const summarize = (check) =>
  Object.fromEntries(KEPT.map((key) => [key, check[key] ?? null]));

/**
 * Describe a turn whose move is about to be played.
 * @param {object} turn turn state in its "playing" stage
 * @param {{gameId: string, ply: number, at: number}} about the game, how many
 *   half-moves came before this one, and the time
 * @returns {object} the row; `missedStep` is the step that would have caught a
 *   mistake in the first choice, or null when it was sound
 */
export const recordTurn = (turn, { gameId, ply, at }) => {
  const { fen, attempts, expectation } = turn;
  const [first] = attempts;
  const final = attempts.at(-1);
  // PF7 is judged only once the move is settled, and only if it was about it.
  const prediction =
    expectation?.question.move.uci === final.uci
      ? gradeExpectation(final, expectation).result
      : null;
  const feedback = buildFeedback(attempts);

  return {
    id: `${gameId}|${ply}`,
    gameId,
    ply,
    at,
    fen,
    first: summarize(first),
    final: summarize(final),
    tries: attempts.length,
    missedStep: shouldChallenge(first)
      ? buildChallenge({ fen, check: first, attempt: 1 }).step
      : null,
    answers: turn.answers.map(({ step, result }) => ({
      step,
      result: result === "pending" ? prediction : result,
    })),
    askedWhere: turn.starters !== null,
    askedBest: turn.hasAskedBest,
    hasReason: Boolean(final.bestIdea ?? final.idea),
    tone: feedback.tone,
    text: feedback.text,
  };
};
