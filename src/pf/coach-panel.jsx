import { useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { REASON_CHIPS } from "@pf/proposal";

const TONES = {
  good: "border-l-emerald-500",
  neutral: "border-l-muted-foreground",
  bad: "border-l-red-500",
};

const PROMOTIONS = [
  ["q", "Queen"],
  ["r", "Rook"],
  ["b", "Bishop"],
  ["n", "Knight"],
];

const Feedback = ({ feedback }) => (
  <div
    className={`rounded-md border border-border border-l-4 bg-secondary/40 px-3 py-2 ${TONES[feedback.tone]}`}
    data-testid="feedback"
  >
    <p className="text-xs text-muted-foreground">You played {feedback.san}</p>
    <p className="mt-0.5 text-sm text-foreground">{feedback.text}</p>
  </div>
);

/** Type a move instead of dragging it. */
const MoveInput = ({ onSubmit }) => {
  const [text, setText] = useState("");
  const [isRejected, setIsRejected] = useState(false);

  const handleSubmit = (event) => {
    event.preventDefault();
    if (!text.trim()) return;
    if (onSubmit(text)) setText("");
    else setIsRejected(true);
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-1">
      <div className="flex gap-2">
        <Input
          value={text}
          onChange={(event) => {
            setText(event.target.value);
            setIsRejected(false);
          }}
          aria-label="Type a move"
          placeholder="Or type it, like Nf3"
          autoComplete="off"
          spellCheck={false}
          className="h-8 text-sm"
        />
        <Button type="submit" size="sm" variant="secondary">
          Propose
        </Button>
      </div>
      {isRejected && (
        <p role="alert" className="text-xs text-red-500">
          That isn&apos;t a legal move here.
        </p>
      )}
    </form>
  );
};

/** The learner's move is on the table: say why, or just play it. */
const Proposed = ({ san, onConfirm, onWithdraw }) => {
  const playReference = useRef(null);
  // So that Enter plays the move, whichever way it was proposed.
  useEffect(() => playReference.current?.focus(), [san]);

  return (
    <div className="space-y-3">
      <p className="text-base font-medium">You want {san}. Why?</p>
      <div className="flex flex-wrap gap-1.5">
        {REASON_CHIPS.map(({ step, label }) => (
          <Button
            key={step}
            size="sm"
            variant="outline"
            className="h-7 px-2 text-xs"
            onClick={() => onConfirm(step)}
          >
            {label}
          </Button>
        ))}
      </div>
      <p className="text-xs text-muted-foreground">
        A reason plays the move too. It never affects your result.
      </p>
      <div className="flex gap-2">
        <Button ref={playReference} size="sm" onClick={() => onConfirm(null)}>
          Play it
        </Button>
        <Button size="sm" variant="ghost" onClick={onWithdraw}>
          Take it back
        </Button>
      </div>
    </div>
  );
};

const Challenged = ({ challenge, onInsist }) => (
  <div
    className="space-y-3 rounded-md border border-amber-500/50 bg-amber-500/10 p-3"
    data-testid="challenge"
  >
    <p className="text-base font-medium">{challenge.text}</p>
    <p className="text-xs text-muted-foreground">
      Try another move on the board, or keep yours.
    </p>
    <Button size="sm" variant="outline" onClick={onInsist}>
      Play it anyway
    </Button>
  </div>
);

const Promotion = ({ onChoose, onCancel }) => (
  <div className="space-y-3">
    <p className="text-base font-medium">Promote to which piece?</p>
    <div className="flex flex-wrap gap-2">
      {PROMOTIONS.map(([piece, name]) => (
        <Button
          key={piece}
          size="sm"
          variant="secondary"
          onClick={() => onChoose(piece)}
        >
          {name}
        </Button>
      ))}
    </div>
    <Button size="sm" variant="ghost" onClick={onCancel}>
      Take it back
    </Button>
  </div>
);

/** The coach's side of the screen. It shows only what `turn` says may be shown. */
const CoachPanel = ({
  turn,
  promotion,
  canPropose,
  isGameOver,
  isReviewing,
  onExitReview,
  onProposeText,
  onChoosePromotion,
  onConfirm,
  onWithdraw,
  onInsist,
}) => {
  const renderPrompt = () => {
    if (isGameOver) return <p className="text-base">The game is over.</p>;
    if (isReviewing) {
      return (
        <div className="space-y-3">
          <p className="text-base">You&apos;re looking at an earlier move.</p>
          <Button size="sm" onClick={onExitReview}>
            Back to the game
          </Button>
        </div>
      );
    }
    if (promotion) {
      return <Promotion onChoose={onChoosePromotion} onCancel={onWithdraw} />;
    }
    switch (turn.stage) {
      case "choosing": {
        return (
          <p className="text-base font-medium">
            Your move. What do you want to play?
          </p>
        );
      }
      case "proposed": {
        return (
          <Proposed
            san={turn.proposal.san}
            onConfirm={onConfirm}
            onWithdraw={onWithdraw}
          />
        );
      }
      case "checking": {
        return <p className="text-base">Let me look at {turn.proposal.san}…</p>;
      }
      case "challenged": {
        return <Challenged challenge={turn.challenge} onInsist={onInsist} />;
      }
      default: {
        return (
          <p className="text-base text-muted-foreground">
            Waiting for their move…
          </p>
        );
      }
    }
  };

  return (
    <section
      aria-label="Coach"
      className="flex h-full flex-col gap-4 overflow-y-auto border-l border-border bg-card p-4"
    >
      <h2 className="text-sm font-semibold">Coach</h2>
      <div aria-live="polite" className="space-y-4">
        {turn.feedback && <Feedback feedback={turn.feedback} />}
        {renderPrompt()}
      </div>
      {canPropose && !promotion && !isReviewing && (
        <MoveInput onSubmit={onProposeText} />
      )}
    </section>
  );
};

export default CoachPanel;
