"use client"

import * as React from "react"
import Link from "next/link"
import { ImageIcon, ShoppingBag } from "lucide-react"

import { formatMoney } from "@/lib/format"
import { Button } from "@/components/ui/button"
import { EmptyState } from "@/components/ui/empty-state"
import { Skeleton } from "@/components/ui/skeleton"
import { Sheet, SheetBody, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { useCart, type CartLine } from "@/components/shop/cart"
import { QuantityStepper } from "@/components/shop/quantity-stepper"

/** A line's small picture, or a quiet placeholder of the same size. */
function LineImage({ line }: { line: CartLine }) {
  return (
    <span className="relative flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-muted text-muted-foreground [&_svg]:size-5">
      <ImageIcon aria-hidden />
      {line.image && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={line.image}
          alt=""
          loading="lazy"
          onError={(e) => {
            e.currentTarget.hidden = true
          }}
          className="absolute inset-0 size-full object-cover"
        />
      )}
    </span>
  )
}

/**
 * The cart over the page: each line with its picture, a QuantityStepper and
 * Remove, the subtotal, and the Checkout button (to /checkout). CartButton
 * opens it; it can also be opened with useCart().setSheetOpen(true).
 */
function CartSheet({
  open,
  onOpenChange,
  checkoutHref = "/checkout",
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  checkoutHref?: string
}) {
  const { lines, setQty, remove, count, subtotal, currency, ready } = useCart()
  const money = (n: number) => formatMoney(n, currency)

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent>
        <SheetHeader>
          <SheetTitle>Your cart</SheetTitle>
          <SheetDescription>{!ready ? "Loading" : count ? `${count} ${count === 1 ? "item" : "items"}` : "Nothing in it yet"}</SheetDescription>
        </SheetHeader>
        <SheetBody>
          {!ready ? (
            <div className="flex flex-col gap-3">
              <Skeleton className="h-20 rounded-2xl" />
              <Skeleton className="h-20 rounded-2xl" />
            </div>
          ) : lines.length === 0 ? (
            <EmptyState
              className="border-0 bg-transparent py-8"
              icon={<ShoppingBag />}
              title="Your cart is empty"
              description="Add something you like and it shows up here."
              action={
                <Button variant="outline" onClick={() => onOpenChange(false)}>
                  Keep browsing
                </Button>
              }
            />
          ) : (
            <ul className="-mx-1 flex flex-col divide-y">
              {lines.map((line) => (
                <li key={line.id} className="flex gap-3 px-1 py-3 first:pt-0">
                  <LineImage line={line} />
                  <div className="flex min-w-0 flex-1 flex-col gap-1">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-[15px] leading-snug font-medium text-foreground">{line.name}</p>
                        {line.note && <p className="text-[13px] text-muted-foreground">{line.note}</p>}
                        <p className="text-[13px] text-muted-foreground tabular-nums">{money(line.price)} each</p>
                      </div>
                      <p className="shrink-0 text-[15px] font-semibold text-foreground tabular-nums">{money(line.price * line.qty)}</p>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <QuantityStepper value={line.qty} onChange={(qty) => setQty(line.id, qty)} label={line.name} />
                      <Button variant="ghost" size="sm" className="text-muted-foreground" onClick={() => remove(line.id)} aria-label={`Remove ${line.name}`}>
                        Remove
                      </Button>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </SheetBody>
        {ready && lines.length > 0 && (
          <SheetFooter className="flex-col gap-3 border-t sm:flex-col">
            <div className="flex items-baseline justify-between gap-4">
              <span className="text-[15px] text-muted-foreground">Subtotal</span>
              <span className="text-lg font-semibold text-foreground tabular-nums">{money(subtotal)}</span>
            </div>
            <Button asChild size="lg" className="w-full">
              <Link href={checkoutHref} onClick={() => onOpenChange(false)}>
                Checkout · {money(subtotal)}
              </Link>
            </Button>
          </SheetFooter>
        )}
      </SheetContent>
    </Sheet>
  )
}

export { CartSheet }
