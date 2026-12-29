import { useState } from "react";

const WIDTH = 320;
const HEIGHT = 96;
const PAD = 8;
/** The graph is drawn at least this many moves wide, so it doesn't jump about. */
const MIN_MOVES = 12;
const OPEN_KEY = "pf-graph-open";

const readOpen = () => {
  try {
    return localStorage.getItem(OPEN_KEY) !== "no";
  } catch {
    return true; // storage can be blocked
  }
};
const saveOpen = (isOpen) => {
  try {
    localStorage.setItem(OPEN_KEY, isOpen ? "yes" : "no");
  } catch {
    // It still folds; it just isn't remembered.
  }
};

/**
 * How the learner's chance to win changed over the game. Click it to look at a
 * move. The win bar says how things stand now; this says where they turned.
 * @param {object} props component props
 * @param {{index: number, win: number, isMistake: boolean}[]} props.points from `winHistory`
 * @param {number} props.moveCount moves played by both sides
 * @param {number|null} props.viewIndex the move being looked at, or null
 * @param {(index: number|null) => void} props.onJumpToMove called with a move,
 *   or null for the latest
 */
const WinGraph = ({ points, moveCount, viewIndex, onJumpToMove }) => {
  const [isOpen, setIsOpen] = useState(readOpen);
  const span = Math.max(moveCount - 1, MIN_MOVES);
  const x = (index) => PAD + (index / span) * (WIDTH - 2 * PAD);
  const y = (win) => PAD + (1 - win) * (HEIGHT - 2 * PAD);

  const jump = (event) => {
    if (moveCount === 0) return;
    const box = event.currentTarget.getBoundingClientRect();
    const at = ((event.clientX - box.left) / box.width) * WIDTH;
    const index = Math.round(((at - PAD) / (WIDTH - 2 * PAD)) * span);
    const last = moveCount - 1;
    onJumpToMove(index >= last ? null : Math.max(0, index));
  };

  return (
    <details
      open={isOpen}
      onToggle={(event) => {
        setIsOpen(event.currentTarget.open);
        saveOpen(event.currentTarget.open);
      }}
      className="order-4 rounded-2xl bg-card px-4 py-3.5 shadow-md"
      data-testid="win-graph"
    >
      <summary className="cursor-pointer text-sm font-semibold">
        Win chance by move{" "}
        <span className="text-xs font-normal text-muted-foreground">
          click to jump
        </span>
      </summary>
      <button
        type="button"
        onClick={jump}
        aria-label="Your chance to win after each of your moves, with mistakes marked. Click to look at a move. The arrow keys step through the game."
        className="mt-2 block w-full cursor-pointer overflow-hidden rounded-lg border border-border"
      >
        <svg
          viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
          className="block w-full text-foreground"
          aria-hidden="true"
        >
          <rect width={WIDTH} height={HEIGHT / 2} className="fill-secondary" />
          <line
            x2={WIDTH}
            y1={HEIGHT / 2}
            y2={HEIGHT / 2}
            className="stroke-border"
          />
          {viewIndex !== null && viewIndex >= 0 && (
            <line
              x1={x(viewIndex)}
              x2={x(viewIndex)}
              y2={HEIGHT}
              className="stroke-primary"
            />
          )}
          <polyline
            points={points
              .map(({ index, win }) => `${x(index)},${y(win)}`)
              .join(" ")}
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          {points.map(({ index, win, isMistake }) => (
            <circle
              key={index}
              cx={x(index)}
              cy={y(win)}
              r={isMistake ? 4.5 : 2}
              className={isMistake ? "fill-orange-500" : "fill-current"}
              data-mistake={isMistake || undefined}
            />
          ))}
        </svg>
      </button>
      <p className="mt-1.5 flex items-center gap-1.5 text-xs text-muted-foreground">
        Higher is better for you.
        <span
          aria-hidden="true"
          className="ml-1 h-2 w-2 rounded-full bg-orange-500"
        />
        Mistake
      </p>
    </details>
  );
};

export default WinGraph;
