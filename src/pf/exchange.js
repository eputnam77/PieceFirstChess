/**
 * Captures on one square, played out to the end.
 *
 * Comparing a piece with its cheapest attacker misses one that is attacked
 * twice and defended once. This plays every capture and recapture instead. It
 * uses legal moves, so a pinned piece neither attacks nor defends.
 *
 * It looks at one square at a time and knows nothing of checks or threats
 * elsewhere. Pure; no engine.
 */

export const VALUE = Object.freeze({ p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 });

/** Cheapest first. Asks only the pieces that bear on the square, for speed. */
const cheapestCapture = (game, square) => {
  const attackers = game
    .attackers(square, game.turn())
    .sort((a, b) => VALUE[game.get(a).type] - VALUE[game.get(b).type]);
  for (const from of attackers) {
    const move = game
      .moves({ square: from, verbose: true })
      .find((option) => option.to === square);
    if (move) return move;
  }
  return null;
};

/** What the side to move nets from its best run of captures on `square`. */
const bestGain = (game, square) => {
  const move = cheapestCapture(game, square);
  return move ? Math.max(0, gainFrom(game, move)) : 0;
};

/**
 * What one capture nets, in pawns, once every recapture that pays is made.
 * Negative when it loses material.
 * @param {object} game a `chess.js` position; left as it was found
 * @param {object} move a verbose legal capture in it
 * @returns {number} the gain for the side making the capture
 */
export function gainFrom(game, move) {
  game.move({ from: move.from, to: move.to, promotion: move.promotion });
  const reply = bestGain(game, move.to);
  game.undo();
  return VALUE[move.captured] - reply;
}

/** Whether a capture wins something. Taking up the scale always does. */
const pays = (game, move) =>
  VALUE[move.captured] > VALUE[move.piece] || gainFrom(game, move) > 0;

/**
 * Pieces the side to move could win by capturing.
 * @param {object} game a `chess.js` position
 * @returns {Array<{square: string, type: string, value: number, by: object[]}>}
 *   most valuable first; `by` holds the captures that pay
 */
export const winnablePieces = (game) => {
  const found = new Map();
  const captures = game
    .moves({ verbose: true })
    // En passant lands beside its victim, and every promotion is one idea.
    .filter(
      (move) =>
        move.captured &&
        !move.isEnPassant() &&
        (!move.promotion || move.promotion === "q"),
    );
  for (const move of captures) {
    if (!pays(game, move)) continue;
    const entry = found.get(move.to) ?? {
      square: move.to,
      type: move.captured,
      value: VALUE[move.captured],
      by: [],
    };
    entry.by.push(move);
    found.set(move.to, entry);
  }
  return [...found.values()].sort((a, b) => b.value - a.value);
};
