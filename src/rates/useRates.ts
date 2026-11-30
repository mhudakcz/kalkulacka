import { useCallback, useEffect, useRef, useState } from "react"
import {
  fallbackPayload,
  isRatePayload,
  rateCandidateUrls,
  RATES_STORAGE_KEY,
  reconcile,
  type RatePayload,
  type RatePhase,
} from "@/lib/rates.ts"
import { readJson, writeJson } from "@/lib/storage.ts"

const REFRESH_MS = 30 * 60 * 1000

async function fetchFirstRate(fresh: boolean): Promise<RatePayload | null> {
  const base = import.meta.env.BASE_URL || "/"
  for (const url of rateCandidateUrls(base, fresh)) {
    try {
      const response = await fetch(url, { cache: "no-store" })
      if (!response.ok) continue
      const data: unknown = await response.json()
      if (isRatePayload(data)) return data
    } catch {
      // Try the next candidate. A static file is not a failed calculator.
    }
  }
  return null
}

function readStored(): RatePayload | null {
  return readJson(RATES_STORAGE_KEY, isRatePayload)
}

export function useRates() {
  const [payload, setPayload] = useState<RatePayload>(() => readStored() ?? fallbackPayload())
  const [phase, setPhase] = useState<RatePhase>(() => {
    const stored = readStored()
    return stored && stored.source !== "fallback" ? "cached" : "fallback"
  })
  const [checking, setChecking] = useState(() => readStored() === null)
  const seq = useRef(0)

  const load = useCallback(async (fresh: boolean) => {
    const id = ++seq.current
    try {
      const data = await fetchFirstRate(fresh)
      if (!data) throw new Error("rates")
      if (id !== seq.current) return
      const next = reconcile(readStored(), data)
      if (next.persist) writeJson(RATES_STORAGE_KEY, next.payload)
      setPayload(next.payload)
      setPhase(next.phase)
    } catch {
      if (id !== seq.current) return
      const saved = readStored()
      if (saved && saved.source !== "fallback") {
        setPayload(saved)
        setPhase(navigator.onLine ? "saved" : "offline")
      } else {
        setPayload(fallbackPayload())
        setPhase("fallback")
      }
    } finally {
      if (id === seq.current) setChecking(false)
    }
  }, [])

  useEffect(() => {
    // Wait a tick so this effect does not set state synchronously.
    const kick = window.setTimeout(() => {
      void load(false)
    }, 0)
    const onOnline = () => {
      void load(false)
    }
    window.addEventListener("online", onOnline)
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void load(false)
    }, REFRESH_MS)
    return () => {
      window.clearTimeout(kick)
      window.removeEventListener("online", onOnline)
      window.clearInterval(timer)
    }
  }, [load])

  return {
    payload,
    phase,
    checking,
    refresh: () => {
      setChecking(true)
      void load(true)
    },
  }
}
