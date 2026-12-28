import { Chess } from "chess.js";
import { describe, expect, it } from "vitest";

import { winnablePieces } from "@pf/exchange.js";

const squares = (fen) =>
  winnablePieces(new Chess(fen)).map(({ square }) => square);

describe("winnablePieces", () => {
  it.each([
    ["undefended", "4k3/8/8/3n4/8/8/8/3RK3 w - - 0 1", ["d5"]],
    ["defended once, attacked once", "4k3/8/4p3/3n4/8/8/8/3RK3 w - - 0 1", []],
    [
      "attacked twice, defended once",
      "4k3/8/4p3/3n4/2B5/8/8/3RK3 w - - 0 1",
      ["d5"],
    ],
    [
      "taken by something cheaper",
      "4k3/8/4p3/3r4/2B5/8/8/4K3 w - - 0 1",
      ["d5"],
    ],
    ["an even trade", "4k3/8/4p3/3n4/2B5/8/8/4K3 w - - 0 1", []],
    [
      "a defender that is pinned",
      "3rk3/3n4/8/2p1p3/3N4/8/8/3RK3 b - - 0 1",
      ["d4"],
    ],
    [
      "backed up through the front rook",
      "3rk3/8/8/3n4/8/8/3R4/3RK3 w - - 0 1",
      ["d5"],
    ],
    ["an attacker that is pinned", "4r1k1/8/8/3n4/8/4N3/8/4K3 w - - 0 1", []],
  ])("%s", (_name, fen, expected) => {
    expect(squares(fen)).toEqual(expected);
  });

  it("leaves the position alone", () => {
    const game = new Chess("4k3/8/4p3/3n4/2B5/8/8/3RK3 w - - 0 1");
    const before = game.fen();
    winnablePieces(game);
    expect(game.fen()).toBe(before);
  });
});
