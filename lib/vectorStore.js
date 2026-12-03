import { Index } from "@upstash/vector";

/**
 * Vector database access.
 *
 * Production: Upstash Vector (serverless vector DB). Configure
 *   UPSTASH_VECTOR_REST_URL and UPSTASH_VECTOR_REST_TOKEN.
 * Each browser session gets its own namespace so users don't see each other's data.
 *
 * Fallback (local dev only, when Upstash isn't configured): an in-process store
 * with the same interface. It does not persist across restarts or serverless invocations.
 */

const url = process.env.UPSTASH_VECTOR_REST_URL;
const token = process.env.UPSTASH_VECTOR_REST_TOKEN;
const index = url && token ? new Index({ url, token }) : null;

export const storeKind = index ? "upstash" : "memory";

export function getStore(namespace) {
  return index ? upstashStore(index.namespace(namespace)) : memoryStore(namespace);
}

function upstashStore(ns) {
  return {
    async upsert(items) {
      if (!items.length) return;
      await ns.upsert(
        items.map(({ id, vector, text, createdAt }) => ({ id, vector, metadata: { text, createdAt } }))
      );
    },
    async existingIds(ids) {
      if (!ids.length) return new Set();
      const found = await ns.fetch(ids);
      return new Set(found.filter(Boolean).map((v) => String(v.id)));
    },
    async list({ includeVectors = false } = {}) {
      const items = [];
      let cursor = "0";
      do {
        const page = await ns.range({ cursor, limit: 1000, includeMetadata: true, includeVectors });
        for (const v of page.vectors) {
          items.push({
            id: String(v.id),
            text: v.metadata?.text ?? "",
            createdAt: v.metadata?.createdAt ?? 0,
            ...(includeVectors ? { vector: v.vector } : {}),
          });
        }
        cursor = page.nextCursor;
      } while (cursor && cursor !== "0" && cursor !== "");
      return items.sort((a, b) => a.createdAt - b.createdAt);
    },
    async remove(ids) {
      await ns.delete(ids);
    },
    async reset() {
      await ns.reset();
    },
  };
}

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
