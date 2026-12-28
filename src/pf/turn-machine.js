/**
 * One coached turn, as a reducer (PRD §3).
 *
 * waiting -> choosing -> proposed -> checking -> playing -> waiting
 *               ^                       |
 *               +---- challenged <------+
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
  MAX_CHALLENGES,
  shouldChallenge,
} from "@pf/challenge.js";

export const initialTurn = Object.freeze({
  /** "waiting" | "choosing" | "proposed" | "checking" | "challenged" | "playing" */
  stage: "waiting",
  fen: null,
  /** Engine lines for `fen`; null until the search ends, [] if it failed. */
  lines: null,
  /** The move on the table: { uci, san, from, to }. */
  proposal: null,
  /** The priced proposal. Held back from the learner until it matters. */
  check: null,
  /** Moves confirmed this turn, first choice first. */
  attempts: [],
  challenge: null,
  /** The protocol step tapped as the reason for this proposal, if any. */
  reason: null,
  /** About the last move played. Survives into the next turn. */
  feedback: null,
});

const PROPOSABLE = new Set(["choosing", "proposed", "challenged"]);

/** Whether the learner may put a move on the table now. */
export const canPropose = (turn) => PROPOSABLE.has(turn.stage);

/** Challenge the confirmed move, or let it through. */
const settle = (state) => {
  const attempts = [
    ...state.attempts,
    { ...state.check, reason: state.reason },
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
  WAIT: (state) => ({ ...initialTurn, feedback: state.feedback }),

  TURN_STARTED: (state, { fen }) => ({
    ...initialTurn,
    feedback: state.feedback,
    stage: "choosing",
    fen,
  }),

  READ: (state, { fen, lines }) =>
    fen === state.fen ? { ...state, lines } : state,

  PROPOSED: (state, { proposal }) =>
    canPropose(state)
      ? { ...state, stage: "proposed", proposal, check: null, challenge: null }
      : state,

  WITHDRAWN: (state) =>
    state.stage === "proposed"
      ? { ...state, stage: "choosing", proposal: null, check: null }
      : state,

  CONFIRMED: (state, { reason = null }) => {
    if (state.stage !== "proposed") return state;
    const confirmed = { ...state, stage: "checking", reason };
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

  PLAYED: (state) =>
    state.stage === "playing"
      ? { ...initialTurn, feedback: buildFeedback(state.attempts) }
      : state,
};

/** Advance a turn by one event. Events that don't fit the stage do nothing. */
export const turnReducer = (state, event) =>
  handlers[event.type]?.(state, event) ?? state;
