/**
 * The coach's questions: what to ask, and how to judge the answer.
 *
 * An answer is "wrong" only when the board or the engine proves it. Where a
 * detector is only an opinion (PF4, PF4.5, PF5) the result is "advice".
 *
 * Questions and answers are plain data, and the module is pure. An answer is
 * `{ none: true }`, or `{ items }` holding squares or moves
 * (`{ uci, san, from, to }`), whichever the question's `input` asks for.
 */

import { Chess } from "chess.js";

import {
  phaseOf,
  pf4Candidates,
  pf5Rungs,
  withTurnFlipped,
} from "@pf/candidates.js";
import { uciToSan } from "@pf/proposal.js";
import { candidateSpread, isAlreadyDecided } from "@pf/verdict.js";

/** Whether a question about the opponent can be answered in plain words. */
export const takesWords = ({ kind }) => kind === "reply" || kind === "plan";

/** What each protocol step is called on screen. */
export const STEP_NAMES = Object.freeze({
  PF1: "What changed",
  PF2: "Safety",
  PF3: "Forcing moves",
  PF4: "Pawn breaks",
  "PF4.5": "Their plan",
  PF5: "Worst piece",
  PF6: "Calculate",
  PF7: "Verify",
});

const PIECE = {
  p: "pawn",
  n: "knight",
  b: "bishop",
  r: "rook",
  q: "queen",
  k: "king",
};
const VALUE = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };

/** A reply this close to the engine's best counts as finding it. */
const REPLY_TOLERANCE_CP = 50;
/** More than this many to find is a chore, not a question. */
const MAX_TO_FIND = 4;
export const MIN_CANDIDATES = 2;
export const MAX_CANDIDATES = 3;

const other = (color) => (color === "w" ? "b" : "w");
const ownPieces = (game) =>
  game
    .board()
    .flat()
    .filter((piece) => piece?.color === game.turn());

/** "your knight on c3" */
const nameOf = (game, square) => {
  const piece = game.get(square);
  return piece ? `your ${PIECE[piece.type]} on ${square}` : square;
};
const joinWords = (words) =>
  words.length < 2
    ? (words[0] ?? "")
    : `${words.slice(0, -1).join(", ")} and ${words.at(-1)}`;
const listNames = (game, squares) =>
  joinWords(squares.map((square) => nameOf(game, square)));

// ── Facts about the position ─────────────────────────────────────────────────

/** The learner's pieces that the piece on `from` attacks. */
export const attackedFrom = (game, from) =>
  ownPieces(game)
    .filter(({ square }) =>
      game.attackers(square, other(game.turn())).includes(from),
    )
    .map(({ square }) => square);

/**
 * Pieces the opponent could legally take, that are undefended or worth more
 * than what takes them.
 *
 * Stricter than `looseMaterial`: it asks which captures are legal, so a pinned
 * attacker doesn't count. Null in check, when "if it were their move" makes no
 * sense.
 * @param {object} game the position, learner to move
 * @returns {Array<{square: string, value: number, by: object[]}>|null} loose
 *   pieces, most valuable first
 */
export const loosePieces = (game) => {
  const theirs = game.isCheck() ? null : withTurnFlipped(game.fen());
  if (!theirs) return null;
  const captures = theirs.moves({ verbose: true });
  return ownPieces(game)
    .filter(({ type }) => type !== "k")
    .map(({ square, type }) => {
      const isDefended = game.attackers(square, game.turn()).length > 0;
      const by = captures.filter(
        (move) =>
          move.to === square &&
          move.captured &&
          (!isDefended || VALUE[type] > VALUE[move.piece]),
      );
      return { square, value: VALUE[type], by };
    })
    .filter(({ by }) => by.length > 0)
    .sort((a, b) => b.value - a.value);
};

/**
 * What the opponent would do with a free move, if anything urgent: mate, or
 * winning a loose piece. Null in check.
 */
export const urgentThreats = (game) => {
  const loose = loosePieces(game);
  if (!loose) return null;
  const mates = withTurnFlipped(game.fen())
    .moves({ verbose: true })
    .filter((move) => move.san.endsWith("#"));
  return [...mates, ...loose.flatMap(({ by }) => by)];
};

/**
 * PF5's answer for this position: the first rung of the handbook's ladder that
 * names a piece. A boxed-in queen in the opening is skipped, because Part V says
 * to develop the minor pieces before it.
 */
const pieceToImprove = (game) =>
  pf5Rungs(game).find(
    ({ rung, square }) =>
      square !== null &&
      !(
        rung === "trapped" &&
        game.get(square).type === "q" &&
        phaseOf(game) === "opening"
      ),
  ) ?? null;

/** Whether this is a knight or bishop that could be developed right now. */
const isUndeveloped = (game, square) => {
  const { moves } = pf5Rungs(game).find(({ rung }) => rung === "undeveloped");
  return (
    ["n", "b"].includes(game.get(square)?.type) &&
    game.moves({ square }).some((san) => moves.has(san))
  );
};

const legalMoves = (game) => {
  // A promotion is four moves but one idea, so keep one per pair of squares.
  const seen = new Map();
  for (const move of game.moves({ verbose: true })) {
    const key = move.from + move.to;
    if (!seen.has(key)) seen.set(key, move);
  }
  return [...seen.values()];
};
export const checksIn = (game) =>
  legalMoves(game).filter((move) => /[+#]/.test(move.san));
export const capturesIn = (game) =>
  legalMoves(game).filter((move) => move.captured);

// ── Asking ───────────────────────────────────────────────────────────────────

const forcingQuestion = ({ game, fen, random }) => {
  const options = [
    ["checks", checksIn(game)],
    ["captures", capturesIn(game)],
  ].filter(([, moves]) => moves.length <= MAX_TO_FIND);
  if (options.length === 0) return null;
  // Mostly ask where there is something to find, but not always: otherwise
  // being asked would itself say that a check exists.
  const found = options.filter(([, moves]) => moves.length > 0);
  const pool = found.length > 0 && random() < 0.75 ? found : options;
  const [kind, moves] = pool[Math.floor(random() * pool.length)];
  return {
    kind,
    fen,
    text:
      kind === "checks"
        ? "Which checks do you have?"
        : "Which captures do you have?",
    input: "moves",
    noneLabel: "None",
    targets: moves.map(({ from, to, san }) => ({ from, to, san })),
  };
};

const builders = {
  PF1: ({ game, fen, lastMove }) => {
    const piece = lastMove?.to && game.get(lastMove.to);
    if (!piece || lastMove.san?.startsWith("O-O")) return null;
    return {
      kind: "attacked",
      fen,
      text: `They played ${lastMove.san}. Which of your pieces does that ${PIECE[piece.type]} attack?`,
      input: "squares",
      noneLabel: "None",
      from: lastMove.to,
    };
  },
  PF2: ({ game, fen }) =>
    loosePieces(game) && {
      kind: "loose",
      fen,
      text: "Which of your pieces are in danger?",
      help: "They can be taken, and are undefended or worth more than what takes them. Count pawns too.",
      input: "squares",
      noneLabel: "None",
    },
  PF3: forcingQuestion,
  PF4: ({ fen }) => ({
    kind: "break",
    fen,
    text: "Do you have a pawn break?",
    help: "A pawn move that attacks one of their pawns, or offers itself to one.",
    input: "move",
    noneLabel: "No",
  }),
  "PF4.5": ({ game }) =>
    urgentThreats(game) && {
      kind: "plan",
      fen: withTurnFlipped(game.fen()).fen(),
      text: "If they could move again right now, what would they play?",
      input: "move",
      noneLabel: "Nothing serious",
    },
  PF5: ({ game, fen }) =>
    pieceToImprove(game) && {
      kind: "improve",
      fen,
      text: "Which of your pieces needs improving most?",
      input: "square",
    },
  PF6: ({ game, fen }) =>
    legalMoves(game).length > MAX_CANDIDATES
      ? {
          kind: "candidates",
          fen,
          text: "Which two or three moves are you considering?",
          input: "moves",
          min: MIN_CANDIDATES,
          max: MAX_CANDIDATES,
        }
      : null,
};

/**
 * Build one step's question for a position.
 * @param {string} step "PF1" to "PF6"
 * @param {object} context `{ fen, lastMove, random }`
 * @returns {object|null} the question, or null when it makes no sense here
 */
export const buildQuestion = (step, context) => {
  const game = new Chess(context.fen);
  const question = builders[step]({ random: Math.random, ...context, game });
  return question ? { step, ...question } : null;
};

/**
 * "What is their best reply to this move?", for PF6 and PF7.
 * @param {string} step "PF6" or "PF7"
 * @param {string} fen the position before the move
 * @param {{uci: string, san: string}} move the learner's move
 * @returns {object|null} the question, or null when the move ends the game
 */
export const buildReplyQuestion = (step, fen, move) => {
  const game = new Chess(fen);
  game.move(move.san);
  if (game.isGameOver()) return null;
  return {
    step,
    kind: "reply",
    fen: game.fen(),
    move,
    text:
      step === "PF7"
        ? `You want ${move.san}. What will they do about it?`
        : `If you play ${move.san}, what is their best reply?`,
    input: "move",
    noneLabel: step === "PF7" ? "Nothing to worry about" : undefined,
  };
};

// ── Judging ──────────────────────────────────────────────────────────────────

const right = (text) => ({ result: "right", text });
const partial = (text) => ({ result: "partial", text });
const wrong = (text) => ({ result: "wrong", text });
const advice = (text) => ({ result: "advice", text });

const gradeAttacked = (question, { items = [] }) => {
  const game = new Chess(question.fen);
  const attacked = attackedFrom(game, question.from);
  const attacker = `Their ${PIECE[game.get(question.from).type]} on ${question.from}`;
  const missed = attacked.filter((square) => !items.includes(square));
  const extra = items.filter((square) => !attacked.includes(square));
  if (missed.length === 0 && extra.length === 0) {
    return right(attacked.length === 0 ? "Right, nothing." : "Right.");
  }
  if (attacked.length === 0) {
    return wrong(`${attacker} doesn't attack anything of yours.`);
  }
  if (missed.length === 0) {
    return partial(`Not ${listNames(game, extra)}, but you have the rest.`);
  }
  const hits = items.length - extra.length;
  return hits > 0
    ? partial(`${attacker} also attacks ${listNames(game, missed)}.`)
    : wrong(`${attacker} attacks ${listNames(game, missed)}.`);
};

const gradeLoose = (question, { items = [] }) => {
  const game = new Chess(question.fen);
  const loose = (loosePieces(game) ?? []).map(({ square }) => square);
  const missed = loose.filter((square) => !items.includes(square));
  // An attacked piece with enough cover may still be in trouble if it is
  // attacked twice, so only an unattacked one is provably not in danger.
  const unattacked = items.filter(
    (square) => game.attackers(square, other(game.turn())).length === 0,
  );
  const covered = items.filter(
    (square) => !loose.includes(square) && !unattacked.includes(square),
  );
  if (missed.length > 0) {
    const hits = items.length - unattacked.length - covered.length;
    return hits > 0
      ? partial(`Also look at ${listNames(game, missed)}.`)
      : wrong(`Look at ${listNames(game, missed)}.`);
  }
  if (unattacked.length > 0) {
    const text = `Nothing attacks ${listNames(game, unattacked)}.`;
    return items.length > unattacked.length ? partial(text) : wrong(text);
  }
  if (covered.length > 0) {
    const text = `${joinWords(covered)} ${covered.length === 1 ? "is" : "are"} attacked, but defended.`;
    return loose.length > 0 ? right(`Right. ${text}`) : advice(text);
  }
  return right(loose.length === 0 ? "Right, everything is safe." : "Right.");
};

const sameSquares = (a) => (b) => a.from === b.from && a.to === b.to;

const gradeForcing = ({ kind, targets }, { items = [] }) => {
  const noun = kind === "checks" ? "check" : "capture";
  const missed = targets.filter((target) => !items.some(sameSquares(target)));
  const extra = items.filter((item) => !targets.some(sameSquares(item)));
  const sans = (moves) => joinWords(moves.map((move) => move.san));
  if (missed.length === 0 && extra.length === 0) {
    return right(
      targets.length === 0 ? `Right, you have no ${kind}.` : "Right.",
    );
  }
  if (missed.length > 0) {
    const text = `You missed ${sans(missed)}.`;
    return items.length > extra.length ? partial(text) : wrong(text);
  }
  const text = `${sans(extra)} ${extra.length === 1 ? `isn't a ${noun}` : `aren't ${kind}`}.`;
  return targets.length > 0 ? partial(text) : wrong(text);
};

const gradeBreak = ({ fen }, { none, items = [] }) => {
  const breaks = [...pf4Candidates(new Chess(fen))];
  const list = joinWords(breaks.slice(0, 3));
  if (none) {
    return advice(
      breaks.length === 0
        ? "I don't see one either."
        : `I'd at least consider ${list}. A break isn't always right.`,
    );
  }
  const [{ san }] = items;
  if (breaks.includes(san)) return advice(`Yes, ${san} is a break.`);
  return advice(
    breaks.length === 0
      ? `I wouldn't call ${san} a break. I don't see one here.`
      : `I wouldn't call ${san} a break. I'd look at ${list}.`,
  );
};

const gradePlan = ({ fen }, { none, items = [] }) => {
  const urgent = urgentThreats(withTurnFlipped(fen)) ?? [];
  if (urgent.length === 0) {
    return advice(
      none
        ? "I don't see anything urgent either."
        : `${items[0].san} is possible. I don't see anything urgent.`,
    );
  }
  const seen = items.find((item) => urgent.some(sameSquares(item)));
  if (seen) return advice(`Yes, ${seen.san} is one to worry about.`);
  return advice(`Keep an eye on ${urgent[0].san}.`);
};

const improvement = (game, { rung, square, phase, moves }) => {
  const name = nameOf(game, square);
  if (rung === "king") {
    return phase === "endgame"
      ? "your king. In an endgame it should join in."
      : "your king. It can still castle.";
  }
  if (rung === "trapped") return `${name}. It has no moves.`;
  if (rung === "undeveloped") return `${name}. It hasn't moved yet.`;
  return `${name}. It has ${moves.size === 1 ? "only one move" : `only ${moves.size} moves`}.`;
};

const gradeImprove = ({ fen }, { items: [square] }) => {
  const game = new Chess(fen);
  const top = pieceToImprove(game);
  const text = improvement(game, top);
  if (square === top.square) return advice(`I agree: ${text}`);
  // The ladder breaks ties by square name, so an equal choice is just as good.
  return top.rung === "undeveloped" && isUndeveloped(game, square)
    ? advice(`I agree: ${nameOf(game, square)}. It hasn't moved yet.`)
    : advice(`I'd pick ${text}`);
};

/**
 * Judge a predicted reply against the engine's lines for that position.
 *
 * A reply missing from the lines is provably worse only if the worst line shown
 * is already out of tolerance. Otherwise it may be just as good.
 */
const gradeOneReply = (fen, reply, lines) => {
  const spread = candidateSpread(lines);
  const [best] = spread;
  if (!best) return advice("I couldn't check that one.");
  const bestSan = uciToSan(fen, best.uci);
  if (reply.uci === best.uci) return right(`Right, ${bestSan} is their best.`);

  const found = spread.find(({ uci }) => uci === reply.uci);
  const isClose = (line) =>
    line.cpLoss <= REPLY_TOLERANCE_CP || isAlreadyDecided(best.cp, line.cp);
  if (found) {
    return isClose(found)
      ? right(`Good. ${reply.san} is about as strong as any.`)
      : wrong(`${bestSan} is stronger than ${reply.san}.`);
  }
  return isClose(spread.at(-1))
    ? advice(`Possible. I'd look at ${bestSan} first.`)
    : wrong(`${bestSan} is stronger than ${reply.san}.`);
};

const RANK = { right: 0, advice: 1, wrong: 2 };

/**
 * Plain words can mean several moves ("they take my queen", two ways). The
 * learner gets the best reading. `san` says which move that was.
 */
const gradeReply = ({ fen }, { items }, lines) =>
  items
    .map((reply) => ({ ...gradeOneReply(fen, reply, lines), san: reply.san }))
    .sort((a, b) => RANK[a.result] - RANK[b.result])[0];

const graders = {
  attacked: gradeAttacked,
  loose: gradeLoose,
  checks: gradeForcing,
  captures: gradeForcing,
  break: gradeBreak,
  plan: gradePlan,
  improve: gradeImprove,
  // Naming candidates has no wrong answer; the questions about them do.
  candidates: () => advice(null),
  reply: gradeReply,
};

/**
 * Judge an answer.
 * @param {object} question from {@link buildQuestion} or {@link buildReplyQuestion}
 * @param {object} answer `{ none: true }` or `{ items }`
 * @param {Array<object>} [lines] engine lines for `question.fen`; replies only
 * @returns {{result: "right"|"partial"|"wrong"|"advice", text: string|null}} verdict
 */
export const gradeAnswer = (question, answer, lines = []) =>
  graders[question.kind](question, answer, lines);
