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
| 3. Questions | Done 2026-12-28 |
| 4. Explanations | Done 2026-12-28 |
| 5. Voice | Done 2026-12-28 |
| 6. Memory and debrief | Done 2026-12-28 |
| 6b. Best moves and better reasons | Done 2026-12-28 |
| 6c. Shared design, and Learn with pictures | Done 2026-12-29 |
| 7. Optional AI and finish | **Next** |

Work happens on the `coached-game` branch. Phase 2 is the first version fit to
merge. Pushing `main` publishes the site; see the README.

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

**For Phase 6:** `attempts` is dropped when the turn ends. Save it at the `PLAYED` event.

---

## Phase 3: Questions (done)

`questions.js` builds and judges, `question-picker.js` chooses, and `turn-machine.js` gained the
"reading", "asking" and "verifying" stages. Answers are given on the board, by typing, or with a
button. There is no `answer-input.jsx`; the board and coach panel take the answers.

**Decisions made while building**

- PF7's answer is taken without comment and judged in the feedback, so it cannot reveal how good
  the move is.
- PF2 uses its own `loosePieces`, not `looseMaterial`: it asks which captures are legal, so a
  pinned attacker does not count. Only that can fairly mark an answer wrong.
- A reply the engine did not list is wrong only if the worst one listed is already out of tolerance.
- PF6 takes a turn of its own, and asks about each candidate named.
- Critical turns always get two or three questions; quiet turns do 40% of the time.

**Still to do: play three full games.** Look at how often you skip and how long turns take, then
tune `QUIET_ODDS` and `CRITICAL_ODDS` in `question-picker.js`.

---

## Phase 4: Explanations (done)

Feedback says why: "dxc6 wins your knight for a pawn. Nb4 was stronger: it moves your knight out of
danger." The idea came from [Chessiss](https://github.com/gerankamirovitch/Chessiss), which is
GPLv3 while this project is MIT. Everything here was written from scratch; keep it that way.

**Decisions made while building**

- `explain.js` returns one phrase per move, the most important, or none. No phrase is better than a
  guess, so "It allows Nxd6+." still appears.
- Material counts only when the engine's line wins it and the engine's score agrees. Taking back
  is half of a trade, so it is never called a win.
- A fork, pin or skewer counts only when the piece making it can't be taken.
- For the opponent's reply, only harmful ideas are named: that it also develops a knight is not
  what went wrong.
- `exchange.js` plays out every capture on a square. PF2 and PF4.5 use it, so a piece attacked
  twice and defended once is now found.
- A chess word is explained once per browser (`piecefirst-known-terms` in local storage).
- Challenges are not reworded. They come before Play, so they never say what the best move does.

**Changed after playing as a beginner**

- A move is challenged even in a lost game if it loses a piece or walks into mate, and a better move
  doesn't.
- Pawn breaks are asked about rarely.
- "Give me a clue" (`starters.js`) highlights three pieces for a learner who is stuck. Phase 6
  should save whether `starters` was used each turn, to show if it is needed less over time.

---

## Phase 5: Voice (done)

The coach reads its lines aloud, and says the opponent's move. It starts on, except on
github.io, where the learner turns it on. Two voices:

- **Computer voice:** the browser's `speechSynthesis`, English and on-device only. The default.
- **Natural voice:** [Kokoro](https://huggingface.co/hexgrad/Kokoro-82M), Apache 2.0, run in a worker
  on the graphics card. A one-time download of about 330 MB; then nothing leaves the device.

**Measured 2026-12-28** (RTX 4080 Super, Edge and Brave), for seven seconds of speech:

| Setup | Time to make it | Result |
|---|---|---|
| WebGPU, `fp32` | 0.5 s | Clear |
| WebGPU, `fp16` | 0.5 s | **Garbled**: do not switch to it to save space |
| Processor only, `q8` | 9 s | Clear, but too slow, so it is not offered |

**Decisions made while building**

- `coach-script.js` decides what is said, only from what is on screen.
- If a line not yet finished leaves the screen, the learner has moved on and speech stops.
- Browsers stay silent until the first click or key, so the first question waits for it.
- Squares are spoken with a capital, "A5", or they are read as "uh five".

---

## Phase 6: Memory and debrief (done)

Every turn is saved in the `piecefirst-training` database, one row each (`turn-record.js`).
`debrief.js` works everything out from the rows: what to ask more, the review, and the focus.

**Decisions made while building**

- A mistake counts twice as much as a wrong answer. Right answers bring a step back down, and no
  step is asked more than four times its usual weight. Skips are counted but are not misses.
- Only the first choice is blamed for a mistake, because that is what the learner saw unaided.
- The focus comes from the last game played, finished or not. If it was clean, from recent games.
- Rows are keyed by a `trainingId` saved with the game, so a reload carries on the same game, and a
  turn played again replaces its row.
- The debrief replaces the old report, and needs no engine. The accuracy scores, the graph and the
  opponent's mistakes went with it; they are in the git history (`src/lib/analyzer.js`).
- It says how often each kind of help was used, next to the game before.

---

## Phase 6b: Best moves and better reasons (done)

An audit of 44 simulated games found the coach's judgement sound and its teaching thin: it often gave no
reason, and two of its questions gave advice Stockfish would reject. The audit is now `npm run audit:coach`.

| | Before | After | Target |
|---|---|---|---|
| False alarms, in a live game | 0% | 0% | under 2% |
| Blunders of 2+ pawns let through | 15% | 4% (2 of 53) | |
| Best moves shown that are off by over half a pawn | | 2.2% | under 3% |
| Best moves shown that are then challenged | | 0 | 0 |
| Stronger move comes with a reason | 55% | **74%** | over 80% (missed) |
| Best move played comes with a reason | 50% | 78% | |
| Only "Good move" or "Strong move" | 35% | 8% | under 15% |
| Suggested breaks that lose 1.5 pawns or more | 32% | 0.4% | under 3% |
| PF5 piece with no sound move | 16% | 1.5% | under 3% |

The target for reasons was missed. Most moves still without one are quiet king, pawn or knight moves whose
point can't be proved from the board, and the coach says nothing about those.

"Before" is 1,269 turns; "after" is 700 turns from 60 new games. The learner is simulated, so this shows that
what the coach says is true, not that people learn from it.

**Decisions made while building**

- "Show best moves" searches only the candidates again, deeper. Without that second look, the second and third
  moves were off by over half a pawn about one time in ten.
- The move it calls "best" is the one the grading calls best, so the two never disagree.
- PF4 and PF5 are judged with an engine search of just the moves they might suggest. When nothing is sound,
  the coach says so instead of naming something.
- Reading the explanations mattered as much as the numbers. A knight going from e1 to c2 "developed", and a
  pawn move early on was praised for opening the queen's path. Neither was false by its test.
- The turn's search went from depth 12 to 16. The 1.5 second cap is unchanged, so a slow phone may not
  reach it.

---

## Phase 7: Optional AI and finish

**Connecting an AI (checked 2026-12-28; check again before building):**

- Add Anthropic beside the existing OpenAI and Gemini clients. API key only: Anthropic's
  [terms](https://code.claude.com/docs/en/legal-and-compliance) don't let other apps use Claude plans.
- Try [Sign in with ChatGPT](https://developers.openai.com/cookbook/articles/sign-in-with-chatgpt)
  for Plus and Pro plans, for the locally run app only. Its documented flow listens on `127.0.0.1` and
  keeps tokens in a local process, so it needs a small helper beside the dev server.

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
