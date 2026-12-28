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
