# Campus Find

**Tagline:** *"Lost something? Let AI help you find it."*

Campus Find is a production-quality, AI-powered Lost & Found platform built for educational campuses, public spaces, and large events. It solves **The Lost & Found Detective** problem by connecting lost-item reports with found-item submissions through Google Gemini multimodal image intelligence, explainable weighted matching, privacy-first ownership verification, and a coordinated multi-agent workflow.

---

## 1. Project Overview

Lost and found desks at universities and large venues typically rely on disconnected spreadsheets, bulletin boards, or manual messaging. Campus Find unifies lost and found reporting into a secure, audited, multi-agent workflow where AI assists with attribute extraction and match scoring while human reviewers verify ownership before recovery.

## 2. Problem Statement

Educational institutions, public spaces, and large events frequently experience cases of lost and misplaced belongings—such as identification cards, electronic devices, wallets, books, and personal accessories. Maintaining lost and found logs separately makes matching slow and error-prone, while publicly posting full details risks fraudulent claims or privacy leaks.

## 3. Solution

Campus Find introduces:
- **Structured Multi-Step Reporting** for both lost and found belongings, separating public traits from private ownership verification notes.
- **Google Gemini Image Intelligence** to extract normalized visual traits (category, item type, colours, materials, visible features) without running OCR on sensitive ID numbers or QR codes.
- **Explainable 5-Factor Matching** that computes and stores individual factor breakdowns and natural-language explanations.
- **Privacy-First Ownership Verification** where claimants answer category-tailored verification questions reviewed by the finder or an authorized campus administrator.
- **Real Multi-Agent Execution Timeline** recording every backend step (`IntakeAgent` -> `ImageAnalysisAgent` -> `MatchingAgent` -> `VerificationAgent` -> `NotificationAgent` -> `RecoveryAgent`).

## 4. Key Features

- Secure cookie-based Supabase authentication (sign up, sign in, forgot/reset password, profile management, RBAC `USER` / `ADMIN`).
- Multi-step Lost & Found reporting wizards with private image uploads (JPG/PNG/WEBP, max 5 MB) and upload progress tracking.
- Private `item-images` Supabase Storage bucket served strictly through short-lived (10-minute) signed URLs.
- Explainable weighted match cards with confidence tiers (`Strong Potential Match`, `Possible Match`, `Low Confidence`) and explicit AI disclaimer.
- In-app Notification Center with unread badge, dropdown, full notifications view, and optional Resend email delivery.
- Admin Console for managing reports, reviewing claims, coordinating campus pickup zones, viewing users, and inspecting audit logs.
- Clearly labelled fallback mode when `GEMINI_API_KEY` is absent so reports are never lost.

## 5. Screenshots

> Replace the placeholders below with real screenshots after deploying or running locally.

- `[Placeholder: Landing Page & Live Campus Statistics]`
- `[Placeholder: Multi-Step Report Wizard & Private Image Upload]`
- `[Placeholder: Explainable AI Match Breakdown & Agent Timeline]`
- `[Placeholder: Ownership Verification & Admin Recovery Console]`

## 6. Technology Stack

- **Frontend:** Next.js 15 (App Router), React 19, TypeScript (strict), Tailwind CSS v4, Lucide Icons
- **Backend:** Next.js Route Handlers (Node.js runtime), Zod validation, custom sliding-window rate limiting
- **Database, Auth & Storage:** Supabase PostgreSQL, Supabase Auth (`@supabase/ssr`), Supabase Storage (`item-images` private bucket), Row Level Security (RLS)
- **AI:** Google Gemini API (`@google/genai`, `gemini-2.5-flash` default) with structured JSON schema output
- **Testing:** Vitest
- **Deployment:** Google Cloud Run (primary competition target, `asia-south1`) and Vercel

## 7. Architecture Overview

```
Browser (Next.js App Router + Tailwind + Theme Toggle)
   |
   +--> Middleware (Supabase SSR cookie refresh & RBAC route guard)
   |
   +--> Server Route Handlers (/api/reports, /api/uploads/sign, /api/claims, /api/recovery, /api/admin)
           |
           +--> Orchestrator (src/lib/agents/orchestrator.ts)
                   |-- IntakeAgent (Zod validation, DB isolation, image fetch)
                   |-- Gemini Analyzer (Structured JSON + Zod validation + fallback)
                   |-- MatchingAgent (5-factor weighted scoring + weight renormalization)
                   |-- VerificationAgent (Category questions, human-only approval)
                   |-- NotificationAgent (In-app DB alerts + optional Resend email)
                   |-- RecoveryAgent (Pickup scheduling & return closure)
```

## 8. Multi-Agent Workflow

Every backend lifecycle step writes an auditable record to `public.agent_events`:
1. **IntakeAgent (`INTAKE`)**: Validates inputs, saves public fields to `item_reports`, and isolates private proof in `report_private_details`.
2. **ImageAnalysisAgent (`IMAGE_ANALYSIS`)**: Calls Gemini (`gemini-2.5-flash`) with strict non-OCR privacy instructions and Zod validation (or falls back transparently to metadata extraction).
3. **MatchingAgent (`MATCHING`)**: Queries open opposite-type reports, computes weighted scores, upserts candidate matches (`>= 50%`), and explains why each pair matched.
4. **VerificationAgent (`VERIFICATION`)**: Generates category-tailored verification questions, stores claimant answers, and enforces human review (`finder` or `ADMIN`).
5. **NotificationAgent (`NOTIFICATION`)**: Creates database notifications for matches, claims, reviews, and pickups without leaking private notes.
6. **RecoveryAgent (`RECOVERY`)**: Schedules public campus pickup instructions and closes both reports upon confirmed return.

## 9. Matching Algorithm Explanation

Weights:
- **Visual Characteristics:** `25%` (Gemini-extracted primary/secondary colour groups, item type, material, visible features)
- **Description Similarity:** `25%` (normalized token Jaccard/overlap similarity + brand comparison)
- **Location Proximity:** `20%` (same campus zone = 100%, adjacent campus zone = 65%, Other = 40%, distant = 20%)
- **Category Similarity:** `15%` (exact = 100%, related category e.g. Laptop/Electronics = 60%, unrelated = 0%)
- **Time Proximity:** `15%` (time interval between lost and found reports, with penalty if found significantly before lost)

When a factor is unavailable (e.g., no image or colour provided), available weights are **renormalized** to sum to `100%` instead of rejecting the candidate.

Thresholds:
- `75–100`: Strong Potential Match
- `55–74`: Possible Match
- `< 55`: Low Confidence

## 10. Database Setup

Run the SQL files in order inside your Supabase Dashboard -> **SQL Editor**:
1. [`supabase/migrations/001_initial_schema.sql`](supabase/migrations/001_initial_schema.sql) — Creates all tables (`profiles`, `item_reports`, `report_private_details`, `matches`, `ownership_claims`, `notifications`, `recovery_records`, `audit_logs`, `agent_events`), indexes, RLS policies, `get_public_stats()`, role escalation trigger, and private `item-images` bucket.
2. *(Optional Demo Data)* [`supabase/seed.sql`](supabase/seed.sql) — Inserts clearly labelled `[SAMPLE]` records for an ID card, backpack, and mobile phone.
3. *(Remove Demo Data)* [`supabase/cleanup_seed.sql`](supabase/cleanup_seed.sql) — Deletes all `is_sample = true` records cleanly.

### Creating the First Admin
1. Sign up normally in the web app with your administrator email.
2. Open [`supabase/promote_admin.sql`](supabase/promote_admin.sql), replace `admin@your-campus.edu` with your registered email, and execute it in the Supabase SQL Editor.
3. Regular users cannot elevate their own role because the `prevent_role_escalation` trigger rejects non-service-role role updates.

## 11. Supabase Setup

1. Create a project at [supabase.com](https://supabase.com).
2. In **Project Settings -> API**, copy:
   - Project URL -> `NEXT_PUBLIC_SUPABASE_URL`
   - Publishable (`anon`) key -> `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
   - Secret (`service_role`) key -> `SUPABASE_SECRET_KEY` (server-only!)
3. In **Authentication -> URL Configuration**, add your local and production callback URLs:
   - `http://localhost:3000/auth/callback`
   - `https://<your-cloud-run-or-vercel-domain>/auth/callback`
   - Also set **Site URL** to your production URL.

## 12. Gemini API Setup

1. Create an API key in [Google AI Studio](https://aistudio.google.com/apikey).
2. Set `GEMINI_API_KEY` (server-only) and `GEMINI_MODEL=gemini-2.5-flash`.
3. Never prefix `GEMINI_API_KEY` with `NEXT_PUBLIC_`.

## 13. Environment-Variable Setup

Copy `.env.example` to `.env.local` and fill in values:
- `NEXT_PUBLIC_SUPABASE_URL` (Supabase Project URL)
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (Supabase Publishable key)
- `SUPABASE_SECRET_KEY` (Supabase Secret/service_role key — server-only)
- `GEMINI_API_KEY` (Google AI Studio API key — server-only)
- `GEMINI_MODEL` (`gemini-2.5-flash`)
- `NEXT_PUBLIC_APP_URL` (`http://localhost:3000` locally, public HTTPS URL in production)
- `RESEND_API_KEY` *(optional)* — Resend API key for email alerts
- `RESEND_FROM_EMAIL` *(optional)* — Verified sender email for Resend

## 14. Local Development Instructions

```bash
npm install
cp .env.example .env.local
# Populate .env.local with your Supabase and Gemini credentials
npm run dev
```

Open `http://localhost:3000`.

## 15. Testing Instructions

```bash
npm run lint
npm run typecheck
npm run test
npm run build
```

## 16. GitHub Push Instructions

Ensure `.env.local` is never committed (already ignored by `.gitignore`) and keep a single `main` branch under 10 MB:

```bash
git init -b main
git add .
git commit -m "Initial Campus Find full-stack implementation"
git remote add origin https://github.com/<your-username>/<your-repo>.git
git push -u origin main
```

## 17. Vercel Deployment Instructions

1. Push the repository to GitHub (`main` branch).
2. Import the repository in [Vercel](https://vercel.com).
3. Configure all environment variables from `.env.example` in **Project Settings -> Environment Variables**.
4. Set `NEXT_PUBLIC_APP_URL` to your `https://<project>.vercel.app` URL and add `https://<project>.vercel.app/auth/callback` to Supabase Auth Redirect URLs.
5. Deploy.

## 18. Google Cloud Run Deployment Instructions (Official Competition Target)

Campus Find uses Next.js `output: "standalone"` and a multi-stage `Dockerfile` listening on `0.0.0.0:8080`.

### Store Secrets in Google Cloud Secret Manager
```bash
gcloud services enable run.googleapis.com cloudbuild.googleapis.com secretmanager.googleapis.com

printf "%s" "YOUR_SUPABASE_SECRET_KEY" | gcloud secrets create campus-find-supabase-secret --data-file=-
printf "%s" "YOUR_GEMINI_API_KEY" | gcloud secrets create campus-find-gemini-key --data-file=-
```

### Build & Deploy to Cloud Run (`asia-south1` Mumbai)
Because Next.js embeds `NEXT_PUBLIC_*` variables during `next build`, pass the public URLs/keys as build args when building the container image with Cloud Build, and attach server secrets at runtime:

```bash
PROJECT_ID=$(gcloud config get-value project)
REGION=asia-south1
IMAGE="gcr.io/${PROJECT_ID}/campus-find:latest"

gcloud builds submit \
  --tag "${IMAGE}" \
  --build-arg NEXT_PUBLIC_SUPABASE_URL="https://your-project-ref.supabase.co" \
  --build-arg NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY="sb_publishable_your_key" \
  --build-arg NEXT_PUBLIC_APP_URL="https://campus-find-xxxx-el.a.run.app"

gcloud run deploy campus-find \
  --image "${IMAGE}" \
  --region "${REGION}" \
  --platform managed \
  --allow-unauthenticated \
  --port 8080 \
  --set-env-vars "NEXT_PUBLIC_SUPABASE_URL=https://your-project-ref.supabase.co,NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_your_key,GEMINI_MODEL=gemini-2.5-flash,NEXT_PUBLIC_APP_URL=https://campus-find-xxxx-el.a.run.app" \
  --set-secrets "SUPABASE_SECRET_KEY=campus-find-supabase-secret:latest,GEMINI_API_KEY=campus-find-gemini-key:latest"
```

After deployment, copy the generated Cloud Run HTTPS URL into `NEXT_PUBLIC_APP_URL` and Supabase Auth -> **Redirect URLs** (`https://<cloud-run-url>/auth/callback`).

## 19. Security Notes

- Row Level Security (RLS) is enabled across all tables.
- `report_private_details` is readable only by the report owner, admins, and validated server-side review flows—never by claimants or public users.
- `prevent_role_escalation` trigger prevents users from changing `profiles.role` to `ADMIN`.
- Uploaded photos live in the private `item-images` bucket and are served via 10-minute signed URLs.
- Structured JSON server logs (`src/lib/security/sanitize.ts`) redact keys and omit PII, passwords, and verification answers.

## 20. Known Limitations

- Rate limiting uses an in-memory sliding window per server instance; for multi-region high-traffic deployments, swap the rate-limit store in `src/lib/security/rate-limit.ts` to Redis/Upstash.
- Image similarity relies on Gemini structured visual attribute extraction rather than vector pixel embeddings.
- Email alerts are optional and require `RESEND_API_KEY` + `RESEND_FROM_EMAIL`; otherwise notifications operate reliably in-app.

---

## LinkedIn Project Summary (Ready to Publish)

> **Campus Find — Solving "The Lost & Found Detective" Problem Statement with AI**
>
> Losing an ID card, laptop, or backpack on a busy campus is stressful, and manual lost-and-found desks struggle to connect scattered reports safely.
>
> I built **Campus Find** ("Lost something? Let AI help you find it."), an AI-powered Lost & Found platform that connects lost-item reports with found-item submissions using:
> - **Google Gemini Image Intelligence** to extract structured, non-sensitive visual attributes from photos and descriptions
> - **A Multi-Agent Workflow** (Intake, Image Analysis, Matching, Verification, Notification, and Recovery agents) with an auditable backend timeline
> - **Explainable 5-Factor Matching** (visual traits, description similarity, category, time proximity, and campus zone)
> - **Privacy-First Ownership Verification** keeping private proof hidden until human review approves recovery
> - **Tech Stack:** Next.js (App Router, TypeScript), Tailwind CSS, Supabase (PostgreSQL, Auth, RLS, Private Storage), Google Gemini API, and Google Cloud Run.
