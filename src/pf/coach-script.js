/**
 * What the coach says aloud: which lines, and how chess notation is read.
 *
 * It speaks only what is already on screen, so it can't give away anything the
 * panel doesn't. Pure.
 */

const PIECE = { K: "king", Q: "queen", R: "rook", B: "bishop", N: "knight" };
const MOVE =
  /\b(?:(O-O(?:-O)?)|([KQRBN])?([a-h])?([1-8])?(x)?([a-h][1-8])(?:=([QRBN]))?)([+#])?(?![\w-])/g;
/** Where a pause is already coming. */
const PAUSE = /^\s*(?:[),.:;?!”]|$)/;

/** A capital keeps "a5" from being read as "uh five". */
const squareAloud = (square) => square.toUpperCase();

const fromAloud = (file, rank) => {
  if (file && rank) return ` from ${squareAloud(file + rank)}`;
  if (file) return ` from the ${file.toUpperCase()}-file`;
  return rank ? ` from rank ${rank}` : "";
};

/**
 * Turn the coach's text into words to be spoken.
 * @param {string} text text with moves such as "Nxf3+" in it
 * @returns {string} for example "knight takes F3, check"
 */
export const toSpeech = (text) =>
  text.replaceAll(
    MOVE,
    (all, castling, piece, file, rank, takes, to, promotion, mark, at) => {
      let words;
      if (castling) {
        words = castling === "O-O" ? "kingside castling" : "queenside castling";
      } else if (piece) {
        words = `${PIECE[piece]}${fromAloud(file, rank)} ${takes ? "takes" : "to"} ${squareAloud(to)}`;
      } else {
        words = `${takes ? "pawn takes " : ""}${squareAloud(to)}`;
      }
      if (promotion) words += `, promoting to a ${PIECE[promotion]}`;
      if (mark) words += mark === "#" ? ", checkmate" : ", check";
      const needsPause =
        (promotion || mark) && !PAUSE.test(text.slice(at + all.length));
      return needsPause ? `${words},` : words;
    },
  );

/**
 * How the game ended, for the learner.
 * @param {object} game a `chess.js` position
 * @param {string} playerColor "white" or "black"
 * @returns {string|null} a sentence or two, or null while the game goes on
 */
export const resultText = (game, playerColor) => {
  if (!game.isGameOver()) return null;
  if (!game.isCheckmate()) return "The game is over. It's a draw.";
  return game.turn() === playerColor[0]
    ? "The game is over. They won by checkmate."
    : "The game is over. You won by checkmate.";
};

const promptText = ({ turn, question, promotion, result }) => {
  if (result) return result;
  if (promotion) return "Promote to which piece?";
  if (question) return question.text;
  if (turn.stage === "choosing") return "Your move. What do you want to play?";
  if (turn.stage === "proposed") return `You want ${turn.proposal.san}. Why?`;
  return turn.stage === "challenged" ? turn.challenge.text : null;
};

const startersText = (starters) => {
  const pieces = starters.map(({ name, fact }) => `${name} ${fact}.`).join(" ");
  return starters.length > 1
    ? `Take a look at these pieces. ${pieces}`
    : `Only one of your pieces can move. ${pieces}`;
};

const bestMovesText = (moves) =>
  moves
    .map(
      ({ san, isBest, why }) =>
        `${san} is ${isBest ? "best" : "good"}${why ? `: it ${why}` : ""}.`,
    )
    .join(" ");

/**
 * Everything on screen worth saying, in reading order. A line's key stays the
 * same for as long as it is showing.
 * @param {object} shown what the screen shows
 * @param {object} shown.turn the turn state
 * @param {object|null} shown.question the question being asked
 * @param {object[]|null} shown.starters the pieces pointed at
 * @param {object[]|null} [shown.bestMoves] the best moves, once asked for
 * @param {object|null} shown.promotion a promotion waiting for a piece
 * @param {{san: string, ply: number}|null} shown.theirMove the opponent's move,
 *   when it was the last one
 * @param {string|null} shown.result how the game ended
 * @param {{habit: string}|null} [shown.focus] what to work on this game
 * @returns {Array<{key: string, text: string}>} the lines
 */
export const spokenLines = (shown) => {
  const { turn, starters, bestMoves, theirMove, result, focus } = shown;
  const lines = [];
  const add = (kind, text, id = text) => {
    if (text) lines.push({ key: `${kind}|${id}`, text });
  };

  if (focus) add("focus", `One thing for this game. ${focus.habit}`);
  const { feedback } = turn;
  if (feedback) {
    const text = [feedback.text, feedback.term?.meaning]
      .filter(Boolean)
      .join(" ");
    add("feedback", text, `${feedback.san}|${text}`);
  }
  if (theirMove) {
    add("theirs", `They played ${theirMove.san}.`, theirMove.ply);
  }
  if (!result) add("response", turn.response?.text);
  add("prompt", promptText(shown));
  if (starters) add("starters", startersText(starters));
  if (bestMoves) add("best", bestMovesText(bestMoves));
  return lines;
};
