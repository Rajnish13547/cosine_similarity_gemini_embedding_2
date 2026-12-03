import { HttpError } from "../lib/config.js";
import { getNamespace, handle } from "../lib/http.js";
import { cosineSimilarity, pairwiseSimilarities } from "../lib/similarity.js";
import { getStore } from "../lib/vectorStore.js";

export default handle({
  /**
   * GET /api/similarity          -> all pairwise scores, highest first
   * GET /api/similarity?a=ID&b=ID -> score for one selected pair
   * Embeddings are read back from the vector DB, then compared with cosine similarity.
   */
  async GET(req) {
    const items = await getStore(getNamespace(req)).list({ includeVectors: true });
    const { a, b } = req.query ?? {};

    if (a || b) {
      const first = items.find((i) => i.id === a);
      const second = items.find((i) => i.id === b);
      if (!first || !second) throw new HttpError(404, "One or both strings were not found.");
      return { a, b, score: cosineSimilarity(first.vector, second.vector) };
    }

    return {
      dimension: items[0]?.vector?.length ?? 0,
      pairs: pairwiseSimilarities(items),
    };
  },
});
