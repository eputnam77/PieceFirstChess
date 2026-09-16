/**
 * What the protocol would *consider* — the candidate sets behind the readout.
 *
 * `readout.js` answers the eight questions in prose. This answers them as move
 * sets, which is the form you need to ask the question nobody has measured:
 *
 * > Over N positions, what fraction of Stockfish's best moves would PF7's
 * > candidate generation have even considered?
 *
 * The "none of the above" bucket is the protocol's blind spot, measured rather
 * than argued (`docs/ai-notes.md` §2). `scripts/pf7-coverage.js` is the harness;
 * this module is the definition it measures.
 *
 * Three rules this module holds to, because a generous detector would make the
 * experiment say nothing:
 *
 * - **The sets are untruncated.** `readout.js` prints "checks: Qh5+, Rd8+, …"
 *   through `listOf`, which is a display cap. Measuring against a display cap
 *   would understate coverage, so nothing here is sliced for presentation.
 * - **The thresholds are the readout's own**, including its limit on how many
 *   quiet moves get probed for threats. Those limits are part of what the app
 *   actually does; raising them here would measure a protocol the learner is
 *   not being taught.
 * - **PF4.5 is reported separately and never folded into the strict union.**
 *   Prophylaxis is the one step whose candidate set can be made to swallow the
 *   whole move list — almost any move perturbs what the opponent can do. It is
 *   measured under an explicit, narrow definition and reported as its own
 *   column, so a generous reading cannot quietly inflate the headline.
 *
 * Pure module: FEN in, sets of SAN out. No engine, no React, no I/O.
 */

import { Chess } from "chess.js";

import { looseMaterial } from "@/lib/pf-error-log";

/**
 * How many quiet moves get probed for a threat.
 *
 * This is `readout.js`'s own `threatMoves` default, repeated rather than
 * imported because it is not exported there. `candidates.test.js` asserts the
 * two agree on real positions, so a change to one that is not made to the other
 * fails the suite rather than silently splitting the definition.
 */
export const THREAT_PROBE_LIMIT = 40;

/** The same limit the readout uses when reading the opponent's wants. */
export const OPPONENT_PROBE_LIMIT = 24;

const other = (color) => (color === "w" ? "b" : "w");

/** `chess.js` flags a capture with `c` and en passant with `e`. */
const isCapture = (move) =>
  move.flags.includes("c") || move.flags.includes("e");

/** The largest value among a side's loose pieces, or 0 when nothing hangs. */
const looseWorst = (game, color) =>
  Math.max(0, ...looseMaterial(game, color).map((piece) => piece.value));

/** A position one move on, without disturbing the caller's game. */
const after = (game, san) => {
  const probe = new Chess(game.fen());
  probe.move(san);
  return probe;
};

/**
 * The same position with the other side to move, or null when that is not a
 * position — you cannot hand over the move while in check.
 * @param {string} fen the position
 * @returns {object|null} a `chess.js` game, or null
 */
export const withTurnFlipped = (fen) => {
  const parts = fen.split(" ");
  parts[1] = parts[1] === "w" ? "b" : "w";
  parts[3] = "-";
  try {
    const game = new Chess(parts.join(" "));
    return game.isCheck() ? null : game;
  } catch {
    return null;
  }
};

// ── PF2 SAFETY — what rescues something that is hanging ──────────────────────

/**
 * Moves that answer an emergency.
 *
 * Defined by outcome rather than by intent: a move is a PF2 candidate when,
 * after it, the worst thing hanging for the mover is worth strictly less than
 * before. That covers moving the piece, defending it, blocking, capturing the
 * attacker and counter-check-with-tempo without enumerating those cases, and it
 * says the honest thing when nothing is hanging — the empty set.
 * @param {object} game the position
 * @returns {Set<string>} SAN of the moves that reduce what is hanging
 */
export const pf2Candidates = (game) => {
  const me = game.turn();
  const before = looseWorst(game, me);
  if (before === 0) return new Set();

  const found = new Set();
  for (const move of game.moves()) {
    if (looseWorst(after(game, move), me) < before) found.add(move);
  }
  return found;
};

// ── PF3 FORCE — checks, captures, threats ────────────────────────────────────

/**
 * Quiet moves that create a threat, by the readout's own definition: after the
 * move, something of the opponent's hangs that did not hang before.
 * @param {object} game the position
 * @param {number} [limit] how many quiet moves to probe
 * @returns {Set<string>} SAN of the threatening moves
 */
export const threatCandidates = (game, limit = THREAT_PROBE_LIMIT) => {
  const me = game.turn();
  const before = looseWorst(game, other(me));

  const quiet = game
    .moves({ verbose: true })
    .filter((move) => !isCapture(move) && !move.san.includes("+"))
    .slice(0, limit);

  const found = new Set();
  for (const move of quiet) {
    if (looseWorst(after(game, move.san), other(me)) > before) {
      found.add(move.san);
    }
  }
  return found;
};

/**
 * The forcing sweep, split so a miss can be attributed to the right third.
 * @param {object} game the position
 * @returns {object} `{ checks, captures, threats, all }`, each a `Set`
 */
export const pf3Candidates = (game) => {
  const moves = game.moves({ verbose: true });
  const checks = new Set(
    moves
      .filter((move) => move.san.includes("+") || move.san.includes("#"))
      .map((move) => move.san),
  );
  const captures = new Set(
    moves.filter((move) => isCapture(move)).map((move) => move.san),
  );
  const threats = threatCandidates(game);
  return {
    checks,
    captures,
    threats,
    all: new Set([...checks, ...captures, ...threats]),
  };
};

// ── PF4 BREAK — pawn moves that change the structure ─────────────────────────

/**
 * Pawn breaks: a non-capturing pawn move that either attacks an enemy pawn or
 * offers itself to one. The readout's definition, unchanged.
 * @param {object} game the position
 * @returns {Set<string>} SAN of the breaks
 */
export const pf4Candidates = (game) => {
  const me = game.turn();
  const found = new Set();
  for (const move of game.moves({ verbose: true })) {
    if (move.piece !== "p" || isCapture(move)) continue;
    const probe = after(game, move.san);
    const enemyPawns = probe.findPiece({ type: "p", color: other(me) });
    const attacksAPawn = enemyPawns.some((square) =>
      probe.attackers(square, me).includes(move.to),
    );
    const offeredToAPawn = probe
      .attackers(move.to, other(me))
      .some((square) => probe.get(square)?.type === "p");
    if (attacksAPawn || offeredToAPawn) found.add(move.san);
  }
  return found;
};

// ── PF5 PIECEFIRST — improve the worst piece ─────────────────────────────────

const PIECE_VALUE = { n: 3, b: 3, r: 5, q: 9 };

/**
 * The square holding the piece doing the least.
 *
 * Mobility as the proxy, ties broken by value — a queen with two squares wastes
 * more than a knight with two. Pawns and the king are excluded; neither is a
 * piece you "improve" in the sense the step means. This must agree with
 * `readout.js`'s `pf5WorstPiece`, and `candidates.test.js` checks that it does.
 * @param {object} game the position
 * @returns {string|null} the square, or null when only pawns and a king remain
 */
export const worstPieceSquare = (game) => {
  const me = game.turn();
  const mobility = new Map();
  for (const move of game.moves({ verbose: true })) {
    mobility.set(move.from, (mobility.get(move.from) ?? 0) + 1);
  }

  const pieces = [];
  for (const type of ["n", "b", "r", "q"]) {
    for (const square of game.findPiece({ type, color: me })) {
      pieces.push({
        square,
        value: PIECE_VALUE[type],
        moves: mobility.get(square) ?? 0,
      });
    }
  }
  if (pieces.length === 0) return null;

  pieces.sort((a, b) => a.moves - b.moves || b.value - a.value);
  return pieces[0].square;
};

/**
 * Every move of the worst-placed piece.
 *
 * The step says "improve your worst piece", so the candidate set is that
 * piece's moves. A piece with no moves contributes nothing, which is the honest
 * reading: the step named the problem but proposed no move.
 * @param {object} game the position
 * @returns {Set<string>} SAN of the worst piece's moves
 */
export const pf5Candidates = (game) => {
  const square = worstPieceSquare(game);
  if (!square) return new Set();
  return new Set(
    game
      .moves({ verbose: true })
      .filter((move) => move.from === square)
      .map((move) => move.san),
  );
};

// ── PF4.5 PREVENT — prophylaxis, deliberately narrow ─────────────────────────

/**
 * What the opponent wants: their checks, their captures, and their threats.
 * @param {string} fen the position
 * @returns {Set<string>} SAN of their wants, in *their* position
 */
export const opponentWants = (fen) => {
  const theirs = withTurnFlipped(fen);
  if (!theirs) return new Set();
  const moves = theirs.moves({ verbose: true });
  return new Set([
    ...moves
      .filter((move) => move.san.includes("+") || move.san.includes("#"))
      .map((move) => move.san),
    ...moves.filter((move) => isCapture(move)).map((move) => move.san),
    ...threatCandidates(theirs, OPPONENT_PROBE_LIMIT),
  ]);
};

/**
 * Whether the opponent wants *anything* — the same question as
 * `opponentWants(fen).size > 0`, answered without building the set.
 *
 * This is the hot path. `pf45Candidates` asks it once per legal move, and the
 * threat probe behind `opponentWants` replays up to `OPPONENT_PROBE_LIMIT`
 * positions each time. Checking for a check or a capture first costs one move
 * generation and answers the question for the large majority of positions, so
 * the probe only runs where it can actually change the answer.
 * @param {string} fen the position
 * @returns {boolean} true when they have a check, a capture or a threat
 */
const opponentWantsAnything = (fen) => {
  const theirs = withTurnFlipped(fen);
  if (!theirs) return false;
  const moves = theirs.moves({ verbose: true });
  for (const move of moves) {
    if (move.san.includes("+") || move.san.includes("#")) return true;
    if (isCapture(move)) return true;
  }
  return threatCandidates(theirs, OPPONENT_PROBE_LIMIT).size > 0;
};

/**
 * Moves that take the opponent's ideas away.
 *
 * **Narrow on purpose.** The tempting definition — "any move that shrinks what
 * they can do" — fires on almost every move, because moving a piece removes
 * whatever could have captured it. A union built on that reaches ~100% coverage
 * and the experiment measures nothing.
 *
 * So prophylaxis here means the strong form: after the move the opponent has
 * *no* checks, captures or threats left at all. Moves already claimed by a more
 * concrete step are excluded, so this set is the residue — moves whose whole
 * point is that the opponent's plan stopped working.
 * @param {object} game the position
 * @param {Set<string>} exclude SAN already claimed by a more concrete step
 * @returns {Set<string>} SAN of the prophylactic moves
 */
export const pf45Candidates = (game, exclude = new Set()) => {
  if (!opponentWantsAnything(game.fen())) return new Set();

  const found = new Set();
  for (const move of game.moves()) {
    if (exclude.has(move)) continue;
    if (!opponentWantsAnything(after(game, move).fen())) found.add(move);
  }
  return found;
};

// ── The union ────────────────────────────────────────────────────────────────

/**
 * Every candidate the protocol generates for a position, by step.
 *
 * `strict` is the union of the four steps with concrete, board-checkable
 * definitions (PF2, PF3, PF4, PF5). `generous` adds PF4.5. Both are reported,
 * because the gap between them *is* the finding about prophylaxis.
 * @param {string} fen the position
 * @returns {object} `{ legal, byStep, strict, generous }`
 */
export const protocolCandidates = (fen) => {
  const game = new Chess(fen);
  const legal = new Set(game.moves());

  const pf2 = pf2Candidates(game);
  const pf3 = pf3Candidates(game);
  const pf4 = pf4Candidates(game);
  const pf5 = pf5Candidates(game);

  const strict = new Set([...pf2, ...pf3.all, ...pf4, ...pf5]);
  const pf45 = pf45Candidates(game, strict);

  return {
    legal,
    byStep: {
      PF2: pf2,
      "PF3.checks": pf3.checks,
      "PF3.captures": pf3.captures,
      "PF3.threats": pf3.threats,
      PF4: pf4,
      PF5: pf5,
      "PF4.5": pf45,
    },
    strict,
    generous: new Set([...strict, ...pf45]),
  };
};

/**
 * The steps that would have surfaced one specific move.
 * @param {object} candidates output of {@link protocolCandidates}
 * @param {string} san the move to attribute
 * @returns {string[]} step names, or `[]` for the blind spot
 */
export const stepsProposing = (candidates, san) =>
  Object.entries(candidates.byStep)
    .filter(([, set]) => set.has(san))
    .map(([step]) => step);
