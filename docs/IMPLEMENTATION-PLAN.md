# Implementation plan

**This is the plan of record** for turning PieceFirst into a full-game coach.
[`.dev/PRD.md`](../.dev/PRD.md) says what it should do. This file says in what order, and how.

The previous 18-step plan is retired: `git show pre-coach-pivot:docs/IMPLEMENTATION-PLAN.md`.

## Status

| Phase | State |
|---|---|
| 0. Documents | Done 2026-12-28 |
| 1. Cut | Done 2026-12-28 |
| 2. Turn loop | Done 2026-12-28 |
| 3. Questions | **Next** |
| 4. Voice | Not started |
| 5. Memory and debrief | Not started |
| 6. Optional AI and finish | Not started |

Work happens on the `coached-game` branch. Pushing `main` deploys the site. Phase 2 is the first
version fit to merge; until then the live site keeps the old app.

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

## Phase 2: The turn loop (done)

The first usable version. A move is proposed, checked, challenged if it is a serious mistake, then
played and explained. `CLAUDE.md` describes how the parts fit.

**Decisions made while building**

- A proposal needs one more tap: "Play it", or a reason, which plays it too. That is the pause in
  which Phase 3 asks the PF7 question. Only a confirmed move counts as the first choice.
- "Already decided" means both scores are beyond six pawns for the same side (`DECISIVE_CP`). Those
  moves are not challenged; the feedback still mentions the better move.
- The evaluation bar is hidden on the learner's turn, so during a game it is seen only briefly.
- The engine wrapper now waits for a cancelled search to finish. Before, a late answer could be
  taken as the answer to the next request, including after a timeout.
- The old fork detector could not see a fork by the side that had just moved. `tactics.js` can.

**For Phase 5:** `attempts` is dropped when the turn ends. Save it at the `PLAYED` event.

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
