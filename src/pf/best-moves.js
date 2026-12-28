/**
 * "Show best moves": the answer, for a learner who asks for it.
 *
 * Two searches must agree before a move is shown: the one made when the turn
 * began, and a deeper one of just these moves. A shown move is within
 * {@link SHOWN_CP} of the best in the first search, which is the one that
 * prices it once proposed, so the coach can't show a move and then object to it.
 *
 * Pure: it is given engine lines and never asks for any.
 */

import { explainMove } from "@pf/explain.js";
import { uciToSan } from "@pf/proposal.js";
import { candidateSpread } from "@pf/verdict.js";

/** Few enough to compare at a glance. */
const MAX_SHOWN = 3;
/** A move this much worse than the best is not shown, in centipawns. */
const SHOWN_CP = 50;

const closeOnes = (lines) =>
  candidateSpread(lines).filter(({ uci, cpLoss }) => uci && cpLoss <= SHOWN_CP);

/**
 * The moves worth a second look before they are shown.
 * @param {Array<object>} lines engine lines for the learner's position
 * @returns {string[]} moves in UCI, best first
 */
export const movesToConfirm = (lines) =>
  closeOnes(lines)
    .slice(0, MAX_SHOWN)
    .map(({ uci }) => uci);

/**
 * The moves to show.
 * @param {object} options inputs
 * @param {string} options.fen the position, learner to move
 * @param {Array<object>} options.lines engine lines from the start of the turn
 * @param {Array<object>} options.confirmed lines from the deeper search of
 *   {@link movesToConfirm}
 * @param {object|null} [options.lastMove] the opponent's move before it
 * @returns {Array<{uci: string, san: string, from: string, to: string, isBest: boolean, why: string|null}>}
 *   best first; empty when nothing could be confirmed
 */
export const bestMovesFor = ({ fen, lines, confirmed, lastMove = null }) => {
  const [first] = movesToConfirm(lines);
  const known = new Set(movesToConfirm(lines));
  return closeOnes(confirmed)
    .filter(({ uci }) => known.has(uci))
    .toSorted((a, b) => Number(b.uci === first) - Number(a.uci === first))
    .map((line) => ({
      uci: line.uci,
      san: uciToSan(fen, line.uci),
      from: line.uci.slice(0, 2),
      to: line.uci.slice(2, 4),
      isBest: line.uci === first,
      why:
        explainMove({
          fen,
          pv: line.pv,
          cp: line.cp,
          mate: line.mateIn,
          previous: lastMove,
        })?.text ?? null,
    }));
};
