import { MongoClient } from "mongodb";
import { EMBEDDING_DIM } from "./config.js";

/**
 * Vector database access: MongoDB Atlas (Vector Search).
 *
 * One collection holds every stored string as
 *   { _id: "<namespace>:<textId>", namespace, textId, text, embedding: number[768], createdAt }
 * and an Atlas Vector Search index ("vector_index", cosine) covers `embedding`.
 * Each browser session has its own `namespace`, so users don't see each other's data.
 *
 * Fallback (local dev only, when MONGODB_URI isn't set): an in-process store with the
 * same interface. It does not persist across restarts or serverless invocations.
 */

const uri = process.env.MONGODB_URI;
const DB_NAME = process.env.MONGODB_DB || "cosine_similarity";
const COLLECTION = process.env.MONGODB_COLLECTION || "embeddings";
export const VECTOR_INDEX = "vector_index";

export const storeKind = uri ? "mongodb" : "memory";

export function getStore(namespace) {
  return uri ? mongoStore(namespace) : memoryStore(namespace);
}

// ---- MongoDB Atlas -------------------------------------------------------

// Reuse one client across requests (and across warm serverless invocations).
let ready = globalThis.__mongoReady;

function getCollection() {
  if (!ready) {
    ready = globalThis.__mongoReady = (async () => {
      const client = await new MongoClient(uri, { maxPoolSize: 5 }).connect();
      const col = client.db(DB_NAME).collection(COLLECTION);
      await ensureIndexes(col);
      return col;
    })().catch((err) => {
      ready = globalThis.__mongoReady = undefined; // retry on the next request
      throw err;
    });
  }
  return ready;
}

/** Idempotent: regular index for listing, plus the Atlas Vector Search index. */
export async function ensureIndexes(col) {
  await col.createIndex({ namespace: 1, createdAt: 1 });
  try {
    const existing = await col.listSearchIndexes(VECTOR_INDEX).toArray();
    if (!existing.length) {
      await col.createSearchIndex({
        name: VECTOR_INDEX,
        type: "vectorSearch",
        definition: {
          fields: [
            { type: "vector", path: "embedding", numDimensions: EMBEDDING_DIM, similarity: "cosine" },
            { type: "filter", path: "namespace" },
          ],
        },
      });
      console.log(`Created Atlas Vector Search index "${VECTOR_INDEX}".`);
    }
  } catch (err) {
    // Search indexes only exist on Atlas. Storing and comparing still work without one.
    console.warn(`Vector Search index not created: ${err.message}`);
  }
}

function mongoStore(namespace) {
  const docId = (textId) => `${namespace}:${textId}`;
  const toItem = (d) => ({
    id: d.textId,
    text: d.text,
    createdAt: d.createdAt,
    ...(d.embedding ? { vector: d.embedding } : {}),
  });

  return {
    async upsert(items) {
      if (!items.length) return;
      const col = await getCollection();
      await col.bulkWrite(
        items.map(({ id, text, vector, createdAt }) => ({
          updateOne: {
            filter: { _id: docId(id) },
            update: {
              $set: { namespace, textId: id, text, embedding: vector },
              $setOnInsert: { createdAt },
            },
            upsert: true,
          },
        }))
      );
    },
    async existingIds(ids) {
      if (!ids.length) return new Set();
      const col = await getCollection();
      const docs = await col
        .find({ _id: { $in: ids.map(docId) } }, { projection: { textId: 1 } })
        .toArray();
      return new Set(docs.map((d) => d.textId));
    },
    async list({ includeVectors = false } = {}) {
      const col = await getCollection();
      const projection = { textId: 1, text: 1, createdAt: 1, ...(includeVectors ? { embedding: 1 } : {}) };
      const docs = await col.find({ namespace }, { projection }).sort({ createdAt: 1 }).toArray();
      return docs.map(toItem);
    },
    async remove(ids) {
      const col = await getCollection();
      await col.deleteMany({ namespace, textId: { $in: ids } });
    },
    async reset() {
      const col = await getCollection();
      await col.deleteMany({ namespace });
    },
  };
}

// ---- In-memory fallback (local dev only) ---------------------------------

const memory = globalThis.__memoryVectorStore ?? (globalThis.__memoryVectorStore = new Map());

function memoryStore(namespace) {
  if (!memory.has(namespace)) memory.set(namespace, new Map());
  const rows = memory.get(namespace);
  return {
    async upsert(items) {
      for (const item of items) rows.set(item.id, { ...item });
    },
    async existingIds(ids) {
      return new Set(ids.filter((id) => rows.has(id)));
    },
    async list({ includeVectors = false } = {}) {
      return [...rows.values()]
        .map(({ vector, ...rest }) => (includeVectors ? { ...rest, vector } : rest))
        .sort((a, b) => a.createdAt - b.createdAt);
    },
    async remove(ids) {
      for (const id of ids) rows.delete(id);
    },
    async reset() {
      rows.clear();
    },
  };
}
