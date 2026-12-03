// One-time setup for MongoDB Atlas: creates the collection, a listing index and the
// Atlas Vector Search index. The API also does this automatically on first use;
// running it yourself just lets you confirm the connection string works.
import "dotenv/config";
import { MongoClient } from "mongodb";

if (!process.env.MONGODB_URI) {
  console.error("MONGODB_URI is not set. Add it to .env first.");
  process.exit(1);
}

const { ensureIndexes, VECTOR_INDEX } = await import("../lib/vectorStore.js");
const dbName = process.env.MONGODB_DB || "cosine_similarity";
const colName = process.env.MONGODB_COLLECTION || "embeddings";

const client = await new MongoClient(process.env.MONGODB_URI).connect();
try {
  const db = client.db(dbName);
  if (!(await db.listCollections({ name: colName }).hasNext())) await db.createCollection(colName);
  const col = db.collection(colName);
  await ensureIndexes(col);
  const indexes = await col.listSearchIndexes().toArray().catch(() => []);
  console.log(`Connected to ${dbName}.${colName}`);
  for (const i of indexes) console.log(`  search index "${i.name}": ${i.status ?? "unknown"}`);
  if (!indexes.some((i) => i.name === VECTOR_INDEX)) console.log("  (no vector search index; is this an Atlas cluster?)");
} finally {
  await client.close();
}
