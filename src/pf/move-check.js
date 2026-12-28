/**
 * Prices a proposed move: what it costs, and what the opponent does about it.
 *
 * Every score here is from the mover's side. The module is given engine output
 * and never asks for any, so it is pure.
 */

import { Chess } from "chess.js";

import { describePrediction, uciToSan } from "@pf/proposal.js";
import {
  candidateSpread,
  isAlreadyDecided,
  lineScoreCp,
  MATE_SCORE_CP,
} from "@pf/verdict.js";

/**
 * How the game ends if this move is played, or null if it goes on.
 *
 * Takes the PGN rather than a FEN because a draw by repetition depends on the
 * earlier positions.
 * @param {string} pgn the game so far
 * @param {string} san the proposed move
 * @returns {"checkmate"|"stalemate"|"draw"|null} the ending
 */
export const endingAfter = (pgn, san) => {
  const game = new Chess();
  game.loadPgn(pgn);
  game.move(san);
  if (game.isCheckmate()) return "checkmate";
  if (game.isStalemate()) return "stalemate";
  return game.isGameOver() ? "draw" : null;
};

/** The returned line that starts with this move, if there is one. */
export const lineFor = (lines, uci) =>
  candidateSpread(lines).find((line) => line.uci === uci) ?? null;

/** Score, mate distance and best reply, from whichever source has them. */
const outcomeOf = ({ line, after, ending }) => {
  if (ending === "checkmate") return { cp: MATE_SCORE_CP };
  if (ending) return { cp: 0 };
  if (line) {
    return { cp: line.cp, mate: line.mateIn, reply: line.pv[1] };
  }
  const [reply] = after?.lines ?? [];
  const cp = lineScoreCp(reply);
  if (cp === null) return { cp: null };
  return {
    cp: -cp,
    mate: reply.isMate ? -reply.mateIn : null,
    reply: reply.pv?.[0],
  };
};

/**
 * Price one proposed move.
 * @param {object} options inputs
 * @param {string} options.fen the position before the move
 * @param {{uci: string, san: string}} options.move the proposed move
 * @param {Array<object>} options.lines engine lines for `fen`
 * @param {object|null} [options.after] engine result for the position after the
 *   move, needed only when `lines` does not include it
 * @param {string|null} [options.ending] result of {@link endingAfter}
 * @returns {object} the priced move; `cpLoss` is null when it can't be priced
 */
export const priceMove = ({
  fen,
  move,
  lines,
  after = null,
  ending = null,
}) => {
  const line = ending ? null : lineFor(lines, move.uci);
  const outcome = outcomeOf({ line, after, ending });
  const played = new Chess(fen);
  const isOnlyMove = played.moves().length === 1;
  played.move(move.san);

  const prediction = describePrediction({
    fen,
    playedUci: move.uci,
    // An ending is certain; the engine's estimate of the same move is not.
    lines: ending
      ? lines.filter((candidate) => candidate.pv?.[0] !== move.uci)
      : lines,
    afterCp: outcome.cp,
  });
  // Mate on the board can't be improved on, even if it is the only good line.
  const isMate = ending === "checkmate";

  return {
    uci: move.uci,
    san: move.san,
    ending,
    isOnlyMove,
    cp: outcome.cp,
    mate: outcome.mate ?? null,
    cpLoss: isMate || isOnlyMove ? 0 : prediction.cpLoss,
    verdict: isMate || isOnlyMove ? "Brilliant" : prediction.verdict,
    isBest: isMate || isOnlyMove || prediction.matchedBest,
    bestUci: prediction.bestUci,
    bestSan: prediction.bestSan,
    bestCp: prediction.bestCp,
    changesNothing: isAlreadyDecided(prediction.bestCp, outcome.cp),
    /** Engine lines for the position after the move, when it was searched. */
    replyLines: after?.lines ?? null,
    replyUci: outcome.reply ?? null,
    replySan: outcome.reply ? uciToSan(played.fen(), outcome.reply) : null,
  };
};
