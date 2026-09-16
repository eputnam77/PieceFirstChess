/**
 * Build the EPUB: both PF7 books, one file, for a Kindle or an e-reader.
 *
 *   npm run build:epub
 *
 * Output is `build/ebook/PieceFirst-7.epub`, outside `dist/` because
 * `vite build` empties that directory.
 *
 * ## Why this is a build step and not a pandoc one-liner
 *
 * Three things have to happen that markdown cannot express:
 *
 * 1. **The diagrams have to be raster.** Kindle's renderer does not draw SVG
 *    reliably, so every board is re-rendered and rasterized to PNG at 2x.
 * 2. **The annotations have to survive grayscale.** The screen palette puts
 *    play, bad and idea within 4 points of the same CIE lightness — three
 *    hues that become one gray on e-ink. The boards are re-rendered in
 *    `PRINT_KINDS`, which separates them by lightness *and* gives each kind a
 *    stroke pattern. See the note on that palette in `handbook-diagram.js`.
 * 3. **Two documents have to become one book.** Each keeps its own part
 *    numbering, so headings are prefixed rather than renumbered, and the
 *    guide's raw `<img>` pairs are unwrapped into single stacked images —
 *    side-by-side boards are unreadable on a 6-inch screen.
 *
 * Pandoc does the rest: XHTML, navigation, the manifest, and the container.
 */

import { execFileSync } from "node:child_process";
import {
  cpSync,
  mkdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { chromium } from "playwright";

import { renderCover } from "./epub-cover.js";
import {
  renderBoard,
  renderLegend,
  renderProtocolStrip,
} from "./handbook-diagram.js";
import { DIAGRAMS } from "./handbook-diagrams.js";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, "..");
const DOCS = join(ROOT, "docs", "PF7");
const OUT_DIR = join(ROOT, "build", "ebook");
const IMAGE_DIR = join(OUT_DIR, "images");

/** Pixels per SVG user unit for the board rasters. */
const SCALE = 2;

/**
 * Reuse the rasters already on disk.
 *
 * Rasterizing 93 boards is the slow half of the build, and iterating on the
 * cover, the stylesheet or the manuscript does not touch them.
 */
const skipImages = process.argv.includes("--skip-images");

const BOOK = Object.freeze({
  title: "PieceFirst 7",
  subtitle: "Study Guide & Handbook",
  author: "Eric Putnam",
  kicker: "A PRACTICAL UNIVERSAL CHESS SYSTEM",
  footer: "93 ANNOTATED POSITIONS · EIGHT STEPS · ONE PROTOCOL",
  edition: "Edition 1.0 · 2026",
  file: "PieceFirst-7.epub",
});

// ── Rasterizing ──────────────────────────────────────────────────────────────

/**
 * One diagram's SVG, in the e-ink palette.
 * @param {object} diagram a `DIAGRAMS` entry
 * @returns {string} SVG source
 */
const printSvg = (diagram) => {
  if (diagram.kind === "legend") return renderLegend("print");
  if (diagram.kind === "protocol-strip") {
    return renderProtocolStrip(diagram.steps, "print");
  }
  return renderBoard({ ...diagram, palette: "print" });
};

/**
 * Rasterize every diagram, plus the cover, into `IMAGE_DIR`.
 *
 * One browser page is reused for all of them: `setContent` plus an element
 * screenshot is an order of magnitude cheaper than a page per diagram, and 94
 * pages would be the slowest part of the build.
 * @returns {Promise<void>} when every file is written
 */
const rasterize = async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ deviceScaleFactor: SCALE });

  /**
   * Write one SVG to a PNG of the same aspect.
   * @param {string} svg SVG source, with width and height attributes
   * @param {string} file destination path
   * @returns {Promise<void>} when written
   */
  const shoot = async (svg, file) => {
    await page.setContent(
      `<!doctype html><meta charset="utf-8"><style>html,body{margin:0;padding:0;background:#fff}svg{display:block}</style>${svg}`,
    );
    const element = await page.$("svg");
    await element.screenshot({ path: file, omitBackground: false });
  };

  if (!skipImages) {
    for (const diagram of DIAGRAMS) {
      await shoot(printSvg(diagram), join(IMAGE_DIR, `${diagram.id}.png`));
    }
  }
  await shoot(renderCover(BOOK), join(OUT_DIR, "cover.png"));

  await browser.close();
};

// ── Markdown, rewritten for the book ─────────────────────────────────────────

/**
 * The guide's raw `<img>` tags, as markdown images on their own lines.
 *
 * The guide puts a question board and an answer board on one line, which is
 * right for a 900-pixel column and wrong for a six-inch screen. Splitting them
 * into separate paragraphs stacks them, and each board already carries its own
 * "question" / "answer" tag in its header strip.
 * @param {string} markdown the guide
 * @returns {string} the guide with markdown images
 */
const unwrapImages = (markdown) =>
  markdown.replaceAll(/^(<img [^\n]*)$/gm, (line) =>
    [
      ...line.matchAll(
        /<img\s+src="diagrams\/([\w.-]+)\.svg"[^>]*?alt="([^"]*)"/g,
      ),
    ]
      .map(([, id, alt]) => {
        // The key and the protocol strip are wide and short, and want the whole
        // column; a board is square and does not.
        const wide = id.startsWith("key-") ? "{.wide}" : "";
        return `![${alt}](images/${id}.png)${wide}`;
      })
      .join("\n\n"),
  );

/**
 * Bind each board to the line that explains it.
 *
 * A paginated reader breaks wherever it likes, and a board whose caption lands
 * on the next screen is a board with no answer. Wrapping the two in one
 * `page-break-inside: avoid` block keeps them together. Where a question board
 * and an answer board share a caption, the *answer* is the one bound to it —
 * that is the pair the reader needs to see at once.
 * @param {string} markdown a document with images already unwrapped
 * @returns {string} the document with figure blocks
 */
const bindCaptions = (markdown) =>
  markdown.replaceAll(
    /^(!\[[^\]]*\]\(images\/[\w.-]+\.png\)(?:\{\.wide\})?)\n\n(?![!#|>\s-])([^\n]+(?:\n[^\n]+)*)$/gm,
    ":::: fig\n$1\n\n$2\n::::",
  );

/**
 * Label a document's part headings so a merged table of contents reads.
 * @param {string} markdown a document
 * @param {string} label "Guide" or "Handbook"
 * @returns {string} the document with its level-1 headings prefixed
 */
const labelParts = (markdown, label) =>
  markdown.replaceAll(/^# (Part .*)$/gm, `# ${label} · $1`);

/** Standalone horizontal rules, which chapter breaks replace. */
const dropRules = (markdown) =>
  markdown.replaceAll(/\n\n---\n/g, "\n").replaceAll(/\n---\n\n/g, "\n\n");

/**
 * The study guide as Book One.
 * @returns {string} markdown
 */
const bookOne = () => {
  let markdown = readFileSync(
    join(DOCS, "PieceFirst_7_Study_Guide.md"),
    "utf8",
  );
  markdown = markdown.replace(
    "# PieceFirst 7 Study Guide",
    "# Book One · The Study Guide",
  );
  markdown = markdown.replace(
    "Version 1.0 — 2026-09-08. Companion to `PieceFirst_7_Handbook.md`.",
    "Book Two of this volume is that handbook.",
  );
  markdown = markdown.replace(
    /Regenerate all 93 diagrams with\n`npm run generate:diagrams`\./,
    "Every diagram in this book is one of them.",
  );
  return bindCaptions(dropRules(labelParts(unwrapImages(markdown), "Guide")));
};

/**
 * The handbook as Book Two.
 * @returns {string} markdown
 */
const bookTwo = () => {
  let markdown = readFileSync(join(DOCS, "PieceFirst_7_Handbook.md"), "utf8");
  markdown = markdown.replace(
    "# PieceFirst 7: A Practical Universal Chess System\nVersion 1.1 — Standard / Classical Chess",
    "# Book Two · The Handbook\n\nVersion 1.1 — standard and classical chess.",
  );
  // `[\s\S]` rather than `[^]]`: in JavaScript `[^]` is itself a valid
  // "any character" class, so `[^]]*?` reads as "any run, then a literal ]"
  // and silently matches nothing here.
  markdown = markdown.replace(
    /> Companion documents:[\s\S]*?build order of record\)\./,
    "> Companion documents: Book One of this volume is the study guide — the same\n> system shown on boards. `PieceFirst_7_Card.txt` is the over-the-board card,\n> and `LEARNING-SYSTEM.md` the curriculum design.",
  );
  markdown = markdown.replace(
    "**This file is the human system; it is not the content.**",
    "**This book is the human system; it is not the content.**",
  );
  markdown = markdown.replace(
    /> \*\*Read the study guide first if you want to apply the protocol rather than\n> understand it\.\*\* This file argues; that one shows\./,
    "> **Read Book One first if you want to apply the protocol rather than\n> understand it.** This book argues; that one shows.",
  );
  return dropRules(labelParts(markdown, "Handbook"));
};

/**
 * The whole manuscript, in reading order.
 * @returns {string} markdown
 */
const manuscript = () =>
  [
    dropRules(readFileSync(join(DOCS, "ebook-preface.md"), "utf8")),
    bookOne(),
    bookTwo(),
  ].join("\n\n");

// ── Build ────────────────────────────────────────────────────────────────────

const METADATA = `---
title: "${BOOK.title}"
subtitle: "${BOOK.subtitle}"
creator:
  - role: author
    text: "${BOOK.author}"
date: "2026-09-08"
lang: en-US
subject:
  - Chess
  - Games & Activities
description: |
  A practical decision system for human chess, in two books. Book One shows the
  eight-step protocol on 93 annotated positions. Book Two is the handbook: the
  protocol in full, a compact repertoire, middlegame plans, endgame conversion,
  time management, and an error taxonomy.
identifier:
  - scheme: uuid
    text: 2f2b6d24-6b19-4f8a-9a2a-piecefirst7v1
---

`;

const build = async () => {
  if (!skipImages) rmSync(OUT_DIR, { recursive: true, force: true });
  mkdirSync(IMAGE_DIR, { recursive: true });

  await rasterize();

  const source = join(OUT_DIR, "book.md");
  writeFileSync(source, METADATA + manuscript(), "utf8");
  cpSync(join(HERE, "epub-style.css"), join(OUT_DIR, "epub-style.css"));

  const output = join(OUT_DIR, BOOK.file);
  execFileSync(
    "pandoc",
    [
      source,
      "--from=markdown-implicit_figures",
      "--to=epub3",
      `--output=${output}`,
      "--standalone",
      "--toc",
      "--toc-depth=2",
      "--split-level=1",
      "--css=epub-style.css",
      "--epub-cover-image=cover.png",
      `--resource-path=${OUT_DIR}`,
    ],
    { cwd: OUT_DIR, stdio: ["ignore", "inherit", "inherit"] },
  );

  const megabytes = (statSync(output).size / 1024 / 1024).toFixed(1);
  const chapters = (manuscript().match(/^# /gm) ?? []).length;
  console.log(
    `wrote ${BOOK.file} — ${megabytes} MB, ${chapters} chapters, ${DIAGRAMS.length} diagrams`,
  );
  console.log(`  ${output}`);
};

await build();
