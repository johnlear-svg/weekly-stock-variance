# Go live — Cellar Book

GitHub: **https://github.com/johnlear-svg/weekly-stock-variance**

## Cursor Apps (preferred for the public demo)

Publish with Cursor **Publish** from this checkout (`cursor-app.json` requests Postgres). Pick **public** in the dialog so it is reachable like other Luna Springs demos on `*.apps.grok.bot`.

**Required** app secret: `SESSION_SECRET` (long random, e.g. `openssl rand -hex 32`). Hosted builds refuse to sign sessions without it.

On first visit to a fresh hosted database, create the owner account on the sign-in page. Fake Luna / Crown / Harbour stock weeks are seeded automatically; default demo logins are **not** installed on hosted databases. To install demo logins on a host, set secret `DEMO_PASSWORD` before the first boot (optional).

## Fly.io (optional self-host)

```bash
fly auth login
cd /path/to/weekly-stock-variance
fly apps create weekly-stock-variance --org personal
fly volumes create cellar_data --region lhr --size 1
fly secrets set SESSION_SECRET="$(openssl rand -hex 32)" COOKIE_SECURE=true
fly deploy
fly apps open
```

Local Mac: `npm ci` then `npm start` → http://127.0.0.1:3847 (PGlite when `DATABASE_URL` is unset; see START.md for local demo logins).
