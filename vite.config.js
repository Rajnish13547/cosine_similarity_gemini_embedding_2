import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Only variables prefixed with VITE_ are exposed to the browser. The Gemini key is
// named GEMINI_API_KEY / GEMINI_KEY, so it can never end up in the client bundle.
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: { "/api": `http://localhost:${process.env.API_PORT || 3001}` },
  },
});
