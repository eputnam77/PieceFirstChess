import { Chess } from "chess.js";
import { describe, expect, it } from "vitest";

import { forkTargets, pinsAndSkewers } from "@pf/tactics.js";

describe("forkTargets", () => {
  it("sees a fork by the side that has just moved", () => {
    // The knight on c7 has just given check and attacks the rook; Black to move.
    const game = new Chess("r3k3/2N5/8/8/8/8/8/4K3 b - - 0 1");
    expect(forkTargets(game, "c7").map((target) => target.square)).toEqual([
      "a8",
      "e8",
    ]);
  });

  it("ignores a single target, and an empty square", () => {
    const game = new Chess("r3k3/8/1N6/8/8/8/8/4K3 b - - 0 1");
    expect(forkTargets(game, "b6")).toEqual([]);
    expect(forkTargets(game, "d4")).toEqual([]);
  });
});

describe("pinsAndSkewers", () => {
  it("finds a knight pinned to its king", () => {
    const game = new Chess("4k3/8/2n5/1B6/8/8/8/4K3 b - - 0 1");
    expect(pinsAndSkewers(game, "w")).toEqual({
      pins: [{ by: "b5", front: "c6", behind: "e8" }],
      skewers: [],
    });
  });

  it("finds a king skewered to its queen", () => {
    const game = new Chess("q3k2R/8/8/8/8/8/8/4K3 b - - 0 1");
    expect(pinsAndSkewers(game, "w").skewers).toEqual([
      { by: "h8", front: "e8", behind: "a8" },
    ]);
  });

  it("stops at a piece of the slider's own color", () => {
    const game = new Chess("4k3/3n4/2P5/1B6/8/8/8/4K3 b - - 0 1");
    expect(pinsAndSkewers(game, "w").pins).toEqual([]);
  });
});
