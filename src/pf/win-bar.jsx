import { WINNING_CHANCE, winChance } from "@pf/verdict.js";

const percent = (chance) => Math.round(chance * 100);

/** The bar in words: "You're clearly ahead after your last move." */
const summaryOf = (white, playerColor) => {
  const lead = Math.abs(white - 0.5);
  if (lead < WINNING_CHANCE.even) return "About even after your last move.";
  const isLearner = white > 0.5 === (playerColor === "white");
  const how =
    lead < WINNING_CHANCE.better
      ? "a little better"
      : lead < WINNING_CHANCE.ahead
        ? "clearly ahead"
        : "winning";
  return `${isLearner ? "You're" : "They're"} ${how} after your last move.`;
};

/**
 * Each side's chance to win, from Stockfish's score after the learner's last
 * move. It never reflects the position being thought about.
 * @param {object} props component props
 * @param {{cp: number|null, mate: number|null}|null} props.score White's side
 * @param {string} props.playerColor "white" or "black"
 */
const WinBar = ({ score, playerColor }) => {
  const white = winChance(score);
  const isKnown = white !== null;
  return (
    <div data-testid="win-bar">
      <div
        className="relative h-6 overflow-hidden rounded-lg border border-border bg-white"
        title="Chance to win, estimated from Stockfish's score"
      >
        <div
          className="absolute inset-y-0 left-0 bg-black transition-all duration-500 ease-out motion-reduce:transition-none"
          style={{ width: `${isKnown ? 100 - percent(white) : 50}%` }}
        />
        {/* White text that inverts: black where the bar behind it is white. */}
        <div className="absolute inset-0 flex items-center justify-between px-2 text-xs font-semibold text-white mix-blend-difference">
          <span>Black{isKnown && ` ${100 - percent(white)}%`}</span>
          <span>{isKnown && `${percent(white)}% `}White</span>
        </div>
      </div>
      <p className="mt-1.5 text-xs text-muted-foreground">
        {isKnown ? summaryOf(white, playerColor) : "Shown after your move."}
      </p>
    </div>
  );
};

export default WinBar;
