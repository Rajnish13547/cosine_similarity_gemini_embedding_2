import { EMBEDDING_DIM, EMBEDDING_MODEL, getGeminiKey, HttpError } from "./config.js";

const API_BASE = "https://generativelanguage.googleapis.com/v1beta";
const BATCH_SIZE = 100; // Gemini batchEmbedContents limit

// Gemini Embedding 2 ignores the `taskType` field; the task is given as a text prefix instead.
// Without it, scores for paraphrases are noticeably worse (e.g. "cat on the mat" vs
// "kitten on the rug" drops from ~0.84 to ~0.48). Only the embedding input gets the prefix;
// the original text is what gets stored and shown.
const TASK_PREFIX = "task: sentence similarity | query: ";

/**
 * Embed a list of strings with Gemini Embedding 2.
 * Returns one vector (number[]) per input string, in the same order.
 */
export async function embedTexts(texts) {
  const vectors = [];
  for (let i = 0; i < texts.length; i += BATCH_SIZE) {
    vectors.push(...(await embedBatch(texts.slice(i, i + BATCH_SIZE))));
  }
  return vectors;
}

async function embedBatch(texts) {
  const res = await fetch(`${API_BASE}/models/${EMBEDDING_MODEL}:batchEmbedContents`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      // Key is sent as a header from the server; it never reaches the browser.
      "x-goog-api-key": getGeminiKey(),
    },
    body: JSON.stringify({
      requests: texts.map((text) => ({
        model: `models/${EMBEDDING_MODEL}`,
        content: { parts: [{ text: TASK_PREFIX + text }] },
        outputDimensionality: EMBEDDING_DIM,
      })),
    }),
  });

  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const message = body?.error?.message || `HTTP ${res.status}`;
    throw new HttpError(502, `Gemini embedding request failed: ${message}`);
  }
  if (!Array.isArray(body.embeddings) || body.embeddings.length !== texts.length) {
    throw new HttpError(502, "Gemini returned an unexpected embedding response.");
  }
  return body.embeddings.map((e) => e.values);
}
