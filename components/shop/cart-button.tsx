"use client"

import * as React from "react"
import { ShoppingBag } from "lucide-react"

import { cn } from "@/lib/utils"
import { buttonVariants } from "@/components/ui/button"
import { useCart } from "@/components/shop/cart"
import { CartSheet } from "@/components/shop/cart-sheet"

/**
 * The cart in the site's header: a bag with how many things are in it, and
 * the CartSheet it opens. One on the page, in SiteShell's actions.
 */
function CartButton({ checkoutHref, className }: { checkoutHref?: string; className?: string }) {
  const { count, ready, sheetOpen, setSheetOpen } = useCart()
  const shown = ready ? count : 0

  return (
    <>
      <button
        type="button"
        data-slot="cart-button"
        onClick={() => setSheetOpen(true)}
        aria-label={shown ? `Cart, ${shown} ${shown === 1 ? "item" : "items"}` : "Cart"}
        className={cn(buttonVariants({ variant: "ghost", size: "icon" }), "relative", className)}
      >
        <ShoppingBag aria-hidden className="size-[22px]" />
        {shown > 0 && (
          <span
            aria-hidden
            className="absolute top-0.5 right-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1 text-[11px] leading-none font-bold text-primary-foreground tabular-nums ring-2 ring-nav"
          >
            {shown > 99 ? "99+" : shown}
          </span>
        )}
      </button>
      <CartSheet open={sheetOpen} onOpenChange={setSheetOpen} checkoutHref={checkoutHref} />
    </>
  )
}

export { CartButton }
