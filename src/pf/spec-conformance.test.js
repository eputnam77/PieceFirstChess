/**
 * Does the code do what the handbook says?
 *
 * Every other gate in this repo checks the code against itself. This one checks
 * it against the book. It exists because PF5 shipped for months as rung 6 of a
 * seven-rung ladder and no test noticed: the positions were legal, the verdicts
 * were consistent, and the authored drills agreed with the detector — because
 * the drills had been written to match it.
 *
 * The cost of that was measured, not guessed. `npm run experiment:coverage`
 * found no PF step proposed castling in any of 30 positions where it was legal,
 * and PF5 named the engine's best move in 1 of 165 quiet positions. See
 * `docs/PF7/COVERAGE-EXPERIMENT.md`.
 *
 * What this file can and cannot do:
 *
 * - It **can** check that a detector answers the question the handbook asks, on
 *   a position where the right answer is not arguable.
 * - It **cannot** check prose against prose. Nobody can diff a paragraph
 *   against a function.
 *
 * So each test names the handbook section it enforces and pins one position
 * where that section gives an unambiguous answer. When a step gains a rung or a
 * check, add a case here in the same commit.
 */

import { Chess } from "chess.js";
import { describe, expect, it } from "vitest";

import { pf5Rungs, pf5TopRung, phaseOf } from "@pf/candidates.js";
import { pf2Safety, pf3Force, pf5WorstPiece } from "@pf/readout.js";

const START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

/** Italian Game, 4 moves in. White can castle. */
const CAN_CASTLE =
  "r1bqkb1r/pppp1ppp/2n2n2/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4";

/** Ruy Lopez, move 10. White has castled; the a1 rook has no move. */
const TRAPPED_ROOK =
  "r1bq1rk1/2p1bppp/p2p1n2/np2p3/4P3/1BP2N1P/PP1P1PP1/RNBQR1K1 w - - 1 10";

/** King and pawn against king. */
const KP_ENDGAME = "8/4k3/8/8/8/8/4P3/4K3 w - - 0 1";

describe("PF5 — the handbook's priority ladder", () => {
  // Handbook PF5, "Piece priority": 1 unsafe king, 2 trapped or tactically
  // vulnerable piece, 3 completely undeveloped piece, 4 badly placed queen,
  // 5 inactive rook, 6 bad minor piece, 7 active piece that can improve.
  // Rungs 1, 2, 3 and 6 are implemented; 4, 5 and 7 refine 6.

  it("rung 1 — proposes castling while the king is still in the middle", () => {
    // The gap that started all of this: the shipped detector could not propose
    // castling from any position, because it only ranked N/B/R/Q by mobility.
    const game = new Chess(CAN_CASTLE);
    expect([...pf5TopRung(game).moves]).toContain("O-O");
    expect(pf5WorstPiece(game)).toContain("castled");
  });

  it("rung 1 — makes the king the piece to improve in an endgame", () => {
    // Handbook Part X, "Endgame priority ladder", opens with king activation.
    const game = new Chess(KP_ENDGAME);
    const top = pf5TopRung(game);
    expect(top.rung).toBe("king");
    expect(phaseOf(game)).toBe("endgame");
    expect([...top.moves].every((san) => san.startsWith("K"))).toBe(true);
  });

  it("rung 2 — names a trapped piece before an undeveloped one", () => {
    const game = new Chess(TRAPPED_ROOK);
    expect(pf5TopRung(game).rung).toBe("trapped");
    expect(pf5WorstPiece(game)).toContain("Ra1");
  });

  it("rung 2 — stays quiet on move one, when nothing is trapped yet", () => {
    // The queen and both rooks have no moves in the starting position. Calling
    // any of them trapped is wrong: the game has not started.
    const rungs = pf5Rungs(new Chess(START));
    expect(rungs.find((r) => r.rung === "trapped").square).toBeNull();
  });

  it("rung 3 — develops a minor piece first, not a rook or the queen", () => {
    // Handbook Part V, "Opening priorities": develop minor pieces (2), secure
    // the king (3), connect rooks (4). An undeveloped rook on move one is
    // normal; an undeveloped knight is the move.
    expect(pf5WorstPiece(new Chess(START))).toBe("your Nb1 has not moved yet");
  });

  it("answers in every phase — a blank is a bug, not modesty", () => {
    for (const fen of [START, CAN_CASTLE, TRAPPED_ROOK, KP_ENDGAME]) {
      expect(pf5WorstPiece(new Chess(fen)), fen).not.toBe("nothing obvious");
    }
  });
});

describe("PF3 — the forcing sweep", () => {
  // Handbook PF3: "Generate candidates in this order: 1 Checks, 2 Captures,
  // 3 Direct threats, 4 Tactical defensive moves."

  it("lists checks and captures where both exist", () => {
    const text = pf3Force(new Chess(CAN_CASTLE));
    expect(text).toContain("checks:");
    expect(text).toContain("captures:");
  });

  it("KNOWN GAP — does not generate tactical defensive moves", () => {
    // Rung 4 of PF3 is not implemented. This test documents the gap rather than
    // hiding it: if someone implements it, this test fails and gets rewritten,
    // which is the point. See docs/IMPLEMENTATION-PLAN.md, "The spec-to-code gap".
    const text = pf3Force(new Chess(START));
    expect(text).toBe("no forcing move — a quiet position");
  });
});

describe("PF2 — safety", () => {
  // Handbook PF2 asks six questions: in check, mate threatened, queen attacked
  // or trapped, any piece hanging, a tactical motif, their pawn break.

  it("reports loose material, which is question 4", () => {
    expect(pf2Safety(new Chess(CAN_CASTLE))).toContain("undefended");
  });

  it("KNOWN GAP — does not report being in check", () => {
    // Question 1 of 6, and unimplemented. Low severity in the app, because the
    // board shows check and chess.js will not generate an illegal reply, but it
    // is a gap in the card and it is recorded rather than forgotten.
    const check = new Chess();
    check.move("e4");
    check.move("e5");
    check.move("Qh5");
    check.move("Ke7");
    check.move("Qxe5");
    expect(pf2Safety(check).includes("check")).toBe(false);
  });
});
