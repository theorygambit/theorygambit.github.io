import { copyFileSync } from "node:fs";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

/**
 * BASE_PATH is "/" for a user/org site (theorygambit.github.io) and "/repo-name/" for a project site.
 * The deploy workflow passes it from actions/configure-pages, so the same build works for both.
 */
const raw = process.env.BASE_PATH ?? "/";
const base = "/" + raw.replace(/^\/+|\/+$/g, "") + (raw.replace(/^\/+|\/+$/g, "") ? "/" : "");

export default defineConfig({
  plugins: [
    react(),
    {
      // GitHub Pages serves 404.html for unknown paths. Making it a copy of index.html is what
      // lets clean links such as /theory/zero-sum or /g/matching-pennies open the app directly.
      name: "spa-404-fallback",
      apply: "build",
      closeBundle() {
        copyFileSync("dist/index.html", "dist/404.html");
      },
    },
  ],
  base,
  build: { target: "es2023", sourcemap: false },
});
