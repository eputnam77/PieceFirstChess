import {
  ArrowDownUp,
  ChevronLeft,
  ChevronRight,
  Copy,
  SkipBack,
  SkipForward,
  X,
} from "lucide-react";

import { Button } from "@/components/ui/button";

/** "Start", or "Move 3 of 12: Nf3", counting each side's move as one. */
const positionText = (moveHistory, viewIndex) => {
  const index = viewIndex ?? moveHistory.length - 1;
  return index < 0
    ? "Start"
    : `Move ${index + 1} of ${moveHistory.length}: ${moveHistory[index].san}`;
};

/** Under the board: step through the game, turn the board, copy the game. */
const BoardNav = ({
  moveHistory,
  viewIndex,
  onJumpToMove,
  onExitReview,
  onNavigateBack,
  onNavigateForward,
  onFlipBoard,
  onCopyPgn,
}) => {
  const isReviewing = viewIndex !== null;
  const isAtStart = moveHistory.length === 0 || viewIndex === -1;
  const icon = { variant: "outline", size: "icon-sm", className: "bg-card" };
  return (
    <div className="order-3 flex flex-wrap items-center justify-center gap-1.5">
      <Button
        {...icon}
        onClick={() => onJumpToMove(-1)}
        disabled={isAtStart}
        title="Go to start"
      >
        <SkipBack />
      </Button>
      <Button
        {...icon}
        onClick={onNavigateBack}
        disabled={isAtStart}
        title="Previous move (←)"
      >
        <ChevronLeft />
      </Button>
      <span className="min-w-36 text-center text-sm tabular-nums">
        {positionText(moveHistory, viewIndex)}
      </span>
      <Button
        {...icon}
        onClick={onNavigateForward}
        disabled={!isReviewing}
        title="Next move (→)"
      >
        <ChevronRight />
      </Button>
      <Button
        {...icon}
        onClick={onExitReview}
        disabled={!isReviewing}
        title="Go to the latest move (Esc)"
      >
        <SkipForward />
      </Button>
      {isReviewing && (
        <Button size="sm" variant="ghost" onClick={onExitReview}>
          <X />
          Stop looking back
        </Button>
      )}
      <Button
        size="sm"
        variant="outline"
        className="bg-card"
        onClick={onFlipBoard}
        title="Turn the board around"
      >
        <ArrowDownUp />
        Flip
      </Button>
      {moveHistory.length > 0 && (
        <Button
          size="sm"
          variant="outline"
          className="bg-card"
          onClick={onCopyPgn}
          title="Copy the game as PGN"
        >
          <Copy />
          Copy
        </Button>
      )}
    </div>
  );
};

export default BoardNav;
