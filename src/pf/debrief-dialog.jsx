import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

const KINDS = {
  caught: { label: "You caught it", tone: "border-l-emerald-500" },
  helped: { label: "Fixed with help", tone: "border-l-amber-500" },
  good: { label: "Well found", tone: "border-l-emerald-500" },
  // The coach's words under these already open with the grade.
  slip: { label: null, tone: "border-l-amber-500" },
  mistake: { label: null, tone: "border-l-red-500" },
};

const times = (count, word) => `${count} ${word}${count === 1 ? "" : "s"}`;

const Moment = ({ moment, onShow }) => {
  const { label, tone } = KINDS[moment.kind];
  return (
    <li className={`rounded-md border border-l-4 border-border p-3 ${tone}`}>
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-xs text-muted-foreground">
            Move {moment.moveNumber}
            {label && ` · ${label}`}
          </p>
          <p className="text-sm font-medium">
            {moment.first !== moment.san
              ? `${moment.first}, then ${moment.san}`
              : moment.san}
          </p>
        </div>
        <Button size="sm" variant="outline" onClick={onShow}>
          Show me
        </Button>
      </div>
      <p className="mt-1 text-sm text-muted-foreground">{moment.text}</p>
    </li>
  );
};

/** How one step went, in words. */
const stepText = ({ answered, right, mistakes }) =>
  [
    answered > 0 && `${right} of ${answered} right`,
    mistakes > 0 && `would have caught ${times(mistakes, "mistake")}`,
  ]
    .filter(Boolean)
    .join(", ");

/** "2 clues and the best moves 1 time in 30 turns" */
const helpIn = ({ clues, bestMoves, turns }) =>
  `${times(clues, "clue")} and the best moves ${times(bestMoves, "time")} in ${times(turns, "turn")}`;

const helpText = ({ help, helpBefore }) => {
  const now = `You asked for ${helpIn(help)}.`;
  return helpBefore ? `${now} The game before: ${helpIn(helpBefore)}.` : now;
};

/** The review after a game: three moments, the steps, and one focus. */
const DebriefDialog = ({ open, onOpenChange, debrief, result, onShowMove }) => {
  if (!debrief) return null;
  const { focus, moments, steps, skipped } = debrief;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90svh] sm:max-w-xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Your game</DialogTitle>
          <DialogDescription>{result}</DialogDescription>
        </DialogHeader>

        <section className="rounded-md border border-primary/50 bg-primary/10 p-3">
          <h3 className="text-xs text-muted-foreground">
            One thing for next game
          </h3>
          <p className="text-base font-medium" data-testid="next-focus">
            {focus
              ? focus.habit
              : "Nothing stood out as a weakness. Keep asking the same questions."}
          </p>
        </section>

        {moments.length > 0 && (
          <section className="space-y-2">
            <h3 className="text-sm font-semibold">Moments that mattered</h3>
            <ol className="space-y-2">
              {moments.map((moment) => (
                <Moment
                  key={moment.ply}
                  moment={moment}
                  onShow={() => onShowMove(moment.ply)}
                />
              ))}
            </ol>
          </section>
        )}

        <section className="space-y-2">
          <h3 className="text-sm font-semibold">How the questions went</h3>
          {steps.length > 0 && (
            <dl className="space-y-1 text-sm">
              {steps.map((entry) => (
                <div key={entry.step} className="flex gap-3">
                  <dt className="w-28 shrink-0 font-medium">{entry.name}</dt>
                  <dd className="text-muted-foreground">{stepText(entry)}</dd>
                </div>
              ))}
            </dl>
          )}
          <p className="text-xs text-muted-foreground">
            {helpText(debrief)}
            {skipped > 0 && ` You skipped ${times(skipped, "question")}.`}
          </p>
        </section>

        <div className="flex justify-end">
          <Button size="sm" onClick={() => onOpenChange(false)}>
            Close
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default DebriefDialog;
