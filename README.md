<div align="center">

# ♟️ PieceFirst Chess

### A chess coach that asks before it tells

[![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=white)](https://react.dev)
[![Stockfish](https://img.shields.io/badge/Stockfish-18-008000?logo=chess&logoColor=white)](https://stockfishchess.org)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![Engine: Stockfish GPL-3.0](https://img.shields.io/badge/Engine-Stockfish%20GPL--3.0-008000.svg)](THIRD-PARTY-NOTICES.md)

</div>

> **🚧 Being rebuilt.** PieceFirst is changing from a collection of puzzles, drills and trainers
> into one thing: a coach for full games. **So far** the coach asks questions before each move,
> challenges serious mistakes before they are played, and says at once why a move was good or bad.
> It can read everything aloud, and it remembers what you miss: it asks about that more, and reviews
> each game. See the
> [plan](docs/IMPLEMENTATION-PLAN.md).

## The idea

Puzzles tell you there is something to find. Real games do not. That is why players who solve
puzzles well still hang pieces: nobody taught them what to look at when nothing is announced.

PieceFirst trains that in the only place it matters, a full game:

1. **The coach asks.** Before each of your moves, one to three short questions about the position
   in front of you: *Which of your pieces are in danger? What is their best reply to that?*
2. **You decide.** Propose a move and, if you like, say why.
3. **The coach responds right then**, on screen and out loud. If the move is a serious mistake,
   it asks you to look again before you play it. You can always play it anyway.

After the game you get the three moments that mattered and one thing to work on. The next game
asks more about whatever you keep missing.

No puzzles, no lessons, no streaks. The full definition is in the [PRD](.dev/PRD.md).

## The questions

They come from the [PieceFirst 7 protocol](docs/PF7/PieceFirst_7_Handbook.md):

| Step | Question |
|---|---|
| **PF1 · Reset** | What did their last move change? |
| **PF2 · Safety** | Is anything of mine in danger? |
| **PF3 · Force** | What checks, captures and threats do I have? |
| **PF4 · Break** | Is there a useful pawn break? |
| **PF4.5 · Prevent** | What do they want to do next? |
| **PF5 · PieceFirst** | What is my worst piece, and where does it belong? |
| **PF6 · Calculate** | Which of my two to four candidates is best? |
| **PF7 · Verify** | If I play this, what can they do to me? |

## Private and free by design

Everything runs in your browser, including Stockfish 18. There is no account and no server, and
your games stay on your device. The coach will not need an API key. It can speak with your computer's
voice, or with a free natural one that runs on your graphics card after a 330 MB download.
An OpenAI or Gemini key will be optional, for asking free-form questions.

## Run it

Requires Node.js 20.19 or later (22.12 or later on the 22 line).

```bash
git clone https://github.com/eputnam77/PieceFirstChess.git
cd PieceFirstChess
npm install
npm run dev        # http://localhost:5173
```

| Command | Does |
|---|---|
| `npm run test:run` | Run the tests |
| `npm run test:e2e` | Play real games in a browser |
| `npm run lint` | Check the code |
| `npm run build` | Build for production, served from `/PieceFirstChess/` |

[The deploy workflow](.github/workflows/deploy.yml) checks and builds every pull request and every push
to `main`. It can also publish the game to GitHub Pages, but that is off for now. To go live:

1. On the **Actions** tab, enable workflows if GitHub asks.
2. In **Settings > Pages**, set **Source** to **GitHub Actions**.
3. In **Settings > Secrets and variables > Actions > Variables**, add `PUBLISH_PAGES` with the value `true`.
4. On the **Actions** tab, run **Deploy to GitHub Pages** on `main`, or push to `main`.

The game will be at `https://eputnam77.github.io/PieceFirstChess/`, open to anyone. After that, every
push to `main` publishes. The coach's voice starts off there; the speaker button turns it on.

To stop publishing, delete the variable. To take the site down, unpublish it in **Settings > Pages**.

## The previous version

The puzzle, drill and 99-item curriculum app is preserved at the `pre-coach-pivot` git tag.

## License

**MIT.** See [`LICENSE`](LICENSE).

© 2026 Eric Putnam: PieceFirst
© 2026 Shudipto Trafder: [Chess King](https://github.com/Iamsdt/chess), the project this began as a fork of

**The engine and part of the natural voice are not MIT.** This project redistributes Stockfish, unmodified, under the GNU General
Public License v3. It runs as a separate Web Worker. Attribution, checksums and the source offer
are in [`THIRD-PARTY-NOTICES.md`](THIRD-PARTY-NOTICES.md); the license text ships with the engine
at [`public/stockfish-LICENSE.txt`](public/stockfish-LICENSE.txt).
