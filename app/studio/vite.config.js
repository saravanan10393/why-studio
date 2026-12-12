import { defineConfig } from "vite";

// The director's server serves the built app; `npm run dev` proxies to it instead.
export default defineConfig({
  oxc: { jsx: { runtime: "automatic" } },
  server: { proxy: { "/api": "http://127.0.0.1:5190", "/out": "http://127.0.0.1:5190" } },
});
