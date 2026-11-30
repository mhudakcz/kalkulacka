import { createHash } from "node:crypto"
import { readdirSync, statSync, writeFileSync } from "node:fs"
import path from "node:path"
import { fileURLToPath, URL } from "node:url"
import tailwindcss from "@tailwindcss/vite"
import react from "@vitejs/plugin-react"
import type { Plugin } from "vite"
import { defineConfig } from "vitest/config"
import { renderServiceWorker } from "./server/sw.ts"

/** Project site https://mhudakcz.github.io/kalkulacka/ */
const PAGES_BASE = "/kalkulacka/"

function withBase(base: string, rel: string): string {
  if (base === "/") return rel
  return `${base.slice(0, -1)}${rel}`
}

function serviceWorker(base: string): Plugin {
  let outDir = path.resolve("dist")
  return {
    name: "kalkulacka-sw",
    apply: "build",
    configResolved(config) {
      outDir = path.resolve(config.root, config.build.outDir)
    },
    closeBundle() {
      const dist = outDir
      const files = new Set<string>([base])
      const walk = (dir: string) => {
        for (const name of readdirSync(dir)) {
          const full = path.join(dir, name)
          if (statSync(full).isDirectory()) {
            walk(full)
            continue
          }
          if (name.endsWith(".map") || name === "sw.js") continue
          const rel = `/${path.relative(dist, full).split(path.sep).join("/")}`
          if (/\/api\/rates(?:\.json)?$/.test(rel)) continue
          files.add(withBase(base, rel))
        }
      }
      walk(dist)
      const list = [...files]
      const hash = createHash("sha256").update(list.join("\n")).digest("hex").slice(0, 12)
      writeFileSync(path.join(dist, "sw.js"), renderServiceWorker(hash, list, base))
      writeFileSync(path.join(dist, "manifest.webmanifest"), manifestFor(base))
    },
  }
}

function manifestFor(base: string): string {
  return `${JSON.stringify(
    {
      id: base,
      name: "Kalkulačka",
      short_name: "Kalkulačka",
      description: "Kalkulačka a převod CZK, EUR a USD podle kurzovního lístku Air Bank.",
      lang: "cs",
      dir: "ltr",
      start_url: base,
      scope: base,
      display: "standalone",
      orientation: "portrait",
      background_color: "#111113",
      theme_color: "#111113",
      icons: [
        { src: `${base}icon-192.png`, sizes: "192x192", type: "image/png", purpose: "any" },
        { src: `${base}icon-512.png`, sizes: "512x512", type: "image/png", purpose: "any" },
        { src: `${base}icon-512.png`, sizes: "512x512", type: "image/png", purpose: "maskable" },
      ],
    },
    null,
    2,
  )}\n`
}

const base = PAGES_BASE

export default defineConfig({
  base,
  plugins: [react(), tailwindcss(), serviceWorker(base)],
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  server: {
    host: "0.0.0.0",
    port: 47231,
    strictPort: true,
  },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
  },
})
