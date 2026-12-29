/**
 * How strong each opponent plays. A rating here is an estimate:
 *
 * - From 1300 up, Stockfish holds itself back (`elo`) on its own rating scale,
 *   which was set by games against other engines, not against people. The top
 *   settings fall short of their numbers in the time a reply gets here, so
 *   those two have the ratings they measured.
 * - That scale starts at 1320. Below it, `spread` picks loosely among moves
 *   Stockfish has read, and the rating comes from matches against the next
 *   level up. Classic was measured the same way.
 *
 * After changing anything here, measure again with `node tools/levels.mjs`.
 */
export const LEVELS = Object.freeze({
  engine: [
    {
      rating: 500,
      spread: 118,
      blurb: "Knows the rules. Often gives pieces away.",
    },
    { rating: 700, spread: 90, blurb: "Takes what it can, but misses a lot." },
    { rating: 900, spread: 74, blurb: "Guards its pieces, most of the time." },
    { rating: 1100, spread: 56, blurb: "Punishes simple mistakes." },
    {
      rating: 1300,
      elo: 1320,
      time: 300,
      blurb: "Sees short tactics, with some slips.",
    },
    { rating: 1500, elo: 1500, time: 300, blurb: "A solid club beginner." },
    { rating: 1700, elo: 1700, time: 300, blurb: "A steady club player." },
    {
      rating: 1900,
      elo: 2000,
      time: 300,
      blurb: "Strong. Loose pieces are lost.",
    },
    {
      rating: 2200,
      elo: 2600,
      time: 800,
      blurb: "Stronger than almost everyone.",
    },
    {
      rating: 3000,
      label: "Max",
      time: 2000,
      blurb: "Stockfish at its best. Nobody beats it.",
    },
  ],
  ai: [
    { rating: 100, label: "Random", depth: 0, blurb: "Plays any legal move." },
    { rating: 850, depth: 2, blurb: "Counts pieces, one move ahead." },
    { rating: 1050, depth: 3, blurb: "Counts pieces, a little further." },
  ],
});

export const DEFAULT_RATING = 900;

/** Older saves say easy, medium or hard. These are as strong as those were. */
const OLD_NAMES = {
  engine: { easy: 1700, medium: 2200, hard: 3000 },
  ai: { easy: 100, medium: 850, hard: 1050 },
};

/** What a level is called on screen. */
export const labelOf = ({ label, rating }) => label ?? `~${rating}`;

/**
 * The level closest to a saved one, so switching opponents keeps the strength.
 * @param {string} opponent "engine" or "ai"
 * @param {number|string|null} saved a rating, or an older save's name for it
 * @returns {object} one of `LEVELS[opponent]`
 */
export const levelFor = (opponent, saved) => {
  const levels = LEVELS[opponent] ?? LEVELS.engine;
  const wanted = OLD_NAMES[opponent]?.[saved] ?? Number(saved);
  const rating =
    Number.isFinite(wanted) && wanted > 0 ? wanted : DEFAULT_RATING;
  const distance = (level) => Math.abs(level.rating - rating);
  return levels.reduce((a, b) => (distance(b) < distance(a) ? b : a));
};

/** How deep Stockfish reads for the levels that pick loosely. */
export const READ_DEPTH = 3;
/** A forced mate counts as this many centipawns, so a weak level can miss it. */
const MATE_CP = 1500;

const valueOf = ({ scoreCp, mateIn }) =>
  mateIn
    ? Math.sign(mateIn) * MATE_CP
    : Math.max(-MATE_CP, Math.min(MATE_CP, scoreCp ?? 0));

/**
 * One of the moves read, the better ones more often.
 * @param {{uci: string, scoreCp: number|null, mateIn: number|null}[]} moves
 *   every legal move, scored for the side to move
 * @param {number} spread centipawns: a move this much worse than another is
 *   chosen about a third as often
 * @param {() => number} random 0 up to 1
 * @returns {string|null} the move in UCI
 */
export const pickLoosely = (moves, spread, random = Math.random) => {
  if (moves.length === 0) return null;
  const best = Math.max(...moves.map(valueOf));
  const weights = moves.map((move) =>
    Math.exp((valueOf(move) - best) / spread),
  );
  let left = random() * weights.reduce((sum, weight) => sum + weight, 0);
  const chosen = moves.find((_, index) => {
    left -= weights[index];
    return left < 0;
  });
  return (chosen ?? moves[0]).uci;
};
