import { useRef, useState, type KeyboardEvent } from "react"
import { Button } from "@/components/ui/button.tsx"
import { Input } from "@/components/ui/input.tsx"
import {
  formatCross,
  formatListRevision,
  formatMoney,
  formatQuantity,
  formatRate,
  parseAmount,
  sanitizeAmountInput,
  toDraft,
} from "@/lib/format.ts"
import {
  convert,
  MODE_STORAGE_KEY,
  ratePerUnit,
  roundMoney,
  type CardMode,
  type Currency,
  type RatePayload,
} from "@/lib/rates.ts"
import { statusIsWarning, statusText } from "@/lib/status.ts"
import { readString, writeString } from "@/lib/storage.ts"
import { cn } from "@/lib/utils.ts"
import type { useRates } from "@/rates/useRates.ts"

type RatesState = ReturnType<typeof useRates>

const FIELDS: { code: Currency; name: string }[] = [
  { code: "CZK", name: "Koruny" },
  { code: "EUR", name: "Eura" },
  { code: "USD", name: "Dolary" },
]

export function Converter({ rates }: { rates: RatesState }) {
  const { payload, phase, checking, refresh } = rates
  const [mode, setMode] = useState<CardMode>(() =>
    readString(MODE_STORAGE_KEY) === "zahranicni" ? "zahranicni" : "bezna",
  )
  const [source, setSource] = useState<Currency>("EUR")
  const [draft, setDraft] = useState("1")
  const [focused, setFocused] = useState<Currency | null>(null)
  const replaceOnType = useRef(false)

  const amount = parseAmount(draft) ?? 0
  const warning = statusIsWarning(phase, checking)
  const eurUnit = ratePerUnit(payload.eur, mode)
  const usdUnit = ratePerUnit(payload.usd, mode)
  const list = formatListRevision(payload)

  function chooseMode(next: CardMode) {
    setMode(next)
    writeString(MODE_STORAGE_KEY, next)
  }

  function valueFor(code: Currency): string {
    if (focused === code) return draft
    if (source === code) return draft === "" ? "0,00" : formatMoney(amount)
    return formatMoney(roundMoney(convert(amount, source, code, payload, mode)))
  }

  function focusField(code: Currency, input: HTMLInputElement) {
    const nextAmount =
      source === code ? amount : roundMoney(convert(amount, source, code, payload, mode))
    const text = nextAmount === 0 ? "" : toDraft(nextAmount)
    replaceOnType.current = true
    setSource(code)
    setDraft(text)
    setFocused(code)
    input.value = text
    input.setSelectionRange(0, text.length)
  }

  function onAmountKeyDown(code: Currency, event: KeyboardEvent<HTMLInputElement>) {
    if (!replaceOnType.current) return
    const input = event.currentTarget
    const key = event.key
    const allSelected = input.selectionStart === 0 && input.selectionEnd === input.value.length
    if (allSelected && (/^\d$/.test(key) || key === "," || key === ".")) {
      replaceOnType.current = false
      return
    }
    if (/^\d$/.test(key)) {
      event.preventDefault()
      replaceOnType.current = false
      input.value = key
      setSource(code)
      setDraft(key)
      return
    }
    if (key === "," || key === ".") {
      event.preventDefault()
      replaceOnType.current = false
      input.value = "0,"
      setSource(code)
      setDraft("0,")
      return
    }
    if (key === "Backspace" || key === "Delete") {
      event.preventDefault()
      replaceOnType.current = false
      input.value = ""
      setSource(code)
      setDraft("")
    }
  }

  return (
    <div className="flex h-full min-h-0 flex-col gap-3 overflow-y-auto px-4 pt-3 pb-4">
      <div className="grid grid-cols-2 gap-2" role="group" aria-label="Typ karty">
        <Button
          variant={mode === "bezna" ? "default" : "secondary"}
          aria-pressed={mode === "bezna"}
          className="h-12 rounded-2xl px-2 text-base"
          onClick={() => chooseMode("bezna")}
        >
          Běžná karta
        </Button>
        <Button
          variant={mode === "zahranicni" ? "default" : "secondary"}
          aria-pressed={mode === "zahranicni"}
          className="h-12 rounded-2xl px-2 text-base"
          onClick={() => chooseMode("zahranicni")}
        >
          Zahraniční karta
        </Button>
      </div>

      {mode === "zahranicni" ? (
        <p className="text-sm leading-snug text-[#ffd7a8]">
          Částka po měsíčním vrácení rozdílu, ne částka blokovaná při platbě.
        </p>
      ) : (
        <p className="text-sm leading-snug text-[#b7b7bc]">
          Platba z korunového účtu tímto kurzem, bez další přirážky.
        </p>
      )}

      {warning ? (
        <p className="rounded-2xl bg-[#3a2a12] px-3 py-2 text-sm leading-snug text-[#ffd7a8]">
          {statusText(phase, payload, checking)}
        </p>
      ) : null}

      {FIELDS.map((field) => (
        <label
          key={field.code}
          className={cn(
            "block rounded-2xl bg-[#1c1c1f] px-4 py-3",
            source === field.code && "ring-2 ring-[#ff9f0a]",
          )}
        >
          <span className="flex items-baseline justify-between text-sm text-[#a1a1a6]">
            <span>{field.name}</span>
            <span>{field.code}</span>
          </span>
          <Input
            inputMode="decimal"
            enterKeyHint="done"
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="off"
            spellCheck={false}
            aria-label={field.name}
            value={valueFor(field.code)}
            placeholder="0"
            onFocus={(event) => focusField(field.code, event.currentTarget)}
            onBlur={() => {
              replaceOnType.current = false
              setFocused((current) => (current === field.code ? null : current))
            }}
            onKeyDown={(event) => onAmountKeyDown(field.code, event)}
            onChange={(event) => {
              replaceOnType.current = false
              setSource(field.code)
              setDraft(sanitizeAmountInput(event.target.value))
            }}
            className="mt-1 h-12 border-0 bg-transparent px-0 text-right text-[2rem] font-light tabular-nums shadow-none focus-visible:ring-0"
          />
        </label>
      ))}

      <section className="rounded-2xl bg-[#1c1c1f] px-4 py-3 text-sm leading-relaxed">
        <p className="text-[#a1a1a6]">{mode === "bezna" ? "Deviza prodej" : "Po vrácení"}</p>
        <RateLine code="EUR" unit={eurUnit} rate={payload.eur} mode={mode} />
        <RateLine code="USD" unit={usdUnit} rate={payload.usd} mode={mode} />
        <p className="mt-1 text-[#d0d0d4] tabular-nums">1 EUR ≈ {formatCross(eurUnit / usdUnit)} USD</p>
        <p className="mt-2 text-[#a1a1a6]">Převod mezi EUR a USD je orientační, přes korunu.</p>
        <p className="mt-3 text-[#d0d0d4]">Lístek {list ?? "bez data"}</p>
        <p className={warning ? "text-[#ffd7a8]" : "text-[#a1a1a6]"}>{statusText(phase, payload, checking)}</p>
        {!payload.eur.isCreditCard || !payload.usd.isCreditCard ? (
          <p className="mt-2 text-[#ffd7a8]">Lístek u této měny neoznačuje kartový kurz.</p>
        ) : null}
        <div className="mt-3">
          <Button
            variant="secondary"
            className="h-11 rounded-full px-5"
            onClick={() => void refresh()}
            disabled={checking}
          >
            {checking ? "Načítám…" : "Obnovit"}
          </Button>
        </div>
        <p className="mt-3 text-xs leading-snug text-[#8e8e93]">
          Kurzy z veřejného kurzovního lístku Air Bank. Není to aplikace banky.
        </p>
        <p className="mt-1 text-xs leading-snug text-[#8e8e93]">
          Lístek vychází v 10:00 a 15:00 (Praha). O víkendu a ve svátek platí poslední.
        </p>
      </section>
    </div>
  )
}

function RateLine({
  code,
  unit,
  rate,
  mode,
}: {
  code: "EUR" | "USD"
  unit: number
  rate: RatePayload["eur"]
  mode: CardMode
}) {
  const quoted = mode === "zahranicni" ? rate.discountedBuy : rate.sell
  return (
    <p className="tabular-nums">
      1 {code} = {formatRate(unit)} Kč
      {rate.quantity !== 1 ? (
        <span className="text-[#a1a1a6]">
          {" "}
          (lístek {formatQuantity(rate.quantity)} {code} = {formatRate(quoted)} Kč)
        </span>
      ) : null}
    </p>
  )
}
