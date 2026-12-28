/**
 * Which PieceFirst step would have caught a mistake.
 *
 * Handbook Part XIV: training should be driven by error frequency, not by
 * random content. That needs mistakes tagged with something the coach can act
 * on, so each one gets the step of the protocol that would have caught it.
 *
 * The classifier is deliberately conservative and pure. It reads the position
 * before the move, the move played, and the engine's preferred move, and asks
 * which step of the protocol would have surfaced the problem:
 *
 * PF7 VERIFY  – the move you played hands over material to a simple capture.
 *               The blunder scan you skipped would have caught it.
 * PF2 SAFETY  – you already had a piece hanging and played something else.
 * PF3 FORCE   – the best move was a check or capture and you played neither.
 * PF6 CALCULATE – a forcing move was played, but the wrong one.
 * PF5 PIECEFIRST – no material involved: a quiet move that made the position
 *               worse, which is what the "improve the worst piece" step is for.
 *
 * PF1, PF4 and PF4.5 are never assigned. Failing to notice what changed, missing
 * a pawn break, or ignoring the opponent's plan are all real errors, but they are
 * not decidable from one position and one engine line, and a classifier that
 * guessed at them would poison the coaching it is supposed to steer.
 */

import { Chess } from "chess.js";

/** Rough piece values, only used to compare a capture against its capturer. */
const VALUE = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };

/** Steps this classifier can assign, in the order it tries them. */
export const FAILURE_STEPS = Object.freeze(["PF7", "PF2", "PF3", "PF6", "PF5"]);

const other = (color) => (color === "w" ? "b" : "w");

/**
 * Every piece of `color` that is attacked and worth more than its cheapest
 * attacker, or attacked and undefended.
 *
 * This is a complete answer to "which pieces are loose?", computed from the
 * board with no engine. It is not an answer to "am I safe?": it knows nothing
 * of mates, forks or pins.
 * @param {object} game a `chess.js` position
 * @param {"w"|"b"} color the side whose material to check
 * @returns {Array<{square: string, type: string, value: number}>} loose pieces
 */
export const looseMaterial = (game, color) => {
  const found = [];
  for (const [type, value] of Object.entries(VALUE)) {
    if (type === "k") continue;
    for (const square of game.findPiece({ type, color })) {
      const attackers = game.attackers(square, other(color));
      if (attackers.length === 0) continue;
      const defenders = game.attackers(square, color);
      const cheapestAttacker = Math.min(
        ...attackers.map((from) => VALUE[game.get(from)?.type ?? "p"]),
      );
      // Undefended, or worth more than whatever can take it.
      if (defenders.length === 0 || value > cheapestAttacker) {
        found.push({ square, type, value });
      }
    }
  }
  return found;
};

/** Whether a SAN move is a check or a capture. */
const isForcing = (san) => typeof san === "string" && /[x+#]/.test(san);

/**
 * Which PieceFirst step would have caught this mistake.
 *
 * Pure: everything it needs is in the arguments, so the whole rulebook is
 * testable without an engine or a database.
 * @param {{preFen: string, san: string, bestSan: string}} error the position,
 *   the move played and the engine's choice
 * @returns {string|null} a PF step key, or null when the entry is unusable
 */
export const classifyFailureStep = (error) => {
  if (!error?.preFen || !error?.san) return null;

  let before;
  let after;
  try {
    before = new Chess(error.preFen);
    after = new Chess(error.preFen);
    if (!after.move(error.san)) return null;
  } catch {
    return null;
  }

  const mover = before.turn();

  // PF7: the move you chose is the thing that loses material.
  const hangingAfter = looseMaterial(after, mover);
  const hangingBefore = looseMaterial(before, mover);
  const worstAfter = Math.max(0, ...hangingAfter.map((piece) => piece.value));
  const worstBefore = Math.max(0, ...hangingBefore.map((piece) => piece.value));
  if (worstAfter > worstBefore) return "PF7";

  // PF2: something was already hanging and you played elsewhere.
  if (worstBefore > 0 && worstAfter >= worstBefore) return "PF2";

  // PF3 / PF6: the engine wanted a forcing move.
  if (isForcing(error.bestSan)) {
    return isForcing(error.san) ? "PF6" : "PF3";
  }

  // Nothing material was at stake: a quiet move that made things worse.
  return "PF5";
};
