# Third-party notices

PieceFirst Chess is distributed under the MIT License (`LICENSE`). It bundles
and redistributes third-party work that carries its own terms. This file is the
attribution required by those terms.

Two components need more than a one-line credit, because they are actually
**redistributed** to every visitor rather than merely used at build time:

| Component | License | Redistributed? |
|---|---|---|
| Stockfish (as `stockfish.js`) | **GPL-3.0** | Yes — served from `public/` |
| Lichess puzzle database | **CC0-1.0** | Yes — derived positions in `src/data/` |

---

## 1. Stockfish — GNU General Public License v3

### What is redistributed

| File | SHA-256 |
|---|---|
| `public/stockfish-18-lite-single.js` | `2278005057f381491f1c9bb3e44c9f5920b3a00bef9759e33cc6582769a1f1fe` |
| `public/stockfish-18-lite-single.wasm` | `a8fbc05ec6920b56d7485826dcb02c5ffd2826bcbf751cf973046f237a9096f1` |

Both files are served unmodified at the deployed site's base path, and are
loaded as a Web Worker by `src/lib/stockfish.js`.

### Provenance

- **Stockfish** — the chess engine.
  Copyright (c) T. Romstad, M. Costalba, J. Kiiski, G. Linscott and other
  contributors. <https://github.com/official-stockfish/Stockfish>
- **Stockfish.js 18** — the WebAssembly port that is actually shipped here.
  Copyright (c) 2026, Chess.com, LLC. <https://github.com/nmrugg/stockfish.js>
- **NNUE evaluation network** `nn-9067e33176e8.nnue`, embedded in the `.wasm`.
  By Linmiao Xu (linrock).
  <https://tests.stockfishchess.org/nns?network_name=nn-9067e33176e>

These credits are also carried in the header comment of the shipped
`stockfish-18-lite-single.js` itself, which has been preserved intact as GPL-3.0
§4 requires.

### These are verbatim, unmodified copies

The two files in `public/` are **byte-identical** to `bin/` in the npm package
`stockfish@18.0.5`, which is a direct dependency in `package.json`. Verify it:

```bash
npm install
cmp public/stockfish-18-lite-single.js   node_modules/stockfish/bin/stockfish-18-lite-single.js
cmp public/stockfish-18-lite-single.wasm node_modules/stockfish/bin/stockfish-18-lite-single.wasm
```

No patch, recompile, or repack has been applied. This project therefore
redistributes Stockfish under GPL-3.0 §4 (verbatim copies) rather than §5
(modified versions), and has no modifications to disclose.

### License text

The full GNU General Public License v3 accompanies the binary at
**`public/stockfish-LICENSE.txt`**, which is copied verbatim from
`node_modules/stockfish/Copying.txt` and is deployed alongside the engine, so
every recipient of the object code receives the license with it.

### Source offer (GPL-3.0 §6)

The corresponding source for the exact engine build redistributed here is
publicly available at no charge from:

- `stockfish.js` (the WASM port, and the build scripts that produced these
  files): <https://github.com/nmrugg/stockfish.js>
- Stockfish (the engine source): <https://github.com/official-stockfish/Stockfish>
- The npm package containing these exact artifacts:
  <https://www.npmjs.com/package/stockfish/v/18.0.5>

If any of those become unavailable, open an issue on
<https://github.com/eputnam77/PieceFirstChess> and a copy of the corresponding
source for the redistributed build will be provided.

### Why this project is MIT while the engine is GPL

Stated plainly, because a reader is entitled to ask.

PieceFirst Chess treats Stockfish as a **separate program communicating at arm's
length**, not as a library linked into the application:

- It runs in its own Web Worker, in a separate JavaScript realm.
- The only interface is **UCI text sent over `postMessage`** — the same
  line-oriented protocol a desktop GUI uses over a pipe. See `src/lib/stockfish.js`.
- No Stockfish code, header, symbol, or data structure is compiled into,
  imported by, or shares memory with the application bundle. The engine is
  fetched at runtime as a static asset.
- Removing the engine does not break the build; it disables engine features.

That is the arrangement the GPL FAQ describes as separate programs rather than
one combined work, and it is the same arrangement used by web chess
applications generally. **It is an interpretation, not a court ruling.** The FSF
takes an expansive view of what constitutes a combined work, and reasonable
people disagree about where a `postMessage` boundary falls. Anyone redistributing
this project commercially, or relying on the MIT grant for something consequential,
should take their own legal advice rather than this paragraph.

What is *not* in question, and is complied with unconditionally above: the
engine is redistributed unmodified, with its notices intact, with the GPL-3.0
text alongside it, and with a working source offer.

---

## 2. Lichess puzzle database — CC0 1.0 Universal

The tactical, mating and blunder-check positions in `src/data/lichess-positions.js`
are derived from the Lichess open puzzle database, released under
**CC0 1.0 Universal** (public domain dedication).

- Source: <https://database.lichess.org/#puzzles>
- Imported by `npm run import:puzzles` (`scripts/import-lichess-puzzles.js`)

CC0 imposes no attribution requirement. Lichess is credited here anyway, because
this content is a substantial part of what the application teaches with.

`src/data/scan-drills.js` is generated from those positions by
`npm run generate:scan`; its answer keys are proved from the board rather than
copied, but the underlying FENs share this provenance.

---

## 3. Upstream project — Chess King

PieceFirst Chess is a fork of **Chess King** by Shudipto Trafder,
<https://github.com/Iamsdt/chess>, whose `README.md` states the project is
released under the MIT License. Its copyright is preserved in this project's
`LICENSE`.

> **Note for anyone relying on this:** as of 2026-09-16 the upstream repository
> declares MIT in its README but ships **no `LICENSE` file** and sets no
> `license` field in its `package.json`. The README statement is taken at face
> value here and attributed accordingly. If that grant matters to you, confirm it
> with the upstream author rather than relying on this file.

---

## 4. Build and development dependencies

63 direct dependencies are declared in `package.json`. All are permissively
licensed (MIT, ISC, Apache-2.0, BSD, 0BSD) with two exceptions:

- **`stockfish`** (GPL-3.0) — covered in §1 above. This is the only GPL
  component that reaches a user.
- **`eslint-plugin-sonarjs`** (LGPL-3.0-only) — a `devDependency`. It runs during
  linting only and **no part of it is bundled or redistributed**, so its terms do
  not attach to the deployed application.

Runtime dependencies bundled into the application build (React, chess.js,
react-chessboard, Radix UI, Tailwind, Zustand, idb, lucide-react, `@google/genai`
and their transitive dependencies) are MIT or Apache-2.0. Regenerate a full
current inventory with:

```bash
npx license-checker --production --summary
```

---

## 5. Fonts, icons and assets

Icons are from **lucide-react** (ISC). No third-party fonts are bundled; the
application uses the system font stack.

---

*Last verified against the working tree on 2026-09-16. If you change an engine
build, add a redistributed dependency, or re-import puzzle data, update this
file in the same commit.*
