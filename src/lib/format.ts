import { listRevision, type RatePayload } from "./rates.ts"

const money = new Intl.NumberFormat("cs-CZ", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

const rate = new Intl.NumberFormat("cs-CZ", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 6,
})

const cross = new Intl.NumberFormat("cs-CZ", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 4,
})

const prague = new Intl.DateTimeFormat("cs-CZ", {
  timeZone: "Europe/Prague",
  day: "numeric",
  month: "numeric",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
})

export function formatMoney(n: number): string {
  if (!Number.isFinite(n)) return "—"
  return money.format(n)
}

export function formatQuantity(n: number): string {
  return new Intl.NumberFormat("cs-CZ", { maximumFractionDigits: 2 }).format(n)
}

export function formatRate(n: number): string {
  if (!Number.isFinite(n)) return "—"
  return rate.format(n)
}

export function formatCross(n: number): string {
  if (!Number.isFinite(n)) return "—"
  return cross.format(n)
}

export function formatPrague(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  return prague.format(date)
}

/** List stamps are already Europe/Prague local time, not UTC. */
export function formatListStamp(stamp: string | null): string | null {
  if (!stamp) return null
  const match = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/.exec(stamp)
  if (!match) return stamp
  return `${Number(match[3])}. ${Number(match[2])}. ${match[1]} ${match[4]}:${match[5]}`
}

export function formatListRevision(payload: RatePayload): string | null {
  const eur = formatListStamp(payload.eur.lastRevisionDate)
  const usd = formatListStamp(payload.usd.lastRevisionDate)
  if (eur && usd && eur !== usd) return `EUR ${eur} · USD ${usd}`
  return eur ?? usd ?? formatListStamp(listRevision(payload))
}

export function sanitizeAmountInput(raw: string): string {
  const cleaned = raw.replace(/\s/g, "").replaceAll(".", ",")
  let int = ""
  let frac = ""
  let comma = false
  for (const ch of cleaned) {
    if (ch >= "0" && ch <= "9") {
      if (comma) {
        if (frac.length < 2) frac += ch
      } else if (!(int === "0" && ch === "0")) {
        if (int === "0") int = ch
        else if (int.length < 12) int += ch
      }
    } else if (ch === "," && !comma) {
      comma = true
    }
  }
  if (!comma) return int
  return `${int === "" ? "0" : int},${frac}`
}

export function parseAmount(raw: string): number | null {
  const text = raw.replace(/\s/g, "").replace(",", ".")
  if (text === "" || text === ".") return 0
  const n = Number(text)
  if (!Number.isFinite(n) || n < 0) return null
  return n
}

export function toDraft(n: number): string {
  if (!Number.isFinite(n) || n === 0) return ""
  const rounded = Math.round(Number((n * 100).toFixed(8))) / 100
  const [int = "0", frac = ""] = rounded.toFixed(2).split(".")
  const trimmed = frac.replace(/0+$/, "")
  return trimmed ? `${int},${trimmed}` : int
}
