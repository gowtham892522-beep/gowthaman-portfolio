# Gowthaman D — Dynamic Professional Portfolio & Admin CMS

A full-stack, dynamic portfolio application built with **React + TypeScript + Vite + Supabase + Vercel**.

## Architecture Overview

- **Public Portfolio (`/`)**:
  - Open to HR recruiters and public visitors with **zero login, password, or registration**.
  - Displays published Profile, About, Professional Snapshot, Career Stage, Experience, Skills, Education (`MBA Current CGPA: 8.0 — Second Semester` & `BBA Overall CGPA: 6.2`), Projects, Certificates (actual PDF first-page previews via `pdfjs-dist`), Languages, Custom Categories, and Contact Form.
  - Supports **View Certificate** (opens original PDF in a new browser tab) and **Download Certificate** / **Download Resume** (configurable options modal with Original PPT layout & Times New Roman typography).
  - Records privacy-conscious page/section analytics without covert fingerprinting.

- **Admin Portal (`/admin`)**:
  - Single-owner authentication locked strictly to **`gowtham892522@gmail.com`** via Supabase Auth + PostgreSQL **Row Level Security (RLS)** (`admin_owners` + `public.is_admin()`).
  - 5-rule live password strength validation + 6-calendar-month password renewal reminders (`30d`, `7d`, `1d`, `due date`, `overdue`).
  - Full Add / View / Edit / Update / Duplicate / Reorder / Publish / Unpublish / Soft-Delete & Trash Recovery across all 17+ CMS modules:
    Dashboard, Profile, About, Experience, Skills, Education, Projects, Certificates, Categories, Languages, Professional Snapshot, Resume Builder, Visited List, Contact Enquiries, Notifications, Website Settings, Trash Recovery, and Account Settings.

---

## Required Environment Variables

Create a `.env` file locally for cloud development and configure the same keys in **Vercel Project Settings -> Environment Variables** across **Development**, **Preview**, and **Production**:

```env
VITE_SUPABASE_URL=https://your-project-id.supabase.co
VITE_SUPABASE_ANON_KEY=your-supabase-anon-key
```

> **Security Note:**
> - Never expose `SUPABASE_SERVICE_ROLE_KEY`, email provider secrets (`RESEND_API_KEY`), or Admin passwords in `VITE_*` variables or frontend code.
> - Production builds (`import.meta.env.PROD`) strictly require live Supabase environment variables and automatically disable browser `localStorage` fallback.

---

## Supabase Production Setup

1. **Create a Supabase Project** at [supabase.com](https://supabase.com).
2. **Run SQL Migrations in exact numeric order** in the Supabase SQL Editor (or Supabase CLI):
   - `supabase/migrations/001_initial_schema.sql`
   - `supabase/migrations/002_storage_setup.sql`
   - `supabase/migrations/003_seed_data.sql`
   - `supabase/migrations/004_resume_and_education_upgrades.sql`
   - `supabase/migrations/005_admin_security_visitors_contact.sql`
   - `supabase/migrations/006_snapshots_soft_delete_and_full_fields.sql`
   *(See `supabase/rollback.sql` for documented rollback sections.)*
3. **Configure Authentication & Single-Owner Access**:
   - In **Supabase Dashboard -> Authentication -> Providers -> Email**, disable **Enable Sign Ups** so additional accounts cannot register publicly.
   - Provision the owner user (`gowtham892522@gmail.com`) via **Authentication -> Users -> Add user** (establishing the owner's initial strong password directly in Supabase Auth — never hardcode passwords in SQL or code).
   - In **Authentication -> URL Configuration**, set:
     - **Site URL**: `https://<your-vercel-domain>`
     - **Redirect URLs**:
       - `http://localhost:5173/admin`
       - `http://localhost:5173/admin?mode=recovery`
       - `https://<your-vercel-domain>/admin`
       - `https://<your-vercel-domain>/admin?mode=recovery`
4. **Optional Edge Functions & Scheduled Reminders**:
   - Deploy `supabase/functions/notify-contact-email` and set secret `RESEND_API_KEY` (`supabase secrets set RESEND_API_KEY=...`) if external email notifications to `gowtham892522@gmail.com` are desired.
   - Deploy `supabase/functions/check-password-renewal` and attach a daily Supabase Cron trigger to invoke `sync_password_renewal_reminders()` in the background.

---

## Migrating Local CMS Data to Supabase

1. Open local `/admin` -> **Account Settings** -> **Export Local Database Backup (.json)** to download `gowthaman-portfolio-backup-YYYY-MM-DD.json`. *(Your local data is never deleted automatically.)*
2. Import without duplicates either:
   - **Via Admin UI**: Connect `.env` (or deploy to Vercel), sign in at `/admin` as `gowtham892522@gmail.com`, open **Account Settings**, and upload the `.json` file under **Import Backup JSON to Supabase**.
   - **Via CLI**:
     ```bash
     VITE_SUPABASE_URL=... VITE_SUPABASE_ANON_KEY=... ADMIN_EMAIL=gowtham892522@gmail.com ADMIN_PASSWORD=... npm run migrate:supabase ./gowthaman-portfolio-backup-YYYY-MM-DD.json
     ```
3. **Verify Live Database & RLS**:
   ```bash
   VITE_SUPABASE_URL=... VITE_SUPABASE_ANON_KEY=... ADMIN_EMAIL=gowtham892522@gmail.com ADMIN_PASSWORD=... npm run verify:supabase
   ```

---

## Local Verification & Vercel Deployment

```bash
npm install
npm run lint      # TypeScript check
npm test          # Vitest automated unit & UI tests
npm run build     # Production Vite build (dist/)
```

### Vercel Deployment Steps

1. Push this project to a Git repository (GitHub / GitLab / Bitbucket) or deploy with Vercel CLI (`vercel --prod`).
2. Framework Preset: **Vite** (`Build Command: npm run build`, `Output Directory: dist`).
3. Add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in Vercel Project Settings -> Environment Variables (Production, Preview, Development).
4. `vercel.json` is pre-configured with SPA rewrites (`/((?!assets/|favicon\\.ico).*) -> /index.html`) and strict security headers (`X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy`).
5. Copy the resulting Vercel URL into **Supabase Authentication -> URL Configuration** before testing `/admin` login and password recovery in production.
