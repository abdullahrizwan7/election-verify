import "server-only";
import { services } from "@/lib/config";

/**
 * A tiny client for Google's Gemini API (free tier available at aistudio.google.com).
 * It sends a prompt (and optionally an image) and asks for JSON in a fixed shape.
 *
 * Only this file knows about Gemini. To use another AI provider, write a file
 * with the same `generateJson` function and change the import in lib/ai/tasks.ts.
 */

/** Gemini's schema format: a subset of OpenAPI with upper-case type names. */
export type GeminiSchema =
  | { type: "STRING"; enum?: string[]; description?: string }
  | { type: "NUMBER" | "INTEGER" | "BOOLEAN"; description?: string }
  | { type: "ARRAY"; items: GeminiSchema; description?: string }
  | { type: "OBJECT"; properties: Record<string, GeminiSchema>; required?: string[]; description?: string };

/** Responses that mean "try again later", not "your request is wrong". */
const BUSY_STATUSES = new Set([429, 500, 503]);

/** How long one AI request may take. Each step has a rule-based fallback, so it is better to move on than to wait. */
const CALL_TIMEOUT_MS = 20_000;

export function isAiConfigured(): boolean {
  return Boolean(services.gemini.apiKey);
}

export async function generateJson<T>(options: {
  system: string;
  prompt: string;
  schema: GeminiSchema;
  image?: { bytes: Buffer; mimeType: string };
}): Promise<T> {
  const { apiKey, model, fallbackModel } = services.gemini;
  if (!apiKey) throw new Error("GEMINI_API_KEY is not set");

  const parts: object[] = [];
  if (options.image) {
    parts.push({ inlineData: { mimeType: options.image.mimeType, data: options.image.bytes.toString("base64") } });
  }
  parts.push({ text: options.prompt });

  const request = (thinking: boolean) =>
    JSON.stringify({
      systemInstruction: { parts: [{ text: options.system }] },
      contents: [{ role: "user", parts }],
      generationConfig: {
        responseMimeType: "application/json",
        responseSchema: options.schema,
        temperature: 0.2,
        // These are short, structured tasks: skipping the model's "thinking" makes each answer
        // come back in a few seconds instead of half a minute.
        ...(thinking ? {} : { thinkingConfig: { thinkingBudget: 0 } }),
      },
    });
  const send = (name: string, thinking: boolean) =>
    fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(name)}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
      signal: AbortSignal.timeout(CALL_TIMEOUT_MS),
      body: request(thinking),
    });
  // A dropped connection (flaky Wi-Fi, a network firewall) gets one more try. A request that
  // timed out is not repeated: the step falls back to the built-in rules instead of waiting longer.
  const call = async (name: string): Promise<Response> => {
    for (let attempt = 1; ; attempt++) {
      try {
        let response = await send(name, false);
        // Some models don't accept the "no thinking" setting. Ask again without it.
        if (response.status === 400) {
          const detail = await response.clone().text().catch(() => "");
          if (/thinking/i.test(detail)) response = await send(name, true);
        }
        return response;
      } catch (error) {
        if (attempt >= 2 || (error instanceof Error && error.name === "TimeoutError")) throw error;
        await new Promise((resolve) => setTimeout(resolve, 500));
      }
    }
  };

  let response = await call(model);
  // Busy or rate-limited? Try the lighter model once before giving up.
  if (BUSY_STATUSES.has(response.status) && fallbackModel && fallbackModel !== model) {
    response = await call(fallbackModel);
  }

  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    throw new Error(`Gemini API error ${response.status}: ${detail.slice(0, 300)}`);
  }

  const data = (await response.json()) as {
    candidates?: { content?: { parts?: { text?: string }[] } }[];
    promptFeedback?: { blockReason?: string };
  };
  if (data.promptFeedback?.blockReason) throw new Error(`Gemini declined the request: ${data.promptFeedback.blockReason}`);

  const text = data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("") ?? "";
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new Error("Gemini returned text that is not valid JSON");
  }
}
