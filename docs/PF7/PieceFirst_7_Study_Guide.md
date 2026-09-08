# PieceFirst 7 Study Guide

**Show, don't tell.** One board, one decision, one line of text.

Version 1.0 — 2026-09-08. Companion to `PieceFirst_7_Handbook.md`.

- The **handbook** explains the system and argues for it.
- This **guide** shows you how to run it. Diagrams first, words second.

No FEN or move in this guide was typed by hand. Every position and every arrow
comes from the application's own drill data, so a diagram cannot show a move
the app would mark wrong. Regenerate all 93 diagrams with
`npm run generate:diagrams`.

---

## Read every diagram the same way

<img src="diagrams/key-legend.svg" width="420" alt="Diagram key: green is the move to play, red loses, amber is the opponent's threat, blue is an idea, yellow is the last move">

| Colour | Meaning |
|---|---|
| Green | Play this. |
| Red | This loses, or this is what can be won from you. |
| Amber | The opponent's move, threat, or plan. |
| Blue | An idea to consider, or what a move hits. |
| Yellow | The move just played. |

Each board shows who is to move at top left, and its step or drill at top
right. Boards are drawn from the side that is studying, so "your pieces" are
always at the bottom.

---

## Run the protocol in order

<img src="diagrams/key-protocol.svg" width="700" alt="The eight steps of the protocol in order: RESET, SAFETY, FORCE, BREAK, PREVENT, PIECEFIRST, CALCULATE, VERIFY">

Rules:

1. Run the steps in order. Never skip PF2 or PF7.
2. Stop early only when a step produces a forced win.
3. "Nothing obvious" is a valid answer. Move to the next step.
4. Play nothing until PF7 clears it.

---

# Part 1 — One position, eight steps

The position: **1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6 4.Ng5 d5 5.exd5 Nxd5.** White to
move. This is the app's worked example — the one drill that shows you all eight
answers.

### PF1 RESET — what did their move change?

<img src="diagrams/worked-pf1.svg" width="400" alt="Black has recaptured on d5; the bishop on c4 attacks it and f7 is defended only by the king">

Black recaptured, …Nxd5. The knight left f6. It now stands on d5, attacked by
your c4 bishop. **f7 is guarded by the king alone.**

### PF2 SAFETY — is there an emergency?

<img src="diagrams/worked-pf2.svg" width="400" alt="The g5 knight is undefended and Black can play h6">

Your g5 knight is undefended. …h6 hits it. Whatever you play has a one-move
clock on it.

### PF3 FORCE — checks, captures, threats

<img src="diagrams/worked-pf3.svg" width="400" alt="Three captures are available; Nxf7 hits the queen on d8 and the rook on h8">

No checks. Three captures: **Nxf7**, Nxh7, Bxd5. Nxf7 hits the queen and the
rook, and pulls the king onto the board.

### PF4 BREAK — is there a pawn break?

<img src="diagrams/worked-pf4.svg" width="400" alt="d4 is available">

d2–d4 is available. It is the move in a quiet position. This is not one.

### PF4.5 PREVENT — what do they want next?

<img src="diagrams/worked-pf45.svg" width="400" alt="Black wants Nb6 or Be6 to hold d5, then castle">

Black wants …Nb6 or …Be6 to hold d5, then castles and is fine. Every quiet
move hands them that.

### PF5 PIECEFIRST — what is my worst piece?

<img src="diagrams/worked-pf5.svg" width="400" alt="The a1 rook, b1 knight and c1 bishop are still on their starting squares">

Ra1, Nb1 and Bc1 are still home. Fix that only if nothing forcing exists.

### PF6 CALCULATE — compare 2 to 4 candidates

<img src="diagrams/worked-pf6.svg" width="400" alt="Two candidates: Nxf7 and d4">

Two candidates: **Nxf7** and d4. Count Nxf7 Kxf7 Qf3+ Ke6.

### PF7 VERIFY — does it survive a blunder scan?

<img src="diagrams/worked-pf7.svg" width="400" alt="After Nxf7 Kxf7 Qf3+ Ke6 the c4 bishop pins the d5 knight to the king">

The end of the line: after Nxf7 Kxf7 Qf3+ Ke6. Nothing of yours is attacked.
The c4 bishop pins the d5 knight to the king. **Play Nxf7.**

---

# Part 2 — Drill one step at a time

Fifteen positions, three per step. Read the question, then the board.

## PF1 RESET — read the change before you plan

**White played Qh5. What changed?**

<img src="diagrams/step-pf1-scholars.svg" width="400" alt="Queen and bishop both attack f7, which the king alone defends">

Queen and bishop both hit f7. The king is its only defender. **Qxf7 is mate.**
Chasing the queen with …Nf6 does not stop it.

**White played Bg5. What changed?**

<img src="diagrams/step-pf1-qgd-pin.svg" width="400" alt="The f6 knight is pinned to the queen and no longer defends d5 or e4">

The f6 knight is pinned to the queen. Stop counting it as a defender of d5 or
e4. Answer with …Be7, …Nbd7, or …h6.

**Black played …e5. What changed?**

<img src="diagrams/step-pf1-najdorf-e5.svg" width="400" alt="Black's e5 kicks the d4 knight and concedes the d5 square">

…e5 kicks the knight and takes the centre. The price is a hole on d5 and a
backward d6 pawn. The knight has Nb3, Nf5 and Nf3 — it is hit, not trapped.

## PF4 BREAK — attack a pawn chain at its base

**Black to move. Which pawn breaks?**

<img src="diagrams/step-pf4-french-advance.svg" width="400" alt="Black breaks with cxd4 now and f6 later">

…cxd4 now, against the base of the d4–e5 chain. …f6 against its head later.
d4 is held only by c3 and the f3 knight, so take there first.

**Black to move. The centre is locked. Where is the break?**

<img src="diagrams/step-pf4-kings-indian.svg" width="400" alt="Black prepares f5 with Ne8 or Nd7 first">

…f5 — but the f6 knight blocks it. Play …Ne8 or …Nd7 first. Break on the side
your pawns point at.

**White to move. Which break defines this structure?**

<img src="diagrams/step-pf4-carlsbad-minority.svg" width="400" alt="White plays Rab1 and b4, the minority attack">

b2–b4–b5, the minority attack. Two pawns against three, to leave Black a weak
c6 pawn or an isolated d5 pawn. Rab1 first.

## PF4.5 PREVENT — name their plan, then stop it

**Black to move. What is White planning?**

<img src="diagrams/step-pf45-greek-gift.svg" width="400" alt="White threatens Bxh7+ followed by Ng5+ and Qh5">

**Bxh7+.** Bishop on d3, knight ready for g5, queen with a route to h5, h7
defended by the king alone. Play …g6 or …f5 now, not after.

**White to move. What is Black planning?**

<img src="diagrams/step-pf45-ruy-na5.svg" width="400" alt="Black plans Nxb3 then c5, taking the queenside">

…Nxb3 to trade your good bishop, then …c5 and …c4. The knight went to a5 for
one reason. Bc2 keeps the bishop.

**Black to move. White just played Rab1. What is planned?**

<img src="diagrams/step-pf45-minority-defence.svg" width="400" alt="White plans b4 and b5, the minority attack">

b2–b4–b5, then a trade on c6 that leaves you a weak pawn. Counter in the centre
or on the kingside. You will not win the queenside race.

## PF5 PIECEFIRST — improve your worst piece

**Black to move. Which of your pieces is worst placed?**

<img src="diagrams/step-pf5-french-bishop.svg" width="400" alt="The c8 bishop has no legal move; b6 and Ba6 free it">

The **c8 bishop**. It has no legal move, walled in by its own e6 pawn. …b6 and
…Ba6 is worth two tempi.

**White to move. Which of your pieces is worst placed?**

<img src="diagrams/step-pf5-ruy-rook.svg" width="400" alt="The a1 rook has no legal move; d4 and Nd2 free it">

The **a1 rook**. It has no legal move with Nb1 and Bc1 in front of it. d2–d4
and Nb1–d2 are the moves that give it a life.

**Black to move. Which of your pieces is worst placed?**

<img src="diagrams/step-pf5-qid-rook.svg" width="400" alt="The a8 rook has no legal move; Nd7 or Na6 frees it">

The **a8 rook**. No legal move and no file to aim at. …Nd7 is not a knight
move here — it is a rook move.

## PF6 CALCULATE — write the candidate list, then count

**Black to move. Which moves are worth calculating?**

<img src="diagrams/step-pf6-evans.svg" width="400" alt="The bishop is attacked: Bxb4, Bb6 and Nxb4 are the candidates">

Your bishop is attacked, so the list writes itself: **…Bxb4, …Bb6, …Nxb4**.
Take, move, or defend. Developing while a bishop hangs is skipping the step.

**White to move. Which moves are worth calculating?**

<img src="diagrams/step-pf6-two-knights.svg" width="400" alt="Bb5+ and d3 answer both problems; Be2 and Bb3 are the fallbacks">

Two problems at once: the c4 bishop is attacked and d5 is loose. Candidates:
**Bb5+, d3**, then Be2 and Bb3. Nxf7 is a pattern, not a calculation.

**Black to move. Which moves are worth calculating?**

<img src="diagrams/step-pf6-opera.svg" width="400" alt="b7 is attacked and undefended: Qe7, Qd7 and b6 are the candidates">

b7 is attacked and undefended. Candidates: **…Qe7, …Qd7, …b6**. …Qe7 works
because Qxb7 runs into …Qb4+.

---

# Part 3 — PF2 SAFETY: sweep before you plan

Click every piece of yours the opponent can win. The app grades this by square,
and a wrong click costs as much as a miss.

**Question, then answer.**

<img src="diagrams/sweep-q1.svg" width="330" alt="White to move: which of White's pieces can be won?"> <img src="diagrams/sweep-a1.svg" width="330" alt="Answer: the queen on h5 and the pawn on e4">

Two: the queen on **h5** and the pawn on **e4**. A queen on an aggressive square
is still a loose piece.

<img src="diagrams/sweep-q2.svg" width="330" alt="Black to move: which of Black's pieces can be won?"> <img src="diagrams/sweep-a2.svg" width="330" alt="Answer: the rook on d8 and the rook on e5">

Two: the rooks on **d8** and **e5**.

<img src="diagrams/sweep-q3.svg" width="330" alt="Black to move: which piece can be won?"> <img src="diagrams/sweep-a3.svg" width="330" alt="Answer: the bishop on e5">

One: the bishop on **e5**.

<img src="diagrams/sweep-q4.svg" width="330" alt="White to move: which of White's pieces can be won?"> <img src="diagrams/sweep-a4.svg" width="330" alt="Answer: the queen on b3, the rook on f1 and the knight on e7">

Three: **b3**, **f1**, **e7**. Attacking positions leak material too.

---

# Part 4 — PF3 FORCE: checks, captures, threats

## Sweep the forcing moves first

**Click every square you can give check from.**

<img src="diagrams/forcescan-q1.svg" width="330" alt="White to move: from which squares can White give check?"> <img src="diagrams/forcescan-a1.svg" width="330" alt="Answer: b5 and f7">

Two: **b5** and **f7**. Both are bishop moves.

**Click every square where you have a knight fork.**

<img src="diagrams/forcescan-q2.svg" width="330" alt="Black to move: where are the knight forks?"> <img src="diagrams/forcescan-a2.svg" width="330" alt="Answer: g3, d4 and e3">

Three: **g3**, **d4**, **e3**. Recognition, not calculation.

## The motif library

One position per motif, from the curriculum's own tiers. Question left, answer
right.

### Knight fork (T-01)

<img src="diagrams/force-t-01-q.svg" width="330" alt="White to move: find the fork"> <img src="diagrams/force-t-01-a.svg" width="330" alt="Nxe7+ forks the king and the c8 rook">

**Nxe7+** takes a pawn and forks the king and the c8 rook.

<img src="diagrams/force-t-01-a2.svg" width="330" alt="After Kf8, Nxc8 wins the rook">

After Kf8, **Nxc8** collects the rook.

### Royal fork (T-05)

<img src="diagrams/force-t-05-q.svg" width="330" alt="Black to move: find the fork"> <img src="diagrams/force-t-05-a.svg" width="330" alt="Ne2+ checks the king and hits the c3 queen">

**…Ne2+** checks the king and hits the queen on c3.

<img src="diagrams/force-t-05-a2.svg" width="330" alt="After Kf1, Nxc3 wins the queen">

After Kf1, **…Nxc3** wins the queen.

### Absolute pin (T-06)

<img src="diagrams/force-t-06-q.svg" width="330" alt="White to move: use the pin"> <img src="diagrams/force-t-06-a.svg" width="330" alt="Ne6+ forks the king and the c7 queen">

**Ne6+** forks the king and the c7 queen. The f7 pawn cannot take — it is
pinned.

<img src="diagrams/force-t-06-a2.svg" width="330" alt="After Kg8, Nxc7 wins the queen">

After Kg8, **Nxc7** wins the queen.

### Skewer (T-08)

<img src="diagrams/force-t-08-q.svg" width="330" alt="Black to move: find the skewer"> <img src="diagrams/force-t-08-a.svg" width="330" alt="Rh1+ skewers the king and the a1 queen">

**…Rh1+** checks along the first rank, with the queen on a1 behind the king.

<img src="diagrams/force-t-08-a2.svg" width="330" alt="After Ke2, Rxa1 wins the queen">

After Ke2, **…Rxa1** wins the queen.

### Discovered attack (T-11)

<img src="diagrams/force-t-11-q.svg" width="330" alt="White to move: find the discovery"> <img src="diagrams/force-t-11-a.svg" width="330" alt="Rxb7 removes the bishop and Qxb7 recaptures">

**Rxb7** first. …Qxb7 recaptures onto the long diagonal, in front of your g2
bishop.

<img src="diagrams/force-t-11-a2.svg" width="330" alt="Nf6+ discovers the bishop's attack on the b7 queen">

**Nf6+** discovers the g2 bishop's attack on b7. …Bxf6 changes nothing —
Bxb7 wins the queen.

### Deflection (T-15)

<img src="diagrams/force-t-15-q.svg" width="330" alt="White to move: find the deflection"> <img src="diagrams/force-t-15-a.svg" width="330" alt="Qh8+ pulls the king to e7">

**Qh8+** drags the king to e7.

<img src="diagrams/force-t-15-a2.svg" width="330" alt="Qxg7 is mate">

**Qxg7#.**

### Removal of the guard (T-18)

<img src="diagrams/force-t-18-q.svg" width="330" alt="Black to move: remove the guard"> <img src="diagrams/force-t-18-a.svg" width="330" alt="Nxe2 removes the defender of f3">

**…Nxe2** takes the bishop that guards f3. Nxe2 recaptures.

<img src="diagrams/force-t-18-a2.svg" width="330" alt="Bxf3 wins the knight now that its guard is gone">

**…Bxf3** collects the knight. Count the guards before you count the material.

### Trapped piece (T-30)

<img src="diagrams/force-t-30-q.svg" width="330" alt="White to move: trap the queen"> <img src="diagrams/force-t-30-a.svg" width="330" alt="Bg5 attacks the queen, which has no safe square">

**Bg5** offers the bishop and hits the queen. Every retreat loses it too:
Qe7 Bxe7, Qf5 exf5, Qf4 Bxf4, Qe6 Bxe6.

<img src="diagrams/force-t-30-a2.svg" width="330" alt="Qxg5 wins queen for bishop">

**Qxg5** — queen for bishop.

### Back-rank mate (M-01)

<img src="diagrams/force-m-01-q.svg" width="330" alt="White to move: the back rank"> <img src="diagrams/force-m-01-a.svg" width="330" alt="Rd8+ forces Re8">

**Rd8+.** …Re8 is the only defence.

<img src="diagrams/force-m-01-a2.svg" width="330" alt="Rxe8 is mate">

**Rxe8#.** Luft costs one tempo. A back rank costs the game.

### Smothered mate (M-02)

<img src="diagrams/force-m-02-q.svg" width="330" alt="Black to move: mate in one"> <img src="diagrams/force-m-02-a.svg" width="330" alt="Nf2 is mate">

**…Nf2#.** The king's own pieces are the cage.

### Epaulette mate (M-07)

<img src="diagrams/force-m-07-q.svg" width="330" alt="White to move: mate in one"> <img src="diagrams/force-m-07-a.svg" width="330" alt="Bf7 is mate">

**Bf7#.** The king's own pieces on f8 and h8 take its escape squares.

---

# Part 5 — PF7 VERIFY: check your own move

The last step is a scan of **your** move. Each pair asks one question: is this
safe? The unsafe candidates are real moves from real games, with the refutation
attached.

<img src="diagrams/verify-q1.svg" width="330" alt="Black to move: is bxc5 safe?"> <img src="diagrams/verify-a1.svg" width="330" alt="Not safe: Bxg4 refutes bxc5">

**…bxc5?** Not safe. **Bxg4** refutes it.

<img src="diagrams/verify-q2.svg" width="330" alt="White to move: is Nd2 safe?"> <img src="diagrams/verify-a2.svg" width="330" alt="Not safe: Ne2+ refutes Nd2">

**Nd2?** Not safe. **…Ne2+** refutes it.

<img src="diagrams/verify-q3.svg" width="330" alt="White to move: is Qd6 safe?"> <img src="diagrams/verify-a3.svg" width="330" alt="Not safe: Rd8 refutes Qd6">

**Qd6?** Not safe. **…Rd8** refutes it.

<img src="diagrams/verify-q4.svg" width="330" alt="White to move: is Nxd2 safe?"> <img src="diagrams/verify-a4.svg" width="330" alt="Safe: Nxd2 survives the scan">

**Nxd2.** Safe. Play it.

<img src="diagrams/verify-q5.svg" width="330" alt="White to move: is Qa5+ safe?"> <img src="diagrams/verify-a5.svg" width="330" alt="Safe: Qa5+ survives the scan">

**Qa5+.** Safe. Play it.

Half of the app's deck is sound moves. You cannot beat the drill by always
answering "not safe".

---

# Part 6 — Convert the endgame

Ten positions you should never have to think about. Play each one out against
the engine in the app; it grades the outcome, not the moves.

### Mate with king and rook (E-02)

<img src="diagrams/end-krk-corner.svg" width="330" alt="King and rook against a bare king">

Cut the king off, take the opposition, mate on the edge.

### Key squares (E-05)

<img src="diagrams/end-key-squares-win.svg" width="330" alt="White king on the sixth in front of its pawn">

Your king reached a key square. King on the sixth ahead of the pawn wins
regardless of turn.

### Rule of the square (E-06)

<img src="diagrams/end-square-race.svg" width="330" alt="A pawn race judged by the rule of the square">

Draw the square. If the king is outside it, run the pawn.

### Trébuchet (E-08)

<img src="diagrams/end-trebuchet.svg" width="330" alt="Mutual zugzwang with one pawn each">

Mutual zugzwang. Whoever must move first gives way. You are a pawn down — hold
the draw.

### Create a passer (E-09)

<img src="diagrams/end-pawn-breakthrough.svg" width="330" alt="Three pawns against three, with a breakthrough">

Three against three. The middle pawn breaks first; sacrifice to clear the path.

### Lucena (E-10)

<img src="diagrams/end-lucena.svg" width="330" alt="The Lucena position">

Rook to the fourth rank, then shelter the king from checks. Build the bridge and
promote.

### Philidor (E-11)

<img src="diagrams/end-philidor.svg" width="330" alt="The Philidor third-rank defence">

Sit on the sixth rank until the pawn advances, then check from behind.

### Rook behind the passer (E-13)

<img src="diagrams/end-rook-behind-passer.svg" width="330" alt="Rook behind its own passed pawn">

Tarrasch's rule: rooks belong behind passed pawns — yours and theirs. Escort it
home.

### Wrong-coloured bishop (E-15)

<img src="diagrams/end-wrong-bishop.svg" width="330" alt="Rook pawn with the wrong-coloured bishop">

A rook pawn plus the wrong-coloured bishop is a draw. Head for the corner the
bishop cannot cover.

### Fortress (T-35)

<img src="diagrams/end-fortress-bishop-holds-promotion-square.svg" width="330" alt="A bishop controlling the promotion square">

A bishop that controls the promotion square makes the pawn worthless forever.
Stop it; do not chase it.

---

# Part 7 — Five ways club games are lost

Each board shows one error and the move that punishes it, with the step that
would have caught it.

### A defender with two jobs — PF2

<img src="diagrams/gallery-t-17.svg" width="400" alt="Nxc6 first; after bxc6, Bxe4 wins the knight">

Bxe4 at once fails to …Bxe4. So take the defender first: **Nxc6**. After
…bxc6, **Bxe4** collects the knight — the pawn cannot cover e4.

### A weak back rank — PF2

<img src="diagrams/gallery-t-36.svg" width="400" alt="Qxf2+ starts a forced mate on the back rank">

**…Qxf2+** and it is mate: Kh1 Qf1+ Rxf1 Rxf1#. The rank was never given an
escape square.

### A sacrifice on h7 — PF3

<img src="diagrams/gallery-t-37.svg" width="400" alt="Bxh7+ wins the d5 queen after Kxh7">

**Bxh7+.** h7 is defended by the king alone. After …Kxh7, **Qxd5** wins the
queen.

### A decoy — PF3

<img src="diagrams/gallery-t-16.svg" width="400" alt="Rxg7+ drags the king out and Ne6+ forks it">

**Rxg7+** drags the king to g7. **Ne6+** then forks it and the d8 rook.

### The automatic recapture — PF6

<img src="diagrams/gallery-t-25.svg" width="400" alt="Bxc3+ is the in-between move before Qxd5">

**…Bxc3+** first. After bxc3, **…Qxd5** wins the queen. Check for the
in-between move before you recapture.

---

# Part 8 — Drill this in the app

Open **Study** for a scheduled session, or **Curriculum** to drill one item.

| What you just read | Drill in the app | Type |
|---|---|---|
| Part 1, the eight steps together | Protocol rehearsal, worked example first | `protocol` |
| Part 1, one step blanked out | Completion problems | `completion` |
| Part 2, one step at a time | Step drills | `stepdrill` |
| Part 2, which step applies | Cue drills | `cue` |
| Part 3, the safety sweep | Loose-material scan and sweep | `scan`, `sweep` |
| Part 4, forcing moves | Check-square and knight-fork sweeps | `scan`, `sweep` |
| Part 4, the motif library | Tactical and mating tiers | `puzzle` |
| Part 5, checking your own move | Blunder check | `blundercheck` |
| Part 6, endgames | Play-out drills against Stockfish | `endgame` |

Two features carry the protocol into your own games:

- **Commit Gate** — Analyze and Best Move ask what you would play before they
  show you the answer. Off by default; turn it on in settings.
- **PF7 Readout** — eight one-clause lines, one per step, for the position on
  the board. No LLM on the path.

---

# Part 9 — Practice plan

**20 minutes**

1. Warm-up: 3 to 10 recognition reps (PF7 and PF2). The app sizes this from
   your own error tally.
2. Reviews that are due.
3. One new item.

**60 minutes**

1. Warm-up.
2. Reviews that are due.
3. Items on your weakest step.
4. New material.
5. One game, then run the report. Your mistakes are tagged with the step that
   would have caught them, and that reorders tomorrow's queue.

**Every session, one rule:** run PF2 and PF7 on every move. They cost seconds
and they are the two steps club players skip.

---

## Where the content lives

| File | What is in it |
|---|---|
| `src/data/curriculum.js` | The 99 items |
| `src/data/curriculum-positions.js` | Their 895 verified positions |
| `src/pf/step-drills.js` | The worked example and the step drills in Parts 1 and 2 |
| `src/data/scan-drills.js` | The sweeps in Parts 3 and 4 |
| `src/data/lichess-positions.js` | The motifs in Part 4 and the blunder checks in Part 5 |
| `src/data/endgame-drills.js` | The endgames in Part 6 |
| `src/data/puzzles.js` | The gallery in Part 7 |
| `scripts/handbook-diagrams.js` | Which of those each diagram draws, and in what colour |

Fix a position in `src/data`, run `npm run generate:diagrams`, and this guide
follows.
