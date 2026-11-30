import { Button } from "@/components/ui/button.tsx"
import { cn } from "@/lib/utils.ts"

export type AppTab = "calc" | "fx"

type SegmentProps = {
  value: AppTab
  onChange: (value: AppTab) => void
}

export function Segment({ value, onChange }: SegmentProps) {
  return (
    <div role="tablist" aria-label="Režim" className="grid grid-cols-2 gap-1 rounded-full bg-[#232328] p-1">
      <TabButton selected={value === "calc"} onClick={() => onChange("calc")}>
        Kalkulačka
      </TabButton>
      <TabButton selected={value === "fx"} onClick={() => onChange("fx")}>
        Měny
      </TabButton>
    </div>
  )
}

function TabButton({
  selected,
  onClick,
  children,
}: {
  selected: boolean
  onClick: () => void
  children: string
}) {
  return (
    <Button
      role="tab"
      aria-selected={selected}
      variant={selected ? "default" : "ghost"}
      className={cn("h-11 rounded-full text-base", !selected && "text-[#d0d0d4] hover:bg-transparent")}
      onClick={onClick}
    >
      {children}
    </Button>
  )
}
