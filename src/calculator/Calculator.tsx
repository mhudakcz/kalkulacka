import { useEffect, useState } from "react"
import { Button } from "@/components/ui/button.tsx"
import { clearLabel, formatDisplay, initialCalc, type CalcState, type Operator } from "@/lib/calculator.ts"
import { expressionText, pendingOp, press, type KeyAction } from "@/lib/paren.ts"
import { cn } from "@/lib/utils.ts"

export function Calculator() {
  const [state, setState] = useState(initialCalc)

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return
      const key = event.key
      const act = actionForKey(key)
      if (!act) return
      event.preventDefault()
      setState(act)
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [])

  const shown = formatDisplay(state.display)
  const pending = pendingOp(state)
  const expr = expressionText(state)
  const tap = (action: KeyAction) => () => setState((current) => press(current, action))

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex min-h-24 flex-1 flex-col items-end justify-end px-5 pb-2">
        <p
          className="max-w-full overflow-x-auto text-right text-lg leading-none text-[#a1a1a6] tabular-nums whitespace-nowrap"
          style={{ minHeight: "1.35rem" }}
        >
          {expr || "\u00a0"}
        </p>
        <output
          aria-live="polite"
          aria-label={expr ? `${expr} se rovná ${shown}` : undefined}
          className="max-w-full text-right font-light leading-none tracking-tight text-white tabular-nums"
          style={{ fontSize: displaySize(shown) }}
        >
          {shown}
        </output>
      </div>
      <div className="grid min-h-0 flex-[1.85] grid-cols-4 grid-rows-6 gap-2 px-3 pb-3">
        <Key label="(" aria="Levá závorka" tone="fn" span={2} onClick={tap({ t: "lp" })} />
        <Key label=")" aria="Pravá závorka" tone="fn" span={2} onClick={tap({ t: "rp" })} />
        <Key
          label={clearLabel(state)}
          aria={clearLabel(state) === "C" ? "Vymazat vstup" : "Vymazat vše"}
          tone="fn"
          onClick={tap({ t: "clear" })}
        />
        <Key label="±" aria="Změnit znaménko" tone="fn" onClick={tap({ t: "sign" })} />
        <Key label="%" aria="Procenta" tone="fn" onClick={tap({ t: "percent" })} />
        <Op label="÷" aria="Dělit" op="div" pending={pending} tap={tap} />
        <Digit d="7" tap={tap} />
        <Digit d="8" tap={tap} />
        <Digit d="9" tap={tap} />
        <Op label="×" aria="Násobit" op="mul" pending={pending} tap={tap} />
        <Digit d="4" tap={tap} />
        <Digit d="5" tap={tap} />
        <Digit d="6" tap={tap} />
        <Op label="−" aria="Odečíst" op="sub" pending={pending} tap={tap} />
        <Digit d="1" tap={tap} />
        <Digit d="2" tap={tap} />
        <Digit d="3" tap={tap} />
        <Op label="+" aria="Sečíst" op="add" pending={pending} tap={tap} />
        <Key label="0" aria="0" tone="num" span={2} onClick={tap({ t: "digit", d: "0" })} />
        <Key label="," aria="Desetinná čárka" tone="num" onClick={tap({ t: "decimal" })} />
        <Key label="=" aria="Rovná se" tone="op" onClick={tap({ t: "eq" })} />
      </div>
    </div>
  )
}

function Digit({ d, tap }: { d: string; tap: (action: KeyAction) => () => void }) {
  return <Key label={d} aria={d} tone="num" onClick={tap({ t: "digit", d })} />
}

function Op({
  label,
  aria,
  op,
  pending,
  tap,
}: {
  label: string
  aria: string
  op: Operator
  pending: Operator | null
  tap: (action: KeyAction) => () => void
}) {
  return (
    <Key label={label} aria={aria} tone="op" pressed={pending === op} onClick={tap({ t: "op", op })} />
  )
}

function Key({
  label,
  aria,
  tone,
  span,
  pressed,
  onClick,
}: {
  label: string
  aria: string
  tone: "num" | "fn" | "op"
  span?: 2
  pressed?: boolean
  onClick: () => void
}) {
  return (
    <Button
      variant="key"
      size="key"
      aria-label={aria}
      aria-pressed={pressed}
      onClick={onClick}
      onContextMenu={(event) => event.preventDefault()}
      className={cn(
        "h-full min-h-14 p-0 leading-none",
        span === 2 && "col-span-2",
        tone === "num" && "bg-[#333336] text-white active:bg-[#4a4a50]",
        tone === "fn" && "bg-[#5c5c62] text-white active:bg-[#727278]",
        tone === "op" && !pressed && "bg-[#ff9f0a] text-[#1c1206] active:bg-[#ffb340]",
        tone === "op" && pressed && "bg-white text-[#ff9f0a]",
      )}
    >
      {label}
    </Button>
  )
}

function displaySize(text: string): string {
  const length = [...text].filter((ch) => ch !== "\u00a0").length
  if (length <= 6) return "4.25rem"
  if (length <= 8) return "3.35rem"
  if (length <= 11) return "2.55rem"
  if (length <= 14) return "1.95rem"
  return "1.45rem"
}

function actionForKey(key: string): ((state: CalcState) => CalcState) | null {
  if (/^\d$/.test(key)) return (state) => press(state, { t: "digit", d: key })
  if (key === "," || key === ".") return (state) => press(state, { t: "decimal" })
  if (key === "+") return (state) => press(state, { t: "op", op: "add" })
  if (key === "-") return (state) => press(state, { t: "op", op: "sub" })
  if (key === "*" || key === "x" || key === "X") return (state) => press(state, { t: "op", op: "mul" })
  if (key === "/") return (state) => press(state, { t: "op", op: "div" })
  if (key === "(") return (state) => press(state, { t: "lp" })
  if (key === ")") return (state) => press(state, { t: "rp" })
  if (key === "Enter" || key === "=") return (state) => press(state, { t: "eq" })
  if (key === "%") return (state) => press(state, { t: "percent" })
  if (key === "_") return (state) => press(state, { t: "sign" })
  if (key === "Escape") return (state) => press(state, { t: "clear" })
  if (key === "Backspace") return (state) => press(state, { t: "back" })
  return null
}
