import { HttpError, MAX_TEXT_LENGTH, MAX_TEXTS } from "../lib/config.js";
import { embedTexts } from "../lib/gemini.js";
import { getNamespace, handle, textId } from "../lib/http.js";
import { getStore } from "../lib/vectorStore.js";

export default handle({
  // List stored strings (without vectors).
  async GET(req) {
    const store = getStore(getNamespace(req));
    return { items: await store.list() };
  },

  // Embed new strings with Gemini and store text + embedding in the vector DB.
  async POST(req) {
    const store = getStore(getNamespace(req));
    const input = req.body?.texts;
    if (!Array.isArray(input)) throw new HttpError(400, "Body must be { texts: string[] }.");

    const texts = [...new Set(input.map((t) => String(t ?? "").trim()).filter(Boolean))];
    if (!texts.length) throw new HttpError(400, "Enter at least one non-empty string.");
    const tooLong = texts.find((t) => t.length > MAX_TEXT_LENGTH);
    if (tooLong) throw new HttpError(400, `Each string must be at most ${MAX_TEXT_LENGTH} characters.`);

    const candidates = texts.map((text) => ({ id: textId(text), text }));
    const existing = await store.existingIds(candidates.map((c) => c.id));
    const fresh = candidates.filter((c) => !existing.has(c.id));

    const current = (await store.list()).length;
    if (current + fresh.length > MAX_TEXTS) {
      throw new HttpError(400, `You can store up to ${MAX_TEXTS} strings. Remove some first.`);
    }

    if (fresh.length) {
      const vectors = await embedTexts(fresh.map((f) => f.text));
      const now = Date.now();
      await store.upsert(fresh.map((f, i) => ({ ...f, vector: vectors[i], createdAt: now + i })));
    }

    return {
      added: fresh.length,
      skipped: candidates.length - fresh.length,
      items: await store.list(),
    };
  },

  // Delete one string (?id=...) or everything in this session.
  async DELETE(req) {
    const store = getStore(getNamespace(req));
    const id = req.query?.id;
    if (id) await store.remove([String(id)]);
    else await store.reset();
    return { items: await store.list() };
  },
});
