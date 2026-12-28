/**
 * Makes speech with Kokoro (Apache 2.0), off the main thread.
 *
 * The model comes from Hugging Face once, about 330 MB, and the browser keeps
 * it. After that nothing is downloaded, and what is said never leaves the device.
 */

import { env, KokoroTTS } from "kokoro-js";

// Served with the app; by default they would come from another site every time.
/* eslint-disable import/no-unresolved -- `?url` is Vite's */
import runtimeUrl from "../../node_modules/@huggingface/transformers/dist/ort-wasm-simd-threaded.jsep.mjs?url";
import wasmUrl from "../../node_modules/@huggingface/transformers/dist/ort-wasm-simd-threaded.jsep.wasm?url";
/* eslint-enable import/no-unresolved */

const MODEL = "onnx-community/Kokoro-82M-v1.0-ONNX";
/** The full-size model. The half-size one is garbled on a graphics card. */
const OPTIONS = { device: "webgpu", dtype: "fp32" };

env.wasmPaths = { mjs: runtimeUrl, wasm: wasmUrl };

let model = null;
let cancelledUpTo = 0;
/** One line at a time, in order. */
let work = Promise.resolve();

const load = async () => {
  try {
    model = await KokoroTTS.from_pretrained(MODEL, {
      ...OPTIONS,
      progress_callback: ({ status, file, progress }) => {
        if (status !== "progress" || !file.endsWith(".onnx")) return;
        const percent = Math.floor(progress);
        globalThis.postMessage({ state: "loading", percent });
      },
    });
    // The first line is slow, so it is one nobody is waiting for.
    await model.generate("Ready.", { voice: "af_heart" });
    globalThis.postMessage({ state: "ready" });
  } catch (error) {
    globalThis.postMessage({ type: "failed", reason: error.message });
  }
};

const make = async ({ id, text, voice, speed }) => {
  if (id <= cancelledUpTo) return;
  try {
    const { audio, sampling_rate: rate } = await model.generate(text, {
      voice,
      speed,
    });
    globalThis.postMessage({ type: "sound", id, samples: audio, rate }, [
      audio.buffer,
    ]);
  } catch (error) {
    console.warn("Couldn't make a line:", error);
    globalThis.postMessage({ type: "sound", id });
  }
};

globalThis.addEventListener("message", ({ data }) => {
  if (data.type === "load") work = load();
  else if (data.type === "cancel") cancelledUpTo = data.upTo;
  else work = work.then(() => make(data));
});
