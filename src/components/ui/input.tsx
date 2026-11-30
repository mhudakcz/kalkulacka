import type { InputHTMLAttributes } from "react"
import { cn } from "@/lib/utils.ts"

function Input({ className, type = "text", ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      type={type}
      className={cn(
        "flex h-11 w-full rounded-md border border-white/10 bg-transparent px-3 py-2 text-base text-white outline-none placeholder:text-white/30 focus-visible:ring-2 focus-visible:ring-[#ff9f0a] disabled:cursor-not-allowed disabled:opacity-50",
        className,
      )}
      {...props}
    />
  )
}

export { Input }
