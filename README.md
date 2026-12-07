# Joule — Calorie Tracker & Amazfit Helio Strap PWA

Personal dark-mode calorie tracking PWA built with **Next.js (App Router) + TypeScript + Tailwind CSS + Supabase + OpenRouter / Gemini**, optimized for **iPhone (Safari PWA)** and **Amazfit Helio Strap** sync via **Zepp → Apple Health → iOS Shortcuts**.

## Features
- **AI Photo Estimation (`/api/analyze-meal`):** Client-side image compression and structured nutritional breakdown powered by **OpenRouter** (configurable vision fallback cascade) with automatic failover to **Gemini `gemini-3.5-flash-lite`**.
- **Barcode Scanner (`/api/barcode/[code]`):** Rear camera barcode scanning (`html5-qrcode`, EAN-13/EAN-8/UPC) and manual lookup backed by **Open Food Facts API v2**.
- **Amazfit Helio Strap + Zepp Integration (`/api/health/webhook`):**
  - Authenticated `POST /api/health/webhook` supporting both **Apple Shortcuts** flat JSON and **Health Auto Export** payloads.
  - Direct Zepp CSV import (`ACTIVITY_*.csv` / `SLEEP_*.csv`).
  - Active calories automatically adjust your daily energy budget.
- **Local-first + Supabase Cloud:** Works immediately offline/locally and switches to full cloud sync with RLS and personal webhook tokens once signed in.

## Run locally

```bash
cp .env.example .env.local
# Add OPENROUTER_API_KEY (and/or GEMINI_API_KEY) + Supabase keys
npm run dev
```

## Deploy (Vercel + Supabase)
1. Run `supabase/schema.sql` in the Supabase SQL Editor.
2. Add your environment variables in Vercel and deploy.
3. On iPhone Safari, tap **Share → Add to Home Screen**, sign in under **Settings**, and follow the 3-step Apple Health Shortcut guide in the **Helio / Zepp** tab.
