import { describe, expect, it } from "vitest";
import { Chess } from "chess.js";

import { pf3Force, pf4Break, pf5WorstPiece } from "@pf/readout.js";
import {
  pf2Candidates,
  pf3Candidates,
  pf4Candidates,
  pf5Candidates,
  pf45Candidates,
  protocolCandidates,
  stepsProposing,
  pf5TopRung,
  worstPieceSquare,
} from "@pf/candidates.js";
import { LICHESS_POSITIONS } from "@/data/lichess-positions";

const START = new Chess().fen();

/** A spread of real corpus positions, deterministic across runs. */
const sampleFens = (limit) => {
  const fens = [];
  for (const positions of Object.values(LICHESS_POSITIONS)) {
    for (const position of positions) {
      if (position.fen) fens.push(position.fen);
    }
  }
  fens.sort();
  // Every nth, so the sample spans motifs rather than sitting inside one item.
  const step = Math.max(1, Math.floor(fens.length / limit));
  return fens.filter((_, index) => index % step === 0).slice(0, limit);
};

const FENS = sampleFens(120);

describe("the sample itself", () => {
  it("is a real spread of corpus positions", () => {
    expect(FENS.length).toBe(120);
    expect(new Set(FENS).size).toBe(120);
  });
});

describe("agreement with readout.js", () => {
  // The whole point of a separate module is the measurement, not a second
  // opinion. Where readout.js already defines a step, this must match it.

  it("names the same PF5 rung as the readout, on every sampled position", () => {
    // readout.js renders pf5TopRung rather than keeping its own copy, so this
    // checks the rendering agrees with the definition — not that two detectors
    // happen to match. The king rung names no square in its text, because
    // "your king is your best piece now" is clearer to a beginner than a
    // square, so those positions only assert that both sides agree it is live.
    for (const fen of FENS) {
      const game = new Chess(fen);
      const prose = pf5WorstPiece(game);
      const top = pf5TopRung(game);

      if (top === null) {
        expect(prose).toBe("nothing obvious");
        continue;
      }
      if (top.rung === "king") {
        expect(prose).toMatch(/your king/);
        continue;
      }
      expect(prose).toContain(top.square);
    }
  });

  it("contains every forcing move the readout prints", () => {
    for (const fen of FENS) {
      const game = new Chess(fen);
      const prose = pf3Force(game);
      if (prose === "no forcing move — a quiet position") {
        expect(pf3Candidates(game).all.size).toBe(0);
        continue;
      }
      // The readout truncates for display; the sets must be a superset of it.
      const printed = prose
        .replaceAll(/(checks|captures|threats): /g, "")
        .split(/[·,]/)
        .map((part) => part.trim())
        .filter((part) => part && part !== "…");

      const all = pf3Candidates(game).all;
      for (const san of printed) expect(all).toContain(san);
    }
  });

  it("contains every pawn break the readout prints", () => {
    for (const fen of FENS) {
      const game = new Chess(fen);
      const prose = pf4Break(game);
      if (prose === "nothing obvious") {
        expect(pf4Candidates(game).size).toBe(0);
        continue;
      }
      // "e5 would open the e-file, c4 would open the c-file"
      const printed = [...prose.matchAll(/([A-Za-z0-9+#=-]+) would open/g)].map(
        (match) => match[1],
      );
      const breaks = pf4Candidates(game);
      for (const san of printed) expect(breaks).toContain(san);
    }
  });
});

describe("the sets are sane", () => {
  it("never proposes an illegal move, on any sampled position", () => {
    // Sliced: the union is the expensive half, and 50 positions is already a
    // few thousand generated moves. The agreement tests above run the full 120.
    for (const fen of FENS.slice(0, 50)) {
      const { legal, generous } = protocolCandidates(fen);
      for (const san of generous) expect(legal).toContain(san);
    }
  });

  it("says nothing hangs in the starting position", () => {
    expect(pf2Candidates(new Chess(START)).size).toBe(0);
  });

  it("finds no pawn break in the starting position", () => {
    // No pawn can attack or be offered to another pawn on move one.
    expect(pf4Candidates(new Chess(START)).size).toBe(0);
  });

  it("finds no forcing move in the starting position", () => {
    expect(pf3Candidates(new Chess(START)).all.size).toBe(0);
  });

  it("proposes the worst piece's own moves and nothing else", () => {
    const game = new Chess(START);
    const square = worstPieceSquare(game);
    for (const san of pf5Candidates(game)) {
      const probe = new Chess(START);
      expect(probe.move(san).from).toBe(square);
    }
  });
});

describe("PF2 rescues what is hanging", () => {
  it("is empty when nothing is hanging", () => {
    // 1.e4 e5 — every piece on the board is either defended or unattacked.
    const game = new Chess(
      "rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2",
    );
    expect(pf2Candidates(game).size).toBe(0);
  });

  it("offers moves when a piece really is loose", () => {
    // White knight on e5 is attacked by the d6 pawn and undefended.
    const game = new Chess(
      "rnbqkbnr/ppp2ppp/3p4/4N3/8/8/PPPPPPPP/RNBQKB1R w KQkq - 0 4",
    );
    const rescue = pf2Candidates(game);
    expect(rescue.size).toBeGreaterThan(0);
    // Moving it away is one of the answers.
    expect([...rescue].some((san) => san.startsWith("N"))).toBe(true);
  });
});

describe("PF4.5 is narrow by construction", () => {
  it("is empty whenever the opponent still has a check, capture or threat", () => {
    for (const fen of FENS.slice(0, 25)) {
      const game = new Chess(fen);
      const prophylactic = pf45Candidates(game);
      for (const san of prophylactic) {
        const probe = new Chess(fen);
        probe.move(san);
        // By definition: after a prophylactic move they want for nothing.
        expect(probe.moves({ verbose: true }).filter((m) =>
          m.san.includes("+") || m.flags.includes("c") || m.flags.includes("e"),
        ).length).toBe(0);
      }
    }
  });

  it("does not re-claim a move a concrete step already owns", () => {
    for (const fen of FENS.slice(0, 25)) {
      const { byStep } = protocolCandidates(fen);
      const concrete = new Set([
        ...byStep.PF2,
        ...byStep["PF3.checks"],
        ...byStep["PF3.captures"],
        ...byStep["PF3.threats"],
        ...byStep.PF4,
        ...byStep.PF5,
      ]);
      for (const san of byStep["PF4.5"]) expect(concrete.has(san)).toBe(false);
    }
  });
});

describe("attribution", () => {
  it("returns an empty list for a move no step proposes", () => {
    const fen = FENS[0];
    const candidates = protocolCandidates(fen);
    const blind = [...candidates.legal].find(
      (san) => !candidates.generous.has(san),
    );
    // Not every position has one, but when it does it must attribute to nothing.
    if (blind) expect(stepsProposing(candidates, blind)).toEqual([]);
  });

  it("names every step that proposes a move", () => {
    for (const fen of FENS.slice(0, 20)) {
      const candidates = protocolCandidates(fen);
      for (const san of candidates.strict) {
        expect(stepsProposing(candidates, san).length).toBeGreaterThan(0);
      }
    }
  });
});
