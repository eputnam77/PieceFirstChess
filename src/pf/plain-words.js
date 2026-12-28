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

/** A test for the moves a sentence describes, or null when it says nothing clear. */
const matcherFor = (text, learnerMove) => {
  if (NEGATION.test(text)) return null;

  const victim = victimIn(text);
  const attacker = attackerIn(text);
  const isRecapture =
    /\brecaptur|\b(?:takes?|captures?)\s+(?:it|back|that)\b/.test(text);
  if (victim || (isRecapture && learnerMove)) {
    return (move) =>
      Boolean(move.captured) &&
      (victim ? move.captured === victim : move.to === learnerMove.to) &&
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
