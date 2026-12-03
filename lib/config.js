// Server-only configuration. Nothing in /lib or /api is ever bundled into the frontend.
export const EMBEDDING_MODEL = process.env.GEMINI_EMBEDDING_MODEL || "gemini-embedding-2";
export const EMBEDDING_DIM = Number(process.env.EMBEDDING_DIM || 768);
export const MAX_TEXTS = 50; // per session
export const MAX_TEXT_LENGTH = 2000; // characters

export function getGeminiKey() {
  const key = process.env.GEMINI_API_KEY || process.env.GEMINI_KEY;
  if (!key) {
    throw new HttpError(500, "Gemini API key is not configured on the server (GEMINI_API_KEY).");
  }
  return key.trim();
}

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
