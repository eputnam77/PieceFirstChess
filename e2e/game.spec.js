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

const button = (page, name) => page.getByRole("button", { name, exact: true });
const coach = (page) => page.getByRole("region", { name: "Coach" });

/** Put a move on the table without playing it. */
const propose = async (page, from, to) => {
  await expect(coach(page)).toContainText(/Your move|Play it/);
  await page.locator(`[data-square="${from}"]`).click();
  await page.locator(`[data-square="${to}"]`).click();
};

/** Propose, confirm, and insist if the coach objects. Returns whether it did. */
const play = async (page, from, to, promoteTo) => {
  await propose(page, from, to);
  if (promoteTo) await button(page, promoteTo).click();
  await button(page, "Play it").click();
  const insist = button(page, "Play it anyway");
  const settled = page
    .getByText(/Waiting for their move|The game is over|Your move/)
    .first();
  await expect(insist.or(settled)).toBeVisible({ timeout: 15_000 });
  const isChallenged = await insist.isVisible();
  if (isChallenged) await insist.click();
  return isChallenged;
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

// 1.e4 e5 2.Qh5 Nc6, where 3.Qxe5+ loses the queen to the knight.
const QUEEN_TRAP = ["e4", "e5", "Qh5", "Nc6"];
const plies = async (page) => (await readAutosave(page)).moveHistory.length;

test("a proposal changes nothing and gives nothing away", async ({ page }) => {
  await seed(page, QUEEN_TRAP, { playerColor: "white", opponent: "engine" });
  await propose(page, "h5", "e5");
  await expect(coach(page)).toContainText("You want Qxe5+");
  // Long enough for the check to finish and the autosave to run.
  await page.waitForTimeout(3500);
  await expect(page.getByTestId("challenge")).toHaveCount(0);
  await expect(page.getByTestId("feedback")).toHaveCount(0);
  await expect(
    page.getByText("Evaluation hidden until you move"),
  ).toBeVisible();
  expect(await plies(page)).toBe(4);

  await button(page, "Take it back").click();
  await expect(coach(page)).toContainText("Your move");
  await page.getByLabel("Type a move").fill("Ke5");
  await button(page, "Propose").click();
  await expect(page.getByRole("alert")).toBeVisible();
  await page.getByLabel("Type a move").fill("Nf3");
  await page.keyboard.press("Enter");
  await expect(coach(page)).toContainText("You want Nf3");
  await page.keyboard.press("Enter");
  await waitForTurn(page, "w", 6);
  await expect(page.getByTestId("feedback")).toContainText("You played Nf3");
});

test("a blunder is challenged twice, and then stands", async ({ page }) => {
  await seed(page, QUEEN_TRAP, { playerColor: "white", opponent: "engine" });
  const challenge = page.getByTestId("challenge");
  await propose(page, "h5", "e5");
  await button(page, "Play it").click();
  await expect(challenge).toContainText("what could their knight take?", {
    timeout: 15_000,
  });
  await expect(
    page.getByText("Evaluation hidden until you move"),
  ).toBeVisible();

  await propose(page, "h5", "e5");
  await button(page, "Play it").click();
  await expect(challenge).toContainText(
    "Their knight on c6 can take your queen on e5.",
    { timeout: 15_000 },
  );
  expect(await plies(page)).toBe(4);

  await propose(page, "h5", "e5");
  await button(page, "Play it").click();
  await expect(page.getByTestId("feedback")).toContainText("Nxe5", {
    timeout: 15_000,
  });
  await waitForTurn(page, "w", 6);
});

test("a challenged move can be played anyway, or swapped", async ({ page }) => {
  await seed(page, QUEEN_TRAP, { playerColor: "white", opponent: "engine" });
  expect(await play(page, "h5", "e5")).toBe(true);
  await expect(page.getByTestId("feedback")).toContainText("Nxe5");
  await waitForTurn(page, "w", 6);

  await seed(page, QUEEN_TRAP, { playerColor: "white", opponent: "engine" });
  await propose(page, "h5", "e5");
  await button(page, "Play it").click();
  await expect(page.getByTestId("challenge")).toBeVisible({ timeout: 15_000 });
  // A reload in the middle of a challenge comes back to the same turn.
  await page.reload();
  await expect(coach(page)).toContainText("Your move");
  await propose(page, "h5", "e5");
  await button(page, "Play it").click();
  await expect(page.getByTestId("challenge")).toBeVisible({ timeout: 15_000 });
  await play(page, "f1", "c4");
  await expect(page.getByTestId("feedback")).toContainText("Good second look");
});

test("Black is coached too", async ({ page }) => {
  // 1.e4 e5 2.Nf3, where 2...Qh4 loses the queen.
  await seed(page, ["e4", "e5", "Nf3"], {
    playerColor: "black",
    boardOrientation: "black",
    opponent: "engine",
  });
  await propose(page, "d8", "h4");
  await button(page, "Play it").click();
  await expect(page.getByTestId("challenge")).toContainText("knight", {
    timeout: 15_000,
  });
  await play(page, "b8", "c6");
  await waitForTurn(page, "b", 5);
});

test("a pawn can promote to any piece", async ({ page }) => {
  await seed(page, ["a4", "b5", "axb5", "a6", "bxa6", "Nc6", "a7", "Nb8"], {
    playerColor: "white",
    opponent: "engine",
  });
  await play(page, "a7", "b8", "Rook");
  const game = await waitForTurn(page, "w", 10);
  expect(game.history()[8]).toBe("axb8=R");
});

for (const [option, color] of [
  ["Stockfish", "White"],
  ["Classic", "Black"],
]) {
  test(`@slow a whole game as ${color} against ${option}`, async ({ page }) => {
    test.setTimeout(400_000);
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto("/");
    await choose(page, "Difficulty", "Easy");
    if (option !== "Stockfish") await choose(page, "Opponent", option);
    if (color === "Black") await choose(page, "Play as", "Black");
    const side = color[0].toLowerCase();
    let game = await waitForTurn(page, side, 0);
    while (!game.isGameOver()) {
      const move = getBestMove(game.fen(), "medium");
      const { from, to, promotion } = new Chess(game.fen()).move(move);
      await play(page, from, to, promotion && "Queen");
      game = await waitForTurn(page, side, game.history().length + 1);
    }
    await expect(page.getByRole("dialog")).toBeVisible({ timeout: 240_000 });
    expect(errors).toEqual([]);
  });
}
