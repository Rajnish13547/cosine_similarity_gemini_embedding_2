import { EMBEDDING_DIM, EMBEDDING_MODEL } from "../lib/config.js";
import { handle } from "../lib/http.js";
import { storeKind } from "../lib/vectorStore.js";

export default handle({
  async GET() {
    return {
      model: EMBEDDING_MODEL,
      dimension: EMBEDDING_DIM,
      vectorStore: storeKind,
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY || process.env.GEMINI_KEY),
    };
  },
});
