export type Operator = "add" | "sub" | "mul" | "div"

export type Token =
  | { k: "n"; v: string }
  | { k: "op"; op: Operator }
  | { k: "lp" }
  | { k: "rp" }

export type CalcState = {
  /** Raw entry using a dot as the decimal mark, or "error". */
  display: string
  acc: number | null
  op: Operator | null
  /** Next digit replaces the display. */
  fresh: boolean
  /** User is mid-entry, so the clear key is C rather than AC. */
  typing: boolean
  repeat: { op: Operator; operand: number } | null
  /** Committed expression. Empty means the classic immediate calculator. */
  tape: Token[]
  depth: number
  /** Equals finished a parenthesized expression; the next digit starts over. */
  settled: boolean
}

const MAX_DIGITS = 12

export function initialCalc(): CalcState {
  return {
    display: "0",
    acc: null,
    op: null,
    fresh: true,
    typing: false,
    repeat: null,
    tape: [],
    depth: 0,
    settled: false,
  }
}

export function clearLabel(state: CalcState): "AC" | "C" {
  return state.display !== "error" && state.typing ? "C" : "AC"
}

export function inputDigit(state: CalcState, digit: string): CalcState {
  if (state.display === "error") return state
  if (!/^[0-9]$/.test(digit)) return state
  if (state.fresh) {
    return { ...state, display: digit, fresh: false, typing: true, repeat: null }
  }
  if (countDigits(state.display) >= MAX_DIGITS) return state
  if (state.display === "0") return { ...state, display: digit, typing: true }
  if (state.display === "-0") return { ...state, display: `-${digit}`, typing: true }
  return { ...state, display: state.display + digit, typing: true }
}

export function inputDecimal(state: CalcState): CalcState {
  if (state.display === "error") return state
  if (state.fresh) {
    return { ...state, display: "0.", fresh: false, typing: true, repeat: null }
  }
  if (state.display.includes(".")) return state
  if (countDigits(state.display) >= MAX_DIGITS) return state
  return { ...state, display: `${state.display}.`, typing: true }
}

export function toggleSign(state: CalcState): CalcState {
  if (state.display === "error") return state
  if (state.display === "0" || state.display === "0." || state.display === "-0") return state
  if (state.display.startsWith("-")) {
    const display = state.display.slice(1)
    return { ...state, display: display || "0" }
  }
  return { ...state, display: `-${state.display}` }
}

export function percent(state: CalcState): CalcState {
  if (state.display === "error") return state
  const current = Number(state.display)
  if (!Number.isFinite(current)) return errorCalc()
  const base = state.acc
  const ofLeft =
    (state.op === "add" || state.op === "sub") && base !== null && !state.fresh
  const next = ofLeft ? base * (current / 100) : current / 100
  const display = toRaw(next)
  if (display === "error") return errorCalc()
  return { ...state, display, fresh: false, typing: true, repeat: null }
}

export function operator(state: CalcState, op: Operator): CalcState {
  if (state.display === "error") return state
  const current = Number(state.display)
  if (!Number.isFinite(current)) return errorCalc()

  if (state.op && state.acc !== null && !state.fresh) {
    const display = toRaw(compute(state.acc, state.op, current))
    if (display === "error") return errorCalc()
    return {
      display,
      acc: Number(display),
      op,
      fresh: true,
      typing: false,
      repeat: null,
      tape: state.tape,
      depth: state.depth,
      settled: false,
    }
  }

  return {
    ...state,
    acc: current,
    op,
    fresh: true,
    typing: false,
    repeat: null,
  }
}

export function equals(state: CalcState): CalcState {
  if (state.display === "error") return state
  const current = Number(state.display)
  if (!Number.isFinite(current)) return errorCalc()

  if (state.op && state.acc !== null) {
    const right = state.fresh ? state.acc : current
    return finish(state.acc, state.op, right)
  }

  if (state.repeat) {
    return finish(current, state.repeat.op, state.repeat.operand)
  }

  return { ...state, fresh: true, typing: false }
}

export function clearEntry(state: CalcState): CalcState {
  if (state.display === "error" || !state.typing) return initialCalc()
  return { ...state, display: "0", typing: false, fresh: true }
}

export function backspace(state: CalcState): CalcState {
  if (state.display === "error" || state.fresh || !state.typing) return state
  let display = state.display.slice(0, -1)
  if (display === "" || display === "-" || display === "-0") display = "0"
  const typing = display !== "0"
  return { ...state, display, typing, fresh: !typing }
}

export function toRaw(n: number): string {
  if (!Number.isFinite(n)) return "error"
  const rounded = Number(n.toPrecision(12))
  if (rounded === 0) return "0"
  const abs = Math.abs(rounded)
  if (abs >= 1e12 || abs < 1e-8) {
    return rounded
      .toExponential(6)
      .replace(/(\.\d*?)0+e/, "$1e")
      .replace(/\.e/, "e")
  }
  const places = Math.min(12, Math.max(0, 11 - Math.floor(Math.log10(abs))))
  let text = rounded.toFixed(places)
  if (text.includes(".")) text = text.replace(/0+$/, "").replace(/\.$/, "")
  if (text === "-0") return "0"
  return text
}

export function formatDisplay(raw: string): string {
  if (raw === "error") return "Chyba"
  const sci = /^(-?)(\d+(?:\.\d+)?)e([+-]?\d+)$/i.exec(raw)
  if (sci) {
    const sign = sci[1] === "-" ? "−" : ""
    const digits = sci[2]?.replace(".", ",") ?? raw
    return `${sign}${digits}e${sci[3] ?? ""}`
  }
  const neg = raw.startsWith("-")
  const body = neg ? raw.slice(1) : raw
  const [intPart = "0", frac] = body.split(".")
  const grouped = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, "\u00a0")
  const shown = frac !== undefined ? `${grouped},${frac}` : grouped
  return `${neg ? "−" : ""}${shown}`
}

function finish(left: number, op: Operator, right: number): CalcState {
  const display = toRaw(compute(left, op, right))
  if (display === "error") return errorCalc()
  return {
    display,
    acc: Number(display),
    op: null,
    fresh: true,
    typing: false,
    repeat: { op, operand: right },
    tape: [],
    depth: 0,
    settled: false,
  }
}

function compute(left: number, op: Operator, right: number): number {
  switch (op) {
    case "add":
      return left + right
    case "sub":
      return left - right
    case "mul":
      return left * right
    case "div":
      return right === 0 ? Number.NaN : left / right
    default:
      return Number.NaN
  }
}

function errorCalc(): CalcState {
  return {
    display: "error",
    acc: null,
    op: null,
    fresh: true,
    typing: false,
    repeat: null,
    tape: [],
    depth: 0,
    settled: false,
  }
}

function countDigits(display: string): number {
  return display.replace(/\D/g, "").length
}
