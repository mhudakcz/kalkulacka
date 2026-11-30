import { formatListRevision, formatPrague } from "./format.ts"
import type { RatePayload, RatePhase } from "./rates.ts"

export function statusText(phase: RatePhase, payload: RatePayload, checking: boolean): string {
  const when = payload.fetchedAt ? formatPrague(payload.fetchedAt) : null
  if (checking) {
    return when ? `Ověřuji lístek… naposledy ${when}` : "Ověřuji lístek…"
  }
  if (phase === "fallback") {
    const list = formatListRevision(payload)
    return list ? `Záložní kurz z ${list}, není aktuální.` : "Záložní kurz, není aktuální."
  }
  if (phase === "offline") {
    return when
      ? `Offline. Poslední uložené kurzy z ${when}.`
      : "Offline. Záložní kurz, není aktuální."
  }
  if (phase === "saved") {
    return when
      ? `Lístek se nepodařilo obnovit. Poslední kurzy z ${when}.`
      : "Lístek se nepodařilo obnovit."
  }
  return when ? `Aktualizováno ${when}` : "Uložené kurzy"
}

export function statusIsWarning(phase: RatePhase, checking: boolean): boolean {
  return !checking && (phase === "fallback" || phase === "offline" || phase === "saved")
}
