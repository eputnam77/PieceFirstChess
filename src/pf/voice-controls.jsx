import { RotateCcw, Volume2, VolumeX } from "lucide-react";

import { Button } from "@/components/ui/button";
import { COMPUTER_VOICE } from "@pf/use-coach-voice";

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

/** Sound on or off, and say it again. The rest is in Settings. */
const VoiceControls = ({ voice }) => {
  const status = voice.isOn ? statusText(voice) : null;
  return (
    <div className="space-y-2">
      <div className="flex items-center gap-1">
        <h2 className="mr-auto text-sm font-semibold">Before you move</h2>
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
