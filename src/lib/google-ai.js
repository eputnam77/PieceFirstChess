import { GoogleGenAI } from "@google/genai";

import { createTimeoutSignal } from "@/lib/fetch-with-timeout";

const SYSTEM_PROMPT = `You are a patient, encouraging chess teacher working one-on-one with a student.

- Be concise. Go deeper only when asked.
- Answer exactly what was asked. Do not volunteer unrequested analysis.
- Match your vocabulary and depth to the student's rating.
- You cannot move pieces. Write moves inline, for example "Consider Nf3".`;

// ── Convert OpenAI-format messages → Google AI format ────────────────────────
const toGoogleContents = (messages) =>
  messages
    .filter(
      (message) =>
        typeof message?.content === "string" &&
        (message.role === "assistant" || message.role === "user"),
    )
    .map((message) => ({
      role: message.role === "assistant" ? "model" : "user",
      parts: [{ text: message.content }],
    }));

/**
 * Ask Gemini a question about the current position.
 * @returns {Promise<string>} the reply text
 */
export const sendGoogleChatMessage = async ({
  messages,
  fen,
  elo = 1000,
  apiKey,
  model = "gemini-2.5-flash",
}) => {
  if (!apiKey) throw new Error("Please set your Google API key in Settings.");

  const { signal, cancel } = createTimeoutSignal(45_000);
  try {
    const response = await new GoogleGenAI({ apiKey }).models.generateContent({
      model,
      contents: toGoogleContents(messages),
      config: {
        systemInstruction: `${SYSTEM_PROMPT}\n\nCurrent position (FEN): ${fen}\nStudent rating: about ${elo}`,
        abortSignal: signal,
      },
    });
    return response.text || "";
  } catch (error) {
    if (error?.name === "AbortError") {
      throw new Error("Request timed out after 45s. Please try again.");
    }
    throw error;
  } finally {
    cancel();
  }
};

// ── Available Gemini models ───────────────────────────────────────────────────
export const GEMINI_MODELS = [
  {
    id: "gemini-2.5-pro",
    label: "Gemini 2.5 Pro",
    description: "Most capable — deep reasoning & complex analysis",
  },
  {
    id: "gemini-2.5-flash",
    label: "Gemini 2.5 Flash",
    description:
      "Best price/performance — fast with strong reasoning (recommended)",
  },
  {
    id: "gemini-2.5-flash-lite",
    label: "Gemini 2.5 Flash-Lite",
    description: "Fastest & cheapest — great for quick hints",
  },
  {
    id: "gemini-3.1-pro-preview",
    label: "Gemini 3.1 Pro Preview",
    description:
      "Preview of the upcoming Gemini 3.1 Pro model; highest reasoning capability",
  },
  {
    id: "gemini-3.1-flash-lite-preview",
    label: "Gemini 3.1 Flash-Lite Preview",
    description: "Preview of the ultra-fast, lightweight Gemini 3.1 Flash-Lite",
  },
  {
    id: "gemini-3-pro-preview",
    label: "Gemini 3 Pro Preview",
    description:
      "Early access to Gemini 3 Pro with improved general performance",
  },
  {
    id: "gemini-3-flash-preview",
    label: "Gemini 3 Flash Preview",
    description:
      "Preview of the Gemini 3 Flash model offering balance of speed and power",
  },
];
