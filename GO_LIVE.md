# Go live — Cellar Book → GitHub → Fly.io

Confirmed GitHub repo: **https://github.com/johnlear-svg/weekly-stock-variance**  
(Currently **public** and **empty**. Prefer switching it to **Private** in Settings → Danger Zone / General before real stock data.)

This Cloud Agent **cannot** push to `github.com` (no GitHub login/PAT in the worker) and **cannot** finish a Fly deploy (no Fly account token here). Do the steps below on your Mac.

## 1. Put the code on GitHub (you)

### Option A — Cursor “Create repo” / GitHub connect (easiest if available)

If Cursor offers to connect this project to the GitHub repo you created, use that so `main` is pushed for you. Skip to step 2 when the GitHub repo shows commits.

### Option B — Personal access token + Mac Terminal

1. GitHub → **Settings → Developer settings → Personal access tokens**  
   Create a fine-scoped token with **Contents: Read and write** on `johnlear-svg/weekly-stock-variance` only.
2. On your Mac, get a copy of this project (from the Cursor agent download / local clone if you have one), then:

```bash
cd /path/to/cellar-book
git remote add github https://github.com/johnlear-svg/weekly-stock-variance.git
# if github remote already exists: git remote set-url github https://github.com/johnlear-svg/weekly-stock-variance.git
git push -u github main
```

When Git asks for a password, paste the **token** (not your GitHub password).

Do **not** force-push. The GitHub repo is empty, so a normal `git push -u github main` is enough.

### Option C — Tell the agent a PAT once

Create the same fine-scoped token, add it in Cursor as a secret the agent can use for GitHub push, and ask again to “push main to weekly-stock-variance”. Revoke the token after.

## 2. Deploy on Fly.io (fits SQLite + long-lived Node)

`fly.toml` and `Dockerfile` are already in the repo (volume mounts at `/app/data`).

On your Mac:

```bash
# once: https://fly.io/docs/hands-on/install-flyctl/
fly auth login
cd /path/to/cellar-book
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

## 3. After it is up

1. Open the Fly URL → sign in (demo: `michael@lunasprings.example` / `cellar`).
2. Import Luna Stock Holding weeks, then draft/final WE22 PDFs as in README.
3. Back up the volume periodically (`fly ssh console` and copy `/app/data/cellar.sqlite`, or Fly volume snapshots if enabled).

## Why not Vercel / GitHub Pages?

SQLite lives on disk (`data/cellar.sqlite`). Pages is static-only; Vercel’s default filesystem is ephemeral. Fly (or Railway/Render **with a persistent disk**) matches the existing Docker setup.
