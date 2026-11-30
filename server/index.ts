import { createReadStream, existsSync, statSync } from "node:fs"
import { createServer, type IncomingMessage, type ServerResponse } from "node:http"
import path from "node:path"
import type { ViteDevServer } from "vite"
import { getRates } from "./rates.ts"

const port = Number(process.env.PORT) || 47231
const host = process.env.HOST || "0.0.0.0"
const prod = process.argv.includes("--prod") || process.env.NODE_ENV === "production"
const dist = path.resolve("dist")

const types: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".txt": "text/plain; charset=utf-8",
  ".woff2": "font/woff2",
}

let vite: ViteDevServer | null = null

const server = createServer((req, res) => {
  route(req, res).catch((error) => {
    console.error(error)
    if (!res.headersSent) sendText(res, 500, "Chyba serveru")
  })
})

async function route(req: IncomingMessage, res: ServerResponse) {
  const url = new URL(req.url ?? "/", `http://${req.headers.host ?? "localhost"}`)
  const sitePath = stripPagesBase(url.pathname)
  if (sitePath === "/api/rates") {
    await sendRates(req, res, url)
    return
  }
  if (!prod) {
    if (!vite) {
      sendText(res, 503, "Vývojový server ještě nestartuje")
      return
    }
    vite.middlewares(req, res, () => {
      if (!res.headersSent) sendText(res, 404, "Nenalezeno")
    })
    return
  }
  serveStatic(req, res, sitePath)
}

function stripPagesBase(pathname: string): string {
  const base = "/kalkulacka"
  if (pathname === base || pathname.startsWith(`${base}/`)) {
    const rest = pathname.slice(base.length)
    return rest === "" ? "/" : rest
  }
  return pathname
}

async function sendRates(req: IncomingMessage, res: ServerResponse, url: URL) {
  if (req.method !== "GET" && req.method !== "HEAD") {
    sendText(res, 405, "Metoda není povolena")
    return
  }
  const payload = await getRates(url.searchParams.get("fresh") === "1")
  const body = JSON.stringify(payload)
  res.writeHead(200, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    "x-content-type-options": "nosniff",
  })
  res.end(req.method === "HEAD" ? undefined : body)
}

function serveStatic(req: IncomingMessage, res: ServerResponse, pathname: string) {
  if (req.method !== "GET" && req.method !== "HEAD") {
    sendText(res, 405, "Metoda není povolena")
    return
  }
  const file = resolveFile(pathname)
  if (!file) {
    sendText(res, 404, "Nenalezeno")
    return
  }
  const ext = path.extname(file)
  res.writeHead(200, {
    "content-type": types[ext] ?? "application/octet-stream",
    "cache-control": cacheControl(file),
    "x-content-type-options": "nosniff",
  })
  if (req.method === "HEAD") {
    res.end()
    return
  }
  createReadStream(file).pipe(res)
}

function resolveFile(pathname: string): string | null {
  let decoded = pathname
  try {
    decoded = decodeURIComponent(pathname)
  } catch {
    return null
  }
  const relative = decoded.replace(/^\/+/, "")
  const full = path.resolve(dist, relative)
  if (full !== dist && !full.startsWith(`${dist}${path.sep}`)) return null
  if (existsSync(full) && statSync(full).isFile()) return full
  if (path.extname(decoded)) return null
  const index = path.join(dist, "index.html")
  return existsSync(index) ? index : null
}

function cacheControl(file: string): string {
  const base = path.basename(file)
  if (base === "index.html" || base === "sw.js" || base.endsWith(".webmanifest")) return "no-cache"
  if (file.includes(`${path.sep}assets${path.sep}`)) return "public, max-age=31536000, immutable"
  return "public, max-age=3600"
}

function sendText(res: ServerResponse, status: number, body: string) {
  res.writeHead(status, { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" })
  res.end(body)
}

if (prod && !existsSync(path.join(dist, "index.html"))) {
  console.error("Chybí dist/. Nejdřív spusť npm run build.")
  process.exit(1)
}

if (!prod) {
  const { createServer: createViteServer } = await import("vite")
  vite = await createViteServer({
    server: { middlewareMode: { server }, hmr: { server } },
    appType: "spa",
  })
}

server.listen(port, host, () => {
  console.log(`Kalkulačka http://127.0.0.1:${port}`)
})
