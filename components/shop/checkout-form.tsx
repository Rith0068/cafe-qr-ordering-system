"use client"

import * as React from "react"
import Link from "next/link"
import { Loader2, ShoppingBag } from "lucide-react"

import { cn } from "@/lib/utils"
import { formatMoney } from "@/lib/format"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import { ChoiceChips } from "@/components/ui/choice-chips"
import { EmptyState } from "@/components/ui/empty-state"
import { Field } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import { Textarea } from "@/components/ui/textarea"
import { useCart } from "@/components/shop/cart"

export type CheckoutMethod = "pickup" | "delivery"

/** What CheckoutForm hands to onSubmit: plain values, so requireSignIn can keep it while they sign in. */
export type CheckoutDetails = {
  name: string
  phone: string
  method: CheckoutMethod
  /** Empty for pickup. */
  address: string
  note: string
  lines: Array<{ id: string; name: string; price: number; qty: number; note?: string }>
  subtotal: number
  deliveryFee: number
  total: number
}

const SAVED = "checkout-contact"
const METHOD_LABEL: Record<CheckoutMethod, string> = { pickup: "Pickup", delivery: "Delivery" }

/**
 * The checkout page's form: name and phone, Pickup or Delivery, the address
 * (for delivery only), a note, the order from the cart, and one button that
 * says the total. It checks what was typed and remembers the name, phone and
 * address in this browser for next time; onSubmit gets CheckoutDetails. The
 * page signs in, sends it to its own API and empties the cart (DESIGN.md,
 * Shop parts).
 */
function CheckoutForm({
  onSubmit,
  busy,
  deliveryFee = 0,
  methods = ["pickup", "delivery"],
  defaults,
  browseHref = "/",
  className,
}: {
  onSubmit: (details: CheckoutDetails) => unknown
  busy?: boolean
  /** Added to the total for delivery (0: free). */
  deliveryFee?: number
  /** Which of the two the place offers. */
  methods?: CheckoutMethod[]
  /** Filled in when the fields are empty: the signed-in person's name. */
  defaults?: { name?: string; phone?: string; address?: string }
  /** Where the empty cart's button goes. */
  browseHref?: string
  className?: string
}) {
  const { lines, subtotal, currency, ready } = useCart()
  const [name, setName] = React.useState("")
  const [phone, setPhone] = React.useState("")
  const [method, setMethod] = React.useState<CheckoutMethod>(methods[0] ?? "pickup")
  const [address, setAddress] = React.useState("")
  const [note, setNote] = React.useState("")
  const [errors, setErrors] = React.useState<Partial<Record<"name" | "phone" | "address", string>>>({})
  const money = (n: number) => formatMoney(n, currency)

  // What they typed last time (this browser), else the page's defaults; never over what they type now.
  React.useEffect(() => {
    let saved: { name?: string; phone?: string; address?: string } = {}
    try {
      saved = JSON.parse(window.localStorage.getItem(SAVED) ?? "{}") ?? {}
    } catch {}
    /* eslint-disable react-hooks/set-state-in-effect */
    setName((v) => v || saved.name || defaults?.name || "")
    setPhone((v) => v || saved.phone || defaults?.phone || "")
    setAddress((v) => v || saved.address || defaults?.address || "")
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [defaults?.name, defaults?.phone, defaults?.address])

  const fee = method === "delivery" ? deliveryFee : 0
  const total = Math.round((subtotal + fee) * 100) / 100

  const submit = (event: React.FormEvent) => {
    event.preventDefault()
    if (busy) return
    const found: typeof errors = {}
    if (!name.trim()) found.name = "Enter the name for the order"
    if (phone.replace(/\D/g, "").length < 8) found.phone = "Enter a phone number we can call"
    if (method === "delivery" && address.trim().length < 6) found.address = "Enter where to bring it: street, house number, area"
    setErrors(found)
    const first = (["name", "phone", "address"] as const).find((key) => found[key])
    if (first) {
      document.getElementById(`checkout-${first}`)?.focus()
      return
    }
    try {
      window.localStorage.setItem(SAVED, JSON.stringify({ name: name.trim(), phone: phone.trim(), address: address.trim() }))
    } catch {}
    void onSubmit({
      name: name.trim(),
      phone: phone.trim(),
      method,
      address: method === "delivery" ? address.trim() : "",
      note: note.trim(),
      lines: lines.map(({ id, name, price, qty, note }) => ({ id, name, price, qty, ...(note ? { note } : {}) })),
      subtotal,
      deliveryFee: fee,
      total,
    })
  }

  if (!ready) {
    return (
      <div className={cn("grid gap-6 lg:grid-cols-[minmax(0,36rem)_22rem] lg:justify-between lg:gap-8", className)} aria-busy>
        <div className="flex flex-col gap-5">
          <Skeleton className="h-20 rounded-2xl" />
          <Skeleton className="h-20 rounded-2xl" />
          <Skeleton className="h-20 rounded-2xl" />
        </div>
        <Skeleton className="h-64 rounded-2xl" />
      </div>
    )
  }

  if (lines.length === 0) {
    return (
      <EmptyState
        className={className}
        icon={<ShoppingBag />}
        title="Your cart is empty"
        description="Add something first, then come back here to order it."
        action={
          <Button asChild>
            <Link href={browseHref}>Browse</Link>
          </Button>
        }
      />
    )
  }

  const clear = (key: keyof typeof errors) => errors[key] && setErrors((e) => ({ ...e, [key]: undefined }))

  return (
    <form
      noValidate
      onSubmit={submit}
      data-slot="checkout-form"
      className={cn("grid gap-8 lg:grid-cols-[minmax(0,36rem)_22rem] lg:items-start lg:justify-between", className)}
    >
      <div className="flex flex-col gap-8">
        <section className="flex flex-col gap-5">
          <h2 className="text-heading">Your details</h2>
          <Field label="Name" error={errors.name}>
            <Input
              id="checkout-name"
              value={name}
              onChange={(e) => {
                setName(e.target.value)
                clear("name")
              }}
              autoComplete="name"
              enterKeyHint="next"
            />
          </Field>
          <Field label="Phone" hint="We call or text you about the order" error={errors.phone}>
            <Input
              id="checkout-phone"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              placeholder="012 345 678"
              value={phone}
              onChange={(e) => {
                setPhone(e.target.value)
                clear("phone")
              }}
            />
          </Field>
        </section>

        <section className="flex flex-col gap-5">
          <h2 className="text-heading">{methods.length > 1 ? "Pickup or delivery" : METHOD_LABEL[methods[0] ?? "pickup"]}</h2>
          {methods.length > 1 && (
            <ChoiceChips
              aria-label="Pickup or delivery"
              layout="grid"
              className="grid-cols-2"
              value={method}
              onChange={(v) => setMethod(v as CheckoutMethod)}
              options={methods.map((m) => ({
                value: m,
                label: METHOD_LABEL[m],
                hint: m === "pickup" ? "Free" : deliveryFee > 0 ? `+${money(deliveryFee)}` : "Free",
              }))}
            />
          )}
          {method === "delivery" && (
            <Field label="Address" hint="Street, house number, area, a landmark" error={errors.address}>
              <Textarea
                id="checkout-address"
                rows={3}
                autoComplete="street-address"
                value={address}
                onChange={(e) => {
                  setAddress(e.target.value)
                  clear("address")
                }}
              />
            </Field>
          )}
          <Field label="Note" optional hint="Anything we should know: less sugar, call when outside">
            <Textarea id="checkout-note" rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
          </Field>
        </section>
      </div>

      <Card className="gap-3 lg:sticky lg:top-24">
        <CardHeader>
          <CardTitle>Your order</CardTitle>
        </CardHeader>
        <CardContent>
          <ul className="flex flex-col gap-2.5">
            {lines.map((line) => (
              <li key={line.id} className="flex items-start justify-between gap-3 text-[15px]">
                <span className="min-w-0">
                  <span className="text-muted-foreground tabular-nums">{line.qty} ×</span> {line.name}
                  {line.note && <span className="block text-[13px] text-muted-foreground">{line.note}</span>}
                </span>
                <span className="shrink-0 tabular-nums">{money(line.price * line.qty)}</span>
              </li>
            ))}
          </ul>
          <dl className="mt-4 flex flex-col gap-1.5 border-t pt-3 text-[15px]">
            <div className="flex justify-between gap-3">
              <dt className="text-muted-foreground">Subtotal</dt>
              <dd className="tabular-nums">{money(subtotal)}</dd>
            </div>
            {method === "delivery" && (
              <div className="flex justify-between gap-3">
                <dt className="text-muted-foreground">Delivery</dt>
                <dd className="tabular-nums">{fee > 0 ? money(fee) : "Free"}</dd>
              </div>
            )}
            <div className="mt-1 flex justify-between gap-3 text-lg font-semibold">
              <dt>Total</dt>
              <dd className="tabular-nums">{money(total)}</dd>
            </div>
          </dl>
        </CardContent>
        <CardFooter>
          <Button type="submit" size="lg" className="w-full" disabled={busy} aria-busy={busy || undefined}>
            {busy ? (
              <>
                <Loader2 aria-hidden className="animate-spin" />
                Placing order…
              </>
            ) : (
              `Place order · ${money(total)}`
            )}
          </Button>
        </CardFooter>
      </Card>
    </form>
  )
}

export { CheckoutForm }
