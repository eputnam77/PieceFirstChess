/**
 * What the coach says about a move: the challenge before it is played, and the
 * feedback after.
 *
 * A challenge never names the best move. It may name what the opponent can do,
 * because that is the thing the learner failed to look at.
 *
 * Pure: every claim comes from a priced move (`move-check.js`) or the board.
 */

import { Chess } from "chess.js";

import { classifyFailureStep, looseMaterial } from "@lib/pf-error-log.js";
import { isError } from "@pf/verdict.js";

/** After this many challenges in one turn, the learner's move stands. */
export const MAX_CHALLENGES = 2;

const PIECE = {
  p: "pawn",
  n: "knight",
  b: "bishop",
  r: "rook",
  q: "queen",
  k: "king",
};

/** Costs up to this many centipawns are too small to mention an alternative. */
const NEAR_BEST_CP = 30;

/** Whether this priced move should be questioned before it is played. */
export const shouldChallenge = (check) =>
  check.cpLoss !== null && isError(check.verdict) && !check.changesNothing;

/** The opponent's best reply as squares and piece names, or null. */
const describeReply = (fen, check) => {
  if (!check.replyUci) return null;
  const game = new Chess(fen);
  game.move(check.san);
  const from = check.replyUci.slice(0, 2);
  const to = check.replyUci.slice(2, 4);
  const attacker = game.get(from);
  const target = game.get(to);
  return attacker
    ? { from, to, piece: PIECE[attacker.type], takes: PIECE[target?.type] }
    : null;
};

/** The worst of the learner's own loose pieces, as things stand. */
const worstLoosePiece = (fen) => {
  const game = new Chess(fen);
  const [worst] = looseMaterial(game, game.turn()).sort(
    (a, b) => b.value - a.value,
  );
  return worst ?? null;
};

const drawChallenge = (check) =>
  check.ending === "stalemate"
    ? {
        first: `After ${check.san}, which legal moves would they have left?`,
        second: `${check.san} is stalemate, so the game would be a draw. You have better.`,
      }
    : {
        first: `What happens to the game if you play ${check.san}?`,
        second: `${check.san} makes the game a draw. You have better.`,
      };

/** The pointed second challenge, with the squares to light up. */
const pointAt = ({ fen, check, step, reply }) => {
  if (step === "PF2") {
    const loose = worstLoosePiece(fen);
    if (loose) {
      return {
        text: `Look again at your ${PIECE[loose.type]} on ${loose.square}.`,
        squares: [loose.square],
      };
    }
  }
  if (step === "PF3" && check.bestSan?.includes("x")) {
    const square = check.bestUci.slice(2, 4);
    return {
      text: `Look at ${square}. What can you do there?`,
      squares: [square],
    };
  }
  if (step === "PF3") {
    return {
      text: "You have a check worth looking at. Try each one.",
      squares: [],
    };
  }
  if (reply?.takes) {
    return {
      text: `Their ${reply.piece} on ${reply.from} can take your ${reply.takes} on ${reply.to}.`,
      squares: [reply.from, reply.to],
    };
  }
  if (reply) {
    return {
      text: `Watch their ${reply.piece} on ${reply.from}. Where does it want to go?`,
      squares: [reply.from],
    };
  }
  return {
    text: `${check.san} gives something away. Look once more.`,
    squares: [],
  };
};

/** The guiding first question, from the step of the protocol that was missed. */
const askAbout = ({ check, step, reply }) => {
  if (step === "PF2") {
    return `Before you play ${check.san}: are all your pieces safe right now?`;
  }
  if (step === "PF3") {
    return `Before you play ${check.san}: which checks and captures do you have?`;
  }
  if (reply?.takes) {
    return `Before you play ${check.san}: what could their ${reply.piece} take?`;
  }
  return `If you play ${check.san}, what is their best reply?`;
};

/**
 * Word one challenge.
 * @param {object} options inputs
 * @param {string} options.fen the position before the move
 * @param {object} options.check the priced move
 * @param {number} options.attempt 1 asks a question, 2 points at the problem
 * @returns {{step: string|null, text: string, squares: string[]}} the challenge
 */
export const buildChallenge = ({ fen, check, attempt }) => {
  if (check.ending) {
    const draw = drawChallenge(check);
    return {
      step: "PF7",
      text: attempt === 1 ? draw.first : draw.second,
      squares: [],
    };
  }

  const reply = describeReply(fen, check);
  const step = classifyFailureStep({
    preFen: fen,
    san: check.san,
    bestSan: check.bestSan,
  });

  // Walking into mate outranks anything the material count says.
  if (check.mate !== null && check.mate < 0) {
    return {
      step: "PF7",
      text:
        attempt === 1
          ? `Look at your king. If you play ${check.san}, what checks do they have?`
          : `${check.san} lets them force checkmate${reply ? `. Watch their ${reply.piece} on ${reply.from}` : ""}.`,
      squares: attempt === 1 || !reply ? [] : [reply.from],
    };
  }

  return attempt === 1
    ? { step, text: askAbout({ check, step, reply }), squares: [] }
    : { step, ...pointAt({ fen, check, step, reply }) };
};

/** What went wrong with a poor move, in one clause. */
const consequence = (check) => {
  if (check.mate !== null && check.mate < 0) return "It allows a forced mate.";
  return check.replySan ? `It allows ${check.replySan}.` : "";
};

const better = (check) =>
  check.bestSan ? `${check.bestSan} was stronger.` : "";

/** The verdict on the move that was played, without mentioning earlier tries. */
const judge = (check) => {
  if (check.ending === "checkmate") {
    return { tone: "good", parts: ["Checkmate. Well played!"] };
  }
  if (check.cpLoss === null) {
    return { tone: "neutral", parts: ["I couldn't check that move."] };
  }
  if (check.isOnlyMove) {
    return { tone: "neutral", parts: ["That was your only legal move."] };
  }
  if (check.isBest) return { tone: "good", parts: ["That's the best move."] };
  if (check.cpLoss <= NEAR_BEST_CP) {
    return { tone: "good", parts: ["Strong move, about as good as any."] };
  }
  if (check.ending) {
    return { tone: "bad", parts: ["That's a draw.", better(check)] };
  }
  if (check.changesNothing) {
    return {
      tone: "neutral",
      parts: [
        check.cp > 0
          ? "You're still winning."
          : "It was already a hard position.",
        better(check),
      ],
    };
  }
  if (check.verdict === "Good") {
    return { tone: "good", parts: ["Good move."] };
  }
  if (check.verdict === "Inaccuracy") {
    return { tone: "neutral", parts: ["Playable.", better(check)] };
  }
  return {
    tone: "bad",
    parts: [
      check.verdict === "Blunder" ? "That's a blunder." : "That's a mistake.",
      consequence(check),
      better(check),
    ],
  };
};

/**
 * Feedback for the move that was played.
 * @param {Array<object>} attempts every move confirmed this turn, in order; the
 *   last is the one played
 * @returns {{san: string, tone: "good"|"neutral"|"bad", text: string}} feedback
 */
export const buildFeedback = (attempts) => {
  const [first] = attempts;
  const played = attempts.at(-1);
  const { tone, parts } = judge(played);

  const recovered =
    played.uci !== first.uci &&
    shouldChallenge(first) &&
    !shouldChallenge(played);
  if (recovered && played.cpLoss !== null) {
    parts.unshift("Good second look.");
    parts.push(
      first.replySan
        ? `${first.san} would have allowed ${first.replySan}.`
        : `${first.san} would have been a mistake.`,
    );
  }
  return { san: played.san, tone, text: parts.filter(Boolean).join(" ") };
};
