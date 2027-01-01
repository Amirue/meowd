# Meowd — Product Requirements Document (PRD)

| | |
|---|---|
| **Product** | Meowd — *Read the room in 60 seconds.* |
| **Author** | Muhammad Amiruddin Bin Zulkifli |
| **Context** | Purrfect Pitch technical exercise for Netizen eXperience (Senior Software Engineer), Dec 2026 – Jan 2027 |
| **Status** | MVP shipped and live at https://meowd.onrender.com |
| **Version** | 1.0 · 1 January 2027 |
| **Related docs** | [README](../README.md) · [Architecture](architecture.md) · [Demo runbook](demo-script.md) · [Pitch deck](../../../pitch/deck/README.md) |

---

## 1. Summary

Meowd is a live, cat-powered mood check-in board for workshops, user interviews and retrospectives. A facilitator opens a board with one prompt and shares a link or QR code. Participants join from their phone in about twenty seconds — no account, no app — pick the mood that matches how they feel, add an optional caption, and Cataas renders a cat that "says" it. Every cat lands on a shared wall in real time, and a room-pulse summary gives the facilitator an instant read of the room.

**The bet:** people will not fill in another form at the start of a session, but they will pick a cat. Lowering the social risk of the first five minutes produces more honest participation — and better sessions.

---

## 2. Problem & opportunity

### 2.1 The problem
- The opening minutes of a hybrid/remote workshop, user interview or retrospective are often silent: cameras off, nobody wants to speak first, the facilitator guesses the energy in the room.
- Standard polls in the chat collect data but do not warm the room; response rates are low and the experience feels like admin.
- In user research, those first minutes decide whether a participant feels safe enough to speak honestly — and whether the facilitator can trust what they hear.

### 2.2 Opportunity
- Existing facilitation tools (Mentimeter, Slido, Miro) are strong at questions, slides and whiteboards but treat the warm-up as a throwaway poll.
- A dedicated, phone-first, zero-signup check-in that produces a **shared visual artefact** can own the first 60 seconds of a session — and later become the pulse check across every session a team runs.
- Cataas makes each check-in personal, funny and shareable at zero cost: a cat that says your words.

---

## 3. Goals, non-goals & guiding principles

### 3.1 Goals (MVP)
| ID | Goal | Measure |
|---|---|---|
| G1 | A participant can check in from a phone in under 30 seconds, with no account or install | Time from opening the join link to submitted check-in |
| G2 | A facilitator can open a board, share it and read the room with zero training | Board created in under 60 seconds; no onboarding required |
| G3 | The wall updates live for everyone watching | New check-in visible on other screens in ≤ 2 s on a normal connection |
| G4 | Cataas is used meaningfully for the core experience | Every card is a Cataas render; API failure never blocks a check-in |
| G5 | The product is a real, public, usable web application | Public HTTPS URL, real Cataas images, working on desktop + mobile |
| G6 | Senior-level engineering quality is demonstrated | Automated tests, strict TypeScript, CI, documented trade-offs |

### 3.2 Non-goals (MVP — deliberately out of scope)
- User accounts, passwords, SSO, team workspaces.
- Persistent history beyond the current round, long-term analytics, exports.
- Native mobile apps.
- Slack / Teams / Miro / Google Slides integrations.
- Custom mood packs, custom branding, billing.
- AI-generated summaries or analytics.
- Caption moderation / reporting workflows, public-event abuse handling.
- Guaranteed uptime/SLA, multi-region, horizontal scaling.

### 3.3 Guiding principles
1. **Understand before implementing** — probe real API behaviour before designing around it.
2. **Zero friction for the room** — every extra field or tap costs participation.
3. **Degrade gracefully** — a free third-party API without an SLA must never break a live session.
4. **Boring, testable infrastructure** — one deployable unit; simple choices where it matters.
5. **Embrace AI, maintain accountability** — agents can write code; the author owns decisions and verification.

---

## 4. Target users & personas

| Persona | Role | Needs | Pain with today's tools |
|---|---|---|---|
| **Farah — primary** | UX researcher / facilitator running 3–4 hybrid sessions a week for 4–30 people | Everyone engaged in the first minute; a read of the room she can trust; something she can set up while the call is starting | Polls get low response and feel like homework; chat icebreakers ("tell us a fun fact") are awkward and slow |
| **Aiman — secondary** | Quiet participant, joins from a phone, camera-shy | A low-effort way to show up and belong without finding the perfect words | Won't install an app or register; ignores forms; writes "hi" at best |
| **The buyer (later)** | Head of Design / Research / L&D / consultancy lead | Sessions that land, engaged teams, reusable templates, evidence of impact | Pays for Mentimeter/Slido/Miro already; no tool owns the emotional warm-up |

**JTBD:** *When I open a workshop or research session, help me get everyone participating and give me a read of the room in under a minute, without adding friction for anyone.*

---

## 5. User stories & acceptance criteria

### 5.1 Host
- **US-H1** As a host, I can create a board by choosing a template (Check-in, Retro, Session pulse, Custom, Before → After) and confirming or editing the prompt, so I can open a session in seconds.
  - Given valid prompt (3–100 chars), when I click **Create board**, then a board is created with a 5-character code and I land on the host console.
- **US-H2** As a host, I can see and share a join link + QR code so participants can join immediately.
  - Join URL uses the current origin: `/j/<CODE>`; QR encodes the same URL; a copy button copies it.
- **US-H3** As a host, I can watch check-ins arrive live and see the mood mix (room pulse).
  - New check-ins appear without a page refresh (SSE, polling fallback); the pulse shows counts per mood.
- **US-H4** As a host, I can start a new prompt (fresh round) so I can run a closing pulse in the same session.
  - Starting a round increments the round, clears the public wall, archives earlier entries, reopens the board and lets the same browsers check in again.
- **US-H5** As a host, I can close and reopen the board to freeze the wall / pause check-ins.
  - While closed, new submissions return 409 and the UI explains that the board is closed.
- **US-H6** As a host, only I can perform host actions.
  - Host routes require a valid `x-host-key`; missing/wrong key → 401. The key is stored in the host's browser and sent in a header, never in a URL.
- **US-H7** As a host running a training day or workshop, I can run an opening (Before) and closing (After) check-in on the same board, then compare the same person’s two cats side by side.
  - The Before → After template labels round 1 as Before; **Start after check-in** opens round 2 (After) with the same QR code and link and suggests “How are you leaving today?”.
  - The comparison pairs entries by the browser token each person checked in from (never by name, never exposing the token). It shows paired cats, the mood shift or “stayed”, a before/after room pulse, and lists for people who answered only before or only after.
  - The host console offers **Compare before → after** in its host bar. Any board with two rounds can open **Compare rounds** for round 1 against the newest round.
  - The same read-only comparison is on the public live board (`/board/:code`): from round 2 an **After wall / Before → After** switch (or **Wall / Compare rounds** on other boards) toggles without a host key, and `?view=compare` is a shareable deep link. The wall itself still shows only the current round.

### 5.2 Participant
- **US-P1** As a participant, I can join a board from my phone in one tap without an account.
  - Valid code opens the check-in form with the prompt and current check-in count; invalid/expired code shows a friendly "can't find that board" state.
- **US-P2** As a participant, I can pick from 8 moods and see a Cataas cat preview generated for that mood.
  - Selecting a mood requests a preview; a loading state is shown; a local SVG placeholder is shown if Cataas is unavailable.
- **US-P3** As a participant, I can add an optional caption (≤ 60 chars) that appears printed on my cat.
  - Caption is normalised (whitespace collapsed, trimmed), control characters rejected; if the caption changed after preview, the final cat is re-resolved with the final caption before saving.
- **US-P4** As a participant, I can shuffle to get a different cat for the same mood before I submit.
  - Each shuffle requests a new preview; rapid clicks ignore stale responses; previews are rate-limited per IP. Successive requests for a mood walk its 8 hand-picked cats in a cycle with a random start, so everyone in one mood sees all 8 before any repeat; captions keep the cards distinct when a cat comes round again.
- **US-P5** As a participant, I can edit my check-in before the board closes.
  - Re-submitting with the same browser-held token in the same round updates my entry in place, keeping a stable public id. My token is never exposed on public endpoints.
- **US-P6** As a participant, I get clear feedback after submitting.
  - Success screen shows my cat, a link to the live wall and an "Edit my cat" action.
- **US-P7** As a returning participant, I can answer a later round without re-entering everything, and I see my own before and after cats.
  - A page left open on the success screen switches to the new round’s form automatically (SSE/polling), prefilled with my name, mood and caption; a hint reminds me what I answered before.
  - After I submit the later round, the success screen shows my Before and After cats and the mood shift (or that I stayed in the same mood).

### 5.3 Evaluation / pitch audience
- **US-E1** Anyone can try the product immediately via a pre-seeded public demo wall at `/board/DEMO` without creating a board — now a complete two-round story (five people before, the same five after) with the comparison at `/board/DEMO?view=compare`.
- **US-E2** A reviewer can understand the product, the engineering decisions and the trade-offs from the repository alone (README, PRD, architecture, tests, screenshots, CI) and from the pitch deck.

---

## 6. Functional requirements

### 6.1 Board lifecycle
| ID | Requirement | Priority |
|---|---|---|
| FR-1 | Create board with prompt (3–100 chars) and template (`checkin`, `retro`, `pulse`, `custom`, `beforeafter`) | Must |
| FR-2 | Board code: 5 chars from `ABCDEFGHJKLMNPQRSTUVWXYZ23456789`, unique, case-insensitive lookup | Must |
| FR-3 | Boards expire after 24 h (DEMO board 7 days); expired boards behave as not found and are purged lazily + hourly | Must |
| FR-4 | Host key: random 192-bit value, returned once at creation, compared timing-safely | Must |
| FR-5 | Rounds: `POST /api/boards/:code/round` archives the current round's public view and its prompt (in a `rounds` table), starts a fresh wall (`round + 1`) with the same QR/link, status → open | Must |
| FR-6 | Status: `POST /api/boards/:code/status` toggles `open` / `closed`; closed boards reject submissions with 409 | Must |
| FR-7 | Every state change increments `version`, driving SSE invalidation | Must |

### 6.2 Check-in flow & Cataas integration
| ID | Requirement | Priority |
|---|---|---|
| FR-8 | Mood catalogue: 8 fixed moods, each mapped server-side to 8 hand-picked Cataas cat IDs (tried first, served in a per-mood cycle with a random start: all 8 before any repeat) and an allowlisted tag pool + fallback tag (Happy: 8 cats, `happy`→`cute`; Excited: `excited`→`silly`; Curious: `curious`→`thinking`; Chill: `chill`→`relaxed`; Sleepy: `sleepy`→`tired`; Confused: `confused`→`derp`; Grumpy: `grumpy`→`angry`; Overwhelmed: `screaming`→`shocked`) | Must |
| FR-9 | Clients never send tags or cat ids; mood id validated by enum; `/api/tags` never exposed | Must |
| FR-10 | Rendering uses `GET /cat/{id or tag}[/says/{text}]?json=true&width=640&height=640&fit=cover&position=center` (+ `font`, `fontSize`, `fontColor`, `fontBackground` when a caption exists); returns `id` + rendered `url`. Hand-picked cat IDs are requested first; tags only as fallback | Must |
| FR-11 | Rendered images are downloaded once, stored under a content-hash filename (`/media/<sha1>.<ext>`), served with immutable cache headers | Must |
| FR-12 | Preview endpoint returns `{ previewToken, moodId, caption, catId, imageUrl, fallback }`; tokens are opaque, in-memory, capped at 500 | Must |
| FR-13 | Submit reuses the previewed cat only if `previewToken` exists and matches mood + caption; otherwise resolves a fresh cat | Must |
| FR-14 | Resilience: 3.5 s metadata timeout, 6 s image timeout; up to 2 hand-picked cats tried first, then the primary tag retried once only on 5xx/429/network errors; 4xx goes straight to the next fallback; final fallback is a locally generated SVG illustration | Must |
| FR-15 | Response validation: metadata must contain `id` + `url` on the configured Cataas host; image content-type must be `image/*`; body ≤ 8 MB | Must |
| FR-16 | Caption: optional, ≤ 60 chars, single line, whitespace collapsed; name: 1–24 chars; token: 8–64 chars `[A-Za-z0-9_-]` | Must |
| FR-17 | Upsert semantics: `(board, client_token, round)` unique; edits preserve public id + `created_at` | Must |

### 6.3 Realtime
| ID | Requirement | Priority |
|---|---|---|
| FR-18 | `GET /api/boards/:code/events` streams `hello` and `board-updated { version }` events; heartbeat comment every 20 s; `retry: 3000` | Must |
| FR-19 | Client refetches the board only when an event version differs from its local version; refetch also happens when the tab becomes visible | Must |
| FR-20 | If SSE errors twice or is unavailable, the client polls every 2.5 s and stops polling when SSE reopens | Must |

### 6.4 Demo & host experience
| ID | Requirement | Priority |
|---|---|---|
| FR-21 | `DEMO` board is recreated on every boot as a two-round `beforeafter` board with the same five tokens in both rounds: Before (Farah/Sleepy, Aiman/Excited, Mei/Curious, Hafiz/Chill, Priya/Overwhelmed) and After (Farah/Happy, Aiman/Excited, Mei/Happy, Hafiz/Chill, Priya/Chill) — 5 paired, 3 shifted, 2 stayed; all 10 cats resolve in parallel; round 2 is the default wall | Must |
| FR-22 | Host console unlocks only with a valid host key; shows new-prompt form (round N+1, suggestion based on template) and close/reopen control | Must |
| FR-23 | Public board view is shareable (host can open `/board/:code` on a projector without host key) | Must |
| FR-24 | Landing page: value proposition, how it works, live demo collage from DEMO board, join-with-code, Cataas explainer, CTA | Should |

### 6.5 Safety, limits & errors
| ID | Requirement | Priority |
|---|---|---|
| FR-25 | Rate limits per IP (sliding window): previews 150 / 10 min, submissions 200 / 10 min, board creation 30 / h; 429 + `Retry-After` | Must |
| FR-26 | Request body limit 16 kb; malformed JSON → 400; unknown `/api/*` → JSON 404 | Must |
| FR-27 | Security headers: `nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `X-Frame-Options: SAMEORIGIN`, `Permissions-Policy` denies camera/mic/geo | Must |
| FR-28 | `/media/:file` only accepts `^[a-f0-9]{24}\.(jpg|png|webp|avif|gif|svg)$` inside the media directory | Must |
| FR-29 | Health endpoints `/healthz` and `/api/health` return `{ ok, service, uptimeSeconds, boards }` | Must |
| FR-30 | Static React build served by the same service; any non-API GET returns `index.html` (SPA fallback); `index.html` is `no-cache` | Must |
| FR-31 | Before → After template: round 1 is **Before**, every later round is **After**. Host action **Start after check-in** suggests “How are you leaving today?”; the same QR code and link work for both rounds. Other boards label rounds by number | Must |
| FR-32 | `GET /api/boards/:code/compare` is public and read-only (no host key; 404 for unknown/expired boards), defaults to `before = 1`, `after = current round`; accepts `?before=&after=` for any two rounds with `before < after`. 400 on invalid, same, or future rounds | Must |
| FR-33 | Comparison pairs participants by `client_token` within the board (never by name); `client_token` never appears in any response. Response: before/after round prompt + count, summary (`matched`, `shifted`, `stayed`, `onlyBefore`, `onlyAfter`), per-mood pulse for each round, and entries (matched first, then before-only, then after-only) with `nameChanged` flag | Must |
| FR-34 | Submit response includes `previous`: the same browser token’s check-in from the most recent earlier round (or `null`). Used for the participant’s own before/after success view and stored locally | Must |
| FR-35 | Compare view (host and public board share one component): Before → After title, both prompts with counts, summary stats, two room-pulse rows, paired cards (Before cat, shift or "stayed", After cat, captions), separate lists for before-only and after-only, footnote that pairing is by browser; loading, empty and error states; live refresh on board `version`; works in host Present mode; stacks without horizontal overflow on phones (390 px / 320 px) | Must |
| FR-37 | Public board (`/board/:code`) shows an **After wall / Before → After** switch (or **Wall / Compare rounds** for other templates) whenever `round >= 2`; the choice is reflected in the URL as `?view=compare` (replace navigation) so it survives reload and can be shared; `?view=compare` on a one-round board falls back to the wall; the switch is keyboard-operable and `aria-pressed` | Must |
| FR-36 | Join page follows the board live: when the host starts a later round, an open success/form page switches to the new prompt, prefilled with the participant’s last answers, and shows a hint naming their previous mood | Must |

---

## 7. Non-functional requirements

| Area | Requirement | How it is met |
|---|---|---|
| **Performance** | Preview feels responsive; wall loads in a second; static assets cacheable | 640×640 renders, disk cache, immutable hashed media, Vite hashed assets (~125 KB gzip JS / 6.5 KB gzip CSS), SSE version refetch |
| **Reliability** | A Cataas outage never blocks a check-in; browser keeps working through reloads | Timeouts, retry/fallback policy, preview tokens, SVG placeholder, polling fallback, `:memory:`-tested logic |
| **Security & privacy** | No accounts, no emails, no cookies, no third-party scripts; no tag injection; no SSRF; no token leakage | Server-side allowlist, Zod schemas, prepared SQL, `x-host-key` + `timingSafeEqual`, separate public id vs client token, URL-host check, size/content-type validation, media filename regex |
| **Accessibility** | Keyboard operable, semantic landmarks/labels, visible focus, alt text with mood + caption, `aria-pressed`, `aria-live` for errors/preview, reduced-motion support | Implemented across landing, join, board, host; colour contrast reviewed |
| **Compatibility** | Current Chrome, Safari, Firefox, Edge; iOS/Android phones; desktop projector view | Modern ES2023, CSS logical/responsive layout, tested in headless Chrome at 1440×1000 and 390×844; no browser-only APIs without fallback (EventSource → polling, localStorage wrapped) |
| **Observability** | Health check + structured JSON logs for key events | `/healthz`; logs for board created, new round, status change, check-in saved, Cataas failures, unhandled errors |
| **Maintainability** | Strict TS, lint, tests, docs, small modules | `tsc --noEmit` strict, ESLint 10 + typescript-eslint, 45 Vitest tests, README + PRD + architecture + ADRs |
| **Deployability** | One command locally; one service on a free host; zero API keys | `npm install && npm run dev`; `npm run build && npm start`; `render.yaml` |
| **Data lifecycle** | Rooms are ephemeral by design | 24 h TTL; lazy + hourly purge; DEMO reseeded on boot |

---

## 8. Technical architecture summary

- **Stack:** React 19 + TypeScript + Vite 8 + React Router 7 + `qrcode`; Node 24 native TypeScript + Express 5 + Zod 4; SQLite via `node:sqlite`; SSE; Vitest + Supertest; GitHub Actions; Render.
- **Runtime shape:** one Node service serves REST API, SSE stream, `/media/*` cache and the React build.
- **Data:** `boards` (code, host_key, prompt, template, round, status, version, created_at, expires_at), `participants` (board_id, client_token, round, public_id, name, mood_id, caption, cat_id, image_url, source_url, created_at, updated_at) with PK `(board_id, client_token, round)`, and `rounds` (board_id, round, prompt, created_at) with PK `(board_id, round)`. The comparison joins `participants` for two rounds by `client_token` server-side and returns only public ids.
- **Cataas client:** isolated behind `CataasLike`, injected fake in tests, strict validation, bounded attempts.
- **Full detail & decisions:** see [architecture.md](architecture.md) (request flows, failure-mode matrix, ADR table, scaling path).

---

## 9. Success metrics & validation plan

Because the MVP is pre-launch, the deck shows a **validation plan** rather than invented pilot numbers. Targets for the first real pilot:

| Metric | Definition | Target |
|---|---|---|
| Time to first cat | Join link opened → first check-in visible on the wall | **< 30 s** |
| Unassisted completion | Participants who submit without asking for help | **≥ 80%** |
| Would use again | Facilitators/participants saying yes after trying it | **4 / 5** |
| Mode shift (later) | Share of participants choosing a non-neutral mood / adding a caption | Directional — caption usage shows expressive value |
| Facilitator read | Host can describe the room's mood correctly from the pulse | Qualitative — 5/5 in moderated tests |
| Reliability | Check-ins that succeed during Cataas slow/5xx periods | 100% (placeholder acceptable) |

**Planned test sequence**
1. **Moderated phone test (5 people):** think-aloud, no help; time first cat; note every hesitation.
2. **Real workshop opening (facilitator unknown to the tester, 4–8 people):** run cold with the opening prompt, then a closing pulse to see whether the room's mood visibly shifts.
3. **Compare with a chat poll:** same room, same question, two formats — response rate and time-to-first-answer.

**Product change triggers**
- Completion < 80% → cut steps: caption optional by default, one-tap mood, shuffle tucked behind "another cat".
- Wall not looked at / pulse ignored → make the before/after comparison the hero on the host screen, add a shareable recap.
- High shuffle rate → lean into delight; low → reduce shuffle prominence.

---

## 10. Release scope & roadmap

### Shipped (MVP · 29–30 Dec 2026, updated 1 Jan 2027)
Landing, create board from five templates (Check-in, Retro, Session pulse, Custom, Before → After), host console (live wall, QR/join link, new prompt + round archiving with prompts, **Before → After comparison** paired per browser, mood-chip filter, cat spotlight, arrival toast, Present mode, close/reopen), participant flow (name, 8 moods, optional caption, live preview, shuffle, send, edit, success; live switch to the after round with prefilled answers and a personal before/after view), SSE + polling on host, join and public board pages, room pulse, hand-picked cats per mood, **read-only comparison on the public live board** (`?view=compare`), pre-seeded two-round DEMO story (5 paired, 3 shifted, 2 stayed), resilience/placeholder, rate limits, security headers, 45 tests, CI, Render deployment, README/architecture/demo-script/PRD, 12-slide pitch deck.

### Next
| Horizon | Items |
|---|---|
| **Now · 30 days** | Persistent workspaces and history across boards (before/after within one board is shipped), facilitator template library, anonymised mode, PDF/CSV export of the wall, self-hosted/pre-warmed cat rendering pool |
| **Next · 60 days** | Slack/Teams/Miro embeds, shareable recap cards, custom reviewed mood packs, AI session recap generated from captions with human review |
| **Later · 90 days** | Team analytics over time, SSO + PDPA-aligned retention/DPA/audit logs, enterprise pilots, provider abstraction (curated cat packs / self-hosted renderer), Playwright E2E in CI, Redis for multi-instance SSE + rate limits |

---

## 11. Risks & mitigations

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| Cataas slow/down during a live session | High | High | Cache rendered images; preview tokens; timeouts + retry + fallback tag + SVG placeholder; demo board pre-seeded; backup demo video before interviews |
| Cataas content is unsafe/unpredictable (NSFW tags, awkward crops) | Medium | High | Mood allowlist only; `/api/tags` never exposed; hand-picked cats per mood + vetted fallback tags; captions limited to 60 chars; no GIF dependency (`/cat/gif` 500) |
| Render free instance cold start | High | Medium | `/healthz` + README guidance to add a 5-min uptime ping; warm link before demo; backup video |
| Ephemeral disk / SQLite loss on restart | Medium | Low | Boards ephemeral by design (24 h); DEMO reseeds on boot; documented path to Postgres + object storage |
| Rate limit false positive for a room behind one NAT | Medium | Medium | Generous preview limit (150 / 10 min) + 429 with clear message |
| Host key tied to one browser | Low | Medium | Explicit "Host controls need your key" state + link to public wall; documented; accounts/workspaces are the next step |
| Scope creep in a 2-day build | Medium | Medium | Non-goals list enforced; features frozen; roadmap holds extras |
| AI-generated code quality | Medium | High | Written plan + constraints; strict TS + ESLint; 45 tests incl. real SSE test; headless-Chrome E2E; live verification; author owns review |

---

## 12. Open questions

1. What is the right pricing anchor for Pro/Team (RM39 / RM199 hypotheses) — validate with 5 facilitator interviews?
2. Should the pulse be visible to participants too, or host-only during a session?
3. How much anonymity do research participants need (anonymous mood, hidden captions, facilitator-only names)?
4. Does the warm-up belong inside existing tools (Slack/Teams/Miro) or as a standalone board first?
5. Which Cataas fallback strategy scales best: provider abstraction, self-hosted Cataas, or curated cat packs?

---

## 13. Changelog

| Date | Version | Change |
|---|---|---|
| 30 Dec 2026 | 1.0 | MVP live at meowd.onrender.com; repo public; CI green; deck built |
| 1 Jan 2027 | 1.0.1 | PRD added; deck slide 9 defaults to validation plan until real pilot results are supplied |
| 1 Jan 2027 | 1.1 | Before → After flow on one board: `beforeafter` template, per-round prompts, comparison paired by browser token, participant auto-switch + personal before/after success view. 45 tests |
| 1 Jan 2027 | 1.2 | Comparison readable on the public live board (After wall / Before → After switch, `?view=compare` deep link); compare endpoint public and read-only; DEMO seeds a paired two-round story (5 people, 3 shifted, 2 stayed) |
