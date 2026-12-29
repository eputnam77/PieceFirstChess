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
import { TERMS } from "@pf/explain.js";
import { uciToSan } from "@pf/proposal.js";
import { gradeAnswer } from "@pf/questions.js";
import { candidateSpread, isError } from "@pf/verdict.js";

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
/** Up to here a move is sound: "Good" or better. */
const SOUND_CP = 70;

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

/** The learner's name for each grade. The same words as the sibling trainers. */
const GRADES = Object.freeze({
  best: "Best",
  good: "Good",
  inaccuracy: "Not the best",
  mistake: "Mistake",
  blunder: "Big mistake",
  only: "Only move",
  unread: "Not checked",
});

/** The grade of a move that cost something. */
const keyOf = ({ verdict }) => verdict.toLowerCase();

const sentence = (text) => `${text[0].toUpperCase()}${text.slice(1)}.`;

/** What went wrong with a poor move, in one sentence, or null. */
const consequence = (check) => {
  if (check.replyIdea) return `${check.replySan} ${check.replyIdea.text}.`;
  if (check.mate !== null && check.mate < 0) return "Allows a forced mate.";
  return check.replySan ? `Allows ${check.replySan}.` : null;
};

/** The move that was better, and why when there is something to say. */
const betterThan = (check) => {
  if (!check.bestSan) return null;
  return {
    // Both sides can have a move written the same way, such as a4.
    name:
      check.bestSan === check.replySan
        ? `play ${check.bestSan} yourself`
        : check.bestSan,
    why: check.bestIdea ? sentence(check.bestIdea.text) : null,
  };
};

/** What a sound move is good for, or the plain fact that it is sound. */
const itDoes = ({ isBest, idea, bestIdea }, otherwise) => {
  const found = isBest ? (bestIdea ?? idea) : idea;
  return found ? sentence(found.text) : otherwise;
};

/** The verdict on the move that was played, without mentioning earlier tries. */
const judge = (check) => {
  if (check.ending === "checkmate") {
    return { tone: "good", grade: "best", points: ["Checkmate. Well played!"] };
  }
  if (check.cpLoss === null) {
    return {
      tone: "neutral",
      grade: "unread",
      points: ["I couldn't check this move."],
    };
  }
  if (check.isOnlyMove) {
    return {
      tone: "neutral",
      grade: "only",
      points: ["You had no other legal move."],
    };
  }
  if (check.isBest) {
    return {
      tone: "good",
      grade: "best",
      points: [itDoes(check, "Nothing was stronger.")],
    };
  }
  if (check.cpLoss <= NEAR_BEST_CP) {
    // Praise just before being mated is true only on paper.
    if (check.changesNothing && check.cp < 0) {
      return {
        tone: "neutral",
        grade: "good",
        points: ["A hard position. Nothing was much better."],
      };
    }
    return {
      tone: "good",
      grade: "good",
      points: [itDoes(check, "About as strong as any.")],
    };
  }
  if (check.ending) {
    return {
      tone: "bad",
      grade: check.verdict === "Good" ? "inaccuracy" : keyOf(check),
      points: ["Makes the game a draw."],
      better: betterThan(check),
    };
  }
  if (check.changesNothing) {
    return {
      tone: "neutral",
      grade: "inaccuracy",
      points: [
        check.cp > 0
          ? "You're still winning."
          : "The position was already hard.",
      ],
      better: betterThan(check),
    };
  }
  if (check.verdict === "Good") {
    return {
      tone: "good",
      grade: "good",
      points: [itDoes(check, "A sound move.")],
    };
  }
  const isSlip = check.verdict === "Inaccuracy";
  return {
    tone: isSlip ? "neutral" : "bad",
    grade: keyOf(check),
    points: [
      // "Playable" would sit badly beside "wins your knight".
      isSlip && !check.replyIdea ? "Playable." : consequence(check),
    ],
    better: betterThan(check),
  };
};

/** What the first choice would have run into. */
const avoided = ({ san, replySan, replyIdea }) => {
  if (!replySan) return `${san} would have been a mistake.`;
  return replyIdea
    ? `After ${san}, ${replySan} ${replyIdea.text}.`
    : `${san} would have allowed ${replySan}.`;
};

/** The first chess term in the text that the learner hasn't met yet. */
const newTerm = (text, ideas, knownTerms) => {
  const name = ideas
    .map((idea) => idea?.term)
    .find(
      (term) =>
        term &&
        !knownTerms.includes(term) &&
        text.toLowerCase().includes(term.slice(0, 4)),
    );
  return name ? { name, meaning: TERMS[name] } : null;
};

/**
 * How the learner's prediction of the reply (PF7) turned out.
 *
 * Judged only now, because saying it before the move was confirmed would have
 * said how good the move was.
 * @param {object} check the priced move the prediction was about
 * @param {{question: object, answer: object}} expectation the prediction
 * @returns {{result: string, text: string|null}} verdict
 */
export const gradeExpectation = (check, { question, answer }) => {
  if (check.cpLoss === null) return { result: "advice", text: null };
  if (answer.none) {
    if (shouldChallenge(check)) {
      return { result: "wrong", text: "There was something to worry about." };
    }
    return check.cpLoss <= SOUND_CP
      ? { result: "right", text: "You were right not to worry." }
      : { result: "advice", text: null };
  }
  const lines = check.replyLines ?? [];
  const bestSan = uciToSan(question.fen, candidateSpread(lines)[0]?.uci);
  if (answer.items.length === 0) {
    // Their own words, which matched no move. Set them beside the facts.
    const best = bestSan ? ` Their best reply was ${bestSan}.` : "";
    return { result: "advice", text: `You said: “${answer.said}”.${best}` };
  }
  const { result, san } = gradeAnswer(question, answer, lines);
  const text = {
    right: `You saw ${san} coming.`,
    wrong: `You expected ${san}, but ${bestSan} was their best reply.`,
  }[result];
  return { result, text: text ?? null };
};

/**
 * Feedback for the move that was played.
 * @param {Array<object>} attempts every move confirmed this turn, in order; the
 *   last is the one played
 * @param {string|null} [prediction] a sentence about their PF7 answer
 * @param {string[]} [knownTerms] chess words already explained
 * @returns {{san: string, said: string|null, term: object|null, tone: "good"|"neutral"|"bad", text: string, grade: {key: string, label: string}, points: string[], better: {name: string, why: string|null}|null}} feedback
 */
export const buildFeedback = (attempts, prediction = null, knownTerms = []) => {
  const [first] = attempts;
  const played = attempts.at(-1);
  const { tone, grade, points, better = null } = judge(played);

  const recovered =
    played.uci !== first.uci &&
    shouldChallenge(first) &&
    !shouldChallenge(played);
  if (recovered && played.cpLoss !== null) {
    // Looking the answer up is not a second look.
    if (!played.isShown) points.unshift("Good second look.");
    points.push(avoided(first));
  }
  if (prediction) points.push(prediction);
  const said = points.filter(Boolean);
  const label = GRADES[grade];
  const text = [
    `${label}.`,
    ...said,
    better && `Better: ${better.name}.`,
    better?.why,
  ]
    .filter(Boolean)
    .join(" ");
  return {
    san: played.san,
    said: played.said ?? null,
    tone,
    grade: { key: grade, label },
    points: said,
    better,
    /** All of it in one line, for speech and the review. */
    text,
    term: newTerm(
      text,
      [played.idea, played.replyIdea, played.bestIdea, first.replyIdea],
      knownTerms,
    ),
  };
};
