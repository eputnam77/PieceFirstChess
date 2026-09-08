/**
 * SVG board renderer for the study guide's diagrams.
 *
 * Pure string output — no DOM, no browser, no engine. Given a FEN and a set of
 * annotations it returns one standalone `<svg>` document, which is what makes
 * the whole diagram set reproducible from `npm run generate:diagrams`.
 *
 * The piece glyphs are the application's own: `defaultPieces` from
 * `react-chessboard`, rendered once to static markup at import. A diagram in
 * the guide therefore cannot look like a different game from the board the
 * learner drills on.
 *
 * Colours are the drill boards' colours (`#f0d9b5` / `#4a7c59`, as set in
 * `protocol-drill.jsx` and its siblings), for the same reason.
 */

import React from "react";
import { defaultPieces } from "react-chessboard";
import { renderToStaticMarkup } from "react-dom/server";

/** Board geometry, in SVG user units. */
const SQ = 60;
const BOARD = SQ * 8;
const PAD = 26;
const HEAD = 30;
const WIDTH = BOARD + PAD * 2;
const HEIGHT = BOARD + PAD * 2 + HEAD;

const LIGHT = "#f0d9b5";
const DARK = "#4a7c59";
const FRAME = "#3d3222";
const INK = "#2b2b2b";
const PAPER = "#fbf7ef";

/**
 * Annotation palette.
 *
 * Five kinds, and they mean the same thing on every board in the guide: green
 * is the move to play, red is the move that loses, amber is the opponent's
 * threat, blue is an idea or a plan, yellow is what just happened.
 */
export const KINDS = Object.freeze({
  play: { color: "#1b7f3b", label: "play this" },
  bad: { color: "#c62828", label: "loses" },
  threat: { color: "#e07b00", label: "their threat" },
  idea: { color: "#1565c0", label: "idea / plan" },
  last: { color: "#e6b422", label: "last move" },
});

/**
 * The same five kinds, redrawn for a grey screen.
 *
 * **Colour alone does not survive e-ink.** The screen palette puts play, bad
 * and idea at CIE lightness 46.6, 43.8 and 43.2 — three different hues that
 * become the same grey on a Kindle, on boards where two of them appear
 * together (`worked-pf3` draws play and idea side by side). This palette fixes
 * both halves of the problem:
 *
 * - **Lightness is separated** to roughly L* 26 / 40 / 59 / 70 / 88, about 14
 *   points apart, so the five stay distinct after any greyscale conversion.
 * - **Each kind also carries a stroke pattern** — solid, dash-dot, dashed,
 *   dotted — so a reader who sees no tonal difference at all can still tell a
 *   candidate move from a threat.
 *
 * Hue is kept rather than thrown away, because the same file is read on colour
 * tablets and phones.
 */
export const PRINT_KINDS = Object.freeze({
  play: { color: "#1d6b3a", label: "play this", dash: null, halo: 0.55 },
  bad: { color: "#7d0d0d", label: "loses", dash: "11 5 3 5", halo: 0.55 },
  threat: { color: "#e59a3c", label: "their threat", dash: "13 7", halo: 0.8 },
  idea: { color: "#5b90cf", label: "idea / plan", dash: "2 7", halo: 0.8 },
  last: { color: "#f5dc8c", label: "last move", dash: "24 8", halo: 0.8 },
});

/**
 * The halo colour drawn under a print annotation.
 *
 * An arrow crosses both square colours on its way, and on a low-contrast grey
 * screen a light annotation vanishes on the cream squares while a dark one
 * vanishes on the green. A wider stroke of near-black behind the light kinds —
 * and of the same ink behind the dark ones — gives every annotation an edge
 * against whatever it happens to cross.
 */
const HALO = "#101010";

/** The two presentations, by name. */
const PALETTES = Object.freeze({ screen: KINDS, print: PRINT_KINDS });

/**
 * One palette, by name.
 * @param {string} name "screen" or "print"
 * @returns {object} the palette
 */
const paletteOf = (name) => PALETTES[name] ?? KINDS;

const FONT =
  "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";

// ── Pieces ───────────────────────────────────────────────────────────────────

/** Inner markup of each piece glyph, keyed `wP`, `bN`, … */
const PIECE_MARKUP = Object.fromEntries(
  Object.entries(defaultPieces).map(([key, Piece]) => {
    const svg = renderToStaticMarkup(React.createElement(Piece, {}));
    const inner = svg.slice(svg.indexOf(">") + 1, svg.lastIndexOf("</svg>"));
    return [key, inner];
  }),
);

/**
 * One piece glyph's inner markup, for callers that draw their own boards.
 * @param {string} key `defaultPieces` key, e.g. "wN"
 * @returns {string} SVG fragment, drawn in a 45x45 viewBox
 */
export const pieceGlyph = (key) => PIECE_MARKUP[key];

/** FEN piece letter to the `defaultPieces` key. */
const pieceKey = (letter) =>
  `${letter === letter.toUpperCase() ? "w" : "b"}${letter.toUpperCase()}`;

// ── Squares ──────────────────────────────────────────────────────────────────

const FILES = "abcdefgh";

/**
 * Board rows, top to bottom, as seen from `orientation`.
 * @param {string} fen any FEN; only the placement field is read
 * @param {string} orientation "white" | "black"
 * @returns {Array<Array<{square: string, piece: string|null}>>} eight rows
 */
const boardRows = (fen, orientation) => {
  const [placement] = fen.split(" ");
  const grid = placement.split("/").map((row) => {
    const cells = [];
    for (const character of row) {
      if (/\d/.test(character)) {
        cells.push(...Array.from({ length: Number(character) }, () => null));
      } else {
        cells.push(character);
      }
    }
    return cells;
  });

  const rows = grid.map((cells, rowIndex) =>
    cells.map((piece, columnIndex) => ({
      square: `${FILES[columnIndex]}${8 - rowIndex}`,
      piece,
    })),
  );

  return orientation === "black"
    ? rows.map((row) => [...row].reverse()).reverse()
    : rows;
};

/**
 * Pixel centre of a square.
 * @param {string} square algebraic square, e.g. "e4"
 * @param {string} orientation "white" | "black"
 * @returns {{x: number, y: number}} centre in SVG user units
 */
const centreOf = (square, orientation) => {
  const file = FILES.indexOf(square[0]);
  const rank = Number(square[1]) - 1;
  const column = orientation === "black" ? 7 - file : file;
  const row = orientation === "black" ? rank : 7 - rank;
  return {
    x: PAD + column * SQ + SQ / 2,
    y: HEAD + PAD + row * SQ + SQ / 2,
  };
};

const isLight = (square) =>
  (FILES.indexOf(square[0]) + Number(square[1])) % 2 === 1;

// ── Parts ────────────────────────────────────────────────────────────────────

const escape = (text) =>
  String(text)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");

const squaresLayer = (rows) =>
  rows
    .flatMap((row, rowIndex) =>
      row.map(({ square }, columnIndex) => {
        const fill = isLight(square) ? LIGHT : DARK;
        return `<rect x="${PAD + columnIndex * SQ}" y="${HEAD + PAD + rowIndex * SQ}" width="${SQ}" height="${SQ}" fill="${fill}"/>`;
      }),
    )
    .join("");

/**
 * Square highlights.
 * @param {object} highlights map of square to annotation kind
 * @param {string} orientation "white" | "black"
 * @param {object} kinds the palette in use
 * @returns {string} SVG fragment
 */
const highlightLayer = (highlights, orientation, kinds) =>
  Object.entries(highlights)
    .map(([square, kind]) => {
      const { color, dash, halo } = kinds[kind] ?? kinds.idea;
      const { x, y } = centreOf(square, orientation);
      const left = x - SQ / 2;
      const top = y - SQ / 2;
      const pattern = dash ? ` stroke-dasharray="${dash}"` : "";
      return [
        `<rect x="${left}" y="${top}" width="${SQ}" height="${SQ}" fill="${color}" fill-opacity="0.32"/>`,
        halo
          ? `<rect x="${left + 4.5}" y="${top + 4.5}" width="${SQ - 9}" height="${SQ - 9}" fill="none" stroke="${HALO}" stroke-width="7" stroke-opacity="${halo * 0.75}"${pattern}/>`
          : "",
        `<rect x="${left + 2}" y="${top + 2}" width="${SQ - 4}" height="${SQ - 4}" fill="none" stroke="${color}" stroke-width="4" stroke-opacity="0.95"${pattern}/>`,
      ].join("");
    })
    .join("");

const piecesLayer = (rows) =>
  rows
    .flatMap((row, rowIndex) =>
      row.map(({ piece }, columnIndex) => {
        if (!piece) return "";
        const markup = PIECE_MARKUP[pieceKey(piece)];
        const x = PAD + columnIndex * SQ;
        const y = HEAD + PAD + rowIndex * SQ;
        return `<svg x="${x}" y="${y}" width="${SQ}" height="${SQ}" viewBox="0 0 45 45">${markup}</svg>`;
      }),
    )
    .join("");

/**
 * Target dots — "this is the square the answer wants".
 * @param {Array<string|{square: string, kind?: string}>} dots squares to mark
 * @param {string} orientation "white" | "black"
 * @param {object} kinds the palette in use
 * @returns {string} SVG fragment
 */
const dotsLayer = (dots, orientation, kinds) =>
  dots
    .map((entry) => {
      const square = typeof entry === "string" ? entry : entry.square;
      const kind = typeof entry === "string" ? "play" : (entry.kind ?? "play");
      const { color, halo } = kinds[kind] ?? kinds.play;
      const { x, y } = centreOf(square, orientation);
      return `<circle cx="${x}" cy="${y}" r="${SQ * 0.17}" fill="${color}" fill-opacity="0.9" stroke="${halo ? HALO : "#ffffff"}" stroke-width="${halo ? 3.5 : 2.5}"/>`;
    })
    .join("");

/**
 * One arrow, from square centre to square centre.
 *
 * Shortened at both ends so the piece underneath stays readable, which matters
 * more here than geometric exactness — the reader needs to see what moved.
 * @param {{from: string, to: string, kind?: string}} arrow the move to draw
 * @param {string} orientation "white" | "black"
 * @param {object} kinds the palette in use
 * @returns {string} SVG fragment
 */
const arrow = ({ from, to, kind = "play" }, orientation, kinds) => {
  const { color, dash, halo } = kinds[kind] ?? kinds.play;
  const start = centreOf(from, orientation);
  const end = centreOf(to, orientation);
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const length = Math.hypot(dx, dy) || 1;
  const ux = dx / length;
  const uy = dy / length;

  const tailTrim = SQ * 0.2;
  const headLength = SQ * 0.36;
  const headWidth = SQ * 0.34;
  const tail = { x: start.x + ux * tailTrim, y: start.y + uy * tailTrim };
  const tip = { x: end.x - ux * SQ * 0.08, y: end.y - uy * SQ * 0.08 };
  const base = { x: tip.x - ux * headLength, y: tip.y - uy * headLength };
  const left = `${base.x - uy * headWidth},${base.y + ux * headWidth}`;
  const right = `${base.x + uy * headWidth},${base.y - ux * headWidth}`;

  // The dash pattern is what carries the kind on a screen with no colour, so
  // it is measured in stroke widths rather than pixels — it has to survive the
  // shortest arrow on the board, one square long.
  const pattern = dash ? ` stroke-dasharray="${dash}"` : "";

  const shaft = (stroke, width, opacity) =>
    `<line x1="${tail.x}" y1="${tail.y}" x2="${base.x}" y2="${base.y}" stroke="${stroke}" stroke-width="${width}" stroke-linecap="${dash ? "butt" : "round"}" stroke-opacity="${opacity}"${pattern}/>`;

  return [
    halo
      ? [
          shaft(HALO, SQ * 0.23, halo),
          `<polygon points="${tip.x},${tip.y} ${left} ${right}" fill="none" stroke="${HALO}" stroke-width="${SQ * 0.09}" stroke-opacity="${halo}"/>`,
        ].join("")
      : "",
    shaft(color, SQ * 0.15, 0.9),
    `<polygon points="${tip.x},${tip.y} ${left} ${right}" fill="${color}" fill-opacity="0.95"/>`,
  ].join("");
};

const coordinatesLayer = (rows) => {
  const fileLabels = rows[7].map(
    ({ square }, index) =>
      `<text x="${PAD + index * SQ + SQ / 2}" y="${HEAD + PAD + BOARD + 18}" font-family="${FONT}" font-size="15" font-weight="600" fill="${INK}" fill-opacity="0.85" text-anchor="middle">${square[0]}</text>`,
  );
  const rankLabels = rows.map(
    (row, index) =>
      `<text x="${PAD - 9}" y="${HEAD + PAD + index * SQ + SQ / 2 + 5}" font-family="${FONT}" font-size="15" font-weight="600" fill="${INK}" fill-opacity="0.85" text-anchor="middle">${row[0].square[1]}</text>`,
  );
  return [...fileLabels, ...rankLabels].join("");
};

/**
 * Header strip: who is to move, and an optional right-aligned tag.
 * @param {string} fen the position, for the side-to-move field
 * @param {string|null} tag short label, e.g. "PF2 SAFETY" or "Answer"
 * @param {string|null} turnLabel overrides the derived "White to move"
 * @returns {string} SVG fragment
 */
const headerLayer = (fen, tag, turnLabel) => {
  const white = fen.split(" ")[1] !== "b";
  const text = turnLabel ?? `${white ? "White" : "Black"} to move`;
  const dot = `<circle cx="${PAD + 7}" cy="${HEAD / 2 + 1}" r="6.5" fill="${white ? "#ffffff" : "#111111"}" stroke="${INK}" stroke-width="1.5"/>`;
  const label = `<text x="${PAD + 20}" y="${HEAD / 2 + 6}" font-family="${FONT}" font-size="14" font-weight="600" fill="${INK}">${escape(text)}</text>`;
  const right = tag
    ? `<text x="${WIDTH - PAD}" y="${HEAD / 2 + 6}" font-family="${FONT}" font-size="13" font-weight="700" fill="${INK}" fill-opacity="0.6" text-anchor="end" letter-spacing="0.6">${escape(tag)}</text>`
    : "";
  return dot + label + right;
};

// ── Public renderer ──────────────────────────────────────────────────────────

/**
 * One board diagram as a standalone SVG document.
 * @param {object} diagram the diagram to draw
 * @param {string} diagram.fen position to draw
 * @param {string} [diagram.orientation] "white" | "black"; defaults to white
 * @param {Array<object>} [diagram.arrows] `{from, to, kind}` moves to draw
 * @param {object} [diagram.highlights] square to annotation kind
 * @param {Array} [diagram.dots] squares to mark with a dot
 * @param {string} [diagram.tag] short right-aligned header label
 * @param {string} [diagram.turnLabel] override for the header's turn text
 * @param {string} [diagram.alt] accessible description
 * @param {string} [diagram.palette] "screen" (default) or "print" for e-ink
 * @returns {string} an `<svg>` document
 */
export const renderBoard = ({
  fen,
  orientation = "white",
  arrows = [],
  highlights = {},
  dots = [],
  tag = null,
  turnLabel = null,
  alt = "chess position",
  palette = "screen",
}) => {
  const rows = boardRows(fen, orientation);
  const kinds = paletteOf(palette);
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${WIDTH} ${HEIGHT}" width="${WIDTH}" height="${HEIGHT}" role="img" aria-label="${escape(alt)}">`,
    `<title>${escape(alt)}</title>`,
    `<rect width="${WIDTH}" height="${HEIGHT}" fill="${PAPER}"/>`,
    squaresLayer(rows),
    highlightLayer(highlights, orientation, kinds),
    piecesLayer(rows),
    dotsLayer(dots, orientation, kinds),
    arrows.map((entry) => arrow(entry, orientation, kinds)).join(""),
    `<rect x="${PAD - 1}" y="${HEAD + PAD - 1}" width="${BOARD + 2}" height="${BOARD + 2}" fill="none" stroke="${FRAME}" stroke-width="2"/>`,
    coordinatesLayer(rows),
    headerLayer(fen, tag, turnLabel),
    `</svg>`,
  ].join("");
};

/**
 * The annotation key, as its own small diagram.
 * @param {string} [palette] "screen" (default) or "print" for e-ink
 * @returns {string} an `<svg>` document
 */
export const renderLegend = (palette = "screen") => {
  const entries = Object.values(paletteOf(palette));
  const rowHeight = 46;
  const width = 520;
  const height = 24 + entries.length * rowHeight + 12;
  const body = entries
    .map(({ color, label, dash }, index) => {
      const y = 24 + index * rowHeight + rowHeight / 2;
      const pattern = dash ? ` stroke-dasharray="${dash}"` : "";
      return [
        `<rect x="20" y="${y - 17}" width="34" height="34" fill="${color}" fill-opacity="0.32"/>`,
        `<rect x="22" y="${y - 15}" width="30" height="30" fill="none" stroke="${color}" stroke-width="3"${pattern}/>`,
        `<line x1="76" y1="${y}" x2="128" y2="${y}" stroke="${color}" stroke-width="9" stroke-linecap="${dash ? "butt" : "round"}" stroke-opacity="0.9"${pattern}/>`,
        `<polygon points="150,${y} 128,${y - 11} 128,${y + 11}" fill="${color}" fill-opacity="0.9"/>`,
        `<text x="176" y="${y + 6}" font-family="${FONT}" font-size="17" fill="${INK}">${escape(label)}</text>`,
      ].join("");
    })
    .join("");
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="Diagram key: square highlight and arrow colours">`,
    `<title>Diagram key</title>`,
    `<rect width="${width}" height="${height}" fill="${PAPER}"/>`,
    body,
    `</svg>`,
  ].join("");
};

/**
 * The protocol itself, as a strip of eight gates.
 * @param {Array<{key: string, name: string, question: string}>} steps the eight
 * @param {string} [palette] "screen" (default) or "print" for e-ink
 * @returns {string} an `<svg>` document
 */
export const renderProtocolStrip = (steps, palette = "screen") => {
  const kinds = paletteOf(palette);
  const rowHeight = 54;
  const width = 760;
  const height = 20 + steps.length * rowHeight + 20;
  // Which kind of question each step asks: a safety check, a forcing search, or
  // a positional one. The colour is the same one the boards use for it.
  const accent = [
    "bad",
    "bad",
    "play",
    "idea",
    "idea",
    "idea",
    "play",
    "bad",
  ].map((kind) => kinds[kind].color);
  const body = steps
    .map(({ key, name, question }, index) => {
      const y = 20 + index * rowHeight;
      const color = accent[index] ?? INK;
      return [
        `<rect x="20" y="${y}" width="${width - 40}" height="${rowHeight - 8}" rx="6" fill="#ffffff" stroke="${color}" stroke-opacity="0.45" stroke-width="1.5"/>`,
        `<rect x="20" y="${y}" width="6" height="${rowHeight - 8}" rx="3" fill="${color}"/>`,
        `<text x="42" y="${y + 29}" font-family="${FONT}" font-size="15" font-weight="700" fill="${color}">${escape(key)}</text>`,
        `<text x="104" y="${y + 29}" font-family="${FONT}" font-size="15" font-weight="700" fill="${INK}">${escape(name)}</text>`,
        `<text x="232" y="${y + 29}" font-family="${FONT}" font-size="15" fill="${INK}" fill-opacity="0.8">${escape(question)}</text>`,
      ].join("");
    })
    .join("");
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="The eight steps of the PieceFirst 7 protocol, in order">`,
    `<title>The eight steps, in order</title>`,
    `<rect width="${width}" height="${height}" fill="${PAPER}"/>`,
    body,
    `</svg>`,
  ].join("");
};
