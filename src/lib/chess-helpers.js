import { Chess } from "chess.js";

// ── Migrate old move history format (string[]) to new ({ san, fen, from, to }[]) ──
export const migrateMoveHistory = (moves) => {
  if (!moves || moves.length === 0) return [];
  if (typeof moves[0] !== "string") return moves;
  const g = new Chess();
  return moves.map((san) => {
    try {
      const move = g.move(san);
      if (!move) return { san, fen: g.fen(), from: null, to: null };
      return { san: move.san, fen: g.fen(), from: move.from, to: move.to };
    } catch {
      return { san, fen: g.fen(), from: null, to: null };
    }
  });
};

/**
 * Turn an `analyze()` result into what the evaluation bar shows.
 *
 * The engine scores from the side to move; the bar is always White's view, so
 * both centipawns and mate distances flip when Black is to move.
 * @param {object} result an `analyze()` result
 * @param {string} fen the position that was analyzed
 * @returns {{cp: number|null, mate: number|null}|null} White's view, or null when unscored
 */
export const toEvalScore = (result, fen) => {
  const sign = fen.split(" ")[1] === "b" ? -1 : 1;
  if (result?.isMate && result.mateIn) {
    return { cp: null, mate: sign * result.mateIn };
  }
  if (typeof result?.scoreCp === "number") {
    return { cp: sign * result.scoreCp, mate: null };
  }
  return null;
};
