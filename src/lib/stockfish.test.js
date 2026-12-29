import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  destroyStockfishEngine,
  getStockfishEngine,
  StockfishEngine,
} from "@/lib/stockfish";

const RATED = { elo: 1500, time: 300 };

class MockWorker {
  static instances = [];

  constructor(url) {
    this.url = url;
    this.messages = [];
    this.terminated = false;
    this.onmessage = null;
    this.onerror = null;
    MockWorker.instances.push(this);
  }

  emit(line) {
    this.onmessage?.({ data: line });
  }

  postMessage(message) {
    this.messages.push(message);

    if (message === "uci") {
      this.emit("uciok");
      return;
    }

    if (message === "isready") {
      this.emit("readyok");
      return;
    }

    if (String(message).startsWith("go movetime")) {
      this.emit("bestmove e2e4");
      return;
    }

    if (String(message).startsWith("go depth")) {
      this.emit("info depth 12 multipv 2 score cp 10 pv d2d4 d7d5");
      this.emit("info depth 18 multipv 1 score cp 34 pv e2e4 e7e5");
      this.emit("bestmove e2e4");
    }
  }

  terminate() {
    this.terminated = true;
  }
}

class SilentWorker extends MockWorker {
  postMessage(message) {
    this.messages.push(message);
  }
}

describe("StockfishEngine", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    MockWorker.instances = [];
    vi.stubGlobal("Worker", MockWorker);
  });

  afterEach(() => {
    destroyStockfishEngine();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it("initializes the worker and performs move and analysis requests", async () => {
    const engine = getStockfishEngine();

    await expect(engine.init()).resolves.toBe(engine);

    expect(MockWorker.instances).toHaveLength(1);
    expect(MockWorker.instances[0].url).toContain(
      "stockfish-18-lite-single.js",
    );
    expect(MockWorker.instances[0].messages).toContain("uci");

    await expect(engine.getMove("startpos", RATED)).resolves.toBe("e2e4");

    const analysis = await engine.analyze("startpos", 18, 3);

    expect(analysis.bestMove).toBe("e2e4");
    expect(analysis.lines).toHaveLength(2);
    expect(analysis.lines[0].pvIdx).toBe(1);
    expect(analysis.lines[0].scoreCp).toBe(34);
    expect(analysis.lines[1].pvIdx).toBe(2);
    expect(StockfishEngine.uciToMove("e7e8q")).toEqual({
      from: "e7",
      to: "e8",
      promotion: "q",
    });
  });

  it("picks among every move for a loose level, at full strength", async () => {
    const engine = getStockfishEngine();
    const move = await engine.getMove("startpos", { spread: 100 });
    expect(["e2e4", "d2d4"]).toContain(move);
    const sent = MockWorker.instances[0].messages;
    expect(sent).toContain("setoption name Clear Hash");
    expect(sent).toContain("setoption name UCI_LimitStrength value false");
  });

  it("goes back to full strength to coach after a rated move", async () => {
    const engine = getStockfishEngine();
    await engine.getMove("startpos", RATED);
    const sent = MockWorker.instances[0].messages;
    expect(sent).toContain("setoption name UCI_Elo value 1500");
    sent.length = 0;
    await engine.analyze("startpos", 18, 3);
    expect(sent).toContain("setoption name UCI_LimitStrength value false");
  });

  it("destroys the singleton engine and terminates its worker", async () => {
    const engine = getStockfishEngine();
    await engine.init();

    destroyStockfishEngine();

    expect(MockWorker.instances[0].terminated).toBe(true);
    expect(getStockfishEngine()).not.toBe(engine);
  });

  it("rejects when initialization never finishes", async () => {
    vi.stubGlobal("Worker", SilentWorker);

    const engine = getStockfishEngine();
    const initPromise = engine.init();
    const rejectionExpectation = expect(initPromise).rejects.toThrow(
      "Stockfish init timed out",
    );

    await vi.advanceTimersByTimeAsync(90_000);

    await rejectionExpectation;
  });

  it("can retry initialization after a timeout", async () => {
    vi.stubGlobal("Worker", SilentWorker);

    const engine = getStockfishEngine();
    const firstInit = engine.init();
    const timeoutExpectation = expect(firstInit).rejects.toThrow(
      "Stockfish init timed out",
    );

    await vi.advanceTimersByTimeAsync(90_000);

    await timeoutExpectation;

    vi.stubGlobal("Worker", MockWorker);

    await expect(engine.init()).resolves.toBe(engine);
  });

  describe("overlapping requests", () => {
    /** Answers the handshake only; the test decides when a search ends. */
    class ManualWorker extends MockWorker {
      postMessage(message) {
        if (String(message).startsWith("go")) this.messages.push(message);
        else super.postMessage(message);
      }
    }

    const searches = (worker) =>
      worker.messages.filter((message) => message.startsWith("go")).length;

    beforeEach(() => vi.stubGlobal("Worker", ManualWorker));

    it("never gives a stopped search's answer to the next request", async () => {
      const engine = getStockfishEngine();
      const first = engine.analyze("one", 10, 1, 0, 500);
      const firstRejects = expect(first).rejects.toThrow("Aborted");
      await vi.advanceTimersByTimeAsync(0);
      const [worker] = MockWorker.instances;

      const second = engine.analyze("two", 10, 1, 0, 500);
      await firstRejects;
      // Long after the old fixed 60ms wait, the engine still has not stopped.
      await vi.advanceTimersByTimeAsync(1_000);
      expect(searches(worker)).toBe(1);

      worker.emit("bestmove a2a3");
      await vi.advanceTimersByTimeAsync(0);
      expect(searches(worker)).toBe(2);
      worker.emit("bestmove h2h4");
      await expect(second).resolves.toMatchObject({ bestMove: "h2h4" });
    });

    it("settles every request when several arrive at once", async () => {
      const engine = getStockfishEngine();
      const all = Promise.allSettled([
        engine.analyze("one"),
        engine.getMove("two", RATED),
        engine.analyze("three"),
      ]);
      await vi.advanceTimersByTimeAsync(0);
      MockWorker.instances[0].emit("bestmove c2c4");
      const results = await all;
      expect(results.map((result) => result.status)).toEqual([
        "rejected",
        "rejected",
        "fulfilled",
      ]);
    });

    it("discards the late answer of a search that timed out", async () => {
      const engine = getStockfishEngine();
      const first = expect(engine.analyze("one", 10, 1, 100)).rejects.toThrow(
        "timed out",
      );
      await vi.advanceTimersByTimeAsync(100);
      await first;
      const second = engine.getMove("two", RATED);
      await vi.advanceTimersByTimeAsync(0);
      const [worker] = MockWorker.instances;
      worker.emit("bestmove a2a3");
      await vi.advanceTimersByTimeAsync(0);
      worker.emit("bestmove b2b3");
      await expect(second).resolves.toBe("b2b3");
    });

    it("replaces a worker that never stops", async () => {
      const engine = getStockfishEngine();
      const first = expect(engine.analyze("one")).rejects.toThrow("Aborted");
      await vi.advanceTimersByTimeAsync(0);
      const second = engine.getMove("two", RATED);
      await first;
      await vi.advanceTimersByTimeAsync(5_000);
      expect(MockWorker.instances[0].terminated).toBe(true);
      MockWorker.instances[1].emit("bestmove d2d4");
      await expect(second).resolves.toBe("d2d4");
    });
  });
});
