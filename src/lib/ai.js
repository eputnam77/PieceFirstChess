import { fetchWithTimeout } from "@/lib/fetch-with-timeout";

const SYSTEM_PROMPT = `You are a patient, encouraging chess teacher working one-on-one with a student.

Core rules:
- Be concise by default. Go deeper only when explicitly asked.
- NEVER move pieces or change the board. Only talk about what you see.
- Answer exactly what was asked. Do not volunteer unrequested analysis.
- Use plain language matched to the student's level.
- Write candidate moves inline (e.g. "Try 1...Nf6") — never narrate board changes.
- Encourage the student; frame mistakes as learning opportunities.`;

/**
 * Send a chat message to OpenAI and return the assistant's response text.
 */
export const sendChatMessage = async ({
  messages,
  fen,
  apiKey,
  model = "gpt-4o-mini",
}) => {
  if (!apiKey) {
    throw new Error("Please set your API key in Settings first.");
  }

  const systemMessage = {
    role: "system",
    content: `${SYSTEM_PROMPT}\n\nCurrent board position (FEN): ${fen}`,
  };

  const response = await fetchWithTimeout(
    "https://api.openai.com/v1/chat/completions",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages: [systemMessage, ...messages],
        temperature: 0.7,
        max_tokens: 500,
      }),
    },
  );

  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    throw new Error(error.error?.message || `API error: ${response.status}`);
  }

  const data = await response.json();
  return data.choices?.[0]?.message?.content || "No response received.";
};
