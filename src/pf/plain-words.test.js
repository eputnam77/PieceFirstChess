import { describe, expect, it } from "vitest";

import { movesMeant } from "@pf/plain-words.js";

// After 1.e4 e5 2.Qh5 Nc6 3.Qxe5+: only the knight can take the queen.
const FEN = "r1bqkbnr/pppp1ppp/2n5/4Q3/4P3/8/PPPP1PPP/RNB1KBNR b KQkq - 0 3";
const sans = (text, learnerMove) =>
  movesMeant(FEN, text, learnerMove).map(({ san }) => san);

describe("movesMeant", () => {
  it.each([
    "They likely might take my queen!",
    "they take my queen",
    "their knight takes my queen",
    "knight could capture the queen",
    "I lose my queen",
    "my queen will be taken",
    "captures queen with the knight",
    "Nxe5",
    "maybe Nxe5?",
  ])("understands %j", (text) => {
    expect(sans(text)).toEqual(["Nxe5"]);
  });

  it("understands taking back", () => {
    expect(sans("they take it", { to: "e5" })).toEqual(["Nxe5"]);
  });

  it.each([
    "they can't take my queen",
    "they won't play Nxe5",
    "nothing takes my queen",
    // Not possible here, so there is nothing to match.
    "their bishop takes my queen",
    "they take my rook",
    "I think it gets complicated",
    "something on e5",
    "",
  ])("doesn't guess at %j", (text) => {
    expect(sans(text)).toEqual([]);
  });

  it("understands checks and mate", () => {
    const fen = "rnbqkbnr/pppp1ppp/8/4p3/6P1/5P2/PPPPP2P/RNBQKBNR b KQkq - 0 2";
    const mates = movesMeant(fen, "they could checkmate me");
    expect(mates.map(({ san }) => san)).toEqual(["Qh4#"]);
    expect(movesMeant(fen, "a check")).toEqual(mates);
  });
});
