import {
  ArrowDownUp,
  ChevronLeft,
  BookOpen,
  SkipBack,
  SkipForward,
  ChevronRight,
  X,
  Copy,
  BarChart2,
  Loader2,
} from "lucide-react";
import { useRef, useEffect, useMemo } from "react";

import { Button } from "@/components/ui/button";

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
      <div className="px-3 py-4 border-t border-border shrink-0 text-xs text-muted-foreground">
        Evaluation hidden until you move
      </div>
    );
  }

  return (
    <div className="p-3 border-t border-border shrink-0">
      <div className="flex items-center justify-between mb-1.5">
        <span className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">
          Evaluation
        </span>
        <span className="text-xs font-semibold tabular-nums text-foreground">
          {label}
        </span>
      </div>
      <div className="relative h-2 rounded-full overflow-hidden bg-black border border-border/40">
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

const PIECE_VALUES = { p: 1, n: 3, b: 3, r: 5, q: 9 };

/**
 *
 */
const getCapturedPieces = (game) => {
  const start = {
    w: { p: 8, n: 2, b: 2, r: 2, q: 1 },
    b: { p: 8, n: 2, b: 2, r: 2, q: 1 },
  };
  const board = game.board();
  const current = {
    w: { p: 0, n: 0, b: 0, r: 0, q: 0 },
    b: { p: 0, n: 0, b: 0, r: 0, q: 0 },
  };
  for (const row of board) {
    for (const sq of row) {
      if (sq) current[sq.color][sq.type]++;
    }
  }
  const capturedPts = { w: 0, b: 0 };
  for (const color of ["w", "b"]) {
    for (const piece of ["q", "r", "b", "n", "p"]) {
      const diff = start[color][piece] - current[color][piece];
      capturedPts[color] += (PIECE_VALUES[piece] || 0) * Math.max(0, diff);
    }
  }
  return { capturedPts };
};

/**
 *
 */
const MoveHistorySidebar = ({
  moveHistory = [], // { san, fen, from, to }[]
  evalScore = null,
  isEvalHidden = false,
  onFlipBoard,
  onCopyPgn,
  game,
  viewIndex, // null = live, -1 = start, 0..n-1 = historical
  onJumpToMove,
  onExitReview,
  onNavigateBack,
  onNavigateForward,
  isAnalyzing = false,
  analysisProgress = 0,
  gameReport = null,
  onViewReport,
}) => {
  const { capturedPts } = useMemo(() => getCapturedPieces(game), [game]);

  // Build pairs from { san }[] entries
  const pairs = [];
  for (let index = 0; index < moveHistory.length; index += 2) {
    pairs.push({
      number: Math.floor(index / 2) + 1,
      white: moveHistory[index]?.san ?? moveHistory[index],
      whiteIdx: index,
      black: moveHistory[index + 1]
        ? (moveHistory[index + 1]?.san ?? moveHistory[index + 1])
        : null,
      blackIdx: index + 1,
    });
  }

  const isReviewMode = viewIndex !== null;
  const endReference = useRef(null);
  const activeRowReference = useRef(null);

  // Auto-scroll to bottom when new moves arrive (live mode)
  useEffect(() => {
    if (!isReviewMode) {
      endReference.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [moveHistory, isReviewMode]);

  // Scroll active (reviewed) move into view
  useEffect(() => {
    if (isReviewMode && activeRowReference.current) {
      activeRowReference.current.scrollIntoView({
        behavior: "smooth",
        block: "nearest",
      });
    }
  }, [viewIndex, isReviewMode]);

  const isMoveActive = (index) => {
    if (viewIndex === null) return false;
    return viewIndex === index;
  };

  const isLastLiveMove = (index) => {
    if (viewIndex !== null) return false;
    return index === moveHistory.length - 1;
  };

  return (
    <div className="flex flex-col h-full border-r border-border bg-card">
      {/* Controls: flip and copy */}
      <div className="flex items-center gap-1 px-2 py-2 border-b border-border shrink-0">
        <Button
          variant="ghost"
          size="sm"
          onClick={onFlipBoard}
          title="Flip board"
          className="text-muted-foreground h-7 px-2 text-xs"
        >
          <ArrowDownUp className="h-3 w-3" />
          Flip
        </Button>

        <div className="flex-1" />

        {moveHistory.length > 0 && (
          <Button
            variant="ghost"
            size="sm"
            onClick={onCopyPgn}
            title="Copy game as PGN"
            className="text-muted-foreground h-7 px-2 text-xs"
          >
            <Copy className="h-3 w-3" />
          </Button>
        )}
      </div>

      {/* Review mode nav bar */}
      {isReviewMode && (
        <div className="flex items-center gap-0.5 px-1.5 py-1.5 border-b border-border bg-primary/5 shrink-0">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => onJumpToMove(-1)}
            title="Go to start"
            className="h-6 w-6 p-0 text-muted-foreground hover:text-foreground"
          >
            <SkipBack className="h-3 w-3" />
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={onNavigateBack}
            title="Previous move (←)"
            className="h-6 w-6 p-0 text-muted-foreground hover:text-foreground"
          >
            <ChevronLeft className="h-3 w-3" />
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={onNavigateForward}
            title="Next move (→)"
            className="h-6 w-6 p-0 text-muted-foreground hover:text-foreground"
          >
            <ChevronRight className="h-3 w-3" />
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => onJumpToMove(moveHistory.length - 1)}
            title="Go to end"
            className="h-6 w-6 p-0 text-muted-foreground hover:text-foreground"
          >
            <SkipForward className="h-3 w-3" />
          </Button>
          <div className="flex-1" />
          <Button
            variant="ghost"
            size="sm"
            onClick={onExitReview}
            title="Return to live game (Esc)"
            className="h-6 px-2 text-[10px] text-primary hover:text-primary gap-1"
          >
            <X className="h-3 w-3" />
            Live
          </Button>
        </div>
      )}

      {/* Move list */}
      <div className="flex-1 overflow-y-auto min-h-0">
        {pairs.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-center text-muted-foreground p-4">
            <BookOpen className="h-8 w-8 mb-2 opacity-20" />
            <p className="text-xs">No moves yet</p>
            <p className="text-[10px] mt-1 opacity-60">
              Make a move to see history
            </p>
          </div>
        ) : (
          <table className="w-full text-xs font-mono border-collapse">
            <thead>
              <tr className="text-muted-foreground border-b border-border sticky top-0 bg-card">
                <th className="text-left px-2 py-1.5 w-7">#</th>
                <th className="text-left px-2 py-1.5">
                  White {capturedPts.b > 0 ? `+${capturedPts.b}` : ""}
                </th>
                <th className="text-left px-2 py-1.5">
                  Black {capturedPts.w > 0 ? `+${capturedPts.w}` : ""}
                </th>
              </tr>
            </thead>
            <tbody>
              {pairs.map((pair) => {
                const whiteActive = isMoveActive(pair.whiteIdx);
                const blackActive = isMoveActive(pair.blackIdx);
                const whiteLastLive = isLastLiveMove(pair.whiteIdx);
                const blackLastLive = isLastLiveMove(pair.blackIdx);
                const rowReference =
                  whiteActive || blackActive ? activeRowReference : null;

                return (
                  <tr
                    key={pair.number}
                    ref={rowReference}
                    className="border-b border-border/30 transition-colors group"
                  >
                    <td className="px-2 py-1 text-muted-foreground">
                      {pair.number}.
                    </td>
                    {/* White move cell */}
                    <td className="px-2 py-1">
                      <div className="flex items-center gap-1">
                        <span
                          role="button"
                          tabIndex={0}
                          onClick={() => onJumpToMove(pair.whiteIdx)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              onJumpToMove(pair.whiteIdx);
                            }
                          }}
                          className={`cursor-pointer rounded transition-colors
                              ${
                                whiteActive
                                  ? "bg-primary text-primary-foreground font-bold px-1"
                                  : whiteLastLive
                                    ? "font-bold text-primary hover:bg-secondary/60"
                                    : "font-semibold text-foreground hover:bg-secondary/60"
                              }`}
                        >
                          {pair.white}
                        </span>
                      </div>
                    </td>
                    {/* Black move cell */}
                    <td className="px-2 py-1">
                      {pair.black ? (
                        <div className="flex items-center gap-1">
                          <span
                            role="button"
                            tabIndex={0}
                            onClick={() => onJumpToMove(pair.blackIdx)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter" || e.key === " ") {
                                onJumpToMove(pair.blackIdx);
                              }
                            }}
                            className={`cursor-pointer rounded transition-colors
                                ${
                                  blackActive
                                    ? "bg-primary text-primary-foreground font-bold px-1"
                                    : blackLastLive
                                      ? "font-bold text-primary hover:bg-secondary/60"
                                      : "text-foreground hover:bg-secondary/60"
                                }`}
                          >
                            {pair.black}
                          </span>
                        </div>
                      ) : (
                        <span className="text-muted-foreground/40">—</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
        <div ref={endReference} />
      </div>

      {/* Post-game analysis status */}
      {(isAnalyzing || gameReport) && (
        <div className="shrink-0 border-t border-border px-2 py-2">
          {isAnalyzing ? (
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <Loader2 className="h-3 w-3 animate-spin text-primary" />
              <span>Analyzing game…</span>
              <span className="ml-auto tabular-nums">{analysisProgress}%</span>
            </div>
          ) : gameReport ? (
            <button
              onClick={onViewReport}
              className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md bg-primary/10 hover:bg-primary/20 text-primary text-xs font-medium transition-colors"
            >
              <BarChart2 className="h-3.5 w-3.5" />
              View Analysis Report
            </button>
          ) : null}
        </div>
      )}

      {/* Evaluation bar pinned at bottom */}
      <EvalBar score={evalScore} isHidden={isEvalHidden} />
    </div>
  );
};

export default MoveHistorySidebar;
