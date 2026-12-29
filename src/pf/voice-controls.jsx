import { RotateCcw, Volume2, VolumeX } from "lucide-react";

import { Button } from "@/components/ui/button";
import { NATURAL_VOICES } from "@pf/speech";
import { COMPUTER_VOICE, SPEEDS } from "@pf/use-coach-voice";

const SELECT =
  "h-7 min-w-0 rounded-md border border-input bg-card px-1 text-xs text-foreground";

/** What the learner needs to know about the voice right now, or null. */
const statusText = ({ natural, voice, isMissing }) => {
  if (natural.state === "loading") {
    return natural.percent < 100
      ? `Loading the natural voice: ${natural.percent}%. You can keep playing.`
      : "Starting the natural voice…";
  }
  if (natural.state === "failed") {
    return "The natural voice didn't load. Using your computer's voice.";
  }
  if (isMissing && voice === COMPUTER_VOICE) {
    return "No offline English voice was found, so the coach is silent.";
  }
  return null;
};

/** Sound on or off, say it again, speed and voice. */
const VoiceControls = ({ voice }) => {
  const status = voice.isOn ? statusText(voice) : null;
  return (
    <div className="space-y-2">
      {/* One row on phones, two in the narrow column beside the board. */}
      <div className="flex items-center gap-1 lg:flex-wrap">
        <h2 className="mr-auto text-sm font-semibold">Before you move</h2>
        {voice.isOn && (
          <div className="flex min-w-0 flex-1 gap-2 lg:order-last lg:mt-1 lg:basis-full">
            <select
              aria-label="Voice"
              className={`${SELECT} flex-1`}
              value={voice.canBeNatural ? voice.voice : COMPUTER_VOICE}
              onChange={(event) => voice.setVoice(event.target.value)}
            >
              <option value={COMPUTER_VOICE}>Computer voice</option>
              {voice.canBeNatural && (
                <optgroup label="Natural (free, one 330 MB download)">
                  {NATURAL_VOICES.map(({ id, label }) => (
                    <option key={id} value={id}>
                      {label}
                    </option>
                  ))}
                </optgroup>
              )}
            </select>
            <select
              aria-label="Speed"
              className={SELECT}
              value={voice.speed}
              onChange={(event) => voice.setSpeed(Number(event.target.value))}
            >
              {SPEEDS.map((speed) => (
                <option key={speed} value={speed}>
                  {speed}×
                </option>
              ))}
            </select>
          </div>
        )}
        {voice.isOn && (
          <Button
            size="sm"
            variant="ghost"
            className="h-7 px-2"
            aria-label="Say it again"
            title="Say it again"
            onClick={voice.replay}
          >
            <RotateCcw />
          </Button>
        )}
        <Button
          size="sm"
          variant="ghost"
          className="h-7 px-2"
          aria-label="Coach's voice"
          aria-pressed={voice.isOn}
          title={voice.isOn ? "Mute the coach" : "Let the coach speak"}
          onClick={voice.toggle}
        >
          {voice.isOn ? <Volume2 /> : <VolumeX />}
        </Button>
      </div>
      {status && (
        <p className="text-xs text-muted-foreground" data-testid="voice-status">
          {status}
        </p>
      )}
    </div>
  );
};

export default VoiceControls;
