import { describe, expect, it } from "vitest";

import {
  buttonMeant,
  movesMeant,
  ownMoveMeant,
  ownSquaresMeant,
} from "@pf/plain-words.js";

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
    "knight takes e5",
    "knight takes the queen on e5",
    "they take e5",
    "knight to e5",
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

describe("ownMoveMeant", () => {
  // White: knights f3 and c3, bishop c4, castling ready; Black pawns e5 and d5.
  const fen =
    "rnbqkbnr/ppp2ppp/8/3pp3/2B1P3/2N2N2/PPPP1PPP/R1BQK2R w KQkq - 0 5";
  it.each([
    ["Nxe5", "f3e5"],
    ["pawn takes pawn", "e4d5"],
    ["bishop takes the pawn", "c4d5"],
    ["knight takes e5", "f3e5"],
    ["bishop check", "c4b5"],
    ["move my knight to g5", "f3g5"],
    ["pawn to d4", "d2d4"],
    ["castle", "e1g1"],
    ["trade pawns", "e4d5"],
  ])("reads %j", (text, uci) => {
    expect(ownMoveMeant(fen, text).uci).toBe(uci);
  });

  it("asks for more rather than choosing between moves", () => {
    expect(ownMoveMeant(fen, "knight takes pawn").error).toMatch(/More than/);
  });

  it.each([
    "check",
    "capture something",
    "queen takes pawn",
    "don't take",
    "?",
  ])("gives nothing away about %j", (text) => {
    expect(ownMoveMeant(fen, text).error).toMatch(/couldn't match/);
  });
});

describe("ownSquaresMeant", () => {
  const fen = "rnbqkbnr/pppppppp/8/8/8/2N5/PPPPPPPP/R1BQKBNR w KQkq - 0 1";
  it.each([
    ["my queen", ["d1"]],
    ["e2", ["e2"]],
    ["the knight on c3", ["c3"]],
    ["my knights", ["c3", "g1"]],
    ["queen and c3", ["d1", "c3"]],
  ])("reads %j", (text, squares) => {
    expect(ownSquaresMeant(fen, text).squares).toEqual(squares);
  });

  it.each([
    ["my knight", /more than one knight/],
    ["e5", /don't have a piece on e5/],
    ["rook on c3", /don't have a rook on c3/],
    ["not my queen", /Name a piece/],
    ["hmm", /Name a piece/],
  ])("explains what is wrong with %j", (text, error) => {
    expect(ownSquaresMeant(fen, text).error).toMatch(error);
  });
});

it("knows when a button would have done", () => {
  expect(buttonMeant("Nothing!")).toBe("none");
  expect(buttonMeant("I don’t know")).toBe("skip");
  expect(buttonMeant("nothing takes my queen")).toBeNull();
});
