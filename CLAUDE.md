# CLAUDE.md

Guidance for Claude Code when working in this repository.

## Direction: read this first

**PieceFirst is a full-game chess coach and nothing else.** The learner plays a full game; before
each move the coach asks one to three questions, challenges serious mistakes before they are
played, and gives feedback at once, in text and speech.

- `.dev/PRD.md`: what it should do.
- `docs/IMPLEMENTATION-PLAN.md`: the plan of record, with a status table. **Check it before starting work.**

**Built so far (Phases 1 to 6):** the coach asks one to three questions, the learner proposes a move,
serious mistakes are challenged, the move is played, and feedback says why it was good or bad. All of it
can be read aloud. The coach remembers what is missed, asks about it more, and reviews each game. Not
built yet: optional AI (Phase 7). Do not bring back
the old puzzles, drills, curriculum or chat.

Rules for new work:

- Built-in coaching must work with no API key. Stockfish and the board detectors decide what is true.
- The coach marks an answer wrong only when it can prove it.
- A proposed move never touches the live game, and nothing about the evaluation shows before the
  move is played, unless the learner asks for the best moves.
- Anything removed is in the `pre-coach-pivot` git tag, for example
  `git show pre-coach-pivot:src/hooks/use-commit-gate.js`.

## Commands

```bash
npm run dev               # dev server (localhost:5173)
npm run build             # production build (base path /PieceFirstChess/)
npm run lint              # eslint; lint:fix to apply fixes
npm run test:run          # vitest once; npm test to watch
npx vitest run path/to/file.test.js
npm run test:e2e          # plays real games in a browser; starts the dev server if needed
npm run audit:coach       # plays games and checks what the coach says against full Stockfish (minutes)
node tools/levels.mjs 64 900:1100   # level against level, after changing src/pf/levels.js (minutes)
npx playwright test --grep-invert @slow   # skip the two full-length games (over a minute)
```

After changing a detector, a reason, a search or a budget, run `audit:coach` and compare the table with the
one in the plan. `--replay` checks the same positions again; `--samples 50` prints explanations to read,
which finds wrong lessons that the numbers miss. Add `--turns 700` before trusting a small percentage.

Unit tests sit beside the source and run in `happy-dom`. ESLint ignores `*.test.{js,jsx}`. CI runs
lint, unit tests and the build, not the browser tests: run those before calling a phase done.

## Architecture

React 19 + Vite, no backend. Everything runs in the browser.

**`src/pf/use-coached-game.js` owns the game** and is the only caller of the engine. The live
`chess.js` instance is in `gameReference`; `fen` and `moveHistory` mirror it for rendering.
`playMove` is the only function that changes it. `src/App.jsx` is layout, review and dialogs.

**Two layouts, split at Tailwind's `lg`.** Below it, one scrolling column: board, coach, move buttons,
move list, Learn. From `lg` up, the board and Learn on the left and the coach and moves in cards on the
right. The board is sized in CSS (`.board-width` in `src/index.css`). Never use `scrollIntoView` in a panel: on a phone it scrolls the whole page.

**`src/pf/turn-machine.js` decides what happens in a turn.** It is a pure reducer:

```
waiting -> reading -> asking -> choosing -> verifying -> proposed -> checking
   ^                               ^  (PF7, if planned)                 |
   |                               +-------- challenged <---------------+
   +---------------------------------------- playing <------------------+
```

- The hook's effects do the work: read the position and pick questions when the turn starts, search
  a candidate's replies while the learner answers, check a proposal as soon as it is made, and call `playMove` only in the "playing" stage.
- `check` may be filled in before the learner confirms. **Never render it.** That includes its `bestIdea` and
  `replyIdea`. The screen may show only the question, `response`, `proposal`, `challenge` and `feedback`, plus
  `bestMoves` once the learner has asked for them. PF7's answer is judged in
  the feedback for the same reason.
- A question's `fen` can differ from the game's: after a proposed move, or with the opponent to
  move. The board shows it, labeled as a "what if". It never reaches `gameReference`.
- `attempts` holds every confirmed move, first choice first. It is saved with `answers` as the turn ends.
- The opponent's reply is an effect too: it runs whenever the opponent is to move, which covers a
  move by the learner, choosing Black, and restoring a game mid-turn.
- `startGame` handles every new or loaded game. It restarts the engine and bumps `gameId`, which
  long-running work compares against so a stale result is never applied to a new game.

**Two engines** can play the opponent, chosen by `opponent`:

- `"engine"`: `src/lib/stockfish.js`, Stockfish 18 WASM in a Web Worker. Also does all analysis.
- `"ai"`: `src/lib/engine.js`, a small minimax engine. The name is historical; it is not an LLM.

**Judging moves**

- `src/pf/verdict.js`: the only place that turns engine numbers into judgements: thresholds,
  `verdictFor`, `candidateSpread`, `practicalLoss`, and every search budget.
- `src/pf/move-check.js`: prices one proposed move, from engine output it is given.
- `src/pf/challenge.js`: whether to challenge, and the wording of challenges and feedback.
- `src/pf/explain.js`: what a move does, in a phrase. Every phrase is a claim with a test it must
  pass; when none passes it says nothing.
- `src/pf/exchange.js`: plays out all the captures on a square, to tell what can really be won.
- `src/pf/tactics.js`: forks, pins and skewers as geometry. `explain.js` decides if they are real.
- `src/pf/questions.js`: builds each step's question and judges the answer. "Wrong" needs proof;
  PF4, PF4.5 and PF5 only give advice. PF4 and PF5 suggest only moves the engine calls sound.
- `src/pf/reasons.js`: the same, for quiet moves. Used only for the learner's own and better moves.
- `src/pf/best-moves.js`: "Show best moves". Two searches must agree before a move is shown, and a shown
  move must never be challenged.
- `src/pf/coach-reads.js`: every search the coach makes, given an `analyze` function. The app and the audit
  both use it, so change a search here, not in the hook.
- `src/pf/starters.js`: "Give me a clue". Three pieces to look at, with one fact each. Never say or
  hint which has the best move.
- `src/pf/plain-words.js`: matches a typed sentence to moves or pieces, or to nothing when
  unsure. For the learner's own moves it never says which ones fit, since that is the answer.
- `src/pf/question-picker.js`: which questions, and how many. Takes a random source.
- `src/pf/candidates.js`: the detectors behind PF4, PF4.5 and PF5.
- `src/pf/proposal.js`: parses typed moves, compares a move with the engine's, and lists the reasons.
- `src/lib/pf-error-log.js`: which PF step would have caught a mistake, and `looseMaterial`.

**Remembering**

- `src/pf/turn-record.js`: a finished turn as the row that is saved.
- `src/pf/training-db.js`, `src/pf/use-training.js`: the rows, in IndexedDB and in React.
- `src/pf/debrief.js`: question weights, the review and the focus, all computed from rows. Never store
  a result of it.

**Looks**

- The design matches PieceFirst Checkers, StoneFirst Go and TileFirst Mahjong: warm paper, white cards, a red
  accent, "Before you move" then "Coach". Those are GPL-3.0 and this is MIT, so never copy their CSS or code here.
- Light by default. The button in the top bar saves the choice as `chess-theme`; `index.html` reads it too.
- `src/pf/learn-panel.jsx` and `learn-content.js`: Learn, with the picture guide. The browser tests find the
  game's state by its text, so Learn must not say "Your move", "The game is over" or the like.

**Opponent's strength**

- `src/pf/levels.js` has the levels. Ratings are estimates, shown as "~900": from 1300 up on Stockfish's own scale
  (`UCI_Elo`, set against other engines), below that measured with `tools/levels.mjs`. Never give a level a number that wasn't measured.
- The engine is shared with the coach, so every search sets its own strength. `analyze` always turns the limit off.

**Coach's words**

- Short, plain American English, the same as in the sibling trainers: a grade (Best, Good, Not the best,
  Mistake, Big mistake), bullets that start with a verb ("Develops a knight."), then "Better: e5."
- `buildFeedback` returns those parts for the screen and `text`, one line for speech and the review.

**Speaking**

- `src/pf/coach-script.js`: which lines are said, and how moves are read. Only what is on screen.
- `src/pf/use-coach-voice.js`: says new lines, and stops when the learner moves on.
- `src/pf/speech.js`: the queue and both voices. `src/pf/natural-voice.worker.js` runs Kokoro.
- Keep the natural voice on `fp32`. The smaller `fp16` model is garbled on a graphics card.
- Any new script that drives the app in a browser must stub `speechSynthesis`, as
  `e2e/game.spec.js` does, or it will talk through the speakers.

**Tested but not wired to any screen yet:**

- `src/pf/readout.js`: one line per PF7 step, as text.
- `src/lib/ai.js`, `src/lib/google-ai.js`: OpenAI and Gemini clients for Phase 7. The settings
  dialog already stores their keys.
- `src/lib/openings.js`: opening names. Nothing uses it.

**Storage:** `piecefirst-training` holds the training history (above). `src/lib/db.js` keeps saved games and one autosave in the `chess-games-db` IndexedDB.
`src/store/use-game-store.js` is only the saved-games list. Older versions also created
`chess-srs-db` and `chess-progress-db`; nothing reads them, and they are left alone on purpose.

## Gotchas

- **The engine does one search at a time.** A new `analyze()` or `getMove()` cancels the running one,
  which rejects with "Aborted", then waits for the engine to stop. Nothing is lost silently, but two
  callers would keep cancelling each other, so keep all searches in `use-coached-game.js`.
- **Every search needs a named budget:** `engine.analyze(fen, ...analyzeArguments("<useCase>"))`.
  A depth search has no time limit of its own and can take tens of seconds. ESLint rejects bare
  numbers, and `verdict.test.js` checks that every named budget exists.
- **Engine scores are from the side to move.** `move-check.js` converts them to the mover's side,
  and `toWhiteView` in the hook converts those for the win bar (`win-bar.jsx`),
  which shows a chance (`winChance`), never centipawns, and only for the last move played.
- **Never rebuild a live game from its FEN.** That forgets earlier positions, so draws by
  repetition are missed. Replay the PGN.
- **`chess.js` keeps accepting moves after a draw.** Check `isGameOver()` first.
- **`chess.js` will load an illegal position** where the side that just moved is in check.
  Stockfish answers those with `bestmove (none)` and a meaningless 0.00.
- **StrictMode mounts effects twice.** Reset cancellation flags in the effect's setup, not only in
  its cleanup.
- **`react-chessboard` v5 passes `onPieceDrop` one object**, not separate arguments. A click on a
  piece fires both `onPieceClick` and `onSquareClick`, so use only `onSquareClick`.

## Conventions

- **New files go in `src/pf/`.**
- Path aliases are defined in four files that must agree: `vite.config.js`, `vitest.config.js`,
  `jsconfig.json` and `eslint.config.js`. Only `@`, `@hooks`, `@lib` and `@pf` are in use.
- Line endings are LF, pinned by `.gitattributes`.
- `eslint.config.js` relaxes complexity and naming rules for chess code on purpose. Do not refactor
  to satisfy stricter defaults.
- **Never merge `upstream/main`.** This began as a fork of Chess King and has diverged. See `MERGE-NOTES.md`.
- When a change touches 3+ files, use Plan Mode (`Shift+Tab`) before implementing.
- Pushing `main` deploys to GitHub Pages only when the repository variable `PUBLISH_PAGES` is `true`,
  and it is. **Pushing `main` publishes the site.**

## Docs

- `docs/PF7/PieceFirst_7_Handbook.md`: the PF7 protocol, the source of the coach's questions.
  `src/pf/spec-conformance.test.js` checks the detectors against it.
- `docs/PF7/PieceFirst_7_Card.txt`: the one-page version.
- `docs/PF7/COVERAGE-EXPERIMENT.md`: a measurement of what the detectors miss. The script that
  produced it is in the tag.
