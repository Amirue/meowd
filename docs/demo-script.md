# Live demo runbook (3–4 minutes)

Print this. Rehearse it twice with a timer. The demo is the most memorable part of the pitch — keep it simple and let the cats do the work.

## 10 minutes before

- [ ] Open the **live URL** in one browser window on the shared laptop and leave it open (warms up the free Render instance).
- [ ] On the same laptop, create a **fresh demo board** via **Start a board** → Check-in → *"How are you arriving today?"* → **Create board** → your `/host/XXXXX` screen stays open in tab A.
- [ ] Tab B: the landing page. Tab C: `/board/DEMO` (pre-seeded wall, never empty).
- [ ] Open the **join page** `/j/XXXXX` on your phone using **mobile data** (not the venue Wi-Fi) and leave it on the form; do not submit yet (or submit once to verify and then edit it during the demo).
- [ ] Scan the QR code on the host screen with your phone's camera — confirm it resolves to the join URL. *(The QR uses `window.location.origin`, so it only works on the deployed HTTPS URL — it will point to `localhost` if you present from a local build.)*
- [ ] Backup demo video downloaded on the laptop **and** its link ready in the deck notes/email.
- [ ] Phone hotspot available; notifications and Slack/Teams muted; laptop plugged in; screen mirroring tested.

## Demo flow (3:30)

| Time | Do | Say | If it breaks |
| --- | --- | --- | --- |
| 0:00 | Switch to tab A (host screen). Point at the prompt, the QR/join card, the empty wall. | "This is what the facilitator sees. One prompt, one link, one QR — no sign-up." | If the page is slow, talk through tab C (DEMO wall) |
| 0:20 | "Can you scan that QR and check in? Pick whatever cat matches your energy right now." | "Name, mood, optional caption. Cataas renders their words onto the cat." | If they can't scan: "No problem — I'll do it from my phone." Use your phone |
| 0:45 | Wait for the first card to land. Point at it. | "And there's [name]'s cat, live on everyone's screen. Same cat for every viewer, every refresh." | If nobody joins: submit from your pre-loaded phone now |
| 1:15 | Show the **Room pulse** chips. | "This is the facilitator's read of the room — at a glance, before we even start." | Skip; continue |
| 1:30 | On your phone, open the join page again (or use a second browser tab on the laptop as a participant). Pick a different mood, add a caption, tap **Shuffle cat** once, submit. | "I'll add another one — I'm feeling 'Overwhelmed: too many tabs'. Shuffle gives me another cat for the same mood." | If Cataas is slow: wait a beat, narrate the caching/fallback honestly |
| 2:15 | Back on tab A: click **New prompt** → *"How was today's session?"* → **Start round 2**. | "And after the session, the facilitator runs the same check-in with a closing prompt — the wall resets for the new pulse." | Use tab C / screenshots |
| 2:45 | Ask the panel to check in again for round 2 (or do it from the phone). | "Round 2 — earlier cats are archived, same link." | Skip if short on time |
| 3:15 | Return to the deck (Slide 6). | "So that's the product. Now — how Cataas actually powers it." | Move on |

## Reset after the demo (for the next rehearsal)

- Create a new board rather than reusing the one you just demoed; boards expire in 24 h and the old ones don't matter.
- `/board/DEMO` resets on every server boot; if you want it fresh without redeploying, just create a new board and pre-seed it manually by submitting 3–4 cats from your phone before the session.

## If there's an outage during the interview

1. **Cataas slow/unreachable:** the preview may fall back to the hand-drawn SVG placeholder. Acknowledge it: *"Cataas is having a moment — this is the placeholder that keeps the check-in usable. Normally that's a real cat from the API."* The flow still works end to end.
2. **Render cold start/link not loading:** switch to the backup video; mention the free-tier cold start and that a keep-alive ping is configured.
3. **Laptop/network failure:** play the video from your phone; keep the deck PDF offline too.
