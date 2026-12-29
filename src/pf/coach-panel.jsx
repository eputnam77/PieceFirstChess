import { useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { REASON_CHIPS } from "@pf/proposal";
import { STEP_NAMES, takesWords } from "@pf/questions";
import VoiceControls from "@pf/voice-controls";
import WinBar from "@pf/win-bar";

const GRADE_COLORS = {
  best: "bg-emerald-500",
  good: "bg-lime-500",
  inaccuracy: "bg-amber-400",
  mistake: "bg-orange-400",
  blunder: "bg-red-400",
};

const PROMOTIONS = [
  ["q", "Queen"],
  ["r", "Rook"],
  ["b", "Bishop"],
  ["n", "Knight"],
];

/** How good the move was, why, and the better move if there was one. */
const Feedback = ({ feedback }) => {
  const { san, said, grade, points, better, term } = feedback;
  return (
    <div className="space-y-2 text-sm" data-testid="feedback">
      <p className="flex flex-wrap items-center gap-2">
        <span
          className={`rounded-full px-2.5 py-0.5 text-xs font-semibold text-black ${GRADE_COLORS[grade.key] ?? "bg-stone-300"}`}
        >
          {grade.label}
        </span>
        <span className="font-semibold">You played {san}</span>
      </p>
      {said && (
        <p className="text-xs text-muted-foreground">Your reason: “{said}”</p>
      )}
      {points.length > 0 && (
        <ul className="list-disc space-y-1 pl-5 marker:text-primary">
          {points.map((point) => (
            <li key={point}>{point}</li>
          ))}
        </ul>
      )}
      {better && (
        <p>
          <span className="font-semibold">Better: {better.name}.</span>
          {better.why && ` ${better.why}`}
        </p>
      )}
      {term && <p className="text-xs text-muted-foreground">{term.meaning}</p>}
    </div>
  );
};

const RESPONSE_TONES = {
  right: "text-emerald-700 dark:text-emerald-500",
  partial: "text-amber-700 dark:text-amber-500",
  wrong: "text-red-700 dark:text-red-500",
  advice: "text-muted-foreground",
};

/** One question. Answered on the board, by typing, or with a button. */
const Question = ({
  question,
  draft,
  isPending,
  onSubmit,
  onUnpick,
  onDecide,
  onNone,
  onSkip,
  onWithdraw,
}) => {
  const isMultiple = question.input.endsWith("s");
  const isOneCandidate = question.kind === "candidates" && draft.length === 1;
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
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs text-muted-foreground">Your list:</span>
          {draft.map((item) => (
            <Button
              key={item.uci ?? item}
              size="sm"
              variant="outline"
              className="h-7 px-2 text-xs"
              aria-label={`Remove ${item.san ?? item}`}
              onClick={() => onUnpick(item)}
            >
              {item.san ?? item} ×
            </Button>
          ))}
        </div>
      )}
      {isOneCandidate && !isPending && (
        <div className="space-y-2 text-sm">
          <p>Add a move to compare, or go with this one.</p>
          <Button size="sm" onClick={onDecide}>
            Go with {draft[0].san}
          </Button>
        </div>
      )}
      {isPending ? (
        <p className="text-sm text-muted-foreground">Let me check…</p>
      ) : (
        <div className="flex flex-wrap gap-2">
          {isMultiple && !isOneCandidate && (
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

/** Type instead of using the board. `onSubmit` returns what was wrong, or null. */
const TextInput = ({ label, placeholder, action, onSubmit }) => {
  const [text, setText] = useState("");
  const [error, setError] = useState(null);

  const handleSubmit = (event) => {
    event.preventDefault();
    if (!text.trim()) return;
    const problem = onSubmit(text);
    setError(problem);
    if (!problem) setText("");
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-1">
      <div className="flex gap-2">
        <Input
          value={text}
          onChange={(event) => {
            setText(event.target.value);
            setError(null);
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
      {error && (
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
  // Ready to type a reason; Enter plays the move with or without one. Not on a
  // touch screen, where the keyboard would cover the board.
  useEffect(() => {
    if (globalThis.matchMedia("(pointer: fine)").matches) {
      inputReference.current?.focus();
    }
  }, [san]);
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

/** Pieces to look at, but not which is best. */
const Starters = ({ starters, onHide }) => (
  <div
    className="rounded-md border border-purple-500/50 bg-purple-500/10 p-3"
    data-testid="starters"
  >
    <p className="text-sm font-medium">
      {starters.length > 1
        ? "Look at these pieces:"
        : "Only one of your pieces can move:"}
    </p>
    <ul className="mt-1 list-disc space-y-0.5 pl-5 text-sm marker:text-primary">
      {starters.map(({ square, name, fact }) => (
        <li key={square}>
          <span className="font-semibold">{name}</span> {fact}.
        </li>
      ))}
    </ul>
    {starters.length > 1 && (
      <p className="mt-2 text-xs text-muted-foreground">
        Where can each one go? What would they do?
      </p>
    )}
    <Button
      className="mt-2"
      size="sm"
      variant="outline"
      aria-label="Hide these pieces"
      onClick={onHide}
    >
      Hide
    </Button>
  </div>
);

/** The answer, with a reason for each move that has one. */
const BestMoves = ({ moves, onHide }) => (
  <div
    className="rounded-md border border-emerald-500/50 bg-emerald-500/10 p-3"
    data-testid="best-moves"
  >
    <p className="text-sm font-medium">
      {moves.length > 0
        ? "The best moves here:"
        : "I couldn't check the best moves this time."}
    </p>
    <ul className="mt-1 list-disc space-y-0.5 pl-5 text-sm marker:text-primary">
      {moves.map(({ uci, san, isBest, why }) => (
        <li key={uci}>
          <span className="font-medium">{san}</span> ({isBest ? "best" : "good"}
          ){why && <span className="text-muted-foreground">: it {why}</span>}
        </li>
      ))}
    </ul>
    {moves.length > 0 && (
      <p className="mt-2 text-xs text-muted-foreground">
        Can you see why? Play one, or choose your own.
      </p>
    )}
    <Button
      className="mt-2"
      size="sm"
      variant="outline"
      aria-label="Hide the best moves"
      onClick={onHide}
    >
      Hide
    </Button>
  </div>
);

/** For when the learner is stuck: a clue first, or the answer. */
const Help = ({
  starters,
  onAskWhere,
  onHideStarters,
  canAskBest,
  bestMoves,
  isReadingBest,
  onAskBest,
  onHideBest,
  skipsQuestions,
}) => (
  <div className="space-y-2">
    {starters && <Starters starters={starters} onHide={onHideStarters} />}
    {bestMoves && <BestMoves moves={bestMoves} onHide={onHideBest} />}
    {isReadingBest && (
      <p className="text-sm text-muted-foreground">Checking the best moves…</p>
    )}
    <div className="flex flex-wrap gap-2">
      {!starters && !bestMoves && (
        <Button size="sm" variant="outline" onClick={onAskWhere}>
          Give me a clue
        </Button>
      )}
      {canAskBest && !bestMoves && !isReadingBest && (
        <Button size="sm" variant="outline" onClick={onAskBest}>
          Show best moves
        </Button>
      )}
    </div>
    {!starters && !bestMoves && !isReadingBest && (
      <p className="text-xs text-muted-foreground">
        A clue shows where to look. Best moves shows the answer.
        {skipsQuestions && " Both skip the questions."}
      </p>
    )}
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
const placeholderFor = (question) => {
  if (question.input.startsWith("square")) return "Or say it: my queen";
  return takesWords(question)
    ? "Or say it: they take my queen"
    : "Or say it: knight takes pawn";
};

/**
 * The coach's side of the screen, in two cards: what to think about before the
 * move, and how the last one went. It shows only what `turn` says may be shown.
 */
const CoachPanel = ({
  evalScore,
  playerColor,
  voice,
  result,
  focus,
  turn,
  question,
  onAnswerText,
  onSubmitAnswer,
  onUnpick,
  onDecide,
  onAnswerNone,
  onSkip,
  promotion,
  canPropose,
  canAskWhere,
  starters,
  onAskWhere,
  onHideStarters,
  canAskBest,
  isReadingBest,
  bestMoves,
  onAskBest,
  onHideBest,
  isGameOver,
  isReviewing,
  onExitReview,
  onNavigateBack,
  onNavigateForward,
  onProposeText,
  onChoosePromotion,
  onConfirm,
  onWithdraw,
  onInsist,
}) => {
  const renderPrompt = () => {
    if (isGameOver) return <p className="text-base">{result}</p>;
    if (isReviewing) {
      return (
        <div className="space-y-3">
          <p className="text-base">You&apos;re looking at an earlier move.</p>
          <Button size="sm" onClick={onExitReview}>
            Back to the game
          </Button>
          {/* On a phone the move list, with its own buttons, is out of sight. */}
          <div className="flex gap-2 lg:hidden">
            <Button size="sm" variant="outline" onClick={onNavigateBack}>
              Earlier
            </Button>
            <Button size="sm" variant="outline" onClick={onNavigateForward}>
              Later
            </Button>
          </div>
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
          onUnpick={onUnpick}
          onDecide={onDecide}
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
        return <p className="text-base font-medium">Your move.</p>;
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
    <section aria-label="Coach" className="order-2 flex flex-col gap-3.5">
      <div className="flex flex-col gap-3 rounded-2xl border-2 border-primary bg-card px-4 py-3 shadow-md lg:min-h-64">
        <VoiceControls voice={voice} />
        <div aria-live="polite" className="space-y-4">
          {focus && !isReviewing && (
            <div
              className="rounded-md border border-primary/50 bg-primary/10 px-3 py-2"
              data-testid="focus"
            >
              <p className="text-xs text-muted-foreground">
                One thing for this game
              </p>
              <p className="text-sm font-medium">{focus.habit}</p>
            </div>
          )}
          {turn.response && !isReviewing && (
            <p
              className={`text-sm ${RESPONSE_TONES[turn.response.result]}`}
              data-testid="response"
            >
              {turn.response.text}
            </p>
          )}
          {renderPrompt()}
          {canAskWhere && !promotion && !isReviewing && !isGameOver && (
            <Help
              starters={starters}
              onAskWhere={onAskWhere}
              onHideStarters={onHideStarters}
              canAskBest={canAskBest}
              bestMoves={bestMoves}
              isReadingBest={isReadingBest}
              onAskBest={onAskBest}
              onHideBest={onHideBest}
              skipsQuestions={question && question.kind !== "candidates"}
            />
          )}
        </div>
        {canPropose &&
          turn.stage !== "proposed" &&
          !promotion &&
          !isReviewing && (
            <TextInput
              label="Type a move"
              placeholder="Or say it: knight to f3"
              action="Propose"
              onSubmit={onProposeText}
            />
          )}
        {question && !turn.pendingAnswer && !isReviewing && (
          <TextInput
            key={question.text}
            label="Type an answer"
            placeholder={placeholderFor(question)}
            action="Answer"
            onSubmit={onAnswerText}
          />
        )}
      </div>
      <div className="space-y-3 rounded-2xl bg-card px-4 py-3.5 shadow-md">
        <h2 className="text-sm font-semibold">Coach</h2>
        {!isGameOver && <WinBar score={evalScore} playerColor={playerColor} />}
        <div aria-live="polite">
          {turn.feedback ? (
            <Feedback feedback={turn.feedback} />
          ) : (
            <p className="text-sm text-muted-foreground">
              After each of your moves I&apos;ll say how good it was, and why.
            </p>
          )}
        </div>
      </div>
    </section>
  );
};

export default CoachPanel;
