import { isError, winChance } from "@pf/verdict.js";

/**
 * The learner's chance to win after each of their moves, from the saved turns.
 * @param {object[]} rows saved turns, of this game and others
 * @param {string} gameId the game shown
 * @param {{san: string}[]} history its moves
 * @param {number|null} outcome 1 for a win, 0.5 a draw, 0 a loss; null while
 *   the game is on
 * @returns {{index: number, win: number, isMistake: boolean}[]} in move order;
 *   `index` is the move's place in `history`
 */
export const winHistory = (rows, gameId, history, outcome = null) => {
  const points = rows
    .filter(
      ({ gameId: id, ply, final }) =>
        id === gameId && history[ply]?.san === final.san,
    )
    .toSorted((a, b) => a.ply - b.ply)
    .map(({ ply, final }) => ({
      index: ply,
      win: winChance(final),
      isMistake: isError(final.verdict) && !final.changesNothing,
    }));
  const last = history.length - 1;
  if (outcome !== null && last >= 0) {
    const end = points.find(({ index }) => index === last);
    if (end) end.win = outcome;
    else points.push({ index: last, win: outcome, isMistake: false });
  }
  return points.filter(({ win }) => win !== null);
};
