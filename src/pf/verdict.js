/**
 * The app's adjudicator.
 *
 * The only place that turns engine numbers into judgements, so the same move in
 * the same position gets the same verdict during play and in the game report.
 *
 * It is a consistent opinion under a recorded analysis budget, not ground truth:
 * a shallow score is this engine's view at this budget. Rules outrank it.
 *
 * ## Conventions
 *
 * - **cpLoss** is always ≥ 0 and from the *mover's* perspective: how much worse
 *   the played move is than the best available one.
 * - **Line scores** (`scoreCp`) arrive in the *side-to-move* perspective, which
 *   is what `candidateSpread` expects.
 * - Mates are folded into a scalar so that mate-in-1 outranks mate-in-5.
 *
 * Pure module: no React, no I/O, no worker.
 */

// ─── Move quality ────────────────────────────────────────────────────────────

/**
 * The frozen quality table, in centipawns lost versus the best available move.
 *
 * These numbers are the **migration source**: they are exactly what
 * `analyzer.js` and the old live coach each defined separately before this
 * module existed, so no verdict shifts under a learner on upgrade. Changing a
 * boundary here re-grades every past game report, so treat the table as frozen
 * unless there is a reason to accept that.
 *
 * `score` feeds the game report's per-move score; `emoji`/`color`/`blurb` are
 * presentation carried along so consumers do not re-derive them.
 */
export const QUALITY_LEVELS = Object.freeze(
  [
    {
      max: 15,
      label: "Brilliant",
      emoji: "💎",
      color: "cyan",
      score: 100,
      blurb: "top-engine  level",
    },
    {
      max: 30,
      label: "Excellent",
      emoji: "✨",
      color: "emerald",
      score: 95,
      blurb: "very strong move",
    },
    {
      max: 70,
      label: "Good",
      emoji: "👍",
      color: "green",
      score: 85,
      blurb: "solid choice",
    },
    {
      max: 150,
      label: "Inaccuracy",
      emoji: "⚠️",
      color: "yellow",
      score: 65,
      blurb: "minor imprecision",
    },
    {
      max: 300,
      label: "Mistake",
      emoji: "❌",
      color: "orange",
      score: 35,
      blurb: "significant error",
    },
    {
      max: Infinity,
      label: "Blunder",
      emoji: "💥",
      color: "red",
      score: 10,
      blurb: "serious error",
    },
  ].map((level) => Object.freeze(level)),
);

/**
 * The verdict used when the engine gave no usable answer.
 *
 * "Good" rather than "unknown", because both call sites it replaces already
 * defaulted that way and an unknown verdict has nowhere to render. A missing
 * engine answer must never look like a blunder.
 */
export const DEFAULT_QUALITY = QUALITY_LEVELS[2];

/** Largest cpLoss any single move is credited with. */
export const MAX_CP_LOSS = 1000;

/** Scalar magnitude standing in for a forced mate. */
export const MATE_SCORE_CP = 30_000;

/**
 * Classify a move by how many centipawns it gave away versus the best move.
 * @param {number|null|undefined} cpLoss centipawns lost, from the mover's side
 * @returns {object} one frozen entry of {@link QUALITY_LEVELS}
 */
export const verdictFor = (cpLoss) => {
  if (cpLoss === null || cpLoss === undefined || Number.isNaN(cpLoss)) {
    return DEFAULT_QUALITY;
  }
  const loss = Math.max(0, cpLoss);
  for (const level of QUALITY_LEVELS) {
    if (loss <= level.max) return level;
  }
  return QUALITY_LEVELS.at(-1);
};

/**
 * Whether a verdict is an error worth putting in front of the learner again.
 * @param {string} label a `QUALITY_LEVELS` label
 * @returns {boolean} true for Mistake and Blunder
 */
export const isError = (label) => label === "Mistake" || label === "Blunder";

/** Beyond this, in centipawns, a game counts as already won or lost. */
export const DECISIVE_CP = 600;

/**
 * Whether a move leaves an already decided game decided the same way.
 *
 * Both scores are from the mover's side. Dropping from +12 to +8 costs a lot of
 * centipawns and changes nothing, so it is not worth stopping the game for.
 * @param {number|null} cpBefore best score available before the move
 * @param {number|null} cpAfter score the move reaches
 * @returns {boolean} true when both are winning, or both are losing
 */
export const isAlreadyDecided = (cpBefore, cpAfter) => {
  if (typeof cpBefore !== "number" || typeof cpAfter !== "number") return false;
  return (
    Math.min(cpBefore, cpAfter) >= DECISIVE_CP ||
    Math.max(cpBefore, cpAfter) <= -DECISIVE_CP
  );
};

// ─── Chance to win ───────────────────────────────────────────────────────────

/** How far from even a chance must be to be called more than "about even". */
export const WINNING_CHANCE = Object.freeze({
  even: 0.08,
  better: 0.2,
  ahead: 0.38,
});

/** How fast a centipawn lead turns into wins. Lichess fitted it to real games. */
const CHANCE_PER_CP = 0.003_682_08;

/**
 * White's chance to win, estimated from the engine's score. For showing only:
 * moves are graded on centipawns.
 * @param {{cp: number|null, mate: number|null}|null} score from White's side
 * @returns {number|null} 0 to 1, or null without a score
 */
export const winChance = (score) => {
  if (!score) return null;
  if (score.mate) return score.mate > 0 ? 1 : 0;
  if (typeof score.cp !== "number") return null;
  return 1 / (1 + Math.exp(-CHANCE_PER_CP * score.cp));
};

// ─── Relative loss ───────────────────────────────────────────────────────────

/**
 * Centipawn loss of a move versus the best that was available.
 *
 * Relative rather than absolute, which matters when already losing: a move that
 * holds −2.1 in a −2.3 position is a good move, not a loss.
 *
 * Both arguments must already be in the same perspective — the mover's — with
 * higher meaning better for the mover.
 * @param {number|null|undefined} cpBefore best evaluation available before the move
 * @param {number|null|undefined} cpAfter evaluation actually reached by the move
 * @returns {number|null} loss in centipawns, clamped to `[0, MAX_CP_LOSS]`, or null
 */
export const practicalLoss = (cpBefore, cpAfter) => {
  if (
    cpBefore === null ||
    cpBefore === undefined ||
    Number.isNaN(cpBefore) ||
    cpAfter === null ||
    cpAfter === undefined ||
    Number.isNaN(cpAfter)
  ) {
    return null;
  }
  return Math.min(MAX_CP_LOSS, Math.max(0, cpBefore - cpAfter));
};

// ─── Candidates ──────────────────────────────────────────────────────────────

/**
 * Collapse one engine line's score to a single comparable number.
 *
 * Mate is folded to `±(MATE_SCORE_CP − |mateIn|)`, so a faster mate outranks a
 * slower one and any mate outranks any centipawn score.
 * @param {{scoreCp: number|null, isMate: boolean, mateIn: number|null}} line one engine line
 * @returns {number|null} comparable score in the side-to-move perspective
 */
export const lineScoreCp = (line) => {
  if (!line) return null;
  if (line.isMate && line.mateIn !== null && line.mateIn !== undefined) {
    const magnitude = MATE_SCORE_CP - Math.min(Math.abs(line.mateIn), 1000);
    return line.mateIn >= 0 ? magnitude : -magnitude;
  }
  return line.scoreCp ?? null;
};

/**
 * Rank a MultiPV result into candidates with their loss against the best line.
 *
 * The input is `analyze()`'s `lines` array, whose scores are in the
 * side-to-move perspective — which is also the mover's perspective, so the
 * losses come out directly comparable to {@link QUALITY_LEVELS}.
 *
 * Lines the engine could not score are dropped rather than ranked last, because
 * an unscored line is an absence of evidence, not evidence of a bad move.
 * @param {Array<object>} lines `analyze()` result lines
 * @returns {Array<object>} ranked candidates, best first
 */
export const candidateSpread = (lines) => {
  if (!Array.isArray(lines) || lines.length === 0) return [];

  const scored = lines
    .map((line) => ({ line, cp: lineScoreCp(line) }))
    .filter((entry) => entry.cp !== null)
    .sort((a, b) => b.cp - a.cp);

  if (scored.length === 0) return [];

  const [best] = scored;
  return scored.map((entry, index) => {
    const cpLoss = Math.min(MAX_CP_LOSS, Math.max(0, best.cp - entry.cp));
    const [firstMove = null] = entry.line.pv ?? [];
    return {
      rank: index + 1,
      uci: firstMove,
      pv: entry.line.pv ?? [],
      cp: entry.cp,
      scoreCp: entry.line.scoreCp ?? null,
      isMate: Boolean(entry.line.isMate),
      mateIn: entry.line.mateIn ?? null,
      depth: entry.line.depth ?? null,
      cpLoss,
      verdict: verdictFor(cpLoss).label,
    };
  });
};

// ─── The analysis budget contract ────────────────────────────────────────────

/**
 * Every search the app runs, with its wall-clock ceiling.
 *
 * `analyze()` has a single `_pending` slot, so two overlapping requests orphan
 * the first — neither resolved nor rejected — and whatever awaits it waits
 * forever. Separately, a depth search has no time bound at all: on this
 * single-threaded lite WASM build a cluttered middlegame at depth 12 can take
 * tens of seconds. Together those are the app's whole hang class.
 *
 * So the rule: **no call passes fewer than both bounds.** `depth`
 * is the search's target and `movetimeMs` its ceiling — the engine stops at
 * whichever comes first — while `timeoutMs` is the caller's escape hatch if the
 * worker never answers at all.
 *
 * Budgets are tuned here and nowhere else. They are falsifiable parameters:
 * every one is a guess about what a learner will sit through.
 */
export const ANALYSIS_BUDGETS = Object.freeze({
  /**
   * The position on the learner's turn. Several lines, because the same search
   * prices the move they go on to propose when it is one of them.
   */
  turnRead: { depth: 16, multiPV: 3, movetimeMs: 1_500, timeoutMs: 10_000 },

  /** The position after a proposed move that `turnRead` did not cover. */
  moveCheck: { depth: 16, multiPV: 1, movetimeMs: 1_000, timeoutMs: 10_000 },

  /**
   * The opponent's replies to a move the learner is asked about. Several lines,
   * because a reply nearly as good as the best one is a right answer too.
   */
  replyRead: { depth: 12, multiPV: 4, movetimeMs: 1_200, timeoutMs: 10_000 },

  /** A second, deeper look at the few moves about to be shown as the best. */
  bestMoves: { depth: 20, multiPV: 3, movetimeMs: 2_000, timeoutMs: 10_000 },

  /**
   * Pawn breaks, or moves of the pieces PF5 might name. Enough lines that a
   * sound one is not crowded out by the others.
   */
  adviceRead: { depth: 14, multiPV: 8, movetimeMs: 1_200, timeoutMs: 10_000 },
});

/**
 * The budget for one use case.
 * @param {string} useCase a key of {@link ANALYSIS_BUDGETS}
 * @returns {{depth: number, multiPV: number, movetimeMs: number, timeoutMs: number}} the frozen budget
 * @throws {Error} on an unknown use case, so a typo cannot silently mean "no bound"
 */
export const analysisBudget = (useCase) => {
  const budget = ANALYSIS_BUDGETS[useCase];
  if (!budget) {
    throw new Error(
      `Unknown analysis budget "${useCase}". Add it to ANALYSIS_BUDGETS in src/pf/verdict.js rather than passing numbers at the call site.`,
    );
  }
  return budget;
};

/**
 * Spread a budget into `analyze()`'s positional arguments.
 *
 * `engine.analyze(fen, ...analyzeArguments("turnRead"))` is the whole call, which is
 * what keeps the four numbers from drifting apart between call sites.
 * @param {string} useCase a key of {@link ANALYSIS_BUDGETS}
 * @returns {Array<number>} `[depth, multiPV, timeoutMs, movetimeMs]`
 */
export const analyzeArguments = (useCase) => {
  const { depth, multiPV, timeoutMs, movetimeMs } = analysisBudget(useCase);
  return [depth, multiPV, timeoutMs, movetimeMs];
};
