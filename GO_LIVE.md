# Go live — Cellar Book

GitHub: **https://github.com/johnlear-svg/weekly-stock-variance**

## Cursor Apps (preferred for the public demo)

Publish with Cursor **Publish** from this checkout (`cursor-app.json` requests Postgres). Pick **public** in the dialog so it is reachable like other Luna Springs demos on `*.apps.grok.bot`.

### Required / recommended secrets

| Secret | Purpose |
| --- | --- |
| `SESSION_SECRET` | **Required** on the host to sign login cookies (`openssl rand -hex 32`). |
| `OWNER_EMAIL` + `OWNER_PASSWORD` | Pre-provisions a single owner (no public registration). |
| `DEMO_PASSWORD` | Optional alternative: installs the four demo logins with this password instead. |
| `OWNER_NAME` | Optional display name when using `OWNER_EMAIL`. |

There is **no** first-visitor “create owner” form. Accounts only appear when those secrets are set (then republish / restart so provisioning can run).

**Public demo mode** is on by default (`PUBLIC_DEMO` unset): visitors open with no login, land on Luna Springs Demo, and can **browse only**. Sign-in is disabled in this mode (no sessions are issued), and mutating server actions are blocked for demo guests. Set `PUBLIC_DEMO=0` (plus `SESSION_SECRET` and owner/demo account secrets) for full editing.

Fake Luna / Crown / Harbour stock weeks still seed automatically.

## Fly.io (optional self-host)

```bash
fly auth login
cd /path/to/weekly-stock-variance
fly apps create weekly-stock-variance --org personal
fly volumes create cellar_data --region lhr --size 1
fly secrets set SESSION_SECRET="$(openssl rand -hex 32)" COOKIE_SECURE=true
# plus OWNER_EMAIL / OWNER_PASSWORD or DEMO_PASSWORD
fly deploy
fly apps open
```

Local Mac: `npm ci` then `npm start` → http://127.0.0.1:3847 (PGlite when `DATABASE_URL` is unset; see START.md for local demo logins).
