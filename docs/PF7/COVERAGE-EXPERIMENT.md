# The PF7 candidate-coverage experiment

**Run 2026-09-16.** The script and its positions have since been removed. To
reproduce, check out the `pre-coach-pivot` tag and run:

```bash
COVERAGE_PER_STRATUM=200 COVERAGE_MOVETIME_MS=1200 \
  npm run experiment:coverage -- --json build/pf7-coverage.json
```

`docs/ai-notes.md` §2 (since removed; see the `pre-coach-pivot` tag) called this "the best experiment in this plan" and the
question nobody has measured:

> Over N positions, what fraction of Stockfish's best moves would PF7's
> candidate generation have **even considered**?

This is the answer. It is not flattering, it is specific, and it is actionable.

---

## The result

Contract: `stockfish-18-lite-single`, movetime 1200ms, MultiPV 5, tolerance
30cp. 417 positions.

| stratum | n | top% | +PF4.5% | **band%** | \|band\| | breadth% | lift |
|---|---|---|---|---|---|---|---|
| tactical | 200 | 94.5 | 95.5 | 94.5 | 1.0 | 41.1 | 2.30 |
| **quiet** | 165 | 36.4 | 37.0 | **58.8** | 4.3 | 17.2 | 2.11 |
| endgame | 16 | 62.5 | 62.5 | 62.5 | 3.1 | 40.3 | 1.55 |
| blundercheck | 36 | 75.0 | 75.0 | 86.1 | 1.3 | 39.1 | 1.92 |

- **top%** — the engine's single best move was in the PF2/PF3/PF4/PF5 union.
- **+PF4.5%** — the same, with prophylactic moves added.
- **band%** — *any* move within 30cp of best was in the union. **This is the
  fair number**, and the one to quote.
- **breadth%** — how much of the legal move list the union is.
- **lift** — top% ÷ breadth%. 1.0 would be no better than picking that many
  moves at random.

`ai-notes.md` §2 recorded its thresholds before the run: *"≥85% → the protocol
is excellent; ~55–70% → there is a real structural hole."* Judged against its
own bar:

- **`quiet` lands at 58.8% — squarely in the structural-hole band.**
- `endgame` at 62.5% — the same band.
- `blundercheck` at 86.1% — excellent.
- `tactical` at 94.5% — see the warning below; this number proves nothing.

### How much of this is noise

A movetime search is not deterministic, so the same config over the same
positions does not give the same number twice. Three independent runs:

| stratum | top% across three runs | band% across three runs |
|---|---|---|
| tactical | 94.5 / 94.5 / 94.5 | 94.5 / 94.5 / 94.5 |
| quiet | 36.4 / 38.2 / 38.8 | 58.8 / 59.4 / 58.8 |
| endgame | 62.5 / 62.5 / 62.5 | 62.5 / 62.5 / 62.5 |
| blundercheck | 75.0 / 77.8 / 75.0 | 86.1 / 86.1 / 86.1 |

**`band%` is the stabler statistic as well as the fairer one** — its spread is
0.6 points where `top%` moves 2.4. That is the expected behavior: when four
moves are near-equal, which one the engine crowns is exactly the thing a
1200ms search is free to change its mind about, and the band does not care.

Treat any `top%` difference under about 3 points as nothing, and prefer
`band%` wherever the two disagree. In the endgame stratum a single position is
worth 6.3 points, so that row cannot resolve anything smaller.

## Two predictions, one confirmed and one falsified

**Falsified — the hole is not prophylaxis.** §2 bet the "none of the above"
bucket would turn out to be prophylactic moves. Adding the whole PF4.5 set moves
`quiet` coverage from 36.4% to **37.0%**, and moves the other three strata by
**zero**. Prophylaxis is not the missing step. Whatever the gap is, PF4.5 does
not fill it.

**Confirmed — PF5 is a weak generator in exactly the positions it was designed
for.** §2's ablation prediction read: *"PF5 produces near-zero or slightly
negative results (mobility-style heuristics are a poor proxy for 'worst
piece')."* In the `quiet` stratum, PF5 proposed the engine's best move in
**1 position out of 165 (0.6%)**.

That deserves stating plainly, because PF5 is the step the whole system is named
after. In quiet middlegame positions — the positions PieceFirst exists to give a
learner something to do in — its signature step contributes essentially nothing.

It is not useless everywhere. In the endgame stratum PF5 is the **largest single
contributor** (43.8%, sole proposer in 3 of 16). The step works where the board
is sparse and mobility is a real proxy for activity, and stops working where
there are twenty pieces and "fewest legal moves" stops meaning "worst placed".

## What is actually in the blind spot

Three things, and two of them are structural rather than statistical. Both were
verified directly against the board, not inferred from the tally.

### 1. Castling — no step can ever propose it

Across every replayed tabiya position in which castling is legal:

```
tabiya positions where castling is legal: 30
castling moves any PF step proposed:       0
```

Zero, and it could not be otherwise. PF3 is checks, captures and threats;
castling is none of them. PF4 is pawn moves. PF5 ranks knights, bishops, rooks
and queens by mobility — and `O-O` belongs to the king's square, so even the
rook's improvement does not surface it. PF2 fires only when material is hanging.

`O-O` appears in the `quiet` blind-spot examples. The protocol has no way to say
"castle", which for a sub-2000 audience is a conspicuous silence.

### 2. King activation in the endgame — excluded by design

```
endgames with a legal king move:          20
endgames where any king move is proposed:  5
```

All four sampled endgame blind-spot positions are king moves: `Kg2`, `Kg4`,
`Kd2`, `Kc3`. `readout.js` excludes the king from PF5 deliberately — *"neither is
a piece you 'improve' in the sense this step means"* — which is right for a
middlegame and wrong for an endgame.

This one contradicts the handbook itself. Part X opens the endgame priority
ladder with **king activation**. The book teaches it; the eight steps cannot
propose it.

### 3. Ordinary development, and the second-worst piece

The rest of the `quiet` misses are moves like `Bd7`, `Ngf3`, `Bb4` — developing
or repositioning a piece that is not *the* worst one. PF5 proposes moves of
exactly one piece, the mobility minimum. The engine frequently wants the
second-worst piece, or a piece whose problem is its diagonal rather than its
move count.

## What this does not say

Being honest about the limits is the point of running it at all.

- **The `tactical` number is circular and must never be quoted as "PF7
  coverage".** Every Lichess puzzle is selected for containing a tactic, so the
  best move is a check or a capture by construction. 94.5% measures the filter
  that built the corpus. It is in the table as a control: it confirms the
  harness works and sets an upper bound, nothing more.
- **`endgame` has n = 16.** That is a handful of positions and the 62.5% carries
  a wide interval. Treat it as a direction, not a measurement.
- **`quiet` is one repertoire, not all quiet positions.** It is every ply of the
  app's own tabiya lines. A different repertoire would shift the number.
- **Coverage measures candidate *generation*, which is five of the eight
  steps.** PF1 RESET, PF6 CALCULATE and PF7 VERIFY are filters and framing —
  they select among candidates and catch blunders, and no experiment of this
  shape can credit them. A low coverage number is not a verdict on the protocol
  as a whole; it is a verdict on what reaches the shortlist.
- **The engine is the lite single-threaded WASM build at 1200ms and MultiPV 5.**
  `verify-drills.js` notes that MultiPV splits search effort, so these are
  weaker lines than a MultiPV 1 search at the same budget. That cost is accepted
  deliberately — without a band there is no fair number — and the movetime was
  raised to pay for it.
- **Lift is above 2 in three strata.** Where the protocol proposes something, it
  is roughly twice as good as chance at the same breadth. The problem is not
  that the candidate sets are wrong. It is that in quiet positions they are
  small: breadth 17.2%, the narrowest of the four.

---

## Part 2 — the fix, measured before shipping

The blind spot above is not a design hole. The handbook's PF5 is a **seven-rung
priority ladder** that opens with *unsafe king* ("castle early when the center
can open"; "in the endgame, activate aggressively") and *completely undeveloped
piece*. `pf5WorstPiece` implements **rung 6 alone**. So the protocol already
says what the experiment found missing — the code just never said it.

Three variants were implemented in `candidates.js` and A/B'd over the same 417
positions, with the engine searching once and both scored from the same lines:

- **`shipped`** — the mobility minimum over N/B/R/Q. What the app does today.
- **`ladder`** — the union of rungs 1, 3 and 6.
- **`ranked`** — the top rung that has anything on it, and only that one. This
  is what "default **order** for improvement" literally means.

| stratum | variant | top% | band% | breadth% | lift |
|---|---|---|---|---|---|
| tactical | shipped | 94.5 | 94.5 | 41.1 | 2.30 |
| tactical | ladder | 97.0 | 97.0 | 55.4 | 1.75 |
| tactical | **ranked** | **97.0** | **97.0** | 46.1 | **2.11** |
| quiet | shipped | 38.8 | 58.8 | 17.2 | 2.25 |
| quiet | ladder | 80.0 | 97.6 | 48.3 | 1.66 |
| quiet | **ranked** | 78.2 | **97.6** | 43.8 | **1.78** |
| endgame | shipped | 62.5 | 62.5 | 40.3 | 1.55 |
| endgame | ladder | 100.0 | 100.0 | 94.3 | 1.06 |
| endgame | **ranked** | 81.3 | 87.5 | 76.3 | 1.06 |
| blundercheck | shipped | 75.0 | 86.1 | 39.1 | 1.92 |
| blundercheck | ladder | 86.1 | 88.9 | 51.4 | 1.67 |
| blundercheck | **ranked** | **86.1** | 86.1 | 43.4 | **1.98** |

### Ranked wins, and the reason is lift rather than coverage

`ladder` has the highest coverage and it buys it badly. In the endgame it
proposes **94.3% of all legal moves** at lift 1.06 — a step that says "consider
nearly everything" has stopped being a step, and it makes PF6's own instruction
to compare 2–4 serious candidates impossible to follow.

`ranked` beats `ladder` on lift in **all four** strata while matching its
coverage almost everywhere: identical top% in tactical and blundercheck,
identical band% in quiet, and 1.8 points behind on quiet top% for 4.5 points
less breadth. Against `shipped` it is better on coverage everywhere:

- **quiet: 38.8% → 78.2% top, 58.8% → 97.6% band.** The stratum that tests the
  protocol nearly doubles.
- endgame 62.5% → 81.3%, blundercheck 75.0% → 86.1%, tactical 94.5% → 97.0%.

The cost is real and worth stating: quiet breadth rises 17.2% → 43.8% and lift
falls 2.25 → 1.78. Each candidate is individually less likely to be the answer.
That trade is still clearly right, because **a learner cannot play a move the
protocol never listed.** Missing 61% of near-best moves is a hard failure;
filtering fifteen candidates instead of six is what PF6 is for.

Two honest caveats. The endgame lift of 1.06 is not the ladder's fault — in a
K+P ending there are ten legal moves and most of them are king moves, so any
correct step looks unselective; n = 16 there regardless. And `ranked` in an
opening where castling is legal proposes *only* castling, ignoring developing
moves. The coverage says that is fine, and "castle before anything else" is
sound advice below 2000, but it is a real narrowing.

### The fix is in two places, not one

`docs/PF7/PieceFirst_7_Card.txt` — the card a learner actually runs at the
board — carries the same reduction independently: PIECEFIRST is printed as
"What is my worst piece? What is its best realistic square?" and the ladder is
absent. **Fixing `readout.js` alone would not change what the learner does.**

Note also that `step-drills.test.js` pins three authored drills'
`claim.worstPiece` to the reduced detector. Adopting the ladder will fail those
three assertions. That is the under-implementation having propagated into
teaching content and acquired a test — expected, not a regression.

## What shipped

PF5 now follows the handbook's priority order. `candidates.js` owns the rungs
and `readout.js` renders them, so the card and the candidate set cannot
disagree.

| Rung | What it asks | What PF5 says |
|---|---|---|
| 1 | Is the king safe? | "your king has not castled yet — O-O" |
| 1 (endgame) | Is the king active? | "your king is your best piece now — Kd2, Kf2, …" |
| 2 | Is a piece trapped? | "your Ra1 has no moves — it is trapped" |
| 3 | Is a piece still at home? | "your Nb1 has not moved yet" |
| 6 | Which piece does least? | "your Nb1 has only 2 moves" |

Three things the build changed from the plan above:

- **Rung 2 was implemented after all.** It was first dismissed as overlapping
  PF2. It does not: PF2 is about material under attack, and a trapped piece is
  one with no move at all. Adding it made the detector agree with all three
  authored PF5 drills, so none of them needed rewriting — the fix removed the
  conflict instead of relabeling it.
- **Rung 2 needs a "development has started" guard.** Without it the rung fires
  on move one, where the queen and both rooks have no moves and naming any of
  them is nonsense. The shipped detector had this bug too, answering "your Qd1
  has no moves at all" from the starting position.
- **Undeveloped pieces rank minors first.** Ranking by piece value named the a8
  rook in a French where the whole teaching point is the c8 bishop. Part V's
  opening priorities are develop the minors, secure the king, then connect the
  rooks.

The card was reprinted to match (`PieceFirst_7_Card.txt` v1.2). The handbook and
the study guide needed no change: both already taught the ladder. The reduction
had happened only in the code and on the card.

`src/pf/spec-conformance.test.js` is the new gate. It checks each step against
the handbook section it implements, and records the remaining known gaps — PF3's
tactical defensive moves, PF2's "am I in check" — as failing-when-fixed tests
rather than silence.

## Still open

1. **Re-run this experiment after any PF5 change.** A change that does not move
   `quiet` band% did not work.
2. **PF2 and PF7 are still partial.** PF2 answers one of its six questions; PF7
   checks whether your own piece hangs but not the opponent's replies. Both are
   partly covered elsewhere — blunder-check drills for PF7, the game report for
   both — so neither is as urgent as PF5 was.
3. **PF4.5 has a one-ply horizon** against the book's three to five moves.
4. **Widen rung 6 to the worst two pieces**, if a re-run shows quiet coverage
   still short. There is breadth budget for it.

The honest summary for the book and any public claim:

> In tactical and blunder-check positions, PF7 surfaces the move that matters
> 86–97% of the time. In quiet positions it was 59%; implementing PF5 as the
> handbook specifies raised that to **98%** of near-best moves, at the cost of a
> longer shortlist. The protocol was sound. The code was not, and now is.

---

*Definitions live in `src/pf/candidates.js`; the harness and its arithmetic in
`scripts/pf7-coverage.js`; the raw run in `build/pf7-coverage.json`
(gitignored — regenerate it). Design and recorded predictions:
`git show pre-coach-pivot:docs/ai-notes.md` §2.*
