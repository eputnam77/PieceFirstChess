/**
 * The study guide's diagram set, declared once.
 *
 * ## No hand-typed FENs, and no hand-typed answers
 *
 * Every position here is *addressed*, not copied: a curriculum item id, a
 * puzzle id, a drill id, or a SAN line replayed by `@pf/notation.js`. Every
 * arrow is derived from a move the application already stores — a puzzle's
 * `solution`, a blunder check's `candidate` and `refutation`, a step drill's
 * `claim.moves`, a scan drill's proved `targets`. The annotation layer chooses
 * which of those to draw and in what colour; it never invents one.
 *
 * That is what keeps `docs/PF7/PieceFirst_7_Study_Guide.md` honest. If a
 * position is corrected in `src/data`, the diagram changes with it on the next
 * `npm run generate:diagrams`, and a diagram cannot show a move the drill
 * would mark wrong.
 *
 * Moves named in SAN are converted through `chess.js`, so an unplayable one
 * throws at generation time rather than shipping as a picture of nothing.
 */

import { Chess } from "chess.js";

import { CURRICULUM } from "@/data/curriculum";
import { ENDGAME_DRILLS } from "@/data/endgame-drills";
import {
  LICHESS_BLUNDER_CHECKS,
  LICHESS_POSITIONS,
} from "@/data/lichess-positions";
import { SCAN_POSITIONS } from "@/data/scan-drills";
import { PROTOCOL_STEPS } from "@/lib/protocol-drills";
import { replayLine, sideToMove } from "@pf/notation.js";
import { withTurnFlipped } from "@pf/readout.js";
import { ANNOTATED_POSITIONS, STEP_DRILL_POSITIONS } from "@pf/step-drills.js";

const ITEM_TITLES = Object.fromEntries(
  CURRICULUM.map((item) => [item.id, item.title]),
);

// ── Move helpers ─────────────────────────────────────────────────────────────

/**
 * An arrow from a UCI move.
 * @param {string} uci e.g. "g5f7"
 * @param {string} kind annotation kind
 * @returns {object} arrow spec
 */
const uciArrow = (uci, kind) => ({
  from: uci.slice(0, 2),
  to: uci.slice(2, 4),
  kind,
});

/**
 * An arrow from a SAN move, resolved against the position it is played in.
 * @param {string} fen the position
 * @param {string} san the move, as the drill wrote it
 * @param {string} kind annotation kind
 * @returns {object} arrow spec
 * @throws {Error} if the move is not legal in that position
 */
const sanArrow = (fen, san, kind) => {
  const move = new Chess(fen)
    .moves({ verbose: true })
    .find((candidate) => candidate.san === san);
  if (!move) throw new Error(`illegal move "${san}" in ${fen}`);
  return { from: move.from, to: move.to, kind };
};

/**
 * An arrow for a move the *opponent* would play, drawn on the current board.
 * @param {string} fen the position, with the learner to move
 * @param {string} san the opponent's move
 * @param {string} kind annotation kind
 * @returns {object} arrow spec
 * @throws {Error} if the turn cannot be handed over, or the move is illegal
 */
const theirArrow = (fen, san, kind) => {
  const flipped = withTurnFlipped(fen);
  if (!flipped) throw new Error(`cannot hand over the move in ${fen}`);
  return sanArrow(flipped.fen(), san, kind);
};

/**
 * The position after a list of UCI moves.
 * @param {string} fen starting position
 * @param {string[]} moves UCI moves to play
 * @returns {string} the resulting FEN
 * @throws {Error} if any move is illegal
 */
const after = (fen, moves) => {
  const game = new Chess(fen);
  for (const uci of moves) {
    const move = game
      .moves({ verbose: true })
      .find((candidate) => candidate.lan.slice(0, 4) === uci.slice(0, 4));
    if (!move) throw new Error(`illegal solution move "${uci}" in ${fen}`);
    game.move(move);
  }
  return game.fen();
};

/**
 * SAN for a UCI move, for captions.
 * @param {string} fen the position
 * @param {string} uci the move
 * @returns {string} the move in SAN
 * @throws {Error} if the move is illegal
 */
export const sanOf = (fen, uci) => {
  const move = new Chess(fen)
    .moves({ verbose: true })
    .find((candidate) => candidate.lan.slice(0, 4) === uci.slice(0, 4));
  if (!move) throw new Error(`illegal move "${uci}" in ${fen}`);
  return move.san;
};

// ── Section 1: the key, and the protocol ─────────────────────────────────────

const KEY_DIAGRAMS = [
  { id: "key-legend", kind: "legend" },
  { id: "key-protocol", kind: "protocol-strip", steps: PROTOCOL_STEPS },
];

// ── Section 2: one position, eight steps ─────────────────────────────────────

const WORKED = ANNOTATED_POSITIONS[0];
const { fen: WORKED_FEN } = WORKED;
/** The position PF7 has to sign off on: after Nxf7 Kxf7 Qf3+ Ke6. */
const WORKED_VERIFY_FEN = after(WORKED_FEN, [...WORKED.solution, "f7e6"]);

const workedStep = (step, tag, annotations) => ({
  id: `worked-${step.toLowerCase().replace(".", "")}`,
  fen: WORKED_FEN,
  orientation: WORKED.orientation,
  tag: `${step} ${tag}`,
  alt: `Fried Liver position, ${step} ${tag}`,
  ...annotations,
});

const WORKED_DIAGRAMS = [
  workedStep("PF1", "RESET", {
    highlights: { f6: "last", d5: "last", f7: "threat" },
    arrows: [sanArrow(WORKED_FEN, "Bxd5", "idea")],
    alt: "The knight has just recaptured on d5; f7 is defended only by the king",
  }),
  workedStep("PF2", "SAFETY", {
    highlights: { g5: "bad" },
    arrows: [theirArrow(WORKED_FEN, "h6", "threat")],
  }),
  workedStep("PF3", "FORCE", {
    arrows: [
      sanArrow(WORKED_FEN, "Nxf7", "play"),
      sanArrow(WORKED_FEN, "Nxh7", "idea"),
      sanArrow(WORKED_FEN, "Bxd5", "idea"),
    ],
    highlights: { d8: "idea", h8: "idea" },
  }),
  workedStep("PF4", "BREAK", {
    arrows: [sanArrow(WORKED_FEN, "d4", "idea")],
  }),
  workedStep("PF4.5", "PREVENT", {
    arrows: [
      theirArrow(WORKED_FEN, "Nb6", "threat"),
      theirArrow(WORKED_FEN, "Be6", "threat"),
    ],
  }),
  workedStep("PF5", "PIECEFIRST", {
    highlights: { a1: "idea", b1: "idea", c1: "idea" },
  }),
  workedStep("PF6", "CALCULATE", {
    arrows: [
      sanArrow(WORKED_FEN, "Nxf7", "play"),
      sanArrow(WORKED_FEN, "d4", "idea"),
    ],
  }),
  {
    id: "worked-pf7",
    fen: WORKED_VERIFY_FEN,
    orientation: WORKED.orientation,
    tag: "PF7 VERIFY",
    highlights: { d5: "bad", e6: "threat" },
    arrows: [{ from: "c4", to: "e6", kind: "idea" }],
    alt: "After Nxf7 Kxf7 Qf3+ Ke6: the c4 bishop pins the d5 knight to the king",
  },
];

// ── Section 3: one step at a time ────────────────────────────────────────────

/**
 * A step drill as a diagram, annotated from the correct choice's own claim.
 *
 * `claim.moves` are the learner's moves, `claim.theirMoves` the opponent's, and
 * `claim.worstPiece` the square `pf5WorstPiece` names — the same three fields
 * `step-drills.test.js` re-checks against the board on every run.
 * @param {object} position an entry of `STEP_DRILL_POSITIONS`
 * @returns {object} diagram spec
 */
const stepDrillDiagram = (position) => {
  const correct = position.choices.find((choice) => choice.correct);
  const claim = correct?.claim ?? {};
  const lastMoveSquare = sanArrow(
    replayLine(position.line.slice(0, -1)).fen(),
    position.lastMove,
    "last",
  );

  return {
    id: `step-${position.id}`,
    fen: position.fen,
    orientation: position.orientation,
    tag: position.pfStep,
    alt: `${position.pfStep} drill: ${position.prompt}`,
    highlights: {
      [lastMoveSquare.to]: "last",
      ...(claim.worstPiece ? { [claim.worstPiece]: "bad" } : {}),
    },
    arrows: [
      ...(claim.moves ?? []).map((san) => sanArrow(position.fen, san, "play")),
      ...(claim.theirMoves ?? []).map((san) =>
        theirArrow(position.fen, san, "threat"),
      ),
    ],
  };
};

const STEP_DIAGRAMS = STEP_DRILL_POSITIONS.map(stepDrillDiagram);

// ── Section 4: PF2 SAFETY — the sweep ────────────────────────────────────────

/** Loose-material drills chosen for the guide, by their generated ids. */
const SAFETY_SCAN_IDS = [
  "sweep-loose-material-p-e02",
  "sweep-loose-material-p-h05",
  "scan-loose-material-p-m08",
  "sweep-loose-material-l-M-02-lichess-00pER",
];

/** The PF3 sweeps: every checking square, and every knight fork. */
const FORCE_SCAN_IDS = [
  "sweep-check-squares-p-h01",
  "sweep-knight-fork-l-M-08-lichess-01ehq",
];

const scanById = (id) => {
  const found = Object.values(SCAN_POSITIONS)
    .flat()
    .find((position) => position.id === id);
  if (!found) throw new Error(`no scan drill "${id}"`);
  return found;
};

/**
 * A scan drill as a question board and an answer board.
 *
 * The answer is the drill's own `targets` array — proved from the board by
 * `proveTargets()` in `@pf/scan-drills.js`, not searched, which is why marking
 * it up costs nothing and cannot disagree with the app.
 * @param {string} prefix diagram id prefix
 * @param {string} id the drill's generated id
 * @param {number} index position in its section
 * @returns {object[]} two diagram specs
 */
const scanPair = (prefix, id, index) => {
  const drill = scanById(id);
  const shared = { fen: drill.fen, orientation: drill.orientation };
  const kind = drill.rule === "loose-material" ? "bad" : "play";
  return [
    {
      ...shared,
      id: `${prefix}-q${index}`,
      tag: `${drill.pfStep} · question`,
      alt: drill.prompt.replaceAll("**", ""),
    },
    {
      ...shared,
      id: `${prefix}-a${index}`,
      tag: `${drill.pfStep} · answer`,
      dots: drill.targets.map((square) => ({ square, kind })),
      highlights: Object.fromEntries(
        drill.targets.map((square) => [square, kind]),
      ),
      alt: `Answer: ${drill.targets.join(", ")}`,
    },
  ];
};

const SCAN_DIAGRAMS = SAFETY_SCAN_IDS.flatMap((id, index) =>
  scanPair("sweep", id, index + 1),
);

const FORCE_SCAN_DIAGRAMS = FORCE_SCAN_IDS.flatMap((id, index) =>
  scanPair("forcescan", id, index + 1),
);

/** The scan drills the guide quotes, for its captions. */
export const SCAN_USED = [...SAFETY_SCAN_IDS, ...FORCE_SCAN_IDS].map(scanById);

// ── Section 5: PF3 FORCE — the motif library ─────────────────────────────────

/** One position per motif: `[curriculum item, index into its positions]`. */
const MOTIF_PICKS = [
  ["T-01", 0],
  ["T-05", 0],
  ["T-06", 0],
  ["T-08", 0],
  ["T-11", 0],
  ["T-15", 0],
  ["T-18", 0],
  ["T-30", 0],
  ["M-01", 0],
  ["M-02", 0],
  ["M-07", 0],
];

/**
 * A motif as a question board and one or two answer boards.
 *
 * The answer boards draw the solution the drill grades against: the learner's
 * moves green, the forced reply amber. A line longer than two plies gets a
 * second board, because an arrow drawn from a square the piece has already left
 * is a picture of a different position.
 * @param {string} itemId curriculum item
 * @param {number} index which of the item's positions
 * @returns {object[]} diagram specs
 */
const motifDiagrams = (itemId, index) => {
  const position = LICHESS_POSITIONS[itemId]?.[index];
  if (!position) throw new Error(`no position ${itemId}[${index}]`);
  const orientation = sideToMove(position.fen);
  const title = ITEM_TITLES[itemId];
  const slug = itemId.toLowerCase();
  const [first, reply, third, fourth] = position.solution;

  const boards = [
    {
      id: `force-${slug}-q`,
      fen: position.fen,
      orientation,
      tag: `${itemId} · question`,
      alt: `${title}: find the move`,
    },
    {
      id: `force-${slug}-a`,
      fen: position.fen,
      orientation,
      tag: `${itemId} · answer`,
      arrows: [
        uciArrow(first, "play"),
        ...(reply ? [uciArrow(reply, "threat")] : []),
      ],
      alt: `${title}: ${sanOf(position.fen, first)}`,
    },
  ];

  if (third) {
    const fen = after(position.fen, [first, reply]);
    boards.push({
      id: `force-${slug}-a2`,
      fen,
      orientation,
      tag: `${itemId} · and then`,
      arrows: [
        uciArrow(third, "play"),
        ...(fourth ? [uciArrow(fourth, "threat")] : []),
      ],
      alt: `${title}: and then ${sanOf(fen, third)}`,
    });
  }

  return boards;
};

const MOTIF_DIAGRAMS = MOTIF_PICKS.flatMap(([itemId, index]) =>
  motifDiagrams(itemId, index),
);

/** The motifs the guide walks, with the moves it names in its captions. */
export const MOTIFS_USED = MOTIF_PICKS.map(([itemId, index]) => {
  const position = LICHESS_POSITIONS[itemId][index];
  const [first, reply, third] = position.solution;
  const secondFen = third ? after(position.fen, [first, reply]) : null;
  return {
    itemId,
    title: ITEM_TITLES[itemId],
    id: position.id,
    rating: position.rating,
    orientation: sideToMove(position.fen),
    firstSan: sanOf(position.fen, first),
    replySan: reply ? sanOf(after(position.fen, [first]), reply) : null,
    thirdSan: third ? sanOf(secondFen, third) : null,
  };
});

// ── Section 6: PF7 VERIFY — the blunder check ────────────────────────────────

/** Blunder checks chosen for the guide, three that fail and two that pass. */
const VERIFY_IDS = [
  "verify-0009B",
  "verify-000Pw",
  "verify-0000D",
  "verify-001uD-safe",
  "verify-001wR-safe",
];

const verifyById = (id) => {
  const found = LICHESS_BLUNDER_CHECKS.find((check) => check.id === id);
  if (!found) throw new Error(`no blunder check "${id}"`);
  return found;
};

const verifyPair = (id, index) => {
  const check = verifyById(id);
  const orientation = sideToMove(check.fen);
  const candidateSan = sanOf(check.fen, check.candidate);
  const boards = [
    {
      id: `verify-q${index}`,
      fen: check.fen,
      orientation,
      tag: "PF7 · is it safe?",
      arrows: [uciArrow(check.candidate, "idea")],
      alt: `Is ${candidateSan} safe here?`,
    },
  ];

  if (check.safe) {
    boards.push({
      id: `verify-a${index}`,
      fen: check.fen,
      orientation,
      tag: "PF7 · safe",
      arrows: [uciArrow(check.candidate, "play")],
      alt: `${candidateSan} survives the scan`,
    });
  } else {
    const fen = after(check.fen, [check.candidate]);
    boards.push({
      id: `verify-a${index}`,
      fen,
      orientation,
      tag: "PF7 · not safe",
      arrows: [uciArrow(check.refutation, "bad")],
      alt: `${candidateSan} loses to ${sanOf(fen, check.refutation)}`,
    });
  }

  return boards;
};

const VERIFY_DIAGRAMS = VERIFY_IDS.flatMap((id, index) =>
  verifyPair(id, index + 1),
);

/** The blunder checks the guide quotes, with their moves in SAN. */
export const VERIFY_USED = VERIFY_IDS.map((id) => {
  const check = verifyById(id);
  const candidateSan = sanOf(check.fen, check.candidate);
  return {
    id,
    rating: check.rating,
    safe: check.safe,
    orientation: sideToMove(check.fen),
    candidateSan,
    refutationSan: check.refutation
      ? sanOf(after(check.fen, [check.candidate]), check.refutation)
      : null,
  };
});

// ── Section 7: the endgames that must be automatic ───────────────────────────

/** One drill per endgame item the guide covers. */
const ENDGAME_IDS = [
  "krk-corner",
  "key-squares-win",
  "square-race",
  "trebuchet",
  "pawn-breakthrough",
  "lucena",
  "philidor",
  "rook-behind-passer",
  "wrong-bishop",
  "fortress-bishop-holds-promotion-square",
];

const endgameById = (id) => {
  const found = ENDGAME_DRILLS.find((drill) => drill.id === id);
  if (!found) throw new Error(`no endgame drill "${id}"`);
  return found;
};

const ENDGAME_DIAGRAMS = ENDGAME_IDS.map((id) => {
  const drill = endgameById(id);
  return {
    id: `end-${drill.id}`,
    fen: drill.fen,
    orientation: drill.studentColor,
    tag: `${drill.itemId} · ${drill.goal === "win" ? "win" : "hold"}`,
    alt: `${ITEM_TITLES[drill.itemId]}: ${drill.concept}`,
  };
});

/** The endgame drills the guide covers, for its captions. */
export const ENDGAMES_USED = ENDGAME_IDS.map((id) => {
  const drill = endgameById(id);
  return { ...drill, title: ITEM_TITLES[drill.itemId] };
});

// ── Section 8: five ways games are lost ──────────────────────────────────────

/**
 * One board per characteristic error, with the step that would have caught it.
 *
 * Drawn from the Lichess tiers rather than `puzzles.js`: those positions are
 * real games with an engine-verified solution, and several hand-curated entries
 * do not survive a second look even when their moves are legal — see the
 * `isPlayableLine` note in CLAUDE.md.
 */
const GALLERY_PICKS = [
  { itemId: "T-17", index: 0, step: "PF2" },
  { itemId: "T-36", index: 1, step: "PF2" },
  { itemId: "T-37", index: 0, step: "PF3" },
  { itemId: "T-16", index: 0, step: "PF3" },
  { itemId: "T-25", index: 1, step: "PF6" },
];

const galleryDiagram = ({ itemId, index, step }) => {
  const position = LICHESS_POSITIONS[itemId]?.[index];
  if (!position) throw new Error(`no position ${itemId}[${index}]`);
  const [first, reply] = position.solution;
  return {
    id: `gallery-${itemId.toLowerCase()}`,
    fen: position.fen,
    orientation: sideToMove(position.fen),
    tag: `${step} · ${ITEM_TITLES[itemId].toLowerCase()}`,
    arrows: [
      uciArrow(first, "play"),
      ...(reply ? [uciArrow(reply, "threat")] : []),
    ],
    alt: `${ITEM_TITLES[itemId]}: ${sanOf(position.fen, first)}`,
  };
};

const GALLERY_DIAGRAMS = GALLERY_PICKS.map(galleryDiagram);

/** The gallery, with each line's moves in SAN, for the guide's captions. */
export const GALLERY_USED = GALLERY_PICKS.map(({ itemId, index, step }) => {
  const position = LICHESS_POSITIONS[itemId][index];
  const sans = [];
  let { fen } = position;
  for (const uci of position.solution) {
    sans.push(sanOf(fen, uci));
    fen = after(fen, [uci]);
  }
  return {
    itemId,
    step,
    title: ITEM_TITLES[itemId],
    id: position.id,
    rating: position.rating,
    orientation: sideToMove(position.fen),
    line: sans,
  };
});

// ── The whole set ────────────────────────────────────────────────────────────

/** Every diagram the guide uses, in the order it uses them. */
export const DIAGRAMS = [
  ...KEY_DIAGRAMS,
  ...WORKED_DIAGRAMS,
  ...STEP_DIAGRAMS,
  ...SCAN_DIAGRAMS,
  ...FORCE_SCAN_DIAGRAMS,
  ...MOTIF_DIAGRAMS,
  ...VERIFY_DIAGRAMS,
  ...ENDGAME_DIAGRAMS,
  ...GALLERY_DIAGRAMS,
];

/** The step drills the guide walks, with their prompts and answers. */
export const STEP_DRILLS_USED = STEP_DRILL_POSITIONS.map((position) => ({
  id: position.id,
  pfStep: position.pfStep,
  prompt: position.prompt,
  lastMove: position.lastMove,
  orientation: position.orientation,
  answer: position.choices.find((choice) => choice.correct),
  traps: position.choices.filter((choice) => !choice.correct),
}));

/** The worked example, for the guide's captions. */
export const WORKED_USED = {
  line: WORKED.line,
  motif: WORKED.motif,
  answerSan: WORKED.answerSan,
  stepAnswers: WORKED.stepAnswers,
  orientation: WORKED.orientation,
};
