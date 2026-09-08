/**
 * Write the study guide's diagrams.
 *
 * `npm run generate:diagrams` writes them. `-- --check` writes nothing and
 * only verifies.
 *
 * Output is `docs/PF7/diagrams/*.svg`, committed, so the guide reads on GitHub
 * with no build step. Everything is derived from `src/data` and `src/pf` — see
 * `handbook-diagrams.js` — so regenerating after a content fix is the whole
 * maintenance story.
 *
 * The run also checks the guide against the set it just wrote: a diagram the
 * guide references but the manifest does not build is an error, and a diagram
 * built but never referenced is a warning. That is what stops the document
 * from quietly rotting into broken image links.
 */

import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import {
  renderBoard,
  renderLegend,
  renderProtocolStrip,
} from "./handbook-diagram.js";
import { DIAGRAMS } from "./handbook-diagrams.js";

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT_DIR = join(HERE, "..", "docs", "PF7", "diagrams");
const GUIDE = join(HERE, "..", "docs", "PF7", "PieceFirst_7_Study_Guide.md");

const checkOnly = process.argv.includes("--check");

/**
 * One diagram's SVG document.
 * @param {object} diagram a `DIAGRAMS` entry
 * @returns {string} SVG source
 */
const render = (diagram) => {
  if (diagram.kind === "legend") return renderLegend();
  if (diagram.kind === "protocol-strip") {
    return renderProtocolStrip(diagram.steps);
  }
  return renderBoard(diagram);
};

const ids = new Set();
for (const diagram of DIAGRAMS) {
  if (ids.has(diagram.id)) {
    throw new Error(`duplicate diagram id "${diagram.id}"`);
  }
  ids.add(diagram.id);
}

if (!checkOnly) {
  mkdirSync(OUT_DIR, { recursive: true });
  for (const diagram of DIAGRAMS) {
    writeFileSync(
      join(OUT_DIR, `${diagram.id}.svg`),
      `${render(diagram)}
`,
      "utf8",
    );
  }
}

// ── Cross-check against the guide ────────────────────────────────────────────

let referenced = new Set();
try {
  const markdown = readFileSync(GUIDE, "utf8");
  referenced = new Set(
    [...markdown.matchAll(/diagrams\/([\w.-]+)\.svg/g)].map(
      (match) => match[1],
    ),
  );
} catch {
  console.log("note: the guide is not written yet; skipping the cross-check");
}

/**
 * SVG files on disk that the manifest no longer builds.
 * @returns {string[]} file names, without the extension
 */
const existingOrphans = () => {
  try {
    return readdirSync(OUT_DIR)
      .filter((name) => name.endsWith(".svg"))
      .map((name) => name.replace(/\.svg$/, ""))
      .filter((id) => !ids.has(id));
  } catch {
    return [];
  }
};

const missing = [...referenced].filter((id) => !ids.has(id));
const unused = [...ids].filter(
  (id) => referenced.size > 0 && !referenced.has(id),
);
const orphans = existingOrphans();

console.log(
  `${checkOnly ? "checked" : "wrote"} ${DIAGRAMS.length} diagrams in docs/PF7/diagrams/`,
);
if (unused.length > 0) {
  console.log(
    `  ${unused.length} not referenced by the guide: ${unused.join(", ")}`,
  );
}
if (orphans.length > 0) {
  console.log(
    `  ${orphans.length} stale file(s) on disk: ${orphans.join(", ")}`,
  );
}
if (missing.length > 0) {
  console.error(
    `  ${missing.length} referenced by the guide but not built: ${missing.join(", ")}`,
  );
  process.exitCode = 1;
}
