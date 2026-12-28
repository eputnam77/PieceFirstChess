/**
 * One coached turn, as a reducer (PRD §3).
 *
 * waiting -> reading -> asking -> choosing -> verifying -> proposed -> checking
 *    ^                               ^  (PF7, if planned)                 |
 *    |                               +-------- challenged <---------------+
 *    +---------------------------------------- playing <------------------+
 *
 * It never touches the game or the engine. The hook that runs it does the
 * searching and, only in the "playing" stage, makes the move.
 *
 * Anything that comes from a search names the position or move it was for, so a
 * late answer to an old question is ignored.
 */

import {
  buildChallenge,
  buildFeedback,
  gradeExpectation,
  MAX_CHALLENGES,
  shouldChallenge,
} from "@pf/challenge.js";
import {
  buildReplyQuestion,
  gradeAnswer,
  movesToWeigh,
} from "@pf/questions.js";
import { startersFor } from "@pf/starters.js";

export const initialTurn = Object.freeze({
  /** See the diagram above. */
  stage: "waiting",
  fen: null,
  /** Engine lines for `fen`; null until the search ends, [] if it failed. */
  lines: null,

  /** Questions still to ask before the move, current one first. */
  questions: [],
  /** Whether PF7 is still to be asked once a move is proposed. */
  verify: false,
  /** The PF7 question on screen, while verifying. */
  verifyQuestion: null,
  /** Squares or moves picked so far for the current question. */
  draft: [],
  /** An answer waiting for the engine before it can be judged. */
  pendingAnswer: null,
  /** Engine lines an answer is judged against, by {@link readKey}. */
  reads: {},
  /** What the coach said about the last answer. */
  response: null,
  /** Every question asked this turn: { step, kind, result, answer }. */
  answers: [],
  /** The PF7 answer: { question, answer }. Judged once the move is played. */
  expectation: null,

  /** Pieces pointed at when the learner asked where to start, or null. */
  starters: null,
  /** Put away by the learner. `starters` stays, as the record of asking. */
  areStartersHidden: false,

  /** Whether the learner asked for the best moves this turn. */
  hasAskedBest: false,
  /** The moves to show, from `bestMovesFor`. Null until they are ready. */
  bestMoves: null,
  areBestMovesHidden: false,

  /** The move on the table: { uci, san, from, to }. */
  proposal: null,
  /** The priced proposal. Held back from the learner until it matters. */
  check: null,
  /** Moves confirmed this turn, first choice first. */
  attempts: [],
  challenge: null,
  /** The protocol step tapped as the reason for this proposal, if any. */
  reason: null,
  /** Their reason in their own words, if they typed one. */
  said: null,

  /** About the last move played. These three survive into the next turn. */
  feedback: null,
  lastCp: null,
  /** Steps asked in each of the last two turns. */
  recent: [],
});

const PROPOSABLE = new Set(["choosing", "proposed", "challenged"]);

/** Whether the learner may put a move on the table now. */
export const canPropose = (turn) => PROPOSABLE.has(turn.stage);

/** The question on screen, or null. */
export const currentQuestion = (turn) => {
  if (turn.stage === "asking") return turn.questions[0] ?? null;
  return turn.stage === "verifying" ? turn.verifyQuestion : null;
};

/** Whether the learner is choosing among moves. */
const isChoosingMoves = (turn) =>
  turn.stage === "choosing" ||
  turn.stage === "challenged" ||
  currentQuestion(turn)?.kind === "candidates";

/** Whether "Where do I start?" is on offer: any time before a move is proposed. */
export const canAskWhere = (turn) =>
  isChoosingMoves(turn) || turn.stage === "asking";

/**
 * The pieces to point at now, unless the learner put them away. Hidden from
 * questions they could give away.
 */
export const visibleStarters = (turn) =>
  isChoosingMoves(turn) && !turn.areStartersHidden ? turn.starters : null;

/** Whether "Show best moves" is on offer. The same times as the clue. */
export const canAskBest = canAskWhere;

/** Whether the best moves have been asked for and are still being checked. */
export const isReadingBest = (turn) =>
  turn.hasAskedBest && !turn.bestMoves && canPropose(turn);

/** The best moves to show now, or null. */
export const visibleBestMoves = (turn) =>
  (turn.stage === "choosing" || turn.stage === "challenged") &&
  !turn.areBestMovesHidden
    ? turn.bestMoves
    : null;

const needsRead = (question) =>
  question?.kind === "reply" || movesToWeigh(question ?? {}).length > 0;

/** Names the search a question's answer is judged against. */
const readKey = (question) => question.move?.uci ?? question.step;

/** The question the engine should be searching for, or null. */
export const questionToRead = (turn) => {
  const question = turn.stage === "asking" ? turn.questions[0] : null;
  return needsRead(question) && !turn.reads[readKey(question)]
    ? question
    : null;
};

const freshTurn = ({ feedback, lastCp, recent }) => ({
  ...initialTurn,
  feedback,
  lastCp,
  recent,
});

// ── Questions ────────────────────────────────────────────────────────────────

/** Record the current question's outcome and move to the next. */
const advance = (state, { result, answer = null, text = null, added = [] }) => {
  const [{ step, kind }, ...rest] = state.questions;
  const questions = [...added, ...rest];
  return {
    ...state,
    stage: questions.length > 0 ? "asking" : "choosing",
    questions,
    draft: [],
    pendingAnswer: null,
    response: text && { result, text },
    answers: [...state.answers, { step, kind, result, answer }],
  };
};

const answerQuestion = (state, answer) => {
  const [question] = state.questions;
  if (questionToRead(state)) return { ...state, pendingAnswer: answer };
  const read = state.reads[readKey(question)] ?? [];
  // Advice compares moves with the best in the position, which may not be
  // among the ones weighed.
  const lines =
    question.kind === "reply" || read.length === 0
      ? read
      : [...read, ...(state.lines ?? [])];
  const added =
    question.kind === "candidates"
      ? answer.items
          .map((move) => buildReplyQuestion("PF6", state.fen, move))
          .filter(Boolean)
      : [];
  return advance(state, {
    ...gradeAnswer(question, answer, lines),
    answer,
    added,
  });
};

/** Take the PF7 answer without comment. */
const answerVerify = (state, answer) => ({
  ...state,
  stage: "proposed",
  verify: false,
  verifyQuestion: null,
  draft: [],
  expectation: answer && { question: state.verifyQuestion, answer },
  answers: [
    ...state.answers,
    {
      step: "PF7",
      kind: "reply",
      result: answer ? "pending" : "skipped",
      answer,
    },
  ],
});

const submit = (state, answer) =>
  state.stage === "verifying"
    ? answerVerify(state, answer)
    : answerQuestion(state, answer);

const sameItem = (a, b) => (a.uci ?? a) === (b.uci ?? b);

// ── The move ─────────────────────────────────────────────────────────────────

/** Whether the proposal is one of the best moves the learner was shown. */
const isShown = ({ bestMoves, proposal }) =>
  bestMoves?.some(({ uci }) => uci === proposal.uci) ?? false;

/** Challenge the confirmed move, or let it through. */
const settle = (state) => {
  const attempts = [
    ...state.attempts,
    {
      ...state.check,
      reason: state.reason,
      said: state.said,
      isShown: isShown(state),
    },
  ];
  const checked = { ...state, attempts };
  if (attempts.length > MAX_CHALLENGES || !shouldChallenge(state.check)) {
    return { ...checked, stage: "playing", challenge: null };
  }
  return {
    ...checked,
    stage: "challenged",
    challenge: buildChallenge({
      fen: state.fen,
      check: state.check,
      attempt: attempts.length,
    }),
  };
};

const handlers = {
  /** A new or loaded game. */
  RESET: () => initialTurn,

  /** The opponent is to move, or the game is over. */
  WAIT: (state) => freshTurn(state),

  TURN_STARTED: (state, { fen }) => ({
    ...freshTurn(state),
    stage: "reading",
    fen,
  }),

  /** The position has been read, and the questions chosen. */
  READ: (state, { fen, lines, questions = [], verify = false }) =>
    state.stage === "reading" && fen === state.fen
      ? {
          ...state,
          stage: questions.length > 0 ? "asking" : "choosing",
          lines,
          questions,
          verify,
        }
      : state,

  /**
   * A square or move was picked. Picking a square again removes it. A move stays,
   * since making it twice means they want it; UNPICKED removes it.
   */
  PICKED: (state, { item }) => {
    const question = currentQuestion(state);
    if (!question || state.pendingAnswer) return state;
    const isMultiple = question.input.endsWith("s");
    if (!isMultiple) return submit(state, { items: [item] });
    if (state.draft.some((picked) => sameItem(picked, item))) {
      return item.uci ? state : handlers.UNPICKED(state, { item });
    }
    const draft = [...state.draft, item];
    return draft.length === question.max
      ? submit(state, { items: draft })
      : { ...state, draft };
  },

  UNPICKED: (state, { item }) =>
    state.pendingAnswer
      ? state
      : {
          ...state,
          draft: state.draft.filter((picked) => !sameItem(picked, item)),
        },

  /** Only one candidate, and they are sure: go straight to proposing it. */
  DECIDED: (state) => {
    const [move] = state.draft;
    if (currentQuestion(state)?.kind !== "candidates" || !move) return state;
    const answer = { items: state.draft };
    const decided = advance(state, { result: "advice", answer });
    return handlers.PROPOSED(
      { ...decided, stage: "choosing", questions: [] },
      { proposal: move },
    );
  },

  /** "That's all". */
  SUBMITTED: (state) => {
    const question = currentQuestion(state);
    const isEnough = state.draft.length >= (question?.min ?? 1);
    return question && isEnough && !state.pendingAnswer
      ? submit(state, { items: state.draft })
      : state;
  },

  /** Plain words: the moves they could mean, and the words themselves. */
  WORDED: (state, { items, said }) => {
    const question = currentQuestion(state);
    if (!question || state.pendingAnswer) return state;
    // Only PF7 can take words that match no move; the others are judged now.
    return items.length > 0 || question.step === "PF7"
      ? submit(state, { items, said })
      : state;
  },

  ANSWERED_NONE: (state) =>
    currentQuestion(state)?.noneLabel && !state.pendingAnswer
      ? submit(state, { none: true })
      : state,

  SKIPPED: (state) => {
    if (state.stage === "verifying") return answerVerify(state, null);
    return state.stage === "asking"
      ? advance(state, { result: "skipped" })
      : state;
  },

  /** The engine has read what one question's answer depends on. */
  QUESTION_READ: (state, { fen, question, lines }) => {
    if (fen !== state.fen) return state;
    const key = readKey(question);
    const read = { ...state, reads: { ...state.reads, [key]: lines } };
    const current = currentQuestion(state);
    const isWaiting =
      state.pendingAnswer && current && readKey(current) === key;
    return isWaiting ? answerQuestion(read, state.pendingAnswer) : read;
  },

  /**
   * "Show best moves". During a question it skips the ones left: there is no
   * point in asking what the learner is about to be told.
   */
  BEST_ASKED: (state) => {
    if (!canAskBest(state)) return state;
    const asked = { ...state, hasAskedBest: true, areBestMovesHidden: false };
    return state.stage === "asking"
      ? {
          ...advance(asked, { result: "skipped" }),
          stage: "choosing",
          questions: [],
        }
      : asked;
  },

  BEST_READ: (state, { fen, moves }) =>
    fen === state.fen && state.hasAskedBest
      ? { ...state, bestMoves: moves }
      : state,

  BEST_HIDDEN: (state) => ({ ...state, areBestMovesHidden: true }),

  /**
   * "Where do I start?" During a question, it skips the ones left, so the pieces
   * can't answer them. Kept for the turn, so it also records the asking.
   */
  STUCK: (state) => {
    if (!canAskWhere(state)) return state;
    const starters =
      state.starters ?? startersFor(state.fen, state.lines ?? []);
    if (isChoosingMoves(state)) {
      return { ...state, starters, areStartersHidden: false };
    }
    const skipped = advance(state, { result: "skipped" });
    return { ...skipped, stage: "choosing", questions: [], starters };
  },

  STARTERS_HIDDEN: (state) => ({ ...state, areStartersHidden: true }),

  PROPOSED: (state, { proposal }) => {
    if (!canPropose(state)) return state;
    const proposed = {
      ...state,
      stage: "proposed",
      proposal,
      check: null,
      challenge: null,
      response: null,
    };
    const verifyQuestion =
      state.verify && buildReplyQuestion("PF7", state.fen, proposal);
    return verifyQuestion
      ? { ...proposed, stage: "verifying", verifyQuestion, draft: [] }
      : proposed;
  },

  WITHDRAWN: (state) =>
    state.stage === "proposed" || state.stage === "verifying"
      ? {
          ...state,
          stage: "choosing",
          proposal: null,
          check: null,
          verifyQuestion: null,
          draft: [],
        }
      : state,

  CONFIRMED: (state, { reason = null, said = null }) => {
    if (state.stage !== "proposed") return state;
    const confirmed = { ...state, stage: "checking", reason, said };
    return state.check ? settle(confirmed) : confirmed;
  },

  CHECKED: (state, { fen, check }) => {
    if (fen !== state.fen || check.uci !== state.proposal?.uci) return state;
    const checked = { ...state, check };
    return state.stage === "checking" ? settle(checked) : checked;
  },

  /** "Play it anyway". */
  INSISTED: (state) =>
    state.stage === "challenged"
      ? { ...state, stage: "playing", challenge: null }
      : state,

  PLAYED: (state, { knownTerms }) => {
    if (state.stage !== "playing") return state;
    const played = state.attempts.at(-1);
    const { expectation } = state;
    // A prediction about a move they gave up on is not worth reporting.
    const prediction =
      expectation?.question.move.uci === played.uci
        ? gradeExpectation(played, expectation).text
        : null;
    const steps = [...new Set(state.answers.map(({ step }) => step))];
    return freshTurn({
      feedback: buildFeedback(state.attempts, prediction, knownTerms),
      lastCp: played.cp,
      recent: [steps, ...state.recent].slice(0, 2),
    });
  },
};

/** Advance a turn by one event. Events that don't fit the stage do nothing. */
export const turnReducer = (state, event) =>
  handlers[event.type]?.(state, event) ?? state;
