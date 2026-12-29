/**
 * Renders the evaluation bar.
 * Accepts score as null | { cp: number|null, mate: number|null }
 */
const EvalBar = ({ score, isHidden }) => {
  // Normalize: extract a numeric centipawn value and optional mate count
  let numericScore = null;
  let mateIn = null;

  if (score !== null && typeof score === "object") {
    if (score.mate !== null && score.mate !== undefined) {
      mateIn = score.mate;
      // Push bar to the winning edge
      numericScore = score.mate > 0 ? 5 : -5;
    } else if (score.cp !== null && score.cp !== undefined) {
      numericScore = score.cp / 100;
    }
  } else if (typeof score === "number") {
    // Backward-compat: plain number
    numericScore = score;
  }

  const clamped =
    numericScore === null ? 0 : Math.max(-5, Math.min(5, numericScore));
  const whitePercent = Math.round(50 + (clamped / 5) * 40);
  const label =
    mateIn !== null
      ? mateIn > 0
        ? `+M${Math.abs(mateIn)}`
        : `-M${Math.abs(mateIn)}`
      : numericScore === null
        ? "—"
        : numericScore > 0
          ? `+${numericScore.toFixed(1)}`
          : numericScore.toFixed(1);

  if (isHidden) {
    return (
      <div className="text-xs text-muted-foreground">
        Evaluation hidden until you move
      </div>
    );
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-1.5">
        <span className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">
          Evaluation
        </span>
        <span className="text-xs font-semibold tabular-nums text-foreground">
          {label}
        </span>
      </div>
      <div className="relative h-3.5 rounded-full overflow-hidden bg-black border border-border/40">
        <div
          className="absolute right-0 top-0 bottom-0 bg-white transition-all duration-500 ease-out"
          style={{ width: `${whitePercent}%` }}
        />
      </div>
      <div className="flex justify-between mt-1">
        <span className="text-[10px] text-muted-foreground">Black</span>
        <span className="text-[10px] text-muted-foreground">Equal</span>
        <span className="text-[10px] text-muted-foreground">White</span>
      </div>
    </div>
  );
};

export default EvalBar;
