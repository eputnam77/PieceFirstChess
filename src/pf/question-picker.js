/**
 * Chooses which questions to ask this turn (PRD §4).
 *
 * Weight = relevant here × often missed × not asked lately. Critical moments
 * get more questions, and some quiet ones do too, so the number of questions
 * never says "there is something here".
 *
 * Pure. Randomness is passed in, so tests are repeatable.
 */

import { Chess } from "chess.js";

import { pf4Candidates } from "@pf/candidates.js";
import {
  attackedFrom,
  buildQuestion,
  capturesIn,
  checksIn,
  loosePieces,
  urgentThreats,
} from "@pf/questions.js";
import { candidateSpread } from "@pf/verdict.js";

/** How likely one, two or three questions are. */
const QUIET_ODDS = [0.6, 0.3, 0.1];
const CRITICAL_ODDS = [0, 0.5, 0.5];

/** Applied to a step asked in the last two turns. */
const REPEAT_FACTOR = 0.15;
/** A best move this much better than the next, or a swing this big, matters. */
const CRITICAL_CP = 150;
/** Before this many half-moves there is little to calculate. */
const OPENING_PLIES = 8;

const ORDER = ["PF1", "PF2", "PF3", "PF4", "PF4.5", "PF5", "PF6", "PF7"];

/**
 * Whether this is a moment that deserves extra thought.
 * @param {object} context see {@link pickQuestions}
 * @returns {boolean} true when critical
 */
export const isCritical = ({ fen, lines = [], lastCp = null }) => {
  const game = new Chess(fen);
  if (game.isCheck() || loosePieces(game)?.some(({ value }) => value >= 3)) {
    return true;
  }
  const [best, second] = candidateSpread(lines);
  if (second && second.cpLoss > CRITICAL_CP) return true;
  return Boolean(best) && lastCp !== null && best.cp - lastCp > CRITICAL_CP;
};

/** How much each step has to say about this position. Zero means don't ask. */
const relevance = ({ fen, lastMove, ply }, critical) => {
  const game = new Chess(fen);
  const isOpening = ply < OPENING_PLIES;
  const loose = loosePieces(game);
  const threats = urgentThreats(game);
  const attacked = lastMove?.to ? attackedFrom(game, lastMove.to) : [];
  const isForcing = checksIn(game).length + capturesIn(game).length > 0;
  const isQuiet = loose?.length === 0 && threats?.length === 0;
  const idle = isOpening ? 0.3 : 1;

  return {
    PF1: attacked.length > 0 ? 3 : idle,
    PF2: loose?.length > 0 ? 4 : idle,
    PF3: isForcing ? 3 : idle / 2,
    // Rarely: the advice is general, and beginners get little from it.
    PF4: pf4Candidates(game).size > 0 ? 0.5 : idle / 10,
    "PF4.5": threats?.length > 0 ? 3 : idle,
    PF5: isQuiet ? 2 : 0.5,
    PF6: isOpening || game.isCheck() ? 0 : critical ? 2 : 1,
    PF7: critical ? 3 : 2,
  };
};

/** Pick a key by weight. */
const draw = (weights, random) => {
  const entries = Object.entries(weights).filter(([, weight]) => weight > 0);
  const total = entries.reduce((sum, [, weight]) => sum + weight, 0);
  let left = random() * total;
  for (const [key, weight] of entries) {
    left -= weight;
    if (left < 0) return key;
  }
  return entries.at(-1)?.[0] ?? null;
};

const howMany = (critical, random) =>
  Number(draw(critical ? CRITICAL_ODDS : QUIET_ODDS, random)) + 1;

/**
 * Weigh every step for a position. The slow half of picking, and repeatable.
 * @param {object} context see {@link pickQuestions}
 * @returns {{critical: boolean, weights: Record<string, number>}} the odds
 */
export const weighSteps = (context) => {
  const critical = isCritical(context);
  const weights = relevance(context, critical);
  for (const step of ORDER) {
    weights[step] *= context.misses?.[step] ?? 1;
    if (context.recent?.includes(step)) weights[step] *= REPEAT_FACTOR;
  }
  return { critical, weights };
};

/**
 * Choose this turn's questions.
 * @param {object} context what is known when the turn starts
 * @param {string} context.fen the position, learner to move
 * @param {object|null} context.lastMove the opponent's last move
 * @param {number} context.ply half-moves played so far
 * @param {Array<object>} context.lines engine lines for the position
 * @param {number|null} [context.lastCp] the learner's score after their last move
 * @param {string[]} [context.recent] steps asked in the last two turns
 * @param {Record<string, number>} [context.misses] weight per step, 1 is normal
 * @param {() => number} [random] source of randomness
 * @param {object} [odds] from {@link weighSteps}, to reuse across draws
 * @returns {{questions: object[], verify: boolean}} questions to ask before the
 *   move, and whether to ask PF7 once a move is proposed
 */
export const pickQuestions = (
  context,
  random = Math.random,
  odds = weighSteps(context),
) => {
  const nothing = { questions: [], verify: false };
  // With one legal move there is nothing to decide, so nothing to ask.
  if (new Chess(context.fen).moves().length < 2) return nothing;

  const { critical } = odds;
  const weights = { ...odds.weights };
  const count = howMany(critical, random);
  const chosen = new Map();
  while (chosen.size < count) {
    const step = draw(weights, random);
    if (!step) break;
    weights[step] = 0;
    if (step === "PF7") {
      chosen.set(step, null);
      continue;
    }
    // Going through candidate moves one by one is a full turn on its own.
    if (step === "PF6" && chosen.size > 0) continue;
    const question = buildQuestion(step, { ...context, random });
    if (!question) continue;
    chosen.set(step, question);
    if (step === "PF6") break;
  }

  return {
    questions: ORDER.map((step) => chosen.get(step)).filter(Boolean),
    verify: chosen.has("PF7"),
  };
};
