import { Chess } from "chess.js";
import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";

import BoardPanel from "@/components/board-panel";
import ControlBar from "@/components/control-bar";
import MoveHistorySidebar from "@/components/move-history-sidebar";
import PlayerChips from "@/components/player-chips";
import SavedGamesDialog from "@/components/saved-games-dialog";
import SettingsDialog from "@/components/settings-dialog";
import { Toaster } from "@/components/ui/sonner";
import useDarkMode from "@/hooks/use-dark-mode";
import BoardNav from "@pf/board-nav";
import { capturesBySide } from "@pf/captures.js";
import CoachPanel from "@pf/coach-panel";
import { resultText, spokenLines } from "@pf/coach-script";
import { debriefOf } from "@pf/debrief";
import DebriefDialog from "@pf/debrief-dialog";
import LearnPanel from "@pf/learn-panel";
import useCoachVoice from "@pf/use-coach-voice";
import useCoachedGame from "@pf/use-coached-game";
import WinGraph from "@pf/win-graph";
import { winHistory } from "@pf/win-history.js";

/** Layout, looking back through the game, and dialogs. The game is in the hook. */
const App = () => {
  const coached = useCoachedGame();
  const { game, turn, question, training, focus, hasJustEnded } = coached;
  const { moveHistory, playerColor } = game;

  /** Null = the live position, -1 = the start, otherwise a move index. */
  const [viewIndex, setViewIndex] = useState(null);
  const [boardOrientation, setBoardOrientation] = useState("white");
  const [debriefOpen, setDebriefOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [savedGamesOpen, setSavedGamesOpen] = useState(false);
  const { isDarkMode, toggleDarkMode } = useDarkMode();

  // ── Starting, loading and saving ─────────────────────────────────────────

  const { isReady, markReady, restore, save, newGame, loadGame } = coached;

  const handleNewGame = useCallback(() => {
    newGame();
    setViewIndex(null);
  }, [newGame]);

  const handleLoadGame = useCallback(
    (saved) => {
      if (!loadGame(saved)) return;
      setViewIndex(null);
      setBoardOrientation(
        saved.boardOrientation ?? saved.playerColor ?? "white",
      );
    },
    [loadGame],
  );

  useEffect(() => {
    let cancelled = false;
    const start = async () => {
      const saved = await restore();
      if (cancelled) return;
      if (saved) handleLoadGame(saved);
      markReady();
    };
    start();
    return () => {
      cancelled = true;
    };
  }, [restore, handleLoadGame, markReady]);

  const snapshot = useMemo(
    () => ({ ...game, boardOrientation }),
    [game, boardOrientation],
  );
  useEffect(
    () => (isReady ? save(snapshot) : undefined),
    [isReady, save, snapshot],
  );

  // Open the debrief when a game ends; a new game closes it.
  useEffect(() => setDebriefOpen(hasJustEnded), [hasJustEnded]);

  const { setPlayerColor } = coached;
  const handlePlayerColorChange = useCallback(
    (color) => {
      setPlayerColor(color);
      setBoardOrientation(color);
    },
    [setPlayerColor],
  );

  // ── Looking back through the game ────────────────────────────────────────

  const lastIndex = moveHistory.length - 1;
  const handleExitReview = useCallback(() => setViewIndex(null), []);
  const handleNavigateBack = useCallback(() => {
    if (lastIndex < 0) return;
    setViewIndex((index) => Math.max(-1, (index ?? lastIndex) - 1));
  }, [lastIndex]);
  const handleNavigateForward = useCallback(() => {
    setViewIndex((index) =>
      index === null || index + 1 >= lastIndex ? null : index + 1,
    );
  }, [lastIndex]);

  useEffect(() => {
    const onKey = (event) => {
      if (["INPUT", "TEXTAREA", "SELECT"].includes(event.target.tagName)) {
        return;
      }
      if (event.key === "ArrowLeft") handleNavigateBack();
      else if (event.key === "ArrowRight") handleNavigateForward();
      else if (event.key === "Escape") handleExitReview();
      else return;
      event.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [handleNavigateBack, handleNavigateForward, handleExitReview]);

  // Replayed rather than loaded from the FEN, which would forget earlier
  // positions and so miss a draw by repetition.
  const liveGame = useMemo(() => {
    const live = new Chess();
    live.loadPgn(game.pgn);
    return live;
  }, [game.pgn]);
  const isGameOver = liveGame.isGameOver();

  const debrief = useMemo(
    () =>
      isGameOver
        ? debriefOf(training.rows, game.trainingId, moveHistory)
        : null,
    [isGameOver, training.rows, game.trainingId, moveHistory],
  );
  const graphPoints = useMemo(() => {
    const drawOrLoss = liveGame.isCheckmate() ? 0 : 0.5;
    const hasWon = liveGame.isCheckmate() && liveGame.turn() !== playerColor[0];
    const outcome = isGameOver ? (hasWon ? 1 : drawOrLoss) : null;
    return winHistory(training.rows, game.trainingId, moveHistory, outcome);
  }, [
    liveGame,
    isGameOver,
    playerColor,
    training.rows,
    game.trainingId,
    moveHistory,
  ]);
  /** Look at the position a move was chosen in. */
  const handleShowMove = useCallback((ply) => {
    setViewIndex(ply - 1);
    setDebriefOpen(false);
  }, []);

  // A question can be about another position: after a proposed move, or with the
  // opponent to move. Only the board shows it; the game is untouched.
  const questionFen = question?.fen ?? game.fen;
  const displayGame = useMemo(() => {
    if (viewIndex === null) {
      return questionFen === game.fen ? liveGame : new Chess(questionFen);
    }
    return viewIndex < 0 ? new Chess() : new Chess(moveHistory[viewIndex].fen);
  }, [viewIndex, moveHistory, liveGame, questionFen, game.fen]);

  const shownMove =
    viewIndex === null && question?.move
      ? question.move
      : moveHistory[viewIndex ?? lastIndex];

  const handleCopyPgn = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(game.pgn);
      toast.success("Game copied as PGN.");
    } catch {
      toast.error("Couldn't copy the game.");
    }
  }, [game.pgn]);

  // ── The coach's marks on the board ───────────────────────────────────────

  const isReviewing = viewIndex !== null;
  const bestMoves = isReviewing || isGameOver ? null : coached.bestMoves;
  const arrows = useMemo(() => {
    if (isReviewing) return [];
    const arrow = ({ from, to }, color) => ({
      startSquare: from,
      endSquare: to,
      color,
    });
    if (bestMoves) {
      return bestMoves.map((move) =>
        arrow(move, move.isBest ? "#16a34a" : "#3b82c4"),
      );
    }
    return question
      ? turn.draft
          .filter((item) => item.from)
          .map((move) => arrow(move, "#3b82f6"))
      : [turn.proposal].filter(Boolean).map((move) => arrow(move, "#f59e0b"));
  }, [turn.proposal, turn.draft, question, isReviewing, bestMoves]);

  const isPickingSquares = question?.input.startsWith("square") ?? false;
  const pickedSquares = useMemo(
    () => (isPickingSquares && !isReviewing ? turn.draft : []),
    [isPickingSquares, isReviewing, turn.draft],
  );
  const starters = isReviewing || isGameOver ? null : coached.starters;
  const suggestedSquares = useMemo(
    () => starters?.map(({ square }) => square),
    [starters],
  );
  const notice = question?.move
    ? `If you play ${question.move.san}`
    : question?.kind === "plan"
      ? "If it were their move"
      : null;

  // ── The coach's voice ────────────────────────────────────────────────────

  const result = resultText(liveGame, playerColor);
  const { promotion } = coached;
  const lines = useMemo(() => {
    const lastMove = liveGame.history({ verbose: true }).at(-1);
    const isTheirs = lastMove && lastMove.color !== playerColor[0];
    return spokenLines({
      turn,
      question,
      starters,
      bestMoves,
      promotion,
      result,
      focus,
      theirMove: isTheirs
        ? { san: lastMove.san, ply: moveHistory.length }
        : null,
    });
  }, [
    liveGame,
    playerColor,
    turn,
    question,
    starters,
    bestMoves,
    promotion,
    result,
    focus,
    moveHistory.length,
  ]);
  const voice = useCoachVoice(lines, isReviewing || !coached.isReady);

  return (
    <div className="mx-auto flex min-h-svh max-w-[1320px] flex-col gap-2.5 px-3 pt-2 pb-10 lg:px-5 lg:pt-3">
      <ControlBar
        onNewGame={handleNewGame}
        onOpenSettings={() => setSettingsOpen(true)}
        onOpenSavedGames={() => setSavedGamesOpen(true)}
        isDarkMode={isDarkMode}
        onToggleDarkMode={toggleDarkMode}
      >
        <PlayerChips
          playerColor={playerColor}
          captures={capturesBySide(liveGame, viewIndex)}
          sideToMove={
            isGameOver ? null : liveGame.turn() === "w" ? "white" : "black"
          }
          opponent={game.opponent}
          onOpponentChange={coached.setOpponent}
          difficulty={game.difficulty}
          onDifficultyChange={coached.setDifficulty}
        />
      </ControlBar>

      {/* One column on phones, with the coach right under the board. From `lg`
          up, the board and Learn on the left, the coach and moves on the right.
          `contents` lets the phone order mix the two. */}
      <div className="flex flex-col gap-3.5 lg:grid lg:grid-cols-[minmax(0,1fr)_380px] lg:items-start lg:gap-5">
        <main className="contents lg:flex lg:min-w-0 lg:flex-col lg:gap-3.5">
          <div className="order-1">
            <BoardPanel
              game={displayGame}
              onMove={question ? coached.pickMove : coached.propose}
              canMove={question ? !turn.pendingAnswer : coached.canPropose}
              onPickSquare={isPickingSquares ? coached.pickSquare : null}
              pickedSquares={pickedSquares}
              suggestedSquares={suggestedSquares}
              notice={notice}
              arrows={arrows}
              markedSquares={isReviewing ? undefined : turn.challenge?.squares}
              lastMoveSquares={shownMove ?? null}
              isAIThinking={coached.isThinking}
              boardOrientation={boardOrientation}
              isReviewMode={isReviewing}
              playerColor={playerColor}
              onPlayerColorChange={handlePlayerColorChange}
              isGameInProgress={moveHistory.length > 0}
            />
          </div>
          <BoardNav
            moveHistory={moveHistory}
            viewIndex={viewIndex}
            onJumpToMove={setViewIndex}
            onExitReview={handleExitReview}
            onNavigateBack={handleNavigateBack}
            onNavigateForward={handleNavigateForward}
            onFlipBoard={() =>
              setBoardOrientation((o) => (o === "white" ? "black" : "white"))
            }
            onCopyPgn={handleCopyPgn}
          />
          <LearnPanel />
        </main>

        <div className="contents lg:flex lg:min-w-0 lg:flex-col lg:gap-3.5">
          <CoachPanel
            evalScore={coached.evalScore}
            playerColor={playerColor}
            voice={voice}
            result={result}
            focus={focus}
            turn={turn}
            question={question}
            onAnswerText={coached.answerText}
            onSubmitAnswer={coached.submitAnswer}
            onUnpick={coached.unpick}
            onDecide={coached.decide}
            onAnswerNone={coached.answerNone}
            onSkip={coached.skip}
            promotion={coached.promotion}
            canPropose={coached.canPropose}
            canAskWhere={coached.canAskWhere}
            starters={starters}
            onAskWhere={coached.askWhere}
            onHideStarters={coached.hideStarters}
            canAskBest={coached.canAskBest}
            isReadingBest={coached.isReadingBest}
            bestMoves={bestMoves}
            onAskBest={coached.askBest}
            onHideBest={coached.hideBest}
            isGameOver={isGameOver}
            isReviewing={isReviewing}
            onExitReview={handleExitReview}
            onNavigateBack={handleNavigateBack}
            onNavigateForward={handleNavigateForward}
            onProposeText={coached.proposeText}
            onChoosePromotion={coached.choosePromotion}
            onConfirm={coached.confirm}
            onWithdraw={coached.withdraw}
            onInsist={coached.insist}
          />
          <WinGraph
            points={graphPoints}
            moveCount={moveHistory.length}
            viewIndex={viewIndex}
            onJumpToMove={setViewIndex}
          />
          <MoveHistorySidebar
            game={question ? liveGame : displayGame}
            moveHistory={moveHistory}
            viewIndex={viewIndex}
            onJumpToMove={setViewIndex}
            hasDebrief={debrief !== null}
            onViewDebrief={() => setDebriefOpen(true)}
          />
        </div>
      </div>

      <SettingsDialog
        open={settingsOpen}
        onOpenChange={setSettingsOpen}
        hasTraining={training.rows.length > 0}
        onDeleteTraining={training.clear}
        voice={voice}
      />
      <DebriefDialog
        open={debriefOpen}
        onOpenChange={setDebriefOpen}
        debrief={debrief}
        result={result}
        onShowMove={handleShowMove}
      />
      <SavedGamesDialog
        open={savedGamesOpen}
        onClose={() => setSavedGamesOpen(false)}
        onLoadGame={handleLoadGame}
        currentGameSnapshot={snapshot}
      />
      <Toaster theme={isDarkMode ? "dark" : "light"} richColors closeButton />
    </div>
  );
};

export default App;
