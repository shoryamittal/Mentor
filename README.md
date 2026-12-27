# Council of 23

A personal mentorship app for thinking through decisions, practicing mental models and turning lessons into actions. The 23 perspectives include Elon Musk, Bill Gates and Jensen Huang. The artwork and responses are interpretations. The people depicted have no affiliation with the app.

![Council chat on desktop](docs/council.png)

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
| Guide | Default on a fresh checkout | Scores topics locally and presents curated exercises. Works without a model or network. |
| Local AI | Stop the server, run `npm run setup:local`, then restart | Downloads an optional CPU runtime and [Qwen3 1.7B Q4_K_M](https://huggingface.co/unsloth/Qwen3-1.7B-GGUF) under Apache 2.0. The installer verifies the 1.11 GB model against a pinned SHA-256 digest. Allow 3 GB of disk space and at least 4 GB of free RAM. Shows the selected passage immediately, then publishes the application after validation. |
| OpenAI | Copy `.env.example` to `.env`, set `OPENAI_API_KEY` on the server, then restart | Uses JSON classification across the roster and validated responses from the configured model. API fees apply. Defaults to `gpt-4.1-mini`. |

An OpenAI key takes precedence. With no key, the server uses the installed local model unless `LOCAL_AI=off`. Local inference requires a prebuilt node-llama-cpp binary for the operating system and CPU. The first answer loads the weights and may take longer. Local jobs run one at a time. A timeout, full queue or invalid model response falls back to clearly labeled guide exercises. The installer downloads packages and weights separately so secrets, binaries and model weights stay out of Git.

## Try it

- Ask “How can I protect my focus from constant distractions?” in **Auto**. Inspect the selected framework and save the next 24-hour step.
- Type `@Bill`, `@elon-musk` or `@Jensen` to choose a mentor. Use **Roundtable** for three perspectives and a verdict. A mention selects the first seat.
- Open **Academy** for a lesson and its source. With an AI engine active, enter a goal to get an adapted example and exercise.
- Use **Daily 1%** to complete a practice and see the last seven days. The selection rotates through the roster by local calendar day.
- Record goals, setbacks and lessons in **Journal**. The server can recall a matching entry in a later chat. Toggle recall in workspace settings.
- Resume conversations in **History** and mark tasks done in **Action list**. Press Ctrl/⌘ K for a new chat.

## Study the sources

**Academy → Sources** lets you search by idea, work or mentor. The 92 checked passages cover four ideas per mentor and link to 73 distinct URLs. Select **Ask about this** to pin the reading in Direct mode. Open the book icon on a reply to see the publication type, locator, short search phrase and original link. Text highlighting depends on your browser and the source site. PDFs may require a manual search.

![Study a specific passage](docs/sources.png)

**Ask another mentor** carries over your question and clears the previous reading. Each speaker has a separate prompt, reasoning method, source and history filter. Roundtable passes the previous suggested action without its author's identity. The closing verdict combines the three exercises. If the match is indirect or generation fails, you still get a labeled exercise. **Test yourself** asks you to link an exercise to its idea and explains the answer. The daily practice cycles through all 92 readings.

**Further reading** searches a separate index of 1,050 publicly accessible pages at collection time. These include chapters, interviews, abstracts, organizational publications and secondary commentary. They are leads for independent study. Only the checked passages supply claims for answers. See the [coverage and methodology](docs/research.md) for the breakdown by person.

The app fits a lightweight source selector per mentor. The language model is used as supplied. It can apply a documented idea to a modern situation but cannot know a person's private thoughts or guarantee an authentic response.

## Data and privacy

This app is designed for personal use on a trusted server. A random HttpOnly cookie identifies the workspace for a browser. Clearing cookies loses the link to that workspace. Settings include a JSON export. Protect the database and backups as private documents. SQLite stores the text unencrypted in `data/council.sqlite` by default. Keep the data directory on persistent storage.

The Express server binds to loopback by default. Public hosting requires an authentication layer, TLS, appropriate data retention and cost controls. The optional `npm run cloud` command listens on all interfaces for an access-controlled preview. Do not expose a server carrying API credentials directly to the public.

Local and guide processing keep user content on the app server. In OpenAI mode the question, recent chat context and at most one relevant journal entry (when enabled) may be sent to OpenAI. A personalized lesson sends the learning goal. Deleting a journal item removes it from retrieval. Delete any conversations containing it separately. Stopping a request cancels local generation, but an external provider may already have processed a submitted request.

Each profile has a curated reading list, framework, source note, exercise and contemporary example. The search index contains metadata and selected keywords. Full texts stay with their publishers. Verify important claims against the cited work. AI responses can be wrong. Seek qualified advice for medical, mental health, financial or legal decisions.

## Code and checks

- React, TypeScript, Vite and self-hosted fonts in `src/`. Original generated illustrations live in `public/`.
- Express endpoints in `server/index.ts`. The app reads `GET /api/data` and `GET /api/catalog`, writes validated mutations through `POST /api/change` and calls `POST /api/chat/route`, `POST /api/chat` or `POST /api/lesson` for mentorship. Chat accepts JSON or streams updates when the client requests `application/x-ndjson`.
- `server/store.ts` seeds 23 mentor records, stores versioned workspaces and indexes entries with SQLite FTS5. Keyword matching uses stemming and relevance ranking. A transaction prevents a pending model reply from overwriting newer changes.
- `server/engine.ts` handles scoring, debate panels and model validation. The optional runtime in `local-ai/` uses constrained JSON generation. Only validated final answers are stored.

```sh
npx playwright install chromium
npm run check
npm audit
npm audit --prefix local-ai
```

The browser suite uses system Chromium when available, otherwise Playwright Chromium. The default tests exercise guide mode, SQLite, mocked OpenAI transport and desktop and phone flows. To check real local generation after setup and a build, run `npm run test:local` with no OpenAI key in the environment. Tests use separate in-memory databases.

### Extended checks

With the local model installed, `npm run test:roster` runs the same scenario for each mentor, then 23 individual domain questions. It prints source choices, generation flags, replies and exercises for review. This can take several minutes on CPU. Model output may vary by platform. Inspect the responses for relevance and attribution even when the automated checks pass.

To independently verify the short search phrases, install Python 3 and Poppler's `pdftotext`, then run the following in a virtual environment.

```sh
python -m pip install requests beautifulsoup4 lxml
python scripts/verify_sources.py
```

This contacts the original publishers. It reports inaccessible pages separately from missing phrases. One collection check found all 92 anchors. A later check found 87 online and received HTTP 403 for three Berkshire Hathaway PDFs covering the other five. The five matched the previously retrieved copies. Full source documents and private workspaces are excluded from this repository.
