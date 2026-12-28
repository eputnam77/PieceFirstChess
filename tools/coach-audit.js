/**
 * Is the coach right, and does it say why?
 *
 *   npm run audit:coach                    play new games and check the coach
 *   npm run audit:coach -- --replay        check the same positions again, after a change
 *   npm run audit:coach -- --report        print the last results, without running anything
 *
 * Options: --games 30, --seed 1, --turns 250 (positions checked, spread evenly),
 * --workers n, --samples 0 (explanations to print, to read by eye).
 *
 * A simulated beginner plays full games. For a sample of its turns the coach is
 * asked everything it would be asked in the app, through the same code
 * (`src/pf/coach-reads.js`). The full-size Stockfish then prices each move the
 * coach mentioned, and searches again, deeper, wherever the two disagree.
 *
 * It measures whether what the coach says is true, not whether people learn
 * from it. Results are kept in `.audit/`, which git ignores.
 */

import { fork } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { availableParallelism } from "node:os";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

import { build } from "vite";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const folder = path.join(root, ".audit");
const engines = path.join(root, "node_modules/stockfish/bin");
const file = (name) => path.join(folder, name);
const load = (name) => JSON.parse(readFileSync(file(name), "utf8"));
const save = (name, data) => writeFileSync(file(name), JSON.stringify(data));

const has = (name) => process.argv.includes(`--${name}`);
const option = (name, fallback) => {
  const at = process.argv.indexOf(`--${name}`);
  return at === -1 ? fallback : Number(process.argv[at + 1]);
};

/** Each worker keeps one processor busy. Leave some for everything else. */
const workerCount = option(
  "workers",
  Math.max(1, Math.floor(availableParallelism() * 0.7)),
);

const runAll = async (kind, jobs) => {
  const queue = [...jobs];
  const results = [];
  const runOne = () =>
    new Promise((resolve, reject) => {
      const worker = fork(file("coach-audit-worker.mjs"), [
        // The app's engine, which is the same file as the one in public/.
        path.join(engines, "stockfish-18-lite-single.js"),
        path.join(engines, "stockfish-18-single.js"),
      ]);
      const next = () => {
        const job = queue.shift();
        if (job) {
          worker.send({ kind, job });
        } else {
          worker.disconnect();
          resolve();
        }
      };
      worker.on("message", ({ result, error }) => {
        if (error) console.error(error);
        else results.push(result);
        next();
      });
      worker.on("error", reject);
      next();
    });
  await Promise.all(
    Array.from({ length: Math.min(workerCount, jobs.length) }, runOne),
  );
  return results;
};

// ── The report ───────────────────────────────────────────────────────────────

const DECIDED = 600;
const costOf = (turn, uci) => {
  const { bestCp, cps, costs } = turn.truth;
  const cp = cps[uci];
  // Winning by nine pawns or by seven is the same thing.
  const isDecided =
    Math.min(bestCp, cp) >= DECIDED || Math.max(bestCp, cp) <= -DECIDED;
  return isDecided ? 0 : costs[uci];
};
const rate = (bad, all) =>
  `${bad.length} of ${all.length} (${((100 * bad.length) / Math.max(1, all.length)).toFixed(1)}%)`;

const report = (turns) => {
  const cost = (turn) => costOf(turn, turn.move.uci);
  const isLive = ({ truth, move }) =>
    Math.min(truth.bestCp, truth.cps[move.uci]) < DECIDED &&
    Math.max(truth.bestCp, truth.cps[move.uci]) > -DECIDED;
  const said = (pattern) =>
    turns.filter(({ feedback }) => pattern.test(feedback));
  const challenged = turns.filter((turn) => turn.isChallenged && isLive(turn));
  const blunders = turns.filter((turn) => cost(turn) >= 200);
  const best = said(/^That's the best move/);
  const better = said(/was stronger/);
  const sound = said(/^(Good move|Strong move)/);
  const shown = turns.flatMap((turn) =>
    turn.shown.map((move) => ({ ...move, cost: costOf(turn, move.uci), turn })),
  );
  const breaks = turns.flatMap((turn) =>
    turn.breaks.map((uci) => costOf(turn, uci)),
  );
  const improve = turns.filter(({ bestOfPiece }) => bestOfPiece);
  const median = (key) =>
    turns.map((turn) => turn[key]).toSorted((a, b) => a - b)[
      Math.floor(turns.length / 2)
    ];

  const rows = [
    [
      "False alarms, in a live game",
      rate(
        challenged.filter((t) => cost(t) < 100),
        challenged,
      ),
    ],
    [
      "Blunders of 2+ pawns let through",
      rate(
        blunders.filter((t) => !t.isChallenged),
        blunders,
      ),
    ],
    [
      "'Best move' that wasn't (over 0.5)",
      rate(
        best.filter((t) => cost(t) > 50),
        best,
      ),
    ],
    [
      "Stronger move that wasn't (over 0.5)",
      rate(
        better.filter((t) => costOf(t, t.check.bestUci) > 50),
        better,
      ),
    ],
    [
      "Clue leaves out every good piece",
      rate(
        turns.filter(
          (t) =>
            !Object.keys(t.truth.costs).some(
              (uci) =>
                costOf(t, uci) <= 30 && t.starters.includes(uci.slice(0, 2)),
            ),
        ),
        turns,
      ),
    ],
    ["", ""],
    [
      "Best moves shown, off by over 0.5",
      rate(
        shown.filter((m) => m.cost > 50),
        shown,
      ),
    ],
    [
      "Best moves shown, off by over 1",
      rate(
        shown.filter((m) => m.cost > 100),
        shown,
      ),
    ],
    [
      "Best moves shown, then challenged",
      rate(
        turns.filter((t) => t.isShownChallenged),
        turns,
      ),
    ],
    [
      "Asked for best moves, got none",
      rate(
        turns.filter((t) => t.shown.length === 0),
        turns,
      ),
    ],
    [
      "Best moves shown with a reason",
      rate(
        shown.filter((m) => m.why),
        shown,
      ),
    ],
    ["", ""],
    [
      "Best move played, and says why",
      rate(
        best.filter((t) => t.check.bestIdea ?? t.check.idea),
        best,
      ),
    ],
    [
      "Stronger move, and says why",
      rate(
        better.filter((t) => t.check.bestIdea),
        better,
      ),
    ],
    [
      "Only 'Good move' or 'Strong move'",
      rate(
        sound.filter((t) => !t.check.idea),
        turns,
      ),
    ],
    ["", ""],
    [
      "Breaks suggested that lose 1.5+",
      rate(
        breaks.filter((c) => c >= 150),
        breaks,
      ),
    ],
    [
      "PF5 piece with no sound move",
      rate(
        improve.filter((t) => costOf(t, t.bestOfPiece) >= 100),
        improve,
      ),
    ],
    ["PF5 names a piece", rate(improve, turns)],
  ];
  console.log(
    `${turns.length} turns from ${new Set(turns.map((t) => t.game)).size} games. Typical wait: ${median("readMs")} ms for the turn, ${median("bestMs")} ms for the best moves.\n`,
  );
  for (const [name, value] of rows) console.log(`${name.padEnd(38)}${value}`);

  const reasons = {};
  for (const { check, shown: moves } of turns) {
    for (const text of [check.idea?.text, ...moves.map(({ why }) => why)]) {
      if (!text) continue;
      const key = text
        .replaceAll(/\b(pawn|knight|bishop|rook|queen)\b/g, "piece")
        .replaceAll(/\b[a-h][1-8]\b/g, "x");
      reasons[key] = (reasons[key] ?? 0) + 1;
    }
  }
  console.log("\nReasons given, by kind:");
  for (const [text, count] of Object.entries(reasons).toSorted(
    (a, b) => b[1] - a[1],
  )) {
    console.log(`${String(count).padStart(5)}  ${text}`);
  }

  const samples = option("samples", 0);
  const step = Math.max(1, Math.floor(turns.length / Math.max(1, samples)));
  for (const turn of samples > 0
    ? turns.filter((_, index) => index % step === 0)
    : []) {
    console.log(
      `\n${turn.fen}\n  ${turn.move.san} (${cost(turn)}): ${turn.feedback}`,
    );
    if (turn.challenge) console.log(`  Challenge: ${turn.challenge}`);
    for (const move of turn.shown) {
      console.log(
        `  Shown ${move.san} (${costOf(turn, move.uci)}): ${move.why}`,
      );
    }
    console.log(`  PF4: ${turn.pf4}\n  PF5: ${turn.pf5}`);
  }
};

// ── Running ──────────────────────────────────────────────────────────────────

mkdirSync(folder, { recursive: true });
if (!has("report")) {
  await build({
    root,
    configFile: path.join(root, "vite.config.js"),
    logLevel: "error",
    publicDir: false,
    build: {
      ssr: path.join(root, "tools/coach-audit-worker.js"),
      outDir: folder,
      emptyOutDir: false,
      rollupOptions: { output: { entryFileNames: "[name].mjs" } },
    },
    ssr: { noExternal: ["chess.js"] },
  });
  if (!has("replay") || !existsSync(file("turns.json"))) {
    const games = Array.from({ length: option("games", 30) }, (_, id) => ({
      id,
      seed: option("seed", 1) * 1000,
    }));
    const played = (await runAll("play", games)).flat();
    save(
      "turns.json",
      played.toSorted((a, b) => a.game - b.game || a.ply - b.ply),
    );
  }
  const all = load("turns.json");
  const wanted = Math.min(option("turns", 250), all.length);
  const sample = Array.from(
    { length: wanted },
    (_, index) => all[Math.floor((index * all.length) / wanted)],
  );
  save("results.json", await runAll("check", sample));
}
report(
  load("results.json").toSorted((a, b) => a.game - b.game || a.ply - b.ply),
);
