# Live demo runbook (3–4 minutes)

Print this. Rehearse it twice with a timer. The demo is the most memorable part of the pitch — keep it simple and let the cats do the work.

## 10 minutes before

- [ ] Open the **live URL** in one browser window on the shared laptop and leave it open (warms up the free Render instance).
- [ ] On the same laptop, create a **fresh demo board** via **Start a board** → **Before → After** (featured card, prompt *"How are you arriving today?"*) → **Create board** → your `/host/XXXXX` screen stays open in tab A. The default Check-in template works too; the Before → After board adds the one-click comparison at 2:40.
- [ ] Tab B: the landing page. Tab C: `/board/DEMO` (pre-seeded two-round wall, never empty) and tab D: `/board/DEMO?view=compare` (the public Before → After comparison of five seeded people: 3 shifted, 2 stayed).
- [ ] Open the **join page** `/j/XXXXX` on your phone using **mobile data** (not the venue Wi-Fi) and leave it on the form; do not submit yet (or submit once to verify and then edit it during the demo).
- [ ] Scan the QR code on the host screen with your phone's camera — confirm it resolves to the join URL. *(The QR uses `window.location.origin`, so it only works on the deployed HTTPS URL — it will point to `localhost` if you present from a local build.)*
- [ ] Backup demo video downloaded on the laptop **and** its link ready in the deck notes/email.
- [ ] Phone hotspot available; notifications and Slack/Teams muted; laptop plugged in; screen mirroring tested.

## Demo flow (3:30)

| Time | Do | Say | If it breaks |
| --- | --- | --- | --- |
| 0:00 | Switch to tab A (host screen). Point at the prompt and the big QR card on the empty splash. | "This is what the facilitator sees. Before anyone joins, the screen is just the prompt and a big QR code." | If the page is slow, talk through tab C (DEMO wall) |
| 0:20 | "Can you scan that QR and check in? Pick whatever cat matches your energy right now." | "Name, mood, optional caption. Cataas renders their words onto the cat." | If they can't scan: "No problem — I'll do it from my phone." Use your phone |
| 0:45 | First card lands. Point at the **Just in** badge, the arrival toast, and the pulse chip that just ticked up. | "And there's [name]'s cat, live on everyone's screen. Same cat for every viewer, every refresh." | If nobody joins: submit from your pre-loaded phone now |
| 1:10 | Click a **Room pulse** chip (e.g. Confused) → the wall dims everything else and shows "Showing 1 Confused cat of 8". Click **Show all**. | "The pulse is also a filter. Three people said Confused — that's where I'd slow down." | Skip; continue |
| 1:35 | Click any cat card → **spotlight** opens. Press → once, then Esc. | "One cat, full size, with their caption. Arrow keys browse the wall; Esc closes it." | Skip; continue |
| 2:00 | Press **F** (or click **Present**) to hide the chrome for a clean projector view; Esc exits. | "For the projector, Present mode strips the controls and leaves the room." | Skip; controls come back with Esc |
| 2:15 | Back on controls: click **Start after check-in** → the closing prompt *"How are you leaving today?"* is prefilled → **Start after check-in**. Hold up your phone: the page you left open has switched to the after form, name, mood and caption still filled in. | "Same board, same QR. After the session it asks the closing question, and anyone who left the page open flips to it without scanning again. Their last answer is already in the form." | If a phone does not switch, scan the same QR again |
| 2:40 | Ask the panel to check in again (or submit from your phone), then click **Compare before → after**. Point at one pair: opening cat on the left, closing cat on the right, the shift pill, then the before/after room pulse. Mention the public board has the same **After wall / Before → After** switch (and `/board/DEMO?view=compare` shows the seeded example). | "Each person's opening and closing cats, side by side. Not two anonymous polls: the same person, paired by the browser they checked in from. This is the before and after for the whole room, and here is who did not come back. The same view is on the public wall, so the projector does not need my host screen." | Use tab D (`/board/DEMO?view=compare`) or the screenshots if nobody re-submits |
| 3:15 | Return to the deck (Slide 6). | "So that's the product. Now — how Cataas actually powers it." | Move on |

## Reset after the demo (for the next rehearsal)

- Create a new board rather than reusing the one you just demoed; boards expire in 24 h and the old ones don't matter.
- `/board/DEMO` resets on every server boot; if you want it fresh without redeploying, just create a new board and pre-seed it manually by submitting 3–4 cats from your phone before the session.

## If there's an outage during the interview

1. **Cataas slow/unreachable:** the preview may fall back to the hand-drawn SVG placeholder. Acknowledge it: *"Cataas is having a moment — this is the placeholder that keeps the check-in usable. Normally that's a real cat from the API."* The flow still works end to end.
2. **Render cold start/link not loading:** switch to the backup video; mention the free-tier cold start and that a keep-alive ping is configured.
3. **Laptop/network failure:** play the video from your phone; keep the deck PDF offline too.
