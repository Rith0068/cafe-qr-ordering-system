"use client"

import * as React from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"

import { cn } from "@/lib/utils"

export interface AdminNavItem {
  href: string
  label: string
  /** A lucide-react icon element: <Package />. */
  icon?: React.ReactNode
}

/**
 * The owner's pages of a site (Overview, Products, Orders, Settings) as a
 * row of pills under the site's header, in app/admin/layout.tsx. It scrolls
 * sideways on a phone and keeps the current page in view. The first item
 * (usually /admin) is current only on its own page.
 */
function AdminTabs({ nav, className }: { nav: AdminNavItem[]; className?: string }) {
  const pathname = usePathname() ?? "/"
  const root = nav[0]?.href
  const isCurrent = (href: string) =>
    href === root ? pathname === href : pathname === href || pathname.startsWith(`${href}/`)
  const current = React.useRef<HTMLAnchorElement>(null)

  // Sideways only: the page itself never moves.
  React.useEffect(() => {
    const tab = current.current
    const strip = tab?.parentElement
    if (!tab || !strip) return
    const left = tab.offsetLeft - strip.offsetLeft
    if (left < strip.scrollLeft || left + tab.offsetWidth > strip.scrollLeft + strip.clientWidth) {
      strip.scrollLeft = left - (strip.clientWidth - tab.offsetWidth) / 2
    }
  }, [pathname])

  return (
    <nav
      aria-label="Owner"
      data-slot="admin-tabs"
      className={cn(
        "-mx-4 flex gap-1.5 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:px-0 [&::-webkit-scrollbar]:hidden",
        className
      )}
    >
      {nav.map((item) => {
        const on = isCurrent(item.href)
        return (
          <Link
            key={item.href}
            ref={on ? current : undefined}
            href={item.href}
            aria-current={on ? "page" : undefined}
            className={cn(
              "flex h-11 shrink-0 items-center gap-2 rounded-pill px-4 text-[15px] font-medium whitespace-nowrap text-muted-foreground transition-colors duration-150 outline-none hover:bg-foreground/8 hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/45 focus-visible:ring-inset [&_svg]:size-[18px] [&_svg]:shrink-0",
              on ? "bg-primary text-primary-foreground hover:bg-primary hover:text-primary-foreground" : "bg-muted"
            )}
          >
            {item.icon}
            {item.label}
          </Link>
        )
      })}
    </nav>
  )
}

export { AdminTabs }
