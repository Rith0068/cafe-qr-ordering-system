"use client"

import * as React from "react"
import { Check, CircleX } from "lucide-react"

import { cn } from "@/lib/utils"
import { formatDay, formatTime } from "@/lib/format"

export interface OrderStep {
  value: string
  label: React.ReactNode
  description?: React.ReactNode
}

/** placed, confirmed, ready (or on the way), done: named for pickup or delivery when the order says which. */
function defaultSteps(method?: "pickup" | "delivery"): OrderStep[] {
  return [
    { value: "placed", label: "Order placed" },
    { value: "confirmed", label: "Confirmed" },
    { value: "ready", label: method === "delivery" ? "On the way" : method === "pickup" ? "Ready to pick up" : "Ready" },
    { value: "done", label: method === "delivery" ? "Delivered" : method === "pickup" ? "Picked up" : "Done" },
  ]
}

/**
 * Where an order is, as a timeline from top to bottom: the steps it has
 * passed ticked, the one it is at marked, the rest still to come. status is
 * a step's value ("placed", "confirmed", "ready", "done") or "cancelled",
 * which shows a clear cancelled box instead. times: when each step happened
 * ({ placed: order.created_at }). note: a line under the current step, or
 * why it was cancelled.
 */
function OrderStatus({
  status,
  steps,
  method,
  times,
  note,
  className,
}: {
  status: string
  steps?: OrderStep[]
  method?: "pickup" | "delivery"
  times?: Partial<Record<string, string | number | Date | null>>
  note?: React.ReactNode
  className?: string
}) {
  const list = steps ?? defaultSteps(method)

  if (status === "cancelled") {
    return (
      <div
        data-slot="order-status"
        role="status"
        className={cn("flex items-start gap-3 rounded-2xl bg-destructive/10 p-4 text-destructive", className)}
      >
        <CircleX aria-hidden className="mt-0.5 size-5 shrink-0" />
        <div className="flex flex-col gap-0.5">
          <p className="font-semibold">Order cancelled</p>
          {note && <p className="text-sm text-foreground">{note}</p>}
        </div>
      </div>
    )
  }

  const at = Math.max(0, list.findIndex((step) => step.value === status))
  const finished = at === list.length - 1

  return (
    <ol data-slot="order-status" className={cn("flex flex-col", className)}>
      {list.map((step, i) => {
        const state = i < at || (finished && i === at) ? "done" : i === at ? "current" : "upcoming"
        const time = times?.[step.value]
        return (
          <li key={step.value} className="relative flex gap-4 pb-7 last:pb-0" aria-current={state === "current" ? "step" : undefined}>
            {i < list.length - 1 && (
              <span
                aria-hidden
                className={cn("absolute top-9 bottom-1 left-4 w-0.5 -translate-x-1/2 rounded-full", i < at ? "bg-primary" : "bg-border")}
              />
            )}
            <span
              aria-hidden
              className={cn(
                "relative flex size-8 shrink-0 items-center justify-center rounded-full [&_svg]:size-4",
                state === "done" && "bg-primary text-primary-foreground",
                state === "current" && "bg-primary/12 ring-2 ring-primary ring-inset",
                state === "upcoming" && "border-2 border-border bg-card"
              )}
            >
              {state === "done" ? <Check strokeWidth={3} /> : state === "current" ? <span className="size-2.5 animate-pulse rounded-full bg-primary" /> : null}
            </span>
            <div className="flex min-w-0 flex-1 flex-col gap-0.5 pt-1">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                <p className={cn("text-[15px]", state === "upcoming" ? "text-muted-foreground" : "font-semibold text-foreground")}>
                  <span className="sr-only">{state === "done" ? "Done: " : state === "current" ? "Now: " : "Still to come: "}</span>
                  {step.label}
                </p>
                {time && state !== "upcoming" && (
                  <p className="text-[13px] text-muted-foreground tabular-nums">
                    {formatDay(time)}, {formatTime(time)}
                  </p>
                )}
              </div>
              {step.description && <p className="text-sm text-muted-foreground">{step.description}</p>}
              {state === "current" && note && <p className="text-sm text-muted-foreground">{note}</p>}
            </div>
          </li>
        )
      })}
    </ol>
  )
}

export { OrderStatus }
