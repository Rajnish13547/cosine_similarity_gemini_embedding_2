import { createHash } from "node:crypto";
import { HttpError } from "./config.js";

/** Session id from the client, used as the vector-DB namespace. */
export function getNamespace(req) {
  const raw = req.headers["x-session-id"];
  const id = Array.isArray(raw) ? raw[0] : raw;
  if (typeof id === "string" && /^[A-Za-z0-9-]{8,64}$/.test(id)) return id;
  throw new HttpError(400, "Missing or invalid x-session-id header.");
}

/** Stable id for a string, so the same text is only embedded and stored once. */
export function textId(text) {
  return createHash("sha256").update(text).digest("hex").slice(0, 24);
}

export function handle(methods) {
  return async (req, res) => {
    const fn = methods[req.method];
    if (!fn) {
      res.setHeader("Allow", Object.keys(methods).join(", "));
      return res.status(405).json({ error: `Method ${req.method} not allowed` });
    }
    try {
      const result = await fn(req, res);
      if (!res.headersSent) res.status(200).json(result);
    } catch (err) {
      const status = err instanceof HttpError ? err.status : 500;
      if (status >= 500) console.error(err);
      res.status(status).json({ error: err.message || "Internal server error" });
    }
  };
}
