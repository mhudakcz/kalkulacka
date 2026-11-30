import { describe, expect, it } from "vitest"
import {
  backspace,
  clearEntry,
  clearLabel,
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
} from "./calculator.ts"

function run(expr: string): CalcState {
  let state = initialCalc()
  const tokens = expr.match(/(\d|\+\/-|AC|C|BS|%|\+|-|\*|\/|=|,)/g) ?? []
  for (const token of tokens) {
    state = apply(state, token)
  }
  return state
}

function apply(state: CalcState, token: string): CalcState {
  if (/^\d$/.test(token)) return inputDigit(state, token)
  if (token === ",") return inputDecimal(state)
  if (token === "+/-") return toggleSign(state)
  if (token === "%") return percent(state)
  if (token === "=") return equals(state)
  if (token === "AC" || token === "C") return clearEntry(state)
  if (token === "BS") return backspace(state)
  const ops: Record<string, Operator> = { "+": "add", "-": "sub", "*": "mul", "/": "div" }
  const op = ops[token]
  if (!op) throw new Error(`unknown ${token}`)
  return operator(state, op)
}

function shown(expr: string): string {
  return formatDisplay(run(expr).display)
}

describe("calculator", () => {
  it("adds, subtracts, multiplies and divides", () => {
    expect(shown("2+2=")).toBe("4")
    expect(shown("10-3=")).toBe("7")
    expect(shown("6*7=")).toBe("42")
    expect(shown("8/2=")).toBe("4")
  })

  it("chains left to right, the way a phone calculator does", () => {
    expect(shown("1+2+3=")).toBe("6")
    expect(shown("2+3*4=")).toBe("20")
  })

  it("replaces the pending operator until a new number is typed", () => {
    expect(shown("5+-2=")).toBe("3")
    expect(shown("5+*2=")).toBe("10")
  })

  it("repeats the last operation", () => {
    expect(shown("5+=")).toBe("10")
    expect(shown("5+===")).toBe("20")
    expect(shown("5+3==")).toBe("11")
    expect(shown("8/=")).toBe("1")
    expect(shown("9*=")).toBe("81")
  })

  it("continues from the result", () => {
    expect(shown("5+3=+2=")).toBe("10")
  })

  it("uses a decimal comma internally as a dot and shows a comma", () => {
    expect(shown(",5+,5=")).toBe("1")
    expect(shown("0,1+0,2=")).toBe("0,3")
    expect(shown("1,2,3")).toBe("1,23")
  })

  it("groups thousands", () => {
    expect(formatDisplay("1234567.89")).toBe("1\u00a0234\u00a0567,89")
    expect(formatDisplay("-12.5")).toBe("−12,5")
    expect(formatDisplay("error")).toBe("Chyba")
  })

  it("toggles the sign", () => {
    expect(shown("5+/-")).toBe("−5")
    expect(shown("5+/-+/-")).toBe("5")
    expect(shown("0+/-")).toBe("0")
    expect(shown("3+/-+2=")).toBe("−1")
  })

  it("treats percent like a phone calculator", () => {
    expect(shown("50%")).toBe("0,5")
    expect(shown("200+10%=")).toBe("220")
    expect(shown("200-10%=")).toBe("180")
    expect(shown("200*10%=")).toBe("20")
    expect(shown("200/10%=")).toBe("2\u00a0000")
    expect(shown("50+10%=")).toBe("55")
    expect(shown("100+10%+")).toBe("110")
  })

  it("shows Chyba for division by zero and waits for AC", () => {
    const failed = run("1/0=")
    expect(failed.display).toBe("error")
    expect(formatDisplay(failed.display)).toBe("Chyba")
    expect(inputDigit(failed, "5").display).toBe("error")
    expect(clearEntry(failed).display).toBe("0")
  })

  it("uses C to clear the current entry and AC to clear everything", () => {
    const mid = run("5+12")
    expect(clearLabel(mid)).toBe("C")
    const cleared = clearEntry(mid)
    expect(cleared.display).toBe("0")
    expect(cleared.op).toBe("add")
    expect(clearLabel(cleared)).toBe("AC")
    expect(equals(inputDigit(cleared, "3")).display).toBe("8")
    expect(clearEntry(cleared).display).toBe("0")
    expect(clearEntry(cleared).op).toBeNull()
  })

  it("ignores extra digits past 12 and a leading run of zeros", () => {
    expect(shown("0007")).toBe("7")
    expect(run("1234567890123").display).toBe("123456789012")
  })

  it("rounds binary dust away", () => {
    expect(toRaw(0.1 + 0.2)).toBe("0.3")
  })

  it("deletes the last typed character", () => {
    expect(run("123BS").display).toBe("12")
    expect(run("5+12BSBS3=").display).toBe("8")
  })

  it("uses scientific notation for huge results", () => {
    expect(shown("1000000*1000000=")).toMatch(/e\+/)
  })
})
