/**
 * Plays the levels against each other and says how far apart they are in Elo.
 * Run it after changing `src/pf/levels.js`:
 *
 *   node tools/levels.mjs <games> <a:b> [<c:d> ...]
 *
 * A side is a rating from the list (900), `classic-<rating>`, or a trial:
 * `spread-<cp>`, `elo-<n>`, `skill-<n>`, `random`. Add `@<ms>` for its time.
 * Stockfish's own scale starts at 1320, so that is the anchor for the rest.
 */
import { spawn } from "node:child_process";
import { copyFileSync, mkdtempSync } from "node:fs";
import { availableParallelism, tmpdir } from "node:os";
import path from "node:path";
import { createInterface } from "node:readline";
import { isMainThread, parentPort, Worker } from "node:worker_threads";

import { Chess } from "chess.js";

import { getBestMove } from "../src/lib/engine.js";
import { levelFor, pickLoosely, READ_DEPTH } from "../src/pf/levels.js";

// Classic runs in this process, so each game gets a thread for it.
if (!isMainThread) {
  parentPort.on("message", ({ fen, depth }) =>
    parentPort.postMessage(getBestMove(fen, depth)),
  );
}

const OPENINGS = [
  "e4 e5",
  "e4 c5",
  "e4 e6",
  "e4 c6",
  "d4 d5",
  "d4 Nf6",
  "c4 e5",
  "Nf3 d5",
];
const MAX_PLIES = 300;
const NAME = "stockfish-18-lite-single";

// Outside the project, whose "type": "module" the engine's script can't load in.
const folder = isMainThread && mkdtempSync(path.join(tmpdir(), "levels-"));
if (isMainThread) {
  copyFileSync(`public/${NAME}.js`, path.join(folder, `${NAME}.js`));
  copyFileSync(`public/${NAME}.wasm`, path.join(folder, `${NAME}.wasm`));
}

const startEngine = () => {
  const child = spawn(process.execPath, [path.join(folder, `${NAME}.js`)]);
  let onLine = () => {};
  createInterface({ input: child.stdout }).on("line", (line) => onLine(line));
  const send = (text) => child.stdin.write(`${text}\n`);
  /** Sends commands, and resolves with every line up to the one that ends it. */
  const ask = (commands, last) =>
    new Promise((resolve) => {
      const lines = [];
      onLine = (line) => {
        lines.push(line);
        if (line.startsWith(last)) resolve(lines);
      };
      commands.forEach(send);
    });
  let thread = null;
  const askClassic = (fen, depth) => {
    thread ??= new Worker(new URL(import.meta.url));
    return new Promise((resolve) => {
      thread.once("message", resolve);
      thread.postMessage({ fen, depth });
    });
  };
  const stop = () => {
    child.kill();
    thread?.terminate();
  };
  return { ask, askClassic, stop };
};

const sideFrom = (text) => {
  const [name, ms] = text.split("@");
  const [kind, value] = name.split("-");
  const time = Number(ms) || undefined;
  if (kind === "random") return { random: true };
  if (kind === "spread") return { spread: Number(value) };
  if (kind === "elo") return { elo: Number(value), time: time ?? 200 };
  if (kind === "skill") return { skill: Number(value), time: time ?? 200 };
  if (kind === "classic") return { classic: levelFor("ai", Number(value)) };
  const level = levelFor("engine", Number(name));
  return { ...level, time: time ?? level.time };
};

const chooseMove = async (side, engine, game) => {
  const fen = game.fen();
  if (side.random) {
    const moves = game.moves();
    return moves[Math.floor(Math.random() * moves.length)];
  }
  if (side.classic) return engine.askClassic(fen, side.classic.depth);
  if (side.spread) {
    const lines = await engine.ask(
      [
        "setoption name MultiPV value 250",
        "setoption name Clear Hash",
        `position fen ${fen}`,
        `go depth ${READ_DEPTH}`,
      ],
      "bestmove",
    );
    const read = {};
    for (const line of lines) {
      const found = line.match(
        /multipv (\d+) .*score (cp|mate) (-?\d+).* pv (\S+)/,
      );
      if (!found) continue;
      const [, index, unit, score, uci] = found;
      read[index] = {
        uci,
        scoreCp: unit === "cp" ? Number(score) : null,
        mateIn: unit === "mate" ? Number(score) : null,
      };
    }
    return pickLoosely(Object.values(read), side.spread);
  }
  const strength = side.elo
    ? [
        "setoption name UCI_LimitStrength value true",
        `setoption name UCI_Elo value ${side.elo}`,
      ]
    : [`setoption name Skill Level value ${side.skill ?? 20}`];
  const lines = await engine.ask(
    [...strength, `position fen ${fen}`, `go movetime ${side.time}`],
    "bestmove",
  );
  return lines.at(-1).split(" ")[1];
};

/** The first side's score: 1, 0.5 or 0. */
const playGame = async (sides, engines, index) => {
  const game = new Chess();
  for (const san of OPENINGS[(index >> 1) % OPENINGS.length].split(" ")) {
    game.move(san);
  }
  await Promise.all(
    engines.map((engine) => engine.ask(["ucinewgame", "isready"], "readyok")),
  );
  const white = index % 2;
  while (!game.isGameOver() && game.history().length < MAX_PLIES) {
    const mover = game.turn() === "w" ? white : 1 - white;
    game.move(await chooseMove(sides[mover], engines[mover], game));
  }
  if (!game.isCheckmate()) return 0.5;
  const winner = game.turn() === "b" ? white : 1 - white;
  return winner === 0 ? 1 : 0;
};

const eloOf = (score) => -400 * Math.log10(1 / score - 1);

if (isMainThread) {
  const [games, ...matches] = process.argv.slice(2);
  const total = Number(games);
  // Half the processors: each game keeps one engine busy at a time.
  const workers = Math.max(1, Math.floor(availableParallelism() / 2));
  for (const match of matches) {
    const sides = match.split(":").map(sideFrom);
    const scores = [];
    let next = 0;
    const work = async () => {
      const engines = [startEngine(), startEngine()];
      while (next < total) scores.push(await playGame(sides, engines, next++));
      engines.forEach((engine) => engine.stop());
    };
    await Promise.all(Array.from({ length: Math.min(workers, total) }, work));
    const mean = scores.reduce((sum, score) => sum + score, 0) / total;
    const spread = Math.sqrt(
      scores.reduce((sum, score) => sum + (score - mean) ** 2, 0) /
        total /
        total,
    );
    const clamp = (value) => Math.min(0.999, Math.max(0.001, value));
    const [low, elo, high] = [mean - 2 * spread, mean, mean + 2 * spread].map(
      (value) => Math.round(eloOf(clamp(value))),
    );
    const wins = scores.filter((score) => score === 1).length;
    const losses = scores.filter((score) => score === 0).length;
    console.log(
      `${match}  +${wins} =${total - wins - losses} -${losses}  ${elo} Elo (${low} to ${high})`,
    );
  }
  process.exit(0);
}
