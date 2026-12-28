/**
 * What a move does, in a few words: "forks your king and rook", "wins a knight".
 *
 * Every phrase is a claim, so each has a test it must pass. Winning material
 * needs the engine's line to win it and the engine's score to agree. A fork or
 * pin needs the piece making it to be safe. When nothing passes, there is no
 * phrase: saying less is better than guessing.
 *
 * Pure: it is given engine output and never asks for any.
 */

import { Chess } from "chess.js";

import { withTurnFlipped } from "@pf/candidates.js";
import { VALUE, winnablePieces } from "@pf/exchange.js";
import { forkTargets, pinsAndSkewers } from "@pf/tactics.js";

const NAME = {
  p: "pawn",
  n: "knight",
  b: "bishop",
  r: "rook",
  q: "queen",
  k: "king",
};

/** Said once, the first time the coach uses the word. */
export const TERMS = Object.freeze({
  fork: "A fork is one piece attacking two things at once.",
  pin: "A pinned piece can't move without exposing a more valuable one behind it.",
  skewer:
    "A skewer attacks a valuable piece. When it moves, the one behind it is lost.",
  develops: "To develop a piece is to bring it off its starting square.",
});

/** Lines are followed this far at most; later moves are too speculative. */
const MAX_LINE_PLIES = 8;
/** The engine's score may trail the material count by this much, no more. */
const COMPENSATION_CP = 200;
/** Far ahead, scores stop keeping up with the count, so this is enough. */
const CLEARLY_WINNING_CP = 500;
/** A piece, as opposed to a pawn. */
const PIECE_VALUE = 3;

const play = (game, uci) => {
  try {
    return game.move({
      from: uci.slice(0, 2),
      to: uci.slice(2, 4),
      promotion: uci[4],
    });
  } catch {
    return null;
  }
};

const balanceFor = (game, color) => {
  let sum = 0;
  for (const piece of game.board().flat()) {
    if (piece && piece.type !== "k") {
      sum += piece.color === color ? VALUE[piece.type] : -VALUE[piece.type];
    }
  }
  return sum;
};

/** Remove pairs of equal value: a knight for a bishop is a trade. */
const cancelTrades = (taken, given) => {
  const left = [...given];
  const won = taken.filter((type) => {
    const match = left.findIndex((other) => VALUE[other] === VALUE[type]);
    if (match !== -1) left.splice(match, 1);
    return match === -1;
  });
  return { won, lost: left };
};

/**
 * Material the side to move wins along an engine line.
 *
 * The line is followed until the captures stop. A capture still waiting on the
 * last square is counted as made, so the line can't end at a flattering moment.
 * @param {object} options inputs
 * @param {string} options.fen the position
 * @param {string[]} options.pv the engine's line, in UCI
 * @param {number|null} options.cp the engine's score for the side to move
 * @param {object|null} [options.previous] the move just made, `{ to, captured }`
 * @returns {{net: number, won: string[], lost: string[], promoted: boolean}|null}
 *   null when nothing is won, or the engine doesn't agree
 */
export const materialWon = ({ fen, pv, cp, previous = null }) => {
  if (!pv?.length || cp === null || cp === undefined) return null;
  const game = new Chess(fen);
  const mover = game.turn();
  const start = balanceFor(game, mover);
  const taken = [];
  const given = [];
  let promoted = false;
  let last = null;

  // Taking back is half of a trade that has already begun.
  const isRecapture = previous?.captured && pv[0].slice(2, 4) === previous.to;
  if (isRecapture) given.push(previous.captured);

  for (const [index, uci] of pv.slice(0, MAX_LINE_PLIES).entries()) {
    const target = game.get(uci.slice(2, 4));
    if (index >= 2 && !target) break;
    const move = play(game, uci);
    if (!move) break;
    if (move.captured) {
      (move.color === mover ? taken : given).push(move.captured);
    }
    promoted ||= Boolean(move.promotion);
    last = move;
  }
  if (!last) return null;

  const pending =
    game.turn() === mover
      ? 0
      : (winnablePieces(game).find(({ square }) => square === last.to)?.value ??
        0);
  const end = balanceFor(game, mover) - pending;
  const net = end - start - (isRecapture ? VALUE[previous.captured] : 0);
  if (net <= 0 || pending > 0) return null;
  const expected = Math.min(end * 100 - COMPENSATION_CP, CLEARLY_WINNING_CP);
  if (cp < expected) return null;
  return { net, ...cancelTrades(taken, given), promoted };
};

/** "your king and rook", or "the king and rook" when it is the opponent's. */
const listPieces = (types, owner) =>
  `${owner} ${types
    .toSorted((a, b) => VALUE[b] - VALUE[a])
    .map((type) => NAME[type])
    .join(" and ")}`;

const materialText = ({ net, won, lost, promoted }, isLearner) => {
  const article = isLearner ? "a" : "your";
  const isPlain = !promoted && won.length === 1;
  if (isPlain && lost.length === 0) {
    const only = won[0] === "q" && isLearner ? "the" : article;
    return `wins ${won[0] === "p" ? "a" : only} ${NAME[won[0]]}`;
  }
  if (isPlain && lost.length === 1 && VALUE[won[0]] > VALUE[lost[0]]) {
    return `wins ${won[0] === "q" && isLearner ? "the" : article} ${NAME[won[0]]} for a ${NAME[lost[0]]}`;
  }
  if (!promoted && lost.length === 0 && won.every((type) => type === "p")) {
    return won.length === 2 ? "wins two pawns" : "wins several pawns";
  }
  return net >= 2 ? "wins material" : null;
};

/** Everything the phrases below look at. */
const describe = ({ fen, pv, cp, mate, previous, isLearner }) => {
  const before = new Chess(fen);
  const after = new Chess(fen);
  const move = play(after, pv[0]);
  if (!move) return null;
  // With the opponent to move, what can they win? And with a free move, we?
  const theirChances = after.isGameOver() ? [] : winnablePieces(after);
  return {
    before,
    after,
    move,
    cp,
    mate,
    isLearner,
    theirs: isLearner ? "their" : "your",
    mine: isLearner ? "your" : "their",
    material: materialWon({ fen, pv, cp, previous }),
    previous,
    theirChances,
    isSafe: !theirChances.some(({ square }) => square === move.to),
    // Neither makes sense in check: the king would be there for the taking.
    again:
      after.isGameOver() || after.isCheck()
        ? null
        : withTurnFlipped(after.fen()),
    skipped: before.isCheck() ? null : withTurnFlipped(fen),
  };
};

const matesIn = (game) =>
  game?.moves({ verbose: true }).filter(({ san }) => san.endsWith("#")) ?? [];

const fork = ({ after, move, isSafe, again, theirs }) => {
  if (!isSafe) return null;
  const winnable = new Set(
    (again ? winnablePieces(again) : [])
      .filter(({ by }) => by.some(({ from }) => from === move.to))
      .map(({ square }) => square),
  );
  // In check there is no "again" to ask, so go by value alone.
  const isReal = ({ square, type }) =>
    type === "k" || winnable.has(square) || VALUE[type] > VALUE[move.piece];
  const targets = forkTargets(after, move.to).filter((target) =>
    isReal(target),
  );
  if (targets.length !== 2) return null;
  return {
    text: `forks ${listPieces(
      targets.map(({ type }) => type),
      theirs,
    )}`,
    term: "fork",
  };
};

const line = (kind, verb) => (context) => {
  const { before, after, move, isSafe, theirs } = context;
  if (!isSafe) return null;
  const old = new Set(
    pinsAndSkewers(before, move.color)[kind].map(({ front }) => front),
  );
  const found = pinsAndSkewers(after, move.color)[kind].find(
    ({ by, front, behind }) =>
      by === move.to &&
      !old.has(front) &&
      VALUE[after.get(front).type] >= PIECE_VALUE &&
      VALUE[after.get(behind).type] >= PIECE_VALUE &&
      // Only a king or queen behind makes it worth a name.
      (kind === "skewers" || VALUE[after.get(behind).type] >= VALUE.q),
  );
  if (!found) return null;
  const front = NAME[after.get(found.front).type];
  const behind = NAME[after.get(found.behind).type];
  return kind === "pins"
    ? { text: `${verb} ${theirs} ${front} to the ${behind}`, term: "pin" }
    : { text: `${verb} ${theirs} ${front} and ${behind}`, term: "skewer" };
};

const material = ({ material: gain, isLearner }) => {
  const text = gain && materialText(gain, isLearner);
  return text ? { text } : null;
};

/** Taking back comes before cleverer reasons, because it is the plain one. */
const takeBack = ({ move, previous, isLearner }) =>
  isLearner &&
  move.captured &&
  previous?.captured &&
  previous.to === move.to && {
    text: `takes back the ${NAME[move.captured]}`,
  };

/** The most important first. Each gives `{ text, term? }`, or null. */
const ideas = [
  ({ after }) => after.isCheckmate() && { text: "is checkmate" },
  ({ mate }) => mate > 0 && { text: `forces checkmate in ${mate}` },
  takeBack,
  // Taking a piece outright needs no cleverer name.
  (context) =>
    context.move.captured && context.material?.net >= PIECE_VALUE
      ? material(context)
      : null,
  fork,
  line("skewers", "skewers"),
  material,
  line("pins", "pins"),
  ({ again, before }) =>
    matesIn(again).length > 0 &&
    matesIn(before).length === 0 && { text: "threatens checkmate" },
];

/** Said only of the learner's better move, to say what it was for. */
const quietIdeas = [
  ({ skipped, after }) =>
    matesIn(skipped).length > 0 &&
    matesIn(after).length === 0 && { text: "stops checkmate" },
  ({ skipped, theirChances, move, mine }) => {
    const risk = (chances) =>
      chances.filter(({ value }) => value >= PIECE_VALUE);
    const before = risk(skipped ? winnablePieces(skipped) : []);
    if (before.length === 0 || risk(theirChances).length > 0) return null;
    const [{ square, type }] = before;
    return {
      text:
        square === move.from
          ? `moves ${mine} ${NAME[type]} out of danger`
          : `keeps ${mine} ${NAME[type]} safe`,
    };
  },
  ({ again, before, move, isSafe, theirs }) => {
    if (!again || !isSafe) return null;
    const old = new Set(winnablePieces(before).map(({ square }) => square));
    const target = winnablePieces(again).find(
      ({ square, value, by }) =>
        value >= PIECE_VALUE &&
        !old.has(square) &&
        by.some(({ from }) => from === move.to),
    );
    return target && { text: `attacks ${theirs} ${NAME[target.type]}` };
  },
  ({ move, mine }) =>
    (move.isKingsideCastle() || move.isQueensideCastle()) && {
      text: `gets ${mine} king to safety`,
    },
  ({ move, isSafe }) =>
    isSafe &&
    "nb".includes(move.piece) &&
    move.from[1] === (move.color === "w" ? "1" : "8") && {
      text: `develops a ${NAME[move.piece]}`,
      term: "develops",
    },
  ({ move, isSafe }) =>
    isSafe &&
    move.piece === "p" &&
    ["d4", "e4", "d5", "e5"].includes(move.to) && {
      text: "takes space in the center",
    },
];

/**
 * Say what the first move of an engine line does.
 * @param {object} options inputs
 * @param {string} options.fen the position before the move
 * @param {string[]} options.pv the engine's line, in UCI, starting with the move
 * @param {number|null} options.cp score for the side making the move
 * @param {number|null} [options.mate] moves to a forced mate, positive when the
 *   side making the move gives it
 * @param {object|null} [options.previous] the move before, `{ to, captured }`
 * @param {boolean} [options.isLearner] whether the learner makes the move
 * @returns {{text: string, term?: string}|null} a phrase that follows the move's
 *   name, and the term in it if there is one; null when nothing can be claimed
 */
export const explainMove = ({
  fen,
  pv,
  cp,
  mate = null,
  previous = null,
  isLearner = true,
}) => {
  if (!pv?.[0]) return null;
  const context = describe({ fen, pv, cp, mate, previous, isLearner });
  if (!context) return null;
  for (const idea of isLearner ? [...ideas, ...quietIdeas] : ideas) {
    const found = idea(context);
    if (found) return found;
  }
  return null;
};
