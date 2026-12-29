import { defaultPieces } from "react-chessboard";

const isAt = (squares, column, row) =>
  squares.some(([c, r]) => c === column && r === row);

/** A small picture of part of a board. The words beside it say what it shows. */
const MiniBoard = ({
  size,
  pieces,
  dots = [],
  rings = [],
  ring = "#f59e0b",
  arrow,
}) => (
  <div
    aria-hidden="true"
    className="relative grid h-24 w-24 overflow-hidden rounded-md"
    style={{
      gridTemplateColumns: `repeat(${size}, 1fr)`,
      gridTemplateRows: `repeat(${size}, 1fr)`,
    }}
  >
    {Array.from({ length: size * size }, (_, index) => {
      const column = index % size;
      const row = Math.floor(index / size);
      const found = pieces.find(([, square]) => isAt([square], column, row));
      const Piece = found && defaultPieces[found[0]];
      const isRinged = size === 1 || isAt(rings, column, row);
      return (
        <div
          key={index}
          className="relative flex items-center justify-center"
          style={{
            backgroundColor: (row + column) % 2 === 0 ? "#edeed1" : "#779952",
            boxShadow: isRinged
              ? `inset 0 0 0 ${size === 1 ? 7 : 3}px ${ring}`
              : undefined,
          }}
        >
          {Piece && <Piece />}
          {isAt(dots, column, row) && (
            <span className="h-2 w-2 rounded-full bg-blue-600" />
          )}
        </div>
      );
    })}
    {arrow && (
      <svg viewBox="0 0 96 96" className="absolute inset-0">
        <path d="M20 76L66 30" stroke={arrow} strokeWidth="7" />
        <path d="M80 16L73 37L59 23Z" fill={arrow} />
      </svg>
    )}
  </div>
);

export default MiniBoard;
