# Cafe QR Ordering System

Notes on this app for whoever changes it next (Ask AI on KOOMPI Cloud, Claude, ChatGPT, Gemini, or a person): what is being done now, what it is, what it is built to, its look, what was decided, and what is still a placeholder. Short and true; never passwords or keys.

## In progress
Nothing in progress.

## Recent work
- Admin live orders can be moved by hand: drag a card into a column or onto the Completed/Reject dock, or click a card then a column / "Move here". On touch screens the card's top area drags too, and dragging near a screen edge auto-scrolls the board/page. Finished orders stay finished; `PATCH /api/admin/orders/[id]` accepts any move for an active order.
- Added category types (Drinks, Food, Desserts, Snacks, Other) to admin category management and the category APIs. Types are saved in the database; existing sample categories are classified automatically and custom categories default to Other.
- Improved responsive behavior across customer and admin pages for phones, tablets and desktop with shared overflow protection, flexible admin layouts, horizontally scrollable tables, adaptive modals and small-screen spacing. Code check and desktop/dark/phone preview passed; deployed as the latest version.

## What it is
Premium specialty cafe QR code ordering system with a public customer side (no login) and a password-protected admin side. Stores menu, tables, orders in a database.

## Built to
A shop or online store: a website, with the parts of an ordering, POS or sales app:
- Hero: what it sells and to whom, with Shop now and a contact action
- Products: a grid of 8 to 16 with photo, name, price and stock state, with categories and a search or filter
- A product page or panel: photos, description, sizes or options, price, Order (to Telegram or a form) or add to cart
- How to buy: delivery areas and fees across Cambodia, KHQR/ABA or cash on delivery, delivery time
- Anyone can browse the products and prices without signing in; an account (Sign in with KOOMPI ID) is asked for only to check out, see their orders or review
- Returns and exchanges, in plain words
- Why buy here, in facts from the brief (original goods, warranty, years in business); reviews only as they give them
- Footer: shop address and hours if it has one, phone, Telegram, Facebook, TikTok
- Products or menu items with prices, categories and photos
- An order: lines with quantity, discount, tax and a total in dollars and riel
- Statuses: new, paid, preparing, done, cancelled
- Payment: KHQR/ABA, cash, card; a receipt to print or share
- Today's sales and the best-sellers
- Search and filter past orders
- The visitor's one action: Order (to Telegram or the cart) on every product, and Shop now as the header's button. On phones a call bar keeps it at the bottom of the screen, with Call and Map beside it (design_app's components have one): only the numbers and links they gave, never made up.
- The last section, before the footer: How to order and pay in one line, with the order button.

## Look
Warm and crafted: A neighborhood place: cream paper, a warm serif, earthy accents, handwritten notes, a real menu. An app: The top bar and the tab bar (a side bar too, in a tool used at a desk) are a deep ink panel with light text; the current tab is filled with the accent. The welcome page is two halves: one painted with the feature fill (the name or one word huge, or a picture), the other with the headline, a line, the sign-in button and three facts, opening in light mode.
- Its screens: Cream screens, rounded cards with soft shadows, the warm serif for screen titles. The earthy accent for the main button and small details; prices and times easy to find.
- Color by its role, by name (never a hex value): --d-accent fills the main button and marks the current tab; --d-spot fills the one feature block at the top of the first screen; --d-ok, --d-warn and --d-bad are statuses; --d-accent-ink is colored text and links.
- Type: Gloock for headings (var(--d-font-display)), Figtree for text (var(--d-font-body)).
- Pictures: warm natural-light food and interior photography, rustic textures, wood and ceramics, overhead and 45-degree shots.
- Never: cold grays, neon colors, tech-style icons, stock smiling people, a hero, marketing sections or a footer on signed-in screens, a component kit's default look: a grey side bar, white cards with thin borders, one sign-in card centered on an empty page.
- Its parts are design.css's d- classes, and its rules are at the top of that file. design_app again makes another look: only when the person asks for a new one. Screens are built from the components in components/ui, in the frame DESIGN.md says fits.

## Decisions
- Website branding (name, logo, favicon and five theme colors) is stored in the existing app_settings table and served publicly by /api/public/settings; the admin can edit it at /admin/settings.
- The existing first cafe admin is migrated to the protected super_admin role. Extra Gmail/password accounts are created as admin accounts; account creation and deletion are restricted to super_admin.
- Customer ordering remains login-free; all admin accounts use the existing cafe email/password login, not KOOMPI Cloud authentication.

## Still placeholders
- None yet.
