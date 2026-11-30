import { mkdirSync, readFileSync, writeFileSync } from "node:fs"
import path from "node:path"
import {
  fallbackPayload,
  isRatePayload,
  normalizeAirbank,
  type RatePayload,
} from "../src/lib/rates.ts"

const ENDPOINT = "https://www.airbank.cz/graphql"
const QUERY = `query ExchangeRates($datetime: String) {
  exchangeRates(datetime: $datetime) {
    rates {
      code
      sell
      discountedBuy
      quantity
      isCreditCard
      lastRevisionDate
    }
  }
}`

const CACHE_PATH = path.join(process.cwd(), "data", "rates-cache.json")
const TTL_MS = 15 * 60 * 1000

let memory: RatePayload | null = readCache()
let inflight: Promise<RatePayload> | null = null

export async function getRates(fresh: boolean): Promise<RatePayload> {
  if (!fresh && isFresh(memory)) return memory
  if (!inflight) {
    inflight = fetchLive().finally(() => {
      inflight = null
    })
  }
  return inflight
}

async function fetchLive(): Promise<RatePayload> {
  try {
    const response = await fetch(ENDPOINT, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json",
        "user-agent": "Mozilla/5.0 (compatible; Kalkulacka/1.0)",
        referer: "https://www.airbank.cz/kurzovni-listek/",
        origin: "https://www.airbank.cz",
      },
      body: JSON.stringify({ query: QUERY, variables: {} }),
      signal: AbortSignal.timeout(8000),
    })
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    const json: unknown = await response.json()
    const payload = normalizeAirbank(json)
    writeCache(payload)
    memory = payload
    return payload
  } catch (error) {
    console.error("Kurzovní lístek se nepodařilo načíst.", error)
    if (memory && memory.source !== "fallback") {
      return { ...memory, source: "cache" }
    }
    return fallbackPayload()
  }
}

function isFresh(payload: RatePayload | null): payload is RatePayload {
  if (!payload || payload.source !== "live" || !payload.fetchedAt) return false
  return Date.now() - Date.parse(payload.fetchedAt) < TTL_MS
}

function readCache(): RatePayload | null {
  try {
    const parsed: unknown = JSON.parse(readFileSync(CACHE_PATH, "utf8"))
    if (!isRatePayload(parsed) || parsed.source === "fallback") return null
    return { ...parsed, source: "live" }
  } catch {
    return null
  }
}

function writeCache(payload: RatePayload) {
  mkdirSync(path.dirname(CACHE_PATH), { recursive: true })
  writeFileSync(CACHE_PATH, JSON.stringify(payload))
}
