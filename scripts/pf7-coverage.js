/**
 * The PF7 candidate-coverage experiment.
 *
 * `docs/ai-notes.md` §2 asks the question nobody building this kind of system
 * ever measures, and calls it the cheapest experiment with the highest
 * information yield:
 *
 * > Over N positions, what fraction of Stockfish's best moves would PF7's
 * > candidate generation have **even considered**?
 *
 * The moves it would not have considered are the protocol's blind spot. This
 * script measures it. `src/pf/candidates.js` is the definition being measured;
 * this file is only the harness and the arithmetic.
 *
 *   npm run experiment:coverage
 *   COVERAGE_MOVETIME_MS=1000 COVERAGE_PER_STRATUM=200 npm run experiment:coverage
 *   npm run experiment:coverage -- --json build/pf7-coverage.json
 *
 * ── Why it reports four strata and no single headline number ─────────────────
 *
 * The obvious corpus is the app's own puzzle collection, and it is the wrong
 * one to quote. Every Lichess puzzle is *selected for containing a tactic*, so
 * the engine's best move is a check or a capture almost by construction and
 * PF3 scores near 100%. Quoting that as "PF7 coverage" would be circular —
 * measuring the filter that built the corpus, not the protocol.
 *
 * So positions come from four sources with different biases, each reported on
 * its own line:
 *
 * - `tactical`  — puzzle positions. A control, and an upper bound. High PF3 here
 *                 means the corpus is what we think it is, not that PF7 works.
 * - `quiet`     — every ply of the tabiya opening lines, replayed. Ordinary
 *                 positions with no tactic guaranteed. **This is the stratum
 *                 that actually tests the protocol.**
 * - `endgame`   — the certified endgame positions, where PF3 has least to say
 *                 and PF5 should carry the load.
 * - `blundercheck` — real game positions from the VERIFY drill: someone was
 *                 about to move here, and often about to go wrong.
 *
 * ── Why coverage alone would be misleading ──────────────────────────────────
 *
 * A protocol that proposes every legal move has 100% coverage and is worthless.
 * So every stratum also reports **breadth** — the share of legal moves the
 * union contains — and **lift**, which is coverage divided by breadth. Lift is
 * how much better than drawing at random from the same number of moves the
 * protocol does. Lift near 1 means the candidate set is large rather than
 * good. That number, not coverage, is the one to argue from.
 */

import fs from "node:fs";
import path from "node:path";

import { Chess } from "chess.js";

import { ENDGAMES } from "@/data/endgames";
import {
  LICHESS_BLUNDER_CHECKS,
  LICHESS_POSITIONS,
} from "@/data/lichess-positions";
import { TABIYA } from "@/data/tabiya";
import { replayLine } from "@/lib/tabiya";
import { protocolCandidates, stepsProposing } from "@pf/candidates.js";

import { ENGINE_BUILD, ROOT, createEngine } from "./uci-engine.js";

/**
 * The analysis contract this run is measured under.
 *
 * Recorded in the output for the same reason every certificate in this repo
 * carries one: a best move at 200ms is a different claim from a best move at
 * two seconds, and a coverage number without its budget cannot be reproduced.
 */
const MOVETIME_MS = Number(process.env.COVERAGE_MOVETIME_MS ?? 500);
const PER_STRATUM = Number(process.env.COVERAGE_PER_STRATUM ?? 150);

/**
 * MultiPV is 5 so there is a band to measure, not 1.
 *
 * `verify-drills.js` warns that MultiPV splits the search effort, so a line
 * read at MultiPV 5 is a weaker result than the same line searched alone. That
 * is a real cost and it is accepted deliberately here: this experiment needs to
 * know what the engine considers *nearly* best, which MultiPV 1 cannot say at
 * any budget. The movetime is raised to pay for the split, and the contract is
 * recorded with the result so the two runs are never compared as if equal.
 */
const MULTI_PV = Number(process.env.COVERAGE_MULTIPV ?? 5);

/** How far below the best move still counts as "the engine would accept it". */
const TOLERANCE_CP = Number(process.env.COVERAGE_TOLERANCE_CP ?? 30);

/**
 * Which PF5 to measure: `shipped` (the mobility minimum in readout.js) or
 * `ladder` (the handbook's own priority order, in candidates.js).
 *
 * Both, by default. The point of the first run was to find the blind spot; the
 * point of the second is to find out whether implementing the step as written
 * closes it, and that is an A/B or it is an assertion.
 */
const PF5_VARIANTS = (process.env.COVERAGE_PF5 ?? "shipped,ladder").split(",");

/** Deterministic thinning, so a rerun measures the same positions. */
const everyNth = (items, limit) => {
  if (items.length <= limit) return items;
  const step = items.length / limit;
  const picked = [];
  for (let index = 0; picked.length < limit; index += step) {
    picked.push(items[Math.floor(index)]);
  }
  return picked;
};

/** A position is only usable if chess.js accepts it and someone can move. */
const isUsable = (fen) => {
  try {
    const game = new Chess(fen);
    return game.moves().length > 1 && !game.isGameOver();
  } catch {
    return false;
  }
};

// ── The four corpora ─────────────────────────────────────────────────────────

const tacticalFens = () => {
  const fens = [];
  for (const positions of Object.values(LICHESS_POSITIONS)) {
    for (const position of positions) if (position.fen) fens.push(position.fen);
  }
  return [...new Set(fens)].sort();
};

/**
 * Every ply of every tabiya line, from move four on.
 *
 * The first few plies are book moves in a position with almost no pieces
 * developed, where "the worst piece" is a meaningless question and the engine's
 * choice is an opening-theory preference rather than a decision. Starting at
 * ply 6 skips that without cherry-picking positions.
 */
const quietFens = () => {
  const fens = [];
  for (const entry of TABIYA) {
    if (!Array.isArray(entry.line) || entry.line.length === 0) continue;
    try {
      const replay = replayLine(entry.line, entry.id);
      fens.push(...replay.fens.slice(6), replay.fen);
    } catch {
      // A line that will not replay is a content bug for verify:drills to
      // report, not something to fail an experiment over.
    }
  }
  return [...new Set(fens)].sort();
};

const endgameFens = () =>
  [...new Set(ENDGAMES.map((endgame) => endgame.fen))].sort();

const blunderCheckFens = () =>
  [...new Set(LICHESS_BLUNDER_CHECKS.map((row) => row.fen))].sort();

const STRATA = [
  {
    key: "tactical",
    note: "puzzle positions — a control, and an upper bound",
    fens: tacticalFens,
  },
  {
    key: "quiet",
    note: "replayed tabiya plies — the stratum that tests the protocol",
    fens: quietFens,
  },
  {
    key: "endgame",
    note: "certified endgame positions",
    fens: endgameFens,
  },
  {
    key: "blundercheck",
    note: "real game positions from the VERIFY drill",
    fens: blunderCheckFens,
  },
];

// ── Measurement ──────────────────────────────────────────────────────────────

/** SAN for a UCI move in a position, or null when it will not parse. */
const sanOf = (fen, uci) => {
  try {
    const game = new Chess(fen);
    return (
      game.move({
        from: uci.slice(0, 2),
        to: uci.slice(2, 4),
        promotion: uci[4],
      })?.san ?? null
    );
  } catch {
    return null;
  }
};

/**
 * Every move the engine considers good enough, not merely the single best.
 *
 * Scoring against one best move is the obvious thing and it is unfair to the
 * protocol in exactly the places this experiment cares about. In a quiet
 * opening position five moves are often within a few centipawns; the engine
 * picks one on a preference, and a protocol that proposed a different one of
 * the five gets marked wrong for a difference no human could act on.
 *
 * So coverage is reported twice: against the top move, and against the band of
 * moves within `TOLERANCE_CP` of it. The band is the honest number. Reporting
 * only the band would be too kind — a wide band eventually contains everything
 * — so both ship, along with the band's own size.
 *
 * Mate scores do not subtract, so a mate line is in the band only if it mates
 * in no more moves than the best line does.
 * @param {Array<object>} lines ranked `analyze()` lines, best first
 * @returns {Array<object>} the lines within tolerance of the best
 */
const withinTolerance = (lines) => {
  const best = lines[0];
  if (!best) return [];
  if (best.mate !== null && best.mate !== undefined) {
    return lines.filter(
      (line) =>
        line.mate !== null &&
        line.mate !== undefined &&
        Math.sign(line.mate) === Math.sign(best.mate) &&
        Math.abs(line.mate) <= Math.abs(best.mate),
    );
  }
  return lines.filter(
    (line) => line.cp !== null && line.cp >= best.cp - TOLERANCE_CP,
  );
};

const emptyTally = () => ({
  n: 0,
  inStrict: 0,
  inGenerous: 0,
  inBand: 0,
  bandSizeSum: 0,
  breadthSum: 0,
  byStep: {},
  soleStep: {},
  blindSpot: [],
});

/**
 * Score one position into one tally under one PF5 variant.
 *
 * The engine result is passed in rather than fetched, because the search is the
 * expensive half and it does not depend on which PF5 is being measured. Running
 * the variants as separate passes would double an eleven-minute run to prove
 * nothing extra.
 */
const score = (fen, lines, tally, pf5) => {
  const san = sanOf(fen, lines[0].uci);
  if (!san) return;

  const candidates = protocolCandidates(fen, { pf5 });
  const steps = stepsProposing(candidates, san);
  const band = withinTolerance(lines)
    .map((line) => sanOf(fen, line.uci))
    .filter(Boolean);

  tally.n += 1;
  tally.breadthSum += candidates.strict.size / candidates.legal.size;
  tally.bandSizeSum += band.length;
  if (candidates.strict.has(san)) tally.inStrict += 1;
  if (candidates.generous.has(san)) tally.inGenerous += 1;
  if (band.some((move) => candidates.strict.has(move))) tally.inBand += 1;

  for (const step of steps) {
    tally.byStep[step] = (tally.byStep[step] ?? 0) + 1;
  }
  if (steps.length === 1) {
    tally.soleStep[steps[0]] = (tally.soleStep[steps[0]] ?? 0) + 1;
  }
  if (steps.length === 0 && tally.blindSpot.length < 12) {
    tally.blindSpot.push({ fen, best: san });
  }
};

// ── Reporting ────────────────────────────────────────────────────────────────

const pct = (part, whole) => (whole === 0 ? 0 : (100 * part) / whole);
const fmt = (value, digits = 1) => value.toFixed(digits);

const summarise = (tally) => {
  const breadth = tally.n === 0 ? 0 : tally.breadthSum / tally.n;
  const coverage = pct(tally.inStrict, tally.n) / 100;
  return {
    n: tally.n,
    strict: pct(tally.inStrict, tally.n),
    generous: pct(tally.inGenerous, tally.n),
    band: pct(tally.inBand, tally.n),
    bandSize: tally.n === 0 ? 0 : tally.bandSizeSum / tally.n,
    breadth: breadth * 100,
    lift: breadth === 0 ? 0 : coverage / breadth,
    byStep: tally.byStep,
    soleStep: tally.soleStep,
    blindSpot: tally.blindSpot,
  };
};

const report = (results) => {
  console.log(
    `\nPF7 candidate coverage — ${ENGINE_BUILD}, movetime ${MOVETIME_MS}ms, MultiPV ${MULTI_PV}\n`,
  );

  const header = [
    "stratum".padEnd(22),
    "n".padStart(5),
    "top%".padStart(7),
    "+PF4.5%".padStart(9),
    `band%`.padStart(7),
    "|band|".padStart(7),
    "breadth%".padStart(10),
    "lift".padStart(7),
  ].join(" ");
  console.log(header);
  console.log("-".repeat(header.length));

  for (const [key, summary] of Object.entries(results)) {
    console.log(
      [
        key.padEnd(22),
        String(summary.n).padStart(5),
        fmt(summary.strict).padStart(7),
        fmt(summary.generous).padStart(9),
        fmt(summary.band).padStart(7),
        fmt(summary.bandSize).padStart(7),
        fmt(summary.breadth).padStart(10),
        fmt(summary.lift, 2).padStart(7),
      ].join(" "),
    );
  }

  console.log("\ntop%      the engine's single best move was in the union");
  console.log("+PF4.5%   the same, with prophylactic moves added");
  console.log(
    `band%     *any* move within ${TOLERANCE_CP}cp of best was in the union`,
  );
  console.log("|band|    how many moves that band held, on average");
  console.log("breadth%  how much of the legal move list the union is");
  console.log("lift      top% / breadth% — 1.0 is no better than chance\n");

  for (const [key, summary] of Object.entries(results)) {
    console.log(`── ${key} ──`);
    const attributed = Object.entries(summary.byStep).sort(
      (a, b) => b[1] - a[1],
    );
    if (attributed.length === 0) {
      console.log("  no step proposed any best move");
    } else {
      for (const [step, count] of attributed) {
        const sole = summary.soleStep[step] ?? 0;
        console.log(
          `  ${step.padEnd(14)} ${String(count).padStart(4)} (${fmt(
            pct(count, summary.n),
          )}%)  sole proposer ${String(sole).padStart(4)}`,
        );
      }
    }
    const missed = summary.n - Math.round((summary.strict / 100) * summary.n);
    console.log(`  blind spot     ${String(missed).padStart(4)} positions`);
    for (const example of summary.blindSpot.slice(0, 4)) {
      console.log(`    ${example.best.padEnd(8)} ${example.fen}`);
    }
    console.log("");
  }
};

// ── Entry point ──────────────────────────────────────────────────────────────

const main = async () => {
  const jsonFlag = process.argv.indexOf("--json");
  const jsonPath = jsonFlag === -1 ? null : process.argv[jsonFlag + 1];

  const corpora = STRATA.map((stratum) => {
    const all = stratum.fens().filter((fen) => isUsable(fen));
    return {
      ...stratum,
      picked: everyNth(all, PER_STRATUM),
      total: all.length,
    };
  });

  const planned = corpora.reduce((sum, c) => sum + c.picked.length, 0);
  console.log(
    `Measuring ${planned} positions at ${MOVETIME_MS}ms each (~${Math.ceil(
      (planned * MOVETIME_MS) / 60_000,
    )} min of engine time)`,
  );
  for (const corpus of corpora) {
    console.log(
      `  ${corpus.key.padEnd(14)} ${String(corpus.picked.length).padStart(
        4,
      )} of ${corpus.total} — ${corpus.note}`,
    );
  }

  const engine = createEngine({ multiPV: MULTI_PV });
  await engine.init();

  const results = {};
  try {
    for (const corpus of corpora) {
      process.stdout.write(`\n${corpus.key}: `);
      const tallies = Object.fromEntries(
        PF5_VARIANTS.map((variant) => [variant, emptyTally()]),
      );
      let done = 0;
      for (const fen of corpus.picked) {
        const lines = await engine.lines(fen, MOVETIME_MS, MULTI_PV);
        if (lines[0]?.uci) {
          for (const variant of PF5_VARIANTS) {
            score(fen, lines, tallies[variant], variant);
          }
        }
        done += 1;
        if (done % 25 === 0) process.stdout.write(".");
      }
      for (const variant of PF5_VARIANTS) {
        const key =
          PF5_VARIANTS.length === 1 ? corpus.key : `${corpus.key}/${variant}`;
        results[key] = summarise(tallies[variant]);
      }
    }
  } finally {
    engine.quit();
  }

  console.log("");
  report(results);

  if (jsonPath) {
    const out = path.resolve(ROOT, jsonPath);
    fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.writeFileSync(
      out,
      `${JSON.stringify(
        {
          contract: {
            engine: ENGINE_BUILD,
            movetimeMs: MOVETIME_MS,
            multiPV: MULTI_PV,
            toleranceCp: TOLERANCE_CP,
            perStratum: PER_STRATUM,
          },
          generatedAt: new Date().toISOString(),
          results,
        },
        null,
        2,
      )}\n`,
    );
    console.log(`Wrote ${path.relative(ROOT, out)}`);
  }
};

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
