import { describe, expect, it } from "vitest";

import { deleteAllTurns, recentTurns, saveTurn } from "@pf/training-db.js";

describe("training-db", () => {
  it("keeps turns in order, and replaces one played again", async () => {
    await saveTurn({ id: "a|2", at: 20, san: "Nf3" });
    await saveTurn({ id: "a|0", at: 10, san: "e4" });
    await saveTurn({ id: "a|2", at: 30, san: "Nc3" });
    const rows = await recentTurns();
    expect(rows.map(({ san }) => san)).toEqual(["e4", "Nc3"]);
  });

  it("forgets everything when asked", async () => {
    await saveTurn({ id: "a|0", at: 1 });
    await deleteAllTurns();
    expect(await recentTurns()).toEqual([]);
  });
});
