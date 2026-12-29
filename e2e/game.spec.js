import { expect, test } from "@playwright/test";
import { Chess } from "chess.js";

import { getBestMove } from "../src/lib/engine.js";

/** The game as the app has saved it, which is also proof that saving works. */
const readAutosave = (page) =>
  page.evaluate(async () => {
    // Opening it before the app has made it would leave it empty for good.
    const databases = await indexedDB.databases();
    if (!databases.some(({ name }) => name === "chess-games-db")) return null;
    return new Promise((resolve) => {
      const open = indexedDB.open("chess-games-db");
      open.onsuccess = () => {
        const database = open.result;
        const [store] = database.objectStoreNames;
        const request = database.transaction(store).objectStore(store).getAll();
        request.onsuccess = () => {
          database.close();
          resolve(request.result.find((row) => row.isAutosave) ?? null);
        };
      };
    });
  });

// Keeps the tests from talking, and records what would have been said.
test.beforeEach(({ page }) =>
  page.addInitScript(() => {
    globalThis.spoken = [];
    globalThis.SpeechSynthesisUtterance = class {
      constructor(text) {
        this.text = text;
      }
    };
    Object.defineProperty(globalThis, "speechSynthesis", {
      value: {
        getVoices: () => [{ lang: "en-US", localService: true, default: true }],
        speak: (line) => {
          globalThis.spoken.push(line.text);
          setTimeout(() => line.onend());
        },
        cancel: () => {},
        addEventListener: () => {},
        removeEventListener: () => {},
      },
    });
  }),
);
const spoken = (page) => page.evaluate(() => globalThis.spoken);

const button = (page, name) => page.getByRole("button", { name, exact: true });
const coach = (page) => page.getByRole("region", { name: "Coach" });

/** Skip questions until something else is on screen. */
const skipQuestions = async (page) => {
  const skip = button(page, "Skip");
  const next = page
    .getByText(/^Your move|^You want .* Why\?|^Promote to|game is over/)
    .or(page.getByTestId("challenge"))
    .first();
  for (;;) {
    await expect(skip.or(next).first()).toBeVisible({ timeout: 15_000 });
    if (!(await skip.isVisible())) return;
    // It may be replaced by the next question between the check and the click.
    await skip.click({ timeout: 1_000 }).catch(() => {});
  }
};

/** Put a move on the table without playing it. */
const propose = async (page, from, to, promoteTo) => {
  await skipQuestions(page);
  await page.locator(`[data-square="${from}"]`).click();
  await page.locator(`[data-square="${to}"]`).click();
  if (promoteTo) await button(page, promoteTo).click();
  await skipQuestions(page);
};

/** Propose, confirm, and insist if the coach objects. Returns whether it did. */
const play = async (page, from, to, promoteTo) => {
  await propose(page, from, to, promoteTo);
  await button(page, "Play it").click();
  const insist = button(page, "Play it anyway");
  const settled = page
    .getByText(
      /Waiting for their move|The game is over|Your move|Reading the position/,
    )
    .or(page.getByTestId("question"))
    .first();
  await expect(insist.or(settled).first()).toBeVisible({ timeout: 15_000 });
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

test.describe("on a phone", () => {
  test.use({
    viewport: { width: 402, height: 700 },
    hasTouch: true,
    isMobile: true,
  });

  const box = (locator) => locator.boundingBox();
  const scrollTop = (page) => page.evaluate(() => globalThis.scrollY);

  test("the best moves fit, and leave the board where it was", async ({
    page,
  }) => {
    await page.goto("/");
    // A long first question can push the button off the screen, and Playwright
    // scrolls to what it clicks. Do that first, so any movement is the app's.
    await button(page, "Show best moves").scrollIntoViewIfNeeded();
    const scrolled = await scrollTop(page);
    const before = await box(page.getByTestId("board"));
    await askForBest(page);
    expect(await box(page.getByTestId("board"))).toEqual(before);
    const list = await box(page.getByTestId("best-moves"));
    expect(list.x + list.width).toBeLessThanOrEqual(402);
    expect(await scrollTop(page)).toBe(scrolled);
    await expect(listed(page).first()).toBeInViewport();
  });

  test("the board fills the screen, with the coach under it", async ({
    page,
  }) => {
    await page.goto("/");
    const prompt = page
      .getByTestId("question")
      .or(page.getByText(/^Your move/))
      .first();
    await expect(prompt).toBeInViewport({ timeout: 15_000 });

    const board = await box(page.getByTestId("board"));
    expect(board.width).toBeGreaterThan(330);
    expect(board.x).toBeGreaterThanOrEqual(0);
    expect(board.x + board.width).toBeLessThanOrEqual(402);
    const panel = await box(coach(page));
    expect(panel.y).toBeGreaterThanOrEqual(board.y + board.height);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(402);
  });

  test("a move can be tapped, and the page stays on the board", async ({
    page,
  }) => {
    await page.goto("/");
    await skipQuestions(page);
    await page.locator('[data-square="e2"]').tap();
    await page.locator('[data-square="e4"]').tap();
    await skipQuestions(page);
    // The keyboard would cover the board.
    await expect(page.getByLabel("Your reason")).not.toBeFocused();
    await button(page, "Play it").tap();
    await waitForTurn(page, "w", 2);
    // Time for a smooth scroll to the move list to show itself.
    await page.waitForTimeout(700);
    await expect(page.getByTestId("board")).toBeInViewport({ ratio: 0.8 });
    expect(await scrollTop(page)).toBeLessThan(150);

    // Looking back doesn't need the move list.
    await page.getByRole("button", { name: "e4", exact: true }).tap();
    await button(page, "Earlier").tap();
    await expect(
      page.locator('[data-square="e2"] [data-piece="wP"]'),
    ).toBeVisible();
    await button(page, "Back to the game").tap();
    await expect(button(page, "Earlier")).toBeHidden();
  });
});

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

test("the top bar shows who is playing, how strong, and what was captured", async ({
  page,
}) => {
  // An older save, from when strength was easy, medium or hard.
  await seed(page, ["e4", "d5", "exd5", "Qxd5", "Nc3", "Qd8"], {
    playerColor: "white",
    opponent: "engine",
    difficulty: "easy",
  });
  const you = page.getByRole("group", { name: "You, White" });
  const them = page.getByRole("group", { name: "Opponent, Black" });
  await expect(you.getByRole("img")).toHaveAccessibleName("Captured: pawn");
  await expect(them.getByRole("img")).toHaveAccessibleName("Captured: pawn");
  await expect(page.getByLabel("Strength")).toHaveValue("1700");

  await page.getByLabel("Strength").selectOption("~700");
  await expect
    .poll(async () => (await readAutosave(page)).difficulty)
    .toBe(700);
  await page.reload();
  await expect(page.getByLabel("Strength")).toHaveValue("700");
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
  await page.getByLabel("Strength").selectOption("Max");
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

test("checkmate ends the game and opens the debrief", async ({ page }) => {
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
  // The bar never shows a score for a move that hasn't been played.
  await expect(page.getByTestId("win-bar")).toContainText("Shown after");
  expect(await plies(page)).toBe(4);

  await button(page, "Take it back").click();
  await expect(coach(page)).toContainText("Your move");
  await page.getByLabel("Type a move").fill("Ke5");
  await button(page, "Propose").click();
  await expect(page.getByRole("alert")).toBeVisible();
  await page.getByLabel("Type a move").fill("Nf3");
  await page.keyboard.press("Enter");
  await skipQuestions(page);
  await expect(coach(page)).toContainText("You want Nf3");
  await page.keyboard.press("Enter");
  await waitForTurn(page, "w", 6);
  await expect(page.getByTestId("feedback")).toContainText("You played Nf3");
  // It stays while the learner thinks about the next move.
  await expect(page.getByTestId("win-bar")).toContainText(/Black \d+%/);
});

test("a blunder is challenged twice, and then stands", async ({ page }) => {
  await seed(page, QUEEN_TRAP, { playerColor: "white", opponent: "engine" });
  const challenge = page.getByTestId("challenge");
  await propose(page, "h5", "e5");
  await button(page, "Play it").click();
  await expect(challenge).toContainText("what could their knight take?", {
    timeout: 15_000,
  });
  // The bar never shows a score for a move that hasn't been played.
  await expect(page.getByTestId("win-bar")).toContainText("Shown after");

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

/** Make every "random" choice the same, so the questions are known. */
const fixRandom = (page, value) =>
  page.addInitScript((fixed) => {
    Math.random = () => fixed;
  }, value);
const square = (page, name) => page.locator(`[data-square="${name}"]`);

test("questions about pieces are answered by clicking them", async ({
  page,
}) => {
  // Zero always takes the first choice: PF1 then PF2.
  await fixRandom(page, 0);
  // 1.e4 e5 2.Bc4 d5 attacks the bishop, and the e4 pawn.
  await seed(page, ["e4", "e5", "Bc4", "d5"], { playerColor: "white" });
  const question = page.getByTestId("question");
  await expect(question).toContainText("They played d5");
  await square(page, "c4").click();
  await button(page, "That's all").click();
  await expect(page.getByTestId("response")).toContainText("your pawn on e4");

  await expect(question).toContainText("Which of your pieces are in danger?");
  await page.getByLabel("Type an answer").fill("my knight");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("alert")).toContainText("more than one knight");
  await page.getByLabel("Type an answer").fill("my bishop on c4");
  await page.keyboard.press("Enter");
  await expect(question).toContainText("c4");
  // An answer is never mistaken for a move.
  expect(await plies(page)).toBe(4);
  await square(page, "e4").click();
  await button(page, "That's all").click();
  await expect(page.getByTestId("response")).toContainText("Right");
});

test("a stuck learner is shown pieces, not moves", async ({ page }) => {
  // Zero always takes the first choice, so the turn opens with a question.
  await fixRandom(page, 0);
  await page.goto("/");
  await expect(page.getByTestId("question")).toBeVisible();
  await button(page, "Give me a clue").click();
  await expect(page.getByTestId("question")).toHaveCount(0);
  const starters = page.getByTestId("starters");
  await expect(starters.getByRole("listitem")).toHaveCount(3);
  await expect(button(page, "Give me a clue")).toHaveCount(0);
  await button(page, "Hide these pieces").click();
  await expect(starters).toHaveCount(0);
  await button(page, "Give me a clue").click();
  await expect(starters.getByRole("listitem")).toHaveCount(3);
  // The help goes away once a move is on the table, and nothing was played.
  await square(page, "e2").click();
  await square(page, "e4").click();
  await expect(starters).toHaveCount(0);
  await expect(page.getByText("No moves yet")).toBeVisible();
});

const listed = (page) => page.getByTestId("best-moves").getByRole("listitem");

/** Ask for the best moves, and return the first as squares and a name. */
const askForBest = async (page) => {
  await button(page, "Show best moves").click();
  await expect(listed(page).first()).toBeVisible({ timeout: 15_000 });
  const text = await listed(page).first().textContent();
  const [san] = text.split(" (");
  const game = new Chess();
  const saved = await readAutosave(page);
  if (saved?.pgn) game.loadPgn(saved.pgn);
  return game.move(san);
};

/** The turns saved for the review. */
const savedTurns = (page) =>
  page.evaluate(
    () =>
      new Promise((resolve) => {
        const open = indexedDB.open("piecefirst-training");
        open.onsuccess = () => {
          const database = open.result;
          const [store] = database.objectStoreNames;
          const all = database.transaction(store).objectStore(store).getAll();
          all.onsuccess = () => {
            database.close();
            resolve(all.result);
          };
        };
      }),
  );

test("the best moves are shown only when asked for, and never challenged", async ({
  page,
}) => {
  await fixRandom(page, 0);
  await page.goto("/");
  await expect(page.getByTestId("question")).toBeVisible();
  await expect(listed(page)).toHaveCount(0);

  // Asking skips the questions left, and says why the moves are good.
  const move = await askForBest(page);
  await expect(page.getByTestId("question")).toHaveCount(0);
  await expect(listed(page).first()).toContainText("(best): it ");
  expect(await listed(page).count()).toBeLessThanOrEqual(3);
  await button(page, "Hide the best moves").click();
  await expect(listed(page)).toHaveCount(0);
  await button(page, "Show best moves").click();
  await expect(listed(page).first()).toBeVisible();
  await expect(page.getByText("No moves yet")).toBeVisible();

  // The learner still makes the move, and it is graded as it was labeled.
  await page.locator(`[data-square="${move.from}"]`).click();
  await page.locator(`[data-square="${move.to}"]`).click();
  await expect(listed(page)).toHaveCount(0);
  await button(page, "Play it").click();
  await expect(
    page.getByTestId("feedback").getByText("Best", { exact: true }),
  ).toBeVisible({
    timeout: 15_000,
  });
  await expect(page.getByTestId("challenge")).toHaveCount(0);
  await expect
    .poll(async () => (await savedTurns(page)).at(-1))
    .toMatchObject({ askedBest: true, final: { isShown: true } });
});

test("a game can be followed by ear, or muted", async ({ page }) => {
  await page.goto("/");
  await play(page, "e2", "e4");
  await skipQuestions(page);
  await expect.poll(() => spoken(page)).toContain("You want E4.");
  await expect
    .poll(async () => (await spoken(page)).join(" "))
    .toMatch(/They played (?:knight to )?[A-H][1-8]\./);

  await button(page, "Coach's voice").click();
  const before = (await spoken(page)).length;
  await play(page, "g1", "f3");
  await skipQuestions(page);
  expect(await spoken(page)).toHaveLength(before);
  // The choice is remembered.
  await page.reload();
  await expect(button(page, "Coach's voice")).toHaveAttribute(
    "aria-pressed",
    "false",
  );
});

test("on github.io the coach is silent until asked to speak", async ({
  page,
  baseURL,
}) => {
  // The dev server answers for the public site; nothing leaves this computer.
  await page.route("https://example.github.io/**", async (route) => {
    const { pathname, search } = new URL(route.request().url());
    const response = await route.fetch({ url: baseURL + pathname + search });
    await route.fulfill({ response });
  });
  const voice = button(page, "Coach's voice");
  await page.goto("https://example.github.io/");
  await expect(voice).toHaveAttribute("aria-pressed", "false");
  await propose(page, "e2", "e4");
  expect(await spoken(page)).toHaveLength(0);

  // Turning it on works, and is remembered.
  await voice.click();
  await expect.poll(() => spoken(page)).not.toHaveLength(0);
  await page.reload();
  await expect(voice).toHaveAttribute("aria-pressed", "true");
});

test("naming one move is enough to go ahead with it", async ({ page }) => {
  await seed(page, ["e4", "e5", "Nf3", "Nc6", "Bc4", "Bc5", "d3", "d6"], {
    playerColor: "white",
    opponent: "engine",
  });
  // Restart with other luck until the coach asks for candidates.
  const list = page.getByText("moves are you considering?");
  for (let luck = 0.5; luck < 1 && !(await list.isVisible()); luck += 0.04) {
    await fixRandom(page, luck);
    await page.reload();
    await expect(
      page
        .getByTestId("question")
        .or(page.getByText(/^Your move/))
        .first(),
    ).toBeVisible();
  }
  await expect(list).toBeVisible();
  // Making the move twice, as anyone would when nothing seems to happen.
  for (let time = 0; time < 2; time += 1) {
    await square(page, "c4").click();
    await square(page, "b3").click();
  }
  await expect(button(page, "Remove Bb3")).toBeVisible();
  await button(page, "Go with Bb3").click();
  await skipQuestions(page);
  await expect(coach(page)).toContainText("You want Bb3. Why?");
});

test("a mistake is reviewed, and becomes the next game's focus", async ({
  page,
}) => {
  // 1.f3 e5 2.g4 allows mate, which Stockfish on Hard will find.
  await seed(page, ["f3", "e5"], {
    playerColor: "white",
    opponent: "engine",
    difficulty: "hard",
  });
  await play(page, "g2", "g4");
  const debrief = page.getByRole("dialog");
  await expect(debrief).toContainText("They won by checkmate");
  await expect(debrief).toContainText("Big mistake.");
  // The graph keeps the mistake after the review is closed.
  await expect(
    page.getByTestId("win-graph").locator("[data-mistake]"),
  ).toHaveCount(1);
  // The game is decided, so there is no chance left to show.
  await expect(page.getByTestId("win-bar")).toHaveCount(0);
  const focus = await page.getByTestId("next-focus").textContent();
  await debrief.getByRole("button", { name: "Show me" }).first().click();
  await expect(debrief).toHaveCount(0);
  await expect(square(page, "g2").locator("svg")).toBeVisible();

  await button(page, "New Game").click();
  await expect(page.getByTestId("focus")).toContainText(focus);
  await expect.poll(() => plies(page)).toBe(0);
  await page.reload();
  await expect(page.getByTestId("focus")).toContainText(focus);

  await page.getByRole("button", { name: /settings/i }).click();
  await button(page, "Delete training history").click();
  await button(page, "Yes, delete all of it").click();
  await button(page, "Cancel").click();
  await expect(page.getByTestId("focus")).toHaveCount(0);
});

test("their reply is asked about, and judged only after the move", async ({
  page,
}) => {
  // Just under one always takes the last choice: PF7.
  await fixRandom(page, 0.999);
  await seed(page, QUEEN_TRAP, { playerColor: "white", opponent: "engine" });
  await skipQuestions(page);
  await square(page, "h5").click();
  await square(page, "e5").click();
  const question = page.getByTestId("question");
  await expect(question).toContainText("You want Qxe5+");
  await expect(page.getByText("If you play Qxe5+")).toBeVisible();
  // Answer in plain words. Nothing on screen says whether it is right.
  await page
    .getByLabel("Type an answer")
    .fill("They likely might take my queen!");
  await page.keyboard.press("Enter");
  await expect(coach(page)).toContainText("You expect: “They likely");
  await expect(coach(page)).toContainText("Why?");
  await expect(page.getByTestId("response")).toHaveCount(0);
  expect(await plies(page)).toBe(4);
  await page.getByLabel("Your reason").fill("wins a pawn");
  await page.keyboard.press("Enter");
  await button(page, "Play it anyway").click({ timeout: 15_000 });
  await expect(page.getByTestId("feedback")).toContainText("wins a pawn");
  await expect(page.getByTestId("feedback")).toContainText(
    "You saw Nxe5 coming.",
  );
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
    await page.getByLabel("Opponent", { exact: true }).selectOption(option);
    await page.getByLabel("Strength").selectOption({ index: 0 });
    if (color === "Black") await choose(page, "Play as", "Black");
    const side = color[0].toLowerCase();
    let game = await waitForTurn(page, side, 0);
    while (!game.isGameOver()) {
      const move = getBestMove(game.fen(), 2);
      const { from, to, promotion } = new Chess(game.fen()).move(move);
      await play(page, from, to, promotion && "Queen");
      game = await waitForTurn(page, side, game.history().length + 1);
    }
    await expect(page.getByRole("dialog")).toBeVisible({ timeout: 240_000 });
    expect(errors).toEqual([]);
  });
}
