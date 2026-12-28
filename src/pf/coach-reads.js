/**
 * The searches behind the coach, one function for each thing it needs to know.
 *
 * Each is given `analyze(fen, useCase, moves?)`, which runs a named budget and
 * resolves to engine lines. The app passes its engine; `tools/coach-audit.js`
 * passes its own, so the audit measures the coach that learners play against.
 */

import { Chess } from "chess.js";

import { bestMovesFor, movesToConfirm } from "@pf/best-moves.js";
import { endingAfter, lineFor, priceMove } from "@pf/move-check.js";
import { movesToWeigh } from "@pf/questions.js";

const lastMoveOf = (pgn) => {
  const game = new Chess();
  game.loadPgn(pgn);
  return game.history({ verbose: true }).at(-1) ?? null;
};

/** The learner's position, at the start of the turn. */
export const readTurn = (analyze, fen) => analyze(fen, "turnRead");

/**
 * Price a proposal. Searches again only if the first search missed the move, or
 * if there is a prediction of the reply to judge.
 */
export const checkMove = async (
  analyze,
  { fen, pgn, move, lines, needsReplies = false },
) => {
  const ending = endingAfter(pgn, move.san);
  let after = null;
  const isKnown = lineFor(lines, move.uci) && !needsReplies;
  if (!ending && lines.length > 0 && !isKnown) {
    const next = new Chess(fen);
    next.move(move.san);
    after = {
      lines: await analyze(
        next.fen(),
        needsReplies ? "replyRead" : "moveCheck",
      ),
    };
  }
  return priceMove({
    fen,
    move,
    lines,
    after,
    ending,
    lastMove: lastMoveOf(pgn),
  });
};

/** The moves to show a learner who asks for the best ones. */
export const readBestMoves = async (analyze, { fen, pgn, lines }) => {
  const moves = movesToConfirm(lines);
  if (moves.length === 0) return [];
  const confirmed = await analyze(fen, "bestMoves", moves);
  return bestMovesFor({ fen, lines, confirmed, lastMove: lastMoveOf(pgn) });
};

/** What the engine must say before the answer to `question` can be judged. */
export const readForQuestion = (analyze, question) => {
  if (question.kind === "reply") return analyze(question.fen, "replyRead");
  const moves = movesToWeigh(question);
  return moves.length > 0
    ? analyze(question.fen, "adviceRead", moves)
    : Promise.resolve([]);
};
