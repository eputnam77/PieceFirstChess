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

// ── PF5, as the handbook actually specifies it ───────────────────────────────

/**
 * Where each piece type starts, so "completely undeveloped" is checkable.
 *
 * Rung 3 of the handbook's priority ladder is a piece that has not moved at all.
 * A piece still on its home square is the cheapest honest proxy for that: it
 * misses a knight that went out and came back, which is rare and not worth a
 * move-history dependency this module does not have.
 */
const HOME_SQUARES = Object.freeze({
  w: { n: ["b1", "g1"], b: ["c1", "f1"], r: ["a1", "h1"], q: ["d1"] },
  b: { n: ["b8", "g8"], b: ["c8", "f8"], r: ["a8", "h8"], q: ["d8"] },
});

/**
 * Opening, middlegame or endgame — enough phase to pick a rung.
 *
 * The handbook's PF5 gives the king opposite advice in two phases ("castle
 * early when the center can open" against "in the endgame, activate
 * aggressively"), so a phase-blind reading of the step cannot follow it. The
 * test is deliberately crude and material-only: counting pieces is reproducible
 * from a FEN, whereas "is the center about to open" is not.
 * @param {object} game the position
 * @returns {string} "opening", "middlegame" or "endgame"
 */
export const phaseOf = (game) => {
  const me = game.turn();
  let officers = 0;
  for (const type of ["n", "b", "r", "q"]) {
    for (const color of ["w", "b"]) {
      officers += game.findPiece({ type, color }).length;
    }
  }
  if (officers <= 6) return "endgame";

  const home = HOME_SQUARES[me];
  const undeveloped = ["n", "b"].some((type) =>
    home[type].some((square) => game.get(square)?.type === type),
  );
  return undeveloped ? "opening" : "middlegame";
};

/**
 * PF5's candidates, following the handbook's own priority ladder.
 *
 * `docs/PF7/PieceFirst_7_Handbook.md` PF5 lists seven rungs in order, opening
 * with **unsafe king** and **completely undeveloped piece**, and tells the king
 * to castle early and to activate in the endgame. None of that was implemented:
 * the shipped detector is rung 6 alone — a mobility minimum over N/B/R/Q — which
 * is why `npm run experiment:coverage` found that no PF step proposes castling
 * in any of 30 positions where it is legal, and that PF5 named the engine's move
 * once in 165 quiet positions.
 *
 * Implemented here, in the book's order:
 *
 * 1. **Unsafe king.** Castling, whenever it is still legal. In the endgame the
 *    same rung inverts, as the book says it does, and the king's own moves
 *    become the improvement.
 * 3. **Completely undeveloped piece.** Anything still sitting on its home
 *    square, which in the opening is nearly always the real answer.
 * 6. **Bad minor piece.** The mobility minimum that used to be the whole step.
 *
 * Rungs 2, 4, 5 and 7 are not implemented. Rung 2 overlaps PF2 almost entirely,
 * and 4/5/7 are refinements on 6 rather than new sources of candidates — worth
 * adding only if the measurement says the first three do not close the gap.
 * @param {object} game the position
 * @returns {Set<string>} SAN of the improving moves
 */
export const pf5Rungs = (game) => {
  const phase = phaseOf(game);
  const me = game.turn();
  const moves = game.moves({ verbose: true });

  // Rung 1 — the king. Castle while you can; activate once it is safe to.
  const king = new Set();
  if (phase === "endgame") {
    for (const move of moves) if (move.piece === "k") king.add(move.san);
  } else {
    for (const move of moves) {
      if (move.san.startsWith("O-O")) king.add(move.san);
    }
  }

  // Rung 2 — trapped. A piece with no legal move at all, which is not the same
  // as a piece under attack (that is PF2's job) and is why this rung is not the
  // overlap it first looked like.
  //
  // It names a square and contributes **no moves** — by definition a trapped
  // piece cannot move. That is the honest shape: the step has identified the
  // problem, and the moves that fix it belong to whatever is burying the piece.
  // A Ruy rook on a1 behind an undeveloped b1 knight and c1 bishop is exactly
  // this, and it is the position where naming the bishop instead is wrong.
  const mobilityAll = new Map();
  for (const move of moves) {
    mobilityAll.set(move.from, (mobilityAll.get(move.from) ?? 0) + 1);
  }
  //
  // It also requires that development has *started* — at least one minor off
  // its home square. Without that guard the rung fires on the initial position,
  // where the queen and both rooks have no moves and naming any of them is
  // silly: nothing is trapped on move one, the game has not begun. (The shipped
  // detector had this bug too, reporting "your Qd1 has no moves at all" from
  // the starting position; it was invisible because nobody asks for a readout
  // there.)
  const minorsHome = [...HOME_SQUARES[me].n, ...HOME_SQUARES[me].b];
  const developmentStarted = minorsHome.some(
    (square) => game.get(square)?.color !== me,
  );

  const trapped = [];
  if (developmentStarted) {
    for (const type of ["n", "b", "r", "q"]) {
      for (const square of game.findPiece({ type, color: me })) {
        if (!mobilityAll.has(square)) {
          trapped.push({ square, value: PIECE_VALUE[type] });
        }
      }
    }
  }
  trapped.sort((a, b) => b.value - a.value || a.square.localeCompare(b.square));

  // Rung 3 — anything that has not moved yet.
  const home = HOME_SQUARES[me];
  const undevelopedSquares = new Set();
  for (const [type, squares] of Object.entries(home)) {
    for (const square of squares) {
      const piece = game.get(square);
      if (piece?.type === type && piece?.color === me) {
        undevelopedSquares.add(square);
      }
    }
  }
  const undeveloped = new Set(
    moves
      .filter((move) => undevelopedSquares.has(move.from))
      .map((move) => move.san),
  );

  // Which undeveloped piece to name. **Minor pieces first**, and that ordering
  // is not the one rung 6 uses. Part V's opening priorities are develop the
  // minors, secure the king, *then* connect the rooks — so an undeveloped rook
  // on move ten is normal and an undeveloped bishop is the problem. Ranking by
  // value instead would name the rook, which is how this first pointed at a8 in
  // a French where the whole teaching point is the c8 bishop.
  const DEVELOP_ORDER = { n: 0, b: 0, r: 1, q: 2 };
  const mobility = new Map();
  for (const move of moves) {
    mobility.set(move.from, (mobility.get(move.from) ?? 0) + 1);
  }
  // Minors first; then a piece that can actually move, because "develop your
  // Bc1" in the initial position names a bishop with nowhere to go while the
  // knights are the move; then the least mobile of those.
  const [undevelopedPick] = [...undevelopedSquares].sort(
    (a, b) =>
      (DEVELOP_ORDER[game.get(a)?.type] ?? 3) -
        (DEVELOP_ORDER[game.get(b)?.type] ?? 3) ||
      (mobility.has(b) ? 1 : 0) - (mobility.has(a) ? 1 : 0) ||
      (mobility.get(a) ?? 0) - (mobility.get(b) ?? 0) ||
      a.localeCompare(b),
  );

  // Rung 6 — the worst-placed piece by mobility, which is the old whole step.
  const worst = worstPieceSquare(game);
  const worstMoves = new Set(
    worst
      ? moves.filter((move) => move.from === worst).map((move) => move.san)
      : [],
  );

  const kingSquare = game.findPiece({ type: "k", color: me })[0] ?? null;

  return [
    {
      rung: "king",
      moves: king,
      // Named whenever the rung is live — the king to activate in an endgame,
      // or the uncastled king in the center. Null when neither applies, so the
      // ladder falls through to the next rung.
      square: king.size > 0 ? kingSquare : null,
      phase,
    },
    { rung: "trapped", moves: new Set(), square: trapped[0]?.square ?? null },
    {
      rung: "undeveloped",
      moves: undeveloped,
      square: undevelopedPick ?? null,
    },
    { rung: "worst", moves: worstMoves, square: worst },
  ];
};

/**
 * The rung that names the problem — the first with a piece to point at.
 *
 * Separate from {@link pf5RankedCandidates} on purpose, because the two
 * questions genuinely diverge on one rung. "Which piece is worst?" can answer
 * the trapped rook*; "what should I consider playing?" cannot, because the
 * rook has no moves. Collapsing them would force a choice between naming the
 * wrong piece and proposing nothing.
 * @param {object} game the position
 * @returns {object|null} `{ rung, moves, square, phase? }`, or null
 */
export const pf5TopRung = (game) =>
  pf5Rungs(game).find(({ square }) => square !== null) ?? null;

/** Every rung at once. Widest reading, and the one that overshoots. */
export const pf5LadderCandidates = (game) =>
  new Set(pf5Rungs(game).flatMap(({ moves }) => [...moves]));

/**
 * The highest rung that has anything on it, and only that one.
 *
 * This is what the handbook actually says. "Default **order** for improvement"
 * is a priority list, not a union: you castle *or* you develop *or* you fix your
 * worst piece, and you do the first one that applies. Taking the union instead
 * measured 48% breadth in quiet positions and 94% in endgames — at which point
 * the step says "consider nearly everything", and PF6's own instruction to
 * compare 2–4 serious candidates becomes impossible to follow.
 *
 * A shortlist that is half the legal moves is not a shortlist.
 * @param {object} game the position
 * @returns {Set<string>} SAN of the improving moves on the top live rung
 */
export const pf5RankedCandidates = (game) =>
  pf5Rungs(game).find(({ moves }) => moves.size > 0)?.moves ?? new Set();

/**
 * Every move of the worst-placed piece.
 *
 * The step says "improve your worst piece", so the candidate set is that
 * piece's moves. A piece with no moves contributes nothing, which is the honest
 * reading: the step named the problem but proposed no move.
 *
 * This is rung 6 of the ladder above, and it is what the app ships today. It is
 * kept as its own export so `scripts/pf7-coverage.js` can measure the two side
 * by side rather than asserting the new one is better.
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
 * no* checks, captures or threats left at all. Moves already claimed by a more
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
export const protocolCandidates = (fen, { pf5 = "ranked" } = {}) => {
  const game = new Chess(fen);
  const legal = new Set(game.moves());

  const pf2Set = pf2Candidates(game);
  const pf3 = pf3Candidates(game);
  const pf4 = pf4Candidates(game);
  const pf5By = {
    shipped: pf5Candidates,
    ladder: pf5LadderCandidates,
    ranked: pf5RankedCandidates,
  };
  const pf5Set = (pf5By[pf5] ?? pf5Candidates)(game);

  const strict = new Set([...pf2Set, ...pf3.all, ...pf4, ...pf5Set]);
  const pf45 = pf45Candidates(game, strict);

  return {
    legal,
    byStep: {
      PF2: pf2Set,
      "PF3.checks": pf3.checks,
      "PF3.captures": pf3.captures,
      "PF3.threats": pf3.threats,
      PF4: pf4,
      PF5: pf5Set,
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
