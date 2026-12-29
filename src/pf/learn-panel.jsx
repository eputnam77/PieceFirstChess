import { MARKS, PIECES, WORDS } from "@pf/learn-content";
import MiniBoard from "@pf/mini-board";

const Gallery = ({ items }) => (
  <dl className="grid grid-cols-[repeat(auto-fill,minmax(145px,1fr))] gap-3">
    {items.map(({ name, about, ...picture }) => (
      <div key={name}>
        <MiniBoard {...picture} />
        <dt className="mt-1 text-sm font-semibold">{name}</dt>
        <dd className="text-[13px] leading-snug text-muted-foreground">
          {about}
        </dd>
      </div>
    ))}
  </dl>
);

const Section = ({ title, isOpen = false, children }) => (
  <details open={isOpen} className="border-t border-border py-2">
    <summary className="cursor-pointer text-[15px] font-semibold">
      {title}
    </summary>
    <div className="space-y-2 pt-2 text-sm">{children}</div>
  </details>
);

const Key = ({ children }) => (
  <kbd className="rounded border border-border bg-secondary px-1.5 py-0.5 text-xs text-muted-foreground">
    {children}
  </kbd>
);

/** Reference, below the board: the pieces, the coach's words, the rules. */
const LearnPanel = () => (
  <section
    aria-label="Learn"
    className="order-5 mx-auto w-full max-w-3xl rounded-2xl bg-card px-4 py-3.5 shadow-md"
  >
    <h2 className="pb-2 text-sm font-semibold">Learn</h2>
    <Section title="Pieces and words, in pictures">
      <p>
        Dots show where a piece can go. The number is what it is worth, in
        pawns.
      </p>
      <Gallery items={PIECES} />
      <h3 className="pt-2 font-semibold">Words the coach uses</h3>
      <Gallery items={WORDS} />
      <h3 className="pt-2 font-semibold">Marks on the board</h3>
      <Gallery items={MARKS} />
      <p>
        <b>Move names</b> give the piece, then its new square: Nf3 is a knight
        to f3. K is king, Q queen, R rook, B bishop and N knight. A pawn move is
        just the square, as in e4. An x means it takes, + is check and # is
        checkmate.
      </p>
    </Section>
    <Section title="The rules in one minute" isOpen>
      <p>
        White moves first, then you take turns. Move onto an enemy piece to take
        it.
      </p>
      <p>
        <b>Check:</b> when your king is attacked you must move it, block the
        attack, or take the attacker. If you can&apos;t, it is <b>checkmate</b>{" "}
        and you lose.
      </p>
      <p>
        <b>Castling:</b> once a game, the king moves two squares toward a rook
        and the rook hops to its other side. Neither may have moved, the squares
        between must be empty, and the king can&apos;t be in check, pass through
        check or land in it.
      </p>
      <p>
        <b>En passant:</b> if a pawn moves two squares and lands beside yours,
        you can take it as if it had moved one. Only on the very next move.
      </p>
      <p>
        <b>Draws:</b> no legal move without being in check (stalemate), the same
        position three times, fifty moves each with no pawn move or capture, or
        too few pieces left to checkmate.
      </p>
    </Section>
    <Section title="Tips">
      <ul className="list-disc space-y-1 pl-5">
        <li>Before each move, look at every check and capture: theirs too.</li>
        <li>Early on, bring out knights and bishops, then castle.</li>
        <li>Put pawns and pieces where they control the center.</li>
        <li>Ahead in pieces? Trade pieces. Behind? Avoid trades.</li>
        <li>No idea what to do? Improve the piece that is doing least.</li>
      </ul>
    </Section>
    <Section title="Keyboard">
      <p>
        <Key>←</Key> and <Key>→</Key> step through the game, and <Key>Esc</Key>{" "}
        goes back to the latest move. You can type a move, such as Nf3, in the
        box under the coach&apos;s question.
      </p>
    </Section>
  </section>
);

export default LearnPanel;
