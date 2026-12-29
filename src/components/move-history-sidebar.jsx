import { BookOpen, BarChart2 } from "lucide-react";
import { useRef, useEffect, useMemo } from "react";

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
  game,
  viewIndex, // null = live, -1 = start, 0..n-1 = historical
  onJumpToMove,
  hasDebrief = false,
  onViewDebrief,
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
  const listReference = useRef(null);
  const activeRowReference = useRef(null);

  // Both scroll the list itself. scrollIntoView would also scroll the page, which
  // on a phone would drag the learner away from the board.

  // Auto-scroll to bottom when new moves arrive (live mode)
  useEffect(() => {
    if (!isReviewMode) {
      const list = listReference.current;
      list?.scrollTo({ top: list.scrollHeight, behavior: "smooth" });
    }
  }, [moveHistory, isReviewMode]);

  // Scroll active (reviewed) move into view
  useEffect(() => {
    const list = listReference.current;
    const row = activeRowReference.current;
    if (isReviewMode && list && row) {
      const offset =
        row.getBoundingClientRect().top - list.getBoundingClientRect().top;
      list.scrollTo({
        top: list.scrollTop + offset - list.clientHeight / 2,
        behavior: "smooth",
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
    <div className="order-4 flex flex-col overflow-hidden rounded-2xl bg-card shadow-md">
      <h2 className="px-4 pt-3.5 pb-2 text-sm font-semibold">Moves</h2>

      {/* Move list */}
      <div ref={listReference} className="max-h-64 overflow-y-auto pb-2">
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
      </div>

      {hasDebrief && (
        <div className="shrink-0 border-t border-border px-2 py-2">
          <button
            onClick={onViewDebrief}
            className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md bg-primary/10 hover:bg-primary/20 text-primary text-xs font-medium transition-colors"
          >
            <BarChart2 className="h-3.5 w-3.5" />
            Review your game
          </button>
        </div>
      )}
    </div>
  );
};

export default MoveHistorySidebar;
