/**
 * One process of the coach audit. Bundled and started by `coach-audit.js`.
 *
 * It is sent jobs, one at a time, and answers each. "play" plays a game as a
 * simulated beginner. "check" asks the coach about one position, exactly as the
 * app would, then has a stronger engine price every move the coach mentioned.
 */

import { spawn } from "node:child_process";
import process from "node:process";

import { Chess } from "chess.js";

import { pf4Candidates } from "@pf/candidates.js";
import {
  buildChallenge,
  buildFeedback,
  shouldChallenge,
} from "@pf/challenge.js";
import {
  checkMove,
  readBestMoves,
  readForQuestion,
  readTurn,
} from "@pf/coach-reads.js";
import { buildQuestion, gradeAnswer } from "@pf/questions.js";
import { startersFor } from "@pf/starters.js";
import { analysisBudget, candidateSpread } from "@pf/verdict.js";

const [, , enginePath, oraclePath] = process.argv;

/** A Stockfish process, answering one search at a time. */
class Engine {
  constructor(path) {
    this.process = spawn(process.execPath, [path], {
      stdio: ["pipe", "pipe", "ignore"],
    });
    this.buffer = "";
    this.process.stdout.on("data", (chunk) => {
      const parts = (this.buffer + chunk).split("\n");
      this.buffer = parts.pop();
      for (const line of parts) this.onLine?.(line.trim());
    });
    this.send("uci");
  }

  send(line) {
    this.process.stdin.write(`${line}\n`);
  }

  search(fen, limits, { multiPV = 1, skill = 20, moves = [] } = {}) {
    return new Promise((resolve) => {
      const found = {};
      this.onLine = (line) => {
        if (line.startsWith("info") && line.includes(" pv ")) {
          const number = (pattern) => {
            const match = line.match(pattern);
            return match ? Number(match[1]) : null;
          };
          const mateIn = number(/score mate (-?\d+)/);
          found[number(/multipv (\d+)/) ?? 1] = {
            depth: number(/ depth (\d+)/),
            scoreCp: number(/score cp (-?\d+)/),
            isMate: mateIn !== null,
            mateIn,
            pv: line
              .match(/ pv (.+)$/)[1]
              .split(" ")
              .slice(0, 10),
          };
        }
        if (line.startsWith("bestmove")) {
          this.onLine = null;
          resolve({ best: line.split(" ")[1], lines: Object.values(found) });
        }
      };
      this.send(`setoption name MultiPV value ${multiPV}`);
      this.send(`setoption name Skill Level value ${skill}`);
      this.send(`position fen ${fen}`);
      const only = moves.length > 0 ? ` searchmoves ${moves.join(" ")}` : "";
      this.send(`go ${limits}${only}`);
    });
  }
}

const app = new Engine(enginePath);
const oracle = new Engine(oraclePath);

/** The app's own budgets, on the app's own engine. */
const analyze = async (fen, useCase, moves = []) => {
  const { depth, multiPV, movetimeMs } = analysisBudget(useCase);
  const { lines } = await app.search(
    fen,
    `depth ${depth} movetime ${movetimeMs}`,
    { multiPV, moves },
  );
  return lines;
};

const seeded = (seed) => {
  let state = Math.imul(seed + 1, 2_654_435_761) >>> 0 || 1;
  return () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (state >>> 0) / 2 ** 32;
  };
};
const asMove = ({ lan, san }) => ({ uci: lan, san });

// ── Playing ──────────────────────────────────────────────────────────────────

const MAX_PLIES = 80;
/** The app's opponents, a little hurried. */
const OPPONENTS = [
  [3, 60],
  [3, 60],
  [12, 150],
  [12, 150],
  [20, 150],
];

/** A weak player: sometimes random, sometimes grabbing, mostly shallow. */
const learnerMove = async (game, random) => {
  const legal = game.moves({ verbose: true });
  const any = (moves) => moves[Math.floor(random() * moves.length)];
  const mood = random();
  if (mood < 0.12) return any(legal);
  if (mood < 0.27) {
    const forcing = legal.filter(({ san }) => /[x+#]/.test(san));
    return any(forcing.length > 0 ? forcing : legal);
  }
  const [depth, skill] = mood < 0.6 ? [1, 0] : [5, 6];
  const { best } = await app.search(game.fen(), `depth ${depth}`, { skill });
  return legal.find(({ lan }) => lan === best) ?? legal[0];
};

const play = async ({ id, seed }) => {
  const random = seeded(seed + id);
  const learner = id % 3 === 2 ? "b" : "w";
  const [skill, time] = OPPONENTS[id % OPPONENTS.length];
  const game = new Chess();
  const turns = [];
  while (!game.isGameOver() && game.history().length < MAX_PLIES) {
    const fen = game.fen();
    if (game.turn() !== learner) {
      const { best } = await app.search(fen, `movetime ${time}`, { skill });
      game.move({
        from: best.slice(0, 2),
        to: best.slice(2, 4),
        promotion: best[4],
      });
      continue;
    }
    const first = await learnerMove(game, random);
    turns.push({
      game: id,
      ply: game.history().length,
      fen,
      pgn: game.pgn(),
      move: asMove(first),
    });
    // Often a bad idea is dropped, so games don't all end in twenty moves.
    const { best } = await app.search(fen, "depth 8", { skill: 8 });
    const second = random() < 0.4 && best !== "(none)" ? best : first.lan;
    game.move({
      from: second.slice(0, 2),
      to: second.slice(2, 4),
      promotion: second[4],
    });
  }
  return turns;
};

// ── Checking ─────────────────────────────────────────────────────────────────

const ORACLE_LIMITS = "depth 18 movetime 700";
const ORACLE_MOVES_LIMITS = "depth 18 movetime 1500";
const REFEREE_LIMITS = "depth 24 movetime 1500";

/** Costs of some moves in centipawns, compared in one search. */
const price = async (fen, moves) => {
  const { lines } = await oracle.search(fen, ORACLE_LIMITS);
  const all = [...new Set([lines[0].pv[0], ...moves])];
  const result = await oracle.search(fen, ORACLE_MOVES_LIMITS, {
    multiPV: all.length,
    moves: all,
  });
  const spread = candidateSpread(result.lines);
  return {
    best: spread[0].uci,
    bestCp: spread[0].cp,
    costs: Object.fromEntries(spread.map(({ uci, cpLoss }) => [uci, cpLoss])),
    cps: Object.fromEntries(spread.map(({ uci, cp }) => [uci, cp])),
  };
};

/** Settle disputed moves, each searched alone, and deeper. */
const referee = async (fen, priced, disputed) => {
  if (disputed.length === 0) return;
  const cpOf = async (moves) => {
    const { lines } = await oracle.search(fen, REFEREE_LIMITS, { moves });
    return candidateSpread(lines)[0].cp;
  };
  const best = await cpOf([]);
  for (const uci of disputed) priced.cps[uci] = await cpOf([uci]);
  priced.bestCp = Math.max(best, ...disputed.map((uci) => priced.cps[uci]));
  for (const uci of disputed) {
    priced.costs[uci] = Math.min(1000, priced.bestCp - priced.cps[uci]);
  }
};

/** What the coach suggests when asked about a step, as moves and as text. */
const adviceOn = async (step, turn, lines, lastMove) => {
  const question = buildQuestion(step, { fen: turn.fen, lastMove });
  if (!question) return null;
  const read = await readForQuestion(analyze, question);
  const all = [...read, ...lines];
  const game = new Chess(turn.fen);
  const [king] = game.findPiece({ type: "k", color: game.turn() });
  // Answered so that the coach has to make its own suggestion.
  const answer = step === "PF4" ? { none: true } : { items: [king] };
  return gradeAnswer(question, answer, all).text;
};

/** Moves named in advice about breaks, or those of the piece PF5 names. */
const movesIn = (step, text, game) => {
  const legal = game.moves({ verbose: true });
  if (step === "PF4") {
    const breaks = pf4Candidates(game);
    if (!text?.startsWith("I'd consider")) return [];
    return legal
      .filter(({ san }) => breaks.has(san) && text.includes(` ${san}`))
      .map(({ lan }) => lan);
  }
  const square =
    text?.startsWith("I'd pick") && text.match(/ on ([a-h][1-8])/)?.[1];
  return legal.filter(({ from }) => from === square).map(({ lan }) => lan);
};

const check = async (turn) => {
  const { fen, pgn, move } = turn;
  const game = new Chess(fen);
  const history = new Chess();
  history.loadPgn(pgn);
  const lastMove = history.history({ verbose: true }).at(-1) ?? null;

  const started = Date.now();
  const lines = await readTurn(analyze, fen);
  const readMs = Date.now() - started;
  const priced = await checkMove(analyze, { fen, pgn, move, lines });
  const bestStarted = Date.now();
  const shown = await readBestMoves(analyze, { fen, pgn, lines });
  const bestMs = Date.now() - bestStarted;
  const shownChecks = [];
  for (const { uci, san } of shown) {
    shownChecks.push(
      await checkMove(analyze, { fen, pgn, lines, move: { uci, san } }),
    );
  }
  const pf4 = await adviceOn("PF4", turn, lines, lastMove);
  const pf5 = await adviceOn("PF5", turn, lines, lastMove);
  const breaks = movesIn("PF4", pf4, game);
  const improving = movesIn("PF5", pf5, game);
  const isChallenged = shouldChallenge(priced);

  const truth = await price(fen, [
    move.uci,
    ...lines.map(({ pv }) => pv[0]),
    ...shown.map(({ uci }) => uci),
    ...breaks,
    ...improving,
  ]);
  const costOf = (uci) => truth.costs[uci];
  const feedback = buildFeedback([priced]).text;
  const isDisputed =
    isChallenged || /^(That's the best|Strong|Good)/.test(feedback)
      ? isChallenged === costOf(move.uci) < 150
      : costOf(move.uci) >= 150;
  const bestOfPiece = improving.toSorted((a, b) => costOf(a) - costOf(b))[0];
  await referee(fen, truth, [
    ...new Set([
      ...(isDisputed ? [move.uci] : []),
      ...[priced.bestUci, ...shown.map(({ uci }) => uci), bestOfPiece].filter(
        (uci) => uci && costOf(uci) > 50,
      ),
      ...breaks.filter((uci) => costOf(uci) > 70),
    ]),
  ]);

  return {
    ...turn,
    depth: lines[0]?.depth ?? null,
    readMs,
    bestMs,
    check: { ...priced, replyLines: undefined },
    isChallenged,
    challenge: isChallenged
      ? buildChallenge({ fen, check: priced, attempt: 1 }).text
      : null,
    feedback,
    shown,
    isShownChallenged: shownChecks.some((entry) => shouldChallenge(entry)),
    starters: startersFor(fen, lines).map(({ square }) => square),
    pf4,
    pf5,
    breaks,
    improving,
    bestOfPiece: bestOfPiece ?? null,
    truth,
  };
};

const JOBS = { play, check };
process.on("message", async ({ kind, job }) => {
  try {
    process.send({ result: await JOBS[kind](job) });
  } catch (error) {
    process.send({ error: `${error.stack}\n${JSON.stringify(job)}` });
  }
});
process.on("disconnect", () => {
  app.process.kill();
  oracle.process.kill();
  process.exit(0);
});
