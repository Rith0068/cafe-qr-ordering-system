import * as React from "react"
import Link from "next/link"
import { ArrowDownRight, ArrowUpRight } from "lucide-react"

import { cn } from "@/lib/utils"

/**
 * One number for an owner's overview: what it counts (label), the number
 * (value: formatMoney for money), a line under it (hint), and how it moved
 * (trend: { label: "+12% on last week", direction: "up" }, green when up;
 * good: false when up is bad, like returns). With href the tile opens the
 * page behind the number (low stock: the products).
 */
function Stat({
  label,
  value,
  hint,
  trend,
  href,
  className,
}: {
  label: React.ReactNode
  value: React.ReactNode
  hint?: React.ReactNode
  trend?: { label: React.ReactNode; direction?: "up" | "down"; good?: boolean }
  href?: string
  className?: string
}) {
  const good = trend ? (trend.good ?? trend.direction !== "down") : true
  const body = (
    <>
      <span className="text-sm text-muted-foreground">{label}</span>
      <span className="font-display text-[1.75rem] leading-none font-bold tracking-tight text-foreground tabular-nums lg:text-[2rem]">
        {value}
      </span>
      {(hint || trend) && (
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-muted-foreground">
          {trend && (
            <span className={cn("inline-flex items-center gap-0.5 font-medium", good ? "text-success" : "text-destructive")}>
              {trend.direction === "up" && <ArrowUpRight aria-hidden className="size-4" />}
              {trend.direction === "down" && <ArrowDownRight aria-hidden className="size-4" />}
              {trend.label}
            </span>
          )}
          {hint}
        </span>
      )}
    </>
  )
  const tile = "flex min-w-0 flex-col gap-2 rounded-2xl border bg-card p-4 text-card-foreground sm:p-5"

  return href ? (
    <Link
      href={href}
      data-slot="stat"
      className={cn(tile, "transition-colors duration-150 outline-none hover:bg-muted/60 focus-visible:ring-[3px] focus-visible:ring-ring/45", className)}
    >
      {body}
    </Link>
  ) : (
    <div data-slot="stat" className={cn(tile, className)}>
      {body}
    </div>
  )
}

/** Stats side by side: 2 across on a phone, 4 from lg. */
function StatGrid({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="stat-grid" className={cn("grid grid-cols-2 gap-3 lg:grid-cols-4", className)} {...props} />
}

export { Stat, StatGrid }
