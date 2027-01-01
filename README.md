# Meowd 🐾

**Read the room in 60 seconds.**

Meowd is a live, cat-powered check-in board for workshops, user interviews and retrospectives. The facilitator opens a board and shares a link or QR code; participants pick the cat that matches how they feel, add a short caption, and watch themselves appear on the shared wall in real time — every cat generated and captioned by the [Cataas](https://cataas.com) API.

For training days and workshops, the **Before → After** flow runs an opening and a closing check-in on the same board, then pairs each person’s two cats side by side so the facilitator can see how the same room moved. The comparison is read-only and opens from the public board link too, so the same view works on a projector without host controls.

Built by **Muhammad Amiruddin Bin Zulkifli** for the Netizen eXperience *Purrfect Pitch*.

[![CI](../../actions/workflows/ci.yml/badge.svg)](../../actions/workflows/ci.yml)

> **Live app:** [meowd.onrender.com](https://meowd.onrender.com) · **Pre-seeded demo wall:** [meowd.onrender.com/board/DEMO](https://meowd.onrender.com/board/DEMO) · **Source:** [github.com/Amirue/meowd](https://github.com/Amirue/meowd)

![Meowd landing page](docs/screenshots/landing.png)

| Host wall (live) | Participant check-in (phone) |
| --- | --- |
| ![Host wall with live check-ins](docs/screenshots/host-live.png) | ![Participant previewing their cat on a phone](docs/screenshots/join-mobile.png) |

| Mood-chip filter on the wall | Cat spotlight |
| --- | --- |
| ![Filtering the wall to one mood](docs/screenshots/host-filter.png) | ![Spotlight on one cat](docs/screenshots/host-spotlight.png) |

| Before → After comparison (host) | Same person, before and after (phone) |
| --- | --- |
| ![Host comparing the same people's before and after cats](docs/screenshots/host-compare.png) | ![A participant seeing their before and after cats](docs/screenshots/join-shift-mobile.png) |

| Public board comparison (no host key needed) |
| --- |
| ![The public DEMO board's Before → After view with five paired people](docs/screenshots/board-demo-compare.png) |

---

## The problem

The first five minutes of a workshop, user interview or retrospective are the most expensive. Cameras stay off, nobody wants to speak first, and a standard poll in the chat gets two responses out of twelve. The facilitator has to guess the energy in the room — and in user research, those first minutes decide whether a participant feels safe enough to be honest.

## The product

**Meowd** turns a mood check-in into a 20-second, low-stakes, visual moment:

1. **Host** opens a board with one prompt (e.g. *"How are you arriving today?"*), shares the link or QR code on the big screen.
2. **Participant** joins from a phone — no account, no app. Picks one of eight moods, adds an optional caption, shuffles until the cat feels right, and sends it.
3. **Everyone** sees the cats land on the live wall. A **room pulse** summarises the moods so the facilitator can read the room at a glance, then start the real conversation.

**Who it's for:** UX researchers, facilitators, agile coaches, team leads and lecturers running sessions for 4–30 people (primarily remote or hybrid); and the participants who want to contribute without having to find the perfect words.

**What's in the MVP**

- Landing page with a live demo wall and "join with a code".
- Create a board from five prompt templates: Check-in, Retro, Session pulse, Custom, **Before → After**.
- Host console: big-screen wall, QR + join link with copy button, **mood-chip filter** (click a pulse chip to spotlight that mood; hover to preview), **cat spotlight** (click any card for a large view; ← → browse matching cats, Esc closes), **Just in** badge + arrival toast for live check-ins, **Present mode** (the Present button or `F` hides the chrome for a projector; `Esc` exits), **New prompt** with prompt idea chips (starts a fresh round, archives earlier cats), **Close / Reopen board**, and a full-width scan-to-join splash while the wall is empty.
- **Before → After** (one board, two rounds): pick the Before → After template, run the opening check-in, then **Start after check-in** with the same QR code and link. Phones still open on the success screen switch to the after prompt on their own, prefilled from that person’s first answer. The comparison pairs each person’s opening and closing cat side by side, labels the mood shift (or “stayed”), shows a before/after room pulse, and lists who answered only before or only after.
- **The comparison is on the public live board too.** From round 2, `/board/:code` shows an **After wall / Before → After** switch (any two-round board gets **Wall / Compare rounds**). It is read-only, needs no host key, updates live, and `?view=compare` is a shareable deep link. The host console has the same view as **Compare before → after** in its host bar.
- Participant flow: name → mood (8 options) → optional caption → live Cataas preview → shuffle → send → success screen with **Edit my cat**. In a later round the success screen shows that person’s before and after cats together.
- Live updates over Server-Sent Events with automatic polling fallback — on the wall, the comparison and the participant’s phone, so a new round reaches open tabs.
- Pre-seeded `DEMO` board with a complete two-round story: the same five people check in before a session (round 1) and again after it (round 2, the default wall) — five paired cats, three mood shifts and two who stayed. `/board/DEMO` opens the after wall and `/board/DEMO?view=compare` opens the comparison. Recreated on every boot, so it is never empty.
- Graceful degradation when Cataas is slow or down: hand-picked cats per mood, timeouts, one retry, a tested fallback tag per mood, server-side image cache, and a hand-drawn SVG placeholder as the last resort.

**Deliberately out of scope for the MVP** (see [Roadmap](#roadmap)): accounts, persistent team workspaces, analytics over time, custom mood packs, Slack/Teams/Miro embeds, native apps, billing.

---

## How Cataas powers Meowd

Cataas is not a sticker on top of a form — it is the rendering engine for every participant's expression.

| Mood | Hand-picked cats (tried first) | Fallback tag pool → fallback (cats found) |
| --- | --- | --- |
| Happy 😸 | 8 curated cat IDs | `happy` (8) → `cute` (100+) |
| Excited 🤩 | 8 curated cat IDs | `excited` (2) → `silly` (31) |
| Curious 🧐 | 8 curated cat IDs | `curious` (3) → `thinking` (3) |
| Chill 😌 | 8 curated cat IDs | `chill` (4) → `relaxed` (2) |
| Sleepy 😴 | 8 curated cat IDs | `sleepy` (56) → `tired` (10) |
| Confused 🙀 | 8 curated cat IDs | `confused` (11) → `derp` (5) |
| Grumpy 😾 | 8 curated cat IDs | `grumpy` (5) → `angry` (25) |
| Overwhelmed 😵‍💫 | 8 curated cat IDs | `screaming` (3) → `shocked` (7) |

*Tag pools are deliberately uneven — the whole Cataas library is ~2,200 community-tagged cats, and `happy` has 8 while `excited` has 2. That's why each mood first tries its own hand-picked cats (each one visually checked and live-tested on 1 Jan 2027) and only falls back to tag pools if those fail. Tag counts checked live against `/api/cats?tags=<tag>&limit=100` on 29 December 2026.*

**Endpoints used**

| Endpoint | What we use it for |
| --- | --- |
| `GET /cat/{id}/says/{text}?json=true&width=640&height=640&fit=cover&fontSize=40&fontColor=white&fontBackground=%23000000` | Primary: renders a hand-picked mood cat with the participant's caption. Returns `{ id, tags, url, mimetype }`; we keep `id` and the exact rendered `url`. |
| `GET /cat/{tag}/says/{text}?json=true&width=640&height=640&fit=cover&fontSize=40&fontColor=white&fontBackground=%23000000` | Fallback when the pinned cats are unavailable: renders a cat from the allowlisted mood tag pool. |
| `GET /cat/{id}?json=true...` / `GET /cat/{tag}?json=true...` | Same, for check-ins with no caption. |
| `GET /api/cats?tags=<tag>&limit=100` | Used during research to verify each allowlisted tag actually has cats (the API returns `[]` for unknown tags while `/cat/{tag}` returns 404). Also used to audit the library while picking the hand-picked cats. |
| `GET /cat/{id}/says/{text}?json=true` (one-off) | Used to live-verify all 64 hand-picked cats on 1 Jan 2027 before pinning them. |

**Why the integration is built the way it is**

- **No free-form tags — hand-picked cats first.** Cataas is a finite, community-tagged library (~2,200 cats; `happy` has 8, `excited` has 2, and the open vocabulary includes NSFW labels), so the look of a "happy" tag cat isn't guaranteed. The browser only ever sends a *mood id*; for each mood [`shared/moods.ts`](shared/moods.ts) holds 8 hand-picked cat IDs that visibly match the mood. The server requests one of those first, walking a per-mood cycle with a random start so all 8 are used before any repeat (held in memory; restarting the service resets the cycle). A room of 20–30 people in one mood therefore cycles through the same 8 cats about three times over, and different captions still produce different cards. Only if the pinned cats fail does it drop to the allowlisted tag pools, each with a tested fallback. `/api/tags` is never exposed to the client.
- **Stable cats.** A random image URL changes on every request. We request `json=true`, store the returned cat `id` and rendered `url` with the check-in, download the rendered image once, and serve it from our own content-addressed `/media/<hash>.jpg` URL. The cat a participant sees is the cat every viewer sees, on every refresh.
- **Caching & resilience.** Rendered images are cached on disk and served with `Cache-Control: immutable`. Outbound requests have timeouts (3.5 s metadata / 6 s image). The server tries up to two pinned cats, then the primary tag (one retry on 5xx/network errors; 4xx skips straight to the fallback tag), then the fallback tag, and after that draws a local SVG placeholder. A Cataas outage never blocks a check-in or breaks a live board.
- **No GIF dependency.** `/cat/gif` is listed on the Cataas homepage but returned HTTP 500 during research (29 Dec 2026). Meowd uses static renders only.
- **Preview tokens.** "Shuffle cat" calls `POST /api/previews`; the rendered cat is cached server-side and referenced by a short-lived, opaque `previewToken`. Submitting with that token reuses the exact cat the participant approved; if the caption or mood changed in the meantime, the server transparently resolves a fresh one.

---

## Architecture

```
 Participant (phone)  ──┐                        ┌──► Cataas API
                        ├──►  Node 24 + TypeScript service  ──┤    /cat/{id}/says/{text}?json=true  (hand-picked cat)
 Host / big screen   ──┘      • REST API + SSE            │    /cat/{tag}/says/{text}?json=true (allowlisted fallback)
                              • serves React build        │    (timeouts, retry, fallback tag)
                              • SQLite (node:sqlite)      └──► disk image cache  ──► /media/<hash>
                              • preview cache (memory)            (served immutable)
```

**Stack**

| Layer | Choice |
| --- | --- |
| Front end | React 19, TypeScript, Vite 8, React Router 7, `qrcode` · hand-written CSS (no UI framework) |
| Back end | Node.js 24+, TypeScript run natively (no build step), Express 5, Zod 4 |
| Data | SQLite via Node's built-in `node:sqlite` (WAL mode, file or `:memory:` in tests) |
| Realtime | Server-Sent Events (`board-updated` carries a version; client refetches the board) + 2.5 s polling fallback |
| Media | Rendered cat images cached on disk under content-hash filenames, served via `/media/:file` |
| Tests | Vitest + Supertest (45 tests: Cataas client, media store, rate limiter, demo seeding, API integration incl. before/after pairing, SSE) |
| CI | GitHub Actions — typecheck, ESLint, tests, production build |
| Hosting | Render free web service (single service: API + static build), `/healthz` health check |

### Project layout

```
meowd/
├─ shared/                 # Used by both server and browser
│  ├─ moods.ts             # Curated mood catalogue: hand-picked Cataas cat IDs, allowlisted tag pools, fallback tags, tints, emoji
│  ├─ prompts.ts           # Check-in / Retro / Session pulse / Custom / Before → After templates
│  ├─ schemas.ts           # Zod validation shared by API and client hints
│  └─ types.ts             # Public API shapes
├─ server/
│  ├─ index.ts             # Entry: env, store, media, server, demo seeding, graceful shutdown
│  ├─ app.ts               # createApp({ store, media, cataas, ... }) — all routes, SSE, limits
│  ├─ db.ts                # SQLite schema + Store
│  ├─ cataas.ts            # Defensive Cataas client
│  ├─ media.ts             # Content-addressed media cache + fallback SVG illustration
│  ├─ demo.ts              # Seeds/refreshes the DEMO board on boot
│  ├─ codes.ts             # Board codes (no I/O/0/1), host keys, public ids
│  └─ rateLimit.ts         # In-memory sliding-window limiter
├─ src/
│  ├─ pages/               # Landing, CreateBoard, Join, Board, Host, NotFound
│  ├─ components/          # BoardView, CompareView, CatCard, Pulse, QrCode, CopyButton, Chrome, Logo
│  ├─ lib/                 # api.ts, useBoard.ts (SSE + polling), storage.ts
│  └─ styles.css
├─ tests/                  # Vitest suites
├─ docs/                   # PRD.md, architecture.md, demo-script.md, screenshots/
├─ render.yaml             # Render blueprint
└─ .github/workflows/ci.yml
```

Product requirements, personas, acceptance criteria and the validation plan live in [`docs/PRD.md`](docs/PRD.md). Deeper detail — data model, request flows, failure modes, security, scale path — is in [`docs/architecture.md`](docs/architecture.md).

### API

| Method | Route | Purpose |
| --- | --- | --- |
| `GET` | `/healthz` · `/api/health` | Health check for Render / uptime monitors |
| `POST` | `/api/boards` | Create a board `{ prompt, template }` → `{ code, hostKey, board }` |
| `GET` | `/api/boards/:code` | Public board state (current round's check-ins + mood counts) |
| `GET` | `/api/boards/:code/host` | Same, requires `x-host-key` (unlocks host console) |
| `POST` | `/api/boards/:code/round` | Host only: `{ prompt }` → new round, fresh wall, earlier rounds and their prompts archived |
| `POST` | `/api/boards/:code/status` | Host only: `{ status: "open" \| "closed" }` |
| `GET` | `/api/boards/:code/compare` | Read-only before/after comparison for anyone with the board link (`?before=&after=`, defaults to round 1 vs the current round; 400 for invalid / same / future rounds). Pairs each person’s two rounds by browser token, never returns the token |
| `GET` | `/api/boards/:code/events` | SSE stream: `hello` then `board-updated` events |
| `POST` | `/api/previews` | `{ moodId, caption }` → `{ previewToken, imageUrl, ... }` (rate-limited) |
| `POST` | `/api/boards/:code/participants` | `{ token, name, moodId, caption, previewToken? }` → upsert check-in; the response also includes `previous`, that browser’s check-in from the most recent earlier round |
| `GET` | `/media/:file` | Cached rendered cat / placeholder image (immutable cache headers) |

**Privacy & safety notes:** the client-held `token` is never returned on public endpoints (only a separate random public participant id is); before/after pairs are matched by that token on the server, and the comparison response uses only random public ids. The comparison is readable by anyone with the board link, the same audience as the public wall, and shows only the two rounds being compared. Host actions (unlock host console, start a round, close/reopen) still require the per-board `hostKey`; all text is trimmed, control-character checked and length-limited (name ≤ 24, caption ≤ 60, prompt ≤ 100); previews are rate-limited per IP (150 / 10 min by default — enough for a room of ~50 sharing one venue Wi-Fi IP); no cookies, no accounts, no third-party scripts. Boards expire after 24 hours.

The one deliberate omission: **host authorisation for the host console is a per-board key stored in the browser**, not a user account. That keeps the MVP account-free; team workspaces + SSO are the natural next step.

---

## Run it locally

**Prerequisites:** Node.js **24+** (uses native TypeScript execution and `node:sqlite`), npm. No API keys or `.env` needed.

```bash
npm install
npm run dev        # API on http://localhost:3000 + Vite dev server on http://localhost:5173
```

Open <http://localhost:5173>. For a production-style run on a single port:

```bash
npm run build      # builds the React client into dist/client
npm start          # serves API + client on http://localhost:3000 (respects PORT)
```

The `DEMO` board seeds in the background on boot (two rounds: 5 before + 5 after check-ins from the same five browsers, 10 real Cataas renders, or SVG placeholders if Cataas is unavailable).

### Environment variables (all optional)

| Variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | `3000` | HTTP port (Render sets this automatically) |
| `HOST` | `0.0.0.0` | Bind address |
| `DATA_DIR` | `./data` | SQLite file + media cache directory |
| `BOARD_TTL_HOURS` | `24` | Board lifetime |
| `CATAAS_BASE_URL` | `https://cataas.com` | Override for a self-hosted/mock Cataas |
| `CATAAS_JSON_TIMEOUT_MS` | `3500` | Metadata timeout |
| `CATAAS_IMAGE_TIMEOUT_MS` | `6000` | Image download timeout |

---

## Tests & quality

```bash
npm run typecheck   # tsc --noEmit (strict, whole repo)
npm run lint        # ESLint 10 flat config + typescript-eslint
npm test            # Vitest: 45 tests across 5 files
npm run build       # production client build
```

What's covered:

- **Cataas client** (`tests/cataas.test.ts`): caption encoding, empty captions, JSON metadata handling, pinned-cat-first selection, all 8 pinned cats cycling before a repeat, next pinned cat on 4xx, fallback tag pools when pinned cats fail, primary-tag retry on 5xx, immediate fallback on 404, all-fail → `null`, untrusted metadata host rejection, non-image responses, unknown mood rejection.
- **Media store** (`tests/media.test.ts`): content-addressed caching, path-traversal rejection, SVG placeholder escaping and caption wrapping.
- **Rate limiter** (`tests/rateLimit.test.ts`): sliding window behaviour and recovery.
- **Demo seeding** (`tests/demo.test.ts`): two-round DEMO story with the same five people in both rounds (5 paired, 3 shifted, 2 stayed), prompts for both rounds, placeholder fallback for both rounds when Cataas is down, and idempotent re-seeding of the DEMO board.
- **API integration** (`tests/app.test.ts`): board creation/validation/expiry, preview → submit reuse of preview token, caption-change re-resolution, editing with a stable public id, token privacy, mood counts, host auth, close/reopen, new-round archiving, Cataas-down placeholder submissions, rate limiting, malformed JSON; **before/after comparison** (pairing the same browser across rounds, mood shift and stay counts, one-sided lists, name changes, readable without a host key, round validation, prompt history per round, public board still only shows the current round, `previous` in the submit response, no token leakage); and a real **SSE** test that opens the event stream, submits a check-in, and asserts the `board-updated` frame arrives.

The UI flows (create → join on a mobile viewport → shuffle → submit → host live update → new round → close → reopen → round 2 check-in) were also exercised end-to-end in headless Chrome against a production build, including the full **Before → After** flow: create from the new template → three opening check-ins → Start after check-in → open phones switch to the after form prefilled → after check-ins → host Compare view → Present mode → public board **After wall / Before → After** switch without a host key → `?view=compare` reload and mobile check → DEMO two-round comparison → 390 px and 320 px overflow checks (66/66 checks, zero console errors). Screenshots in `docs/screenshots/` come from that run.

---

## Deploy on Render

This repository is deployed at **[meowd.onrender.com](https://meowd.onrender.com)** (Render free plan, Singapore; auto-deploys on push to `main` via `render.yaml`). To deploy it again from scratch:

1. Push this repository to GitHub (public).
2. Render → **New → Blueprint** (pick this repo; `render.yaml` is detected) **or** **New → Web Service** with:
   - Runtime: **Node** · Region: **Singapore** · Plan: **Free**
   - Build command: `npm ci && npm run build`
   - Start command: `npm start`
   - Health check path: `/healthz`
   - Env var `NODE_VERSION=24`
3. After the deploy, open `https://meowd.onrender.com/healthz` and `https://meowd.onrender.com/board/DEMO`. The live API/SSE flow (create → preview → submit → `board-updated` → close/reopen) was verified against the deployed instance on 30 Dec 2026.
4. **Keep it warm:** add a free uptime monitor (UptimeRobot, cron-job.org, …) pinging `https://meowd.onrender.com/healthz` every 5 minutes. Render's free instances spin down after ~15 minutes of inactivity and take 30–60 s to wake up.
5. Test the full loop on a phone using mobile data (not just the office Wi-Fi).

> On Render's free tier the filesystem is ephemeral. Boards are short-lived (24 h) by design; a restart clears live boards and the media cache and re-seeds `DEMO` on boot. For production persistence, attach a Render disk or move SQLite to Postgres and media to object storage.

---

## Limitations & trade-offs (honest list)

| Limitation | Why it exists in the MVP | Next step |
| --- | --- | --- |
| Single Node instance, SQLite file, ephemeral disk | Simplest thing that delivers the full live flow on a free host; boards are ephemeral | Render disk / Postgres; migrate media to S3/R2 + CDN |
| Host controls unlocked by a browser-held key | No accounts at all for participants or hosts | Magic-link accounts, team workspaces, SSO |
| 24 h board TTL, no history across boards | Keeps scope tight and privacy simple; rounds within a board are archived and compared | Persistent workspaces; session-over-session history; CSV export |
| Preview cache is in-memory | Tokens are disposable; fallback re-resolves | Redis (or signed tokens) when running >1 instance |
| Captions are not moderated | Private/trusted workshop context; text is baked into the image only, never executed | Report/hide flow, optional profanity filter for public events |
| No custom branding or prompts library | Five tested templates cover the first use case | Saved prompt library, organiser branding, custom mood packs |
| Cataas has no SLA and a small, unevenly tagged library | Hand-picked 8-cat pools per mood give a reliable visual match; tag pools remain as fallback. The product degrades gracefully rather than pretending otherwise | Provider abstraction (swap/self-host Cataas), bigger curated cat packs for premium moods |

---

- **Validation:** the PRD and deck include an explicit validation plan (time-to-first-cat < 30 s, ≥ 80% unassisted completion, 4/5 would use again) and the change triggers tied to each metric. No pilot numbers are claimed until a real pilot runs.

## Roadmap

- **Next 30 days:** persistent workspaces and history across boards (before/after already works within one board), facilitator templates, anonymised mode for sensitive research, CSV/PDF export of the wall, pre-warmed/self-hosted cat rendering pool.
- **60 days:** Slack / Teams / Miro embeds; shareable recap cards; custom mood packs; AI-generated session recap from captions with a human-in-the-loop review (the LLM summarises what participants wrote; it never invents insight).
- **90 days:** team analytics over time (engagement, mood shift), SSO, PDPA-aligned retention/DPA documentation, pilot with a UX consultancy or training provider.

---

## How this was built (AI-augmented, human-accountable)

This product was built for the Purrfect Pitch exercise with an AI coding agent (OpenCode) doing much of the implementation from a written plan, while product decisions, constraints, review and verification stayed with me:

1. **Research first:** probed the live Cataas API (tag counts, JSON shapes, `/cat/gif` returning 500, unknown tags returning 404, unsafe open tag vocabulary) before choosing the concept and constraints.
2. **Plan & spec:** wrote the product spec, mood allowlist, architecture and rollout plan before implementation started.
3. **Constrain the agent:** explicit requirements (no free-form tags, stable cat ids, cache, timeout/fallback, tests) and review of the generated code.
4. **Validate, don't trust:** strict TypeScript, ESLint, 45 automated tests, a real SSE integration test, an end-to-end headless-Chrome run of the full host/participant flow, and screenshots reviewed for layout on desktop and mobile.

---

## Credits

- **Cataas — Cat as a Service** by Kevin Balicot ([cataas.com](https://cataas.com)) — cat images, text rendering and the API that makes the product possible.
- **Fonts:** Bricolage Grotesque, Instrument Sans and IBM Plex Mono via Google Fonts (SIL Open Font License).
- Built by **Muhammad Amiruddin Bin Zulkifli** — [amiruan.site](https://amiruan.site/) · [github.com/Amirue](https://github.com/Amirue).

## License

[MIT](LICENSE)
