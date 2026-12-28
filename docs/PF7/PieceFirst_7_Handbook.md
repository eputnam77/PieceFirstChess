# PieceFirst 7: A Practical Universal Chess System
Version 1.1 — Standard / Classical Chess

> **What changed in 1.1 (2026-09-07).** The protocol has **eight** steps, not
> seven: `PF4.5 PREVENT` is now in Part II, where the application has had it
> since the curriculum was built. Part XIV maps its error codes onto the step
> that would have caught each one, which is what the trainer actually schedules
> on, and says which of those steps a machine may tag and which it may not.
> Part XIX describes the software that exists instead of the Python sketch that
> does not. Parts XX and XXI are new: the bounded curriculum, and the drills
> that engrain it.
>
> **This file is the human system; it is not the content.** No curriculum item,
> position, solution, or rating appears in these pages. The 99 items live in
> `src/data/curriculum.js` and their 895 verified positions in
> `src/data/curriculum-positions.js`. Part XIX says why they are not copied
> here, and Part XX says what they are.
>
> Companion documents: `PieceFirst_7_Study_Guide.md` (the same system shown on
> boards — 93 annotated diagrams, one line of text each),
> and `PieceFirst_7_Card.txt` (the over-the-board card).
>
> **The app is changing.** It is becoming a full-game coach that asks these
> questions during play (`../../.dev/PRD.md`). The protocol stands; the
> curriculum, drills and Study Guide described here are being retired.
>
> **Read the study guide first if you want to apply the protocol rather than
> understand it.** This file argues; that one shows.

## Purpose

PieceFirst 7 is a complete practical decision system for human chess. It is not a claim that chess has been solved or that White has a forced win from the initial position. Its goal is different:

> Maximize practical playing strength while minimizing memory, indecision, and avoidable tactical errors.

The system combines:
- a repeatable eight-step move-selection protocol;
- a compact, sound opening repertoire;
- position-based middlegame planning;
- explicit endgame conversion rules;
- time-management rules;
- a Stockfish-assisted post-game feedback loop.

The system is designed so that the same thought process works in the opening, middlegame, and endgame.

---

# Part I — The Prime Directive

## The hierarchy

Never choose a move because it "looks active" until you have passed these gates:

1. **Legality and king safety**
2. **Opponent's immediate threats**
3. **Tactical soundness**
4. **Forcing opportunities**
5. **Position requirements**
6. **Opponent's coming plan** — what they want over the next three to five moves
7. **Piece improvement**
8. **Long-term plan**

A strategically beautiful move that loses a piece is a bad move. A quiet move that prevents a tactic may be the only good move.

## The central rule

> Before deciding what *you* want to do, determine what the opponent's last move changed.

Every move changes some combination of:
- attacks;
- defenses;
- lines;
- weak squares;
- pawn breaks;
- king safety;
- piece mobility;
- tactical motifs.

This is the anchor of PieceFirst 7.

---

# Part II — PieceFirst 7 Move Protocol

Use this on every serious move.

## Eight steps, numbered to seven

The protocol has eight steps. The system is still called PieceFirst 7, and the
added step is numbered **PF4.5** rather than renumbering PF5-PF7, for one
reason: the step numbers are used as *file labels*. Every pattern you learn is
filed under the step that would surface it, and every mistake the trainer
records is tagged with the step that would have caught it. Both references are
permanent, and a renumbering would silently re-file the whole library.

| Step | The question | What is filed here |
|---|---|---|
| PF1 RESET | What did their move change? | Position-diff habits |
| PF2 SAFETY | Is there an emergency? | Loose pieces, the opponent's tactics, defensive motifs |
| PF3 FORCE | Checks, captures, threats? | Every offensive motif, every mating net |
| PF4 BREAK | Is there a pawn break? | Pawn structures and their breaks |
| PF4.5 PREVENT | What do they want next? | Prophylaxis |
| PF5 PIECEFIRST | What is my worst piece? | Piece placement, outposts, rook activity |
| PF6 CALCULATE | Which of two to four candidates? | Calculation and candidate discipline |
| PF7 VERIFY | Does it survive a blunder scan? | The blunder-check habit |

**The steps are a retrieval index, and that is the load-bearing claim of the
whole system.** The club player's characteristic failure is *"I knew that
pattern, I just didn't see it."* That is a retrieval failure, not a storage
failure, and it happens because patterns are normally filed under a taxonomy
("chapter four: deflection") rather than under the moment you would need them.
Learn eight questions with stocked answer sets, not ninety-nine facts. It is
also why the protocol and the content have to ship as one system: the protocol
without the patterns is empty, and the patterns without the protocol are
unretrievable.

## PF1 — RESET: What changed?

After the opponent moves, do not immediately search for your own plan.

Ask:

- What piece moved?
- What square did it leave?
- What square did it enter?
- What new line opened?
- What line closed?
- What is now attacked?
- What is no longer defended?
- Is a pawn break now possible?
- Did king safety change?
- Did the move create a tactical motif?

This prevents "continuation blindness"—continuing your previous plan after the position has materially changed.

## PF2 — SAFETY: Is there an emergency?

Check in this order:

1. Am I in check?
2. Is checkmate threatened?
3. Is my queen attacked or trapped?
4. Is any piece hanging?
5. Is there a fork, pin, skewer, discovered attack, back-rank motif, or overloaded defender?
6. Is the opponent threatening a pawn break that changes the position immediately?

If yes, solve the emergency before ordinary planning.

### Loose-piece rule

Treat every undefended piece as a potential tactical liability.

Before moving:
- identify your undefended pieces;
- identify the opponent's undefended pieces;
- inspect pieces defended exactly once;
- inspect pinned defenders.

Many combinations begin with a loose piece or an overloaded defender.

## PF3 — FORCE: Examine forcing moves

Generate candidates in this order:

1. Checks
2. Captures
3. Direct threats
4. Tactical defensive moves

Do **not** automatically play a forcing move. Generate it and calculate it.

For every forcing candidate ask:

- What is the opponent's strongest reply?
- Can the opponent countercheck?
- Can the opponent capture the attacking piece?
- Does the line end with material gain, mate, perpetual check, or a favorable transition?
- What happens after the forcing sequence ends?

### Forcing-line discipline

Calculate forcing lines until the position becomes quiet enough to evaluate.

Never stop a calculation at "I win a pawn." Continue until you see whether:
- your queen gets trapped;
- your king becomes exposed;
- an intermediate move changes the result;
- the opponent wins something larger;
- the resulting endgame is favorable.

## PF4 — BREAK: Identify pawn breaks

If there is no tactical solution, identify the relevant pawn breaks.

Typical break questions:

- Can I challenge the center?
- Can I open a file for a rook?
- Can I open a diagonal for a bishop?
- Can I fix or attack a pawn weakness?
- Can I create a passed pawn?
- Can I undermine a pawn chain?
- Will the break expose my own king?

Pawn moves are irreversible. Require a reason.

### Pawn rule

> Do not make a pawn move merely because you cannot find a piece move.

Before every non-forced pawn move, ask what square or structure is permanently weakened.

## PF4.5 — PREVENT: What does the opponent want?

> **Added in version 1.1.** The original protocol had no step that would ever
> catch `P10: opponent plan ignored` from the Part XIV taxonomy. An error code
> with no gate in front of it is an error you will keep making.

Before improving your own position, spend one question on theirs:

> What is my opponent trying to achieve over the next three to five moves?

Not their next move — PF2 covered the emergency and PF3 covered what is
forcing. This is the *plan*: the maneuver, the break, the piece that is going
somewhere, the trade they want and the reason they want that one.

Ask:

- Which of their pieces is heading for a better square, and which square?
- What pawn break are they preparing, and what does it open?
- Which of my pieces do they want to trade, and why that one?
- Are they building a battery, and against what?
- Is their king move a safety measure, or the start of an attack?
- If they were handed a free move right now, what would they play?

That last question is the whole step, and it is mechanical: hand them the move
and look. If their free move is strong, consider taking that square, that file,
or that piece away from them instead of improving your own worst piece. A
prophylactic move competes with PF5 on equal terms — it is not a lesser move
for being defensive.

### The prophylaxis rule

> "No plan" is almost never the answer. If you cannot name their plan, you have
> not looked.

### The cost, stated honestly

PF4.5 is the most expensive question in the protocol and the first one to drop
under time pressure — the low-time version in Part XI does drop it. That is
deliberate. Prophylaxis is the highest-value *positional* question there is and
it earns its time in a quiet position; in a scramble it loses to the blunder
scan, which must never be dropped.

## PF5 — PIECEFIRST: Improve the worst piece

If no immediate tactic or necessary pawn break dominates the position:

> Find your least useful piece and improve it.

For each piece ask:
- Does it attack something meaningful?
- Does it defend something necessary?
- Does it control a useful file, rank, diagonal, or outpost?
- Is it blocked by my own pawn?
- Does it have a better square?
- Can it join the side of the board where the game is happening?

### Piece priority

Default order for improvement:

1. Unsafe king
2. Trapped or tactically vulnerable piece
3. Completely undeveloped piece
4. Badly placed queen
5. Inactive rook
6. Bad minor piece
7. Already-active piece that can become stronger

### Typical improvement ideas

**Knight**
- seek protected central/outpost squares;
- avoid rim squares unless tactically justified;
- reroute if it has no future.

**Bishop**
- open its diagonal;
- move it outside a pawn chain before locking the structure;
- trade a bad bishop only when the trade improves the remaining position.

**Rook**
- open file;
- semi-open file;
- seventh rank;
- behind a passed pawn;
- double rooks when penetration is realistic.

**Queen**
- improve last unless a tactical opportunity exists;
- avoid becoming a target for tempo-gaining attacks.

**King**
- castle early when the center can open;
- in the endgame, activate aggressively when tactical danger has fallen.

## PF6 — CALCULATE: Compare 2–4 serious candidates

Do not calculate twenty moves shallowly.

Generate 2–4 serious candidates:
- best forcing move;
- best defensive/prophylactic move;
- best pawn break;
- best worst-piece improvement.

For each candidate:

1. Play it mentally.
2. Find the opponent's strongest forcing reply.
3. Find your best answer.
4. Continue while moves are forcing.
5. Evaluate the resulting position.

### Static evaluation checklist

At the end of a calculated line compare:

- Material
- King safety
- Piece activity
- Pawn structure
- Space
- Weak squares
- Open files / diagonals
- Passed pawns
- Initiative / tempo
- Endgame quality

Do not add arbitrary centipawn numbers over the board. Use qualitative categories:

- Clearly better
- Slightly better
- Equal / unclear
- Slightly worse
- Clearly worse

## PF7 — VERIFY: Final blunder scan

Immediately before touching the piece:

1. If I make this move, what checks does the opponent have?
2. What captures?
3. What direct threats?
4. Is the moved piece safe?
5. Did I leave something behind undefended?
6. Did I open a line toward my king?
7. Is there an intermediate move?
8. Did I miss a simpler move?

Then move.

This final scan should become automatic.

---

# Part III — The Position Map

Whenever the position changes materially—especially after a pawn exchange, queen trade, castling decision, or transition to an endgame—rebuild the map.

## A. Material

Do not count only nominal values. Ask:
- Who has the bishop pair?
- Is an exchange actually useful?
- Is a pawn extra but impossible to defend?
- Is material temporarily displaced?

Approximate values are useful only as orientation:
- Pawn ≈ 1
- Knight ≈ 3
- Bishop ≈ 3
- Rook ≈ 5
- Queen ≈ 9

Position can override nominal value.

## B. King safety

Compare:
- pawn cover;
- open files near the king;
- attacking pieces;
- defenders;
- available checks;
- escape squares.

If your opponent has the safer king, do not casually open the position unless calculation justifies it.

## C. Pawn structure

Identify:
- isolated pawns;
- doubled pawns;
- backward pawns;
- pawn chains;
- pawn majorities;
- passed pawns;
- candidate passed pawns;
- fixed targets.

Pawns tell you where your pieces belong.

## D. Space

The side with more space can often maneuver more easily but can also create overextended targets.

If cramped:
- trade pieces;
- seek pawn breaks;
- avoid unnecessary pawn weaknesses.

If you have space:
- avoid relieving the opponent without a reason;
- improve pieces behind the space advantage.

## E. Weak squares

A weak square matters only if:
- the opponent can occupy it;
- you cannot challenge that piece effectively;
- it affects important targets or king safety.

## F. Files and diagonals

Open lines are roads. Put long-range pieces on roads that lead somewhere.

## G. Initiative

Ask:
- Who is making threats?
- Who is reacting?
- Is the initiative temporary?
- Does continuing it require unsound material sacrifice?

An initiative has value, but only if it produces concrete gains or long-term positional advantages.

---

# Part IV — Opening Repertoire

This repertoire is a recommendation optimized for:
- objective soundness;
- manageable memory;
- recurring plans;
- broad chess education;
- practical usefulness in classical play.

It is *not* claimed to be the only best repertoire.

## White: 1.e4

Why:
- immediately contests the center;
- creates open and semi-open positions;
- teaches tactical and positional play;
- gives clear development priorities.

### Against 1...e5: Italian Game

Core:
1. e4 e5
2. Nf3 Nc6
3. Bc4

Default plan in quieter structures:
- d3
- O-O
- Re1
- c3
- Nbd2
- Bb3 when attacked
- Nf1–g3 or Nf1–e3
- prepare d4 under favorable conditions

Strategic themes:
- control d4;
- maintain pressure against f7;
- avoid premature attacks;
- use central expansion when development is complete.

If Black plays ...Bc5, the Giuoco Pianissimo structure is an excellent default.

### Against the Sicilian: Alapin

1. e4 c5
2. c3

Goal:
- build d4;
- reduce highly specialized Open Sicilian theory;
- obtain clear central structures.

Main response to ...d5:
- exd5 followed by d4 when appropriate.

Main response to ...Nf6:
- e5 followed by d4.

Strategic objective:
- establish a durable center without allowing Black effortless counterplay.

### Against the French: Advance

1. e4 e6
2. d4 d5
3. e5

Plan:
- c3
- Nf3
- Bd3 or Be2
- O-O
- challenge Black's queenside/center counterplay
- prepare c4 in appropriate structures

Critical concept:
Black will attack the pawn chain with ...c5 and often ...f6. Do not defend e5 passively forever; use the space to create active play.

### Against the Caro-Kann: Advance

1. e4 c6
2. d4 d5
3. e5

Plan:
- develop quickly;
- avoid unnecessary pawn overextension;
- use kingside space;
- react to ...c5 and ...f6 breaks.

### Against the Scandinavian

1. e4 d5
2. exd5

If ...Qxd5:
3. Nc3, gaining development with tempo.

Then:
- d4
- Nf3
- Bc4 / Be2 as position dictates
- O-O

### Against Pirc / Modern

Build the classical center:
- e4
- d4
- Nc3
- Nf3
- Be2 / Be3
- O-O

Do not force an attack unless Black's setup gives you concrete targets.

### Against Alekhine

Use the center but do not become addicted to pawn chasing:
1. e4 Nf6
2. e5 Nd5
3. d4

Develop and stabilize the center.

---

## Black against 1.e4: Caro-Kann

1. e4 c6
2. d4 d5

Purpose:
- challenge White's center immediately;
- develop the light-squared bishop outside the pawn chain in many lines;
- obtain structurally sound positions;
- reduce early tactical chaos compared with many 1...e5 and Sicilian branches.

### Classical: 3.Nc3 / 3.Nd2

Typical:
3...dxe4
4.Nxe4 Bf5

Then:
- ...e6
- ...Nd7
- ...Ngf6
- ...Be7
- ...O-O

Do not memorize only moves; remember the development order and breaks.

### Advance: 3.e5

Default:
3...Bf5

Then often:
- ...e6
- ...c5
- ...Nc6
- ...Qb6 when useful
- pressure d4

The important strategic idea is the ...c5 break.

### Exchange

After exd5 cxd5:
- develop naturally;
- pressure the center;
- do not fear symmetry—piece activity creates imbalance.

### Panov

Against c4 structures:
- treat the position as an isolated-queen's-pawn type;
- blockade d4;
- pressure the isolated pawn;
- beware White's active piece play.

---

## Black against 1.d4: Queen's Gambit Declined shell

1. d4 d5
2. c4 e6

Then usually:
- ...Nf6
- ...Be7
- ...O-O
- ...Nbd7
- challenge the center with ...c5 or ...e5 when prepared

The goal is not passive defense. The goal is to complete development and then strike the center.

### Against the London

Use an active setup rather than mirror passivity:
- ...d5
- ...Nf6
- ...e6
- ...c5
- ...Nc6
- ...Bd6 or ...Be7
- ...O-O

Question the d4/e3 chain with ...c5.

### Against 1.Nf3

Default:
- ...d5

If 2.d4:
- transpose to QGD structures.

If 2.c4:
- ...e6 and develop flexibly.

### Against 1.c4

Default practical shell:
- ...e6
- ...d5 when available

Aim to transpose into familiar d4/d5 structures.

---

# Part V — Opening Rules That Override Repertoire Memory

Never play a memorized move if the board makes it tactically wrong.

Opening priorities:

1. Fight for the center.
2. Develop minor pieces.
3. Secure the king.
4. Connect rooks.
5. Avoid repeated moves without a concrete reason.
6. Avoid early queen adventures.
7. Do not start a wing attack while the center is unstable.
8. Know your pawn breaks.
9. Know your worst piece.
10. Leave book when you no longer understand the position.

The correct question is not "What is move 14 of theory?"

It is:

> "What is this opening trying to achieve, and what changed on the board?"

---

# Part VI — Middlegame Plan Selection

When no tactic dominates, choose the plan by the pawn structure.

Before choosing yours, name theirs (PF4.5). In every structure below, "what the
other side is trying to do" is half the description — and a plan that prevents
their idea while advancing yours is worth two plans.

## Open center

Priorities:
- king safety;
- development;
- rook activity;
- bishops;
- tactical calculation.

Avoid slow pawn maneuvers when lines are open.

## Closed center

Priorities:
- maneuvering;
- knight outposts;
- flank pawn breaks;
- identifying which side has more space.

You can often attack on a wing because the center is less likely to open immediately—but verify breaks first.

## Isolated Queen's Pawn (IQP)

With the IQP:
- use activity;
- seek e5 or d5 piece outposts;
- consider d5 break or tactical pressure before simplification;
- avoid drifting into a passive endgame.

Against the IQP:
- blockade;
- trade active pieces;
- pressure the pawn;
- do not allow a favorable pawn break.

## Hanging pawns

With hanging pawns:
- preserve dynamic potential;
- prepare a central advance;
- avoid allowing them to become fixed targets.

Against:
- restrain them;
- provoke an advance;
- attack the resulting weakness.

## Minority-attack structure

If you have queenside pawn minority:
- advance to create a target;
- do not sacrifice king safety to do it;
- position rooks and queen to exploit the weakness after the pawn exchange.

## Opposite-side castling

Speed matters more.

Priorities:
- calculate forcing lines;
- pawn storms can be justified;
- do not waste tempi on cosmetic moves;
- compare whose attack lands first.

## Same-side castling

Be more cautious with pawn moves in front of your king.

Attack through:
- piece pressure;
- central breaks;
- files;
- sacrifices only when calculated.

---

# Part VII — Attack Rules

Do not attack merely because you have pieces pointing at the king.

Before launching an attack ask:

1. Is the center stable enough?
2. Do I have more attacking pieces than the defender has defenders?
3. Can I open lines?
4. Can I bring the queen safely?
5. Does the opponent have a central counterstrike?
6. What happens if queens are exchanged?

### Attack trigger

A serious king attack is justified when at least two of these are present:
- damaged pawn cover;
- open file/diagonal to king;
- trapped king;
- significant local piece superiority;
- strong sacrifice motif;
- restricted defenders;
- stable center.

If the attack is not ready, improve the worst attacking piece.

---

# Part VIII — Defense Rules

When worse:

1. Stop immediate tactical losses.
2. Trade the opponent's most dangerous attacking piece.
3. Seek counterplay.
4. Create practical problems.
5. Avoid unnecessary pawn weaknesses.
6. Do not simplify blindly if the resulting endgame is lost.
7. Look for perpetual check, fortress, stalemate, opposite-colored bishops, and repetition resources where relevant.

When under attack:
- count attackers and defenders;
- create luft if back-rank danger exists;
- exchange queens if it clearly kills the attack;
- return material if that ends the attack safely.

---

# Part IX — Trading Rules

## When ahead

General preference:
- trade pieces;
- keep enough pawns to win;
- remove counterplay;
- avoid exchanging into an unexpectedly drawn pawn ending.

## When behind

General preference:
- keep pieces;
- retain tactical possibilities;
- avoid a sterile simplification;
- trade pawns if it reduces the opponent's winning material, when tactically safe.

## Never use "trade when ahead" mechanically

Before every trade compare:
- resulting pawn ending;
- king activity;
- passed pawns;
- opposite-colored bishops;
- rook activity;
- tactical transition.

---

# Part X — Endgame System

When queens leave the board, do not mentally "relax." Endgames punish one tempo.

## Endgame priority ladder

1. Calculate forced tactics and pawn races.
2. Activate the king.
3. Identify passed pawns.
4. Put rooks actively.
5. Improve the worst piece.
6. Fix weaknesses.
7. Create a second weakness.
8. Convert without unnecessary pawn moves.

## King activation

In many endgames, the king changes from liability to fighting piece.

Ask:
- Can my king enter the center?
- Can I attack a pawn?
- Can I escort a passer?
- Can I take opposition?

## Passed pawns

A passed pawn must be:
- pushed when safe;
- supported;
- used to distract enemy pieces.

A distant passed pawn can be more valuable than a nearby material gain if it drags the enemy king away.

## Rook rule

Default principle:
- active rook over passive rook;
- rook behind passed pawn when practical;
- cut off the enemy king;
- use checks from distance.

## Must-master theoretical endings

Minimum technical curriculum:

1. King + queen vs king
2. King + rook vs king
3. King + pawn vs king
4. Opposition
5. Key squares
6. Basic pawn races and the square rule
7. Lucena position
8. Philidor position
9. Rook vs advanced pawn basics
10. Basic minor-piece endings
11. Wrong-colored bishop + rook pawn draw
12. Opposite-colored bishop drawing mechanisms

Do not attempt to memorize every tablebase ending. Master recurring mechanisms.

---

# Part XI — Time Management for Classical Chess

Use percentages so the system works at different time controls.

## Opening

If still in known territory:
- move efficiently;
- do not burn large blocks of time proving remembered theory again.

The instant you do not understand the position:
- stop calling it "book";
- switch to PieceFirst 7.

## Critical-position triggers

Spend extra time when:
- there is a tactical sequence;
- a pawn break changes the structure;
- a piece sacrifice is possible;
- queens may be exchanged;
- the king may become exposed;
- the position is transitioning to an endgame;
- two candidate moves lead to completely different structures.

## Clock checkpoints

A practical default:
- around move 10: preserve the majority of your time;
- around move 20: avoid having spent nearly everything;
- entering move 30+: maintain a real calculation reserve.

Exact percentages depend on increment and time control. The principle is to spend time on *critical positions*, not uniformly.

## Low-time protocol

If time becomes short, compress PieceFirst 7 to:

1. Check?
2. Opponent threat?
3. My checks/captures?
4. Worst piece?
5. Blunder scan.

That is PF2, PF3, PF5 and PF7. It drops PF1, PF4, PF4.5 and PF6 — the four
most expensive steps — and the order of what survives is not arbitrary: the
blunder scan stays last and stays mandatory, because it is the step club players
actually lose to.

## When the position resists you

If two candidates still look equal after you have spent the time you allotted,
stop calculating and choose on a rule rather than on a feeling: **play the one
that leaves more of your pieces defended and fewer of your squares weakened, and
move on.** Burning fifteen minutes on a position you were never going to resolve
loses more games than the slightly worse of two reasonable moves.

---

# Part XII — Evaluation Without an Engine

Do not ask "Who is winning?" on every move.

Ask:
- What is my worst problem?
- What is the opponent's worst problem?
- What is the most important break?
- What is the most important piece?
- Which side benefits from trades?
- Which king is safer?
- Where is the play?

A useful plan solves one of your problems while creating one for the opponent.

---

# Part XIII — Stockfish Training Protocol

Stockfish should be used for preparation and post-game analysis, not as live assistance in games where outside assistance is prohibited.

## Recommended analysis sequence

### Pass 1 — Human review

Before turning on Stockfish:
- annotate where you were uncertain;
- write your candidate moves;
- identify what you thought the opponent threatened;
- mark your intended plan.

This preserves the learning signal.

### Pass 2 — Shallow engine review

Use MultiPV 3.

Goal:
- find major tactical misses;
- identify where your candidate set omitted the best move.

### Pass 3 — Deep critical-position review

Only deeply analyze positions where:
- evaluation swings;
- you had a difficult choice;
- your plan was wrong;
- tactical lines were unclear.

### Pass 4 — Explain the difference

For every meaningful error record:

- My move
- Better move
- What I missed
- Which PF step failed
- Pattern
- Training action

Example:

| Field | Example |
|---|---|
| My move | 21.Re1 |
| Better | 21.d5 |
| Failure | PF4 BREAK |
| What I missed | Center could be closed with tempo |
| Pattern | Missed central pawn break |
| Training | 10 positions on pawn breaks |

The purpose is not to memorize Stockfish moves. It is to repair your decision process.

## What the application does for you

Passes 2 and 3 are automated. Load a finished game and the post-game report runs
the engine under a recorded analysis budget, classifies every move (Excellent /
Good / Inaccuracy / Mistake / Blunder), and tags each real mistake with the PF
step that would have caught it. Pass 4's table is filled in for you except for
the one column that matters — *what I missed* — and that column is why Pass
1 comes first and is still done by hand. Deleting Pass 1 deletes the learning
signal, which is the same reason the Commit Gate in Part XXI exists.

Two honesties about the engine's role, both load-bearing:

- **The engine is the application's adjudicator under a recorded analysis
  budget, not the truth.** The rules and the tablebases outrank it, and a
  shallow score is never rendered as an objective property of a position. A
  verdict is only meaningful together with the budget that produced it: MultiPV
  splits the search effort, so line one of three is a weaker evaluation than one
  line searched alone, and a threshold calibrated at one budget does not travel
  to another.
- **Safety is judged on whether a move changes the result**, not on centipawn
  loss. A move that keeps a won position won is safe however many centipawns it
  sheds; a move that turns "not losing" into "losing" is unsafe however small the
  number. Mate and stalemate after the move are computed from the board, not
  asked of an engine that returns no score for a position that is already
  over.

---

# Part XIV — Error Taxonomy

Tag every important error with one primary cause.

Every code below belongs to exactly one protocol step — the step that would
have caught it. The code names the pattern; the step names the habit that
failed, and **the step is what the trainer schedules on**, because a habit is
what you can practice.

| Codes | Step that would have caught it |
|---|---|
| T1, T2, T3, T5, T6, T7, T8, T9 | PF3 FORCE — the tactic was yours to find |
| T4 | PF2 SAFETY, or PF7 VERIFY if you created the hanging piece |
| T10 | PF6 CALCULATE |
| P1, P6, P7 | PF5 PIECEFIRST |
| P2, P3, P5 | PF4 BREAK |
| P4 | PF5, under the Part IX trading rules |
| P8 | PF2 SAFETY |
| P9 | PF1 RESET — the structure changed and the plan did not |
| P10 | PF4.5 PREVENT |
| E1, E2, E4, E7, E8 | PF5 PIECEFIRST, under the Part X priority ladder |
| E3, E5, E6 | PF6 CALCULATE |
| R3 | PF6 CALCULATE |
| R4 | PF1 RESET |
| R5 | PF7 VERIFY |
| R1, R2, R6 | Clock and repertoire discipline — Parts XI and V, not a board step |

## Tactical

- T1: missed check
- T2: missed capture
- T3: missed threat
- T4: hanging piece
- T5: fork
- T6: pin/skewer
- T7: discovered attack
- T8: intermediate move
- T9: back-rank motif
- T10: calculation stopped too early

## Positional

- P1: ignored worst piece
- P2: wrong pawn break
- P3: unnecessary pawn move
- P4: bad trade
- P5: weak-square concession
- P6: poor rook placement
- P7: bad minor-piece exchange
- P8: king-safety neglect
- P9: no plan after structure changed
- P10: opponent plan ignored

## Endgame

- E1: inactive king
- E2: bad rook activity
- E3: pawn race miscalculated
- E4: passed pawn mishandled
- E5: opposition/key-square error
- E6: Lucena/Philidor error
- E7: wrong exchange
- E8: unnecessary pawn move

## Process

- R1: moved too fast
- R2: spent too much time
- R3: only considered one candidate
- R4: did not inspect opponent's last move
- R5: skipped blunder check
- R6: relied on opening memory after leaving known position

## What the automatic classifier may and may not tag

The trainer tags mistakes itself, from three inputs: the position before the
move, the move you played, and the engine's preferred move. It assigns five
steps — **PF7** (your move hands material to a simple capture), **PF2**
(something was already hanging and you played elsewhere), **PF3** (the best move
was a check or a capture and you played neither), **PF6** (a forcing move was
played, but the wrong one), and **PF5** (no material at stake: a quiet move that
made the position worse, which is exactly what the worst-piece step is for).

It never assigns **PF1**, **PF4** or **PF4.5**, and that is a decision rather
than a gap. Failing to notice what changed, missing a pawn break, and ignoring
the opponent's plan are all real errors, but none is decidable from one position
and one engine line, and a classifier that guessed at them would poison the
queue it exists to steer. Those three steps are trained by dedicated drills
instead of by error frequency — so when you see one in Pass 1, tag it by hand.

Your training should be driven by error frequency, not by random content.

---

# Part XV — Training System

> **The models below are the shape of a session, not the way you choose one.**
> In the application you give a minute budget and the queue is built for you:
> the warm-up, then reviews that are due, then drills on your own weakest step,
> then new material, fitted to the time. Part XXI describes it. The value of the
> models here is that they tell you what a balanced hour looks like when you are
> working from a board and a book, and they are the specification the queue
> builder was written against.

## The 60-minute model

A balanced session:

- 20 min: calculation/tactics
- 10 min: endgames
- 10 min: repertoire recall
- 15 min: annotated master game or your own game
- 5 min: error-log review

## If only 20 minutes

- 10 min tactics/calculation
- 5 min one endgame mechanism
- 5 min review one previous error

## Weekly

Play at least one game slowly enough to use PieceFirst 7.

Afterward:
1. human analysis;
2. Stockfish analysis;
3. classify errors;
4. extract 3–5 positions;
5. retry those positions later without the engine.

---

# Part XVI — Opening Study Method

Do not memorize openings as a string of SAN moves.

For every repertoire branch store:

- tabiya position;
- pawn structure;
- best piece placement;
- bad piece;
- main pawn break;
- opponent's main plan;
- tactical motifs;
- favorable endgame;
- unfavorable trade.

Use move memorization only to reach understood positions.

The repertoire in Part IV resolves to **fourteen** such cards, and those resolve
in turn to **five** pawn structures — two of which you learn from both sides of
the board, because the repertoire hands you the French chain and the isolated
queen's pawn as White and as Black. That coupling is the design: you are not
learning fourteen openings, you are learning five structures and fourteen routes
into them. The cards are Tier 5 of the curriculum and the structures are Tier 4;
see Part XX.

---

# Part XVII — One-Page Over-the-Board Card

## After every opponent move

**RESET**
- What changed?

**SAFETY**
- Check?
- Mate threat?
- Hanging piece?
- New tactic?

**FORCE**
- Checks
- Captures
- Threats

**BREAK**
- Is there a necessary pawn break?

**PREVENT**
- What do they want next?
- If they had a free move, what would it be?

**PIECEFIRST**
- What is my worst piece?
- What is its best realistic square?

**CALCULATE**
- 2–4 candidates
- opponent's best reply
- evaluate resulting position

**VERIFY**
- Their checks?
- Their captures?
- Their threats?
- Is my move tactically safe?

## Position questions

- Who has safer king?
- Who has better pieces?
- What pawn break matters?
- What weakness is attackable?
- Who benefits from exchanges?
- Where should the game be played?

---

# Part XVIII — What "Perfect" Means Here

No human-usable system can guarantee victory from the initial position against every opponent.

PieceFirst 7 instead seeks practical perfection in process:

- never skip threat detection;
- never skip tactical candidates;
- never make a plan without reading the pawn structure;
- never leave a bad piece bad without a reason;
- never trust an engine move you cannot explain;
- never repeat the same error without training the underlying pattern.

The system becomes stronger as your personal error database grows.

---

# Part XIX — Machine-Readable Architecture

The system ships as a browser application: React and Vite, no backend, no
account, and **no API key required for anything in the curriculum**. The engine
is Stockfish 18 compiled to WebAssembly and it runs on the learner's own
machine, which is what makes the whole thing work offline and what makes a
corpus of nearly nine hundred positions free to grade.

## Where the system lives

| Concern | File |
|---|---|
| The human system | `docs/PF7/PieceFirst_7_Handbook.md` — this file |
| The over-the-board card | `docs/PF7/PieceFirst_7_Card.txt` |
| Build order of record | `docs/IMPLEMENTATION-PLAN.md` |
| **The 99 items** | `src/data/curriculum.js` |
| **The 895 positions** | `src/data/curriculum-positions.js`, merged from six sources |
| The repertoire, as SAN lines | `src/data/tabiya.js`, replayed by `src/lib/tabiya.js` |
| Spaced repetition (FSRS-6) | `src/lib/srs.js`, `src/lib/srs-db.js` |
| The daily queue | `src/lib/session.js` |
| The error log, and the loop back to the queue | `src/lib/pf-error-log.js` |
| The one adjudicator | `src/pf/verdict.js` |
| The protocol readout | `src/pf/readout.js` |
| The verification gate and its certificates | `scripts/verify-drills.js`, `src/pf/drill-certificates.json` |

Two earlier sketches are superseded and kept only as historical artefacts.
`piecefirst_coach.py`'s job is done by the in-application post-game report, and
`piecefirst_repertoire.json`'s job is done by `tabiya.js` — which stores SAN
lines rather than hand-written FENs, so the moves and the position they produce
cannot drift apart. There is no `piecefirst_config.json` and no
`requirements.txt`.

## The rule that keeps this file honest

**No curriculum content is duplicated into this handbook.** Nothing here lists
the 99 items, and no position, solution, or rating appears in these pages. One
source of truth per fact — and where a rendering of the curriculum is wanted, a
printable book or an EPUB or a wall chart, it is **generated** from
`src/data/curriculum.js` and `src/data/curriculum-positions.js` rather than
typed out.

That rule was not adopted on principle. It was adopted because the alternative
was tried in miniature and failed inside two weeks: this handbook described a
seven-step protocol for a fortnight after the application had eight, and there
was no mechanism that could have noticed.

## Verification: no generated position ships without a certificate

- `npm run verify:drills` is structural and engine-free, and runs in CI on every
  push: legal FEN, replayable solution, the correct shape for each position type,
  and every answer key that can be **proved** from the board rather than
  searched. It currently passes **895 of 895**.
- `npm run certify:drills` is the engine layer. It runs on a developer machine
  and commits `src/pf/drill-certificates.json` — **599 certificates** today —
  so CI can require a current certificate without repeating the search. Each one
  records the full analysis contract: engine build and version, the time and
  depth bounds, MultiPV, non-default options, score perspective, mate handling,
  and every threshold applied. A certificate you cannot reproduce is not a
  certificate, so changing any field of the contract invalidates all of them by
  design.
- `npm run verify:endgames` is the original endgame gate, **94 of 94**.

The gate has earned its keep. On its first full run it rejected eleven
hand-curated puzzles whose solutions are illegal in their own positions, one
opening line that ends on the opponent's move, and one position in which the
side that has just moved is left in check — which `chess.js` will happily load
and generate moves for, and which Stockfish answers with `bestmove (none)` and a
meaningless `0.00` that sails through a naive check as a pass. Those entries are
filtered rather than edited: the intended idea behind a broken position is a
guess, and a guessed puzzle is exactly what a verifier exists to keep out.

---

# Part XX — The Curriculum: Ninety-Nine Items

The handbook above is the process. This is the content it retrieves, and the
single most important fact about that content is that **you can put a number on
it, and the number is under a hundred.**

The overwhelm that sends club players in circles is a curriculum-design problem,
not a knowledge problem. Chess literature is written for an audience that
includes professionals, so it presents the professional's volume — and below
roughly 2000 essentially no game is decided by opening theory. Games are decided
by hanging pieces and missed one-movers. The correct response to "there is too
much to learn" is therefore not to learn faster. It is to delete most of the
curriculum and drill the remainder until it is automatic.

## The bound

| Tier | Content | Items | Positions each |
|---|---|---|---|
| 0 | The protocol itself | 1 | a five-rung ladder |
| 1 | Tactical motifs | 42 | ~6 |
| 2 | Named mating patterns | 16 | ~4 |
| 3 | Must-know endgames | 18 | ~3, played out |
| 4 | Pawn structures | 8 | a card and a play-out |
| 5 | Opening tabiya cards | 14 | a card and a line |
| | **Total** | **99** | |

Those counts are not an aspiration. They are asserted by `curriculum.test.js`,
which fails if a tier gains or loses an item, and by a test that fails if any
item has no drill content. The list itself is in `src/data/curriculum.js` and is
deliberately not reproduced here.

Four things worth knowing about the shape:

- **Tier 1 is where rating actually moves**, and each item needs three kinds of
  position, not one: positions where *you* execute the motif, positions where the
  *opponent* threatens it — the PF2 half that most training skips entirely —
  and a near-miss where the pattern is on the board and does not work. That third
  kind is discrimination, which is the half of the skill a labeled puzzle does
  for you.
- **Tier 3 is the most completable tier in chess.** Endgame knowledge is finite,
  concrete, verifiable, and once known it never rots. Capablanca's advice to
  study endgames before openings is this ordering, arrived at for the same
  reason.
- **Tiers 4 and 5 are stored as SAN lines, not positions**, so there is no
  hand-written FEN to drift out of step with the moves that produce it.
- **Tier 5 comes last and is smallest, deliberately.** Fourteen cards, each a
  position around move eight to twelve plus its plans, and every card resolves
  into one of the five structures of Tier 4.

## The order that beats overwhelm

The order matters more than the content, because each phase has to be
*finishable* and has to end in a visible completion.

| Phase | Weeks | Focus | Why here |
|---|---|---|---|
| 0. Ground floor | 1-2 | The protocol, the blunder-check habit, the three basic mates | Tiny and completable. You end week two having finished something, and never lose to a basic mate again |
| 1. Pattern engine | 3-12 | Tiers 1 and 2 under spaced repetition | The highest return in chess. This is where rating moves |
| 2. Solid ground | 8-18 *(overlapping)* | Tier 3 endgames | Concrete and verifiable. Overlaps Phase 1 on purpose: endgame study is a rest from tactics, not a competitor for the same hour |
| 3. Understanding | 12-26 | Tier 4 structures, played out against the engine | Only meaningful once you have stopped hanging pieces. Before that, plans are irrelevant |
| 4. Openings | 20+ *(ongoing)* | Tier 5 cards | Last. By now each card is only a route into a structure you already know |

Two rules make this work:

1. **Do not start Phase 4 early.** The urge to fix your opening is nearly always
   misdirected anxiety about losing, and you are not losing because of your
   opening.
2. **Phases overlap; tiers do not restart.** Once an item enters spaced
   repetition it stays there forever at expanding intervals. Nothing is ever
   finished and dropped.

## Honest expectations

- Phases 0 through 2 are roughly **six months at thirty to forty-five minutes a
  day.** That is the realistic window for tactics and endgames to become
  automatic. Anyone promising faster is selling something.
- Almost all of the early gain comes from Tier 1, Tier 2, and the blunder-check
  habit. Tiers 4 and 5 are what make chess *comprehensible* and enjoyable, but
  they are not what moves a rating first.
- **This system is not novel and does not try to be.** It is a compression of
  consensus pedagogy, and that is an asset rather than a disappointment: the
  consensus is the consensus because it survived a century of testing. What is
  genuinely rare is a presentation of it that is bounded, sequenced, personally
  scheduled, and closed-loop against your own errors.
- **The repertoire in Part IV is an all-slow repertoire.** It is sound and
  low-memory, and it will leave you weaker in sharp open positions than in quiet
  ones. Compensate deliberately in Tier 1: do not let the repertoire narrow your
  tactical diet. The Advance Caro-Kann is also more concrete theory than its
  low-theory billing suggests.

Full design argument, including the reasoning behind every count above:
`git show pre-coach-pivot:docs/PF7/LEARNING-SYSTEM.md`.

---

# Part XXI — The Trainer: How the Protocol Is Engrained

A protocol you have read is not a protocol you run. This part records how each
step gets its practice, because several of the mechanisms are counter-intuitive
and one of them is the difference between the system working and not.

## The mechanism that matters most

**A completion tracker is not a memory system.** Marking a puzzle "solved" and
never showing it again is the exact opposite of engraining. Every item is
therefore scheduled by **FSRS-6** — per item a stability, a difficulty, a due
date and a review log, graded again / hard / good / easy — and content sits on
top of that. Build order is not negotiable at this one point: a large curriculum
on top of a binary solved-or-not tracker teaches nothing, however good the
content is.

## One session

You give a number of minutes. The queue is then decided for you, which is the
feature that actually kills overwhelm, because it replaces "what should I study
today?" with a list:

1. **The warm-up** — three to ten recognition reps on PF7 and PF2 at the head
   of the session, sized by your own error tally and skippable in one click.
   Warm-up reps are never graded: it is the same item every day, and feeding it
   to the scheduler would flatten that item's schedule to nothing.
2. **Reviews that are due.**
3. **Items on your weakest protocol step**, read from the error log.
4. **New material**, if its prerequisites have been learned.

An item shows a rotating window of its positions rather than all of them —
some items have forty-two — and the rotation is keyed to your own review count,
so it is stable across machines and never random.

## One drill per kind of question

Twelve position types, each asking a different question:

| Type | The question |
|---|---|
| `puzzle` | Find the move |
| `line` | Play the opening line |
| `endgame` | Play it out against the engine to a result |
| `structure` | Play the structure out, with plan checkpoints before the engine replies |
| `card` | Recall the plans — the break, the best piece, the bad piece, the favorable endgame, the trade to avoid |
| `blundercheck` | Is this move safe? |
| `scan` | Click the one square that qualifies |
| `sweep` | Click **every** square that qualifies |
| `protocol` | Walk all eight steps on one position |
| `completion` | Seven steps are answered; you supply the eighth |
| `stepdrill` | One step alone, multiple choice |
| `cue` | Which step decides this position? |

Three of these deserve their reasoning stated:

- **`sweep` is how PF2 finally got a dedicated drill.** Click the piece and you
  train "find a hanging piece"; click every square that qualifies and you train
  the *sweep*, which is the actual habit. Partial credit, and a wrong click
  costs as much as a miss — otherwise clicking every square scores full marks.
  A sweep with fewer than two answers is refused, because it is a `scan` wearing
  a sweep's prompt and it would teach stopping after the first click.
- **`scan` and `sweep` answer keys are proved from the board, never searched.** A
  deterministic legal-board rule generates the key and the engine may only
  *reject* an unsound target. That is what makes thousands of recognition reps
  free, offline and reproducible — and it is why semantic prompts like "the
  piece doing all the defending" are not generated at all rather than guessed
  at.
- **These drills are untimed.** Latency is recorded as telemetry and reported as
  your own median, and it is not allowed to affect scheduling. A new pattern is
  drilled slowly first, and a timer on it would train guessing.

## The protocol itself, as a ladder

Tier 0 is one item and stays one item, but reading eight questions once on an
unfamiliar position gave PF1 through PF6 none of the practice PF7 gets from its
blunder-check reps. So its content is five rungs, per step: a fully answered
**worked example**, a **completion** with one step blanked, a **step drill** on
that step alone, **speeded reps**, and finally an **unlabeled** position where
you are not told which step applies.

Two details are the interesting ones. A blunder check runs every third position
through the ladder rather than waiting behind it, so **every sitting has a PF7
rep in it** — thirty ladder positions with no blunder check would be a
fortnight without practicing the step club players actually lose to. And a
completion carries no "correct" move: the claim a completion makes is about the
eight questions, and requiring one right move on a quiet strategic position
would mark you wrong for playing a perfectly good alternative.

**The scaffold fades.** The per-step hints and the filled-in answers are stage
one and two content, because guidance that helps a novice harms someone who has
internalised the procedure. Stability sets the default stage, but the trigger is
demonstrated performance on unlabeled reps, read over a window of the last ten
— not a lifetime tally, which stops responding, so that after fifty passes a
bad week could not move it.

## The Commit Gate

Optional, and off by default pending one instrumented pilot: with it on, Analyze
and Best Move **ask what you would play before showing the answer.** This is
Part XIII's Pass 1 enforced at the moment it matters. Without it, a hint button
is only an answer key.

Predicting can never move a piece. You type a candidate, it is parsed against a
frozen snapshot of the position, and the module owns no board — a ghost piece
on the live board would be one state bug away from playing your prediction for
real. Skipping is one click, and a skip is recorded as a real row, because a
store that only kept answers could not measure the skip rate, which is the
number the pilot exists to find out. The gate also costs no latency: the search
starts before the question appears, so the gate spends a wait that was already
there.

The reason you give for your move does **not** change the grade of the move.
Move accuracy and explanation accuracy are two different traces, and several
reasons may be defensible for the same move; a wrong reason schedules the
concept sooner instead.

## The readout

Eight one-clause lines answering the eight steps, on demand, for any position.
Every line is either an engine candidate list or a board detector — **there is
no language model on the path** — and *"nothing obvious"* is a real answer that
the readout is allowed to give.

## Difficulty, and the stretch rep

Each step carries its own puzzle-difficulty band, which walks a staircase: up
fifty points after four consecutive correct answers, down fifty on any miss.
That rule settles near 84% success, which is where the training is supposed to
sit, and it needs no model fitting to get there. One position in eight is drawn
about two hundred points above the band and badged **Stretch**, with the framing
said out loud: it is above your level, and missing it costs nothing — no band
change, and no penalty to the schedule.

Two limits worth stating plainly. The imported corpus bottoms out around rating
800, so a learner below roughly 1150 cannot be served down to their own level.
And PF3 is the only step with enough rated content today for its band to move
much. The number shown is labeled **puzzle difficulty**, never a rating.

## The map, and the locks

All 99 items are listed with their state — new, learning, young, mature —
because a bounded curriculum is motivating only if the bound is **visible**.
Items the scheduler is not yet willing to offer carry a padlock and one sentence
naming what opens it and how far away it is, derived from the same predicate the
queue gates on, so the map and the queue cannot disagree.

The lock is informational. Every row stays drillable by hand, because a
curriculum that refuses to show you something is a cage.

## The closed loop

This is the part no commercial product will ever do for you personally.

Finish a game, analyze it, and each mistake is tagged with the protocol step
that would have caught it (Part XIV). Those tags accumulate across every game
you play, and the tally **reorders tomorrow's queue** and sizes tomorrow's
warm-up. Frequency-driven training, exactly as Part XIV prescribes, running by
itself.

The cold-start order — PF7, then PF2, then PF3, then PF6 — is a prior, not a
permanent rule. Once your own tally has mass, it sets the weights.

## What is not built yet

Stated so this part does not read as a finished inventory: `compare` drills (the
same position with a stronger move, a recovery and a near-miss beside each
other), the personal deck that returns your own Tuesday blunder on Thursday with
your own move as one of the candidates, and recurrence escalation. Sequence and
status: `../IMPLEMENTATION-PLAN.md`.

---

# Part XXII — Sources and Technical References

Stockfish 18:
https://stockfishchess.org/blog/2026/stockfish-18/

Stockfish downloads:
https://stockfishchess.org/download/

Stockfish advanced topics / Syzygy:
https://official-stockfish.github.io/docs/stockfish-wiki/Advanced-topics.html

python-chess engine API:
https://python-chess.readthedocs.io/en/stable/engine.html

Lichess open database:
https://database.lichess.org/

Lichess opening explorer:
https://lichess.org/opening

Lichess practice:
https://lichess.org/practice

FIDE Laws of Chess:
https://rcc.fide.com/fide-laws-of-chess_fulltexthtml/

FIDE Handbook, Article 11.3 restrictions on notes/electronic devices during play:
https://handbook.fide.com/chapter/e012023

## Used directly by the application

Lichess puzzle database (CC0) — the source of the imported tactical and mating
positions:
https://database.lichess.org/#puzzles

FSRS, the spaced-repetition scheduler transcribed in `src/lib/srs.js`:
https://github.com/open-spaced-repetition/py-fsrs

FSRS algorithm notes and parameter reference:
https://github.com/open-spaced-repetition/fsrs4anki/wiki

`chess.js`, which does all move generation, legality and detector work:
https://github.com/jhlywa/chess.js

Stockfish source and WebAssembly builds, as shipped in the browser:
https://github.com/official-stockfish/Stockfish
