/**
 * The book cover, as one SVG document.
 *
 * Drawn rather than photographed, from the same primitives as the diagrams
 * inside: the board's own two colours, the application's piece glyphs, and the
 * annotation language the book teaches — a solid arrow for the move to play, a
 * dotted one for an idea, a dash-dot ring for the move that loses. The cover is
 * a diagram, which is the argument the book makes.
 *
 * Sized 1600x2560 (Amazon's recommended cover ratio) and rasterised to PNG by
 * `build-epub.js`.
 */

import { pieceGlyph, PRINT_KINDS } from "./handbook-diagram.js";

const WIDTH = 1600;
const HEIGHT = 2560;
const MARGIN = 132;

const INK = "#0f1310";
const CREAM = "#f0d9b5";
const BOARD_DARK = "#4a7c59";
const BOARD_LIGHT = "#f0d9b5";

const SANS =
  "'Segoe UI', 'Helvetica Neue', Helvetica, Arial, 'Inter', sans-serif";

/** The 4x4 crop of a board that carries the cover. */
const CELL = 268;
const CROP_X = WIDTH - MARGIN - CELL * 4;
const CROP_Y = 1180;

/**
 * A piece drawn on the crop, by grid coordinates.
 * @param {string} key `defaultPieces` key, e.g. "wN"
 * @param {number} column 0-3, left to right
 * @param {number} row 0-3, top to bottom
 * @returns {string} SVG fragment
 */
const piece = (key, column, row) =>
  `<svg x="${CROP_X + column * CELL}" y="${CROP_Y + row * CELL}" width="${CELL}" height="${CELL}" viewBox="0 0 45 45">${pieceGlyph(key)}</svg>`;

/** Centre of a crop cell. */
const centre = (column, row) => ({
  x: CROP_X + column * CELL + CELL / 2,
  y: CROP_Y + row * CELL + CELL / 2,
});

/**
 * An arrow across the crop, in one of the book's annotation kinds.
 * @param {number[]} from `[column, row]`
 * @param {number[]} to `[column, row]`
 * @param {string} kind key of `PRINT_KINDS`
 * @returns {string} SVG fragment
 */
const arrow = ([fromColumn, fromRow], [toColumn, toRow], kind) => {
  const { color, dash } = PRINT_KINDS[kind];
  const start = centre(fromColumn, fromRow);
  const end = centre(toColumn, toRow);
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const length = Math.hypot(dx, dy);
  const ux = dx / length;
  const uy = dy / length;
  const tail = { x: start.x + ux * 78, y: start.y + uy * 78 };
  const tip = { x: end.x - ux * 26, y: end.y - uy * 26 };
  const base = { x: tip.x - ux * 96, y: tip.y - uy * 96 };
  const width = 92;
  const pattern = dash
    ? ` stroke-dasharray="${dash
        .split(" ")
        .map((n) => Number(n) * 4.6)
        .join(" ")}"`
    : "";
  return [
    `<line x1="${tail.x}" y1="${tail.y}" x2="${base.x}" y2="${base.y}" stroke="${color}" stroke-width="38" stroke-linecap="${dash ? "butt" : "round"}"${pattern}/>`,
    `<polygon points="${tip.x},${tip.y} ${base.x - uy * width},${base.y + ux * width} ${base.x + uy * width},${base.y - ux * width}" fill="${color}"/>`,
  ].join("");
};

/** The board crop: squares, three pieces, and three annotations. */
const crop = () => {
  const squares = [];
  for (let row = 0; row < 4; row++) {
    for (let column = 0; column < 4; column++) {
      const light = (row + column) % 2 === 0;
      squares.push(
        `<rect x="${CROP_X + column * CELL}" y="${CROP_Y + row * CELL}" width="${CELL}" height="${CELL}" fill="${light ? BOARD_LIGHT : BOARD_DARK}"/>`,
      );
    }
  }

  const loose = centre(3, 0);
  return [
    ...squares,
    // The move that loses: a ring in the "bad" kind, on the loose piece.
    `<rect x="${loose.x - CELL / 2 + 12}" y="${loose.y - CELL / 2 + 12}" width="${CELL - 24}" height="${CELL - 24}" fill="${PRINT_KINDS.bad.color}" fill-opacity="0.3"/>`,
    `<rect x="${loose.x - CELL / 2 + 12}" y="${loose.y - CELL / 2 + 12}" width="${CELL - 24}" height="${CELL - 24}" fill="none" stroke="${PRINT_KINDS.bad.color}" stroke-width="14" stroke-dasharray="46 20 12 20"/>`,
    piece("bK", 1, 0),
    piece("bR", 3, 0),
    piece("wN", 1, 3),
    piece("wB", 0, 2),
    arrow([1, 3], [2, 1], "play"),
    arrow([0, 2], [3, 1], "idea"),
    `<rect x="${CROP_X}" y="${CROP_Y}" width="${CELL * 4}" height="${CELL * 4}" fill="none" stroke="${CREAM}" stroke-opacity="0.35" stroke-width="4"/>`,
  ].join("");
};

/**
 * The cover.
 * @param {object} meta the book's own metadata
 * @param {string} meta.title book title
 * @param {string} meta.subtitle book subtitle
 * @param {string} meta.kicker the line above the title
 * @param {string} meta.footer the line at the foot of the cover
 * @param {string} meta.edition edition and date
 * @returns {string} an `<svg>` document
 */
export const renderCover = ({ title, subtitle, kicker, footer, edition }) =>
  [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${WIDTH} ${HEIGHT}" width="${WIDTH}" height="${HEIGHT}" role="img" aria-label="${title} — ${subtitle}">`,
    `<rect width="${WIDTH}" height="${HEIGHT}" fill="${INK}"/>`,

    // A "7" in outline, filling the gap to the right of the title.
    `<text x="${WIDTH - 78}" y="${MARGIN + 742}" font-family="${SANS}" font-size="700" font-weight="800" fill="none" stroke="${CREAM}" stroke-opacity="0.2" stroke-width="9" text-anchor="end">7</text>`,

    // Kicker.
    `<line x1="${MARGIN}" y1="${MARGIN + 96}" x2="${WIDTH - MARGIN}" y2="${MARGIN + 96}" stroke="${CREAM}" stroke-opacity="0.4" stroke-width="3"/>`,
    `<text x="${MARGIN}" y="${MARGIN + 168}" font-family="${SANS}" font-size="40" font-weight="600" letter-spacing="7" fill="${CREAM}" fill-opacity="0.72">${kicker}</text>`,

    // Title, flush left, two lines.
    `<text x="${MARGIN - 8}" y="${MARGIN + 470}" font-family="${SANS}" font-size="248" font-weight="800" letter-spacing="-6" fill="${CREAM}">PieceFirst</text>`,
    `<text x="${MARGIN - 8}" y="${MARGIN + 700}" font-family="${SANS}" font-size="248" font-weight="800" letter-spacing="-6" fill="${BOARD_DARK}">Seven</text>`,

    // Subtitle.
    `<text x="${MARGIN}" y="${MARGIN + 830}" font-family="${SANS}" font-size="62" font-weight="400" fill="${CREAM}" fill-opacity="0.9">${subtitle}</text>`,

    crop(),

    // Foot.
    `<line x1="${MARGIN}" y1="${HEIGHT - MARGIN - 160}" x2="${WIDTH - MARGIN}" y2="${HEIGHT - MARGIN - 160}" stroke="${CREAM}" stroke-opacity="0.4" stroke-width="3"/>`,
    `<text x="${MARGIN}" y="${HEIGHT - MARGIN - 84}" font-family="${SANS}" font-size="38" font-weight="600" letter-spacing="5" fill="${CREAM}" fill-opacity="0.8">${footer}</text>`,
    `<text x="${MARGIN}" y="${HEIGHT - MARGIN - 20}" font-family="${SANS}" font-size="34" font-weight="400" letter-spacing="2" fill="${CREAM}" fill-opacity="0.5">${edition}</text>`,
    `</svg>`,
  ].join("");
