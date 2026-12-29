# PieceFirst: Product Requirements

**Version:** 2.0 · **Date:** 2026-12-28 · **Status:** Approved direction, not yet built

Build order lives in [`docs/IMPLEMENTATION-PLAN.md`](../docs/IMPLEMENTATION-PLAN.md).

> **Version 1 is retired.** The previous 88-section PRD described a puzzle, drill and
> curriculum app. Read it with `git show pre-coach-pivot:.dev/PRD.md`. Older code comments
> cite it by section (for example "PRD §83.3"); those numbers refer to version 1, not to
> this document.

---

## 1. The product

**Play a full game. Before each of your moves, the coach asks what you see. You decide.
The coach responds right then, in text and out loud.**

That is the whole product. PieceFirst does not teach through puzzles, drills or lessons.
Every question is about the position you are actually in, in a game you are actually playing.

### The problem

Many players know the rules and can solve a puzzle once told a tactic exists. In a real game
nobody tells them. They do not know what to look at, so they miss hanging pieces and simple
threats. Puzzles do not train that, because a puzzle announces that there is something to find.

### The user

A beginner to intermediate player who learns by repetition and wants a better thinking habit,
not more theory. The first user is the author.

### The goal

The learner asks the coach's questions without the coach. Success is needing it less.

---

## 2. Principles

1. **Ask before telling.** The coach never gives an answer the learner has not had a chance to find.
2. **The learner decides.** The coach can challenge a move. It cannot refuse one.
3. **Only claim what can be proved.** An answer is marked wrong only when the board or the
   engine shows it is wrong. Otherwise the coach offers an opinion and says so.
4. **Keep the game moving.** Short questions, short feedback, one click to skip.
5. **Free, offline, private.** Everything works without an account, a key or a network.
6. **One thing.** A feature that does not improve a coached game does not go in.

---

## 3. A coached turn

```
opponent moves -> READ -> ASK (1-3) -> CHOOSE move + why -> CHECK
                                          ^                  | mistake/blunder
                                          +---- CHALLENGE <--+
                                                  | fine, or "play it anyway"
                                                PLAY -> FEEDBACK -> opponent moves
game over -> DEBRIEF
```

| Stage | What happens |
|---|---|
| **Read** | The engine and the board detectors study the position. The learner sees nothing |
| **Ask** | One to three questions, chosen for this position and this learner |
| **Choose** | The learner proposes a move by dragging, clicking or typing. It appears as an arrow. A one-tap reason is optional |
| **Check** | The coach prices the proposal against the best move |
| **Challenge** | Only for a mistake or blunder. See §5 |
| **Play** | The move is made on the real board |
| **Feedback** | One or two sentences: how good it was, why, and the better move if there was one |

### Requirements

- **A proposed move never changes the game.** Only Play does.
- **Nothing leaks before Play.** Best-move arrows, threat warnings and move verdicts stay hidden
  while the learner is thinking. The win bar keeps the result of their last move: it never shows
  the position they are thinking about, or a move they have only proposed.
- **At least one question every turn, at most three.** The PF7 question asked after a proposal
  counts toward the three. Two exceptions: with only one legal move there is nothing to ask, and
  PF6 counts as one question though it has a part for each candidate.
- **Skip is always one click** and is recorded as a skip, not as a wrong answer.
- **Games are untimed.** Clocks and questions work against each other.
- **Play as White or Black** against Stockfish or the built-in minimax engine, at easy, medium or hard.
- **A game survives a reload**, resuming at the learner's current turn.

---

## 4. The questions

The questions come from the PieceFirst 7 protocol
([handbook](../docs/PF7/PieceFirst_7_Handbook.md)). The learner absorbs the protocol by
answering it in real games.

| Step | Example question | Answered with | Checked against | Marked right/wrong? |
|---|---|---|---|---|
| **PF1 Reset** | What does their last move attack? | Squares | Board | Yes |
| **PF2 Safety** | Which of your pieces are in danger? | Squares, or "none" | Loose-piece detector | Yes |
| **PF3 Force** | Which checks and captures do you have? | Moves | Legal moves | Yes |
| **PF4 Break** | Is there a pawn break? | Move, or "none" | Break detector | No, advice |
| **PF4.5 Prevent** | If they moved again now, what would they play? | Move | Opponent-threat detector | No, advice |
| **PF5 PieceFirst** | Which piece needs improving most? | Square | Worst-piece ladder | No, advice |
| **PF6 Calculate** | Name two or three candidates. What is their best reply to each? | Moves | Engine | Yes, within a tolerance |
| **PF7 Verify** | You want Nxe5. What can they do to you? | Move | Engine | Yes, within a tolerance |

**PF6 is where the coach goes through each possible move.** The learner names the candidates
and the coach asks about them one at a time.

A learner who is already sure is never held up: after naming one move they can go with it, and it is
proposed like any other.

"None" is a real answer and is often the correct one.

**Plain words are welcome.** Every question can be answered in words, such as "my queen", "knight takes
pawn" or "they might take my queen", and any reason for a move can be typed. The coach judges words only when they clearly match a legal
move. Otherwise it shows them beside the facts, without a verdict.

**PF7 is judged after the move, not before.** Saying whether the learner saw the right reply would
say how good the move is while they can still change it.

### Choosing what to ask

- **Relevant:** the step has something to say about this position.
- **Personal:** steps the learner often misses come up more.
- **Varied:** avoid repeating the last couple of turns' questions.
- **Useful:** pawn breaks come up rarely, because the advice is general.

Critical moments get more questions. A moment is critical when the learner is in check, has
loose material, has one move clearly better than the rest, or has just been handed a mistake.

**The number of questions must not give the answer away.** Some quiet turns also get two or
three, so that a third question does not mean "there is a tactic here".

### Give me a clue

A learner who is stuck can ask for one of two kinds of help. The first is a clue. The coach highlights three pieces worth a look, each with a fact about
it, such as "can give check". One has the best move, but the coach never says so for a piece, names no
moves, and shows no scores. It is on offer from the start of the turn until a
move is proposed, but only on request, because scanning the board is the skill. Asking during a question
skips that turn's remaining questions, so the pieces can't answer them. "Hide"
puts the highlights away; asking again that turn shows the same three.

### Show best moves

The second is the answer: up to three moves within half a pawn of the best, each marked "best" or "good", with a
reason when there is one that can be proved. They are drawn on the board and listed in the coach panel.

- **Only on request**, at the same times as the clue. Asking during a question skips the rest.
- No scores are shown. The learner still makes the move and says why.
- A move the coach shows is never one it would then challenge.
- It is saved with the turn. A move that was looked up is not counted as found, and the review says how often
  each kind of help was used, next to the game before.

Ratings on hover were considered and left out: sweeping the pieces for the best number would replace
the thinking the questions are for.

---

## 5. The challenge

When the proposed move is a **Mistake or Blunder** (more than 1.5 pawns worse than best), the
coach speaks up before it is played.

| Attempt | The coach |
|---|---|
| First | Asks a guiding question from the step that was missed: *"Before you play that, what can their bishop take?"* |
| Second | Points at the piece or square that matters |
| Third | Lets the move stand and explains it after it is played |

- **"Play it anyway" is available every time.**
- The coach never names the best move before Play, unless the learner asks to see it.
- **The first proposal is what counts** for the learner's record. The retry is saved too.
- Inaccuracies are not challenged. They are mentioned in the feedback.
- No challenge when the move does not change the outcome. Going from completely winning to
  still completely winning is not a blunder.
- **Losing badly is not a reason to stop.** Even then, a move that loses a piece or allows mate is
  challenged if there was a better one. Beginners do come back, and the habit matters most here.

---

### Explaining a move

Feedback says **why**, not only what: what the better move does ("it forks the king and rook", "it
wins a knight") and what the played move allows. A claim about winning material is made only when
the evaluation agrees with it. A chess term is explained the first time it is used.

---

## 6. Voice

The coach speaks its questions, challenges and feedback, and says the opponent's move. It uses the
computer's own voice, or a more natural one (Kokoro) that is free and runs on the learner's graphics
card after one download.

- The voice starts on, except on the public github.io site, where it starts off. The choice is remembered.
- Moves are spoken as words: `Nxf3+` becomes "knight takes f3, check".
- Everything spoken is also on screen. Voice is never the only channel.
- Mute, speed and "say it again" are always within reach.
- Answering or skipping stops the current sentence.
- If the browser has no speech support, the app works silently and says why once.
- Voices that would send the text to the browser's maker are never used.
- The natural voice is offered only where it can keep up.

Speaking *to* the coach is out of scope for now.

---

## 7. Memory and debrief

Every turn is saved on the device: the questions asked, the answers or skips, the first
proposal, the final move, its cost, and the protocol step that would have caught a mistake.

This is used for exactly two things:

1. **Steering questions.** Recent misses raise the odds of that step being asked.
2. **The debrief.** After a game: the three moments that mattered most, how the learner did on
   each protocol step, and **one** thing to focus on next game. Clicking a moment shows that
   position on the board.

The next game opens by restating that focus.

---

## 8. Optional AI

Without AI the product is complete: Stockfish and the built-in coach run offline. With it, the
learner can type a free-form question to the coach about the current position. Ways to connect:

- **An API key** from Anthropic, OpenAI or Google. Billed by use, separately from any subscription.
- **A ChatGPT Plus or Pro plan**, if a trial shows it works. OpenAI allows this for open-source
  projects and personal projects that run locally, so not for the hosted copy.
- **Not a Claude plan.** Anthropic does not let other apps use Claude subscriptions.

- Stockfish and the board decide what is true. AI only explains it.
- AI never grades an answer, picks a question or moves a piece.
- **Before the learner has moved, the AI is not sent the engine's best move or evaluation**, so
  it cannot repeat them.
- The key stays in the browser and is sent only to the chosen provider.

---

## 9. Screen

One screen: the board, the coach panel, a graph of your chance to win, and a compact move list. The top bar holds New Game,
Games, and Settings. It also shows who is playing: your color and
captures, and the opponent, its estimated rating and its captures. There are no modes.

---

## 10. Privacy

Games and training records live in the browser. No account, server or analytics. Data leaves
the device only for optional AI questions. Games can
be exported as PGN and all training data can be deleted from settings.

---

## 11. Not in this product

Puzzles, drills, lessons, opening or endgame trainers, spaced repetition, a curriculum, clocks,
two-player games, starting from a custom position, streaks, points, rating the learner, accounts,
multiplayer, and voice input.

---

## 12. How we know it works

| Measure | Why |
|---|---|
| Blunders proposed per 100 moves (first proposal, before any challenge) | The skill itself. It should fall |
| First-try correct answers, by protocol step | Shows which habits are forming |
| Skip rate | High means the questions are annoying or poorly chosen |
| Median time per turn | Shows whether a full game stays playable |
| Games finished ÷ games started | The simplest sign that it is worth using |

There are no targets yet. The first ten games set the baseline. Compare games played at the same
opponent and strength.

**First checkpoint:** three full games once questions exist, then adjust how many are asked
before building anything else.
