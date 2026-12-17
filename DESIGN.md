# Design guide

How this app's screens are built: read it before building or changing one. Build from the components in `components/ui/` (the to-do screens use them), never hand-made lookalikes.

## Which frame

| The app | Its frame, in `app/layout.tsx` |
| --- | --- |
| Used on phones: a tracker, a wallet, customer bookings, social, learning | `AppShell` (`layout="tabs"`, the default) |
| A desk tool with several sections: stock, a CRM, a school office, staff tools | `<AppShell layout="sidebar">` |
| A business's site that sells or takes bookings: a shop, café, clinic, hotel, salon | `SiteShell` in place of AppShell (Shop parts); the owner's pages under `app/admin/`, their routes behind `requireAdmin` (Owner and admins) |
| One flow: an RSVP, a form, a calculator | No shell, no menu: a centred `<main className="mx-auto max-w-lg px-4 py-10">`. Never AppShell with `nav={[]}`: KOOMPI Cloud's check flags it |

## The frame

- `<AppShell brand nav actions layout>`: `brand` is the app's name; `nav` its 2 to 5 main places, `{ href, label, icon: <CalendarDays /> }`, each a route (`app/bookings/page.tsx`). A tab bar on phones; from 1024px the places are pills in the top bar (`tabs`) or a side bar (`sidebar`).
- A page returns `<Screen title description action width>`; its title is the page's only h1. The bar has the app's name, the screen its title: never the same words twice in view.
- `width`: `list` (default, 672px), `form` (512px: a form never stretches across a wide screen), `wide` (tables).
- `<Section title action>` groups a screen's parts, 24px apart. Titles in sentence case ("Coming up"), never capitals with letter-spacing.

## Components (`@/components/ui/…`)

| Need | Use |
| --- | --- |
| Rows of things | `List` of `ListRow title description leading icon trailing href onClick` (onClick only in a `'use client'` file) |
| A summary, a total | `Card`, `CardHeader`, `CardTitle`, `CardContent`, `CardFooter` |
| A form, details, a confirmation | `Sheet` > `SheetContent` > `SheetHeader` (`SheetTitle`), `SheetBody`, `SheetFooter` |
| A labelled field | `Field label hint error optional` around one `Input`, `Textarea`, `Select`, `ChoiceChips`, `DayChips` |
| One of a few choices | `ChoiceChips options value onChange layout="wrap" \| "grid" \| "scroll"` |
| A day, a time | `DayChips value onChange isDisabled`; `ChoiceChips layout="grid"` of `timeSlots('09:00', '18:00', 30)` |
| Views of a screen | `Segmented` (Upcoming / Past) |
| Status, person, nothing yet, loading | `Badge variant`, `Avatar name src`, `EmptyState icon title description action`, `ListSkeleton` |
| An owner's numbers (orders today, revenue, low stock) | `StatGrid` of `Stat label value hint trend={{ label: '+12%', direction: 'up' }} href` |
| Actions | `Button variant="default" \| "tinted" \| "secondary" \| "outline" \| "ghost" \| "destructive" \| "link" size="sm" \| "lg" \| "icon"` |
| After a change | `toast.success('Booking sent')` (from `sonner`) |
| Dates, times, money | `formatDay`, `formatTime`, `formatMoney` from `@/lib/format` (Phnom Penh time, `$` and `៛`) |

```tsx
<Screen title="Bookings" description="3 today" action={<Button onClick={add}><Plus />New booking</Button>}>
  {loading ? <ListSkeleton /> : bookings.length ? (
    <List>{bookings.map((b) => (
      <ListRow key={b.id} leading={<Avatar name={b.name} />} title={b.name} description={`${b.service} · ${formatTime(b.at)}`}
        trailing={<Badge variant="success">Confirmed</Badge>} onClick={() => setOpen(b)} />
    ))}</List>
  ) : <EmptyState icon={<CalendarDays />} title="No bookings yet" description="New bookings show up here." action={<Button onClick={add}>New booking</Button>} />}
</Screen>

<SheetBody>
  <Field label="Day"><DayChips value={day} onChange={setDay} isDisabled={(d) => new Date(d).getUTCDay() === 0} /></Field>
  <Field label="Time" hint="Phnom Penh time"><ChoiceChips layout="grid" value={time} onChange={setTime}
    options={timeSlots('09:00', '17:30').map((t) => ({ value: t, label: t, disabled: taken.has(t) }))} /></Field>
  <Field label="Phone" error={errors.phone}><Input type="tel" inputMode="tel" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} /></Field>
</SheetBody>
<SheetFooter><Button size="lg" className="w-full sm:w-auto" disabled={sending}>{sending ? 'Booking…' : `Book for ${time}`}</Button></SheetFooter>
```

## Look

- Colors only through the tokens in `app/globals.css`: `bg-background`, `bg-card`, `bg-muted`, `text-foreground`, `text-muted-foreground`, `bg-primary` + `text-primary-foreground` (the main button, the selection), `text-primary-ink` (colored text, links), `bg-primary/12` (a tint), `text-success`, `text-warning`, `text-destructive`. Never hex colors, `text-black`, `bg-white` or `gray-*`: they break dark mode and the look design_app gives the app.
- Color does work on every screen, never a white page of grey cards with one colored button: the page is tinted, the side bar and top bar are colored (`bg-nav`), the current tab is a filled pill, buttons are pills.
- One feature block at the top of each tab's first screen: what matters now as one big number or line, in the feature fill. `<div className="d-spot"><div className="d-spot-value">3</div><p>to-dos left · 2 done</p></div>` (`components/todo/todo-app.tsx`). One a screen. `d-soft` is the quiet tint for a second highlight.
- Someone signed out sees the welcome page, not a card in the shell: `components/welcome.tsx` (`d-public` hides the side bar and the bars; the app's name huge in the feature fill, what it does for them, one sign-in button, three true facts). Change its words for the app; other public pages (a shared link, a profile) are `d-public` too.
- Text on a fill is its `-foreground` token; muted text never lighter than `text-muted-foreground`.
- Type: `text-title` (a screen, big and bold), `text-heading` (a section), 15 to 16px text, `text-sm` details, `text-xs` badges; `d-spot-value` for the one big number.
- Space groups: a title close to its detail, sections apart. Fewer boxes: no card in a card.
- One filled button per view; a row is itself the target (no button on every row).
- lucide-react icons, one size per place. A row's icon only when it differs from row to row; never emoji or text symbols as icons, no sparkles for AI.

## Phones first

- Build at 390px wide first: nothing scrolls sideways or hides under the tab bar.
- Everything tappable is 44px or more; inputs have 16px text (no zoom); the right keyboard (`type="tel"`, `inputMode="numeric"`, `autoComplete`).
- The main action under the thumb: the Screen's `action` on a wide screen, a full-width button under the list on a phone (`components/todo/todo-app.tsx`).
- Khmer: `lang="km"` on it, for its taller lines.

## States

Every list: loading (`ListSkeleton`), empty (`EmptyState` with the button that fills it), errors that say what to do, a toast after each change. A busy button says so ("Booking…"). Deleting asks once more (`components/todo/todo-item.tsx`).

## Shop parts

A site (`components/site/site-shell.tsx`, `components/shop/`): `<CartProvider><SiteShell brand logo links={[3 to 5]} actions={<><CartButton /><ThemeToggle /></>} footer={<SiteFooter brand tagline contact={{ phone, telegram, address, mapUrl }} hours={[{ days: 'Mon to Sat', time: '7:00 to 18:00' }]} note="Photos: …" />}>` in `app/layout.tsx`. A page is `SiteSection`s (`title`, the first with `heading="h1"`, `band` for a colored stripe). Products show to anyone (their GET route needs no session); signing in comes with the order.

```tsx
<ProductGrid>{products.map((p) => <ProductCard key={p.id} product={p} href={`/menu/${p.id}`} badge={p.is_sample ? 'Sample' : undefined} soldOut={p.stock === 0} />)}</ProductGrid>

// app/checkout/page.tsx: useCart() is { lines, add, setQty, remove, clear, count, subtotal, ready }
const place = async (order: CheckoutDetails) => {
  if (!requireSignIn('order', order)) return;
  setBusy(true);
  const res = await fetch('/api/orders', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${getToken()}` }, body: JSON.stringify(order) }).catch(() => null);
  setBusy(false);
  if (!res?.ok) return toast.error('Could not send the order. Try again.');
  clear();
  router.push(`/orders/${(await res.json()).order.id}`);
};
useResumeAfterSignIn<CheckoutDetails>('order', place);
return <SiteSection heading="h1" title="Checkout"><CheckoutForm onSubmit={place} busy={busy} deliveryFee={fee} /></SiteSection>;
```

`/api/orders` prices each line from the products table, never the browser's, and saves the order and its lines in one batch. The order's page: `<OrderStatus status={order.status} method={order.method} times={{ placed: order.created_at }} />` (placed, confirmed, ready, done, or cancelled).

## Owner and admins

The owner's pages of a site: `app/admin/layout.tsx` is `<div className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 py-6 sm:px-6 lg:py-10"><AdminOnly><AdminTabs nav={[{ href: '/admin', label: 'Overview', icon: <BarChart3 /> }, { href: '/admin/orders', label: 'Orders', icon: <Receipt /> }, …]} />{children}</AdminOnly></div>`, and each page a `<Screen title width="wide">` (the overview: a `StatGrid`). AdminOnly shows a sign-in to someone signed out and "This page is for the owner" to anyone else.

`lib/admin.ts`, on the server only: every route that changes the business (products, an order's status, settings) starts with `const admin = await requireAdmin(request); if (admin instanceof NextResponse) return admin;` (401 signed out, 403 not an admin). The admins: the person whose KOOMPI ID is `KOOMPI_OWNER_ID`; with none set, the first person who signs in and opens an owner page (`GET /api/me` claims it once); anyone an admin adds (`/api/admins`: GET, POST `{ userId }`, DELETE `?userId=`, never the owner or the last admin); and in a KOOMPI Cloud preview, its tester. In the browser `useAdmin()` (`{ isAdmin, ready }`) and `<AdminOnly>` only choose what to show: never check who is an admin in the browser alone.

## Samples

A new app shows real-looking samples, so no screen starts empty: rows in the database with `is_sample INTEGER DEFAULT 0` set to 1, a small neutral `<Badge>Sample</Badge>` on each (a row's `trailing`, a ProductCard's `badge`). The things' GET route adds them before reading, once ever, so ones the owner deletes stay deleted: `await seedOnce('products', [{ sql: 'INSERT INTO products (id, name, price, is_sample) VALUES (?, ?, ?, 1)', args: [...] }, …])` (`lib/seed.ts`; for a person's own things, the key names them: `'habits:' + uid`). The app's settings (hours, a delivery fee): `getSetting`, `getSettings`, `setSetting` (behind requireAdmin).

## Signing in

A button whose action needs an account (Pay, Book, Order, Comment, Save, Add) works for someone signed out too: it starts Sign in with KOOMPI ID itself and finishes the action after, with what they chose. Never "please sign in" text, a disabled button, or a sign-in screen in its place.

```tsx
import { requireSignIn, useResumeAfterSignIn } from '@/lib/require-sign-in';

const book = async (slot: string) => {
  if (!requireSignIn('book', { slot })) return; // signing in; useResumeAfterSignIn books it once they are back
  await api.book(slot);
  toast.success('Booked');
};
useResumeAfterSignIn<{ slot: string }>('book', ({ slot }) => book(slot));
```

A person's things keep `userId(user)` (`lib/auth-server.ts`) in a column named `user_id`, or ending in `_user_id` (`buyer_user_id`): that is how their things follow them when their Telegram and KOOMPI ID sign-ins become one account (`lib/users.ts`). Never `koompi_id`, the email or the Telegram id there, and never require an email: someone from Telegram has none.

- `requireSignIn` first in the click handler, before any `await`. The payload is plain values, plus `File`s at its top level (a photo).
- A form that signs in first stays open with what was typed, in case they cancel (`components/todo/add-todo-form.tsx`). `useResumeAfterSignIn`'s third argument waits until the page has loaded what the action changes (`components/todo/todo-app.tsx`, `support-card.tsx`).
- A page that is all the person's own (their to-dos, their bookings, their account) shows the welcome page with its one "Sign in with KOOMPI ID" button (`components/welcome.tsx`).

## Home screen and Telegram

The app installs to a phone's home screen and opens as a Telegram Mini App (a bot's app, `t.me/<bot>`) as it is. Keep what does it:

- `app/brand.ts`: the name and colors of the icons and the install manifest. Rename the app there too. `app/manifest.ts`, `app/icon.svg`, `app/apple-icon.tsx` and `app/app-icon/` draw from it; design_app rewrites them with each design.
- No service worker and no offline cache (next-pwa, Serwist, `sw.js`): each page is always the last deploy's, and the app installs without one.
- In Telegram, `components/telegram.tsx` fits the app: Telegram's bars in its colors, Telegram's back button on inner pages, links to other sites in Telegram's browser. Outside Telegram it loads nothing. On a screen that needs it: `isTelegram()`, and `telegramApp()` for Telegram's own parts (`HapticFeedback`, the user's first name in `initDataUnsafe.user`; who they are for real comes from signing in).
- Signing in inside Telegram: once a bot opens the app (KOOMPI Cloud's add_telegram sets `TELEGRAM_BOT_ID`), it signs people in by itself when it opens, with no KOOMPI ID page: this app's server checks what Telegram signed for its bot (`app/api/auth/telegram`) and asks nobody else. `login` and `requireSignIn` do the same in Telegram. Keep the Sign in button for anyone it can't sign in (the app opened from a bot not linked to it).
- One person, one account (`lib/users.ts`): someone from Telegram has a row of their own, with no email or KOOMPI ID yet. When they sign in with KOOMPI ID and KOOMPI ID says that Telegram account is theirs, the two become one and their things move with them. People are matched only by a sign-in that proves it, never by name or email.
- Fixed bars and sheets keep clear of the notch and Telegram's buttons with `var(--safe-top)` and `var(--safe-bottom)`, never `env(safe-area-inset-*)` alone.
- Telegram on the web shows the app in a frame: `next.config.js` lets Telegram and KOOMPI Cloud frame it (`frame-ancestors`). Keep both when changing headers.
- Selling inside Telegram: digital goods and services (a subscription, premium features, in-app content) are paid in Telegram Stars (XTR), as Telegram's rules for Mini Apps require. Physical goods and services in person (a coffee, a delivery, a booking) can use ABA and KHQR (`lib/payments.ts`).

## Never

- Nav spread down the side bar (`justify-between`), or the screen's title beside the app's name in a bar.
- Two light/dark icons at once, or theme code of your own: the `<head>` script and `ThemeToggle` do it, with no hydration warning.
- A form or a list across a whole wide screen.
- Black text on a saturated button; a gradient or glow anywhere but the feature fill (`d-spot`, the welcome page).
- A grey side bar, white cards with a thin border and one colored button: the plain look of a component kit.
- Raw `<input type="date">` or `type="time"` when the choices are known.
- A hand-made header, footer, cart or checkout on a site: SiteShell, SiteFooter and the shop parts. A check of who is the owner in the browser only (Owner and admins).
- Capitals with letter-spacing as labels; three identical cards in a row; lorem ipsum.
- Building your own origin from `request.url` for payment or sign-in return addresses: use `appOrigin()` (`lib/payments.ts`).
- "Sign in to …" text, or a disabled button, where the action could sign in itself (Signing in).
- A service worker or an offline cache: people would see an old version after a deploy (Home screen and Telegram).

## Changing the look

KOOMPI Cloud's design_app adds `design.css`: its colors, fonts and corners reach every component through the same variables. By hand, change `--hue` in `app/globals.css` (one number, 0 to 360: every color is a tone of it), or a token (`--primary`, `--radius`) in both `:root` and `.dark`, keeping its contrast.

- Add to `app/globals.css`, never replace it: its `@import`s, the tokens in `:root` and `.dark`, and `@theme inline` are where every component's classes come from. Your own styles go after them, or in a stylesheet of your own imported with `./` (`@import './shop.css';`: without `./` Tailwind looks for a package).
- Import only packages in `package.json` (add one with install_packages first). Never `shadcn/tailwind.css`: this app has no `shadcn` package, and `globals.css` already has what its components need.

---

Some rules are adapted from the Stageshow skill in [benjitaylor/skills](https://github.com/benjitaylor/skills) (MIT License, Copyright (c) 2026 Benji Taylor).
