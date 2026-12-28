/**
 * Speaking aloud. Two voices share one small interface:
 *
 *   prepare(text) -> () => Promise   get ready to say it; call the result to say it
 *   stop()                           be quiet at once
 *
 * The computer's own voice works straight away. The natural voice (Kokoro) runs
 * in a worker on the graphics card, after a one-time download.
 */

/** Short pieces start sooner, and long ones are cut off by some browsers. */
const sentencesOf = (text) => text.split(/(?<=[.?!][”"]?)\s+/).filter(Boolean);

/**
 * Says things one after another.
 * @param {() => object} getVoice the voice to use for the next line
 * @returns {{say: (text: string) => void, stop: () => void, isBusy: () => boolean}}
 *   the speaker
 */
export const createSpeaker = (getVoice) => {
  let queue = [];
  let isBusy = false;
  /** Changes on every stop, so an interrupted run knows it is over. */
  let run = 0;
  const used = new Set();

  const playQueue = async () => {
    if (isBusy) return;
    isBusy = true;
    const mine = run;
    while (mine === run && queue.length > 0) {
      const play = queue.shift();
      try {
        await play();
      } catch (error) {
        console.warn("The coach couldn't say a line:", error);
      }
    }
    if (mine === run) isBusy = false;
  };

  return {
    say(text) {
      const voice = getVoice();
      used.add(voice);
      queue.push(...sentencesOf(text).map((line) => voice.prepare(line)));
      playQueue();
    },
    stop() {
      run += 1;
      queue = [];
      isBusy = false;
      for (const voice of used) voice.stop();
      used.clear();
    },
    isBusy: () => isBusy,
  };
};

// ── The computer's own voice ─────────────────────────────────────────────────

/** Browsers may list their voices late. */
const VOICES_WAIT_MS = 2000;

const listVoices = (synth) => {
  const voices = synth.getVoices();
  if (voices.length > 0) return Promise.resolve(voices);
  return new Promise((resolve) => {
    const finish = () => {
      clearTimeout(timer);
      synth.removeEventListener("voiceschanged", finish);
      resolve(synth.getVoices());
    };
    const timer = setTimeout(finish, VOICES_WAIT_MS);
    synth.addEventListener("voiceschanged", finish);
  });
};

/**
 * The best English voice that runs on this device. Others would send the text
 * to the browser's maker, so they are never used.
 * @param {object[]} voices from `speechSynthesis.getVoices()`
 * @returns {object|null} a voice, or null when there is none
 */
export const pickVoice = (voices) => {
  const usable = voices.filter(
    ({ lang, localService }) => localService && /^en\b/i.test(lang),
  );
  return (
    usable.find((voice) => voice.default) ??
    usable.find(({ lang }) => /^en[-_]US/i.test(lang)) ??
    usable[0] ??
    null
  );
};

/**
 * @param {object} options how to speak
 * @param {() => number} options.getSpeed 1 is normal
 * @param {() => void} options.onMissing called when there is no voice to use
 * @returns {object} a voice
 */
export const createComputerVoice = ({ getSpeed, onMissing }) => {
  const synth = globalThis.speechSynthesis;
  let run = 0;
  /** Held so the browser can't discard it before its "end" event. */
  let current = null;

  return {
    prepare: (text) => async () => {
      const mine = run;
      const voice = synth ? pickVoice(await listVoices(synth)) : null;
      if (mine !== run) return;
      if (!voice) {
        onMissing();
        return;
      }
      await new Promise((resolve) => {
        current = new globalThis.SpeechSynthesisUtterance(text);
        Object.assign(current, {
          voice,
          lang: voice.lang,
          rate: getSpeed(),
          onend: resolve,
          onerror: resolve,
        });
        synth.speak(current);
      });
    },
    stop() {
      run += 1;
      current = null;
      synth?.cancel();
    },
  };
};

// ── The natural voice ────────────────────────────────────────────────────────

/** Voices to choose from. Each sounds like the person named. */
export const NATURAL_VOICES = [
  { id: "af_heart", label: "Heart (American)" },
  { id: "am_michael", label: "Michael (American)" },
  { id: "bf_emma", label: "Emma (British)" },
  { id: "bm_george", label: "George (British)" },
];

/**
 * Whether this device can run the natural voice. Without a graphics card it
 * takes longer to make a line than to say it.
 * @returns {Promise<boolean>} true when it can
 */
export const canSpeakNaturally = async () => {
  try {
    const adapter = await globalThis.navigator?.gpu?.requestAdapter();
    return Boolean(adapter) && !adapter.info?.isFallbackAdapter;
  } catch {
    return false;
  }
};

/**
 * @param {object} options how to speak
 * @param {() => number} options.getSpeed 1 is normal
 * @param {() => string} options.getVoiceId one of {@link NATURAL_VOICES}
 * @param {(status: {state: string, percent?: number}) => void} options.onStatus
 *   told "loading", "ready" or "failed"
 * @returns {object} a voice, with `close` to free its memory
 */
export const createNaturalVoice = ({ getSpeed, getVoiceId, onStatus }) => {
  const worker = new Worker(
    new URL("natural-voice.worker.js", import.meta.url),
    {
      type: "module",
    },
  );
  /** Lines being made: id to the function that hands over the sound. */
  const waiting = new Map();
  let lastId = 0;
  let audio = null;
  let playing = null;

  const abandon = () => {
    for (const settle of waiting.values()) settle(null);
    waiting.clear();
  };
  const fail = (reason) => {
    console.error("The natural voice failed:", reason);
    abandon();
    onStatus({ state: "failed" });
  };

  worker.addEventListener("error", (event) => fail(event.message));
  worker.addEventListener("message", ({ data }) => {
    if (data.type === "sound") {
      waiting.get(data.id)?.(data);
      waiting.delete(data.id);
    } else if (data.type === "failed") {
      fail(data.reason);
    } else {
      onStatus(data);
    }
  });
  onStatus({ state: "loading", percent: 0 });
  worker.postMessage({ type: "load" });

  const play = async ({ samples, rate }) => {
    audio ??= new AudioContext();
    if (audio.state === "suspended") await audio.resume();
    const buffer = audio.createBuffer(1, samples.length, rate);
    buffer.copyToChannel(samples, 0);
    await new Promise((resolve) => {
      playing = audio.createBufferSource();
      playing.buffer = buffer;
      playing.addEventListener("ended", resolve);
      playing.connect(audio.destination);
      playing.start();
    });
  };

  return {
    // Made ahead, while the line before it is being said.
    prepare(text) {
      lastId += 1;
      const id = lastId;
      const sound = new Promise((resolve) => waiting.set(id, resolve));
      worker.postMessage({
        type: "make",
        id,
        text,
        voice: getVoiceId(),
        speed: getSpeed(),
      });
      return async () => {
        const made = await sound;
        if (made?.samples) await play(made);
      };
    },
    stop() {
      worker.postMessage({ type: "cancel", upTo: lastId });
      abandon();
      playing?.stop();
      playing = null;
    },
    close() {
      this.stop();
      worker.terminate();
      audio?.close();
    },
  };
};
