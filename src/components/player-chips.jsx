import { capturedText } from "@pf/captures.js";
import { LEVELS, labelOf, levelFor } from "@pf/levels.js";

const OPPONENTS = [
  { value: "engine", label: "Stockfish" },
  { value: "ai", label: "Classic" },
];

const SELECT =
  "min-w-0 cursor-pointer rounded-md bg-transparent py-0.5 text-xs font-semibold text-primary";

const Chip = ({ color, isOnMove, captured, label, children }) => (
  <div
    role="group"
    aria-label={label}
    className={`flex items-center gap-1.5 rounded-full border bg-card px-3 py-1 text-xs shadow-sm ${
      isOnMove ? "border-primary ring-1 ring-primary" : "border-border"
    }`}
  >
    <span
      aria-hidden="true"
      className={`h-3.5 w-3.5 shrink-0 rounded-full border border-stone-500 ${color === "white" ? "bg-white" : "bg-black"}`}
    />
    {children}
    <span
      className="text-muted-foreground tabular-nums"
      title={capturedText(captured)}
      aria-label={capturedText(captured)}
      role="img"
    >
      ×{captured.length}
    </span>
  </div>
);

/**
 * Who is playing: each side's color, how many pieces it has captured, and the
 * opponent's engine and strength. The outlined one is to move.
 */
const PlayerChips = ({
  playerColor,
  captures,
  /** "white", "black", or null once the game is over. */
  sideToMove,
  opponent,
  onOpponentChange,
  difficulty,
  onDifficultyChange,
}) => {
  const theirColor = playerColor === "white" ? "black" : "white";
  const level = levelFor(opponent, difficulty);
  const nameOf = (color) => (color === "white" ? "White" : "Black");
  return (
    <>
      <Chip
        color={playerColor}
        isOnMove={sideToMove === playerColor}
        captured={captures[playerColor]}
        label={`You, ${nameOf(playerColor)}`}
      >
        <span className="font-semibold">You</span>
      </Chip>
      <Chip
        color={theirColor}
        isOnMove={sideToMove === theirColor}
        captured={captures[theirColor]}
        label={`Opponent, ${nameOf(theirColor)}`}
      >
        <select
          aria-label="Opponent"
          title="Stockfish is a top chess engine, held back to the strength you pick. Classic is a much simpler one."
          className={SELECT}
          value={opponent}
          onChange={(event) => onOpponentChange(event.target.value)}
        >
          {OPPONENTS.map(({ value, label }) => (
            <option key={value} value={value} className="bg-card">
              {label}
            </option>
          ))}
        </select>
        <select
          aria-label="Strength"
          title={`${level.blurb} The rating is an estimate, and ratings online may differ.`}
          className={SELECT}
          value={level.rating}
          onChange={(event) => onDifficultyChange(Number(event.target.value))}
        >
          {LEVELS[opponent].map((option) => (
            <option
              key={option.rating}
              value={option.rating}
              className="bg-card"
            >
              {labelOf(option)}
            </option>
          ))}
        </select>
      </Chip>
    </>
  );
};

export default PlayerChips;
