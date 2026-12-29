/**
 * Owns the live game and the engine, and runs the coached turn.
 *
 * This hook is the engine's only caller, because the engine does one search at
 * a time: read the position, check a proposal, or choose the opponent's reply.
 * `turn-machine.js` decides what happens; the effects here
 * carry it out.
 */

import { Chess } from "chess.js";
import {
  useCallback,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
} from "react";
import { toast } from "sonner";

import { playSound } from "@/components/board-panel";
import { migrateMoveHistory } from "@/lib/chess-helpers";
import { autoSave, loadAutoSave } from "@/lib/db";
import { getBestMove } from "@/lib/engine";
import {
  destroyStockfishEngine,
  getStockfishEngine,
  StockfishEngine,
} from "@/lib/stockfish";
import {
  checkMove,
  readBestMoves,
  readForQuestion,
  readTurn,
} from "@pf/coach-reads";
import { focusFor, missWeights } from "@pf/debrief";
import { DEFAULT_RATING, levelFor } from "@pf/levels.js";
import { priceMove } from "@pf/move-check";
import {
  buttonMeant,
  movesMeant,
  ownMoveMeant,
  ownSquaresMeant,
} from "@pf/plain-words";
import { pickQuestions } from "@pf/question-picker";
import { takesWords } from "@pf/questions";
import {
  canAskBest,
  canAskWhere,
  canPropose,
  currentQuestion,
  initialTurn,
  isReadingBest,
  questionToRead,
  turnReducer,
  visibleBestMoves,
  visibleStarters,
} from "@pf/turn-machine";
import { recordTurn } from "@pf/turn-record";
import useTraining from "@pf/use-training";
import { analyzeArguments } from "@pf/verdict";

/** Pause before the opponent replies, so its move reads as a separate event. */
const REPLY_DELAY_MS = 250;
const REPLY_TIMEOUT_MS = 15_000;
const AUTOSAVE_DELAY_MS = 500;

/** Older saves can name opponents that no longer exist, such as "manual". */
const knownOpponent = (value) => (value === "ai" ? "ai" : "engine");

/** Ask the chosen engine for a move, in a form `chess.js` accepts. */
const chooseReply = async (fen, opponent, difficulty) => {
  const level = levelFor(opponent, difficulty);
  if (opponent === "ai") return getBestMove(fen, level.depth);
  const uci = await getStockfishEngine().getMove(fen, level, REPLY_TIMEOUT_MS);
  return StockfishEngine.uciToMove(uci);
};

/** How the coach's searches reach the engine. See `coach-reads.js`. */
const analyze = async (fen, useCase, moves = []) => {
  const { lines } = await getStockfishEngine().analyze(
    fen,
    ...analyzeArguments(useCase),
    moves,
  );
  return lines;
};

/** Chess words the coach has already explained, kept between visits. */
const TERMS_KEY = "piecefirst-known-terms";
const readKnownTerms = () => {
  try {
    const known = JSON.parse(localStorage.getItem(TERMS_KEY));
    return Array.isArray(known) ? known : [];
  } catch {
    return [];
  }
};
const rememberTerm = (term) => {
  try {
    const known = new Set([...readKnownTerms(), term]);
    localStorage.setItem(TERMS_KEY, JSON.stringify([...known]));
  } catch {
    // Storage is full or blocked. The word is explained again next time.
  }
};

/** The mover's score as the evaluation bar wants it: from White's side. */
const toWhiteView = ({ cp, mate, ending }, fen) => {
  if (ending || cp === null) return null;
  const sign = fen.split(" ")[1] === "b" ? -1 : 1;
  return mate ? { cp: null, mate: sign * mate } : { cp: sign * cp, mate: null };
};

/** Names a game in the training history. Saved with it, so a reload keeps it. */
const newTrainingId = () =>
  `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

const useCoachedGame = () => {
  const gameReference = useRef(new Chess());
  const [fen, setFen] = useState(() => new Chess().fen());
  const [moveHistory, setMoveHistory] = useState([]); // { san, fen, from, to }[]
  /** False until the autosave has been checked, so nothing moves before then. */
  const [isReady, setIsReady] = useState(false);
  /** Changes with every new or loaded game; stale async work compares against it. */
  const [gameId, setGameId] = useState(0);
  const gameIdReference = useRef(0);
  const [trainingId, setTrainingId] = useState(newTrainingId);
  const training = useTraining();

  const [opponent, setOpponent] = useState("engine");
  const [difficulty, setDifficulty] = useState(DEFAULT_RATING);
  const [playerColor, setPlayerColor] = useState("white");

  const [turn, dispatch] = useReducer(turnReducer, initialTurn);
  /** A pawn move waiting for the learner to pick a piece: { from, to }. */
  const [promotion, setPromotion] = useState(null);
  /** After the learner's last move. The screen hides it while they think. */
  const [evalScore, setEvalScore] = useState(null);
  const [isThinking, setIsThinking] = useState(false);
  /** True once a game ends on the board, until another is started. */
  const [hasJustEnded, setHasJustEnded] = useState(false);
  const autoSaveWarnedReference = useRef(false);

  // ── Starting, loading and saving ─────────────────────────────────────────

  /** Put a game on the board, abandoning whatever was in progress. */
  const startGame = useCallback((game, history, id = newTrainingId()) => {
    destroyStockfishEngine();
    gameReference.current = game;
    gameIdReference.current += 1;
    setGameId(gameIdReference.current);
    setTrainingId(id);
    setFen(game.fen());
    setMoveHistory(history);
    dispatch({ type: "RESET" });
    setPromotion(null);
    setIsThinking(false);
    setEvalScore(null);
    setHasJustEnded(false);
  }, []);

  const newGame = useCallback(() => startGame(new Chess(), []), [startGame]);

  /** Returns whether the saved game could be loaded. */
  const loadGame = useCallback(
    (saved) => {
      try {
        const game = new Chess();
        if (saved.pgn) game.loadPgn(saved.pgn);
        else if (saved.fen) game.load(saved.fen);
        startGame(
          game,
          migrateMoveHistory(saved.moveHistory ?? []),
          saved.trainingId,
        );
        setOpponent(knownOpponent(saved.opponent));
        setDifficulty(
          levelFor(knownOpponent(saved.opponent), saved.difficulty).rating,
        );
        setPlayerColor(saved.playerColor ?? "white");
        return true;
      } catch (error) {
        console.error("Failed to load a saved game:", error);
        toast.error("Couldn't load that game.", {
          description: error?.message,
        });
        return false;
      }
    },
    [startGame],
  );

  const settings = useMemo(
    () => ({
      fen,
      // `fen` changes with every move, so the mutable game is read in step.
      pgn: gameReference.current.pgn(),
      moveHistory,
      opponent,
      difficulty,
      playerColor,
      trainingId,
    }),
    [fen, moveHistory, opponent, difficulty, playerColor, trainingId],
  );

  // ── Playing ──────────────────────────────────────────────────────────────

  /** The only place a move reaches the live game. Returns null when illegal. */
  const playMove = useCallback((input) => {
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
      setEvalScore(null);
      setHasJustEnded(true);
    } else if (game.inCheck()) {
      playSound("check");
    } else {
      playSound(move.captured ? "capture" : "move");
    }
    return move;
  }, []);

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
          description: "Reload the page to continue this game.",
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

  // ── The learner's turn ───────────────────────────────────────────────────

  // What the picker needs to know about earlier turns, read when a turn starts.
  const memoryReference = useRef(null);
  useEffect(() => {
    memoryReference.current = {
      lastCp: turn.lastCp,
      recent: turn.recent.flat(),
      misses: missWeights(training.rows),
    };
  }, [turn.lastCp, turn.recent, training.rows]);

  // Read the position as soon as it is the learner's turn, then choose what to
  // ask about it.
  useEffect(() => {
    const game = gameReference.current;
    setPromotion(null);
    if (!isReady || game.isGameOver() || game.turn() !== playerColor[0]) {
      dispatch({ type: "WAIT" });
      return undefined;
    }

    let cancelled = false;
    dispatch({ type: "TURN_STARTED", fen });
    const read = async () => {
      let lines = [];
      try {
        lines = await readTurn(analyze, fen);
      } catch (error) {
        // The turn goes on without a check, and the feedback says so.
        if (!cancelled) console.error("Couldn't read the position:", error);
      }
      if (cancelled) return;
      const played = game.history({ verbose: true });
      const picked = pickQuestions({
        ...memoryReference.current,
        fen,
        lines,
        lastMove: played.at(-1) ?? null,
        ply: played.length,
      });
      dispatch({ type: "READ", fen, lines, ...picked });
    };
    read();
    return () => {
      cancelled = true;
    };
  }, [isReady, gameId, fen, playerColor]);

  // While the learner thinks about a question, the engine works out what it
  // needs to judge the answer.
  const toRead = questionToRead(turn);
  useEffect(() => {
    if (!toRead) return undefined;
    let cancelled = false;
    const read = async () => {
      let found = [];
      try {
        found = await readForQuestion(analyze, toRead);
      } catch (error) {
        if (!cancelled) console.error("Couldn't read the question:", error);
      }
      if (!cancelled) {
        dispatch({
          type: "QUESTION_READ",
          fen: turn.fen,
          question: toRead,
          lines: found,
        });
      }
    };
    read();
    return () => {
      cancelled = true;
    };
  }, [toRead, turn.fen]);

  // The best moves, once the learner asks. Not while a proposal is on the
  // table: its check needs the engine, and the list isn't showing anyway.
  const needsBest =
    isReadingBest(turn) && ["choosing", "challenged"].includes(turn.stage);
  useEffect(() => {
    if (!needsBest) return undefined;
    let cancelled = false;
    const read = async () => {
      let moves = [];
      try {
        moves = await readBestMoves(analyze, {
          fen: turn.fen,
          pgn: gameReference.current.pgn(),
          lines: turn.lines ?? [],
        });
      } catch (error) {
        if (!cancelled) console.error("Couldn't check the best moves:", error);
      }
      if (!cancelled) dispatch({ type: "BEST_READ", fen: turn.fen, moves });
    };
    read();
    return () => {
      cancelled = true;
    };
  }, [needsBest, turn.fen, turn.lines]);

  // Check a proposal as soon as it is made. By the time the learner confirms,
  // the answer is usually ready. Nothing on screen shows that it is.
  const { stage, proposal, lines, check } = turn;
  const needsCheck =
    ["verifying", "proposed", "checking"].includes(stage) && !check;
  // Fixed for as long as one proposal is on the table, so answering or skipping
  // the question doesn't restart the search.
  const needsReplies = turn.verifyQuestion !== null;
  const needsRepliesReference = useRef(false);
  useEffect(() => {
    needsRepliesReference.current = needsReplies;
  });
  useEffect(() => {
    if (!needsCheck) return undefined;
    let cancelled = false;
    const run = async () => {
      const position = { fen: turn.fen, move: proposal };
      let result;
      try {
        result = await checkMove(analyze, {
          ...position,
          pgn: gameReference.current.pgn(),
          lines,
          needsReplies: needsRepliesReference.current,
        });
      } catch (error) {
        if (cancelled) return;
        console.error("Couldn't check the move:", error);
        result = priceMove({ ...position, lines: [] });
      }
      if (!cancelled) {
        dispatch({ type: "CHECKED", fen: turn.fen, check: result });
      }
    };
    run();
    return () => {
      cancelled = true;
    };
  }, [needsCheck, proposal, lines, turn.fen]);

  // The one transition that touches the board.
  const { add: addTurn, load: loadTraining } = training;
  useEffect(() => {
    const game = gameReference.current;
    if (stage !== "playing" || game.fen() !== turn.fen) return;
    setEvalScore(toWhiteView(check, turn.fen));
    const ply = game.history().length;
    addTurn(recordTurn(turn, { gameId: trainingId, ply, at: Date.now() }));
    playMove(proposal.san);
    dispatch({ type: "PLAYED", knownTerms: readKnownTerms() });
  }, [stage, turn, check, proposal, playMove, addTurn, trainingId]);

  const explained = turn.feedback?.term?.name;
  useEffect(() => {
    if (explained) rememberTerm(explained);
  }, [explained]);

  const proposeMove = useCallback((move) => {
    setPromotion(null);
    dispatch({
      type: "PROPOSED",
      proposal: {
        uci: move.lan,
        san: move.san,
        from: move.from,
        to: move.to,
      },
    });
  }, []);

  // ── Answering a question ─────────────────────────────────────────────────

  const question = currentQuestion(turn);

  const pickSquare = useCallback(
    (square) => {
      const piece = gameReference.current.get(square);
      if (piece?.color !== playerColor[0]) return false;
      dispatch({ type: "PICKED", item: square });
      return true;
    },
    [playerColor],
  );

  const pickMove = useCallback(
    (from, to) => {
      const move = new Chess(question.fen)
        .moves({ square: from, verbose: true })
        .find((option) => option.to === to);
      if (!move) return false;
      const { lan: uci, san } = move;
      dispatch({ type: "PICKED", item: { uci, san, from, to } });
      return true;
    },
    [question],
  );

  /** A typed square, move or sentence. Returns what to tell them if it doesn't fit, or null. */
  const answerText = useCallback(
    (text) => {
      const button = buttonMeant(text);
      if (button === "skip" || (button === "none" && question.noneLabel)) {
        dispatch({ type: button === "skip" ? "SKIPPED" : "ANSWERED_NONE" });
        return null;
      }
      if (question.input.startsWith("square")) {
        const { squares, error } = ownSquaresMeant(question.fen, text);
        if (error) return error;
        if (question.input === "square" && squares.length > 1) {
          return "Pick just one.";
        }
        // Picking a square twice drops it, which typing never means.
        for (const square of squares) {
          if (!turn.draft.includes(square)) pickSquare(square);
        }
        return null;
      }
      if (takesWords(question)) {
        const items = movesMeant(question.fen, text, question.move);
        dispatch({ type: "WORDED", items, said: text.trim() });
        return items.length > 0 || question.step === "PF7"
          ? null
          : "I couldn't match that to a move they have. Try “they take my queen” or a move like Nxe5.";
      }
      const { uci, error } = ownMoveMeant(question.fen, text);
      if (error) return error;
      const [from, to] = [uci.slice(0, 2), uci.slice(2, 4)];
      const isPicked = turn.draft.some(
        (move) => move.from === from && move.to === to,
      );
      if (!isPicked) pickMove(from, to);
      return null;
    },
    [question, turn.draft, pickSquare, pickMove],
  );

  const submitAnswer = useCallback(() => dispatch({ type: "SUBMITTED" }), []);
  const unpick = useCallback(
    (item) => dispatch({ type: "UNPICKED", item }),
    [],
  );
  const decide = useCallback(() => dispatch({ type: "DECIDED" }), []);
  const answerNone = useCallback(() => dispatch({ type: "ANSWERED_NONE" }), []);
  const askWhere = useCallback(() => dispatch({ type: "STUCK" }), []);
  const hideStarters = useCallback(
    () => dispatch({ type: "STARTERS_HIDDEN" }),
    [],
  );
  const askBest = useCallback(() => dispatch({ type: "BEST_ASKED" }), []);
  const hideBest = useCallback(() => dispatch({ type: "BEST_HIDDEN" }), []);
  const skip = useCallback(() => dispatch({ type: "SKIPPED" }), []);

  // ── Proposing a move ─────────────────────────────────────────────────────

  /** Put a move on the table by its squares. Asks which piece if it promotes. */
  const propose = useCallback(
    (from, to, piece) => {
      if (!canPropose(turn)) return false;
      const options = gameReference.current
        .moves({ square: from, verbose: true })
        .filter((move) => move.to === to);
      if (options.length === 0) return false;
      const chosen =
        options.length === 1
          ? options[0]
          : options.find((move) => move.promotion === piece);
      if (chosen) {
        proposeMove(chosen);
      } else {
        dispatch({ type: "WITHDRAWN" });
        setPromotion({ from, to });
      }
      return true;
    },
    [turn, proposeMove],
  );

  /** Put a typed move on the table. Returns what to tell them if it can't, or null. */
  const proposeText = useCallback(
    (text) => {
      if (buttonMeant(text) === "skip") {
        askWhere();
        return null;
      }
      const { uci, error } = ownMoveMeant(turn.fen, text);
      if (error) return error;
      propose(uci.slice(0, 2), uci.slice(2, 4), uci[4]);
      return null;
    },
    [turn.fen, propose, askWhere],
  );

  const choosePromotion = useCallback(
    (piece) => promotion && propose(promotion.from, promotion.to, piece),
    [promotion, propose],
  );

  const withdraw = useCallback(() => {
    setPromotion(null);
    dispatch({ type: "WITHDRAWN" });
  }, []);
  const confirm = useCallback(
    ({ reason, said } = {}) => dispatch({ type: "CONFIRMED", reason, said }),
    [],
  );
  const insist = useCallback(() => dispatch({ type: "INSISTED" }), []);

  // ── Storage ──────────────────────────────────────────────────────────────

  /**
   * Reads the training history and the autosave once. Resolves to the autosave
   * when there is a game to restore.
   */
  const restore = useCallback(async () => {
    const history = loadTraining();
    try {
      const saved = await loadAutoSave();
      await history;
      return saved?.moveHistory?.length ? saved : null;
    } catch (error) {
      console.error("Failed to read the autosave:", error);
      toast.error("Couldn't access saved-game storage.", {
        description: error?.message,
      });
      return null;
    }
  }, [loadTraining]);

  const save = useCallback((snapshot) => {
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
  }, []);

  // Said at the start of a game: what the last one showed.
  const focus = useMemo(
    () => (moveHistory.length < 2 ? focusFor(training.rows, trainingId) : null),
    [moveHistory.length, training.rows, trainingId],
  );

  return {
    game: settings,
    isReady,
    markReady: useCallback(() => setIsReady(true), []),
    restore,
    save,
    newGame,
    loadGame,
    setOpponent,
    setDifficulty,
    setPlayerColor,
    isThinking,
    evalScore,
    training,
    focus,
    hasJustEnded,
    turn,
    canPropose: canPropose(turn),
    canAskWhere: canAskWhere(turn),
    starters: visibleStarters(turn),
    askWhere,
    hideStarters,
    canAskBest: canAskBest(turn),
    isReadingBest: isReadingBest(turn),
    bestMoves: visibleBestMoves(turn),
    askBest,
    hideBest,
    question,
    pickSquare,
    pickMove,
    answerText,
    submitAnswer,
    unpick,
    decide,
    answerNone,
    skip,
    promotion,
    propose,
    proposeText,
    choosePromotion,
    withdraw,
    confirm,
    insist,
  };
};

export default useCoachedGame;
