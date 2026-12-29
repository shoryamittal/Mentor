# The Mentor Council

A personal mentorship app for thinking through decisions, practicing mental models and turning lessons into actions. The 24 perspectives include Elon Musk, Bill Gates, Jensen Huang and John D. Rockefeller. The artwork and responses are interpretations. The people depicted have no affiliation with the app.

![Council chat on desktop](docs/council.png)

## Publish with Vercel or Render

[Deploy on Vercel](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fshoryamittal%2FMentor) · [Deploy on Render](https://render.com/deploy?repo=https://github.com/shoryamittal/Mentor)

### Render · Generative AI
[Open the public app](https://the-mentor-council-ai.onrender.com). Ask a question immediately. The free Render service can take a minute to wake up. Questions use one shared CPU inference slot with space for two waiting requests. A roundtable runs each perspective in turn. When a question falls outside the reading, the service is busy, or a response fails validation, the app labels the curated exercise.

Render downloads [Liquid AI LFM2.5-350M Q4_K_M](https://huggingface.co/LiquidAI/LFM2.5-350M-GGUF) during the build. The installer checks the pinned revision and SHA-256. See the [LFM Open License](https://huggingface.co/LiquidAI/LFM2.5-350M-GGUF/blob/main/LICENSE) for commercial use terms. The browser downloads the interface, source catalog and small word models. The generative model stays on the server. The server conditions a completion on a checked reading, a short editorial sentence opening and learned vocabulary weights. The underlying language model is shared and has not been fine-tuned.

The browser stores the workspace. Generation sends your question or lesson goal, selected mentor and reading IDs, up to one previous question for that mentor, the prior proposed exercise in a roundtable, a selected answer and exercise when cross-examining, the worksheet when you request a critique and an optional journal excerpt to the same site. Journal sharing starts disabled, including for returning visitors. The app does not persist inference requests on Render. Imported books stay in the reader. Avoid submitting confidential data.

After a cold start, Render serves analytics and health checks independently of model initialization. The home page starts model warmup in the background. The first AI request can take longer while the model loads. The `modelState` field in `/healthz` shows `idle`, `loading`, `ready` or `unavailable`.

Run `npm ci --include=dev`, `npm run build:render` and `npm run start:render`. Port defaults to 10000. Use `npm run test:render` for the two viewport checks and `npm run test:render-roster` for 24 real HTTP completions. Run the roster on a fresh local process to stay inside the 25-request limit. Set PORT for the roster or APP_URL for the browser checks to use another address. Run `npm run test:render-flows` for streaming, cross-examination and private reading and `node tests/touch.mjs` for touch gestures on the local service. Use `node tests/duel-cycle.mjs` to simulate 24 days in a 320-pixel browser and check both options in each duel. The readiness endpoint is `/healthz`. On Linux, `npm run test:pressure` starts an isolated loopback server for cancellation, overload and privacy checks. Run `npm run test:endurance` to evaluate all 120 openings on one model instance.

### Private audience dashboard on Render

Open [Analytics](https://the-mentor-council-ai.onrender.com/analytics) and enter the value of `ANALYTICS_ADMIN_KEY` from the service’s **Environment** page in Render. Only share it with people who should see reports. The dashboard keeps the supplied key in memory until sign-out or reload. Rotate the key in Render and redeploy if needed.

- The date range controls the chart, rankings, daily table and CSV. Select a day to see its unique browser counts by feature. The visible dashboard updates every minute and when you return to its tab. Use Refresh for an immediate update. Counts use UTC and today is partial.
- **Visitors** counts consenting browser IDs once per day. **Returning** counts browsers with an earlier recorded day. **Back from prior day** divides the overlap by yesterday’s visitors. The feature breakdown shows how often browsers active on a feature returned to the site the next day. Each day of use counts separately, and the current day is excluded from that denominator. This is observational data.
- Consent is optional. Users can turn it off in workspace settings. Do Not Track and Global Privacy Control override permission. Clearing storage, switching browsers or returning after 90 days of inactivity can create a new visitor. Counts are estimates and there is no historical backfill.
- The Render client sends a random visitor ID, a fixed event label, a random receipt ID and the event time to the same origin. Pending events retry in the browser for up to 24 hours. No questions, answers, notes, book text, search terms, page URLs or mentor names are included. The store holds a keyed digest with the most recent activity date and that day's feature flags plus separate daily totals. These expire after 90 days. Retry receipts and recent daily flags expire after 48 hours of inactivity. Request processing includes in-memory IP rate limiting. Hosting infrastructure can keep its own logs.
- The live service uses an internal, same-region Render Key Value instance separate from the app. The live service creates verified, encrypted daily backups in a private Vercel Blob store, with extra copies when activity changes. Daily backups expire at the first UTC midnight after seven full days. An empty store automatically recovers the latest usable copy. Render also replays pending events from web process memory after a store restart. Losing both server copies can require the browser to return within 24 hours. Events can be lost if all copies disappear before the next backup. See [recovery, scheduling and limits](docs/analytics-backups.md). Analytics failures do not block chat.
- For another deployment, set `ANALYTICS_REDIS_URL` to the private Redis or Valkey connection URL. Set `ANALYTICS_ADMIN_KEY` and `ANALYTICS_SALT` to independent random secrets of at least 32 characters in Render before deploying. Keep the salt stable across deploys. The repository contains no production values. Static and personal builds do not collect usage.
- After `npm run build:render`, run `node tests/analytics.mjs` with a local Redis or Valkey instance. Set `TEST_REDIS_PORT` for a loopback port other than 6379. The integration test creates a random namespace and cleans up its own data. Run `npm run test:analytics-startup` with the same loopback port to verify independent startup, sign-in, temporary gateway error recovery and logout using an ephemeral owner key and database 12.

### Vercel · Guide
The included `vercel.json` builds a static Guide edition with `npm run build:static`. Serve the contents of `dist-static/` over HTTPS. The browser loads all trained word models, references and lessons. It runs routing, the roundtable, exercises and journal matching locally. No API key, external database or inference service is used. Each browser stores its own unencrypted workspace in local storage on that origin. Export it from settings before clearing browser data or moving to a new address. Avoid shared browser profiles for sensitive notes.

Use `npm run check:static` to build and run the desktop and phone tests for this edition. These tests also check for unexpected network requests. For generative replies, personalized lessons and SQLite storage, use the Node edition below.

## Run locally

Install Node.js 24.5 or newer and npm. Run the following from the project directory.

```sh
npm ci
npm run build
npm start
```

Open [localhost:3000](http://localhost:3000). For development, use `npm run dev` and refresh the page after frontend changes. The production build is served by Express. No separate database server is required.

### Choose a response engine

| Engine | Setup | How it works |
| --- | --- | --- |
| Guide | Default on a fresh checkout | Scores topics locally and presents curated exercises. Uses the bundled small models without network access. |
| Local AI | Stop the server, run `npm run setup:local`, then restart | Downloads an optional CPU runtime and [Qwen3 1.7B Q4_K_M](https://huggingface.co/unsloth/Qwen3-1.7B-GGUF) under Apache 2.0. The installer verifies the 1.11 GB model against a pinned SHA-256 digest. Allow 3 GB of disk space and at least 4 GB of free RAM. Shows the selected passage immediately, then publishes the application after validation. |
| OpenAI | Copy `.env.example` to `.env`, set `OPENAI_API_KEY` on the server, then restart | Uses JSON classification across the roster and validated responses from the configured model. API fees apply. Defaults to `gpt-4.1-mini`. |

An OpenAI key takes precedence. With no key, the server uses the installed local model unless `LOCAL_AI=off`. Local inference requires a prebuilt node-llama-cpp binary for the operating system and CPU. The first answer loads the weights and may take longer. Local jobs run one at a time. A timeout, full queue or invalid model response falls back to clearly labeled guide exercises. The installer downloads packages and weights separately so secrets, binaries and the base Qwen weights stay out of Git.

## Try it

- Pick a goal on your first visit to meet a starter group of three. Accepting the challenge creates a 24-hour task and counts as day one. Skip to start on your own. Existing workspaces can continue where they left off.
- Open **Daily Duel** on the Council home screen for one decision with two possible approaches. Your starter goal sets the first matchup. Each choice earns 10 XP once per local date. Preview the other approach, inspect either reading, save an action, or download an optional reminder for tomorrow. The reminder is a single calendar event with a link back to the site. Open the file to add it to your own calendar.
- On a later visit, review your previous move or skip straight to the next decision. The 24 scenarios advance as you play. **Progress → Your mentor collection** shows your chosen perspectives, past moves and self-reported results. These editorial exercises stay in your workspace and need no inference calls.
- Press **Ctrl/⌘ K** to search the mentors, books and passages, open a worksheet, start a Roundtable or log a reflection. The mobile dock and horizontal swipes move between the five main sections.
- Pick a situation in **Council chat**, edit the question and press Send. Type `@Bill`, `@elon-musk` or `@Jensen` to choose a mentor. In **Roundtable** a mention selects the first seat. Swipe across the responses on mobile. **Cross-Examine** lets you edit a challenge before the two other seats respond using their original readings. The tension bar compares editorial priorities and shared reading tags. It does not measure the real people's opinions.
- Open **Pending Commitments** to examine an unfinished step with a mentor-specific prompt. Record the obstacle and a revised plan in **Journal**. A check-in leaves the original action open. Resume conversations in **History** and mark tasks done in **Action list**.
- Try **Academy → Frameworks Lab**. Score an offer, allocate risk, pair three possible failures with guardrails, sort concerns by control, or rebuild an idea from first principles. Tap or drag to move a concern. Save and reopen a canvas or send it to its lead mentor for critique. These are educational adaptations. **Constellation** connects readings with shared topics and shows domain peers.
- In **Daily 1%** choose 5, 15 or 30 cards. Swipe or use the arrow keys to move, Space to reveal an exercise, S to save and C to complete. Completions advance a 120-reading cycle. The timer runs for 60 seconds. **Ask Mentor Deeper** pins the reading.
- **Progress** shows the last 365 days, six practice domains and your searchable Playbook. One missed date per streak is protected without crediting an active day. A card earns 10 XP, a completed action 20 and a saved canvas 30. Editing a saved canvas keeps its original credit. Ranks advance at 50, 250, 750 and 2,000 XP.
- Use **Listen to Briefing** on a daily card or verdict with a browser that supports Web Speech and an installed English voice. Playback uses local voices only. **Share Card** renders a 1080 × 1920 story or 1080 × 1080 square locally for a daily reading, verdict or streak. Review the preview before sharing. Copying requires clipboard permission in a secure context. Download works independently.

## The 38 Letters

Open **Academy → 38 Letters** or start from John D. Rockefeller’s profile. Each letter has a short original study note, a reflection question and a source link. The reader remembers your place in this browser. Each study note is paired with a different verified extract from Rockefeller’s 1909 memoir and a link to its chapter. You can open your own numbered text file (up to 4 MB) or DRM-free EPUB (up to 16 MB, with up to 12 MB of chapter markup) for side-by-side reading. The reader supports numeric, Roman and English number headings through 38. Search works within the notes, memoir extracts and any opened copy. Its text stays in memory until you leave the reader.

![Reading guide with chapter navigation and progress](docs/letters.png)

The [2021 edition](https://openlibrary.org/books/OL50534999M) is attributed to Rockefeller. Its individual letters could not be matched to archival originals. The guide follows [Bookey’s chapter sequence](https://www.bookey.app/book/the-38-letters-from-j-d-rockefeller-to-his-son) and excludes that material from training. Neither the book text nor a facsimile is included. The separately edited correspondence [Dear Father/Dear Son](https://openlibrary.org/books/OL1083998M) was published in cooperation with the Rockefeller Archive Center. Rockefeller’s model and five cited lessons use [his 1909 memoir](https://www.gutenberg.org/cache/epub/17090/pg17090-images.html).

## Study the sources

**Academy → Sources** lets you search by idea, work or mentor. The 120 checked passages cover five ideas per mentor and link to 89 distinct URLs. Select **Ask about this** to pin the reading in Direct mode. Open a citation to see a short exact excerpt, locator, highlighted search phrase and original link. **Pin to Direct Chat** starts a focused conversation. Text highlighting depends on your browser and the source site. PDFs may require a manual search.

![Study a specific passage](docs/sources.png)

**Ask another mentor** carries over your question and clears the previous reading. Each speaker has a separate prompt, reasoning method, source and history filter. Roundtable passes the previous suggested action without its author's identity. The closing verdict combines the three exercises. If the match is indirect or generation fails, you still get a labeled exercise. **Test yourself** asks you to link an exercise to its idea and explains the answer. The daily practice cycles through all 120 readings.

**Further reading** searches a separate index of over 19,000 links including metadata from publisher feeds and library databases. Some works require separate access. The number of URLs differs from the number of distinct works. These include chapters, interviews, abstracts, organizational publications and secondary commentary. They are leads for independent study. Only the checked passages supply claims for answers. See the [coverage and methodology](docs/research.md) for the breakdown by person.

**Training sources** lists the selections used to build each mentor’s word model. Filter by mentor to see the number of sources, words and training examples. The models learned from attributed material including essays, letters, speeches, speaker turns, translations and coauthored work. Each model helps select a reading and ranks words from that reading for the generator. Qwen and OpenAI retain their original base weights.

Coverage varies widely. The collection falls short of 1,000 verified references per mentor. Frankl has only one training page, with two translated excerpts. Word associations and editorial reasoning prompts cannot reproduce someone’s private thoughts. The source applies to the documented principle. The example and next step are interpretations.

## Data and privacy

The Node edition is designed for personal use on a trusted server. A random HttpOnly cookie identifies the workspace for a browser. Clearing cookies loses the link to that workspace. Settings include a JSON export. Protect the database and backups as private documents. SQLite stores the text unencrypted in `data/council.sqlite` by default. Keep the data directory on persistent storage.

The personal SQLite server binds to loopback by default. Public hosting requires an authentication layer, TLS, appropriate data retention and cost controls. The optional `npm run cloud` command listens on all interfaces for an access-controlled preview. Do not expose a server carrying API credentials directly to the public.

In the personal Node edition, local and guide processing keep user content on the app server. In OpenAI mode the question, recent chat context and at most one relevant journal entry (when enabled) may be sent to OpenAI. A personalized lesson sends the learning goal. Deleting a journal item removes it from retrieval. Delete any conversations containing it separately. Stopping a request cancels local generation, but an external provider may already have processed a submitted request.

Each profile has a curated reading list, framework, source note, exercise and contemporary example. The search index contains metadata and selected keywords. Full texts stay with their publishers. Verify important claims against the cited work. AI responses can be wrong. Seek qualified advice for medical, mental health, financial or legal decisions.

## Code and checks

- React, TypeScript, Vite and self-hosted fonts in `src/`. Original generated illustrations live in `public/`.
- Express endpoints in `server/index.ts`. The app reads `GET /api/data` and `GET /api/catalog`, writes validated mutations through `POST /api/change` and calls `POST /api/chat/route`, `POST /api/chat` or `POST /api/lesson` for mentorship. Chat accepts JSON or streams updates when the client requests `application/x-ndjson`.
- `server/store.ts` seeds 24 mentor records, stores versioned workspaces and indexes entries with SQLite FTS5. Keyword matching uses stemming and relevance ranking. A transaction prevents a pending model reply from overwriting newer changes.
- `server/engine.ts` handles scoring, debate panels and model validation. The optional runtime in `local-ai/` uses constrained JSON generation. Only validated final answers are stored. Personalized Academy lessons also check that the selected mentor’s reading remains the evidence boundary: unsupported numerical claims, off-topic examples and known contradictions fall back to the curated lesson. These are heuristic checks, not proof that generated advice is correct.

```sh
npx playwright install chromium
npm run check
npm audit
npm audit --prefix local-ai
```

The browser suite uses system Chromium when available, otherwise Playwright Chromium. The default tests exercise guide mode, SQLite, mocked OpenAI transport and desktop and phone flows. To check real local generation after setup and a build, run `npm run test:local` with no OpenAI key in the environment. Tests use separate in-memory databases.

### Extended checks

With the local model installed, `npm run test:roster` runs the same scenario for each mentor, then 24 individual domain questions. It prints source choices, generation flags, replies and exercises for review. This can take several minutes on CPU. Model output may vary by platform. Inspect the responses for relevance and attribution even when the automated checks pass.

To independently verify the short search phrases, install Python 3 and Poppler's `pdftotext`, then run the following in a virtual environment.

```sh
python -m pip install requests beautifulsoup4 lxml
python scripts/verify_sources.py
python scripts/check_memoir.py
```

This contacts the original publishers. The release check matched all 120 search phrases and their excerpts across 89 URLs. The script reports inaccessible pages separately from missing phrases. Pages can change and servers may block automated requests. Verify the speaker and the interpretation by reading the surrounding text.

### Reproduce or extend training

The repository includes trained parameters and the [source manifest](training/manifest.json). The app runs without Python. Training and evaluation require Python 3.11 or newer, NumPy and the pinned text snapshots. Online retrieval also requires Poppler. Use a virtual environment.

```sh
python -m pip install -r scripts/requirements.txt
python scripts/test_extract.py
npm run train -- --only jensen-huang --fetch
```

Use only sources you have permission to process. The optional `--fetch` flag retrieves missing pages listed in the manifest and applies the recorded extraction rule. It stops on an inaccessible page or a changed digest. Check the publisher, byline, speaker boundaries and extracted text before updating a record. Historical snapshots may no longer be obtainable. Full texts are excluded from Git. The default ignored cache is `training/cache/<sha256>.txt`, with one normalized UTF-8 selection per file. Use `--cache` to select a different directory.

With all pinned snapshots present, rebuild and score every model.

```sh
npm run train
npm run evaluate
node scripts/report.mjs
npm run check
```

Evaluation reconstructs the data split and checks the shipped quantized matrices on held-out windows. The [research report](docs/research.md) explains the split, results and limitations. A successful evaluation measures word prediction. Advice and interpretation still require human review.
