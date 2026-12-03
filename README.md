# Cosine Similarity Explorer

A React app that embeds text with **Gemini Embedding 2**, stores the text and its embedding in a **vector database (Upstash Vector)**, and shows the cosine similarity between strings.

- Enter two or more strings (add or remove input rows as needed)
- Embeddings come from `gemini-embedding-2` (768 dimensions)
- Text and vectors are stored in Upstash Vector, one namespace per browser session
- Pick any two stored strings to see their cosine similarity
- See every pairwise score, sorted from highest to lowest (click a row to open it in the compare panel)

## Architecture

```
React (Vite)  ──fetch /api/*──▶  Serverless API (Node)  ──▶  Gemini API (embeddings)
   browser                       api/texts.js                └▶ Upstash Vector (text + vectors)
   (no secrets)                  api/similarity.js
```

| Path | Purpose |
| --- | --- |
| `src/` | React UI |
| `api/texts.js` | `GET` list, `POST` embed + store, `DELETE` one or all |
| `api/similarity.js` | `GET` all pairs sorted, or `?a=&b=` for one pair |
| `lib/gemini.js` | Calls Gemini `batchEmbedContents` |
| `lib/vectorStore.js` | Upstash Vector access (in-memory fallback for local dev) |
| `lib/similarity.js` | Cosine similarity, `(A · B) / (‖A‖ ‖B‖)` |
| `server/dev-server.js` | Runs the same `api/` handlers locally with Express |

Cosine similarity is computed on the server from the vectors read back out of the vector database.

### API key safety
- The Gemini key is read only by server code (`api/`, `lib/`) from `GEMINI_API_KEY`.
- Vite exposes only `VITE_`-prefixed variables to the browser, so the key is never bundled. The build output contains no reference to it.
- `.env` is git-ignored. `.env.example` lists the variable names without values.

### Note on Gemini Embedding 2
`gemini-embedding-2` ignores the `taskType` request field. The task is passed as a text prefix instead (`task: sentence similarity | query: …`). Without the prefix, paraphrases score poorly: "The cat sat on the mat" vs. "A kitten is resting on the rug" gets 0.48 without it and 0.84 with it. The prefix is used only for the embedding input. The original text is what gets stored and shown.

## Run locally

```bash
npm install
cp .env.example .env   # then fill in GEMINI_API_KEY (and Upstash vars, see below)
npm run dev            # web on http://localhost:5173, API on :3001
```

If the Upstash variables are missing, the API falls back to an in-memory store, which the UI marks as "In-memory store (dev)". It is only for trying the app out. Configure Upstash to use a real vector database.

## Set up the vector database (Upstash Vector, free tier)

1. Sign in at https://console.upstash.com → **Vector** → **Create Index**
2. Dimensions: **768**, Distance metric: **COSINE**, Embedding model: **none** (custom vectors)
3. Copy `UPSTASH_VECTOR_REST_URL` and `UPSTASH_VECTOR_REST_TOKEN` into `.env`

## Deploy (Vercel)

1. Push this repo to GitHub
2. On https://vercel.com, choose **Add New → Project** and import the repo. The Vite preset is detected automatically.
3. Under **Environment Variables**, add `GEMINI_API_KEY`, `UPSTASH_VECTOR_REST_URL` and `UPSTASH_VECTOR_REST_TOKEN`
4. Deploy. `api/*.js` become serverless functions and `dist/` is served as the frontend.
