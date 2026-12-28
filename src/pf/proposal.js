/**
 * A move the learner has proposed but not played.
 *
 * Everything here works from a FEN snapshot and returns plain data. The module
 * owns no board, so reading or pricing a proposal can never move a piece.
 *
 * Pure: no React, no I/O, no engine.
 */

import { Chess } from "chess.js";

import { candidateSpread, practicalLoss, verdictFor } from "@pf/verdict.js";

/**
 * The one-tap reasons a learner can give for a move.
 *
 * Optional, and **they never affect the verdict**: finding the right move for a
 * different but defensible reason is not playing a worse move.
 */
export const REASON_CHIPS = Object.freeze([
  { step: "PF2", label: "Keeps me safe" },
  { step: "PF3", label: "Check, capture or threat" },
  { step: "PF4", label: "Pawn break" },
  { step: "PF5", label: "Improves a piece" },
  { step: "PF6", label: "I calculated it" },
  { step: "PF7", label: "I checked their replies" },
]);

const REASON_STEPS = new Set(REASON_CHIPS.map((chip) => chip.step));

/** Whether a string is one of the reason chips. */
export const isReasonStep = (step) => REASON_STEPS.has(step);

/**
 * Parse a learner's typed candidate against a frozen position.
 *
 * Accepts SAN as written ("Bxf7+", "O-O", "exd5") or raw UCI ("f1b5",
 * "e7e8q"), because a learner mid-game types whichever is faster and being
 * strict about it would tax the prediction rather than the chess.
 *
 * The position is loaded fresh from the FEN every time, so nothing this
 * function is given can be mutated by it.
 * @param {string} fen the frozen position
 * @param {string} text what the learner typed
 * @returns {{uci: string, san: string}|null} the legal move, or null
 */
export const parseCandidate = (fen, text) => {
  const trimmed = (text ?? "").trim();
  if (!trimmed || !fen) return null;

  const asMove = (game, input) => {
    try {
      const move = game.move(input);
      return move
        ? {
            uci: `${move.from}${move.to}${move.promotion ?? ""}`,
            san: move.san,
          }
        : null;
    } catch {
      return null;
    }
  };

  // SAN first: "b4" is a legal pawn push, not a square name, and the learner
  // who typed it meant the move.
  const sanTry = asMove(new Chess(fen), trimmed);
  if (sanTry) return sanTry;

  if (/^[a-h][1-8][a-h][1-8][qrbn]?$/i.test(trimmed)) {
    const uci = trimmed.toLowerCase();
    return asMove(new Chess(fen), {
      from: uci.slice(0, 2),
      to: uci.slice(2, 4),
      promotion: uci[4],
    });
  }

  return null;
};

/** SAN for a UCI move in a position, or null when it is not legal there. */
export const uciToSan = (fen, uci) =>
  parseCandidate(fen, uci ?? "")?.san ?? null;

/**
 * Score a learner's prediction against the engine's candidates.
 *
 * Two cases, and the difference matters for honesty:
 *
 * - The predicted move **is** one of the MultiPV lines, so its rank and its
 *   loss are read straight off the same search that produced the answer. This
 *   is the exact case and needs no second opinion.
 * - It is **not**, which is the common case for a real mistake — the engine
 *   returned three lines and the learner played a fourth move. Then rank is
 *   only known to be worse than the last line returned, and the loss has to
 *   come from a separate evaluation of the position after the move. The caller
 *   supplies that as `afterCp`; without it the loss is honestly `null` rather
 *   than guessed.
 * @param {object} options inputs
 * @param {string} options.fen the frozen position
 * @param {string} options.playedUci the learner's predicted move, in UCI
 * @param {Array<object>} options.lines `analyze()` result lines
 * @param {number|null} [options.afterCp] evaluation after the played move, in
 *   the *mover's* perspective, for a move outside the returned lines
 * @returns {object} `{ rank, of, cpLoss, verdict, inSpread, bestUci, bestSan, playedSan, bestCp }`
 */
export const describePrediction = ({
  fen,
  playedUci,
  lines,
  afterCp = null,
}) => {
  const spread = candidateSpread(lines);
  const [best = null] = spread;
  const normalized = (playedUci ?? "").toLowerCase();
  const found = spread.find((c) => c.uci?.toLowerCase() === normalized) ?? null;

  const cpLoss = found
    ? found.cpLoss
    : best
      ? practicalLoss(best.cp, afterCp)
      : null;

  return {
    playedUci,
    playedSan: uciToSan(fen, playedUci),
    bestUci: best?.uci ?? null,
    bestSan: best?.uci ? uciToSan(fen, best.uci) : null,
    bestCp: best?.cp ?? null,
    inSpread: found !== null,
    rank: found?.rank ?? null,
    of: spread.length,
    cpLoss,
    verdict: verdictFor(cpLoss).label,
    matchedBest: Boolean(best?.uci && best.uci.toLowerCase() === normalized),
  };
};
