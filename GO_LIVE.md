# Go live — Cellar Book → GitHub → Fly.io

GitHub repo: **https://github.com/johnlear-svg/weekly-stock-variance**  
`main` is on GitHub (Cellar Book + Luna Springs Demo, 10 fake weeks). Prefer switching the repo to **Private** in Settings before real stock data.

This Cloud Agent **cannot** finish a Fly / Railway / Render deploy (no host account token in the worker). Do step 2 on your Mac.

## 1. Code on GitHub — done

Repo: https://github.com/johnlear-svg/weekly-stock-variance  
Latest import commit: https://github.com/johnlear-svg/weekly-stock-variance/commit/62e2b8b

Demo seed only (invented figures, real product names). Login after deploy: `michael@lunasprings.example` / `cellar`.

## 2. Deploy on Fly.io (fits SQLite + long-lived Node)

`fly.toml` and `Dockerfile` are already in the repo (volume mounts at `/app/data`).

On your Mac:

```bash
# once: https://fly.io/docs/hands-on/install-flyctl/
fly auth login
cd /path/to/weekly-stock-variance   # clone from GitHub if needed
fly apps create weekly-stock-variance --org personal   # skip if app name taken; edit fly.toml app =
fly volumes create cellar_data --region lhr --size 1
fly secrets set SESSION_SECRET="$(openssl rand -hex 32)" COOKIE_SECURE=true
fly deploy
fly apps open
```

Live URL will look like: **https://weekly-stock-variance.fly.dev**

### Secrets / env (Fly dashboard or CLI)

| Name | Required | Value |
| --- | --- | --- |
| `SESSION_SECRET` | **Yes** | Long random string (`openssl rand -hex 32`) |
| `COOKIE_SECURE` | **Yes** for HTTPS | `true` |
| `OPENAI_API_KEY` | No | Only if you want AI-rewritten weekly summaries |
| `OPENAI_MODEL` | No | Defaults to `gpt-4o-mini` |

Do **not** commit secrets. Demo logins (`cellar`) ship in seed — change passwords before real use.

### What you click/approve

1. Fly signup / payment method if prompted (free allowance may apply).
2. `fly auth login` browser approve.
3. First `fly deploy` image build (few minutes).
4. Optional: GitHub repo → **Settings → Collaborators** if someone else deploys.
5. Optional: Fly GitHub integration later for auto-deploy on push (not required for first live).

### Alternative hosts

Railway or Render work if you enable a **persistent disk** for `/app/data` (SQLite). Same env: `SESSION_SECRET`, `COOKIE_SECURE=true`.

## 3. After it is up

1. Open the Fly URL → sign in (demo: `michael@lunasprings.example` / `cellar`).
2. Import Luna Stock Holding weeks, then draft/final WE22 PDFs as in README.
3. Back up the volume periodically (`fly ssh console` and copy `/app/data/cellar.sqlite`, or Fly volume snapshots if enabled).

## Why not Vercel / GitHub Pages?

SQLite lives on disk (`data/cellar.sqlite`). Pages is static-only; Vercel’s default filesystem is ephemeral. Fly (or Railway/Render **with a persistent disk**) matches the existing Docker setup.
