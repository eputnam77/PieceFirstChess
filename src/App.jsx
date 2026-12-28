import { Chess } from "chess.js";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import BoardPanel, { playSound } from "@/components/board-panel";
import ControlBar from "@/components/control-bar";
import GameReportDialog from "@/components/game-report-dialog";
import MoveHistorySidebar from "@/components/move-history-sidebar";
import SavedGamesDialog from "@/components/saved-games-dialog";
import SettingsDialog from "@/components/settings-dialog";
import { Toaster } from "@/components/ui/sonner";
import useDarkMode from "@/hooks/use-dark-mode";
import { analyzeFullGame } from "@/lib/analyzer";
import { migrateMoveHistory, toEvalScore } from "@/lib/chess-helpers";
import { autoSave, loadAutoSave } from "@/lib/db";
import { getBestMove } from "@/lib/engine";
import {
  destroyStockfishEngine,
  getStockfishEngine,
  StockfishEngine,
} from "@/lib/stockfish";
import { analyzeArguments } from "@pf/verdict";

/** Pause before the opponent replies, so its move reads as a separate event. */
const REPLY_DELAY_MS = 250;
const AUTOSAVE_DELAY_MS = 500;

/** Older saves can name opponents that no longer exist, such as "manual". */
const knownOpponent = (value) => (value === "ai" ? "ai" : "engine");

/** Ask the chosen engine for a move, in a form `chess.js` accepts. */
const chooseReply = async (fen, opponent, difficulty) => {
  if (opponent === "ai") return getBestMove(fen, difficulty);
  const uci = await getStockfishEngine().getMove(fen, difficulty);
  return StockfishEngine.uciToMove(uci);
};

const App = () => {
  const gameReference = useRef(new Chess());
  const [fen, setFen] = useState(() => new Chess().fen());
  const [moveHistory, setMoveHistory] = useState([]); // { san, fen, from, to }[]
  /** Null = the live position, -1 = the start, otherwise a move index. */
  const [viewIndex, setViewIndex] = useState(null);
  /** False until the autosave has been checked, so nothing moves before then. */
  const [isReady, setIsReady] = useState(false);
  /** Changes with every new or loaded game; stale async work compares against it. */
  const [gameId, setGameId] = useState(0);
  const gameIdReference = useRef(0);

  const [opponent, setOpponent] = useState("engine");
  const [difficulty, setDifficulty] = useState("medium");
  const [playerColor, setPlayerColor] = useState("white");
  const [boardOrientation, setBoardOrientation] = useState("white");

  const [isThinking, setIsThinking] = useState(false);
  const [evalScore, setEvalScore] = useState(null);
  const [report, setReport] = useState(null);
  const [reportOpen, setReportOpen] = useState(false);
  /** Percent complete, or null when no analysis is running. */
  const [analysisProgress, setAnalysisProgress] = useState(null);

  const [settingsOpen, setSettingsOpen] = useState(false);
  const [savedGamesOpen, setSavedGamesOpen] = useState(false);
  const autoSaveWarnedReference = useRef(false);
  const { isDarkMode, toggleDarkMode } = useDarkMode();

  // ── Starting, loading and saving ─────────────────────────────────────────

  /** Put a game on the board, abandoning whatever was in progress. */
  const startGame = useCallback((game, history) => {
    destroyStockfishEngine();
    gameReference.current = game;
    gameIdReference.current += 1;
    setGameId(gameIdReference.current);
    setFen(game.fen());
    setMoveHistory(history);
    setViewIndex(null);
    setIsThinking(false);
    setEvalScore(null);
    setReport(null);
    setReportOpen(false);
    setAnalysisProgress(null);
  }, []);

  const handleNewGame = useCallback(
    () => startGame(new Chess(), []),
    [startGame],
  );

  const handleLoadGame = useCallback(
    (saved) => {
      try {
        const game = new Chess();
        if (saved.pgn) game.loadPgn(saved.pgn);
        else if (saved.fen) game.load(saved.fen);
        startGame(game, migrateMoveHistory(saved.moveHistory ?? []));
        setOpponent(knownOpponent(saved.opponent));
        setDifficulty(saved.difficulty ?? "medium");
        setPlayerColor(saved.playerColor ?? "white");
        setBoardOrientation(
          saved.boardOrientation ?? saved.playerColor ?? "white",
        );
      } catch (error) {
        console.error("Failed to load a saved game:", error);
        toast.error("Couldn't load that game.", {
          description: error?.message,
        });
      }
    },
    [startGame],
  );

  useEffect(() => {
    let cancelled = false;
    const restore = async () => {
      try {
        const saved = await loadAutoSave();
        if (!cancelled && saved?.moveHistory?.length) handleLoadGame(saved);
      } catch (error) {
        console.error("Failed to read the autosave:", error);
        toast.error("Couldn't access saved-game storage.", {
          description: error?.message,
        });
      }
      if (!cancelled) setIsReady(true);
    };
    restore();
    return () => {
      cancelled = true;
    };
  }, [handleLoadGame]);

  const snapshot = useMemo(
    () => ({
      fen,
      // `fen` changes with every move, so the mutable game is read in step.
      pgn: gameReference.current.pgn(),
      moveHistory,
      opponent,
      difficulty,
      boardOrientation,
      playerColor,
    }),
    [fen, moveHistory, opponent, difficulty, boardOrientation, playerColor],
  );

  useEffect(() => {
    if (!isReady) return undefined;
    const timer = setTimeout(() => {
      autoSave({
        ...snapshot,
        name: `Auto-save · ${snapshot.moveHistory.length} moves`,
      }).catch((error) => {
        console.error("Autosave failed:", error);
        if (autoSaveWarnedReference.current) return;
        autoSaveWarnedReference.current = true;
        toast.error("Autosave isn't working. This game may be lost.", {
          description: error?.message,
        });
      });
    }, AUTOSAVE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [isReady, snapshot]);

  // ── Playing ──────────────────────────────────────────────────────────────

  const analyzeFinishedGame = useCallback(async (history) => {
    const id = gameIdReference.current;
    const isCurrent = () => gameIdReference.current === id;
    setAnalysisProgress(0);
    try {
      const result = await analyzeFullGame(history, null, (done, total) => {
        if (isCurrent()) setAnalysisProgress(Math.round((done / total) * 100));
      });
      if (isCurrent() && result) {
        setReport(result);
        setReportOpen(true);
      }
    } catch (error) {
      console.error("Post-game analysis failed:", error);
    } finally {
      if (isCurrent()) setAnalysisProgress(null);
    }
  }, []);

  /** The only place a move reaches the live game. Returns null when illegal. */
  const playMove = useCallback(
    (input) => {
      const game = gameReference.current;
      let move;
      try {
        move = game.move(input);
      } catch {
        return null;
      }

      const history = game.history({ verbose: true }).map((entry) => ({
        san: entry.san,
        fen: entry.after,
        from: entry.from,
        to: entry.to,
      }));
      setFen(game.fen());
      setMoveHistory(history);

      if (game.isGameOver()) {
        playSound("end");
        analyzeFinishedGame(history);
      } else if (game.inCheck()) {
        playSound("check");
      } else {
        playSound(move.captured ? "capture" : "move");
      }
      return move;
    },
    [analyzeFinishedGame],
  );

  const handleMove = useCallback(
    (from, to) => {
      const game = gameReference.current;
      if (viewIndex !== null || game.isGameOver()) return null;
      if (game.turn() !== playerColor[0]) return null;
      return playMove({ from, to, promotion: "q" });
    },
    [viewIndex, playerColor, playMove],
  );

  // The opponent replies whenever it is on move, however that came about: after
  // your move, when you choose Black, or when a restored game left off there.
  useEffect(() => {
    const game = gameReference.current;
    if (!isReady || game.isGameOver() || game.turn() === playerColor[0]) {
      return undefined;
    }

    let cancelled = false;
    const reply = async () => {
      setIsThinking(true);
      try {
        const move = await chooseReply(fen, opponent, difficulty);
        if (cancelled) return;
        if (!playMove(move)) throw new Error("No legal reply was returned.");
      } catch (error) {
        if (cancelled) return;
        console.error("The opponent failed to move:", error);
        toast.error("The engine couldn't move.", {
          description: "Start a new game, or reload to continue this one.",
        });
      } finally {
        if (!cancelled) setIsThinking(false);
      }
    };
    const timer = setTimeout(reply, REPLY_DELAY_MS);
    return () => {
      cancelled = true;
      clearTimeout(timer);
      setIsThinking(false);
    };
  }, [isReady, gameId, fen, playerColor, opponent, difficulty, playMove]);

  // The engine has one request slot, so the bar updates only on your turn, when
  // nothing else is searching.
  useEffect(() => {
    const game = gameReference.current;
    if (!isReady || game.isGameOver() || game.turn() !== playerColor[0]) {
      return undefined;
    }
    let cancelled = false;
    const evaluate = async () => {
      try {
        const result = await getStockfishEngine().analyze(
          fen,
          ...analyzeArguments("evalBar"),
        );
        if (!cancelled) setEvalScore(toEvalScore(result, fen));
      } catch {
        // Superseded by a newer search, or no engine: leave the bar as it is.
      }
    };
    const timer = setTimeout(evaluate, REPLY_DELAY_MS);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [isReady, gameId, fen, playerColor]);

  const handlePlayerColorChange = useCallback((color) => {
    setPlayerColor(color);
    setBoardOrientation(color);
  }, []);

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

  const displayGame = useMemo(() => {
    if (viewIndex === null) {
      // Replayed rather than loaded from the FEN, which would forget earlier
      // positions and so miss a draw by repetition.
      const live = new Chess();
      live.loadPgn(snapshot.pgn);
      return live;
    }
    return viewIndex < 0 ? new Chess() : new Chess(moveHistory[viewIndex].fen);
  }, [viewIndex, moveHistory, snapshot.pgn]);

  const shownMove = moveHistory[viewIndex ?? lastIndex];

  const handleCopyPgn = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(gameReference.current.pgn());
      toast.success("Game copied as PGN.");
    } catch {
      toast.error("Couldn't copy the game.");
    }
  }, []);

  return (
    <div className="flex flex-col h-screen">
      <ControlBar
        onNewGame={handleNewGame}
        onOpenSettings={() => setSettingsOpen(true)}
        onOpenSavedGames={() => setSavedGamesOpen(true)}
        opponent={opponent}
        onOpponentChange={setOpponent}
        difficulty={difficulty}
        onDifficultyChange={setDifficulty}
        isDarkMode={isDarkMode}
        onToggleDarkMode={toggleDarkMode}
      />

      <div className="grid grid-cols-[260px_1fr] flex-1 overflow-hidden">
        <div className="min-w-0 min-h-0">
          <MoveHistorySidebar
            game={displayGame}
            moveHistory={moveHistory}
            evalScore={evalScore}
            viewIndex={viewIndex}
            onJumpToMove={setViewIndex}
            onExitReview={handleExitReview}
            onNavigateBack={handleNavigateBack}
            onNavigateForward={handleNavigateForward}
            onFlipBoard={() =>
              setBoardOrientation((o) => (o === "white" ? "black" : "white"))
            }
            onCopyPgn={handleCopyPgn}
            isAnalyzing={analysisProgress !== null}
            analysisProgress={analysisProgress ?? 0}
            gameReport={report}
            onViewReport={() => setReportOpen(true)}
          />
        </div>

        <div className="flex items-center justify-center bg-background overflow-hidden p-4">
          <BoardPanel
            game={displayGame}
            onMove={handleMove}
            lastMoveSquares={shownMove ?? null}
            isAIThinking={isThinking}
            boardOrientation={boardOrientation}
            isReviewMode={viewIndex !== null}
            playerColor={playerColor}
            onPlayerColorChange={handlePlayerColorChange}
            isGameInProgress={moveHistory.length > 0}
          />
        </div>
      </div>

      <SettingsDialog open={settingsOpen} onOpenChange={setSettingsOpen} />
      <GameReportDialog
        open={reportOpen}
        onOpenChange={setReportOpen}
        report={report}
        moveHistory={moveHistory}
        onJumpToMove={setViewIndex}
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
