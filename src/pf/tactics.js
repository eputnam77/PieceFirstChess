/**
 * Forks, pins and skewers, read from the board. For the coach's questions.
 *
 * These report geometry, not proof: a pinned piece may be well defended and a
 * fork may be answerable. Pure; no engine.
 */

const VALUE = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };

const STRAIGHT = [
  [0, 1],
  [0, -1],
  [1, 0],
  [-1, 0],
];
const DIAGONAL = [
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
];
const RAYS = { r: STRAIGHT, b: DIAGONAL, q: [...STRAIGHT, ...DIAGONAL] };

const pieces = (game) => game.board().flat().filter(Boolean);

/**
 * Pieces worth at least a knight that the piece on `square` attacks, when there
 * are two or more. Works whichever side is to move.
 * @param {object} game a `chess.js` position
 * @param {string} square the possibly forking piece
 * @returns {Array<{square: string, type: string}>} the targets, or []
 */
export const forkTargets = (game, square) => {
  const attacker = game.get(square);
  if (!attacker) return [];
  const targets = pieces(game).filter(
    (piece) =>
      piece.color !== attacker.color &&
      VALUE[piece.type] >= 3 &&
      game.attackers(piece.square, attacker.color).includes(square),
  );
  return targets.length < 2
    ? []
    : targets.map((target) => ({ square: target.square, type: target.type }));
};

/** The first two pieces a slider meets along one ray. */
const alongRay = (game, from, [fileStep, rankStep]) => {
  const found = [];
  let file = from.codePointAt(0) + fileStep;
  let rank = Number(from[1]) + rankStep;
  while (file >= 97 && file <= 104 && rank >= 1 && rank <= 8) {
    const square = `${String.fromCodePoint(file)}${rank}`;
    const piece = game.get(square);
    if (piece) found.push({ ...piece, square });
    if (found.length === 2) break;
    file += fileStep;
    rank += rankStep;
  }
  return found;
};

/**
 * Pins and skewers made by one side's bishops, rooks and queens.
 *
 * A pin has the less valuable piece in front; a skewer has a rook, queen or
 * king in front of something worth no more.
 * @param {object} game a `chess.js` position
 * @param {"w"|"b"} color the side doing the pinning
 * @returns {{pins: Array<object>, skewers: Array<object>}} each entry is
 *   `{ by, front, behind }`, all squares
 */
export const pinsAndSkewers = (game, color) => {
  const pins = [];
  const skewers = [];
  for (const slider of pieces(game)) {
    if (slider.color !== color || !RAYS[slider.type]) continue;
    for (const direction of RAYS[slider.type]) {
      const [front, behind] = alongRay(game, slider.square, direction);
      if (!behind || front.color === color || behind.color === color) continue;
      const entry = {
        by: slider.square,
        front: front.square,
        behind: behind.square,
      };
      if (VALUE[front.type] < VALUE[behind.type]) pins.push(entry);
      else if (VALUE[front.type] >= 5) skewers.push(entry);
    }
  }
  return { pins, skewers };
};
