import { mkdirSync, writeFileSync } from "node:fs"
import path from "node:path"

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
})

if (!response.ok) {
  console.error(`Air Bank HTTP ${response.status}`)
  process.exit(1)
}

const json = await response.json()
const rates = json?.data?.exchangeRates?.rates
if (!Array.isArray(rates)) {
  console.error("V odpovědi chybí kurzy")
  process.exit(1)
}

const payload = {
  source: "live",
  fetchedAt: new Date().toISOString(),
  eur: pick(rates, "EUR"),
  usd: pick(rates, "USD"),
}

const dir = path.join(process.cwd(), "public", "api")
mkdirSync(dir, { recursive: true })
const file = path.join(dir, "rates.json")
writeFileSync(file, `${JSON.stringify(payload, null, 2)}\n`)
console.log(`Zapsáno ${file}`)
console.log(`EUR sell ${payload.eur.sell} USD sell ${payload.usd.sell} ${payload.eur.lastRevisionDate ?? ""}`)

function pick(rows, code) {
  const row = rows.find((item) => item && item.code === code)
  if (!row) throw new Error(`Chybí ${code}`)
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

function positive(value) {
  const n = typeof value === "number" ? value : typeof value === "string" ? Number(value) : Number.NaN
  if (!Number.isFinite(n) || n <= 0) return null
  return n
}
