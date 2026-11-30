import { describe, expect, it } from "vitest"
import { formatDisplay, initialCalc } from "./calculator.ts"
import { expressionText, press, type KeyAction } from "./paren.ts"

function run(expr: string) {
  let state = initialCalc()
  for (const action of actions(expr)) state = press(state, action)
  return state
}

function actions(expr: string): KeyAction[] {
  const out: KeyAction[] = []
  for (const ch of expr) {
    if (ch >= "0" && ch <= "9") out.push({ t: "digit", d: ch })
    else if (ch === ",") out.push({ t: "decimal" })
    else if (ch === "+") out.push({ t: "op", op: "add" })
    else if (ch === "-") out.push({ t: "op", op: "sub" })
    else if (ch === "*") out.push({ t: "op", op: "mul" })
    else if (ch === "/") out.push({ t: "op", op: "div" })
    else if (ch === "(") out.push({ t: "lp" })
    else if (ch === ")") out.push({ t: "rp" })
    else if (ch === "%") out.push({ t: "percent" })
    else if (ch === "=") out.push({ t: "eq" })
    else if (ch === "±") out.push({ t: "sign" })
    else if (ch === "C") out.push({ t: "clear" })
  }
  return out
}

function shown(expr: string): string {
  return formatDisplay(run(expr).display)
}

describe("parentheses", () => {
  it("evaluates (34×12)−(65÷7)", () => {
    const state = run("(34*12)-(65/7)=")
    expect(expressionText(state)).toBe("(34×12)−(65÷7)")
    expect(state.display).toBe("398.714285714")
    expect(shown("(34*12)-(65/7)=")).toBe("398,714285714")
    expect(408 - 65 / 7).toBeCloseTo(398.714285714, 8)
  })

  it("shows the typed parentheses before equals and the closed group on the display", () => {
    const mid = run("(34*12)-(65/7)")
    expect(expressionText(mid)).toBe("(34×12)−(65÷7)")
    expect(formatDisplay(mid.display)).toBe("9,28571428571")
  })

  it("supports nesting and precedence inside parentheses", () => {
    expect(shown("((2+3)*(4-1))=")).toBe("15")
    expect(shown("2*(3+4)=")).toBe("14")
    expect(shown("(2+3)*4=")).toBe("20")
    expect(shown("(1+(2*3))=")).toBe("7")
  })

  it("closes missing parentheses and ignores an extra close", () => {
    expect(shown("(34*12=")).toBe("408")
    expect(expressionText(run("(34*12="))).toBe("(34×12)")
    expect(shown("(34*12))=")).toBe("408")
    expect(shown(")8=")).toBe("8")
    expect(shown("()=")).toBe("0")
  })

  it("does not crash on division by zero inside parentheses", () => {
    const failed = run("(1/0)=")
    expect(failed.display).toBe("error")
    expect(formatDisplay(press(failed, { t: "clear" }).display)).toBe("0")
  })

  it("keeps classic behavior when no parentheses are used", () => {
    expect(shown("7*6=")).toBe("42")
    expect(shown("200+10%=")).toBe("220")
    expect(shown("200-10%=")).toBe("180")
    expect(shown("2+3*4=")).toBe("20")
    expect(shown("0,1+0,2=")).toBe("0,3")
    expect(shown("5+-2=")).toBe("3")
    expect(shown("5+===")).toBe("20")
    expect(shown("8/=")).toBe("1")
    expect(expressionText(run("7*6"))).toBe("")
  })

  it("applies percent inside a parenthesized sum", () => {
    expect(shown("(200+10%)=")).toBe("220")
  })
})
