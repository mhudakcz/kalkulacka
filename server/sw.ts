/** App-shell worker. Rate URLs are not cached, so an old list is never presented as a new fetch. */
export function renderServiceWorker(hash: string, files: readonly string[], base: string): string {
  const index = `${base}index.html`
  return `/* generated ${hash} */
const CACHE = ${JSON.stringify(`kalkulacka-${hash}`)}
const BASE = ${JSON.stringify(base)}
const INDEX = ${JSON.stringify(index)}
const FILES = ${JSON.stringify(files)}

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(FILES)).then(() => self.skipWaiting()),
  )
})

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  )
})

self.addEventListener("fetch", (event) => {
  const request = event.request
  if (request.method !== "GET") return
  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return
  if (!url.pathname.startsWith(BASE)) return
  if (/\\/api\\/rates(?:\\.json)?$/.test(url.pathname)) return

  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request).catch(() => caches.match(INDEX).then((cached) => cached || Response.error())),
    )
    return
  }

  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) return cached
      return fetch(request).then((response) => {
        if (response && response.ok && response.type === "basic") {
          const copy = response.clone()
          caches.open(CACHE).then((cache) => cache.put(request, copy)).catch(() => {})
        }
        return response
      })
    }),
  )
})
`
}
