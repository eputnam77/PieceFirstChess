import { Chess } from "chess.js";
import { expect, test } from "vitest";

import { TERMS } from "@pf/explain";
import { MARKS, PIECES, WORDS } from "@pf/learn-content";

const place = ({ pieces }) => {
  const game = new Chess();
  game.clear();
  for (const [[color, type], [column, row]] of pieces) {
    game.put(
      { color, type: type.toLowerCase() },
      `${"abcdefgh"[column]}${8 - row}`,
    );
  }
  return game;
};
const named = (name) => WORDS.find((word) => word.name === name);
const name = ([column, row]) => `${"abcdefgh"[column]}${8 - row}`;

test("every picture fits its board and has a meaning", () => {
  for (const item of [...PIECES, ...WORDS, ...MARKS]) {
    expect(item.about, item.name).toMatch(/\.$/);
    for (const square of [
      ...item.pieces.map(([, at]) => at),
      ...(item.dots ?? []),
      ...(item.rings ?? []),
    ]) {
      expect(Math.min(...square), item.name).toBeGreaterThanOrEqual(0);
      expect(Math.max(...square), item.name).toBeLessThan(item.size);
    }
  }
});

test("the pictures show what they say", () => {
  const attackers = (item, square) =>
    place(item).attackers(name(square), "w").length;
  for (const word of ["Check", "Checkmate", "Fork", "Pin"]) {
    for (const ring of named(word).rings) {
      expect(attackers(named(word), ring), word).toBeGreaterThan(0);
    }
  }
  // The piece behind the skewered king is hit only once the king moves.
  expect(attackers(named("Skewer"), named("Skewer").rings[0])).toBe(1);
  // An unguarded king square in the corner of the small board.
  const mate = place(named("Checkmate"));
  for (const square of ["c8", "c7", "d7"]) {
    expect(mate.attackers(square, "w").length, square).toBeGreaterThan(0);
  }
  expect(place(named("Loose piece")).attackers("b6", "w")).toHaveLength(0);
});

test("the coach's own definitions are used", () => {
  const abouts = WORDS.map(({ about }) => about);
  for (const term of ["fork", "pin", "skewer", "passed", "open file"]) {
    expect(abouts).toContain(TERMS[term]);
  }
});
