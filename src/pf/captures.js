const NAMES = { q: "queen", r: "rook", b: "bishop", n: "knight", p: "pawn" };

/**
 * What each side has taken, up to the move being shown. Counted from the moves,
 * not the board: a promoted pawn leaves the board without being captured.
 * @param {{history: Function}} game a chess.js game with its moves
 * @param {number|null} viewIndex the last move to count, or null for all of them
 * @returns {{white: string[], black: string[]}} piece letters, strongest first
 */
export const capturesBySide = (game, viewIndex = null) => {
  const taken = { white: [], black: [] };
  const moves = game.history({ verbose: true });
  for (const move of viewIndex === null
    ? moves
    : moves.slice(0, viewIndex + 1)) {
    if (move.captured) {
      taken[move.color === "w" ? "white" : "black"].push(move.captured);
    }
  }
  const order = Object.keys(NAMES);
  for (const side of Object.values(taken)) {
    side.sort((a, b) => order.indexOf(a) - order.indexOf(b));
  }
  return taken;
};

/** "Captured: queen, 2 pawns", or "Nothing captured yet". */
export const capturedText = (pieces) => {
  const parts = Object.entries(NAMES)
    .map(([letter, name]) => {
      const count = pieces.filter((piece) => piece === letter).length;
      if (count === 0) return null;
      return count === 1 ? name : `${count} ${name}s`;
    })
    .filter(Boolean);
  return parts.length > 0
    ? `Captured: ${parts.join(", ")}`
    : "Nothing captured yet";
};
