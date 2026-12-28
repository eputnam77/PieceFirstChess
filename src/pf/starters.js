/**
 * "Where do I start?": a few pieces worth a look, for a learner who is stuck.
 *
 * One of them has the engine's best move, but nothing says which. The rest are
 * the engine's other choices, then pieces that stand out on the board. They
 * come in board order, each with a fact about it, and never alone if another
 * piece can move. Pure and repeatable: asking twice shows the same pieces.
 */

import { Chess } from "chess.js";

import { pf5Rungs } from "@pf/candidates.js";
import { loosePieces } from "@pf/questions.js";
import { candidateSpread } from "@pf/verdict.js";

/** Always this many when possible, so the number says nothing either. */
export const STARTER_COUNT = 3;
/** The engine's other choices count only this close to its best, in centipawns. */
const WORTH_A_LOOK_CP = 100;

const NAME = {
  p: "Pawn",
  n: "Knight",
  b: "Bishop",
  r: "Rook",
  q: "Queen",
  k: "King",
};
const CENTER = new Set(["d4", "e4", "d5", "e5"]);

/** Facts that make a piece stand out, most pressing first. */
const FACTS = [
  { weight: 5, text: "could be taken", fits: ({ isLoose }) => isLoose },
  {
    weight: 4,
    text: "can take something",
    fits: ({ moves }) => moves.some((move) => move.captured),
  },
  {
    weight: 3,
    text: "can give check",
    fits: ({ moves }) => moves.some((move) => /[+#]/.test(move.san)),
  },
  {
    weight: 3,
    text: "can castle",
    fits: ({ moves }) => moves.some((move) => move.san.startsWith("O-O")),
  },
  {
    weight: 3,
    text: "is still on its starting square",
    fits: ({ type, isHome }) => isHome && "nb".includes(type),
  },
  {
    weight: 2,
    text: "can move into the center",
    fits: ({ moves }) => moves.some((move) => CENTER.has(move.to)),
  },
];

/** What can be said about one piece. There is always something. */
const factAbout = (piece) => {
  const fact = FACTS.find(({ fits }) => fits(piece));
  if (fact) return fact;
  const count = new Set(piece.moves.map((move) => move.to)).size;
  return {
    weight: 1,
    text: `can go to ${count} ${count === 1 ? "square" : "squares"}`,
  };
};

/**
 * Choose the pieces to point at.
 * @param {string} fen the position, learner to move
 * @param {Array<object>} [lines] engine lines for it; without them only the
 *   board is used
 * @returns {Array<{square: string, name: string, fact: string}>} up to
 *   {@link STARTER_COUNT} pieces, in board order
 */
export const startersFor = (fen, lines = []) => {
  const game = new Chess(fen);
  const loose = new Set((loosePieces(game) ?? []).map(({ square }) => square));
  const { moves: developing } = pf5Rungs(game).find(
    ({ rung }) => rung === "undeveloped",
  );

  const pieces = new Map();
  for (const move of game.moves({ verbose: true })) {
    const piece = pieces.get(move.from) ?? {
      square: move.from,
      type: move.piece,
      moves: [],
      isLoose: loose.has(move.from),
      isHome: developing.has(move.san),
    };
    piece.moves.push(move);
    pieces.set(move.from, piece);
  }
  const known = [...pieces.values()].map((piece) => ({
    ...piece,
    ...factAbout(piece),
  }));

  const engineChoices = candidateSpread(lines)
    .filter(({ cpLoss }) => cpLoss <= WORTH_A_LOOK_CP)
    .map(({ uci }) => uci.slice(0, 2));
  const standouts = known
    .toSorted((a, b) => b.weight - a.weight || a.square.localeCompare(b.square))
    .map(({ square }) => square);
  const chosen = [...new Set([...engineChoices, ...standouts])].slice(
    0,
    STARTER_COUNT,
  );

  return known
    .filter(({ square }) => chosen.includes(square))
    .toSorted((a, b) => a.square.localeCompare(b.square))
    .map(({ square, type, text }) => ({
      square,
      name: `${NAME[type]} on ${square}`,
      fact: text,
    }));
};
