# Relationship to Chess King

PieceFirst began as a fork of [Chess King](https://github.com/Iamsdt/chess) by Shudipto Trafder,
at commit `4fb022b`. Its engine wrapper, minimax engine and board come from there. Copyright for
that work is preserved in [`LICENSE`](LICENSE).

## We no longer merge from upstream

As of 2026-12-28 PieceFirst is a different product: a full-game coach
([PRD](.dev/PRD.md)). Phase 1 deletes most of what the two projects share, so a merge would mostly
bring back deleted features.

**Do not run `git merge upstream/main`.** For a fix worth having, most likely in
`src/lib/stockfish.js`, `src/lib/engine.js` or `src/components/board-panel.jsx`:

```bash
git fetch upstream
git log pre-coach-pivot..upstream/main --oneline
git cherry-pick <commit>
```

The `upstream` remote is fetch-only; its push URL is deliberately invalid.

The old file-by-file merge inventory: `git show pre-coach-pivot:MERGE-NOTES.md`.
