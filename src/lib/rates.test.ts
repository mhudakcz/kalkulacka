import { describe, expect, it } from "vitest"
import { formatListStamp, formatMoney, formatRate, parseAmount, sanitizeAmountInput } from "./format.ts"
import { statusText } from "./status.ts"
import {
  convert,
  fallbackPayload,
  normalizeAirbank,
  rateCandidateUrls,
  ratePerUnit,
  reconcile,
  roundMoney,
  type RatePayload,
} from "./rates.ts"

const liveBody = {
  data: {
    exchangeRates: {
      rates: [
        {
          code: "EUR",
          buy: 23.632,
          discountedBuy: 24.56,
          diameter: 24.438,
          sell: 25.244,
          quantity: 1,
          isCreditCard: true,
          lastRevisionDate: "2026-11-26 16:00:00",
        },
        {
          code: "USD",
          buy: 21.551,
          discountedBuy: 22.397,
          diameter: 22.286,
          sell: 23.021,
          quantity: 1,
          isCreditCard: true,
          lastRevisionDate: null,
        },
      ],
    },
  },
}

describe("Air Bank rates", () => {
  it("reads sell and discountedBuy for EUR and USD", () => {
    const payload = normalizeAirbank(liveBody, "2026-11-29T17:21:35.000Z")
    expect(payload.source).toBe("live")
    expect(payload.eur).toMatchObject({
      sell: 25.244,
      discountedBuy: 24.56,
      quantity: 1,
      isCreditCard: true,
      lastRevisionDate: "2026-11-26 16:00:00",
    })
    expect(payload.usd).toMatchObject({
      sell: 23.021,
      discountedBuy: 22.397,
      quantity: 1,
      lastRevisionDate: null,
    })
  })

  it("keeps the observed fallback labelled as fallback", () => {
    const fallback = fallbackPayload()
    expect(fallback.source).toBe("fallback")
    expect(fallback.fetchedAt).toBeNull()
    expect(fallback.eur.sell).toBe(25.244)
    expect(fallback.usd.sell).toBe(23.021)
    expect(statusText("fallback", fallback, false)).toBe(
      "Záložní kurz z 26. 11. 2026 16:00, není aktuální.",
    )
  })

  it("charges CZK at sell for a normal card and discountedBuy after the rebate", () => {
    const rates = normalizeAirbank(liveBody, "2026-11-29T17:21:35.000Z")
    expect(roundMoney(convert(10, "EUR", "CZK", rates, "bezna"))).toBe(252.44)
    expect(roundMoney(convert(10, "EUR", "CZK", rates, "zahranicni"))).toBe(245.6)
    expect(roundMoney(convert(100, "USD", "CZK", rates, "bezna"))).toBe(2302.1)
    expect(roundMoney(convert(252.44, "CZK", "EUR", rates, "bezna"))).toBe(10)
    expect(roundMoney(convert(2302.1, "CZK", "USD", rates, "bezna"))).toBe(100)
  })

  it("crosses EUR and USD through CZK with the same rate", () => {
    const rates = normalizeAirbank(liveBody, "2026-11-29T17:21:35.000Z")
    const usd = convert(10, "EUR", "USD", rates, "bezna")
    expect(usd).toBeCloseTo((10 * 25.244) / 23.021, 8)
    expect(convert(usd, "USD", "EUR", rates, "bezna")).toBeCloseTo(10, 8)
    expect(ratePerUnit(rates.eur, "bezna")).toBe(25.244)
  })

  it("honours quantity", () => {
    const rates: RatePayload = {
      ...fallbackPayload(),
      source: "live",
      fetchedAt: "2026-11-29T12:00:00.000Z",
      eur: { ...fallbackPayload().eur, sell: 500, discountedBuy: 400, quantity: 100 },
    }
    expect(convert(100, "EUR", "CZK", rates, "bezna")).toBe(500)
    expect(convert(100, "EUR", "CZK", rates, "zahranicni")).toBe(400)
    expect(convert(500, "CZK", "EUR", rates, "bezna")).toBe(100)
  })

  it("prefers a stored list over a server fallback", () => {
    const stored: RatePayload = {
      ...fallbackPayload(),
      source: "live",
      fetchedAt: "2026-11-29T16:00:00.000Z",
      eur: { ...fallbackPayload().eur, sell: 25 },
    }
    const incoming = fallbackPayload()
    const next = reconcile(stored, incoming)
    expect(next.payload.eur.sell).toBe(25)
    expect(next.phase).toBe("saved")
    expect(next.persist).toBe(false)
  })

  it("tries the Node proxy before the static Pages file", () => {
    expect(rateCandidateUrls("/", false)).toEqual(["/api/rates", "/api/rates.json"])
    expect(rateCandidateUrls("/kalkulacka/", true)).toEqual([
      "/api/rates?fresh=1",
      "/kalkulacka/api/rates?fresh=1",
      "/kalkulacka/api/rates.json",
    ])
  })

  it("formats Czech money and the list stamp without shifting the clock", () => {
    expect(formatMoney(2524.4)).toBe("2\u00a0524,40")
    expect(formatRate(25.244)).toBe("25,244")
    expect(formatRate(24.56)).toBe("24,56")
    expect(formatListStamp("2026-11-26 16:00:00")).toBe("26. 11. 2026 16:00")
    expect(sanitizeAmountInput("1 234.5")).toBe("1234,5")
    expect(sanitizeAmountInput("10,999")).toBe("10,99")
    expect(parseAmount("1 234,50")).toBe(1234.5)
    expect(parseAmount("")).toBe(0)
  })
})
