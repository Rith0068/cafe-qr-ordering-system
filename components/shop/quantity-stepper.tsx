"use client"

import * as React from "react"
import { Minus, Plus } from "lucide-react"

import { cn } from "@/lib/utils"

/**
 * How many: − the number +, each button 44px. `label` names the thing for
 * screen readers ("Iced latte"). The number is read out when it changes.
 */
function QuantityStepper({
  value,
  onChange,
  min = 1,
  max = 99,
  label,
  disabled,
  className,
}: {
  value: number
  onChange: (value: number) => void
  min?: number
  max?: number
  label?: string
  disabled?: boolean
  className?: string
}) {
  const button =
    "flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-pill text-foreground transition-[background-color,scale] duration-150 ease-standard outline-none hover:bg-foreground/8 focus-visible:ring-[3px] focus-visible:ring-ring/45 active:scale-95 disabled:cursor-not-allowed disabled:opacity-35 disabled:hover:bg-transparent [&_svg]:size-[18px]"
  const of = label ? ` ${label}` : ""

  return (
    <div
      role="group"
      aria-label={label ? `Quantity of ${label}` : "Quantity"}
      data-slot="quantity-stepper"
      className={cn("inline-flex items-center rounded-pill bg-muted", className)}
    >
      <button
        type="button"
        className={button}
        aria-label={`One less${of}`}
        disabled={disabled || value <= min}
        onClick={() => onChange(Math.max(min, value - 1))}
      >
        <Minus />
      </button>
      <span aria-live="polite" className="min-w-7 text-center text-[15px] font-semibold text-foreground tabular-nums">
        {value}
      </span>
      <button
        type="button"
        className={button}
        aria-label={`One more${of}`}
        disabled={disabled || value >= max}
        onClick={() => onChange(Math.min(max, value + 1))}
      >
        <Plus />
      </button>
    </div>
  )
}

export { QuantityStepper }
