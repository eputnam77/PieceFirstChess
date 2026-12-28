/**
 * Turns "they might take my queen" into the moves it could mean.
 *
 * No AI: it knows a few common phrases and checks them against the legal moves.
 * When it isn't sure it returns nothing, so a sentence is never judged on a
 * guess about what it meant.
 */

import { Chess } from "chess.js";

import { parseCandidate } from "@pf/proposal.js";

const PIECES = {
  pawn: "p",
  knight: "n",
  horse: "n",
  bishop: "b",
  rook: "r",
  castle: "r",
  queen: "q",
  king: "k",
};
const PIECE = `(${Object.keys(PIECES).join("|")})s?`;
const TAKE =
  "(?:takes?|taking|captures?|capturing|wins?|winning|grabs?|grabbing)";
const TAKEN = "(?:taken|captured|lost|gone)";

/** "They can't take my queen" must not be read as "they take my queen". */
const NEGATION = /\b(?:not|no|never|nothing|cannot|cant|wont|dont)\b|n['’]t\b/;

const find = (text, ...patterns) => {
  for (const pattern of patterns) {
    const match = text.match(new RegExp(pattern));
    if (match) return PIECES[match[1]];
  }
  return undefined;
};

/** Which piece is taken: "take my queen", "lose the rook", "queen is taken". */
const victimIn = (text) =>
  find(
    text,
    `\\b${TAKE}\\s+(?:(?:my|the|that|your)\\s+)?${PIECE}\\b`,
    `\\b(?:lose|losing|loses)\\s+(?:(?:my|the|a)\\s+)?${PIECE}\\b`,
    `\\b${PIECE}\\s+(?:\\w+\\s+){0,3}${TAKEN}\\b`,
  );

/** Which piece takes: "their knight takes", "with the bishop". */
const attackerIn = (text) =>
  find(
    text,
    `\\b${PIECE}\\s+(?:(?:can|could|will|might|may|would|just)\\s+)*${TAKE}\\b`,
    `\\b(?:with|by)\\s+(?:(?:a|the|their|his|her)\\s+)?${PIECE}\\b`,
  );

const SQUARE = "([a-h][1-8])";

/** The square a capture lands on: "takes c7", "takes the pawn on c7". */
const takenOn = (text) =>
  text.match(
    new RegExp(
      `\\b${TAKE}\\s+(?:(?:my|the|that|your)\\s+)?(?:${PIECE}\\s+)?(?:on\\s+)?${SQUARE}\\b`,
    ),
  )?.[2];

/** A plain move: "knight to f3", "move my pawn to d4". */
const journeyIn = (text) => {
  const match = text.match(
    new RegExp(`\\b${PIECE}\\s+(?:goes\\s+)?to\\s+${SQUARE}\\b`),
  );
  return match && { piece: PIECES[match[1]], to: match[2] };
};

/** A test for the moves a sentence describes, or null when it says nothing clear. */
const matcherFor = (text, learnerMove) => {
  if (NEGATION.test(text)) return null;

  const journey = journeyIn(text);
  if (journey) {
    return (move) => move.piece === journey.piece && move.to === journey.to;
  }
  const trade = text.match(
    new RegExp(`\\b(?:trade|swap|exchange)s?\\s+(?:the\\s+)?${PIECE}\\b`),
  );
  if (trade) {
    const piece = PIECES[trade[1]];
    return (move) => move.piece === piece && move.captured === piece;
  }
  const victim = victimIn(text);
  const attacker = attackerIn(text);
  const target = takenOn(text);
  const isRecapture =
    /\brecaptur|\b(?:takes?|captures?)\s+(?:it|back|that)\b/.test(text);
  if (victim || target || (isRecapture && learnerMove)) {
    return (move) =>
      Boolean(move.captured) &&
      (!victim || move.captured === victim) &&
      ((victim && !target) || move.to === (target ?? learnerMove.to)) &&
      (!attacker || move.piece === attacker);
  }
  if (/\b(?:check)?mates?\b/.test(text)) return (move) => /#/.test(move.san);
  if (/\bchecks?\b/.test(text)) return (move) => /[+#]/.test(move.san);
  return null;
};

/** Moves written in notation somewhere in the sentence, like "maybe Nxd4". */
const movesNamed = (fen, text) =>
  text
    .split(/[\s,;!?]+/)
    .map((word) => word.replace(/\.+$/, ""))
    // A bare square could be a place as easily as a pawn move.
    .filter((word) => /^(?:[KQRBN]|[a-h]x|O-O)/.test(word))
    .map((word) => parseCandidate(fen, word))
    .filter(Boolean);

/**
 * The legal moves a sentence could mean.
 * @param {string} fen the position, with the opponent to move
 * @param {string} text what the learner typed
 * @param {{to: string}} [learnerMove] their own move, for "takes it back"
 * @returns {Array<{uci: string, san: string, from: string, to: string}>} the
 *   moves, or [] when nothing legal clearly matches
 */
export const movesMeant = (fen, text, learnerMove) => {
  const legal = new Chess(fen).moves({ verbose: true });
  const asItems = (moves) =>
    moves.map(({ lan: uci, san, from, to }) => ({ uci, san, from, to }));

  const exact = parseCandidate(fen, text);
  const named = NEGATION.test(text.toLowerCase()) ? [] : movesNamed(fen, text);
  const written = new Set([exact, ...named].filter(Boolean).map((m) => m.uci));
  if (written.size > 0) {
    return asItems(legal.filter((move) => written.has(move.lan)));
  }

  const matches = matcherFor(text.toLowerCase(), learnerMove);
  return matches ? asItems(legal.filter((move) => matches(move))) : [];
};

// ── The learner's own pieces and moves ───────────────────────────────────────

const NO_MATCH =
  "I couldn't match that to a legal move. Try “knight takes pawn”, or a move like Nf3.";
const MANY_MATCH =
  "More than one move fits that. Add the square, like “knight takes e5”, or use the board.";

/**
 * The one move of their own that the learner means. It never picks between two,
 * or says which moves fit, because finding them is the learner's job.
 * @param {string} fen the position, with the learner to move
 * @param {string} text what they typed
 * @returns {{uci: string}|{error: string}} the move, or what to tell them
 */
export const ownMoveMeant = (fen, text) => {
  const exact = parseCandidate(fen, text);
  if (exact) return exact;

  const words = text.toLowerCase();
  if (NEGATION.test(words)) return { error: NO_MATCH };
  const legal = new Chess(fen).moves({ verbose: true });
  const named = movesNamed(fen, text).map(({ uci }) => uci);
  const mover = words.match(new RegExp(`\\b${PIECE}\\b`));

  let fits = () => false;
  if (named.length > 0) {
    fits = (move) => named.includes(move.lan);
  } else if (/\bcastl(?:e|es|ing)\b/.test(words) && !victimIn(words)) {
    fits = (move) =>
      move.san.startsWith("O-O") &&
      (!/queen/.test(words) || move.san.startsWith("O-O-O")) &&
      (!/king|short/.test(words) || !move.san.startsWith("O-O-O"));
  } else if (mover) {
    // Without a piece, "check" would find the check for them.
    const describes = matcherFor(words) ?? fits;
    const isCheck = /\bchecks?\b/.test(words) && !victimIn(words);
    fits = (move) =>
      describes(move) && (!isCheck || move.piece === PIECES[mover[1]]);
  }

  // A promotion is four moves but one idea.
  const matches = new Map(
    legal
      .filter((move) => fits(move))
      .map((move) => [move.from + move.to, move]),
  );
  if (matches.size === 0) return { error: NO_MATCH };
  if (matches.size > 1) return { error: MANY_MATCH };
  const [{ from, to }] = matches.values();
  return { uci: from + to };
};

/**
 * The learner's own pieces that a sentence names: "my queen", "knight on c3",
 * "e4 and the rook".
 * @param {string} fen the position, with the learner to move
 * @param {string} text what they typed
 * @returns {{squares: string[]}|{error: string}} the squares, or what to tell them
 */
export const ownSquaresMeant = (fen, text) => {
  const words = text.toLowerCase();
  const game = new Chess(fen);
  const mine = game
    .board()
    .flat()
    .filter((piece) => piece?.color === game.turn());
  const squares = new Set();
  const mentions = words.matchAll(
    new RegExp(
      `\\b${PIECE}\\b(?:\\s+(?:on|at)?\\s*${SQUARE}\\b)?|\\b${SQUARE}\\b`,
      "g",
    ),
  );
  for (const [mention, name, after, bare] of NEGATION.test(words)
    ? []
    : mentions) {
    const square = after ?? bare;
    const found = mine.filter(
      (piece) =>
        (!square || piece.square === square) &&
        (!name || piece.type === PIECES[name]),
    );
    if (found.length === 0) {
      return {
        error: `You don't have a ${name ?? "piece"}${square ? ` on ${square}` : ""}.`,
      };
    }
    if (found.length > 1 && !mention.endsWith("s")) {
      return {
        error: `You have more than one ${name}. Add the square, like “${name} on ${found[0].square}”.`,
      };
    }
    for (const piece of found) squares.add(piece.square);
  }
  return squares.size > 0
    ? { squares: [...squares] }
    : { error: "Name a piece or a square, like “my queen” or e4." };
};

/** Typed instead of pressing a button: "none", or "I don't know". */
export const buttonMeant = (text) => {
  const words = text
    .toLowerCase()
    .replaceAll("’", "'")
    .replaceAll(/[.!?]/g, "")
    .trim();
  if (
    /^(?:none|nothing|no|nope|nothing serious|nothing to worry about)$/.test(
      words,
    )
  ) {
    return "none";
  }
  return /^(?:(?:i )?(?:don't|dont) know|dunno|idk|(?:i'm |im )?not sure|no idea|skip|pass)$/.test(
    words,
  )
    ? "skip"
    : null;
};
