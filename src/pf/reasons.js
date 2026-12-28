/**
 * What a quiet move is for: "puts your rook on an open file".
 *
 * Said only of the learner's own moves and the better ones they had. Like the
 * phrases in `explain.js`, each is a claim with a test on the board, and when
 * none passes nothing is said. `explain.js` builds the context they read.
 */

import { VALUE, winnablePieces } from "@pf/exchange.js";

const NAME = {
  p: "pawn",
  n: "knight",
  b: "bishop",
  r: "rook",
  q: "queen",
  k: "king",
};
/** A piece, as opposed to a pawn. */
const PIECE_VALUE = 3;
/** With no more than this many pieces left, not counting kings, it is an endgame. */
const ENDGAME_PIECES = 6;
/** Fewer moves than this is boxed in, and this many more is a real change. */
const BOXED_IN = 3;
const MORE_MOVES = 3;
/** Ahead by this much, trading pieces makes winning simpler. */
const CLEARLY_AHEAD = 3;

const other = (color) => (color === "w" ? "b" : "w");
const piecesOf = (game) => game.board().flat().filter(Boolean);
const fileOf = (square) => square.codePointAt(0);
const rankOf = (square) => Number(square[1]);
/** How far a pawn has come: 2 at home, 7 one step from promoting. */
const advanceOf = (square, color) =>
  color === "w" ? rankOf(square) : 9 - rankOf(square);

const matesIn = (game) =>
  game?.moves({ verbose: true }).filter(({ san }) => san.endsWith("#")) ?? [];

const isPassed = (game, square, color) =>
  !piecesOf(game).some(
    (piece) =>
      piece.type === "p" &&
      piece.color !== color &&
      Math.abs(fileOf(piece.square) - fileOf(square)) <= 1 &&
      advanceOf(piece.square, color) > advanceOf(square, color),
  );

const pawnsOnFile = (game, square) =>
  piecesOf(game).filter(
    (piece) => piece.type === "p" && piece.square[0] === square[0],
  );

const isEndgame = (game) =>
  piecesOf(game).filter(({ type }) => !"pk".includes(type)).length <=
  ENDGAME_PIECES;

/** How many moves the piece on `square` has, for the side to move. */
const mobility = (game, square) =>
  new Set(game.moves({ square, verbose: true }).map(({ to }) => to)).size;

const toCenter = (square) =>
  Math.abs(fileOf(square) - 100.5) + Math.abs(rankOf(square) - 4.5);

// ── Safety ───────────────────────────────────────────────────────────────────

const stopsMate = ({ skipped, after }) =>
  matesIn(skipped).length > 0 &&
  matesIn(after).length === 0 && { text: "stops checkmate" };

/** What they could win before, and can't now. Null while anything worse hangs. */
const rescue = (isWanted) => (context) => {
  const { skipped, theirChances, move, mine, danger } = context;
  if (!skipped) return null;
  const left = Math.max(0, ...theirChances.map(({ value }) => value));
  const saved = danger.find(
    ({ square, value }) =>
      isWanted(value) &&
      value > left &&
      !theirChances.some((chance) => chance.square === square),
  );
  if (!saved) return null;
  const name = `${mine} ${NAME[saved.type]}`;
  if (saved.square === move.from) {
    return { text: `moves ${name} out of danger` };
  }
  return {
    text:
      saved.value >= PIECE_VALUE
        ? `keeps ${name} safe`
        : `protects ${name} on ${saved.square}`,
  };
};

// ── Attack ───────────────────────────────────────────────────────────────────

/** Something this piece could take next, that it couldn't before. */
const attacks = (isWanted) => (context) => {
  const { again, before, move, isSafe, theirs } = context;
  if (!again || !isSafe) return null;
  const old = new Set(winnablePieces(before).map(({ square }) => square));
  const target = winnablePieces(again).find(
    ({ square, value, by }) =>
      isWanted(value) &&
      !old.has(square) &&
      by.some(({ from }) => from === move.to),
  );
  if (!target) return null;
  const where = target.value < PIECE_VALUE ? ` on ${target.square}` : "";
  return { text: `attacks ${theirs} ${NAME[target.type]}${where}` };
};

const isPiece = (value) => value >= PIECE_VALUE;
const isPawn = (value) => value < PIECE_VALUE;

/** An even trade that has been completed in the engine's line. */
const trade = (context) => {
  const { move, reply, balance, mine, theirs } = context;
  const isEven =
    move.captured &&
    reply?.captured &&
    reply.to === move.to &&
    VALUE[move.captured] === VALUE[move.piece];
  if (!isEven) return null;
  const what =
    move.piece === move.captured
      ? `trades ${NAME[move.piece]}s`
      : `trades ${mine} ${NAME[move.piece]} for ${theirs} ${NAME[move.captured]}`;
  return {
    text: balance >= CLEARLY_AHEAD ? `${what} while you're ahead` : what,
  };
};

/** A pawn that attacks one of theirs, where it can afford to stand. */
const challengesPawn = ({ after, move, isSafe, theirs }) => {
  if (move.piece !== "p" || move.captured || !isSafe) return null;
  const target = after
    .findPiece({ type: "p", color: other(move.color) })
    .find((square) => after.attackers(square, move.color).includes(move.to));
  return target && { text: `challenges ${theirs} pawn on ${target}` };
};

/** How a check is answered, when it isn't by running away. */
const answersCheck = ({ before, move, theirs }) => {
  if (!before.isCheck() || move.piece === "k") return null;
  const [king] = before.findPiece({ type: "k", color: move.color });
  const checkers = before.attackers(king, other(move.color));
  return checkers.includes(move.to)
    ? { text: `takes ${theirs} ${NAME[move.captured]}, which was giving check` }
    : { text: "blocks the check" };
};

// ── Improving ────────────────────────────────────────────────────────────────

const castles = ({ move, mine }) =>
  (move.isKingsideCastle() || move.isQueensideCastle()) && {
    text: `gets ${mine} king to safety`,
  };

/** Where each piece starts. One that has wandered back is not developing. */
const HOME_FILES = { n: "bg", b: "cf" };

const develops = ({ move, isSafe }) =>
  isSafe &&
  HOME_FILES[move.piece]?.includes(move.from[0]) &&
  move.from[1] === (move.color === "w" ? "1" : "8") &&
  move.to[1] !== move.from[1] && {
    text: `develops a ${NAME[move.piece]}`,
    term: "develops",
  };

const takesCenter = ({ move, isSafe }) =>
  isSafe &&
  move.piece === "p" &&
  !move.captured &&
  ["d4", "e4", "d5", "e5"].includes(move.to) && {
    text: "takes space in the center",
  };

const passedPawn = ({ before, after, move, isSafe, mine }) => {
  if (move.piece !== "p" || move.promotion || !isSafe) return null;
  if (!isPassed(after, move.to, move.color)) return null;
  return isPassed(before, move.from, move.color)
    ? { text: `pushes ${mine} passed pawn`, term: "passed" }
    : { text: "makes a passed pawn", term: "passed" };
};

const openFile = ({ before, after, move, isSafe, mine }) => {
  if (move.piece !== "r" || !isSafe || move.from[0] === move.to[0]) return null;
  const isOpen = (game, square) => pawnsOnFile(game, square).length === 0;
  return (
    isOpen(after, move.to) &&
    !isOpen(before, move.from) && {
      text: `puts ${mine} rook on an open file`,
      term: "open file",
    }
  );
};

const kingJoinsIn = ({ before, move, mine }) =>
  move.piece === "k" &&
  !before.isCheck() &&
  isEndgame(before) &&
  toCenter(move.to) < toCenter(move.from) && {
    text: `brings ${mine} king toward the center`,
  };

/** A rook or bishop that was shut in, and now isn't. The queen can wait. */
const opensPath = ({ before, again, move, mine }) => {
  if (!again || before.isCheck()) return null;
  const freed = piecesOf(again)
    .filter(
      ({ square, type, color }) =>
        color === move.color && "br".includes(type) && square !== move.to,
    )
    .toSorted((a, b) => VALUE[a.type] - VALUE[b.type])
    .find(({ square }) => {
      const had = mobility(before, square);
      return had < BOXED_IN && mobility(again, square) >= had + MORE_MOVES;
    });
  return freed && { text: `opens a path for ${mine} ${NAME[freed.type]}` };
};

/** A pawn beside the center that guards a square in it. */
const watchesCenter = ({ before, after, move, isSafe }) => {
  if (move.piece !== "p" || move.captured || !isSafe || isEndgame(before)) {
    return null;
  }
  const square = ["d5", "e5", "d4", "e4"]
    .toSorted((a, b) => advanceOf(b, move.color) - advanceOf(a, move.color))
    .find((center) => after.attackers(center, move.color).includes(move.to));
  return square && { text: `helps control ${square}` };
};

/** A square one of their knights or bishops could safely use, and now can't. */
const keepsOff = ({ skipped, after, move, isSafe, theirs }) => {
  if (move.piece !== "p" || move.captured || !skipped || !isSafe) return null;
  const isGuarded = (square) =>
    after.attackers(square, move.color).includes(move.to);
  const visitor = skipped.moves({ verbose: true }).find(
    ({ piece, to, from, captured }) =>
      "nb".includes(piece) &&
      !captured &&
      isGuarded(to) &&
      // On our half, where it would have been a nuisance.
      advanceOf(to, move.color) <= 4 &&
      skipped.attackers(to, move.color).length === 0 &&
      after.get(from)?.type === piece,
  );
  return (
    visitor && {
      text: `keeps ${theirs} ${NAME[visitor.piece]} off ${visitor.to}`,
    }
  );
};

/** A castled king shut in by its own pawns, while they have a rook or queen. */
const escapeSquare = ({ before, again, move, mine }) => {
  if (move.piece !== "p" || !again || before.isCheck()) return null;
  const [king] = before.findPiece({ type: "k", color: move.color });
  const isHome = rankOf(king) === (move.color === "w" ? 1 : 8);
  /** Ways off the back rank, where a rook or queen could mate it. */
  const exits = (game) =>
    game
      .moves({ square: king, verbose: true })
      .filter(({ to }) => to[1] !== king[1]).length;
  const hasHeavy = piecesOf(before).some(
    ({ type, color }) => color !== move.color && "rq".includes(type),
  );
  return (
    isHome &&
    hasHeavy &&
    !"de".includes(king[0]) &&
    exits(before) === 0 &&
    exits(again) > 0 && { text: `gives ${mine} king an escape square` }
  );
};

/** Two rooks on one file with nothing between them. */
const doublesRooks = ({ after, move, isSafe, mine }) =>
  move.piece === "r" &&
  isSafe &&
  move.from[0] !== move.to[0] &&
  after
    .findPiece({ type: "r", color: move.color })
    .some(
      (square) =>
        square !== move.to &&
        square[0] === move.to[0] &&
        after.attackers(square, move.color).includes(move.to),
    ) && { text: `doubles ${mine} rooks on the ${move.to[0]}-file` };

/** A new guard for something they attack at least as often as it is guarded. */
const backsUp = ({ before, after, move, isSafe, mine }) => {
  if (!isSafe || before.isCheck()) return null;
  const them = other(move.color);
  const target = piecesOf(after).find(({ square, type, color }) => {
    if (color !== move.color || "qk".includes(type) || square === move.to) {
      return false;
    }
    const attackers = after.attackers(square, them).length;
    const guards = before.attackers(square, move.color);
    return (
      attackers > 0 &&
      guards.length <= attackers &&
      !guards.includes(move.from) &&
      after.attackers(square, move.color).includes(move.to)
    );
  });
  return (
    target && {
      text: `backs up ${mine} ${NAME[target.type]} on ${target.square}`,
    }
  );
};

const moreActive = ({ before, again, move, isSafe, mine }) =>
  "nbrq".includes(move.piece) &&
  !move.captured &&
  again &&
  isSafe &&
  !before.isCheck() &&
  mobility(again, move.to) >= mobility(before, move.from) + MORE_MOVES && {
    text: `gives ${mine} ${NAME[move.piece]} more squares`,
  };

/** The most important first. Each gives `{ text, term? }`, or something falsy. */
export const quietIdeas = [
  stopsMate,
  rescue(isPiece),
  answersCheck,
  attacks(isPiece),
  castles,
  develops,
  trade,
  takesCenter,
  passedPawn,
  rescue(isPawn),
  attacks(isPawn),
  openFile,
  doublesRooks,
  challengesPawn,
  kingJoinsIn,
  opensPath,
  watchesCenter,
  escapeSquare,
  keepsOff,
  backsUp,
  moreActive,
];
