"use client"

import * as React from "react"
import Link from "next/link"
import { Check, ImageIcon, Plus } from "lucide-react"
import { toast } from "sonner"

import { cn } from "@/lib/utils"
import { formatMoney } from "@/lib/format"
import { Badge } from "@/components/ui/badge"
import { useCart } from "@/components/shop/cart"

export interface ShopProduct {
  id: string
  name: string
  price: number
  /** The old price, struck through, when it is on sale. */
  compareAt?: number | null
  image?: string | null
  description?: string | null
}

const RATIOS = { square: "aspect-square", portrait: "aspect-[4/5]", landscape: "aspect-[4/3]" } as const

/**
 * One thing for sale: its picture at a fixed ratio (no jumping while
 * pictures load), the name, the price (and the old one on sale), a small
 * badge ("Sample", "New"), and a + that puts it in the cart. With href the
 * whole card opens the thing's page. soldOut greys it and turns the + off.
 */
function ProductCard({
  product,
  href,
  badge,
  soldOut,
  ratio = "square",
  className,
}: {
  product: ShopProduct
  href?: string
  /** "Sample", "New", or a <Badge> of your own. */
  badge?: React.ReactNode
  soldOut?: boolean
  ratio?: keyof typeof RATIOS
  className?: string
}) {
  const { add, lines, currency, setSheetOpen } = useCart()
  const [justAdded, setJustAdded] = React.useState(false)
  const timer = React.useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  React.useEffect(() => () => clearTimeout(timer.current), [])

  const inCart = lines.find((line) => line.id === product.id)?.qty ?? 0
  const onSale = product.compareAt != null && product.compareAt > product.price
  const tag = soldOut ? "Sold out" : badge

  const addToCart = () => {
    add({ id: product.id, name: product.name, price: product.price, image: product.image ?? undefined })
    setJustAdded(true)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setJustAdded(false), 1200)
    toast.success(`${product.name} added`, { action: { label: "View cart", onClick: () => setSheetOpen(true) } })
  }

  return (
    <article
      data-slot="product-card"
      className={cn("group relative flex flex-col overflow-hidden rounded-2xl border bg-card text-card-foreground", className)}
    >
      <div className={cn("relative overflow-hidden bg-muted", RATIOS[ratio])}>
        {/* The placeholder sits under the picture: it shows while the picture loads, and if it never does. */}
        <div className="absolute inset-0 flex items-center justify-center text-muted-foreground/60 [&_svg]:size-8">
          <ImageIcon aria-hidden />
        </div>
        {product.image && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={product.image}
            alt=""
            loading="lazy"
            onError={(e) => {
              e.currentTarget.hidden = true
            }}
            className={cn(
              "absolute inset-0 size-full object-cover transition-transform duration-300 ease-standard",
              href && "group-hover:scale-[1.03]",
              soldOut && "opacity-60 grayscale"
            )}
          />
        )}
        {tag && (
          <span className="absolute top-2 left-2 flex">
            {typeof tag === "string" ? (
              <Badge className="bg-card/90 text-foreground shadow-sm backdrop-blur-sm">{tag}</Badge>
            ) : (
              tag
            )}
          </span>
        )}
      </div>

      <div className="flex flex-1 flex-col gap-1 p-3 sm:p-4">
        <h3 className="line-clamp-2 text-[15px] leading-snug font-medium text-foreground">
          {href ? (
            <Link
              href={href}
              className="outline-none after:absolute after:inset-0 after:rounded-2xl after:content-[''] focus-visible:after:ring-[3px] focus-visible:after:ring-ring/45 focus-visible:after:ring-inset"
            >
              {product.name}
            </Link>
          ) : (
            product.name
          )}
        </h3>
        {product.description && <p className="line-clamp-2 text-[13px] text-muted-foreground">{product.description}</p>}
        <div className="mt-auto flex items-end justify-between gap-2 pt-2">
          <div className="flex min-w-0 flex-wrap items-baseline gap-x-1.5">
            <span className={cn("text-base font-semibold tabular-nums", onSale ? "text-primary-ink" : "text-foreground")}>
              {formatMoney(product.price, currency)}
            </span>
            {onSale && (
              <s className="text-[13px] text-muted-foreground tabular-nums">
                <span className="sr-only">was </span>
                {formatMoney(product.compareAt!, currency)}
              </s>
            )}
          </div>
          <button
            type="button"
            onClick={addToCart}
            disabled={soldOut}
            aria-label={soldOut ? `${product.name} is sold out` : inCart ? `Add another ${product.name}, ${inCart} in the cart` : `Add ${product.name} to the cart`}
            className="relative z-10 flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-pill bg-primary/12 text-primary-ink transition-[background-color,scale] duration-150 ease-standard outline-none hover:bg-primary/20 focus-visible:ring-[3px] focus-visible:ring-ring/45 active:scale-95 disabled:cursor-not-allowed disabled:opacity-40 [&_svg]:size-5"
          >
            {justAdded ? <Check aria-hidden /> : <Plus aria-hidden />}
            {inCart > 0 && (
              <span
                aria-hidden
                className="absolute -top-1 -right-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1 text-[11px] leading-none font-bold text-primary-foreground tabular-nums ring-2 ring-card"
              >
                {inCart}
              </span>
            )}
          </button>
        </div>
      </div>
    </article>
  )
}

/** Products in a grid: 2 across on a phone, 3 from md, 4 from lg. */
function ProductGrid({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="product-grid"
      className={cn("grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4", className)}
      {...props}
    />
  )
}

/** The grid's placeholder while products load: cards in the real ones' shape. */
function ProductGridSkeleton({ count = 8, className }: { count?: number; className?: string }) {
  return (
    <ProductGrid aria-busy className={className}>
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="flex flex-col overflow-hidden rounded-2xl border bg-card">
          <div className="aspect-square animate-pulse bg-muted" />
          <div className="flex flex-col gap-2 p-3 sm:p-4">
            <div className="h-3.5 w-3/4 animate-pulse rounded-md bg-muted" />
            <div className="mt-2 flex items-center justify-between">
              <div className="h-4 w-12 animate-pulse rounded-md bg-muted" />
              <div className="size-11 animate-pulse rounded-full bg-muted" />
            </div>
          </div>
        </div>
      ))}
    </ProductGrid>
  )
}

export { ProductCard, ProductGrid, ProductGridSkeleton }
