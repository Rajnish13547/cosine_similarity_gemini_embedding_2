// Local API server for development. In production, Vercel serves /api/*.js as serverless functions.
import "dotenv/config";
import express from "express";

const { default: texts } = await import("../api/texts.js");
const { default: similarity } = await import("../api/similarity.js");
const { default: health } = await import("../api/health.js");

const app = express();
app.use(express.json({ limit: "1mb" }));
app.all("/api/texts", texts);
app.all("/api/similarity", similarity);
app.all("/api/health", health);

const port = Number(process.env.API_PORT || 3001);
app.listen(port, () => console.log(`API listening on http://localhost:${port}`));
