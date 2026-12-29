import { Chess } from "chess.js";
import { describe, expect, it } from "vitest";

import { capturedText, capturesBySide } from "@pf/captures.js";

const gameOf = (moves) => {
  const game = new Chess();
  for (const san of moves.split(" ")) game.move(san);
  return game;
};

describe("capturesBySide", () => {
  it("counts what each side took, up to the move shown", () => {
    const game = gameOf("e4 d5 exd5 Qxd5 Nc3 Qxg2 Bxg2");
    expect(capturesBySide(game)).toEqual({
      white: ["q", "p"],
      black: ["p", "p"],
    });
    expect(capturesBySide(game, 2)).toEqual({ white: ["p"], black: [] });
    expect(capturesBySide(game, -1)).toEqual({ white: [], black: [] });
  });

  it("doesn't count a promoted pawn as captured", () => {
    const game = gameOf("a4 b5 axb5 a6 bxa6 Bb7 axb7 Nc6 bxa8=Q");
    expect(capturesBySide(game).black).toEqual([]);
    expect(capturesBySide(game).white).toEqual(["r", "b", "p", "p"]);
  });
});

describe("capturedText", () => {
  it("names the pieces, strongest first", () => {
    expect(capturedText(["q", "p", "p"])).toBe("Captured: queen, 2 pawns");
    expect(capturedText([])).toBe("Nothing captured yet");
  });
});
