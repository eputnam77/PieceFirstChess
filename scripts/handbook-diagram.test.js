import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import {
  PRINT_KINDS,
  renderBoard,
  renderLegend,
  renderProtocolStrip,
} from "./handbook-diagram.js";
import { DIAGRAMS } from "./handbook-diagrams.js";

const HERE = dirname(fileURLToPath(import.meta.url));
const DOCS = join(HERE, "..", "docs", "PF7");
const GUIDE = join(DOCS, "PieceFirst_7_Study_Guide.md");

// Geometry constants, duplicated on purpose: a test that imports the numbers it
// is checking cannot catch a change to them.
const SQ = 60;
const PAD = 26;
const HEAD = 30;
const LONE_KING = "8/8/8/8/8/8/8/4K3 w - - 0 1";

const pieceAt = (svg) => {
  const match = svg.match(/<svg x="(\d+)" y="(\d+)" width="60"/);
  return match ? { x: Number(match[1]), y: Number(match[2]) } : null;
};

describe("renderBoard", () => {
  it("puts a white-orientation piece on the square its FEN names", () => {
    // e1 is the fifth file and the bottom rank when White is at the bottom.
    expect(pieceAt(renderBoard({ fen: LONE_KING }))).toEqual({
      x: PAD + 4 * SQ,
      y: HEAD + PAD + 7 * SQ,
    });
  });

  it("mirrors both axes for black orientation", () => {
    // Same king, seen from the other side: fourth file from the left, top rank.
    expect(
      pieceAt(renderBoard({ fen: LONE_KING, orientation: "black" })),
    ).toEqual({ x: PAD + 3 * SQ, y: HEAD + PAD });
  });

  it("labels the files in the order they are seen from", () => {
    const white = renderBoard({ fen: LONE_KING });
    const black = renderBoard({ fen: LONE_KING, orientation: "black" });
    const firstFile = (svg) =>
      svg.match(/text-anchor="middle">([a-h])<\/text>/)[1];
    expect(firstFile(white)).toBe("a");
    expect(firstFile(black)).toBe("h");
  });

  it("draws an arrow between the two square centres", () => {
    const svg = renderBoard({
      fen: LONE_KING,
      arrows: [{ from: "e1", to: "e2", kind: "play" }],
    });
    const line = svg.match(/<line x1="([\d.]+)" y1="([\d.]+)"/);
    expect(Number(line[1])).toBe(PAD + 4 * SQ + SQ / 2);
    // The tail is trimmed towards the target, so it starts above e1's centre.
    expect(Number(line[2])).toBeLessThan(HEAD + PAD + 7 * SQ + SQ / 2);
    expect(svg).toContain("#1b7f3b");
  });

  it("highlights the square a highlight names, in that kind's colour", () => {
    const svg = renderBoard({ fen: LONE_KING, highlights: { a8: "bad" } });
    expect(svg).toContain(`<rect x="${PAD}" y="${HEAD + PAD}" width="60"`);
    expect(svg).toContain("#c62828");
  });

  it("reads the side to move out of the FEN for its header", () => {
    expect(renderBoard({ fen: LONE_KING })).toContain("White to move");
    expect(renderBoard({ fen: "8/8/8/8/8/8/8/4K3 b - - 0 1" })).toContain(
      "Black to move",
    );
  });

  it("escapes text that would otherwise break the document", () => {
    const svg = renderBoard({ fen: LONE_KING, alt: 'a <b> & "c"' });
    expect(svg).toContain("a &lt;b&gt; &amp;");
  });
});

describe("the print palette", () => {
  // CIE lightness of an sRGB hex colour — the thing a greyscale screen keeps.
  const lightness = (hex) => {
    const [r, g, b] = [1, 3, 5]
      .map((index) => Number.parseInt(hex.slice(index, index + 2), 16) / 255)
      .map((channel) =>
        channel <= 0.04045
          ? channel / 12.92
          : ((channel + 0.055) / 1.055) ** 2.4,
      );
    const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    const f =
      luminance > 0.008856
        ? Math.cbrt(luminance)
        : 7.787 * luminance + 16 / 116;
    return 116 * f - 16;
  };

  it("keeps every kind at least 10 points of lightness from the others", () => {
    // This is the whole reason the palette exists: the screen palette puts
    // play, bad and idea within 4 points of each other, which is one grey.
    const values = Object.entries(PRINT_KINDS).map(([kind, { color }]) => [
      kind,
      lightness(color),
    ]);
    for (const [kind, value] of values) {
      for (const [other, otherValue] of values) {
        if (kind === other) continue;
        expect(
          Math.abs(value - otherValue),
          `${kind} and ${other} are the same grey`,
        ).toBeGreaterThan(10);
      }
    }
  });

  it("gives the four arrow kinds four different stroke patterns", () => {
    const patterns = ["play", "bad", "threat", "idea"].map(
      (kind) => PRINT_KINDS[kind].dash,
    );
    expect(new Set(patterns).size).toBe(patterns.length);
  });

  it("draws a dash pattern and a halo only when the palette asks for one", () => {
    const print = renderBoard({
      fen: LONE_KING,
      arrows: [{ from: "e1", to: "e2", kind: "idea" }],
      palette: "print",
    });
    const screen = renderBoard({
      fen: LONE_KING,
      arrows: [{ from: "e1", to: "e2", kind: "idea" }],
    });
    expect(print).toContain(`stroke-dasharray="${PRINT_KINDS.idea.dash}"`);
    expect(print).toContain("#101010");
    // The attribute form, not the substring: the piece glyphs carry
    // `stroke-dasharray:none` in their own inline styles.
    expect(screen).not.toContain('stroke-dasharray="');
    expect(screen).not.toContain("#101010");
  });
});

describe("the panels", () => {
  it("renders the annotation key", () => {
    expect(renderLegend()).toContain("play this");
  });

  it("renders the protocol strip in the order it is given", () => {
    const svg = renderProtocolStrip([
      { key: "PF1", name: "RESET", question: "what changed?" },
      { key: "PF2", name: "SAFETY", question: "an emergency?" },
    ]);
    expect(svg.indexOf("RESET")).toBeLessThan(svg.indexOf("SAFETY"));
  });
});

describe("the diagram set", () => {
  it("builds every diagram without an illegal move", () => {
    // The manifest resolves each arrow through `chess.js` at import, so this
    // test failing means a position or a solution in `src/data` has moved.
    expect(DIAGRAMS.length).toBeGreaterThan(80);
    for (const diagram of DIAGRAMS) {
      expect(diagram.id).toMatch(/^[\w.-]+$/);
    }
  });

  it("gives every diagram a unique id", () => {
    const ids = DIAGRAMS.map((diagram) => diagram.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("has a committed SVG for every diagram the guide shows", () => {
    const markdown = readFileSync(GUIDE, "utf8");
    const referenced = [
      ...new Set(
        [...markdown.matchAll(/diagrams\/([\w.-]+)\.svg/g)].map(
          (match) => match[1],
        ),
      ),
    ];
    expect(referenced.length).toBeGreaterThan(60);
    const built = new Set(DIAGRAMS.map((diagram) => diagram.id));
    for (const id of referenced) {
      expect(built.has(id), `${id} is not in the manifest`).toBe(true);
      expect(
        existsSync(join(DOCS, "diagrams", `${id}.svg`)),
        `${id}.svg is not on disk — run npm run generate:diagrams`,
      ).toBe(true);
    }
  });
});
