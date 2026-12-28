import { useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { REASON_CHIPS } from "@pf/proposal";
import { STEP_NAMES, takesWords } from "@pf/questions";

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
    {feedback.said && (
      <p className="mt-0.5 text-xs text-muted-foreground">
        Your reason: “{feedback.said}”
      </p>
    )}
    <p className="mt-0.5 text-sm text-foreground">{feedback.text}</p>
  </div>
);

const RESPONSE_TONES = {
  right: "text-emerald-500",
  partial: "text-amber-500",
  wrong: "text-red-500",
  advice: "text-muted-foreground",
};

/** One question. Answered on the board, by typing, or with a button. */
const Question = ({
  question,
  draft,
  isPending,
  onSubmit,
  onNone,
  onSkip,
  onWithdraw,
}) => {
  const isMultiple = question.input.endsWith("s");
  return (
    <div className="space-y-3" data-testid="question">
      <div>
        <p className="text-xs text-muted-foreground">
          {STEP_NAMES[question.step]}
        </p>
        <p className="text-base font-medium">{question.text}</p>
        {question.help && (
          <p className="mt-1 text-xs text-muted-foreground">{question.help}</p>
        )}
      </div>
      {draft.length > 0 && (
        <p className="text-sm">
          {draft.map((item) => item.san ?? item).join(", ")}
        </p>
      )}
      {isPending ? (
        <p className="text-sm text-muted-foreground">Let me check…</p>
      ) : (
        <div className="flex flex-wrap gap-2">
          {isMultiple && (
            <Button
              size="sm"
              onClick={onSubmit}
              disabled={draft.length < (question.min ?? 1)}
            >
              That&apos;s all
            </Button>
          )}
          {question.noneLabel && (
            <Button size="sm" variant="secondary" onClick={onNone}>
              {question.noneLabel}
            </Button>
          )}
          <Button size="sm" variant="ghost" onClick={onSkip}>
            Skip
          </Button>
          {question.step === "PF7" && (
            <Button size="sm" variant="ghost" onClick={onWithdraw}>
              Take it back
            </Button>
          )}
        </div>
      )}
    </div>
  );
};

/** Type a move or a square instead of using the board. */
const TextInput = ({ label, placeholder, action, error, onSubmit }) => {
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
          aria-label={label}
          placeholder={placeholder}
          autoComplete="off"
          spellCheck={false}
          className="h-8 text-sm"
        />
        <Button type="submit" size="sm" variant="secondary">
          {action}
        </Button>
      </div>
      {isRejected && (
        <p role="alert" className="text-xs text-red-500">
          {error}
        </p>
      )}
    </form>
  );
};

/** What the learner just predicted, in their words where there are any. */
const predictionIn = (expectation) => {
  if (!expectation || expectation.answer.none) return null;
  const { said, items } = expectation.answer;
  return said ?? items[0].san;
};

/** The learner's move is on the table: say why, or just play it. */
const Proposed = ({ san, expectation, onConfirm, onWithdraw }) => {
  const [said, setSaid] = useState("");
  const inputReference = useRef(null);
  // Ready to type a reason; Enter plays the move with or without one.
  useEffect(() => inputReference.current?.focus(), [san]);
  const prediction = predictionIn(expectation);

  const handleSubmit = (event) => {
    event.preventDefault();
    onConfirm({ said: said.trim() || null });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-3">
      {prediction && (
        <p className="text-sm text-muted-foreground">
          You expect: “{prediction}”
        </p>
      )}
      <p className="text-base font-medium">You want {san}. Why?</p>
      <Input
        ref={inputReference}
        value={said}
        onChange={(event) => setSaid(event.target.value)}
        aria-label="Your reason"
        placeholder="In your own words (optional)"
        maxLength={200}
        autoComplete="off"
        className="h-8 text-sm"
      />
      <div className="flex gap-2">
        <Button type="submit" size="sm">
          Play it
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={onWithdraw}>
          Take it back
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">
        Or play it with a quick reason:
      </p>
      <div className="flex flex-wrap gap-1.5">
        {REASON_CHIPS.map(({ step, label }) => (
          <Button
            key={step}
            type="button"
            size="sm"
            variant="outline"
            className="h-7 px-2 text-xs"
            onClick={() => onConfirm({ reason: step })}
          >
            {label}
          </Button>
        ))}
      </div>
    </form>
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

/** What can be typed for this question. */
const hintFor = (question) => {
  if (question.input.startsWith("square")) {
    return {
      placeholder: "Or type a square, like e4",
      error: "You don't have a piece there.",
    };
  }
  return takesWords(question)
    ? {
        placeholder: "Or say it: they take my queen",
        error:
          "I couldn't match that to a move they have. Try “they take my queen” or a move like Nxe5.",
      }
    : {
        placeholder: "Or type a move",
        error: "That isn't a legal move there.",
      };
};

/** The coach's side of the screen. It shows only what `turn` says may be shown. */
const CoachPanel = ({
  turn,
  question,
  onAnswerText,
  onSubmitAnswer,
  onAnswerNone,
  onSkip,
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
  const answerHint = question && hintFor(question);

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
    if (question) {
      return (
        <Question
          question={question}
          draft={turn.draft}
          isPending={turn.pendingAnswer !== null}
          onSubmit={onSubmitAnswer}
          onNone={onAnswerNone}
          onSkip={onSkip}
          onWithdraw={onWithdraw}
        />
      );
    }
    switch (turn.stage) {
      case "reading": {
        return (
          <p className="text-base text-muted-foreground">
            Reading the position…
          </p>
        );
      }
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
            expectation={
              turn.expectation?.question.move.uci === turn.proposal.uci
                ? turn.expectation
                : null
            }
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
        {turn.response && !isReviewing && (
          <p
            className={`text-sm ${RESPONSE_TONES[turn.response.result]}`}
            data-testid="response"
          >
            {turn.response.text}
          </p>
        )}
        {renderPrompt()}
      </div>
      {canPropose &&
        turn.stage !== "proposed" &&
        !promotion &&
        !isReviewing && (
          <TextInput
            label="Type a move"
            placeholder="Or type it, like Nf3"
            action="Propose"
            error="That isn't a legal move here."
            onSubmit={onProposeText}
          />
        )}
      {question && !turn.pendingAnswer && !isReviewing && (
        <TextInput
          key={question.text}
          label="Type an answer"
          placeholder={answerHint.placeholder}
          action="Answer"
          error={answerHint.error}
          onSubmit={onAnswerText}
        />
      )}
    </section>
  );
};

export default CoachPanel;
