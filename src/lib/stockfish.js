/**
 * Stockfish 18 UCI wrapper.
 * Loads the lite single-threaded WASM build from the app base path.
 *
 * Difficulty → Skill Level + movetime mapping:
 * easy   → Skill Level  3,  movetime  150 ms
 * medium → Skill Level 12,  movetime  800 ms
 * hard   → Skill Level 20,  movetime 2000 ms
 *
 * Analysis (full strength, depth-based, multi-PV).
 */

import { withBaseUrl } from "./base-url.js";

const SKILL = { easy: 3, medium: 12, hard: 20 };
const MOVETIME = { easy: 150, medium: 800, hard: 2000 };

/** An opt-in timeout for one request, cancelled as soon as it settles. */
const createWatchdog = () => {
  let timer = null;
  return {
    /** Wrap resolve/reject so either outcome cancels the timer. */
    wrap: (finish) => (value) => {
      if (timer) clearTimeout(timer);
      finish(value);
    },
    /** Start the timer, unless the caller asked for no timeout. */
    arm: (timeoutMs, onTimeout) => {
      if (timeoutMs > 0) timer = setTimeout(onTimeout, timeoutMs);
    },
  };
};
const INIT_TIMEOUT_MS = 90_000;
/** How long a stopped search may take to answer before the worker is replaced. */
const DRAIN_TIMEOUT_MS = 5_000;

export class StockfishEngine {
  constructor() {
    this._worker = null;
    this._ready = false;
    this._initPromise = null;
    this._initTimeoutId = null;
    this._pending = null;
    /** Counts requests, so only the newest one waiting gets to run. */
    this._ticket = 0;
    /** Pending while a stopped search has yet to say `bestmove`. */
    this._draining = null;
    this._finishDrain = null;
  }

  _clearInitTimeout() {
    if (this._initTimeoutId) {
      clearTimeout(this._initTimeoutId);
      this._initTimeoutId = null;
    }
  }

  _resetInitState() {
    this._clearInitTimeout();
    if (this._worker) {
      this._worker.terminate();
      this._worker = null;
    }
    this._ready = false;
    this._initPromise = null;
  }

  // ── Lazy init ─────────────────────────────────────────────────────────────
  init() {
    if (this._initPromise) return this._initPromise;

    this._initPromise = new Promise((resolve, reject) => {
      try {
        const workerUrl = withBaseUrl("stockfish-18-lite-single.js");
        this._worker = new Worker(workerUrl);

        this._worker.onmessage = (e) => {
          const line = typeof e === "string" ? e : e.data;
          if (!line || typeof line !== "string") return;

          // Init handshake (handled before _ready is true)
          if (!this._ready) {
            if (line === "uciok") {
              this._worker.postMessage("isready");
              return;
            }
            if (line === "readyok") {
              this._ready = true;
              this._clearInitTimeout();
              resolve(this);
              return;
            }
          }

          this._dispatch(line);
        };

        this._worker.onerror = (error) => {
          console.error("Stockfish worker error:", error);
          this._resetInitState();
          this._pending?.reject(new Error("Stockfish worker failed"));
          this._pending = null;
          this._finishDrain?.();
          reject(error);
        };

        this._worker.postMessage("uci");

        this._initTimeoutId = setTimeout(() => {
          if (!this._ready) {
            this._resetInitState();
            reject(new Error("Stockfish init timed out"));
          }
        }, INIT_TIMEOUT_MS);
      } catch (error) {
        this._resetInitState();
        reject(error);
      }
    });

    return this._initPromise;
  }

  // ── Internal message dispatcher ───────────────────────────────────────────
  _dispatch(line) {
    // The rest of a stopped search belongs to nobody. Its `bestmove` is what
    // says the engine is free, so it must never reach the next request.
    if (this._finishDrain) {
      if (line.startsWith("bestmove")) this._finishDrain();
      return;
    }
    if (!this._pending) return;
    const p = this._pending;

    if (p.type === "move") {
      if (line.startsWith("bestmove")) {
        this._pending = null;
        const uci = line.split(" ")[1];
        p.resolve(uci && uci !== "(none)" ? uci : null);
      }
    } else if (p.type === "analyze") {
      // Accumulate info lines (we want the last/deepest entry per multipv index)
      if (line.startsWith("info") && line.includes(" pv ")) {
        const pvIndexM = line.match(/multipv (\d+)/);
        const pvIndex = pvIndexM ? pvIndexM[1] : "1";
        const depthM = line.match(/depth (\d+)/);
        const cpM = line.match(/score cp (-?\d+)/);
        const mateM = line.match(/score mate (-?\d+)/);
        const pvM = line.match(/ pv (.+)$/);

        if (depthM && (cpM || mateM) && pvM) {
          p.infoLines[pvIndex] = {
            pvIdx: parseInt(pvIndex),
            depth: parseInt(depthM[1]),
            scoreCp: cpM ? parseInt(cpM[1]) : null,
            isMate: !!mateM,
            mateIn: mateM ? parseInt(mateM[1]) : null,
            pv: pvM[1].trim().split(" ").slice(0, 10),
          };
        }
      }

      if (line.startsWith("bestmove")) {
        this._pending = null;
        const bestUci = line.split(" ")[1];
        const lines = Object.values(p.infoLines).sort(
          (a, b) => a.pvIdx - b.pvIdx,
        );
        p.resolve({
          lines,
          bestMove: bestUci && bestUci !== "(none)" ? bestUci : null,
          scoreCp: lines[0]?.scoreCp ?? null,
          isMate: lines[0]?.isMate ?? false,
          mateIn: lines[0]?.mateIn ?? null,
          pv: lines[0]?.pv ?? [],
        });
      }
    }
  }

  // ── One search at a time ──────────────────────────────────────────────────
  /** Reject the running search now, and start waiting for the engine to stop. */
  _cancel(error) {
    if (!this._pending) return;
    const { reject } = this._pending;
    this._pending = null;
    this._draining = new Promise((resolve) => {
      const timer = setTimeout(() => {
        this._resetInitState();
        this._finishDrain?.();
      }, DRAIN_TIMEOUT_MS);
      this._finishDrain = () => {
        clearTimeout(timer);
        this._draining = null;
        this._finishDrain = null;
        resolve();
      };
    });
    this._worker?.postMessage("stop");
    reject(error);
  }

  /**
   * Take the engine for a new search, replacing whatever was running.
   *
   * Resolves only once the engine is idle. If a newer request arrives while
   * this one waits, this one rejects, so no request is ever left unsettled.
   */
  async _acquire() {
    this._ticket += 1;
    const ticket = this._ticket;
    const checkNewest = () => {
      if (ticket !== this._ticket) throw new Error("Aborted");
    };
    await this.init();
    checkNewest();
    this._cancel(new Error("Aborted"));
    if (this._draining) await this._draining;
    checkNewest();
    await this.init(); // the worker is replaced if it never stopped
    checkNewest();
  }

  // ── Get best move (game mode) ─────────────────────────────────────────────
  /**
   * @param {string} fen fen string representing the position
   * @param {'easy'|'medium'|'hard'} difficulty controls skill level and movetime
   * @param {number} [timeoutMs] reject if the worker does not answer in time
   * @returns {Promise<string|null>} UCI move like "e2e4"
   */
  async getMove(fen, difficulty = "medium", timeoutMs = 0) {
    await this._acquire();

    const skill = SKILL[difficulty] ?? 12;
    const movetime = MOVETIME[difficulty] ?? 800;

    return new Promise((resolve, reject) => {
      const guard = createWatchdog();

      this._pending = {
        type: "move",
        resolve: guard.wrap(resolve),
        reject: guard.wrap(reject),
      };

      guard.arm(timeoutMs, () => {
        this._cancel(new Error("Stockfish move timed out"));
      });

      this._worker.postMessage("setoption name MultiPV value 1");
      this._worker.postMessage(`setoption name Skill Level value ${skill}`);
      this._worker.postMessage(`position fen ${fen}`);
      this._worker.postMessage(`go movetime ${movetime}`);
    });
  }

  // ── Analyze position (coach mode) ────────────────────────────────────────
  /**
   * @param {string} fen fen string representing the position
   * @param {number} [depth] search depth; the target, capped by `movetimeMs`
   * @param {number} [multiPV]   number of top lines to return
   * @param {number} [timeoutMs] reject if the worker does not answer in time
   * @param {number} [movetimeMs] wall-clock ceiling on the search. A depth
   *   search has no time bound, and on the single-threaded lite WASM build a
   *   cluttered middlegame at depth 12 can take tens of seconds — fine for a
   *   one-off report, far too slow when every move is analyzed. Set
   *   with `depth` and the engine stops at whichever limit it reaches first;
   *   set alone (`depth = 0`) for a purely time-boxed search. Callers driving
   *   an interactive board must set this — see `analysisBudget()` in
   *   `src/pf/verdict.js`, which owns every budget in the app.
   * @param {string[]} [moves] look only at these moves, in UCI
   * @returns {Promise<{ lines, bestMove, scoreCp, isMate, mateIn, pv }>} analysis result with multiple lines and best move
   */
  async analyze(
    fen,
    depth = 18,
    multiPV = 3,
    timeoutMs = 0,
    movetimeMs = 0,
    moves = [],
  ) {
    await this._acquire();

    return new Promise((resolve, reject) => {
      const guard = createWatchdog();

      this._pending = {
        type: "analyze",
        resolve: guard.wrap(resolve),
        reject: guard.wrap(reject),
        infoLines: {},
      };

      guard.arm(timeoutMs, () => {
        this._cancel(new Error("Stockfish analysis timed out"));
      });

      this._worker.postMessage(`setoption name MultiPV value ${multiPV}`);
      this._worker.postMessage("setoption name Skill Level value 20"); // full strength for analysis
      this._worker.postMessage(`position fen ${fen}`);
      // Both limits at once when both are given: UCI stops the search at
      // whichever comes first, so `depth` stays the target and `movetimeMs` is
      // the ceiling rather than a replacement for it.
      const limits = [
        depth > 0 ? `depth ${depth}` : null,
        movetimeMs > 0 ? `movetime ${movetimeMs}` : null,
        // Last, because the engine reads everything after it as moves.
        moves.length > 0 ? `searchmoves ${moves.join(" ")}` : null,
      ].filter(Boolean);
      this._worker.postMessage(
        limits.length > 0 ? `go ${limits.join(" ")}` : "go depth 18",
      );
    });
  }

  // ── Convert UCI move string → chess.js move object ────────────────────────
  static uciToMove(uci) {
    if (!uci || uci.length < 4) return null;
    return {
      from: uci.slice(0, 2),
      to: uci.slice(2, 4),
      promotion: uci.length === 5 ? uci[4] : undefined,
    };
  }

  // ── Cleanup ───────────────────────────────────────────────────────────────
  destroy() {
    this._clearInitTimeout();
    this._ticket += 1; // anything still waiting for a turn rejects
    if (this._pending) {
      this._pending.reject(new Error("Engine destroyed"));
      this._pending = null;
    }
    if (this._worker) {
      this._worker.terminate();
      this._worker = null;
    }
    this._ready = false;
    this._initPromise = null;
    this._finishDrain?.();
  }
}

// ── Singleton helpers ─────────────────────────────────────────────────────────
let _instance = null;

/**
 *
 */
export const getStockfishEngine = () => {
  if (!_instance) _instance = new StockfishEngine();
  return _instance;
};

/**
 *
 */
export const destroyStockfishEngine = () => {
  if (_instance) {
    _instance.destroy();
    _instance = null;
  }
};
