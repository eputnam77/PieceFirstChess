# CLAUDE.md

Guidance for Claude Code when working in this repository.

## Direction: read this first

**PieceFirst is a full-game chess coach and nothing else.** The learner plays a full game; before
each move the coach asks one to three questions, challenges serious mistakes before they are
played, and gives feedback at once, in text and speech.

- `.dev/PRD.md`: what it should do.
- `docs/IMPLEMENTATION-PLAN.md`: the plan of record, with a status table. **Check it before starting work.**

**The coach is not built yet.** Phase 1 removed the old puzzles, drills, curriculum and chat, so
today the app is a plain game against an engine with a post-game report. Do not bring the old
features back.

Rules for new work:

- Built-in coaching must work with no API key. Stockfish and the board detectors decide what is true.
- The coach marks an answer wrong only when it can prove it.
- A proposed move never touches the live game, and nothing about the evaluation shows before the
  move is played.
- Anything removed is in the `pre-coach-pivot` git tag, for example
  `git show pre-coach-pivot:src/hooks/use-commit-gate.js`.

## Commands

```bash
npm run dev               # dev server (localhost:5173)
npm run build             # production build (base path /chess/)
npm run lint              # eslint; lint:fix to apply fixes
npm run test:run          # vitest once; npm test to watch
npx vitest run path/to/file.test.js
npm run test:e2e          # plays real games in a browser; starts the dev server if needed
npx playwright test --grep-invert @slow   # skip the two full-length games (over a minute)
```

Unit tests sit beside the source and run in `happy-dom`. ESLint ignores `*.test.{js,jsx}`. CI runs
lint, unit tests and the build, not the browser tests: run those before calling a phase done.

## Architecture

React 19 + Vite, no backend. Everything runs in the browser.

**`src/App.jsx` owns the game.** The live `chess.js` instance is in `gameReference`; `fen` and
`moveHistory` mirror it for rendering. `playMove` is the only function that changes it.

- The opponent's reply is an effect: it runs whenever the opponent is to move, which covers a move
  by the learner, choosing Black, and restoring a game mid-turn.
- `startGame` handles every new or loaded game. It restarts the engine and bumps `gameId`, which
  long-running work compares against so a stale result is never applied to a new game.

**Two engines** can play the opponent, chosen by `opponent`:

- `"engine"`: `src/lib/stockfish.js`, Stockfish 18 WASM in a Web Worker. Also does all analysis.
- `"ai"`: `src/lib/engine.js`, a small minimax engine. The name is historical; it is not an LLM.

**Judging moves**

- `src/pf/verdict.js`: the only place that turns engine numbers into judgements: thresholds,
  `verdictFor`, `candidateSpread`, `practicalLoss`, and every search budget.
- `src/lib/analyzer.js`: runs the post-game report using those thresholds.

**Coaching parts, tested but not wired to any screen yet.** Phases 2 and 3 use them:

- `src/pf/proposal.js`: parses and prices a move the learner has proposed but not played.
- `src/pf/candidates.js`, `src/pf/readout.js`: board detectors for each PF7 step.
- `src/lib/pf-error-log.js`: `looseMaterial`, and which PF step would have caught a mistake.
- `src/lib/intelligence.js`: only its fork, pin and skewer detectors are worth keeping. Uses `openings.js`.
- `src/lib/ai.js`, `src/lib/google-ai.js`: OpenAI and Gemini clients for Phase 6. The settings
  dialog already stores their keys.

**Storage:** `src/lib/db.js` keeps saved games and one autosave in the `chess-games-db` IndexedDB.
`src/store/use-game-store.js` is only the saved-games list. Older versions also created
`chess-srs-db` and `chess-progress-db`; nothing reads them, and they are left alone on purpose.

## Gotchas

- **The engine has one request slot.** A second `analyze()` or `getMove()` aborts the first, which
  then rejects or, at worst, never settles. Never run two searches at once. In `App.jsx` the
  evaluation bar searches only on the learner's turn, and the report only after the game.
- **Every search needs a named budget:** `engine.analyze(fen, ...analyzeArguments("<useCase>"))`.
  A depth search has no time limit of its own and can take tens of seconds. ESLint rejects bare
  numbers, and `verdict.test.js` checks that every named budget exists.
- **Engine scores are from the side to move.** Use `toEvalScore` for White's view.
- **Never rebuild a live game from its FEN.** That forgets earlier positions, so draws by
  repetition are missed. Replay the PGN.
- **`chess.js` keeps accepting moves after a draw.** Check `isGameOver()` first.
- **`chess.js` will load an illegal position** where the side that just moved is in check.
  Stockfish answers those with `bestmove (none)` and a meaningless 0.00.
- **StrictMode mounts effects twice.** Reset cancellation flags in the effect's setup, not only in
  its cleanup.
- **`react-chessboard` v5 passes `onPieceDrop` one object**, not separate arguments.

## Conventions

- **New files go in `src/pf/`.**
- Path aliases are defined in four files that must agree: `vite.config.js`, `vitest.config.js`,
  `jsconfig.json` and `eslint.config.js`. Only `@`, `@hooks`, `@lib` and `@pf` are in use.
- Line endings are LF, pinned by `.gitattributes`.
- `eslint.config.js` relaxes complexity and naming rules for chess code on purpose. Do not refactor
  to satisfy stricter defaults.
- **Never merge `upstream/main`.** This began as a fork of Chess King and has diverged. See `MERGE-NOTES.md`.
- When a change touches 3+ files, use Plan Mode (`Shift+Tab`) before implementing.
- Pushing `main` deploys to GitHub Pages.

## Docs

- `docs/PF7/PieceFirst_7_Handbook.md`: the PF7 protocol, the source of the coach's questions.
  `src/pf/spec-conformance.test.js` checks the detectors against it.
- `docs/PF7/PieceFirst_7_Card.txt`: the one-page version.
- `docs/PF7/COVERAGE-EXPERIMENT.md`: a measurement of what the detectors miss. The script that
  produced it is in the tag.
