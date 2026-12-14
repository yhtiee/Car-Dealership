# Dealership website: TanStack Start app

Full-stack TypeScript app for the Everett, WA dealership: public website now, admin inventory system next.
Built from the approved **Noir · Colour** design (`../design/noir`) and the PRD (`../PRD.md`).

**Stack:** TanStack Start (React 19, SSR, server functions) · TanStack Router (file routes, typed search params) · TanStack Form · Tailwind CSS v4 · shadcn/ui (Radix) · Motion (Framer Motion) · Zod · Vitest · Biome.

## Run it

```bash
pnpm install
pnpm dev          # http://localhost:3000
pnpm build        # production build (client + server)
pnpm preview      # serve the production build
pnpm test         # unit tests (finance maths, VIN, hours, search, lead rules)
pnpm typecheck    # tsc --noEmit
pnpm check        # Biome lint + format check
```

## How it is organised

```
src/
  routes/                  File-based routes (URL = file name)
    __root.tsx             HTML shell: theme, header, footer, mobile action bar, toasts, 404
    index.tsx              Home
    inventory.tsx          /inventory  (filters validated from the URL)
    vehicle.$slug.tsx      /vehicle/:slug  (gallery, buy box, lead sheets, JSON-LD)
    financing.tsx, sell-your-car.tsx, trade-in.tsx, about.tsx, contact.tsx
    blog.index.tsx         /blog  (article list, category filter)
    blog.$slug.tsx         /blog/:slug  (Markdown article, TOC, BlogPosting + FAQPage JSON-LD)
    admin.blog.*.tsx       Admin → Blog CMS (list, Markdown editor with preview, image uploads)
    privacy-policy.tsx, terms.tsx, disclosures.tsx, accessibility.tsx
  server/                  SERVER ONLY. Never shipped to the browser
    inventory.functions.ts   createServerFn: getHomeData, getInventoryPage, getVehicle
    inventory-repository.ts  Data access interface (seed today, Postgres next)
    leads.functions.ts       createServerFn: submitLead (validates, rejects SSNs, honeypot)
  components/
    ui/                    shadcn/ui primitives (restyled to Noir)
    layout/                Header, footer, mobile bar, page header, legal template
    home/                  Hero (photo background, search) + home sections
    vehicle/               VehiclePhoto (never crops), VehicleCard, VehicleSlide, StatusBadge
    carousel/              Tesla-style carousel (scroll-snap, arrows, dots, no autoplay)
    finance/               PaymentCalculator
    leads/                 LeadForm (one form for every enquiry type)
  lib/                     Pure, tested logic: finance, vin, hours, inventory-search, leads, seo, theme, site
  data/inventory.seed.ts   42 placeholder vehicles (until the admin + database exist)
  types/vehicle.ts         Vehicle model (PRD §10.1)
  styles.css               Design tokens (dark/light, cobalt accent) mapped to shadcn tokens
```

### Rules the codebase enforces

- **Vehicle photos are never cropped.** `VehiclePhoto` uses `object-fit: contain`; carousels only take 3:2 photos.
- **Routes never touch data directly.** They call server functions, which call the repository.
  Swapping the seed for a database changes one file, not the pages.
- **Every enquiry carries its vehicle** (stock, VIN, price, URL) automatically (PRD LD-01).
- **No sensitive financial data in website forms** (PRD FS-01): SSN-like text is rejected client and server side.
- **Theme** is a cookie read on the server, so the first paint is already correct (no flash).
- **Motion** is restrained and respects `prefers-reduced-motion` (`MotionConfig reducedMotion="user"`).

## Full stack: where the server side lives

TanStack Start is one app with two halves. `createServerFn` functions run only on the server
(on page load during SSR, and as type-safe RPC calls from the browser). The pieces still to come plug into
`src/server/` without restructuring:

| Next | Where it goes |
|---|---|
| Postgres + Drizzle (inventory, leads, users, audit log) | `src/server/db/*`, then implement `InventoryRepository` against it |
| Admin dashboard (`/admin/*`) with MFA (PRD §8) | `src/routes/admin/*` + auth middleware (Better Auth: TOTP + passkeys) |
| Photo/video uploads to S3/R2 + image CDN | server functions returning signed upload URLs |
| Lead notifications (email/SMS), ADF/XML to CRMs | `src/server/notify/*`, called from `submitLead` |
| `sitemap.xml`, marketplace feeds, webhooks | TanStack Start **server routes** (`src/routes/api/*`, `sitemap[.]xml.ts`) |
| VIN decoding for the admin | `src/lib/vin.ts` (NHTSA vPIC today; paid decoder behind the same shape) |

Deploys as one Node service (Nitro adapter) to Vercel, Netlify, Railway or any Node host.

## Placeholders to replace before launch

`src/lib/site.ts` (name, phone, address, hours, licence, doc fee, social links) · logo (`Brand` in
`components/layout/site-header.tsx`) · photography (`src/lib/images.ts`) · sample reviews · legal copy (counsel).
