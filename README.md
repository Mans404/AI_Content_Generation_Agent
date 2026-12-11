# AI Content Generation Agent

A FastAPI backend, with a small web app (`studio-ui`), that creates healthcare social media content from a doctor's profile: post ideas, captions, design prompts and images. Generated posts go to a Telegram review step as soon as their image is ready, and only an explicit approval publishes them to a Facebook page. An optional "autopilot" runs the whole pipeline for a set of client-chosen post times.

> **Status: active development.** Every section below was written from the source code in this repository. Items marked *not verified* were read from the code but not exercised against a real database or real external services. Generated health content needs human review before it is published.

## Contents

- [Safety: what can publish and what cannot](#safety-what-can-publish-and-what-cannot)
- [Features](#features)
- [Web app (studio-ui)](#web-app-studio-ui)
- [Intake: permanent details and the monthly questions](#intake-permanent-details-and-the-monthly-questions)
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
- [Database and storage](#database-and-storage)
- [Project structure](#project-structure)
- [Tests](#tests)
- [Known limitations](#known-limitations)

## Safety: what can publish and what cannot

Nothing publishes to Facebook unless you turn it on. These are the only code paths that can post:

1. **Review worker publisher.** Runs only when `REVIEW_FLOW_ENABLED=true` and `REVIEW_PUBLISH_ENABLED=true` are both set in the process that runs `python -m src.review_worker`. It publishes reviews whose status is `approved` to the page in `FACEBOOK_PAGE_ID`. **Approve** publishes at the post's scheduled time (a post whose time has already passed goes out on the next 30-second tick). **Publish now** (a separate Telegram button) moves the scheduled time to now and publishes on the next tick. Pressing a button only marks the review `approved`: the post goes out when a worker with publish enabled is running, which can be later. With publishing enabled, `TELEGRAM_REVIEW_PAGE_ID` must equal `FACEBOOK_PAGE_ID` or the worker refuses to start.
2. **`POST /api/v1/companies/facebook-posts/schedule`.** Only an approved (stored) design that has a caption can be scheduled. `live` defaults to false and `scheduled_for` defaults to `"now"`.
   - `live=false`: only a preview row is written, nothing is sent anywhere.
   - `live=true` with `"now"`: posts to the page inside the request.
   - `live=true` with a future time (at least 10 minutes, at most 75 days ahead): writes an `awaiting_review` row together with its review row, and publishes nothing. The review worker takes it from there.
   - One live flow per design: a design that was already posted, or is already `awaiting_review`, returns 409. Previews stay unlimited.
3. The **autopilot worker never publishes.** It schedules every post with `live=true` and a future time, so posts only reach Telegram review.

Other safety notes:

- `AUTOPILOT_ENABLED` and the `REVIEW_*` flags are off unless set to exactly `true`. Setting them in a single terminal session (not in `.env`) keeps them temporary.
- Keep `REVIEW_REGENERATE_ENABLED` off unless you accept that pressing **Reject** in Telegram makes a new paid image.
- Before turning publishing on, confirm that `FACEBOOK_PAGE_ID` is the page you intend.
- Never commit `.env`, `src/models/alembic.ini` or any token. Use placeholders in `.env.example`. A token that has been shared anywhere should be rotated.

## Features

- **Authentication:** registration, password login, 30-minute JWT access tokens, token revocation on logout.
- **Doctor profile:** one per account (the route name `companies` is a legacy name). Name, specialty, city, language, audiences, procedures, strengths, `designs_per_month` (1 to 10), an optional JPEG picture (up to 5 MiB) and an optional PNG logo.
- **Intake:** 13 permanent answers, asked once and re-asked every six months, and nine monthly questions, one row per month. The older monthly fields are still stored and still reach the planner for months saved before them. See [Intake](#intake-permanent-details-and-the-monthly-questions).
- **Egyptian occasions:** the holidays of one month, offered as suggestions on the intake screen (free, read only). A saved selection replaces the calendar for that month.
- **Content planning:** ideas and post types, `designs_per_month` items. The planner checks new ideas against earlier ones to avoid repeats (see [Planner](#planner-avoiding-repeated-ideas)).
- **Captions and design prompts:** one per idea, in the same order.
- **Image generation:** through OpenRouter, saved as candidates. The route generates every missing image of the batch; the function behind it accepts an optional `limit` that the route does not expose.
- **Image review:** regenerate one image once (optional text feedback on the API), then approve (store). Regeneration is limited and counted, see [Regeneration limits](#regeneration-limits).
- **Facebook scheduling:** preview, review-gated schedule, or direct post (see Safety).
- **Telegram review flow:** each post is sent to Telegram for approval as soon as its image is ready, with its scheduled time and three buttons: approve (publish at the scheduled time), publish now, reject. The buttons are labelled in Arabic.
- **Logo on designs:** an optional PNG logo is stamped on the top-left corner of generated designs.
- **Design gallery:** a read-only list of the designs made for the signed-in doctor.
- **Autopilot:** one run generates and schedules up to 10 posts for client-chosen times, with a monthly image budget. A run that needs attention can be resumed.
- **Read endpoints** for a client app: the profile with its permanent answers and refresh flag, the Egyptian occasions of a month, one month of intake with its ideas, and the design gallery. None of them makes a paid call.
- **Web app:** `studio-ui`, a React app in English and Arabic (right to left), see below.
- **Offline tests:** 63 unit tests that need no network and no PostgreSQL, see [Tests](#tests).

## Web app (studio-ui)

`studio-ui/` is a React + Vite + TypeScript app (English and Arabic, right to left). It talks to this backend through the Vite dev server, which forwards `/api` and `/auth`, so no CORS change is needed in development.

```bash
cd studio-ui
npm install
npm run dev        # http://localhost:5174
npm run build      # type-check and production build
npm run lint       # oxlint
```

Needs Node 20.19+ or 22.12+. The backend address defaults to `http://127.0.0.1:8000`; to change it, copy `.env.example` to `.env.local` and edit `VITE_PROXY_TARGET`.

Pages and routes:

- `/login`: sign in.
- `/`: dashboard. It sends a signed-in doctor with no profile to the intake wizard.
- `/start`: the intake profile wizard, 18 steps: specialty, cases seen, strengths, services, ideal patient, common questions, misconceptions, off limits, tone, on camera, admired doctors, clinic name and city, address, opening hours, prices, booking channels, credentials, designs per month, photo and logo.
- `/intake`: the monthly wizard, the nine questions, then the occasions picker and the offer validity date, then a paid **start planning** action.
- `/profile` and `/profile/edit`: profile view and edit.
- `/topics`: the two standing monthly lists (offers and confusing topics).
- `/plans`, `/plans/new`, `/plans/:runId`: autopilot runs, a new run, and one run with its posts.
- `/designs`: the design gallery, read only, with an approved or waiting badge per design. Regeneration lives on the run's post cards, not here.

The profile wizard keeps its answers in the browser (`studio_intake_profile_draft` in localStorage) until the review step, because a profile cannot be created without a photo: the review step saves the profile as multipart, then posts only the permanent questions the doctor touched. Anything that costs money (creating a plan with images, regenerating) sits behind a confirmation dialog that states the cost. Approval of posts stays in Telegram, not in the app.

The six-month banner (`RefreshBanner`) reads the profile itself and appears on the profile page and on the monthly wizard when `permanent_due` is true. It links to `/start?refresh=1` and can be dismissed for that page view.

*Not verified:* the build and the pages were tested against mock servers and the real backend only in part.

## Intake: permanent details and the monthly questions

The intake is two sets of questions. Both are saved with preserve-on-absent semantics: the request writes only the keys it actually contains, so a partial save, or a client that does not know about a field, never wipes an answer it did not mention. A question the doctor cleared on purpose arrives as an empty value and is cleared.

**Permanent details** live on `companies` and are asked once, then re-asked when the answers are older than six months (`PERMANENT_REFRESH_DAYS = 183` in `src/services/intake.py`). The 13 answers are `cases_seen`, `ideal_patient`, `common_questions`, `misconceptions`, `off_limits`, `tone` (`formal_scientific` or `simple_friendly`), `on_camera` (`yes`, `no` or `sometimes`), `admired_doctors`, `address`, `opening_hours`, `prices`, `booking_channels` and `credentials`. Every column is nullable, and NULL means "not answered", never an empty string. `permanent_answered_at` is stamped on every save.

- `POST /api/v1/companies/details` saves the keys it was given and answers with everything stored plus `permanent_answered_at`.
- `GET /api/v1/companies/` returns the same answers with `permanent_answered_at` and `permanent_due`. `permanent_due` is true when nothing was answered yet or the last save is six months old; the web app's banner reads it. Nothing blocks planning while the answers are stale.

**The nine monthly questions** live on `monthly_ideas`, one row per month (`month_start`, the first moment of the UTC month): `repeated_cases`, `standout_case`, `focus_service`, `new_offers`, `seasonal_angle`, `social_questions`, `guidance_changes`, `last_month_feedback`, `story_to_tell`. The same request also carries `occasions` (the doctor's selection for the month, or an empty list for "none this month") and `offers_valid_until`. `POST /api/v1/companies/monthly-ideas` writes only the keys sent, and answers with what is stored.

**The older monthly fields** are still part of the same row and still used: `doctor_offers` and `advice_and_matters_that_most_people_find_confusing` (two lists, up to 10 items each), `whats_new`, `offers_valid_until`, `key_message`, `changes_from_last_month`, `occasions`.

**Where the answers go.** `build_doctor_context` in `src/controllers/common.py` fills a `DoctorContext`. Two validators on that model render the blocks that `src/prompts/user.txt` places inside the profile: `<permanent_details>` with one bullet per answered question, and `<monthly_update>` with this month's answers. Both blocks are empty strings when nothing was answered, so a profile with no answers produces exactly the prompt the planner used before the questions existed. The monthly block uses the nine answers; when a month has none of them it falls back to `whats_new`, `key_message` and `changes_from_last_month`, so a month saved before the question set changed still reaches the planner. `offers_valid_until` is added to whichever set is used.

## Pipeline

```text
login -> doctor profile -> intake (permanent details + this month's questions)
   -> start_planning (ideas) -> captions + design-prompts
   -> design-images/generate-all -> (regenerate) -> store (approve)
   -> facebook-posts/schedule (live=true, future time)
   -> awaiting_review row -> review worker sends it to Telegram right away (3 per 30 seconds)
   -> Approve: publisher (only if enabled) posts at the scheduled time
      Publish now: publisher posts on its next tick
```

Each manual stage is its own API request. Autopilot runs the same steps from one request (see [Autopilot](#autopilot)).

## Tech stack

Python 3.12, FastAPI and Uvicorn, LangChain (text agents through OpenRouter), OpenRouter (images), SQLAlchemy async with PostgreSQL (psycopg), Alembic, Supabase Storage, PyJWT and pwdlib, httpx, `holidays` (Egyptian occasions), `uv` with a committed `uv.lock`. The tests use the standard library `unittest`; `pytest` is not a dependency.

## Local setup

```bash
git clone https://github.com/Mans404/AI_Content_Generation_Agent.git
cd AI_Content_Generation_Agent
uv sync --locked --no-install-project
```

1. **Database URL.** Copy `src/models/alembic.ini.example` to `src/models/alembic.ini` and set `sqlalchemy.url` (for example `postgresql+psycopg://USER:PASSWORD@HOST:5432/DATABASE`). The app and the migrations both read this file: `src/database/companies.py` opens it at import and raises `RuntimeError` when the URL is empty. A `DATABASE_URL` environment variable alone does not configure the app.
2. **Environment.** Create `.env` in the repository root (see below).
3. **Migrations:**
   ```bash
   uv run --no-sync alembic -c src/models/alembic.ini upgrade head
   ```
   `alembic -c src/models/alembic.ini heads` must print exactly one head. There are 32 revision files and the single head is `c3e5a7b9d1f2` (`add_permanent_and_monthly_questions`), which adds the permanent columns to `companies` and the nine monthly columns to `monthly_ideas`. Before it come, among others, the autopilot tables (`a1b2c3d4e5f6`), the optional doctor logo (`b7c8d9e0f1a2`), the intake fields (`a9f3c1e7d5b2`), the monthly occasions (`b2d4f6a8c0e1`) and `designs_per_month` (`c8d9e0f1a2b3`).
   `tzdata` is a dependency because Windows has no system time zone data and the monthly budget uses the `Africa/Cairo` calendar month.
4. **Storage.** Create a Supabase Storage bucket named `doctor-designs`. The code returns public object URLs, so the bucket must allow public reads. Do not upload private data.
5. **Working folder.** `src/main.py` mounts `./uploads` as static files, and `src/controllers/common.py` creates `uploads/Doctor_designs` and `uploads/company_designs` when it is imported. Start the API from the repository root and make sure the process can write there.
6. **Tests** (no database, no network):
   ```bash
   python -m unittest discover -s tests -t .
   ```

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
| `FACEBOOK_GRAPH_VERSION` | Optional, read by the review publisher only (default in `src/services/facebook_review_client.py`). The direct post route builds its URL with a fixed `v22.0` |
| `CORS_ORIGINS` | Comma-separated allowed browser origins. Default `http://localhost:5173,http://127.0.0.1:5173`. Setting it replaces the default list. No wildcard, credentials off |
| `AUTOPILOT_ENABLED` | `true` lets `python -m src.autopilot_worker` run. Anything else makes it log and exit |
| `REVIEW_FLOW_ENABLED` | `true` starts the Telegram sender and callback poller in the review worker |
| `REVIEW_PUBLISH_ENABLED` | With the flow flag, also starts the publisher loop (publishes approved posts at their scheduled time). Needs `FACEBOOK_PAGE_ID`, `FACEBOOK_PAGE_ACCESS_TOKEN`, `TELEGRAM_REVIEW_PAGE_ID` |
| `REVIEW_REGENERATE_ENABLED` | With the flow flag, also starts the regenerate loop for rejected posts (paid images, needs `OPENROUTER_API_KEY`) |
| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`, `TELEGRAM_REVIEWER_USER_ID` | Telegram bot, the one chat, and the one allowed reviewer (integer id) |
| `TELEGRAM_REVIEW_OWNER_ID` | UUID of the app user whose reviews are handled |
| `TELEGRAM_REVIEW_PAGE_ID` | Must equal `FACEBOOK_PAGE_ID` when publishing is enabled |

`TELEGRAM_REVIEW_OWNER_ID` is a routing value, not proof of anyone's Telegram identity: the sender claims only reviews whose `owner_id` is that UUID, and the callback poller ignores taps for any other owner. It must be the owner of the runs and posts you actually create. If a different account creates the run, its reviews are never claimed, so nothing arrives in Telegram and nothing is ever published. Config validation only checks that the value is a valid UUID.

`MODEL_NAME` and `TAVILY_API_KEY` appear in `.env.example` but no module reads them. The three text agents (`doctor_agent`, `caption_llm`, `design_prompt_agent`) each call a fixed `gpt-4o-mini` through OpenRouter; only the image agent reads a model variable (`DESIGN_IMAGE_MODEL`, default `google/gemini-2.5-flash-image`).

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

- **One review worker only.** Telegram allows a single poller per bot, and `ReviewRuntime.start` is idempotent so a second call inside the same process creates nothing.
- **One autopilot worker only**, as its own docstring states. At start it parks any run still marked `running` as `needs_attention`, since a paid step may have happened.
- Setting a flag for one terminal only (PowerShell):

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
| POST | `/api/v1/companies/` | Create or update the doctor profile (multipart; optional `logo` PNG, optional `city`) |
| GET | `/api/v1/companies/` | Read the profile with the permanent answers, `permanent_answered_at` and `permanent_due` (404 until it is created) |
| POST | `/api/v1/companies/details` | Save the permanent answers; only the keys sent are written |
| POST | `/api/v1/companies/monthly-ideas` | Save this month's intake (the nine questions, the two lists, occasions, offer validity); only the keys sent are written |
| GET | `/api/v1/companies/monthly-ideas` | Read one month of intake with the ideas generated in it (`month=YYYY-MM`, default this month) |
| GET | `/api/v1/companies/occasions` | The Egyptian occasions of one month (`month=YYYY-MM`, default this month), free |
| POST | `/api/v1/companies/start_planning` | Generate ideas and post types |
| POST | `/api/v1/companies/captions` | Generate captions |
| POST | `/api/v1/companies/design-prompts` | Generate design prompts (409 once images exist for the batch) |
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

Use the generated OpenAPI schema (`/docs`) for request and response details. The profile accepts a JPEG picture up to 5 MiB, an optional PNG logo, `designs_per_month` 1 to 10, and language `AR` or `EN`. A client that does not send `designs_per_month` gets the default 10, which replaces the stored value.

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

**Not built:** automatic resume. Resuming is a manual call, from the run page in the web app (`/plans/:runId`, button **Continue**, only for a `needs_attention` run) or from the API.

## Regeneration limits

Both ways of regenerating an image (the API route and **Reject** in Telegram) follow the same rule, recorded in one ledger before the paid call:

- **One regeneration per image**, counted across both ways. A second try on the same image returns 409 (API) or parks the review in `needs_attention` (Telegram), and nothing is generated or paid.
- **10 regenerations per month**, separate from the 10 initial images. Over the cap returns 409 (API) or parks the review (Telegram).
- **Refund only when the provider raises and returns no image.** Then the record is removed so the image can be tried again. An upload or database failure after an image was generated is not refunded, because the image was paid.
- An approved (stored) image cannot be regenerated, and nothing is recorded for it.
- The record is written before the call, so a crash after paying never gives a free second try.

`month_balance` (used by the run status) reports `regens` and `regen_cap`. The lock that makes this safe under parallel requests locks the user row (`FOR UPDATE`). No test in `tests/` exercises it under parallel requests (see [Tests](#tests)).

## Planner: avoiding repeated ideas

When you generate a plan, the planner gets the doctor's earlier ideas (the last 30) and checks the new ones against them in two steps:

1. **Word check** (free, offline): compares words and catches repeats and near-copies (`SIMILARITY_THRESHOLD = 0.5`).
2. **Embedding check:** catches an idea that says the same thing in different words. It sends the idea texts to the embeddings endpoint on OpenRouter (default `openai/text-embedding-3-small`, a fraction of a cent per plan) and flags pairs with cosine similarity of 0.70 or more. Nothing is stored and there is no migration. If the embedding call fails, the planner falls back to the word check alone.

If repeats are found, the planner asks for replacements once (one capped retry). The response can carry a `novelty_note` when something could not be fixed. This lowers repeats; it does not guarantee unique ideas. On a small paid test, the 0.70 threshold caught 8 of 13 paraphrased pairs and flagged 0 of 16 unrelated pairs, so some paraphrases still pass. *Not verified:* behavior on real long-term history.

## Logo on designs

The profile accepts an optional PNG logo (up to 2 MiB and 4000 by 4000 pixels). The pipeline stamps it on the top-left corner of generated designs: scaled to 10% of the image width, 3% margin. If most of the logo is hard to read against the image (contrast below 3.0), a thin outline is added around it. The stamping never raises: a missing logo or a failed fetch means the image is used as it is, and a paid image is never lost because of the logo. The stamp is applied before upload, in `generate-all`, in the API regenerate and in the Telegram regenerate, so stored files are the stamped ones. *Not verified:* the result on every kind of logo.

## Telegram review and approval

1. A scheduled post (`awaiting_review`) becomes a pending review as soon as it exists, so the image is ready. The review worker's sender (every 30 seconds, at most 3 reviews per tick, earliest scheduled first) posts the image to the configured chat with its scheduled time (Cairo time) and three buttons labelled in Arabic (approve, publish now, reject), then the full text. A stack of pending posts therefore arrives in small batches. Reviews waiting from before are sent when the worker starts.
2. Only the configured chat, the configured reviewer id and reviews owned by `TELEGRAM_REVIEW_OWNER_ID` can be acted on. A button on an older message is refused.
3. **Approve** marks the review `approved`; it is published at the scheduled time. **Publish now** marks it `approved` and moves the post's scheduled time to now (only if it was still in the future), so the publisher takes it on its next tick. **Reject** marks it `rejected`. A second tap on the same message is refused.
4. With publishing enabled, the publisher claims `approved` reviews whose scheduled time has come and posts the photo and caption to the page. With publishing off nothing is posted, and approved posts wait until a worker with publishing on runs. Outcomes: `published`, `failed` (Facebook refused), or `needs_attention` (uncertain result, never retried automatically because a duplicate is possible).
5. With regeneration enabled, a rejected review gets a new image and goes back to the queue. The limits in [Regeneration limits](#regeneration-limits) apply: one regeneration per image and 10 per month. When refused, the review goes to `needs_attention` and nothing is generated.
6. **Rate limits.** If Telegram answers 429, the client waits the `retry_after` it sends (at most 30 seconds) and repeats the call, up to 2 retries. After that it is treated as unreachable (the request was not processed, so the sender requeues it as before). Other errors are not retried.

## Database and storage

Main tables: `users`, `revoked_tokens`, `companies` (the doctor profile and the permanent answers), `monthly_ideas` (one row per month with the two lists, the older monthly fields and the nine questions), `ideas`, `design_image_generations`, `design_images`, `facebook_post_schedules`, `telegram_post_reviews`, and the autopilot tables (`autopilot_runs`, `autopilot_run_posts`, `autopilot_image_ledger`). The application does not create tables at startup, use Alembic. Images and profile pictures share the `doctor-designs` bucket and are served through public URLs.

The engine in `src/database/companies.py` is built for a Supabase session-mode pooler, which caps clients at 15:

```python
create_async_engine(
    database_url,
    pool_size=2,
    max_overflow=1,
    pool_pre_ping=True,
    pool_recycle=1800,
)
```

Each process holds at most 3 connections, so the API and the two workers together stay at 9 of the 15. `pool_pre_ping` and `pool_recycle=1800` drop connections the pooler has already closed, which a long-lived worker would otherwise hit as a dead connection. The same module rewrites a `postgresql://` URL to `postgresql+psycopg://` so the async driver is used. The URL is read from `src/models/alembic.ini`, not from an environment variable.

## Project structure

```text
src/
  main.py                 FastAPI app, CORS, static uploads, routers
  autopilot_worker.py     autopilot process (python -m src.autopilot_worker)
  review_worker.py        review process (python -m src.review_worker)
  review_runtime.py       review flags, config validation, loop supervisor
  prompt_loader.py        reads src/prompts/*.txt
  database/               async engine and session factory (pool settings)
  agents/                 ideas, captions, prompts, image generation
  controllers/            profile, overview, content, images, design_gallery, facebook, autopilot
  routes/                 the same areas as routers, assembled in companies.py
  schemas/                request and response models, DoctorContext
  services/               intake rules, occasions, month_window, storage, telegram_*, review_*,
                          autopilot_*, idea_novelty, idea_embeddings, logo_overlay, logo_stamp
  jwt/                    authentication
  models/                 ORM models, enums, Alembic
  prompts/                prompt templates (user.txt holds the intake blocks)
studio-ui/                React web app (npm run dev, port 5174)
tests/                    63 offline unit tests (unittest)
```

## Tests

`tests/` holds 63 unit tests written with the standard library `unittest`. They need no network and no PostgreSQL: the pieces that would need either are exercised through the small pure helpers they are built from, and the migration tests run against an in-memory SQLite.

```bash
python -m unittest discover -s tests -t .
# Ran 63 tests ... OK
```

They import the project's runtime dependencies (`pydantic`, `sqlalchemy`, `alembic`, `holidays`), so install them first (`uv sync` does it).

What they cover:

- `tests/test_intake_v2.py`: the permanent answers (absent keys keep their value, a cleared answer is sent empty), `permanent_due` at the six-month boundary, the rendered `<permanent_details>` and `<monthly_update>` blocks, the prompt placeholders, the request schemas, the model columns, the profile read reporting `permanent_due`, and the newest migration upgrading and downgrading on SQLite.
- `tests/test_intake_preserve.py`: the preserve-on-absent saves for the monthly row, the city field, the occasions helpers and their Arabic names, and the occasions migration.
- `tests/test_intake_fields.py`: the intake fields end to end at the schema and model level, the month window parsing, and the `a9f3c1e7d5b2` migration.

What they do not cover: there are no HTTP-level tests of the API, nothing runs against a real PostgreSQL, nothing calls OpenRouter, Telegram, Facebook or Supabase, and the two workers (autopilot and review) have no tests here.

## Known limitations

- No HTTP-level or integration tests, and no tests for the two workers. The behaviour against a real PostgreSQL, Telegram and Facebook is not covered by anything in `tests/`.
- Manual `generate-all` calls are not tied to the monthly image budget. Regeneration is limited separately (see [Regeneration limits](#regeneration-limits)), and the route does not pass the optional `limit` the controller accepts.
- The intake months are UTC months (`month_start`), while the image and regeneration budgets use the `Africa/Cairo` month.
- The six-month refresh is a banner only. Nothing stops planning with answers older than six months.
- No feedback on regeneration from Telegram (it generates again from the stored prompt).
- The Telegram review message for a post is sent once.
- The planner repeat check is not a uniqueness guarantee.
- Public storage URLs for images, including images not yet approved.
- A task or worker crash can leave paid images that are not recorded. Such runs are parked (`needs_attention`) and need a human decision (cancel, or resume, which never regenerates).
- The web app is a development build (`npm run dev`); there is no deployment setup. The backend CORS default lists the local dev origins only.

Use this project as a development backend and a human-reviewed workflow, not as an unattended medical publishing system.
