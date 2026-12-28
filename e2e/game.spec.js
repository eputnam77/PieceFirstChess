import { expect, test } from "@playwright/test";
import { Chess } from "chess.js";

import { getBestMove } from "../src/lib/engine.js";

/** The game as the app has saved it, which is also proof that saving works. */
const readAutosave = (page) =>
  page.evaluate(
    () =>
      new Promise((resolve) => {
        const open = indexedDB.open("chess-games-db");
        open.onsuccess = () => {
          const database = open.result;
          const [store] = database.objectStoreNames;
          const request = database
            .transaction(store)
            .objectStore(store)
            .getAll();
          request.onsuccess = () => {
            database.close();
            resolve(request.result.find((row) => row.isAutosave) ?? null);
          };
        };
      }),
  );

const play = async (page, from, to) => {
  await page.locator(`[data-square="${from}"]`).click();
  await page.locator(`[data-square="${to}"]`).click();
};

/** Wait until the autosave holds a position where `color` is to move, or the game is over. */
const waitForTurn = async (page, color, minimumPlies) => {
  let game;
  await expect
    .poll(
      async () => {
        const saved = await readAutosave(page);
        game = new Chess();
        if (saved?.pgn) game.loadPgn(saved.pgn);
        return (
          game.history().length >= minimumPlies &&
          (game.isGameOver() || game.turn() === color)
        );
      },
      { timeout: 10_000, intervals: [100] },
    )
    .toBe(true);
  return game;
};

const choose = async (page, label, option) => {
  await page.getByRole("button", { name: new RegExp(`^${label}:`) }).click();
  await page.getByRole("button", { name: new RegExp(`^${option}`) }).click();
};

/** Seed a game by playing it in through the autosave, then reload onto it. */
const seed = async (page, sans, fields = {}) => {
  const game = new Chess();
  const moveHistory = sans.map((san) => {
    const move = game.move(san);
    return { san: move.san, fen: move.after, from: move.from, to: move.to };
  });
  await page.goto("/");
  await expect.poll(() => readAutosave(page)).not.toBeNull();
  await page.evaluate(
    (record) =>
      new Promise((resolve) => {
        const open = indexedDB.open("chess-games-db");
        open.onsuccess = () => {
          const database = open.result;
          const [name] = database.objectStoreNames;
          const store = database
            .transaction(name, "readwrite")
            .objectStore(name);
          const all = store.getAll();
          all.onsuccess = () => {
            const current = all.result.find((row) => row.isAutosave);
            store.put({ ...current, ...record }).onsuccess = () => {
              database.close();
              resolve();
            };
          };
        };
      }),
    { pgn: game.pgn(), fen: game.fen(), moveHistory, ...fields },
  );
  await page.reload();
};

test("Stockfish answers a move, and the game survives a reload", async ({
  page,
}) => {
  await page.goto("/");
  await play(page, "e2", "e4");
  const before = await waitForTurn(page, "w", 2);
  await page.reload();
  await expect(page.locator("table")).toContainText("e4");
  const after = await waitForTurn(page, "w", 2);
  expect(after.fen()).toBe(before.fen());
});

test("choosing Black makes the opponent open", async ({ page }) => {
  await page.goto("/");
  await choose(page, "Play as", "Black");
  await waitForTurn(page, "b", 1);
});

test("a game restored on the opponent's turn continues", async ({ page }) => {
  await seed(page, ["e4"], { playerColor: "white", opponent: "engine" });
  await waitForTurn(page, "w", 2);
});

test("a new game started while the engine is thinking begins clean", async ({
  page,
}) => {
  await page.goto("/");
  await choose(page, "Difficulty", "Hard");
  await play(page, "e2", "e4");
  await page.waitForTimeout(600);
  await page.getByRole("button", { name: "New Game" }).click();
  await page.waitForTimeout(3000);
  await expect(page.getByText("No moves yet")).toBeVisible();
  await play(page, "d2", "d4");
  const game = await waitForTurn(page, "w", 2);
  expect(game.history()[0]).toBe("d4");
});

test("a saved game can be loaded back after starting another", async ({
  page,
}) => {
  await page.goto("/");
  await play(page, "c2", "c4");
  const saved = await waitForTurn(page, "w", 2);
  await page.getByRole("button", { name: "Games", exact: true }).click();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("vs Stockfish · 2 moves")).toBeVisible();
  await page.locator("div.fixed").click({ position: { x: 5, y: 5 } });
  await page.getByRole("button", { name: "New Game" }).click();
  await expect(page.getByText("No moves yet")).toBeVisible();
  await page.getByRole("button", { name: "Games", exact: true }).click();
  await page.getByRole("button", { name: "Load" }).last().click();
  const loaded = await waitForTurn(page, "w", 2);
  expect(loaded.fen()).toBe(saved.fen());
});

test("checkmate ends the game and opens the report", async ({ page }) => {
  await seed(page, ["e4", "e5", "Bc4", "Nc6", "Qh5", "Nf6"], {
    playerColor: "white",
  });
  await expect(page.locator("table")).toContainText("Nf6");
  await play(page, "h5", "f7");
  await expect(page.getByText("Checkmate!")).toBeVisible();
  await expect(page.getByRole("dialog")).toBeVisible({ timeout: 20_000 });
});

for (const [label, option] of [
  ["Stockfish", "Stockfish"],
  ["the classic engine", "Classic"],
]) {
  test(`@slow a whole game against ${label}`, async ({ page }) => {
    test.setTimeout(400_000);
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto("/");
    await choose(page, "Difficulty", "Easy");
    if (option !== "Stockfish") await choose(page, "Opponent", option);
    let game = new Chess();
    while (!game.isGameOver()) {
      const move = getBestMove(game.fen(), "medium");
      const { from, to } = new Chess(game.fen()).move(move);
      await play(page, from, to);
      game = await waitForTurn(page, "w", game.history().length + 1);
    }
    await expect(page.getByRole("dialog")).toBeVisible({ timeout: 240_000 });
    expect(errors).toEqual([]);
  });
}
