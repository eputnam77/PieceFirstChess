# Implementation plan

**This is the plan of record** for turning PieceFirst into a full-game coach.
[`.dev/PRD.md`](../.dev/PRD.md) says what it should do. This file says in what order, and how.

The previous 18-step plan is retired: `git show pre-coach-pivot:docs/IMPLEMENTATION-PLAN.md`.

## Status

| Phase | State |
|---|---|
| 0. Documents | Done 2026-12-28 |
| 1. Cut | Done 2026-12-28 |
| 2. Turn loop | **Next** |
| 3. Questions | Not started |
| 4. Voice | Not started |
| 5. Memory and debrief | Not started |
| 6. Optional AI and finish | Not started |

Work happens on the `coached-game` branch. Pushing `main` deploys the site, so nothing merges to
`main` before Phase 2 is done; until then the live site keeps the old app.

---

## Phase 1: Cut (done)

Removed every retired feature, its data, tooling, Study Guide and EPUB build, all recoverable from
the `pre-coach-pivot` tag. `App.jsx` was rewritten, from 1,231 lines to about 400.

**Different from the original plan**

- `chat-panel.jsx`, `use-engine-coach.js` and `use-ai-chat.js` were deleted now rather than
  trimmed now and deleted in Phase 2. Until Phase 2 there is no in-game coaching at all.
- `commit-gate.js` is now `proposal.js`, since the gate itself is gone.
- The two known bugs are fixed: mate scores show on the evaluation bar, for both colors, and undo
  is gone. A game restored on the opponent's turn now continues instead of stalling.
- `e2e/game.spec.js` was added early, and plays full games against both engines.

---

## Phase 2: The turn loop (first usable version)

| File | Job |
|---|---|
| `src/pf/turn-machine.js` | Pure reducer for the stages in PRD §3. No React, no engine |
| `src/pf/use-coached-game.js` | Owns the live `Chess` game and the engine; feeds the reducer |
| `src/pf/challenge.js` | Decides whether to challenge, and what each attempt says |
| `src/pf/coach-panel.jsx` | The coach's side of the screen |
| `src/App.jsx` | Rewritten as layout only |

- Reuse `parseCandidate`, `describePrediction` and `REASON_CHIPS` from `proposal.js`, `isError` from
  `verdict.js`, and `classifyFailureStep` from `pf-error-log.js`.
- The board's drop handler dispatches a proposal. Only the Play transition calls `game.move()`.
- Add a `turnRead` budget to `ANALYSIS_BUDGETS`. A proposal outside the returned lines needs a
  second search; the tag's `use-commit-gate.js` shows how.
- Skip the challenge when best and proposed evaluations are both decisive for the same side.
- Support choosing the promotion piece. Today it is always a queen.
- Move the fork, pin and skewer detectors out of `intelligence.js` for Phase 3, then delete it.
- Make `_abort()` in `stockfish.js` wait for the old search to finish. It waits a fixed 60ms, so a
  slow stop could hand the old answer to the next request.

**Done when:** a full game is playable as either color; every mistake or blunder that changes
the outcome is challenged once or twice; "Play it anyway" always works; nothing about the
evaluation shows before Play.

---

## Phase 3: Questions

| File | Job |
|---|---|
| `src/pf/questions.js` | For each step: is it relevant, what to ask, how to check an answer |
| `src/pf/question-picker.js` | Chooses one to three. Takes a random source, so tests are repeatable |
| `src/pf/answer-input.jsx` | Answer by square, move, or "none" |

- Marked right/wrong: PF1, PF2, PF3, PF6, PF7. Advice only: PF4, PF4.5, PF5.
- PF6 and PF7 accept any reply close to the engine's best, not only the top one.
- PF6 costs one search per candidate, so cap it at three and search while the learner types.

**Done when:** every turn asks one to three questions; each step has tests for a correct, a wrong
and a "none" answer; quiet positions sometimes get more than one.

**Then stop and play three full games.** Look at skip rate and time per turn, and tune the
question count before continuing.

---

## Phase 4: Voice

`src/pf/speech.js` wraps the browser's `speechSynthesis`; a pure `toSpeech()` turns coach text
and chess notation into words.

- Voices load late (`voiceschanged`), and browsers may block speech until a click. New Game is
  that click.
- Keep utterances to a sentence or two; long ones get cut off in some browsers.
- Cancel speech on answer, skip, new game and unmount.

**Done when:** a game can be followed by ear, and a muted or unsupported browser loses nothing.

---

## Phase 5: Memory and debrief

- `src/pf/training-db.js`: a new `piecefirst-training` database, one row per turn (PRD §7).
  Weak steps are computed from recent rows, not stored separately.
- Turn `game-report-dialog.jsx` into the debrief. Use the evaluations already recorded during
  play instead of re-analyzing the whole game.
- Settings: delete all training data.

**Done when:** a step the learner keeps missing is asked more often next game, shown by a test;
the debrief names three moments and one focus; the next game restates it.

---

## Phase 6: Optional AI and finish

- One "Ask the coach" box, using the clients in `ai.js` and `google-ai.js`.
- One function builds what the AI is sent. A test asserts that it holds no engine move or
  evaluation before Play.
- New screenshots, and final `README.md` and `CLAUDE.md`.

**Done when:** everything except that box works with no key and no network.

---

## Risks

| Risk | Response |
|---|---|
| **One engine slot.** `stockfish.js` holds one pending request, and a new one aborts the old | `use-coached-game.js` is the only caller during a game. Results are matched to their FEN and stale ones dropped |
| **Detectors are partial.** PF2 finds loose pieces but not mate threats; PF1 only sees new attacks | Word each question to ask exactly what is checked. "Which pieces are loose?" is provable; "Are you safe?" is not |
| **Engine noise.** Two short searches can disagree by a fraction of a pawn | Challenge only above 1.5 pawns, and use tolerances for PF6 and PF7 |
| **Too many questions.** A 40-move game could mean 80 or more | The three-game checkpoint after Phase 3 |
| **Challenges become a crutch** | Record the first proposal, and measure on that |

## Rules for every phase

- New files go in `src/pf/`.
- Every engine search uses a named budget from `ANALYSIS_BUDGETS`.
- `npm run lint`, `npm run test:run` and `npm run build` pass before a phase is called done, and
  a real game has been played in the browser.
- From Phase 2, a Playwright test plays a game covering: a proposal never changes the game, a
  challenge, "Play it anyway", no leaks before Play, Black, promotion, checkmate, and reload.
- Update `CLAUDE.md`, and the status table above, in the same change as the code.
