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
| Local AI | Stop the server, run `npm run setup:local`, then restart | Downloads an optional CPU runtime and [Qwen3 1.7B Q4_K_M](https://huggingface.co/unsloth/Qwen3-1.7B-GGUF) under Apache 2.0. The installer verifies the 1.11 GB model against a pinned SHA-256 digest. Allow 3 GB of disk space and at least 4 GB of free RAM. Uses local routing and streams generated answers. |
| OpenAI | Copy `.env.example` to `.env`, set `OPENAI_API_KEY` on the server, then restart | Uses JSON classification across the roster and validated responses from the configured model. API fees apply. Defaults to `gpt-4.1-mini`. |

An OpenAI key takes precedence. With no key, the server uses the installed local model unless `LOCAL_AI=off`. Local inference requires a prebuilt node-llama-cpp binary for the operating system and CPU. The first answer loads the weights and may take longer. Local jobs run one at a time. A timeout, full queue or invalid model response falls back to clearly labeled guide exercises. The installer downloads packages and weights separately so secrets, binaries and model weights stay out of Git.

## Try it

- Ask “How can I protect my focus from constant distractions?” in **Auto**. Inspect the selected framework and save the next 24-hour step.
- Type `@Bill`, `@elon-musk` or `@Jensen` to choose a mentor. Use **Roundtable** for three perspectives and a verdict. A mention selects the first seat.
- Open **Academy** for a lesson and its source. With an AI engine active, enter a goal to get an adapted example and exercise.
- Use **Daily 1%** to complete a practice and see the last seven days. The selection rotates through the roster by local calendar day.
- Record goals, setbacks and lessons in **Journal**. The server can recall a matching entry in a later chat. Toggle recall in workspace settings.
- Resume conversations in **History** and mark tasks done in **Action list**. Press Ctrl/⌘ K for a new chat.

## Data and privacy

This app is designed for personal use on a trusted server. A random HttpOnly cookie identifies the workspace for a browser. Clearing cookies loses the link to that workspace. Settings include a JSON export. Protect the database and backups as private documents. SQLite stores the text unencrypted in `data/council.sqlite` by default. Keep the data directory on persistent storage.

The Express server binds to loopback by default. Public hosting requires an authentication layer, TLS, appropriate data retention and cost controls. The optional `npm run cloud` command listens on all interfaces for an access-controlled preview. Do not expose a server carrying API credentials directly to the public.

Local and guide processing keep user content on the app server. In OpenAI mode the question, recent chat context and at most one relevant journal entry (when enabled) may be sent to OpenAI. A personalized lesson sends the learning goal. Deleting a journal item removes it from retrieval. Delete any conversations containing it separately. Stopping a request cancels local generation, but an external provider may already have processed a submitted request.

Each profile has a curated reading list, framework, source note, exercise and contemporary example. These are selective summaries, not a searchable collection of original texts. Verify important claims against the cited work. AI responses can be wrong. Seek qualified advice for medical, mental health, financial or legal decisions.

## Code and checks

- React, TypeScript, Vite and self-hosted fonts in `src/`. Original generated illustrations live in `public/`.
- Express endpoints in `server/index.ts`. The app reads `GET /api/data`, writes validated mutations through `POST /api/change` and calls `POST /api/chat/route`, `POST /api/chat` or `POST /api/lesson` for mentorship. Chat accepts JSON or streams updates when the client requests `application/x-ndjson`.
- `server/store.ts` seeds 23 mentor records, stores versioned workspaces and indexes entries with SQLite FTS5. Keyword matching uses stemming and relevance ranking. A transaction prevents a pending model reply from overwriting newer changes.
- `server/engine.ts` handles scoring, debate panels and model validation. The optional runtime in `local-ai/` uses constrained JSON generation. Only validated final answers are stored.

```sh
npx playwright install chromium
npm run check
npm audit
npm audit --prefix local-ai
```

The browser suite uses system Chromium when available, otherwise Playwright Chromium. The default tests exercise guide mode, SQLite, mocked OpenAI transport and desktop and phone flows. To check real local generation after setup and a build, run `npm run test:local` with no OpenAI key in the environment. Tests use separate in-memory databases.
