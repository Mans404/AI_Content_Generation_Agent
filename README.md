# AI Content Generation Agent

A FastAPI backend, with a small web app (`studio-ui`), that creates healthcare social media content from a doctor's profile: post ideas, captions, design prompts and images. Generated posts go to a Telegram review step as soon as their image is ready, and only an explicit approval publishes them to a Facebook page. An optional "autopilot" runs the whole pipeline for a set of client-chosen post times.

> **Status: active development.** The sections below are written from the source code in this repository. Items marked *not verified* were read from the code but not exercised against a real database or real external services. Generated health content needs human review before it is published.

## Contents

- [Safety: what can publish and what cannot](#safety-what-can-publish-and-what-cannot)
- [Features](#features)
- [Web app (studio-ui)](#web-app-studio-ui)
- [Pipeline](#pipeline)
- [Tech stack](#tech-stack)
- [Local setup](#local-setup)
- [Environment variables](#environment-variables)
- [Running the processes](#running-the-processes)
- [API reference](#api-reference)
- [Autopilot](#autopilot)
- [Regeneration limits](#regeneration-limits)
- [Planner: avoiding repeated ideas](#planner-avoiding-repeated-ideas)
- [Logo on designs](#logo-on-designs)
- [Telegram review and approval](#telegram-review-and-approval)
- [Data and storage](#data-and-storage)
- [Project structure](#project-structure)
- [Checks and tests](#checks-and-tests)
- [Known limitations](#known-limitations)

## Safety: what can publish and what cannot

Nothing publishes to Facebook unless you turn it on. These are the only code paths that can post:

1. **Review worker publisher.** Runs only when `REVIEW_FLOW_ENABLED=true` and `REVIEW_PUBLISH_ENABLED=true` are both set in the process that runs `python -m src.review_worker`. It publishes reviews whose status is `approved` to the page in `FACEBOOK_PAGE_ID`. **Approve** publishes at the post's scheduled time (a post whose time has already passed goes out on the next 30-second tick). **Publish now** (a separate Telegram button) moves the scheduled time to now and publishes on the next tick. Pressing a button only marks the review `approved`: the post goes out when a worker with publish enabled is running, which can be later.
2. **`POST /api/v1/companies/facebook-posts/schedule` with `"scheduled_for": "now"` and `"live": true`.** This posts to the page directly. Be careful: if `scheduled_for` is omitted it defaults to `"now"`. With `live` false (the default) it only creates a preview record. With `live` true and a future time (at least 10 minutes, at most 75 days ahead) it creates an `awaiting_review` record and publishes nothing.
3. The **autopilot worker never publishes.** It schedules every post with `live=true` and a future time, so posts only reach Telegram review.

Other safety notes:

- `AUTOPILOT_ENABLED` and the `REVIEW_*` flags are off unless set to exactly `true`. Setting them in a single terminal session (not in `.env`) keeps them temporary.
- Keep `REVIEW_REGENERATE_ENABLED` off unless you accept that pressing **Reject** in Telegram makes a new paid image.
- Before turning publishing on, confirm that `FACEBOOK_PAGE_ID` is the page you intend. `TELEGRAM_REVIEW_PAGE_ID` must equal it, otherwise the review worker refuses to start publishing.
- Never commit `.env`, `src/models/alembic.ini` or any token. Use placeholders in `.env.example`. A token that has been shared anywhere should be rotated.

## Features

- **Authentication:** registration, password login, 30-minute JWT access tokens, token revocation on logout.
- **Doctor profile:** one per account (route name `companies` is a legacy name).
- **Monthly inputs:** offers and confusing topics for the current UTC month.
- **Content planning:** ideas and post types, `designs_per_month` items (1 to 10). The planner checks new ideas against earlier ones to avoid repeats (see [Planner](#planner-avoiding-repeated-ideas)).
- **Captions and design prompts:** one per idea, in the same order.
- **Image generation:** through OpenRouter, saved as candidates, with optional `limit=N` for the first N prompts.
- **Image review:** regenerate one image once (optional text feedback on the API), then approve (store). Regeneration is limited and counted, see [Regeneration limits](#regeneration-limits).
- **Facebook scheduling:** preview, review-gated schedule, or direct post (see Safety).
- **Telegram review flow:** each post is sent to Telegram for approval as soon as its image is ready, with its scheduled time and three buttons: Approve (publish at the scheduled time), Publish now, Reject.
- **Logo on designs:** an optional PNG logo is stamped on the top-left corner of generated designs.
- **Design gallery:** a read-only list of the designs made for the signed-in doctor.
- **Autopilot:** one run generates and schedules up to 10 posts for client-chosen times, with a monthly image budget. A run that needs attention can be resumed.
- **Read endpoints** for a client app: the profile, this month's topics and ideas, and the design gallery (read only, no paid calls).
- **Web app:** `studio-ui`, a React app in English and Arabic (right to left), see below.

## Web app (studio-ui)

`studio-ui/` is a React + Vite + TypeScript app (English and Arabic, right to left). It talks to this backend through the Vite dev server, which forwards `/api` and `/auth`, so no CORS change is needed in development. Pages: login, plans list and plan detail, new plan, designs gallery, monthly topics, profile view and profile edit.

```bash
cd studio-ui
npm install
npm run dev        # http://localhost:5174
npm run build      # type-check and production build
```

Needs Node 20.19+ or 22.12+. The backend address defaults to `http://127.0.0.1:8000`; to change it, copy `.env.example` to `.env.local` and edit `VITE_PROXY_TARGET`. Anything that costs money (creating a plan with images, regenerating) sits behind a confirmation dialog that states the cost. Approval of posts stays in Telegram, not in the app. The older `autopilot-ui` folder (port 5173) is a separate, earlier app. *Not verified:* the build and the pages were tested against mock servers and the real backend only in part.

## Pipeline

```text
login -> company profile -> monthly inputs
   -> start_planning (ideas) -> captions + design-prompts
   -> design-images/generate-all -> (regenerate) -> store (approve)
   -> facebook-posts/schedule (live=true, future time)
   -> awaiting_review row -> review worker sends it to Telegram right away (3 per 30 seconds)
   -> Approve: publisher (only if enabled) posts at the scheduled time
      Publish now: publisher posts on its next tick
```

Each manual stage is its own API request. Autopilot runs the same steps from one request (see [Autopilot](#autopilot)).

## Tech stack

Python 3.12, FastAPI and Uvicorn, LangChain (text agents through OpenRouter), OpenRouter (images), SQLAlchemy async with PostgreSQL (psycopg), Alembic, Supabase Storage, PyJWT and pwdlib, httpx, `uv` with a committed `uv.lock`.

## Local setup

```bash
git clone https://github.com/Mans404/AI_Content_Generation_Agent.git
cd AI_Content_Generation_Agent
uv sync --locked --no-install-project
```

1. **Database URL.** Copy `src/models/alembic.ini.example` to `src/models/alembic.ini` and set `sqlalchemy.url` (for example `postgresql+psycopg://USER:PASSWORD@HOST:5432/DATABASE`). The app and the migrations both read this file. A `DATABASE_URL` variable alone does not configure the app.
2. **Environment.** Create `.env` in the repository root (see below).
3. **Migrations:**
   ```bash
   uv run --no-sync alembic -c src/models/alembic.ini upgrade head
   ```
   Notable migrations: the autopilot tables (`a1b2c3d4e5f6`), the optional doctor logo (`b7c8d9e0f1a2`), and the newest, `designs_per_month` (`c8d9e0f1a2b3`). Run `alembic -c src/models/alembic.ini heads` and expect exactly one head.
   `tzdata` is a dependency because Windows has no system time zone data and the monthly budget uses the `Africa/Cairo` calendar month.
4. **Storage.** Create a Supabase Storage bucket named `doctor-designs`. The code returns public object URLs, so the bucket must allow public reads. Do not upload private data.
5. **Uploads folder** (the app mounts it at start): `mkdir -p uploads`.

## Environment variables

Put these in `.env` (read with `python-dotenv`). Values below are placeholders.

| Variable | Needed for |
| --- | --- |
| `OPENROUTER_API_KEY` | Text and image generation |
| `JWT_SECRET_KEY` | Required at import, at least 32 characters |
| `JWT_ISSUER` | Optional, default `content-generation-api` |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | Storage (server side only) |
| `DESIGN_IMAGE_MODEL`, `DESIGN_IMAGE_MODALITIES`, `DESIGN_IMAGE_CONCURRENCY` | Optional image settings (defaults in the code) |
| `EMBEDDING_MODEL` | Optional. Embedding model for the planner repeat check, default `openai/text-embedding-3-small` (same OpenRouter key) |
| `FACEBOOK_PAGE_ID`, `FACEBOOK_PAGE_ACCESS_TOKEN` | Facebook posting (direct post route and the review publisher) |
| `FACEBOOK_GRAPH_VERSION` | Optional, default `v22.0` |
| `CORS_ORIGINS` | Comma-separated allowed browser origins. Default `http://localhost:5173,http://127.0.0.1:5173`. Setting it replaces the default list. No wildcard, credentials off |
| `AUTOPILOT_ENABLED` | `true` lets `python -m src.autopilot_worker` run. Anything else makes it log and exit |
| `REVIEW_FLOW_ENABLED` | `true` starts the Telegram sender and callback poller in the review worker |
| `REVIEW_PUBLISH_ENABLED` | With the flow flag, also starts the publisher loop (publishes approved posts at their scheduled time). Needs `FACEBOOK_PAGE_ID`, `FACEBOOK_PAGE_ACCESS_TOKEN`, `TELEGRAM_REVIEW_PAGE_ID` |
| `REVIEW_REGENERATE_ENABLED` | With the flow flag, also starts the regenerate loop for rejected posts (paid images, needs `OPENROUTER_API_KEY`) |
| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`, `TELEGRAM_REVIEWER_USER_ID` | Telegram bot, the one chat, and the one allowed reviewer (integer id) |
| `TELEGRAM_REVIEW_OWNER_ID` | UUID of the app user whose reviews are handled |
| `TELEGRAM_REVIEW_PAGE_ID` | Must equal `FACEBOOK_PAGE_ID` when publishing is enabled |

`MODEL_NAME` and `TAVILY_API_KEY` appear in `.env.example` but are not read by the application source. `src/services/facebook.py` reads `FACEBOOK_TOKEN_KEY` when imported, but nothing in `src` imports that module.

## Running the processes

Run each one in its own terminal, from the repository root with the virtual environment active. Only one copy of each worker should run.

```bash
# 1. API
uvicorn src.main:app --reload

# 2. Telegram review worker (needs REVIEW_FLOW_ENABLED=true; add REVIEW_PUBLISH_ENABLED=true only when you want publishing)
python -m src.review_worker

# 3. Autopilot worker (needs AUTOPILOT_ENABLED=true, otherwise it logs and exits)
python -m src.autopilot_worker
```

Setting a flag for one terminal only (PowerShell):

```powershell
$env:REVIEW_FLOW_ENABLED = "true"
$env:REVIEW_PUBLISH_ENABLED = "false"
$env:REVIEW_REGENERATE_ENABLED = "false"
python -m src.review_worker
```

Stop a worker with Ctrl+C, then clear the variables (`Remove-Item Env:NAME`) or close the terminal.

- Swagger UI: `http://127.0.0.1:8000/docs`
- The review worker does not need the API to be running, only the database and Telegram.
- On Windows the workers switch to the selector event loop themselves (needed by the async database driver).

## API reference

All routes need `Authorization: Bearer <token>` except register and login. Business routes are under `/api/v1/companies`.

| Method | Path | Purpose |
| --- | --- | --- |
| POST | `/auth/register` | Create an account, returns a token |
| POST | `/auth/login` | Form fields `username`, `password`, returns a token |
| POST | `/auth/logout` | Revoke the current token |
| POST | `/api/v1/companies/` | Create or update the doctor profile (multipart; optional `logo` PNG) |
| GET | `/api/v1/companies/` | Read the profile (404 until it is created) |
| POST | `/api/v1/companies/monthly-ideas` | Save the current month's inputs |
| GET | `/api/v1/companies/monthly-ideas` | This month's saved topics and the generated ideas (read only) |
| POST | `/api/v1/companies/start_planning` | Generate ideas and post types |
| POST | `/api/v1/companies/captions` | Generate captions |
| POST | `/api/v1/companies/design-prompts` | Generate design prompts |
| POST | `/api/v1/companies/design-images/generate-all` | Generate missing images (paid) |
| POST | `/api/v1/companies/design-images/{generation_id}/regenerate` | Regenerate one image (paid, once per image, monthly cap, 409 when refused) |
| POST | `/api/v1/companies/design-images/{generation_id}/store` | Approve (store) an image |
| GET | `/api/v1/companies/design-images` | Read-only gallery of your designs (`limit` 1 to 100, default 30, and `offset`) |
| POST | `/api/v1/companies/facebook-posts/schedule` | Preview, review-gated schedule, or direct post (see Safety) |
| POST | `/api/v1/companies/autopilot/runs/dry-run` | Validate times and budget, writes nothing |
| POST | `/api/v1/companies/autopilot/runs` | Queue a run (202) |
| GET | `/api/v1/companies/autopilot/runs` | List your runs, newest first (`limit` 1 to 50, default 20) |
| GET | `/api/v1/companies/autopilot/runs/{run_id}` | Run status with posts, image URL, caption, review status, budget |
| POST | `/api/v1/companies/autopilot/runs/{run_id}/cancel` | Cancel a queued or parked run |
| POST | `/api/v1/companies/autopilot/runs/{run_id}/resume` | Put a `needs_attention` run back in the queue (409 for any other status) |
| POST | `/api/v1/companies/autopilot/runs/{run_id}/posts/{position}/reschedule` | New time for an expired post |

Use the generated OpenAPI schema (`/docs`) for request and response details. The profile accepts a JPEG picture up to 5 MiB, an optional PNG logo, `designs_per_month` 1 to 10, and language `AR` or `EN`. Saving the profile from the older `autopilot-ui` resets `designs_per_month` to 10, because that app does not send the field.

## Autopilot

One run generates content and schedules posts for the times the client chooses. Creating a run only queues it and pays nothing. Work starts only when the autopilot worker is running with `AUTOPILOT_ENABLED=true`.

**Request.** `POST /autopilot/runs` with `{"scheduled_for": ["2026-12-01T10:00:00Z", ...], "idempotency_key": "..."}`.

- 1 to 10 times, each with a timezone, from 12 minutes to 30 days ahead, no duplicates.
- One active run per account. A second request returns 409 with the active `run_id`.
- The same key with the same times returns the same run (`created: false`). The same key with different times returns 409.
- Budget: 10 initial images per month. Over budget returns 409. The month is the `Africa/Cairo` calendar month. Regenerations have their own cap (see [Regeneration limits](#regeneration-limits)).
- Use `/dry-run` first to check the same rules without writing anything.

**Worker steps** (in order): plan ideas, design prompts, captions, images (only as many as posts), store, then schedule each post with `live=true` and its future time. Posts end in Telegram review. The worker never publishes.

**Status response.** The `budget` object has `cap`, `used`, `reserved`, `available`, `month`, and also `regens` (regenerations used this month) and `regen_cap`.

**Status values.** Run: `queued`, `running`, `completed`, `partial`, `failed`, `needs_attention`, `cancelled`. A run found `running` when the worker starts is moved to `needs_attention`, because a paid step may have happened. It is not retried.

**Resume** works only for a `needs_attention` run: it goes back to `queued` and the worker continues from the stage it reached. It never generates an image again for a post whose image step was cut off. It reads the images already saved for the run's batch: a saved image counts as done and spent, any other post is marked failed (`interrupted before the image was saved`). If nothing was saved the run ends `failed` and its reservation is released. Text steps that were cut off (plan, prompts, captions) can run again. An image generated but not yet saved to the database when the crash happened cannot be recovered and counts as failed.

**Cancel** works for `queued` and `needs_attention` runs and releases the unused reservation. A `running` run returns 409.

**Reschedule** works for a post whose time passed while images were generating (`slot_expired`), once the run has finished. The image already exists, so it costs nothing. The run's own status is not recomputed afterwards.

**Not built:** automatic resume (resuming is a manual call), a resume button in a client app.

## Regeneration limits

Both ways of regenerating an image (the API route and **Reject** in Telegram) follow the same rule, recorded in one ledger before the paid call:

- **One regeneration per image**, counted across both ways. A second try on the same image returns 409 (API) or parks the review in `needs_attention` (Telegram), and nothing is generated or paid.
- **10 regenerations per month**, separate from the 10 initial images. Over the cap returns 409 (API) or parks the review (Telegram).
- **Refund only when the provider raises and returns no image.** Then the record is removed so the image can be tried again. An upload or database failure after an image was generated is not refunded, because the image was paid.
- An approved (stored) image cannot be regenerated, and nothing is recorded for it.
- The record is written before the call, so a crash after paying never gives a free second try.

`month_balance` (used by the run status) reports `regens` and `regen_cap`. The lock that makes this safe under parallel requests locks the user row (`FOR UPDATE`). It was checked once on a real PostgreSQL with parallel calls (see [Checks and tests](#checks-and-tests)).

## Planner: avoiding repeated ideas

When you generate a plan, the planner gets the doctor's earlier ideas (the last 30) and checks the new ones against them in two steps:

1. **Word check** (free, offline): compares words and catches repeats and near-copies.
2. **Embedding check:** catches an idea that says the same thing in different words. It sends the idea texts to the embeddings endpoint on OpenRouter (default `openai/text-embedding-3-small`, a fraction of a cent per plan) and flags pairs with cosine similarity of 0.70 or more. Nothing is stored and there is no migration. If the embedding call fails, the planner falls back to the word check alone.

If repeats are found, the planner asks for replacements once (one capped retry). The response can carry a `novelty_note` when something could not be fixed. This lowers repeats; it does not guarantee unique ideas. On a small paid test, the 0.70 threshold caught 8 of 13 paraphrased pairs and flagged 0 of 16 unrelated pairs, so some paraphrases still pass. *Not verified:* behavior on real long-term history.

## Logo on designs

The profile accepts an optional PNG logo (up to 2 MiB and 4000 by 4000 pixels). The pipeline stamps it on the top-left corner of generated designs: scaled to 10% of the image width, 3% margin. If most of the logo is hard to read against the image (contrast below 3.0), a thin outline is added around it. The stamping never raises: a missing logo or a failed fetch means the image is used as it is, and a paid image is never lost because of the logo. The stamp is applied before upload, in `generate-all`, in the API regenerate and in the Telegram regenerate, so stored files are the stamped ones. *Not verified:* the result on every kind of logo.

## Telegram review and approval

1. A scheduled post (`awaiting_review`) becomes a pending review as soon as it exists, so the image is ready. The review worker's sender (every 30 seconds, at most 3 reviews per tick, earliest scheduled first) posts the image to the configured chat with its scheduled time (Cairo time) and three buttons, then the full text. A stack of pending posts therefore arrives in small batches. Reviews waiting from before are sent when the worker starts.
2. Only the configured chat and the configured reviewer id can press the buttons. A button on an older message is refused.
3. **Approve** marks the review `approved`; it is published at the scheduled time. **Publish now** marks it `approved` and moves the post's scheduled time to now (only if it was still in the future), so the publisher takes it on its next tick. **Reject** marks it `rejected`. A second tap on the same message is refused.
4. With publishing enabled, the publisher claims `approved` reviews whose scheduled time has come and posts the photo and caption to the page. With publishing off nothing is posted, and approved posts wait until a worker with publishing on runs. Outcomes: `published`, `failed` (Facebook refused), or `needs_attention` (uncertain result, never retried automatically because a duplicate is possible).
5. With regeneration enabled, a rejected review gets a new image and goes back to the queue. The limits in [Regeneration limits](#regeneration-limits) apply: one regeneration per image and 10 per month. When refused, the review goes to `needs_attention` and nothing is generated.
6. **Rate limits.** If Telegram answers 429, the client waits the `retry_after` it sends (at most 30 seconds) and repeats the call, up to 2 retries. After that it is treated as unreachable (the request was not processed, so the sender requeues it as before). Other errors are not retried.

## Data and storage

Main tables: `users`, `revoked_tokens`, `companies`, `monthly_ideas`, `ideas`, `design_image_generations`, `design_images`, `facebook_post_schedules`, `telegram_post_reviews`, and the autopilot tables (runs, run posts, image ledger). The application does not create tables at startup, use Alembic. Images and profile pictures share the `doctor-designs` bucket and are served through public URLs.

## Project structure

```text
src/
  main.py                 FastAPI app, CORS, routers
  autopilot_worker.py     autopilot process (python -m src.autopilot_worker)
  review_worker.py        review process (python -m src.review_worker)
  review_runtime.py       review flags and config validation
  agents/                 ideas, captions, prompts, image generation
studio-ui/                React web app (npm run dev, port 5174)
  controllers/            profile, content, images, design_gallery, overview, facebook, autopilot
  routes/                 profile, content, images, autopilot, companies assembly
  services/               storage, telegram_*, review_*, autopilot_*, idea_novelty, idea_embeddings, logo_overlay, logo_stamp
  jwt/                    authentication
  models/                 ORM models, enums, Alembic
  schemas/                request and response models
  prompts/                prompt templates
tests/test_agent.ipynb    exploratory notebook only
```

## Checks and tests

The repository has no automated API test suite. Two small checks that do not need the network can be run from the project root (they are scripts you create, not files in the repo): a scan for undefined names across `src`, and an import of every module in `src`. The first would have caught a missing `or_` import in `src/controllers/facebook.py`, which only failed when scheduling ran. Adding real tests (including the original flow) is still open.

One-off helper scripts (database lock check, a single paid regeneration test, patch scripts) were used from the project root during development. They are not part of the application and should not be committed. Never commit marker files such as `.regen_once_done`.

## Known limitations

- The web app is a development build (`npm run dev`); there is no deployment setup. The backend CORS default lists the local dev origins only.
- No automated tests. The autopilot logic was tested outside the repo with fakes and an in-memory database. The regeneration and run-creation locks were checked once on a real PostgreSQL, one real regeneration was run on the test page, and the real controllers inside the autopilot worker are covered only by one real two-post run. Telegram 429 handling and run resume were tested with fakes only.
- Manual `generate-all` calls are not tied to the monthly image budget. Regeneration is limited separately (see [Regeneration limits](#regeneration-limits)).
- The monthly inputs use the UTC month, while the image and regeneration budgets use the `Africa/Cairo` month.
- No feedback on regeneration from Telegram (it reuses the stored prompt).
- The Telegram review message for a post is sent once. Old messages sent before the Publish now button existed do not have that button.
- The planner repeat check is not a uniqueness guarantee.
- Public storage URLs for images, including images not yet approved.
- A task or worker crash can leave paid images that are not recorded. Such runs are parked (`needs_attention`) and need a human decision (cancel, or resume, which never regenerates).

Use this project as a development backend and a human-reviewed workflow, not as an unattended medical publishing system.
