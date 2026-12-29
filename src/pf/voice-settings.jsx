import { NATURAL_VOICES } from "@pf/speech";
import { COMPUTER_VOICE, SPEEDS } from "@pf/use-coach-voice";

const SELECT =
  "h-9 min-w-0 rounded-md border border-input bg-card px-2 text-sm text-foreground";

/** Which voice the coach uses, and how fast it speaks. Saved as it is picked. */
const VoiceSettings = ({ voice }) => (
  <div className="space-y-2">
    <p className="text-sm font-medium">Coach&apos;s voice</p>
    <div className="flex gap-2">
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
    <p className="text-xs text-muted-foreground">
      Turn it on or off with the speaker button beside the board.
    </p>
  </div>
);

export default VoiceSettings;
