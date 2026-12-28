# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Direction: read this first

**PieceFirst is becoming a full-game coach and nothing else.** The learner plays a full game; before
each move the coach asks one to three questions, challenges serious mistakes before they are played,
and gives feedback at once, in text and speech.

- `.dev/PRD.md`: what it should do.
- `docs/IMPLEMENTATION-PLAN.md`: the plan of record, with a status table. **Check it before starting work.**

**Everything below describes the code as it is today**, most of which Phase 1 deletes. Do not extend,
fix or polish puzzles, drills, trainers, the curriculum, spaced repetition or the EPUB. Each phase
updates this file along with the code.

Rules for new work:

- Built-in coaching must work with no API key. Stockfish and the board detectors decide what is true.
- The coach marks an answer wrong only when it can prove it.
- A proposed move never touches the live game, and nothing about the evaluation shows before the
  move is played.
- Code comments citing "PRD §74" to "§88" mean the retired PRD: `git show pre-coach-pivot:.dev/PRD.md`.
  The same tag holds every other removed file.

## Commands

```bash
npm run dev              # start dev server (localhost:5173)
npm run build             # production build (base path /chess/)
npm run lint               # eslint
npm run lint:fix
npm run format             # prettier on src/**/*.{js,jsx,json,css}
npm test                   # vitest (watch)
npx vitest run path/to/file.test.js   # run a single test file
npx vitest run -t "test name"          # run a single test by name
npm run test:coverage      # vitest run --coverage + combined % summary

npm run verify:drills      # gate: every drill position, structural, no engine
npm run verify:drills -- --strict   # also require a current engine certificate
npm run certify:drills     # the engine layer; writes src/pf/drill-certificates.json
npm run verify:endgames    # the original 94-position endgame gate
npm run generate:scan      # regenerate src/data/scan-drills.js
npm run generate:diagrams  # regenerate docs/PF7/diagrams/*.svg for the study guide
npm run build:epub         # build/ebook/PieceFirst-7.epub (needs pandoc on PATH)
npm run build:epub -- --skip-images   # reuse the rasters; iterate on text or CSS
npm run import:puzzles     # import from the CC0 Lichess database
npm run experiment:coverage  # measure PF7's candidate-coverage blind spot (engine, ~7 min)
```

`verify:drills` runs in CI on every push; `certify:drills` does not — it runs on
a developer machine and its output is committed. Scripts that need the `@/…`
aliases run under `node --import ./scripts/register-aliases.js`, which reads the
alias list out of `jsconfig.json` rather than keeping a fifth copy of it.

Tests are co-located with source (`foo.js` + `foo.test.js`), run via vitest with `happy-dom`. ESLint ignores `*.test.{js,jsx}` files entirely (see `eslint.config.js`), so relaxed style there doesn't need to match app code.

## Architecture

Frontend-only React 19 + Vite 6 app, no backend. Everything — chess engine, AI API calls, saved games — runs client-side; AI features call OpenAI/Gemini directly from the browser using a user-supplied API key stored in `localStorage` (`chess-coach-api-key`).

**State lives in `src/App.jsx`**, not in the Zustand store. `App.jsx` owns the live `Chess` game instance (`gameReference`, a `chess.js` object, mutated via `.move()`/`.undo()`), plus move history, board orientation, clock, live-mode/coach-mode toggles, and training-mode overlay state. It wires together large custom hooks (`useEngineCoach`, `useAiChat`, `useChessClock`, `useDarkMode`) and passes their handlers down as props — there is no context provider. `src/store/use-game-store.js` (Zustand) is only used for the saved-games list backed by IndexedDB (`src/lib/db.js`); it is not general app state.

**Two independent chess engines:**
- `src/lib/stockfish.js` — `StockfishEngine` class wrapping the real Stockfish 18 WASM worker (loaded from `public/stockfish-18-lite-single.js`, resolved via `withBaseUrl` since the build is served from `/chess/`). Singleton accessed via `getStockfishEngine()`/`destroyStockfishEngine()`. Used for both opponent play (`opponent: "engine"`) and analysis/coaching (multi-PV `analyze()`).
- `src/lib/engine.js` — a from-scratch minimax + alpha-beta engine with piece-square tables, used when `opponent: "custom"` (non-Stockfish difficulty levels).

Which one moves the opponent, and how deep it thinks, is controlled by `opponent`/`difficulty` state in `App.jsx`, not baked into either engine module.

**Two coaching backends**, selected by `coachMode` ("engine" vs "ai"):
- Engine coaching (`useEngineCoach` + `src/lib/analyzer.js`) — pure Stockfish evaluation, move classification (Excellent/Good/Inaccuracy/Mistake/Blunder), threat detection, post-game reports. Works offline, no API key needed.
- AI coaching (`useAiChat` + `src/lib/ai.js` for OpenAI, `src/lib/google-ai.js` for Gemini) — conversational LLM coach. `google-ai.js` additionally exposes function-calling tools (`set_board_position`, `make_move`, `flip_board`) the model can invoke to demonstrate on the board — routed back through `App.jsx`'s `handleAISetPosition`/`handleAIMakeMove`/`handleAIFlipBoard` callbacks. Both AI modules are instructed to explain rather than act by default; the model only touches the board when the user explicitly asks for a demonstration.

**Training modes** (`PuzzleMode`, `OpeningDrillMode`, `EndgameMode`, `BlunderReviewMode`) are self-contained overlays that take over the board via a shared "training board" protocol: they call `onBoardUpdate`/`onRegisterMoveHandler` props to push FEN/arrows/orientation into `App.jsx`'s `trainingBoard` state and intercept move input, rather than mutating `gameReference` directly. Static training content lives in `src/data/puzzles.js`, `src/data/endgames.js`, `src/lib/openings.js`, `src/lib/opening-tutorials.js`, `src/lib/puzzle-quizzes.js`.

**The PieceFirst curriculum** is a separate, self-contained system from the training modes above — reachable from the **Study** and **Curriculum** buttons in the control bar. 99 bounded items, spaced repetition, and a closed loop back from your own games:

- `src/data/curriculum.js` — the 99 items (id, tier, PF step, prereqs, mastery test). The single source of truth for *what* is learned.
- `src/data/curriculum-positions.js` — merges drill positions per item from six sources; the `type` field on each position selects a drill component. Every item has content, and `session.test.js` fails if one does not.
- `src/lib/srs.js` + `srs-db.js` — FSRS-6 scheduler and its own IndexedDB (`chess-srs-db`, v4: `cards`, `errors`, `events`, `bands`).
- `src/lib/session.js` — the queue builder: reviews, then items on your weakest PF step, then new material, fitted to a minute budget. Shows a rotating window of positions per item rather than all of them.
- `src/lib/pf-error-log.js` — tags each analyzed mistake with the PF step that would have caught it. `App.jsx` folds a finished game's report into the tally, and the tally reorders the queue.
- Drill components — twelve position `type`s over eight components, since several types share one: `study-mode.jsx` (`puzzle`, `line`), `endgame-drill.jsx`, `blunder-check-drill.jsx`, `protocol-drill.jsx` (`protocol`, `completion`), `tabiya-card.jsx`, `structure-drill.jsx`, `@pf/step-drill.jsx` (`stepdrill`, `cue`), `@pf/scan-drill.jsx` (`scan`, `sweep`). All take `position`/`onMiss`/`onHelp`/`onResolve` and are dispatched by `DRILL_COMPONENTS` in `study-mode.jsx`.
- `curriculum-dashboard.jsx` — all 99 items with per-item state, and the way to drill any single one.

**Generated and certified content.** Tactical and mating positions are imported from the CC0 Lichess database by `npm run import:puzzles` (theme tags plus board-level detectors in `scripts/puzzle-matchers.js`; `scripts/zstd-frames.js` exists because the archive is multi-frame zstd and Node's decompressor silently stops after the first frame). Tier 4/5 tabiya are SAN lines in `src/data/tabiya.js` replayed by `src/lib/tabiya.js` — no hand-written FENs. Endgame and play-out FENs are certified against Stockfish by `npm run verify:endgames`, which is a gate: no position ships without passing it.

**Persistence**: `src/lib/db.js` wraps IndexedDB (`idb`) for saved games and an autosave slot (debounced 500ms in `App.jsx`, restored on mount). Opening/puzzle progress is tracked separately via `src/lib/progress.js` and `src/lib/opening-stats.js`; curriculum progress lives in `srs-db.js` instead.

**One adjudicator.** `src/pf/verdict.js` is the only place that turns engine numbers into judgements — the quality thresholds, `verdictFor`, `gradeFromEngine` (no latency argument, deliberately), `practicalLoss`, `candidateSpread`, `isRealTactic`, and the analysis budgets. `analyzer.js` and `intelligence.js` used to hold identical copies of the threshold table; they now import it, so the same move in the same position cannot get one verdict in a drill and another in the game report. It is pure — no React, no worker, no IndexedDB — and `verdict.test.js` asserts the boundaries agree with `analyzer.js`'s migrated numbers.

**`src/pf/` — the PieceFirst layer.** Every new file lives here. What is in it:

- `verdict.js` — the adjudicator above, plus `ANALYSIS_BUDGETS`.
- `commit-gate.js` / `commit-gate-strip.jsx` / `use-commit-gate.js` / `commit-gate-settings.jsx` — **the Commit Gate**: Analyze and Best Move ask what you would play before showing the answer. Default **off** behind a `localStorage` flag for one instrumented pilot; the settings panel carries the flag *and* the four numbers (skip rate, completion rate, median seconds, questions per session) that decide whether it should become default-on. Predicting can never move a piece: a candidate is parsed against a frozen FEN snapshot and the module owns no board. Each query appends one row to `srs-db`'s v3 `events` store, skips included.
- `readout.js` — **the PF7 Readout**, eight one-clause lines answering the eight protocol steps. No LLM on the path: the engine supplies the MultiPV candidates for PF6 and every other line is a `chess.js` detector. "Nothing obvious" is a real answer. Ships beside Think Like a GM, not instead of it.
- `scan-drills.js` / `scan-drill.jsx` — **`scan` and `sweep`**: click a square, not a piece. `sweep` gives partial credit and a wrong click costs as much as a miss. Answer keys are *proved* from the board, never searched, which is what makes them free and reproducible; the corpus is generated at build time into `src/data/scan-drills.js`.
- `warmup.js` — the adaptive warm-up: 3–10 recognition reps on PF7 and PF2 at the head of a session, sized by the learner's own error tally, skippable in one click. Warm-up entries are never graded — they are the same item every day, and feeding them to FSRS would flatten that item's schedule.

## Gotchas worth knowing

- **`useRef` cancellation flags must reset on effect setup, not just cleanup.** StrictMode runs mount → cleanup → mount in development, so a flag only ever set to `true` stays `true` through the second mount. This silently discarded every engine reply in the play-out drills.
- **`analyze()` is never called with bare numbers.** There is one `_pending` slot, so overlapping requests can orphan a promise forever, and a depth search has no wall-clock bound — on the single-threaded lite WASM build, depth 12 in a middlegame can take tens of seconds. Every budget in the app lives in `ANALYSIS_BUDGETS` in `src/pf/verdict.js`, and every call site is `engine.analyze(fen, ...analyzeArguments("<useCase>"))`. A `no-restricted-syntax` rule in `eslint.config.js` rejects any `analyze()` call with fewer than five arguments, and `verdict.test.js` checks that every use case named in the source is a real budget. `depth` is the target and `movetimeMs` the ceiling — the wrapper sends both to UCI and the engine stops at whichever it reaches first.
- **`react-chessboard` v5 hands `onPieceDrop` a single object**, not positional `(from, to)` arguments.
- **`chess.js` will happily load an illegal position** where the side that just moved is left in check, and will generate moves for it. Stockfish will not: it answers `bestmove (none)` with a meaningless 0.00, which sails through a naive check as a passing result. Both `verify-endgames.js` and `scan-drills.js` guard for it explicitly, and one shipped corpus FEN (`e09`) is exactly this.
- **Eleven hand-curated puzzles in `src/data/puzzles.js` have illegal solution moves** and one tabiya line ends on the opponent's move. They are filtered out by `isPlayableLine` in `curriculum-positions.js`, which replays every solution before it can reach a board. `npm run verify:drills` reports them. Correcting an entry makes it start passing with no code change — do not add exceptions.

**Path aliases** (`@`, `@hooks`, `@lib`, `@pf`, `@context`, `@pages`, `@constants`, `@api`, `@query`, `@store`, `@public`, `@assets`) are defined in **four** places that must stay in sync: `vite.config.js`, `vitest.config.js`, `jsconfig.json`, and the `import/resolver` section of `eslint.config.js`. Most aliases beyond `@`, `@hooks`, `@lib`, `@pf` point at directories that don't exist yet (`@context`, `@pages`, `@api`, `@query`, `@store` under `src/services/...`) — they're reserved, not currently used.

**New files go in `src/pf/`.** The app began as a fork of Chess King (`upstream` remote), but the two have diverged: never run `git merge upstream/main`. Cherry-pick individual fixes instead; see `MERGE-NOTES.md`.

**Line endings are pinned to LF** by `.gitattributes`. Prettier (through `eslint-plugin-prettier`) enforces LF, so a CRLF checkout produces ~17,000 lint errors and makes `npm run lint` useless as a gate.

## Linting notes

`eslint.config.js` relaxes several rules specifically for this project's chess logic (higher complexity/depth/function-length limits, chess notation abbreviations like `fen`/`san`/`uci`/`pgn` allowed through `unicorn/prevent-abbreviations`). Don't fight these by refactoring for the sake of satisfying stricter defaults — they're intentional for this domain.

## Workflow

When a change touches 3+ files, use Plan Mode (`Shift+Tab`) before implementing.

## Docs

- `docs/PF7/PieceFirst_7_Handbook.md` is the human system, argued in prose. `docs/PF7/PieceFirst_7_Study_Guide.md` is the same system **shown**: 93 annotated board diagrams with one line of text each, in Salesforce house style. Its diagrams are generated by `npm run generate:diagrams` from `scripts/handbook-diagrams.js`, which addresses positions in `src/data` and `src/pf` rather than copying FENs — so a content fix propagates on the next run. `scripts/handbook-diagram.test.js` checks the board geometry and that every diagram the guide references is in the manifest and on disk. Diagram annotations use only moves the app already stores (a puzzle's `solution`, a blunder check's `refutation`, a step drill's `claim.moves`, a scan drill's proved `targets`); do not hand-author a move into a diagram.
- **The EPUB.** `npm run build:epub` merges both PF7 documents into one e-reader book at `build/ebook/PieceFirst-7.epub` (gitignored; pandoc 3.x must be on PATH, and Playwright's chromium does the rasterizing). `scripts/build-epub.js` rewrites the markdown for the book — heading labels, side-by-side image pairs unstacked, each board bound to its caption — `scripts/epub-cover.js` draws the cover, and `scripts/epub-style.css` is the reader stylesheet. Front matter lives in `docs/PF7/ebook-preface.md`. **Diagrams are re-rendered in `PRINT_KINDS`, not the screen palette**: the screen palette's play, bad and idea sit within 4 points of the same CIE lightness, so on e-ink they become one gray — the print palette separates them by lightness, gives each kind a stroke pattern, and adds a halo. `handbook-diagram.test.js` asserts that separation, so don't retune a print color without checking it.
- `docs/IMPLEMENTATION-PLAN.md` is the **plan of record**: order, scope and progress. `.dev/PRD.md` is the product definition: behavior and limits. Neither describes current code; the architecture above does.
- `.github/workflows/deploy.yml` deploys `main` to GitHub Pages at the `/chess/` base path on every push. Its `verify` job runs `npm run lint` and `npm run test:run` first and `build` depends on it, so a red test or a lint error blocks the deploy rather than following it.
