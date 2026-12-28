/**
 * Prices a proposed move: what it costs, and what the opponent does about it.
 *
 * Every score here is from the mover's side. The module is given engine output
 * and never asks for any, so it is pure.
 */

import { Chess } from "chess.js";

import { explainMove, materialWon } from "@pf/explain.js";
import { describePrediction, uciToSan } from "@pf/proposal.js";
import {
  candidateSpread,
  isAlreadyDecided,
  isError,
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
    return { cp: line.cp, mate: line.mateIn, replyPv: line.pv.slice(1) };
  }
  const [reply] = after?.lines ?? [];
  const cp = lineScoreCp(reply);
  if (cp === null) return { cp: null };
  return {
    cp: -cp,
    mate: reply.isMate ? -reply.mateIn : null,
    replyPv: reply.pv,
  };
};

/** A piece, as opposed to a pawn. */
const PIECE_VALUE = 3;

/**
 * Whether a move makes a lost game worse in a way worth stopping for: it loses
 * a piece or walks into mate, and a better move doesn't.
 */
const isAvoidableLoss = ({ verdict, outcome, reply }) =>
  isError(verdict) &&
  outcome.cp < 0 &&
  (outcome.mate < 0 || (materialWon(reply)?.net ?? 0) >= PIECE_VALUE);

/**
 * Price one proposed move.
 * @param {object} options inputs
 * @param {string} options.fen the position before the move
 * @param {{uci: string, san: string}} options.move the proposed move
 * @param {Array<object>} options.lines engine lines for `fen`
 * @param {object|null} [options.after] engine result for the position after the
 *   move, needed only when `lines` does not include it
 * @param {object|null} [options.lastMove] the opponent's move before it
 * @param {string|null} [options.ending] result of {@link endingAfter}
 * @returns {object} the priced move; `cpLoss` is null when it can't be priced
 */
export const priceMove = ({
  fen,
  move,
  lines,
  after = null,
  ending = null,
  lastMove = null,
}) => {
  const line = ending ? null : lineFor(lines, move.uci);
  const outcome = outcomeOf({ line, after, ending });
  const played = new Chess(fen);
  const isOnlyMove = played.moves().length === 1;
  const made = played.move(move.san);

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

  const [best] = candidateSpread(lines);
  const [replyUci = null] = outcome.replyPv ?? [];
  // The same facts from the opponent's side, for what they do about it.
  const reply = {
    fen: played.fen(),
    pv: outcome.replyPv,
    cp: outcome.cp === null ? null : -outcome.cp,
    mate: outcome.mate ? -outcome.mate : null,
    previous: made,
    isLearner: false,
  };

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
    changesNothing:
      isAlreadyDecided(prediction.bestCp, outcome.cp) &&
      !isAvoidableLoss({ verdict: prediction.verdict, outcome, reply }),
    /** What the best move does, and what the reply does: `{ text, term }`. */
    bestIdea: best
      ? explainMove({
          fen,
          pv: best.pv,
          cp: best.cp,
          mate: best.mateIn,
          previous: lastMove,
        })
      : null,
    /** What this move does. The same as `bestIdea` when it is the best. */
    idea: explainMove({
      fen,
      pv: [move.uci, ...(outcome.replyPv ?? [])],
      cp: outcome.cp,
      mate: outcome.mate,
      previous: lastMove,
    }),
    replyIdea: replyUci ? explainMove(reply) : null,
    /** Engine lines for the position after the move, when it was searched. */
    replyLines: after?.lines ?? null,
    replyUci,
    replySan: replyUci ? uciToSan(played.fen(), replyUci) : null,
  };
};
