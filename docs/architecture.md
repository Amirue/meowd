# Meowd — architecture & decisions

This document goes one level deeper than the README: data model, request flows, how failures are handled, the security/privacy posture, and how the system would evolve beyond the MVP.

---

## 1. Context

```
┌──────────────────────┐          ┌────────────────────────────────────────────┐          ┌────────────────────┐
│ Participant (phone)  │  HTTPS   │  Render Web Service (single Node 24 process)│  HTTPS   │  cataas.com        │
│  /j/:code            │ ───────► │                                            │ ───────► │  /cat/{tag}/says/  │
│  React + SSE         │ ◄─────── │  Express 5 API                              │ ◄─────── │  {text}?json=true  │
└──────────────────────┘          │   • boards / rounds / participants          │          │  /cat/{tag}        │
┌──────────────────────┐          │   • previews + rate limits                  │          │  /api/cats         │
│ Host / big screen    │ ◄─────── │   • SSE fan-out (in-memory)                 │          └────────────────────┘
│  /host/:code         │  HTTPS   │   • static React build                      │
│  /board/:code        │          │                                            │
└──────────────────────┘          │  SQLite (data/meowd.db)   Media cache       │
                                  │  (WAL, node:sqlite)       (data/media/*)    │
                                  └────────────────────────────────────────────┘
```

- **One deployable unit.** The Node process serves the API, the SSE stream, cached media and the built React client. One Render web service, one port, one health check.
- **The Cataas client is isolated** behind `CataasLike` (`resolveMoodCat(moodId, caption) → ResolvedCat | null`), so tests inject a fake, and a future provider swap is a one-file change.

---

## 2. Data model

```sql
boards (
  code        TEXT PRIMARY KEY,          -- 5 chars from ABCDEFGHJKLMNPQRSTUVWXYZ23456789
  host_key    TEXT NOT NULL,             -- 24 random bytes, base64url; only the creator's browser holds it
  prompt      TEXT NOT NULL,             -- current round's prompt
  template    TEXT NOT NULL,             -- checkin | retro | pulse | custom
  round       INTEGER NOT NULL DEFAULT 1,
  status      TEXT NOT NULL DEFAULT 'open',  -- open | closed
  version     INTEGER NOT NULL DEFAULT 0,    -- bumped on every state change; drives SSE invalidation
  created_at  INTEGER NOT NULL,          -- epoch ms
  expires_at  INTEGER NOT NULL           -- created_at + 24h (DEMO: 7d)
)

participants (
  board_id     TEXT NOT NULL REFERENCES boards(code) ON DELETE CASCADE,
  client_token TEXT NOT NULL,            -- secret, held only by the participant's browser (localStorage)
  round        INTEGER NOT NULL,
  public_id    TEXT NOT NULL,            -- 12 hex chars returned on public endpoints
  name         TEXT NOT NULL,            -- trimmed, ≤ 24 chars
  mood_id      TEXT NOT NULL,            -- allowlisted mood id
  caption      TEXT NOT NULL DEFAULT '', -- trimmed/normalised, ≤ 60 chars
  cat_id       TEXT NOT NULL,            -- Cataas cat id (or 'placeholder')
  image_url    TEXT NOT NULL,            -- /media/<sha1>.jpg | .svg
  source_url   TEXT NOT NULL DEFAULT '', -- exact Cataas rendered URL (audit/debug)
  created_at   INTEGER NOT NULL,
  updated_at   INTEGER NOT NULL,
  PRIMARY KEY (board_id, client_token, round)
)

rounds (
  board_id   TEXT NOT NULL REFERENCES boards(code) ON DELETE CASCADE,
  round      INTEGER NOT NULL,
  prompt     TEXT NOT NULL,              -- each round keeps the prompt it was opened with
  created_at INTEGER NOT NULL,
  PRIMARY KEY (board_id, round)
)
```

Key points

- **Rounds archive by key, not by delete.** Starting a new round increments `boards.round` and writes the new prompt into `rounds`; public reads only ever filter `participants.round = boards.round`. Earlier rounds stay in SQLite and are read by the read-only before/after comparison (paired by `client_token` for the same board); the public board API itself still returns only the current round, and the comparison view is public like the wall.
- **The client token is never exposed.** A browser can edit only its own check-in in the current round by presenting the token it generated. Public board payloads expose only `public_id`; the comparison response uses random public ids as keys and never returns `client_token`. A participant’s own earlier check-in comes back as `previous` only on their authenticated-by-token submit.
- **`version` is the change signal.** Every mutation (create, submit/update, new round, status) bumps it. SSE sends just `{ version }`; clients refetch `GET /api/boards/:code` when the version differs from what they have. That keeps the realtime protocol tiny and avoids duplicating serialisation logic.
- **Expiry is lazy + periodic.** Reads treat expired rows as missing and delete them; a background interval also purges expired boards hourly.

---

## 3. Request flows

### 3.1 Preview a cat (participant picks a mood / shuffles)

```
Browser ── POST /api/previews { moodId, caption } ──► app
  rate limit (per IP, 150 / 10 min)
  validate with Zod (moodId ∈ allowlist; caption ≤ 60; control chars rejected)
  cataas.resolveMoodCat(moodId, caption):
      step 1 — hand-picked cats: pick the next 2 ids in this mood's cycle
               (random start per mood, then walks all 8 before wrapping; last served cat kept in memory):
        GET {base}/cat/{id}[/says/{encodedCaption}]?json=true&width=640&height=640&fit=cover&position=center
             [&font=Impact&fontSize=40&fontColor=white&fontBackground=%23000000]   (timeout 3.5s)
        validate { id, url } and that url starts with base URL
        GET {rendered url}                                                         (timeout 6s)
        validate content-type image/*, 0 < bytes ≤ 8 MB
        on any failure: try the next pinned cat → then fall through to tags
      step 2 — tag pools, only if every pinned cat failed:
        for tag in [primary, fallback]:
          attempt (primary: up to 2 attempts, fallback: 1):
            same requests as above with {tag} instead of {id}
          on HTTP 4xx (except 429): do not retry the same tag → next tag
  on success: media.saveImage(sha1(catId|url)) → /media/<hash>.jpg
  on total failure: media.saveSvg(fallbackSvg(moodId, caption)) → /media/<hash>.svg
  store record in in-memory preview cache (≤ 500 entries, FIFO eviction)
  ── 200 { previewToken, moodId, caption, catId, imageUrl, fallback } ──► Browser
```

### 3.2 Submit a check-in

```
Browser ── POST /api/boards/:code/participants { token, name, moodId, caption, previewToken? } ──► app
  rate limit (per IP, 200 / 10 min)
  board exists & not expired?               else 404
  Zod validation                            else 400 { error, details }
  board.status === 'open'?                  else 409
  preview = previewCache.get(previewToken)
  if preview && preview.moodId === moodId && preview.caption === caption:
      reuse record (the cat the participant actually approved)
  else:
      resolve fresh (same pipeline as 3.1)
  store.upsertParticipant(...)   -- INSERT … ON CONFLICT (board_id, client_token, round) DO UPDATE
                                    (public_id + created_at preserved on update)
  previous = store.getPreviousParticipant(board, token, round)  -- most recent earlier round, or null
  bump boards.version; broadcast SSE board-updated { version } to all listeners on :code
  ── 201 { participant, board, previous } ──► Browser
```

The Join page also follows the board live (`useBoard`): when the host starts the next round, an open page switches to the new form, prefilled from the participant’s stored check-in and the board’s `participantCount` resets.

### 3.3 Live updates

```
Browser EventSource ── GET /api/boards/:code/events ──►
  headers: text/event-stream, no-cache/no-transform, X-Accel-Buffering: no
  immediate frames: `retry: 3000` and `event: hello { version }`
  on mutation: `event: board-updated { version }`
  heartbeat comment `: ping` every 20 s

Client (useBoard):
  board-updated with version ≠ local → refetch GET /api/boards/:code
  EventSource.onerror → after 2 failures or readyState CLOSED → start 2.5 s polling
  EventSource.onopen → stop polling, back to "Live"
  tab becomes visible → refetch once
```

SSE is one-way (server → client), which is all the wall needs. Polling is a genuine fallback, not a stub: it starts automatically if SSE fails and stops again when SSE recovers.

### 3.4 Host actions

All host action routes (`GET /host`, `POST /round`, `POST /status`) require `x-host-key`. `Store.verifyHost` compares the key with `crypto.timingSafeEqual`. The key is generated at board creation, returned once, stored in the host browser's `localStorage` keyed by board code, and passed from `/new` to `/host/:code` via router state (never in the URL query). The read-only comparison (`GET /compare`) does not need the host key: it is part of the public board experience.

### 3.5 Before → After flow (one board, two rounds)

```
Before → After template: round 1 = Before, later rounds = After
  host clicks "Start after check-in" → POST /round { prompt } (suggested: "How are you leaving today?")
  rounds table records the new prompt; same QR + link keep working
  open participant pages refresh via SSE → show the after form, prefilled from localStorage
  host opens Compare before → after, OR anyone opens /board/CODE → "Before → After" switch
    (/?view=compare deep link) → GET /api/boards/:code/compare   [public, read-only, no host key]
      Store.getComparison(code, before=1, after=current):
        read participants WHERE round IN (before, after) ORDER BY created_at, rowid
        group by client_token (server-side only)
        matched (both) → paired entries with nameChanged when the name differs
        before-only / after-only → one-sided lists
        summary: matched, shifted (mood differs), stayed, onlyBefore, onlyAfter
        pulse: per-mood counts for each round
      response never includes client_token
  CompareView (shared by host page and public board) renders: prompts, stats, two pulse rows,
  paired cards, one-sided lists; refetches whenever board.version changes (live arrivals)
  Public board keeps the wall as the default; ?view=compare only changes the view, and
  ?view=compare on a one-round board falls back to the wall.
```

The API accepts `?before=&after=` for any two rounds (default 1 vs current). Unknown/expired board → 404; `after > board.round` or `before >= after` (including a board with only one round) → 400. Pairing is by browser token, not name: honest about device switches, and no names are used to guess identity. The seed board (`DEMO`) runs this same path: two rounds, the same five tokens, 5 matched / 3 shifted / 2 stayed.

---

## 4. Failure modes & mitigations

| Failure | What happens | Where |
| --- | --- | --- |
| Cataas metadata 404 (tag has no cats) | No retry; try fallback tag | `server/cataas.ts` |
| Cataas 5xx / 429 / network error | Retry primary once after 250 ms, then fallback tag | `server/cataas.ts` |
| Cataas hangs | `AbortSignal.timeout` per request (3.5 s + 6 s); bounded attempts → placeholder | `server/cataas.ts` |
| Cataas returns non-JSON / foreign `url` / non-image / huge/empty body | Reject attempt, fall through to fallback → placeholder | `server/cataas.ts` |
| Cataas fully down | Check-in still succeeds with an SVG illustration generated locally | `server/media.ts` → `fallbackSvg` |
| Image URL changes on every request (Cataas picks a random cat) | Persist `cat_id` + rendered image bytes; serve `/media/<hash>` forever | `server/app.ts` |
| SSE unsupported or blocked by a proxy | Client falls back to 2.5 s polling automatically | `src/lib/useBoard.ts` |
| Client loses preview token (e.g. refresh mid-flow) | Server resolves a fresh cat on submit | `server/app.ts` |
| Participant taps Shuffle twice quickly | Sequence counter ignores stale responses | `src/pages/Join.tsx` |
| Duplicate submit / double tap | Upsert on `(board_id, client_token, round)` keeps one check-in per round | `server/db.ts` |
| Caption edited after preview | Submit detects mismatch and resolves a fresh cat before storing | `src/pages/Join.tsx`, `server/app.ts` |
| Preview spam / abuse | Sliding-window rate limit per IP (429 + `Retry-After`); default 150 previews / 10 min so a room behind one NAT still fits | `server/rateLimit.ts` |
| Free host cold start | `/healthz` + README instructs a 5-minute uptime ping; demo board seeds on boot | `render.yaml`, README |
| Expired / unknown board link | Friendly "couldn't find that board" state on join, board, and host pages | client pages |

---

## 5. Security & privacy

- **Input handling:** Zod schemas in `shared/schemas.ts`; max lengths (name 24, caption 60, prompt 100); control characters rejected; captions collapse whitespace. React escapes all text; SQL uses prepared statements.
- **No SSRF:** the Cataas image URL returned in metadata must start with the configured base URL before we fetch it.
- **Tag injection:** impossible by construction — the browser sends a mood id validated against `z.enum(MOOD_IDS)`; the server owns the cat-id and tag mapping. Cataas's open tag list is never sent to the browser.
- **Media serving:** `/media/:file` only accepts `^[a-f0-9]{24}\.(jpg|png|webp|avif|gif|svg)$` and joins inside the media directory; path traversal attempts return 404.
- **Host key:** random 192-bit value, timing-safe comparison, not in URLs, not in public payloads.
- **Participant identity:** no accounts, no emails, no cookies. A random browser-held token edits one check-in and lets the server pair that browser's rounds for the comparison; public ids are independent random hex. Comparisons are never derived from names, and `client_token` never leaves the server. The comparison is readable by anyone with the board link (same audience as the wall) and covers only the two rounds it joins; the public board payload itself still contains only the current round.
- **Headers:** `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `X-Frame-Options: SAMEORIGIN`, `Permissions-Policy` denies camera/mic/geo; `x-powered-by` disabled.
- **Request limits:** JSON body limit 16 kb; rate limits on board creation, previews, submissions. `trust proxy` = 1 so Render's `X-Forwarded-For` gives the real client IP.
- **Data lifecycle:** boards expire after 24 h; SQLite rows + cached images are removed lazily/hourly; nothing is shared with third parties except the caption and the server-chosen cat id/tag sent to Cataas for rendering (no names are sent to Cataas).

**Gaps I would close before a public launch:** caption moderation/reporting, a real CSP header, account-level auth for host workspaces, persistent audit logs, and a DPA/PDPA review for client data.

---

## 6. Testing strategy

| Layer | Tool | What is verified |
| --- | --- | --- |
| Cataas client | Vitest + mocked `fetch` | encoding, empty captions, pinned-cat-first selection, all 8 pinned cats cycling before a repeat, next pinned cat on 4xx, fallback-tag pools, primary-tag retry on 5xx, timeouts, hostile metadata, non-image responses |
| Media store | Vitest + temp dir | deterministic cache keys, lookup, traversal rejection, SVG escaping/wrapping |
| Rate limiter | Vitest + fake clock | limit, `retryAfter`, window recovery, per-key isolation |
| Demo seeding | Vitest + fake Cataas | two-round DEMO story (same five tokens; 5 paired, 3 shifted, 2 stayed), prompts per round, placeholder fallback for both rounds, idempotent re-seed |
| API | Supertest against `createApp` with `:memory:` SQLite + fake Cataas | creation/validation/expiry, preview → submit reuse, edit semantics, token privacy, mood counts, host auth, close/reopen, round archiving + prompt history, placeholder fallback, rate limiting, malformed JSON, before/after pairing (shifted/stayed/one-sided, name change, token never exposed, public access without host key, round validation, prompt history, public board still current-round only, `previous` on submit) |
| SSE | Real HTTP server + `fetch` stream reader | `event: hello`, then `board-updated` after a submit |
| UI / E2E | Headless Chrome (Puppeteer script) against the production build | landing → create → host → mobile join → preview → shuffle → submit → host live update → new round → close → closed join page → reopen → round 2 prefill + submit; host filter/spotlight/present suite; Before → After suite (66 checks): create from template → opening check-ins → Start after check-in → open phones switch + prefill → after check-ins → host Compare view (pairs, shifts, pulse, one-sided) → Present mode → reload persistence → public board After wall / Before → After switch without host key + `?view=compare` reload/deep link → DEMO two-round comparison → 390 px / 320 px overflow checks; desktop + mobile screenshots |

`npm run typecheck`, `npm run lint`, `npm test` and `npm run build` run in GitHub Actions on every push/PR.

---

## 7. Decisions (ADR-style)

| # | Decision | Why | Trade-off | Revisit when |
| --- | --- | --- | --- | --- |
| 1 | **React + Vite + separate Node/Express service** instead of Next.js | Long-lived Node process fits SSE, in-memory previews and disk media cache cleanly; tiny mental model; runs as one Render service | No SSR/SEO benefits; two dev processes (handled by `concurrently`) | Content-heavy marketing pages or Vercel-first hosting |
| 2 | **Native Node 24 TypeScript execution** (no server build step) | One less toolchain; `node:sqlite` built in; faster iteration | Type-stripping constraints (no enums/parameter properties); requires Node ≥ 24 | If the team standardises on compiled output or older Node |
| 3 | **SQLite (`node:sqlite`)** | Relational model, transactions, zero-ops single file, in-memory for tests | Single writer/instance; ephemeral on free hosts; no replication | Multi-instance / persistent history → Postgres |
| 4 | **SSE + version refetch** over WebSockets | Updates are one-way; works over plain HTTP; trivial server fan-out; polling fallback is natural | Slightly more bytes on each change (one small GET); no client→server push channel | Interactive features (e.g. live reactions, drawing) |
| 5 | **Server-side Cataas proxy + disk cache** | Stable images, browser-cacheable immutable URLs, protection from Cataas latency/outage, no third-party requests from participants | Extra disk usage; images live only as long as the instance's disk | Object storage + CDN at scale |
| 6 | **Hand-picked cats per mood + tag fallback** | A reliable visual match — Cataas tags are community-applied and tiny for some moods (`happy` 8, `excited` 2), so a random tag cat can look off. Server-side allowlist only (open tags include NSFW labels); allowlisted tag pools stay as a safety net | Limited to 8 curated moods for now; each mood has 8 pinned cats, so repeat users see familiar ones; "Overwhelmed" tag fallback is the funnier `screaming` | Custom mood packs curated and reviewed per workspace; larger curated cat packs |
| 7 | **No accounts; browser-held tokens & host key** | Zero friction for participants and hosts; scope fits the exercise | Host console is tied to the creating browser; no team sharing | Team workspaces with magic links/SSO |
| 8 | **Ephemeral, 24 h boards; rounds archive in place; before/after paired per browser** | Privacy by default, simple lifecycle; comparing the same person’s two rounds needs no account because the browser token already identifies their device | No history across boards; someone switching device shows up as after-only/before-only | Persistent sessions + cross-session analytics |
| 9 | **In-memory rate limiting & preview cache** | No extra infrastructure for a single instance | Resets on restart; per-instance only | Redis when scaling horizontally |
| 10 | **Hand-written CSS + Google Fonts (Bricolage Grotesque + Instrument Sans + IBM Plex Mono)** | Poster-style workshop look (warm paper, deep ink, electric coral, butter yellow) that reads as credible for corporate training and lecture halls without shipping a UI framework; every colour, radius, shadow and typeface is a token in `src/styles.css`; fast build | More CSS to maintain; one external font request (system fallback if offline) | Design system adoption |

---

## 8. Scaling path (if Meowd became a real product)

1. **Persistent data:** Postgres for boards/participants, S3-compatible storage + CDN for media, Redis for preview tokens and rate limits. Two stateless Node instances behind the host's load balancer; SSE fan-out via Postgres `LISTEN/NOTIFY` or Redis pub/sub.
2. **Accounts & workspaces:** magic-link auth for hosts, organisation workspaces, roles, SSO/SAML for enterprises, audit logs, retention controls.
3. **Session history:** before vs after already works within one board (read-only on the public board too, paired by browser token); next is storing rounds across boards/sessions, exporting CSV/PDF, and a shareable recap link with the wall as an image.
4. **Integrations:** Slack/Teams bot ("start a check-in"), Miro/FigJam embed, Google Slides add-on, QR in presentation software.
5. **AI layer:** LLM-generated recap from captions and mood shifts, strictly grounded in participant text and reviewed/edited by the facilitator; sentiment clustering only on anonymised data.
6. **Reliability:** provider abstraction (Cataas / self-hosted / curated cat packs), health metrics, synthetic monitoring, error tracking.
