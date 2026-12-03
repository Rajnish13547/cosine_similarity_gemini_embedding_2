# Cosine Similarity Explorer

A React app that embeds text with **Gemini Embedding 2**, stores the text and its embedding in a **vector database (MongoDB Atlas Vector Search)**, and shows the cosine similarity between strings.

- Enter two or more strings (add or remove input rows as needed)
- Embeddings come from `gemini-embedding-2` (768 dimensions)
- Text and vectors are stored in MongoDB Atlas, with an Atlas Vector Search index (cosine, 768 dimensions) on the embeddings. Each browser session has its own namespace.
- Pick any two stored strings to see their cosine similarity
- See every pairwise score, sorted from highest to lowest (click a row to open it in the compare panel)

**Live demo:** https://cosine-similarity-gemini-embedding.vercel.app/

## Screenshots

![Cosine Similarity Explorer: compare panel and all pairs sorted by score](docs/screenshots/desktop.png)

*Five strings stored in MongoDB Atlas. The compare panel shows the selected pair; "All pairs" lists every pair, highest score first.*

<table>
  <tr>
    <td width="70%" valign="top"><img src="docs/screenshots/dark.png" alt="Dark mode"><br><sub>Dark mode (follows system setting)</sub></td>
    <td width="30%" valign="top"><img src="docs/screenshots/mobile.png" alt="Mobile layout"><br><sub>Mobile: pairs become stacked cards</sub></td>
  </tr>
</table>

## Architecture

```
React (Vite)  ──fetch /api/*──▶  Serverless API (Node)  ──▶  Gemini API (embeddings)
   browser                       api/texts.js                └▶ MongoDB Atlas (text + vectors)
   (no secrets)                  api/similarity.js
```

| Path | Purpose |
| --- | --- |
| `src/` | React UI |
| `api/texts.js` | `GET` list, `POST` embed + store, `DELETE` one or all |
| `api/similarity.js` | `GET` all pairs sorted, or `?a=&b=` for one pair |
| `lib/gemini.js` | Calls Gemini `batchEmbedContents` |
| `lib/vectorStore.js` | MongoDB Atlas access and Vector Search index setup (in-memory fallback for local dev) |
| `server/setup-db.js` | `npm run setup-db`: checks the connection and creates the indexes |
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
cp .env.example .env   # then fill in GEMINI_API_KEY and MONGODB_URI (see below)
npm run dev            # web on http://localhost:5173, API on :3001
```

If `MONGODB_URI` is missing, the API falls back to an in-memory store, which the UI marks as "In-memory store (dev)". It is only for trying the app out. Set `MONGODB_URI` to use the real vector database.

## Set up the vector database (MongoDB Atlas, free M0 tier)

1. At https://cloud.mongodb.com, create a free **M0** cluster
2. **Database Access**: add a database user with read/write access
3. **Network Access**: add `0.0.0.0/0`. Vercel's serverless functions don't have fixed IP addresses, so the cluster has to accept connections from anywhere; the database user's password still protects it.
4. **Connect → Drivers**: copy the `mongodb+srv://…` string into `.env` as `MONGODB_URI`. If the password has special characters, URL-encode them.
5. Run `npm run setup-db`. It creates the `cosine_similarity.embeddings` collection and the `vector_index` Atlas Vector Search index:

```json
{
  "fields": [
    { "type": "vector", "path": "embedding", "numDimensions": 768, "similarity": "cosine" },
    { "type": "filter", "path": "namespace" }
  ]
}
```

The API also creates these automatically on first use, so this step is only a connection check. Each stored document looks like this:

```js
{ _id: "<session>:<textId>", namespace: "<session>", textId, text, embedding: [/* 768 numbers */], createdAt }
```

## Deploy (Vercel)

1. Push this repo to GitHub
2. On https://vercel.com, choose **Add New → Project** and import the repo. The Vite preset is detected automatically.
3. Under **Environment Variables**, add `GEMINI_API_KEY` and `MONGODB_URI`
4. Deploy. `api/*.js` become serverless functions and `dist/` is served as the frontend.
