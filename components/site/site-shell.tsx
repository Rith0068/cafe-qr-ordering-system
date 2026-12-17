"use client"

import * as React from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { ChevronRight, Mail, MapPin, Menu, Phone, Send } from "lucide-react"

import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Sheet, SheetBody, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet"

export interface SiteLink {
  href: string
  label: string
}

function useIsCurrent() {
  const pathname = usePathname() ?? "/"
  return (href: string) =>
    href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`)
}

/**
 * A business's website (a shop, a café, a clinic, a hotel, a school, a
 * salon), in app/layout.tsx in place of AppShell: a sticky header with the
 * logo or name, the 3 to 5 links in a row from md (a menu button and a sheet
 * on a phone) and the actions on the right (CartButton, an account link,
 * ThemeToggle); then the page, then `footer` (a SiteFooter). The page's
 * parts are full width: put them in SiteSection. The owner's pages live
 * under app/admin (DESIGN.md, Which frame).
 */
function SiteShell({
  brand,
  logo,
  links,
  actions,
  footer,
  children,
}: {
  brand: React.ReactNode
  /** A small mark before the name: <img src="/logo.png" alt="" className="size-9 rounded-lg" />. */
  logo?: React.ReactNode
  links: SiteLink[]
  actions?: React.ReactNode
  footer?: React.ReactNode
  children: React.ReactNode
}) {
  const [menuOpen, setMenuOpen] = React.useState(false)
  const isCurrent = useIsCurrent()

  return (
    <div data-slot="site-shell" className="flex min-h-dvh flex-col">
      <header data-slot="site-header" className="sticky top-0 z-30 box-content bg-nav pt-[var(--safe-top)] text-nav-foreground">
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center gap-2 pr-2 pl-4 sm:pr-4 sm:pl-6 md:gap-6">
          <Link
            href="/"
            className="flex min-w-0 flex-1 items-center gap-2.5 rounded-xl outline-none focus-visible:ring-[3px] focus-visible:ring-ring/45 md:flex-none"
          >
            {logo}
            <span className="truncate font-display text-xl font-bold tracking-tight">{brand}</span>
          </Link>
          <nav aria-label="Main" className="hidden min-w-0 flex-1 items-center gap-1 md:flex">
            {links.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                aria-current={isCurrent(link.href) ? "page" : undefined}
                className={cn(
                  "flex h-11 shrink-0 items-center rounded-pill px-4 text-[15px] font-medium text-nav-muted transition-colors duration-150 outline-none hover:bg-nav-foreground/8 hover:text-nav-foreground focus-visible:ring-[3px] focus-visible:ring-ring/45",
                  isCurrent(link.href) && "bg-nav-active text-nav-active-foreground hover:bg-nav-active hover:text-nav-active-foreground"
                )}
              >
                {link.label}
              </Link>
            ))}
          </nav>
          {/* The icon buttons take the bar's text color (a dark or colored bar in some looks). */}
          <div className="flex shrink-0 items-center gap-0.5 [&_:is([data-theme-toggle],[data-slot=cart-button],[data-variant=ghost])]:text-inherit [&_:is([data-theme-toggle],[data-slot=cart-button],[data-variant=ghost]):hover]:bg-nav-foreground/10 [&_:is([data-theme-toggle],[data-slot=cart-button],[data-variant=ghost]):hover]:text-inherit">
            {actions}
            {links.length > 0 && (
              <Button
                variant="ghost"
                size="icon"
                className="md:hidden"
                aria-label="Menu"
                aria-expanded={menuOpen}
                onClick={() => setMenuOpen(true)}
              >
                <Menu />
              </Button>
            )}
          </div>
        </div>
      </header>

      <main data-slot="site-main" className="flex flex-1 flex-col">
        {children}
      </main>

      {footer}

      <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
        <SheetContent>
          <SheetHeader>
            <SheetTitle>{brand}</SheetTitle>
          </SheetHeader>
          <SheetBody className="pb-6">
            <nav aria-label="Menu">
              <ul className="flex flex-col gap-1">
                {links.map((link) => (
                  <li key={link.href}>
                    <Link
                      href={link.href}
                      onClick={() => setMenuOpen(false)}
                      aria-current={isCurrent(link.href) ? "page" : undefined}
                      className={cn(
                        "flex h-14 items-center justify-between gap-3 rounded-xl px-4 text-[17px] font-medium text-foreground transition-colors duration-150 outline-none hover:bg-muted focus-visible:ring-[3px] focus-visible:ring-ring/45",
                        isCurrent(link.href) && "bg-primary/12 text-primary-ink hover:bg-primary/12"
                      )}
                    >
                      {link.label}
                      <ChevronRight aria-hidden className="size-5 text-muted-foreground" />
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          </SheetBody>
        </SheetContent>
      </Sheet>
    </div>
  )
}

/**
 * A part of a site's page, centred at 1152px with the page's side room: a
 * heading (h2, or h1 for the page's first), a line under it, a link beside
 * it, then its content. `band` sets it on the card color, edge to edge.
 */
function SiteSection({
  id,
  title,
  description,
  action,
  heading = "h2",
  band,
  className,
  children,
}: {
  id?: string
  title?: React.ReactNode
  description?: React.ReactNode
  action?: React.ReactNode
  heading?: "h1" | "h2"
  band?: boolean
  className?: string
  children?: React.ReactNode
}) {
  const Heading = heading
  return (
    <section id={id} data-slot="site-section" className={cn("scroll-mt-20", band && "bg-card", className)}>
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-5 px-4 py-8 sm:px-6 lg:gap-6 lg:py-14">
        {(title || action) && (
          <div className="flex items-end justify-between gap-4">
            <div className="flex min-w-0 flex-col gap-1">
              {title && (
                <Heading className={heading === "h1" ? "text-title" : "text-[1.5rem] leading-tight lg:text-[1.875rem]"}>{title}</Heading>
              )}
              {description && <p className="text-[15px] text-muted-foreground">{description}</p>}
            </div>
            {action && <div className="flex shrink-0 items-center gap-2">{action}</div>}
          </div>
        )}
        {children}
      </div>
    </section>
  )
}

export interface SiteContact {
  /** As people dial it: "012 345 678" or "+855 12 345 678". */
  phone?: string
  /** A username ("@mycafe"), or a t.me link. */
  telegram?: string
  email?: string
  address?: string
  /** A Google Maps link to the place; without it the address opens a map search. */
  mapUrl?: string
}

export interface SiteHours {
  days: string
  time: string
}

function contactItems(contact: SiteContact | undefined) {
  if (!contact) return []
  const items: Array<{ key: string; icon: React.ReactNode; label: string; detail: string; href: string; external?: boolean }> = []
  if (contact.phone) {
    const digits = contact.phone.replace(/[^\d+]/g, "")
    items.push({ key: "phone", icon: <Phone />, label: contact.phone, detail: "Call", href: `tel:${digits}` })
  }
  if (contact.telegram) {
    const handle = contact.telegram.trim()
    const href = /^https?:\/\//i.test(handle) ? handle : `https://t.me/${handle.replace(/^@/, "")}`
    const shown = /^https?:\/\//i.test(handle) ? `@${handle.replace(/^https?:\/\/(www\.)?t\.me\//i, "").replace(/\/.*$/, "")}` : `@${handle.replace(/^@/, "")}`
    items.push({ key: "telegram", icon: <Send />, label: shown, detail: "Message on Telegram", href, external: true })
  }
  if (contact.email) {
    items.push({ key: "email", icon: <Mail />, label: contact.email, detail: "Email", href: `mailto:${contact.email}` })
  }
  if (contact.address || contact.mapUrl) {
    const href = contact.mapUrl || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(contact.address ?? "")}`
    items.push({ key: "address", icon: <MapPin />, label: contact.address || "Find us on the map", detail: "Open in Maps", href, external: true })
  }
  return items
}

/**
 * The foot of a business's site: the name and a line about it, each way to
 * reach them as a link a phone can tap (a call, Telegram, email, the map),
 * the opening hours, and a small line at the bottom (`note`: photo credits).
 */
function SiteFooter({
  brand,
  tagline,
  contact,
  hours,
  links,
  note,
}: {
  brand: React.ReactNode
  tagline?: React.ReactNode
  contact?: SiteContact
  hours?: SiteHours[]
  links?: SiteLink[]
  /** The bottom line, after the copyright: photo credits, a licence number. */
  note?: React.ReactNode
}) {
  const items = contactItems(contact)
  const contactId = React.useId()
  const hoursId = React.useId()

  return (
    <footer data-slot="site-footer" className="bg-nav pb-[var(--safe-bottom)] text-nav-foreground">
      <div className="mx-auto grid w-full max-w-6xl gap-10 px-4 py-12 sm:px-6 md:grid-cols-2 lg:grid-cols-[1.3fr_1fr_1fr] lg:py-16">
        <div className="flex flex-col gap-3">
          <p className="font-display text-2xl font-bold tracking-tight">{brand}</p>
          {tagline && <p className="max-w-xs text-[15px] text-nav-muted">{tagline}</p>}
          {links && links.length > 0 && (
            <nav aria-label="Footer" className="-ml-3">
              <ul className="flex flex-wrap gap-x-1">
                {links.map((link) => (
                  <li key={link.href}>
                    <Link
                      href={link.href}
                      className="inline-flex h-11 items-center rounded-pill px-3 text-[15px] text-nav-muted transition-colors outline-none hover:bg-nav-foreground/8 hover:text-nav-foreground focus-visible:ring-[3px] focus-visible:ring-ring/45"
                    >
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          )}
        </div>

        {items.length > 0 && (
          <section aria-labelledby={contactId} className="flex flex-col gap-2">
            <h2 id={contactId} className="text-sm font-semibold">Contact</h2>
            <ul className="-mx-2 flex flex-col">
              {items.map((item) => (
                <li key={item.key}>
                  <a
                    href={item.href}
                    {...(item.external && { target: "_blank", rel: "noopener noreferrer" })}
                    className="flex min-h-14 items-center gap-3 rounded-xl px-2 py-1.5 transition-colors outline-none hover:bg-nav-foreground/8 focus-visible:ring-[3px] focus-visible:ring-ring/45"
                  >
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-nav-active/15 [&_svg]:size-[18px]">
                      {item.icon}
                    </span>
                    <span className="flex min-w-0 flex-col">
                      <span className="text-[15px] font-medium break-words">{item.label}</span>
                      <span className="text-[13px] text-nav-muted">{item.detail}</span>
                    </span>
                  </a>
                </li>
              ))}
            </ul>
          </section>
        )}

        {hours && hours.length > 0 && (
          <section aria-labelledby={hoursId} className="flex flex-col gap-3">
            <h2 id={hoursId} className="text-sm font-semibold">Opening hours</h2>
            <dl className="flex flex-col gap-2 text-[15px]">
              {hours.map((row) => (
                <div key={row.days} className="flex items-baseline justify-between gap-6">
                  <dt className="text-nav-muted">{row.days}</dt>
                  <dd className="text-right font-medium tabular-nums">{row.time}</dd>
                </div>
              ))}
            </dl>
          </section>
        )}
      </div>
      <div className="border-t border-nav-foreground/12">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-1 px-4 py-5 text-[13px] text-nav-muted sm:flex-row sm:items-center sm:justify-between sm:gap-6 sm:px-6">
          <p suppressHydrationWarning>
            © {new Date().getFullYear()} {brand}
          </p>
          {note && <p>{note}</p>}
        </div>
      </div>
    </footer>
  )
}

export { SiteShell, SiteSection, SiteFooter }
