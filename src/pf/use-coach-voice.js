/**
 * Reads the coach's lines aloud as they appear.
 *
 * New lines wait for the ones before them. When a line still to be finished
 * leaves the screen, the learner has moved on, so everything stops.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { toSpeech } from "@pf/coach-script";
import {
  canSpeakNaturally,
  createComputerVoice,
  createNaturalVoice,
  createSpeaker,
  NATURAL_VOICES,
} from "@pf/speech";

const STORAGE_KEY = "piecefirst-voice";
/** The `voice` setting for the computer's own voice. */
export const COMPUTER_VOICE = "computer";
export const SPEEDS = [0.8, 1, 1.2, 1.4];
const DEFAULTS = {
  // The public site is silent until the learner asks for the voice.
  isOn: !globalThis.location.hostname.endsWith(".github.io"),
  speed: 1,
  voice: COMPUTER_VOICE,
};

const isNatural = (voice) => NATURAL_VOICES.some(({ id }) => id === voice);

const readSettings = () => {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY)) ?? {};
    return {
      isOn: typeof saved.isOn === "boolean" ? saved.isOn : DEFAULTS.isOn,
      speed: SPEEDS.includes(saved.speed) ? saved.speed : DEFAULTS.speed,
      voice: isNatural(saved.voice) ? saved.voice : DEFAULTS.voice,
    };
  } catch {
    return DEFAULTS;
  }
};

/** Browsers stay silent until the page has been clicked or typed in. */
const mayMakeSound = () => navigator.userActivation?.hasBeenActive ?? true;

/**
 * @param {Array<{key: string, text: string}>} lines from `spokenLines`
 * @param {boolean} isPaused true while the learner looks at something else
 * @returns {object} settings, status and controls for the panel
 */
const useCoachVoice = (lines, isPaused) => {
  const [settings, setSettings] = useState(readSettings);
  const [canBeNatural, setCanBeNatural] = useState(false);
  const [natural, setNatural] = useState({ state: "off" });
  const [isMissing, setIsMissing] = useState(false);

  const settingsReference = useRef(settings);
  const naturalReference = useRef(null);
  const isNaturalReady = useRef(false);
  const speakerReference = useRef(null);
  /** Lines already dealt with, the ones being said, and the last ones said. */
  const seen = useRef([]);
  const saying = useRef([]);
  const last = useRef([]);

  useEffect(() => {
    settingsReference.current = settings;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // Storage may be blocked. The settings still work until the page closes.
    }
  }, [settings]);

  useEffect(() => {
    let isCurrent = true;
    const findOut = async () => {
      const can = await canSpeakNaturally();
      if (isCurrent) setCanBeNatural(can);
    };
    findOut();
    const computer = createComputerVoice({
      getSpeed: () => settingsReference.current.speed,
      onMissing: () => setIsMissing(true),
    });
    // Until the natural voice is ready, the computer's fills in.
    const speaker = createSpeaker(() =>
      isNaturalReady.current && isNatural(settingsReference.current.voice)
        ? naturalReference.current
        : computer,
    );
    speakerReference.current = speaker;
    return () => {
      isCurrent = false;
      speaker.stop();
    };
  }, []);

  const wantsNatural =
    settings.isOn && canBeNatural && isNatural(settings.voice);
  useEffect(() => {
    if (!wantsNatural) return undefined;
    naturalReference.current = createNaturalVoice({
      getSpeed: () => settingsReference.current.speed,
      getVoiceId: () => settingsReference.current.voice,
      onStatus: (status) => {
        isNaturalReady.current = status.state === "ready";
        setNatural(status);
      },
    });
    return () => {
      speakerReference.current?.stop();
      isNaturalReady.current = false;
      naturalReference.current.close();
      naturalReference.current = null;
      setNatural({ state: "off" });
    };
  }, [wantsNatural]);

  const stop = useCallback(() => {
    speakerReference.current?.stop();
    saying.current = [];
  }, []);

  const say = useCallback((toSay) => {
    if (toSay.length === 0) return;
    last.current = toSay;
    if (!settingsReference.current.isOn || !mayMakeSound()) return;
    if (!speakerReference.current.isBusy()) saying.current = [];
    for (const line of toSay) {
      saying.current.push(line.key);
      speakerReference.current.say(toSpeech(line.text));
    }
  }, []);

  useEffect(() => {
    if (isPaused) {
      stop();
      return;
    }
    const keys = lines.map(({ key }) => key);
    const hasMovedOn =
      speakerReference.current.isBusy() &&
      saying.current.some((key) => !keys.includes(key));
    if (hasMovedOn) stop();
    const fresh = lines.filter(({ key }) => !seen.current.includes(key));
    seen.current = keys;
    say(fresh);
  }, [lines, isPaused, say, stop]);

  const replay = useCallback(() => {
    stop();
    say(last.current);
  }, [say, stop]);

  // Whatever was on screen before the first click is said on that click.
  useEffect(() => {
    if (mayMakeSound()) return undefined;
    const events = ["click", "keydown"];
    const start = () => {
      if (!mayMakeSound()) return;
      forget();
      // After the click's own effect, which may have replaced the line.
      setTimeout(() => {
        if (!speakerReference.current.isBusy()) say(last.current);
      });
    };
    const forget = () => {
      for (const name of events) window.removeEventListener(name, start);
    };
    for (const name of events) window.addEventListener(name, start);
    return forget;
  }, [say]);

  const change = useCallback((changes) => {
    // Read by the voices at once, before the next render.
    settingsReference.current = { ...settingsReference.current, ...changes };
    setSettings(settingsReference.current);
  }, []);

  const toggle = useCallback(() => {
    change({ isOn: !settingsReference.current.isOn });
    replay();
  }, [change, replay]);
  const setSpeed = useCallback(
    (speed) => {
      change({ speed });
      replay();
    },
    [change, replay],
  );
  const setVoice = useCallback(
    (voice) => {
      change({ voice });
      setIsMissing(false);
      replay();
    },
    [change, replay],
  );

  return useMemo(
    () => ({
      ...settings,
      canBeNatural,
      natural,
      isMissing: isMissing && natural.state !== "ready",
      toggle,
      replay,
      setSpeed,
      setVoice,
    }),
    [
      settings,
      canBeNatural,
      natural,
      isMissing,
      toggle,
      replay,
      setSpeed,
      setVoice,
    ],
  );
};

export default useCoachVoice;
