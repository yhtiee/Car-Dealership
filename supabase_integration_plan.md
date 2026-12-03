# Auto Royal — Server-Side Integration Plan
## Supabase Backend (Postgres, Storage, Auth/2FA) + NHTSA vPIC VIN API

> **Live Supabase Project Verified via CLI (`supabase` v3.5.0):**
> - **Project:** `Auto Royal` (`ref: zihtjlahqjtyiapzikle`, region `eu-west-1`)
> - **Database:** PostgreSQL `17.12` (`ACTIVE_HEALTHY`)
> - **Detected `.env.local` keys:** `DATABASE_URL`, `AUTH_SECRET`, `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_BUCKET`, `RESEND_API_KEY`

---

## 1. Architecture Overview

The app already uses **TanStack Start** (`createServerFn`) with clean repository seams (`src/server/inventory-repository.ts` and `src/lib/admin/`). This integration swaps the client-side `localStorage` / `IndexedDB` simulation for a production server-side stack without reworking the approved Admin UI:

```mermaid
flowchart LR
  UI["Admin & Homepage UI (React 19)"] -->|createServerFn RPC / SSR| SF["TanStack Start Server Functions (src/server/*)"]
  SF -->|Drizzle ORM + postgres.js| PG["Supabase Postgres 17 (DATABASE_URL)"]
  SF -->|Authorized Server Call| EF["Supabase Edge Function (media-storage)"]
  EF -->|Built-in Service Role| ST["Supabase Storage (SUPABASE_BUCKET)"]
  SF -->|Email 2FA & Alerts| RS["Resend API (RESEND_API_KEY)"]
  SF -->|DecodeVinValuesExtended| NHTSA["NHTSA vPIC API (Free US Gov)"]
  UI -->|Direct PUT via Signed URL| ST
```

### Key Architectural Choices
1. **ORM & Migrations:** **Drizzle ORM** (`drizzle-orm` + `postgres` driver) paired with versioned SQL migrations in `supabase/migrations/` pushed directly to the live Supabase project via `pnpm dlx supabase db push`.
2. **Authentication & Real Email 2FA:** Custom server-side auth backed by Postgres (`admin_users`, `admin_sessions`, `admin_otp_challenges`) + `AUTH_SECRET` (HTTP-only `SameSite=Lax` signed session cookies) + **Resend (`RESEND_API_KEY`)** sending from `Auto Royal <support@autoroyal.com>` for 6-digit Email 2FA codes and step-up verification.
   - **Default state:** Email 2FA starts **disabled** (`two_factor_enabled = false`) for immediate login; the owner can enable it anytime in `/admin/settings` (verified by a test email code).
3. **Zero-Secret-Key Media Pipeline via Supabase Edge Function:** We deploy a dedicated Supabase Edge Function (`supabase/functions/media-storage/index.ts`) that uses Supabase's built-in server runtime credentials (`SUPABASE_SERVICE_ROLE_KEY` injected automatically inside Supabase) so **no Supabase secret key is ever placed in `web/.env.local`**. Our TanStack Start server authenticates the admin session first, then calls the Edge Function with an HMAC/shared secret (`ADMIN_MEDIA_SECRET` synced via `supabase secrets set` from `AUTH_SECRET`) to issue signed upload URLs and delete orphaned media.
4. **Live Storefront Sync (Multi-Device):** Updating `src/server/inventory-repository.ts` to read from Supabase Postgres means every admin change (new vehicle, uploaded cover photo, price edit, Sold removal, Featured order) immediately goes live on `/` for **all visitors across all devices**.

---

## 2. Database Schema (Supabase Postgres 17)

We will link the repository (`supabase link --project-ref zihtjlahqjtyiapzikle`) and apply a clean initial SQL migration creating 7 tables with proper constraints, indexes, and Row-Level Security (RLS) policies:

### 2.1 Tables

| Table | Purpose | Key Columns |
|---|---|---|
| **`vehicles`** | Core active, sold, draft, and archived inventory | `id` (serial PK), `stock` (unique), `vin` (indexed, partial unique when non-empty), `slug` (unique), `year`, `make`, `model`, `trim`, `title`, `full_title`, `price`, `previous_price`, `call_for_price`, `show_payment_estimate`, `mileage`, `body`, `category`, `drivetrain`, `transmission`, `gearbox`, `fuel`, `engine`, `economy`, `exterior_color`, `interior_color`, `title_status`, `status`, `featured_order`, `published`, `archived`, `description`, `highlights` (jsonb), `disclosures` (jsonb), `custom_disclosure`, `features` (jsonb), `classic_vin_override`, `decoded_fields` (jsonb), `decoder_raw` (jsonb), `acquisition_cost`, `acquisition_source`, `internal_notes`, `listed_at`, `sold_at`, `sold_price`, `created_at`, `updated_at` |
| **`vehicle_media`** | Ordered photos & walkaround videos (1-to-many → `vehicles`) | `id` (uuid PK), `vehicle_id` (FK cascade), `kind` (`photo` \| `video`), `storage_path` (nullable), `url`, `external_video_url`, `name`, `mime_type`, `size_bytes`, `width`, `height`, `sort_order`, `is_cover`, `created_at` |
| **`vehicle_price_history`** | Immutable price change trail (1-to-many → `vehicles`) | `id` (uuid PK), `vehicle_id` (FK cascade), `previous_price`, `new_price`, `changed_by`, `note`, `created_at` |
| **`admin_users`** | Owner account (and future staff roles) | `id` (uuid PK), `name`, `email` (unique), `role` (`Owner`), `password_hash` (`scrypt`), `two_factor_enabled`, `two_factor_email`, `backup_code_hashes` (jsonb), `session_timeout_minutes`, `failed_attempts`, `locked_until`, `last_login_at`, `created_at`, `updated_at` |
| **`admin_sessions`** | Server-side revocable sessions | `id` (uuid PK), `user_id` (FK cascade), `token_hash` (unique SHA-256), `trusted_device`, `user_agent`, `ip_address`, `last_activity_at`, `expires_at`, `created_at` |
| **`admin_otp_challenges`** | Short-lived Email 2FA & step-up challenges | `id` (uuid PK), `user_id` (FK cascade), `email`, `purpose` (`login` \| `step_up`), `code_hash` (SHA-256), `attempts`, `expires_at`, `consumed_at`, `created_at` |
| **`audit_logs`** | Security & inventory change audit trail | `id` (uuid PK), `actor_email`, `action`, `vehicle_id` (nullable), `vehicle_title`, `summary`, `metadata` (jsonb), `created_at` |
| **`backup_records`** | Export, backup, and restore history | `id` (uuid PK), `type` (`csv_export` \| `json_backup` \| `json_restore`), `scope`, `record_count`, `actor_email`, `filename`, `created_at` |
| **`vehicle_events`** | Real VDP views & inquiries feeding Analytics | `id` (bigserial PK), `vehicle_id` (FK cascade), `event_type` (`view` \| `inquiry`), `created_at` (indexed) |

### 2.2 Security & RLS Policies
- Enable **Row-Level Security (RLS)** on every table in `public`.
- Public/anon PostgREST access: completely denied on all admin tables (`admin_users`, `admin_sessions`, `admin_otp_challenges`, `audit_logs`, `backup_records`). Even `vehicles` private fields (`acquisition_cost`, `acquisition_source`, `internal_notes`) are never exposed by public server functions—all app reads/writes go strictly through server-side Drizzle queries (`DATABASE_URL`), never direct browser Supabase DB calls.
- Indexes on `vehicles(status, published, archived)`, `vehicles(featured_order)`, `vehicles(vin)`, `vehicle_media(vehicle_id, sort_order)`, `vehicle_events(vehicle_id, created_at)`, and `audit_logs(created_at DESC)`.

### 2.3 Initial Data Seeding (`pnpm db:seed`)
- Idempotent seed script (`web/src/server/db/seed.ts`):
  1. Creates the initial Owner account in `admin_users`:
     - **Email:** `admin@autoroyal.com`
     - **Password:** `autoroyaladmin2026` (hashed with `scrypt`)
     - **2FA:** Disabled by default (`two_factor_enabled: false`), ready to enable in `/admin/settings`.
  2. Seeds the **42 starter vehicles** from `inventory.seed.ts` (including ordered media rows & initial price history) if `vehicles` is empty, so pagination, analytics, and homepage featured ordering work immediately.

---

## 3. Authentication, Real Email 2FA & Session Security

Implemented in `web/src/server/auth/` + `web/src/server/admin-auth.functions.ts`:

1. **Password Hashing:** Node built-in `crypto.scryptSync` with 16-byte random salt + `crypto.timingSafeEqual` (zero native build issues on Windows or serverless deployment).
2. **Login Flow (`/admin/login`):**
   - `adminLoginStep1Fn`: Validates email + password against `admin_users`, enforces Postgres-backed lockout (5 failed attempts → temporary backoff).
   - **Default (`two_factor_enabled === false`):** Creates `admin_sessions` row, sets `HttpOnly`, `SameSite=Lax`, `Secure` (in prod) cookie signed with `AUTH_SECRET`, logs `login` event, and signs straight into `/admin/inventory`.
   - **When 2FA is enabled (`two_factor_enabled === true`):** Generates a cryptographic 6-digit OTP (`crypto.randomInt(100000, 1000000)`), stores its SHA-256 hash in `admin_otp_challenges` (5-minute expiry, max 5 attempts), emails the code via **Resend (`support@autoroyal.com`)**, and returns `{ challengeId, maskedEmail }`.
   - `adminVerifyOtpFn`: Verifies either the 6-digit code OR a single-use hashed recovery backup code (marking a used backup code consumed), creates the `admin_sessions` cookie, and records the login in `audit_logs`.
3. **Step-Up Email 2FA (Server-Enforced When Enabled):**
   - Enabling Email 2FA in `/admin/settings` always verifies a live 6-digit code delivered to the owner's email first before activating.
   - When `two_factor_enabled === true`, sensitive actions (`createFullBackupFn`, `deleteVehiclePermanentlyFn`, disabling 2FA, regenerating backup codes) require a server-verified step-up OTP token. When `two_factor_enabled === false`, those actions remain accessible with standard confirmation dialogs (with a reminder banner to enable 2FA in Settings).
4. **Auth Middleware Helper (`requireAdminSession`):**
   - Every admin server function validates the HTTP-only cookie against `admin_sessions`, verifies inactivity timeout (`session_timeout_minutes` or 30-day `trusted_device`), slides `last_activity_at`, and throws `401 Unauthorized` if expired or revoked.
5. **Owner Settings Server Functions (`/admin/settings`):**
   - `getOwnerProfileFn`, `updateOwnerProfileFn`, `changeOwnerPasswordFn`, `setTwoFactorFn` (step-up verified), `regenerateBackupCodesFn` (step-up verified, returns plaintext codes **once** to display/copy while storing only SHA-256 hashes in Postgres).

---

## 4. Supabase Edge Function & Storage Media Pipeline

Implemented via a deployed **Supabase Edge Function** (`supabase/functions/media-storage/index.ts`) called from `web/src/server/storage.ts` + `web/src/server/admin-media.functions.ts`—keeping `SUPABASE_SECRET_KEY` completely out of `web/.env.local`:

- **Edge Function Deployment & Security:**
  - Deployed via `pnpm dlx supabase functions deploy media-storage --no-verify-jwt`.
  - Uses Supabase's auto-injected `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` inside the Edge Function runtime.
  - Protected by a shared secret `ADMIN_MEDIA_SECRET` (set on Supabase via `supabase secrets set` using a derived key from `AUTH_SECRET`) verified with constant-time comparison on every request. Only our authenticated TanStack Start server can invoke it.
- **Supported Edge Function Actions:**
  1. `ensure-bucket`: Ensures `SUPABASE_BUCKET` exists with public CDN read access and allowed image/video MIME limits.
  2. `create-signed-upload`: Validates path prefix (`vehicles/...`) and file size/type (images ≤ 15 MB, videos ≤ 250 MB), returns `{ signedUrl, token, path, publicUrl }`.
  3. `delete-objects`: Removes deleted photo/video objects (or all media for a permanently deleted vehicle) from `SUPABASE_BUCKET`.
- **Upload Flow (Phone & Desktop):**
  1. Browser calls `createMediaUploadUrlFn` (TanStack Start server function verifies the admin HTTP-only session cookie first, then requests a signed upload URL from `media-storage`).
  2. Browser uploads directly to Supabase Storage via `XHR` (`upload.onprogress` drives real upload progress bars) and persists ordered media metadata in `vehicle_media`.
  3. Drag-and-drop / arrow reordering persists `sort_order` and `is_cover` in Postgres; deleting removes both the DB row and the Storage object.

---

## 5. NHTSA vPIC API Integration (Server-Side VIN Decoding)

Implemented in `web/src/server/vin.functions.ts` + `web/src/lib/admin/nhtsa-mapper.ts`:

1. **Server Function (`decodeVinFn`):**
   - Admin-authenticated `createServerFn({ method: "POST" })` accepting `{ vin: string }`.
   - Normalizes and validates 17-char format (`isVinFormat`) and computes ISO 3779 check-digit validity (warning without blocking if non-North-American/override).
   - Calls NHTSA's free **Extended** endpoint server-side with an 8-second timeout:
     `https://vpic.nhtsa.dot.gov/api/vehicles/DecodeVinValuesExtended/{vin}?format=json`
   - Also optionally checks NHTSA's free **Recalls API** (`https://api.nhtsa.gov/recalls/recallsByVehicle?make=...&model=...&modelYear=...`) in parallel (non-blocking, 4s timeout) to surface an admin-only `"Open NHTSA Safety Recalls (N)"` notice on the VIN step (PRD IMS-08).
2. **Smart Normalization Mapper (`nhtsa-mapper.ts`):**
   - Cleanly normalizes NHTSA's raw response into Auto Royal's exact schema:
     - **Make casing:** `"TOYOTA"` → `"Toyota"`, `"BMW"` → `"BMW"`, `"MERCEDES-BENZ"` → `"Mercedes-Benz"`, `"GMC"` → `"GMC"`, `"LAND ROVER"` → `"Land Rover"`.
     - **BodyClass → `BodyStyle`:** Maps NHTSA classes (`Sport Utility Vehicle (SUV)/Multi-Purpose Vehicle (MPV)` → `SUV`, `Pickup` → `Pickup`, `Sedan/Saloon` → `Sedan`, `Coupe` → `Coupe`, `Convertible/Cabriolet` → `Convertible`, `Hatchback/Liftback/Notchback` → `Hatchback`, `Wagon` → `Wagon`).
     - **Smart Category Suggestion:** Infers default `category` (`truck`, `suv`, `luxury`, `premium`, `economy`, `classic` for pre-1990) while remaining 100% editable.
     - **DriveType → `Drivetrain`:** Maps `AWD/All-Wheel Drive` → `AWD`, `4WD/4-Wheel Drive/4x4` → `4WD`, `RWD/Rear-Wheel Drive` → `RWD`, `FWD/Front-Wheel Drive` → `FWD`.
     - **Fuel & Electrification → `FuelType`:** Detects `Electric` (BEV), `Hybrid` (HEV/PHEV), `Diesel`, or `Gasoline`.
     - **Transmission & Gearbox:** Combines `TransmissionSpeeds` + `TransmissionStyle` (e.g., `"10-speed automatic"`, `"6-speed manual"`) and sets `gearbox`.
     - **Engine summary:** Combines `DisplacementL`, `EngineCylinders`, `EngineConfiguration`, `Turbo`, and `EngineHP` (e.g., `"3.5L turbo V6 (400 hp)"`).
   - Preserves `decoderRaw` JSONB on the vehicle record for future reference.
   - Surfaces NHTSA's `ErrorCode` / `ErrorText` clearly if a VIN is unrecognized, letting the owner seamlessly continue with manual entry.
3. **Real Sample VINs for Scanner/Quick Test:**
   - Replace fake demo VINs in `SAMPLE_SCAN_VINS` with real valid 17-character VIN prefixes/samples (e.g., real Ford F-150, Toyota RAV4, Tesla Model Y, Honda Civic, BMW, Porsche VINs) so tapping a test barcode in the scanner calls the **live NHTSA vPIC API** and populates real manufacturer specs!

---

## 6. Admin & Storefront Server Functions Plan

### 6.1 Planned Server File Structure (`web/src/server/`)
```
web/
├── drizzle.config.ts                     # Drizzle Kit config pointing to DATABASE_URL
├── supabase/
│   ├── config.toml                       # Linked Supabase project config
│   ├── functions/
│   │   └── media-storage/
│   │       └── index.ts                  # Deployed Edge Function (signed uploads + delete, uses built-in service role)
│   └── migrations/
│       └── 0001_init_ims.sql             # Full Postgres schema + indexes + RLS
└── src/
    ├── lib/admin/
    │   ├── nhtsa-mapper.ts               # Pure, unit-tested NHTSA vPIC → Auto Royal mapper
    │   └── store.tsx                     # Swapped from localStorage → TanStack Start serverFn calls + optimistic UX
    └── server/
        ├── env.ts                        # Zod-validated server env loader (fails fast with clear errors)
        ├── db/
        │   ├── index.ts                  # postgres.js + Drizzle singleton (serverless/pool safe)
        │   ├── schema.ts                 # Drizzle table definitions matching 0001_init_ims.sql
        │   └── seed.ts                   # Idempotent seed (admin@autoroyal.com + 42 starter vehicles)
        ├── auth/
        │   ├── crypto.ts                 # scrypt password hashing, SHA-256 token/OTP hashing, timing-safe compare
        │   ├── email.ts                  # Resend email sender (support@autoroyal.com) for 2FA OTPs
        │   └── session.ts                # HTTP-only signed cookie helpers + requireAdminSession()
        ├── storage.ts                    # Calls deployed `media-storage` Edge Function (zero service key in .env.local)
        ├── inventory-repository.ts       # Updated to PostgresRepository (live DB for Homepage & public pages!)
        ├── admin-auth.functions.ts       # Login, Email 2FA verify, Step-up 2FA, Logout, Profile/Password/2FA settings
        ├── admin-inventory.functions.ts  # Full CRUD, quick price, status/sold, featured reorder, archive/restore, permanent delete
        ├── admin-media.functions.ts      # Signed upload URLs & storage cleanup via Edge Function
        ├── admin-analytics.functions.ts  # Live SQL/Drizzle aggregations + VDP view recording
        ├── admin-backup.functions.ts     # Server CSV/JSON export, full backup, backup restore, audit/backup logs
        └── vin.functions.ts              # Live NHTSA vPIC Extended decoder + open safety recalls lookup
```

### 6.2 Storefront Integration (`/`)
- `web/src/server/inventory-repository.ts` switches to `postgresInventoryRepository` (with graceful fallback to `seedRepository` only if `DATABASE_URL` is absent in unit tests).
- `web/src/routes/index.tsx` removes the temporary `localStorage` sync effect and reads live Supabase inventory directly from `getHomeData()` on every SSR / navigation load!
- `VehiclePhoto` and `VehicleSlide` render both legacy Unsplash `PhotoKey` URLs (for seeded items) and real Supabase Storage public URLs seamlessly.

---

## 7. Phased Implementation & Verification Plan

### Phase 1 — Supabase Project Link, Schema, Edge Function & Seed
- Install dependencies: `drizzle-orm`, `postgres`, `resend` (and `drizzle-kit`, `tsx` devDeps — no client-side secret key needed!).
- Link Supabase CLI to `zihtjlahqjtyiapzikle`, initialize `supabase/`, write `0001_init_ims.sql` + `src/server/db/schema.ts`, push migration via `pnpm dlx supabase db push`.
- Create & deploy `supabase/functions/media-storage/index.ts`, set `ADMIN_MEDIA_SECRET` via `supabase secrets set`, and ensure `SUPABASE_BUCKET` is ready.
- Run `pnpm db:seed` to create `admin@autoroyal.com` (`autoroyaladmin2026`, 2FA disabled by default) and seed the 42 starter vehicles.

### Phase 2 — Real Server-Side Auth, Resend Email 2FA & Owner Settings
- Implement `crypto.ts`, `email.ts` (Resend), `session.ts`, and `admin-auth.functions.ts`.
- Wire `/admin/login`, `routes/admin.tsx` (SSR `beforeLoad` session check!), `StepUpMfaDialog`, and `/admin/settings` to real server functions.

### Phase 3 — NHTSA vPIC API Server Integration
- Implement `nhtsa-mapper.ts` + unit tests (`nhtsa-mapper.test.ts`).
- Implement `vin.functions.ts` (`DecodeVinValuesExtended` + optional NHTSA Recalls) and wire `VinStep` + `VinScannerDialog` to real live decoding with clean error handling & open-recall notice.

### Phase 4 — Supabase Storage Uploads & Inventory Server CRUD
- Implement `storage.ts` + `admin-media.functions.ts` and update `MediaStep` to upload directly to Supabase Storage with real progress tracking and delete cleanup.
- Implement `admin-inventory.functions.ts`, `admin-analytics.functions.ts`, and `admin-backup.functions.ts`.
- Switch `AdminInventoryProvider` (`store.tsx`) from `localStorage`/`IndexedDB` to live server functions (removing client-side demo storage).

### Phase 5 — Live Homepage Postgres Repository
- Implement `postgresInventoryRepository` in `src/server/inventory-repository.ts` and remove client-side `localStorage` sync from `routes/index.tsx` so `/` renders live Supabase data on SSR and client navigation.

### Phase 6 — End-to-End Verification
- **Unit Tests (`pnpm test`):** NHTSA mapper tests (real NHTSA payload fixtures for SUV, Truck, Sedan, EV, Hybrid, Manual, invalid VIN), password/OTP crypto tests, CSV/backup tests, existing storefront tests.
- **Live Integration Checks:**
  - Verify tables & RLS in Supabase via CLI / SQL check.
  - Test live NHTSA vPIC decode call against real VINs.
  - Test real login + Resend Email 2FA + Owner Settings update + Upload photo to Supabase Storage + Publish vehicle + Confirm vehicle appears live on `/` via SSR!
- **Static & Build Checks:** `pnpm biome check src`, `pnpm typecheck`, `pnpm build` — zero errors.

---

## 8. Confirmed Configuration Summary

All decisions are locked in and ready for execution:
- **Storage Security:** Deployed Supabase Edge Function (`media-storage`) using Supabase's built-in service role—**zero `SUPABASE_SECRET_KEY` in `web/.env.local`**.
- **Initial Owner Seed:** `admin@autoroyal.com` / `autoroyaladmin2026` with **Email 2FA disabled by default** (can be enabled in `/admin/settings` anytime).
- **Resend Email Sender:** `Auto Royal <support@autoroyal.com>`.
- **Starter Inventory:** Seed all **42 vehicles** from `inventory.seed.ts` into Supabase Postgres.
