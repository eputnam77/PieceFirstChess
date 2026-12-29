/**
 * What Learn shows. Squares are [column, row] from the top left of a small
 * board. `dots` are squares a piece can go to, `rings` are squares to notice.
 */
import { TERMS } from "@pf/explain";

/** Every square on one line from `from`, up to the edge of the board. */
const ray = ([column, row], [across, down], size) => {
  const squares = [];
  for (
    let c = column + across, r = row + down;
    c >= 0 && r >= 0 && c < size && r < size;
    c += across, r += down
  ) {
    squares.push([c, r]);
  }
  return squares;
};
const STRAIGHT = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];
const DIAGONAL = [
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
];
const CENTER = [2, 2];
const slides = (ways) => ways.flatMap((way) => ray(CENTER, way, 5));
const steps = (ways) => ways.map(([across, down]) => [2 + across, 2 + down]);
const KNIGHT = [
  [1, 2],
  [2, 1],
  [2, -1],
  [1, -2],
  [-1, -2],
  [-2, -1],
  [-2, 1],
  [-1, 2],
];

export const PIECES = [
  {
    name: "King",
    size: 5,
    pieces: [["wK", CENTER]],
    dots: steps([...STRAIGHT, ...DIAGONAL]),
    about: "One square in any direction. If it is trapped, you lose.",
  },
  {
    name: "Queen (9)",
    size: 5,
    pieces: [["wQ", CENTER]],
    dots: slides([...STRAIGHT, ...DIAGONAL]),
    about: "Any distance, straight or diagonal.",
  },
  {
    name: "Rook (5)",
    size: 5,
    pieces: [["wR", CENTER]],
    dots: slides(STRAIGHT),
    about: "Any distance in a straight line.",
  },
  {
    name: "Bishop (3)",
    size: 5,
    pieces: [["wB", CENTER]],
    dots: slides(DIAGONAL),
    about: "Any distance diagonally, so it stays on one color.",
  },
  {
    name: "Knight (3)",
    size: 5,
    pieces: [["wN", CENTER]],
    dots: steps(KNIGHT),
    about: "Two squares one way and one to the side. It can jump over pieces.",
  },
  {
    name: "Pawn (1)",
    size: 5,
    pieces: [
      ["wP", [2, 3]],
      ["bP", [1, 2]],
      ["bP", [3, 2]],
    ],
    dots: [
      [2, 2],
      [2, 1],
    ],
    rings: [
      [1, 2],
      [3, 2],
    ],
    about:
      "One square forward, or two on its first move. It takes diagonally. On the last row it becomes another piece.",
  },
];

export const WORDS = [
  {
    name: "Check",
    size: 4,
    pieces: [
      ["bK", [2, 0]],
      ["wR", [2, 3]],
    ],
    rings: [[2, 0]],
    about: "The king is attacked, and must be made safe at once.",
  },
  {
    name: "Checkmate",
    size: 4,
    pieces: [
      ["bK", [3, 0]],
      ["wQ", [2, 1]],
      ["wK", [1, 2]],
    ],
    rings: [[3, 0]],
    about: "The king is attacked and nothing saves it. That wins the game.",
  },
  {
    name: "Fork",
    size: 4,
    pieces: [
      ["wN", [1, 2]],
      ["bK", [0, 0]],
      ["bR", [2, 0]],
    ],
    rings: [
      [0, 0],
      [2, 0],
    ],
    about: TERMS.fork,
  },
  {
    name: "Pin",
    size: 4,
    pieces: [
      ["wB", [0, 3]],
      ["bN", [2, 1]],
      ["bK", [3, 0]],
    ],
    rings: [[2, 1]],
    about: TERMS.pin,
  },
  {
    name: "Skewer",
    size: 4,
    pieces: [
      ["wR", [0, 1]],
      ["bK", [2, 1]],
      ["bQ", [3, 1]],
    ],
    rings: [
      [2, 1],
      [3, 1],
    ],
    about: TERMS.skewer,
  },
  {
    name: "Loose piece",
    size: 4,
    pieces: [
      ["wN", [1, 2]],
      ["bB", [3, 0]],
    ],
    rings: [[1, 2]],
    about: "Nothing defends it, so it can be taken for free.",
  },
  {
    name: "Passed pawn",
    size: 4,
    pieces: [
      ["wP", [1, 2]],
      ["bP", [3, 1]],
    ],
    dots: [
      [1, 1],
      [1, 0],
    ],
    about: TERMS.passed,
  },
  {
    name: "Open file",
    size: 4,
    pieces: [
      ["wR", [1, 3]],
      ["wP", [0, 2]],
      ["bP", [2, 1]],
    ],
    dots: [
      [1, 2],
      [1, 1],
      [1, 0],
    ],
    about: TERMS["open file"],
  },
];

/** The coach's marks. `ring` and `arrow` are the colors drawn on the board. */
export const MARKS = [
  {
    name: "Purple frame",
    size: 1,
    pieces: [["wN", [0, 0]]],
    ring: "#a855f7",
    about: "A clue: a piece worth a look.",
  },
  {
    name: "Orange frame",
    size: 1,
    pieces: [["wN", [0, 0]]],
    ring: "#f59e0b",
    about: "Look here before you move.",
  },
  {
    name: "Blue frame",
    size: 1,
    pieces: [["wN", [0, 0]]],
    ring: "#3b82f6",
    about: "You picked this as an answer.",
  },
  {
    name: "Green arrow",
    size: 3,
    pieces: [["wB", [0, 2]]],
    arrow: "#16a34a",
    about: "The best move. Blue arrows are good too.",
  },
  {
    name: "Orange arrow",
    size: 3,
    pieces: [["wB", [0, 2]]],
    arrow: "#f59e0b",
    about: "The move you chose, before you confirm it.",
  },
];
