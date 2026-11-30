import {
  backspace,
  clearEntry,
  equals,
  formatDisplay,
  initialCalc,
  inputDecimal,
  inputDigit,
  operator,
  percent,
  toggleSign,
  toRaw,
  type CalcState,
  type Operator,
  type Token,
} from "./calculator.ts"

export type KeyAction =
  | { t: "digit"; d: string }
  | { t: "decimal" }
  | { t: "sign" }
  | { t: "percent" }
  | { t: "op"; op: Operator }
  | { t: "eq" }
  | { t: "clear" }
  | { t: "back" }
  | { t: "lp" }
  | { t: "rp" }

const OP_SYMBOL: Record<Operator, string> = {
  add: "+",
  sub: "−",
  mul: "×",
  div: "÷",
}

export function inExpr(state: CalcState): boolean {
  return state.depth > 0 || state.tape.length > 0
}

export function pendingOp(state: CalcState): Operator | null {
  if (!state.fresh || state.display === "error") return null
  if (inExpr(state)) {
    const last = state.tape.at(-1)
    if (last?.k === "op" && last.op !== "sub") return last.op
    if (last?.k === "op" && state.tape.length > 1) return last.op
    return null
  }
  return state.op
}

export function expressionText(state: CalcState): string {
  if (!inExpr(state) && !state.settled) return ""
  const parts = state.tape.map(symbol)
  if (!state.fresh && state.display !== "error") parts.push(formatNum(state.display))
  return parts.join("")
}

export function press(state: CalcState, action: KeyAction): CalcState {
  if (state.display === "error" && action.t !== "clear") return state
  if (state.settled && action.t === "sign") {
    return toggleSign({ ...initialCalc(), display: state.display, fresh: true })
  }
  if (state.settled && action.t !== "op" && action.t !== "clear") {
    if (action.t === "eq") return state
    const fresh = initialCalc()
    if (action.t === "lp") return openParen(fresh)
    return press(fresh, action)
  }
  if (action.t === "lp") return openParen(state)
  if (action.t === "rp") return closeParen(state)
  if (!inExpr(state)) return classic(state, action)
  return expr(state, action)
}

function classic(state: CalcState, action: KeyAction): CalcState {
  switch (action.t) {
    case "digit":
      return inputDigit(state, action.d)
    case "decimal":
      return inputDecimal(state)
    case "sign":
      return toggleSign(state)
    case "percent":
      return percent(state)
    case "op":
      return operator(state, action.op)
    case "eq":
      return equals(state)
    case "clear":
      return clearEntry(state)
    case "back":
      return backspace(state)
    default:
      return state
  }
}

function expr(state: CalcState, action: KeyAction): CalcState {
  switch (action.t) {
    case "digit":
      return exprDigit(state, action.d)
    case "decimal":
      return exprDecimal(state)
    case "sign":
      return { ...toggleSign(state), tape: state.tape, depth: state.depth, settled: false }
    case "percent":
      return exprPercent(state)
    case "op":
      return exprOp(state, action.op)
    case "eq":
      return exprEquals(state)
    case "clear":
      return exprClear(state)
    case "back":
      return exprBack(state)
    default:
      return state
  }
}

function openParen(state: CalcState): CalcState {
  if (!inExpr(state)) {
    const tape: Token[] = []
    if (state.op && state.acc !== null) {
      tape.push({ k: "n", v: toRaw(state.acc) })
      tape.push({ k: "op", op: state.op })
      if (!state.fresh) tape.push(numberToken(state.display))
    } else if (state.typing || !state.fresh) {
      tape.push(numberToken(state.display))
      tape.push({ k: "op", op: "mul" })
    }
    tape.push({ k: "lp" })
    return idle(tape, 1)
  }
  const tape = commit(state)
  if (endsWithValue(tape)) tape.push({ k: "op", op: "mul" })
  tape.push({ k: "lp" })
  return idle(tape, state.depth + 1)
}

function closeParen(state: CalcState): CalcState {
  if (state.depth <= 0) return state
  const tape = commit(state)
  tape.push({ k: "rp" })
  const depth = state.depth - 1
  const value = groupValue(tape) ?? lastNumber(tape) ?? "0"
  return {
    ...idle(tape, depth),
    display: value,
  }
}

function exprDigit(state: CalcState, digit: string): CalcState {
  if (state.fresh) {
    const tape = [...state.tape]
    if (endsWithValue(tape)) tape.push({ k: "op", op: "mul" })
    return {
      ...state,
      tape,
      display: digit,
      fresh: false,
      typing: true,
      settled: false,
      repeat: null,
      op: null,
      acc: null,
    }
  }
  return inputDigit(state, digit)
}

function exprDecimal(state: CalcState): CalcState {
  if (state.fresh) {
    const tape = [...state.tape]
    if (endsWithValue(tape)) tape.push({ k: "op", op: "mul" })
    return { ...state, tape, display: "0.", fresh: false, typing: true, settled: false, op: null, acc: null }
  }
  return inputDecimal(state)
}

function exprPercent(state: CalcState): CalcState {
  const current = Number(state.display)
  if (!Number.isFinite(current)) return errorState(state.tape)
  let next = current / 100
  if (!state.fresh) {
    const left = percentLeft(state.tape)
    if (left !== null) next = left * (current / 100)
  }
  const display = toRaw(next)
  if (display === "error") return errorState(state.tape)
  return { ...state, display, fresh: false, typing: true, settled: false }
}

function exprOp(state: CalcState, op: Operator): CalcState {
  const tape = commit(state)
  const last = tape.at(-1)
  if (last?.k === "op") {
    if (op === "sub" && (tape.length === 1 || tape.at(-2)?.k === "lp")) {
      return { ...idle(tape, state.depth), display: negate(state.display) }
    }
    tape[tape.length - 1] = { k: "op", op }
  } else if (!last || last.k === "lp") {
    if (op === "sub") tape.push({ k: "op", op: "sub" })
    else tape.push({ k: "op", op })
  } else {
    tape.push({ k: "op", op })
  }
  const shown = state.fresh ? state.display : toRaw(Number(state.display))
  return { ...idle(tape, state.depth), display: shown === "error" ? state.display : shown }
}

function exprEquals(state: CalcState): CalcState {
  let tape = commit(state)
  let depth = state.depth
  while (depth > 0) {
    tape.push({ k: "rp" })
    depth -= 1
  }
  const value = evaluate(sanitize(tape))
  if (value === null) return errorState(tape)
  return {
    display: value,
    acc: Number(value),
    op: null,
    fresh: true,
    typing: false,
    repeat: null,
    tape,
    depth: 0,
    settled: true,
  }
}

function exprClear(state: CalcState): CalcState {
  if (state.typing) return { ...state, display: "0", typing: false, fresh: true }
  return initialCalc()
}

function exprBack(state: CalcState): CalcState {
  if (!state.fresh && state.typing) return backspace(state)
  if (state.tape.length === 0) return state
  const tape = [...state.tape]
  const last = tape.pop()
  if (!last) return state
  let depth = state.depth
  if (last.k === "lp") depth = Math.max(0, depth - 1)
  if (last.k === "rp") depth += 1
  if (last.k === "n") {
    return { ...state, tape, depth, display: last.v, fresh: false, typing: true }
  }
  return { ...idle(tape, depth), display: lastNumber(tape) ?? "0" }
}

function idle(tape: Token[], depth: number): CalcState {
  return {
    display: "0",
    acc: null,
    op: null,
    fresh: true,
    typing: false,
    repeat: null,
    tape,
    depth,
    settled: false,
  }
}

function errorState(tape: Token[]): CalcState {
  return { ...initialCalc(), display: "error", tape, settled: true }
}

function commit(state: CalcState): Token[] {
  const tape = [...state.tape]
  if (!state.fresh && state.display !== "error") tape.push(numberToken(state.display))
  return tape
}

function numberToken(raw: string): Token {
  const n = Number(raw)
  return { k: "n", v: Number.isFinite(n) ? toRaw(n) : raw }
}

function endsWithValue(tape: Token[]): boolean {
  const last = tape.at(-1)
  return last?.k === "n" || last?.k === "rp"
}

function groupValue(tape: Token[]): string | null {
  let depth = 0
  let start = 0
  for (let i = tape.length - 1; i >= 0; i -= 1) {
    const tok = tape[i]
    if (tok?.k === "rp") depth += 1
    else if (tok?.k === "lp") {
      depth -= 1
      if (depth === 0) {
        start = i
        break
      }
    }
  }
  return evaluate(sanitize(tape.slice(start)))
}

function lastNumber(tape: Token[]): string | null {
  for (let i = tape.length - 1; i >= 0; i -= 1) {
    const tok = tape[i]
    if (tok?.k === "n") return tok.v
  }
  return null
}

function percentLeft(tape: Token[]): number | null {
  const last = tape.at(-1)
  if (last?.k !== "op" || (last.op !== "add" && last.op !== "sub")) return null
  return evaluateNumber(sanitize(tape.slice(0, -1)))
}

function negate(raw: string): string {
  if (raw.startsWith("-")) return raw.slice(1) || "0"
  if (raw === "0" || raw === "error") return raw
  return `-${raw}`
}

function sanitize(tokens: Token[]): Token[] {
  const out: Token[] = []
  for (const tok of tokens) {
    if (tok.k === "rp") {
      while (out.at(-1)?.k === "op") out.pop()
      out.push(tok)
      continue
    }
    out.push(tok)
  }
  while (out.at(-1)?.k === "op") out.pop()
  return out
}

/** Finite result as a display raw string, or null when the expression cannot be evaluated. */
export function evaluate(tokens: Token[]): string | null {
  const n = evaluateNumber(tokens)
  if (n === null || !Number.isFinite(n)) return null
  return toRaw(n)
}

function evaluateNumber(tokens: Token[]): number | null {
  let i = 0
  const result = parseExpr()
  if (result === null || i < tokens.length) return null
  return result

  function parseExpr(): number | null {
    let left = parseTerm()
    if (left === null) return null
    while (isAddSub(tokens[i])) {
      const op = tokens[i]
      if (op?.k !== "op") break
      i += 1
      const right = parseTerm()
      if (right === null) return null
      left = op.op === "add" ? left + right : left - right
    }
    return left
  }

  function parseTerm(): number | null {
    let left = parseUnary()
    if (left === null) return null
    while (isMulDiv(tokens[i])) {
      const op = tokens[i]
      if (op?.k !== "op") break
      i += 1
      const right = parseUnary()
      if (right === null) return null
      if (op.op === "div" && right === 0) return Number.NaN
      left = op.op === "mul" ? left * right : left / right
    }
    return left
  }

  function parseUnary(): number | null {
    const tok = tokens[i]
    if (tok?.k === "op" && tok.op === "sub") {
      i += 1
      const value = parseUnary()
      return value === null ? null : -value
    }
    return parsePrimary()
  }

  function parsePrimary(): number | null {
    const tok = tokens[i]
    if (!tok) return null
    if (tok.k === "n") {
      i += 1
      const n = Number(tok.v)
      return Number.isFinite(n) ? n : Number.NaN
    }
    if (tok.k === "lp") {
      i += 1
      if (tokens[i]?.k === "rp") {
        i += 1
        return 0
      }
      const inner = parseExpr()
      if (inner === null) return null
      if (tokens[i]?.k === "rp") i += 1
      return inner
    }
    return null
  }
}

function isAddSub(tok: Token | undefined): boolean {
  return tok?.k === "op" && (tok.op === "add" || tok.op === "sub")
}

function isMulDiv(tok: Token | undefined): boolean {
  return tok?.k === "op" && (tok.op === "mul" || tok.op === "div")
}

function symbol(tok: Token): string {
  if (tok.k === "n") return formatNum(tok.v)
  if (tok.k === "op") return OP_SYMBOL[tok.op]
  if (tok.k === "lp") return "("
  return ")"
}

function formatNum(raw: string): string {
  return formatDisplay(raw)
}
