# SEO — Bright Store (free only)

Prepared by Sanoda, 2026-12-21. No paid hosting/domain/ads. Branch `seo-improvements` — review and merge to `main` to deploy (Render auto-deploys from main). Instinct: please review; nothing here touches orders/admin/DB.

## What this branch changes (server.js only)
- Product URLs now carry the product name: `/p/pearl-cotton-8-1` style (`/p/<slug>-<id>`). Old `/p/<id>` and `/product/<id>` 301-redirect to the slug URL, so existing WhatsApp/shared links keep working.
- Canonical, sitemap, Open Graph URL, Product/Breadcrumb/ItemList structured data all use the slug URL.
- Product meta description and og:title are product-specific and language-clean (Arabic page = Arabic description, English page = English), instead of mixed text.
- Cross-links to the export catalog https://bright-catalog-dusky.vercel.app in the server-rendered home/product text and Organization `sameAs`.
- Search Console / Bing verification meta tags are injected when env vars are set (see below) — no code change needed later.

## Google Search Console (free) — Mostafa does the sign-in
1. Open https://search.google.com/search-console and sign in with the Google account that should own the property.
2. Add property → choose **URL prefix** (not Domain — we don't control onrender.com DNS) → enter `https://bright-store.onrender.com/`.
3. Verification: choose **HTML tag**. Copy only the `content="..."` value.
4. In Render dashboard → bright-store service → Environment → add `GOOGLE_SITE_VERIFICATION` = that value → save (service restarts). This branch must be merged/deployed first.
5. Back in Search Console click **Verify**.
6. Sitemaps (left menu) → enter `sitemap.xml` → Submit.
7. URL Inspection → paste the home URL → **Request indexing**. Repeat for 2–3 main product slug URLs.
Alternative verification: **HTML file** — download `googleXXXX.html`, give it to Sanoda/Instinct to add under `public/`, deploy, then Verify. Meta tag is simpler.

## Bing Webmaster Tools (free)
1. https://www.bing.com/webmasters → sign in.
2. **Import from Google Search Console** (easiest, after GSC verified) — or add site manually and set `BING_SITE_VERIFICATION` env var the same way (meta `msvalidate.01`).
3. Submit `https://bright-store.onrender.com/sitemap.xml`.

## Render free cold start (site sleeps, first load ~7s)
Free mitigation, no code: a free uptime monitor pinging the site every 10 minutes keeps it awake most of the day.
- UptimeRobot free plan: https://uptimerobot.com → Add monitor → HTTP(s) → URL `https://bright-store.onrender.com/` → interval 5–10 min.
- Caveats, honestly: this uses free-tier hours faster (Render free web services have a monthly hour allowance; 24/7 pinging can exhaust it before month end and the service then stops until reset). Safer: ping only during business hours if the monitor supports schedules, or accept cold starts. Check current Render free terms before enabling 24/7.
- Longer-term free option (needs Mostafa approval, not done): move hosting to a free tier without sleep (e.g. Vercel/Cloudflare) like the catalog — but the store has a DB/admin, so it's a real migration decision, not a quick switch.

## Realistic search targets
"Bright" alone is dominated by global companies. Target: `Bright yarns Egypt`, `Bright threads Egypt`, `برايت للخيوط`, `Egyptian cotton yarn manufacturer`, product terms. Indexing via Search Console is step one; ranking builds over weeks with links from Facebook/Instagram/catalog pointing to the store.
