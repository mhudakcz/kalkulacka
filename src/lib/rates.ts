/**
 * Card charge from a CZK account uses Air Bank deviza prodej (`sell` on the
 * public kurzovní lístek). Zahraniční karta is settled at `sell` and later
 * rebated toward `discountedBuy`. Quantity scales the quote (EUR and USD are 1).
 *
 * CZK = foreign * rate / quantity
 * foreign = CZK * quantity / rate
 * EUR and USD convert through CZK, so that cross is approximate.
 */

export type CardMode = "bezna" | "zahranicni"
export type Currency = "CZK" | "EUR" | "USD"
export type RateSource = "live" | "cache" | "fallback"
export type RatePhase = "live" | "cached" | "saved" | "offline" | "fallback"

export type CurrencyRate = {
  sell: number
  discountedBuy: number
  quantity: number
  lastRevisionDate: string | null
  isCreditCard: boolean
}

export type RatePayload = {
  source: RateSource
  fetchedAt: string | null
  eur: CurrencyRate
  usd: CurrencyRate
}

export const RATES_STORAGE_KEY = "kalkulacka-kurzy-v1"
export const MODE_STORAGE_KEY = "kalkulacka-karta"
export const TAB_STORAGE_KEY = "kalkulacka-pohled"

/**
 * Last list successfully read on 29 Nov 2026. EUR lastRevisionDate was
 * 2026-11-26 16:00:00. Used only when nothing fresher is stored.
 */
const FALLBACK_EUR: CurrencyRate = {
  sell: 25.244,
  discountedBuy: 24.56,
  quantity: 1,
  lastRevisionDate: "2026-11-26 16:00:00",
  isCreditCard: true,
}

const FALLBACK_USD: CurrencyRate = {
  sell: 23.021,
  discountedBuy: 22.397,
  quantity: 1,
  lastRevisionDate: null,
  isCreditCard: true,
}

export function fallbackPayload(): RatePayload {
  return {
    source: "fallback",
    fetchedAt: null,
    eur: { ...FALLBACK_EUR },
    usd: { ...FALLBACK_USD },
  }
}

export function isCurrencyRate(value: unknown): value is CurrencyRate {
  if (!value || typeof value !== "object") return false
  const row = value as Record<string, unknown>
  return (
    typeof row.sell === "number" &&
    row.sell > 0 &&
    typeof row.discountedBuy === "number" &&
    row.discountedBuy > 0 &&
    typeof row.quantity === "number" &&
    row.quantity > 0 &&
    (row.lastRevisionDate === null || typeof row.lastRevisionDate === "string") &&
    typeof row.isCreditCard === "boolean"
  )
}

export function isRatePayload(value: unknown): value is RatePayload {
  if (!value || typeof value !== "object") return false
  const row = value as Record<string, unknown>
  const sourceOk = row.source === "live" || row.source === "cache" || row.source === "fallback"
  const fetchedOk = row.fetchedAt === null || typeof row.fetchedAt === "string"
  return sourceOk && fetchedOk && isCurrencyRate(row.eur) && isCurrencyRate(row.usd)
}

export function normalizeAirbank(json: unknown, fetchedAt = new Date().toISOString()): RatePayload {
  if (!json || typeof json !== "object") throw new Error("Air Bank vrátil prázdnou odpověď")
  const data = (json as { data?: { exchangeRates?: { rates?: unknown } } }).data
  const rates = data?.exchangeRates?.rates
  if (!Array.isArray(rates)) throw new Error("V odpovědi chybí kurzy")
  return {
    source: "live",
    fetchedAt,
    eur: pickRate(rates, "EUR"),
    usd: pickRate(rates, "USD"),
  }
}

export function ratePerUnit(rate: CurrencyRate, mode: CardMode): number {
  const quoted = mode === "zahranicni" ? rate.discountedBuy : rate.sell
  return quoted / rate.quantity
}

export function convert(
  amount: number,
  from: Currency,
  to: Currency,
  payload: RatePayload,
  mode: CardMode,
): number {
  if (from === to) return amount
  const eur = ratePerUnit(payload.eur, mode)
  const usd = ratePerUnit(payload.usd, mode)
  const czk =
    from === "CZK" ? amount : from === "EUR" ? amount * eur : amount * usd
  if (to === "CZK") return czk
  if (to === "EUR") return czk / eur
  return czk / usd
}

export function roundMoney(n: number): number {
  if (!Number.isFinite(n)) return n
  return Math.round(Number((n * 100).toFixed(8))) / 100
}

export function reconcile(
  stored: RatePayload | null,
  incoming: RatePayload,
): { payload: RatePayload; phase: RatePhase; persist: boolean } {
  if (incoming.source === "live") {
    return { payload: incoming, phase: "live", persist: true }
  }
  if (incoming.source === "cache") {
    const payload = preferNewer(stored, incoming)
    return { payload, phase: "saved", persist: payload === incoming }
  }
  if (stored && stored.source !== "fallback") {
    return { payload: stored, phase: "saved", persist: false }
  }
  return { payload: incoming.source === "fallback" ? incoming : fallbackPayload(), phase: "fallback", persist: false }
}

/** Live proxy first, then the static file published with the site (GitHub Pages). */
export function rateCandidateUrls(base: string, fresh: boolean): string[] {
  const root = base.endsWith("/") ? base : `${base}/`
  const query = fresh ? "?fresh=1" : ""
  return [...new Set([`/api/rates${query}`, `${root}api/rates${query}`, `${root}api/rates.json`])]
}

export function listRevision(payload: RatePayload): string | null {
  const stamps = [payload.eur.lastRevisionDate, payload.usd.lastRevisionDate].filter(
    (stamp): stamp is string => Boolean(stamp),
  )
  stamps.sort()
  return stamps.at(-1) ?? null
}

function preferNewer(stored: RatePayload | null, incoming: RatePayload): RatePayload {
  if (!stored || stored.source === "fallback" || !stored.fetchedAt) return incoming
  if (!incoming.fetchedAt) return stored
  return Date.parse(stored.fetchedAt) >= Date.parse(incoming.fetchedAt) ? stored : incoming
}

function pickRate(rates: unknown[], code: string): CurrencyRate {
  const found = rates.find((item) => {
    return Boolean(item) && typeof item === "object" && (item as { code?: unknown }).code === code
  })
  if (!found || typeof found !== "object") throw new Error(`Chybí ${code}`)
  const row = found as Record<string, unknown>
  const sell = positive(row.sell)
  const discountedBuy = positive(row.discountedBuy)
  const quantity = positive(row.quantity)
  if (sell === null || discountedBuy === null || quantity === null) {
    throw new Error(`Neplatný kurz ${code}`)
  }
  return {
    sell,
    discountedBuy,
    quantity,
    lastRevisionDate: typeof row.lastRevisionDate === "string" ? row.lastRevisionDate : null,
    isCreditCard: row.isCreditCard === true,
  }
}

function positive(value: unknown): number | null {
  const n = typeof value === "number" ? value : typeof value === "string" ? Number(value) : Number.NaN
  if (!Number.isFinite(n) || n <= 0) return null
  return n
}
