# Go live — Cellar Book

GitHub: **https://github.com/johnlear-svg/weekly-stock-variance**

## Cursor Apps (preferred for the public demo)

Publish with Cursor **Publish** from this checkout (`cursor-app.json` requests Postgres). Pick **public** in the dialog so it is reachable like other Luna Springs demos on `*.apps.grok.bot`.

Demo login after it is live: `michael@lunasprings.example` / `cellar` (fake figures, real product names).

Optional secret in Cursor app settings: `SESSION_SECRET` (long random). Without it the demo fallback secret is used.

## Fly.io (optional self-host)

`fly.toml` and `Dockerfile` remain for a volume-backed deploy if you prefer Fly over Cursor hosting:

```bash
fly auth login
cd /path/to/weekly-stock-variance
fly apps create weekly-stock-variance --org personal
fly volumes create cellar_data --region lhr --size 1
fly secrets set SESSION_SECRET="$(openssl rand -hex 32)" COOKIE_SECURE=true
fly deploy
fly apps open
```

Local Mac: `npm ci` then `npm start` → http://127.0.0.1:3847 (uses in-memory PGlite when `DATABASE_URL` is unset).
