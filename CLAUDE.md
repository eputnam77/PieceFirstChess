# CLAUDE.md

Guidance for Claude Code when working in this repository.

## Direction: read this first

**PieceFirst is a full-game chess coach and nothing else.** The learner plays a full game; before
each move the coach asks one to three questions, challenges serious mistakes before they are
played, and gives feedback at once, in text and speech.

- `.dev/PRD.md`: what it should do.
- `docs/IMPLEMENTATION-PLAN.md`: the plan of record, with a status table. **Check it before starting work.**

**Built so far (Phase 2):** the learner proposes a move, the coach challenges serious mistakes, the
move is played, and feedback follows. The coach does not ask questions before the move yet (Phase
3), speak (Phase 4) or remember anything between games (Phase 5). Do not bring back the old puzzles,
drills, curriculum or chat.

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

**`src/pf/use-coached-game.js` owns the game** and is the only caller of the engine. The live
`chess.js` instance is in `gameReference`; `fen` and `moveHistory` mirror it for rendering.
`playMove` is the only function that changes it. `src/App.jsx` is layout, review and dialogs.

**`src/pf/turn-machine.js` decides what happens in a turn.** It is a pure reducer:

```
waiting -> choosing -> proposed -> checking -> playing -> waiting
              ^                       |
              +---- challenged <------+
```

- The hook's effects do the work: read the position when the turn starts, check a proposal as soon
  as it is made, and call `playMove` only in the "playing" stage.
- `check` may be filled in before the learner confirms. **Never render it.** The screen may show
  only `proposal`, `challenge` and `feedback`.
- `attempts` holds every confirmed move, first choice first. Phase 5 will save it.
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
- `src/pf/challenge.js`: whether to challenge, and all the coach's wording.
- `src/pf/proposal.js`: parses typed moves, compares a move with the engine's, and lists the reasons.
- `src/lib/pf-error-log.js`: which PF step would have caught a mistake, and `looseMaterial`.
- `src/lib/analyzer.js`: runs the post-game report using the same thresholds.

**Tested but not wired to any screen yet:**

- `src/pf/candidates.js`, `src/pf/readout.js`, `src/pf/tactics.js`: board detectors, for Phase 3.
- `src/lib/ai.js`, `src/lib/google-ai.js`: OpenAI and Gemini clients for Phase 6. The settings
  dialog already stores their keys.
- `src/lib/openings.js`: opening names. Nothing uses it.

**Storage:** `src/lib/db.js` keeps saved games and one autosave in the `chess-games-db` IndexedDB.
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
  and `toWhiteView` in the hook converts those for the evaluation bar.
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
