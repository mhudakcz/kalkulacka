import { useEffect, useState } from "react"
import { Calculator } from "@/calculator/Calculator.tsx"
import { Segment, type AppTab } from "@/components/Segment.tsx"
import { Converter } from "@/converter/Converter.tsx"
import { TAB_STORAGE_KEY } from "@/lib/rates.ts"
import { readString, writeString } from "@/lib/storage.ts"
import { useRates } from "@/rates/useRates.ts"

export default function App() {
  useAppHeight()
  const rates = useRates()
  const [tab, setTab] = useState<AppTab>(() => (readString(TAB_STORAGE_KEY) === "fx" ? "fx" : "calc"))

  function choose(next: AppTab) {
    setTab(next)
    writeString(TAB_STORAGE_KEY, next)
  }

  return (
    <div className="flex h-[var(--app-height,100dvh)] w-full justify-center md:items-center md:py-4">
      <div className="flex h-full w-full max-w-md flex-col bg-[#111113] pt-[env(safe-area-inset-top)] pr-[env(safe-area-inset-right)] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] md:h-[min(844px,100%)] md:max-w-[400px] md:overflow-hidden md:rounded-[2rem] md:border md:border-white/10 md:shadow-2xl">
        <h1 className="sr-only">Kalkulačka a převod korun, eur a dolarů</h1>
        <header className="shrink-0 px-3 pt-2">
          <Segment value={tab} onChange={choose} />
        </header>
        <main className="min-h-0 flex-1" role="tabpanel">
          {tab === "calc" ? <Calculator /> : <Converter rates={rates} />}
        </main>
      </div>
    </div>
  )
}

function useAppHeight() {
  useEffect(() => {
    const apply = () => {
      const height = window.visualViewport?.height ?? window.innerHeight
      document.documentElement.style.setProperty("--app-height", `${height}px`)
    }
    apply()
    const viewport = window.visualViewport
    viewport?.addEventListener("resize", apply)
    viewport?.addEventListener("scroll", apply)
    window.addEventListener("orientationchange", apply)
    return () => {
      viewport?.removeEventListener("resize", apply)
      viewport?.removeEventListener("scroll", apply)
      window.removeEventListener("orientationchange", apply)
    }
  }, [])
}
