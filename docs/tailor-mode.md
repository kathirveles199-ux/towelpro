# Tailor mode (Phase 1 web app) – front end with sample data

**Status:** working front end for client review. **Not** connected to a server or database yet.
Open `tailor.html` (in development: `npm run dev`, then `/tailor.html`).
Demo sign-in: `T07` / `124680` or `T12` / `432197` (sample accounts only).

## What it does (rule IDs from "TOWEL PRO – Requirements & Workflow" v1.0)

| Screen / behaviour | Rules |
|---|---|
| Sign in with employee ID + PIN | T-01 |
| Hours follow the clock: 9–10, 10–11 … 5–6 (9 slots). Starting at 9:40 gives a short 9:40–10:00 slot, then 10–11. Each slot is a bead on the "seam" timeline | T-04, T-05 |
| When a slot ends: sound plays, entry sheet opens. The next slot starts on the clock anyway; finished slots stay "due" and the app keeps asking until they are entered. A phone that slept catches up and lists every due slot | T-06, BR-04 |
| With no job order active, a finished hour stays Missed until one is. Ending the shift saves it with no pieces (client, 23 Dec 2026) | T-06, BR-04 |
| Admin can unlock entries (Settings): a tailor may then correct their own hours of today until the supervisor approves them; old figures stay in the audit log (client, 23 Dec 2026) | T-07 |
| Tap any past hour to open a read-only pop-up of its production and maintenance (also from My work). Saved entries cannot be edited by the tailor. Hours not worked show "No work recorded" instead of being greyed out | T-07 |
| Pause for breaks: the slot still ends on the clock; paused time only reduces working hours | T-08, BR-15 |
| Repair alert pauses working time until the supervisor marks it fixed | T-09, BR-05 |
| End shift early → the current slot closes now as a part slot → enter it → shift closes | T-10 |
| After 6 PM: "Add overtime hour" (runs to the next clock hour, repeatable) or "End shift" | T-20 |
| Several lines per slot. Towel type and size come from the job order's items; any item can be stitched at ¼, ½ or ¾ inch | T-11, T-12, T-14 (proposed) |
| **Parallel orders (20 Dec 2026):** when more than one order is active, each line starts with **Job order** chips; the order the supervisor assigned is pre-selected and marked "your order". One hour can mix orders. Choosing another order clears that line's towel, size, stitch and colour. With no order active, the hour is submitted with no pieces | Client's decisions 20 Dec |
| Rate per stitch size comes from the job order (sample: ¼ = 30 paise, ½ = 80 paise, ¾ = ₹1) and is saved on each line | T-13, BR-02 |
| Today's total: stitched, approved, returned, net (= stitched − returned) | T-15 |
| Rupee earnings shown only at shift end, approved pieces only | T-16, T-17, BR-01, BR-03 |
| Needle change sends an alert; thread (kg) and oil (count) are logged | T-18, T-19 |
| Warning if pieces would exceed the item's remaining balance | BR-07 (proposed) |
| My work: today's hours, last month's earnings and the last 7 days | – |
| Tamil / English switch | – |

## Layout (December 2026 refinement)
One panel style throughout: white panels with a thin border and the same 14px corners on a light blue-grey background. Navy, indigo and amber stay; green means done or OK, amber means needs entry, red means repair or returned.

**Home, top to bottom**
1. **Header (one sticky bar):** name, employee ID, machine, bill number, current time, date and shift, language, sign out. About 60px tall; on phones under 400px the time and shift go on a second line (about 82px). Content is never hidden under it.
2. **Production panel:** an amber band at the top when an hour still needs pieces ("9:38 am – 10:00 am – pieces not entered" + **Enter pieces**); the running hour with a coloured top band (indigo = working, slate = break, red = repair, brown = overtime), the large countdown, a progress bar, and **Pause / Resume** and **Repair** buttons (58px tall). After 6 PM the same panel offers **Add overtime hour / End shift**.
3. **Today's hours** (inside the production panel): one cell per clock hour plus overtime hours. Entered = indigo with the piece count · Now = amber outline that fills as the hour passes · Paused = slate outline with a pause sign · **Missed** = amber with a warning sign (finished, pieces not entered; tap it to see, use Enter pieces to fill it) · Later = dashed · a past hour with no work shows "–". A **red strip** along the bottom marks an hour in which a repair stopped work. A small legend explains the colours. All 9 hours fit on a 320px phone; with overtime the row scrolls sideways and keeps the current hour in view.
4. **Machine & alerts:** open issues first, each as a coloured row: repair requested (red, with the time the supervisor was notified), needle change requested (amber), machine changed (amber, can be dismissed). "No open issues. Machine running." in green when all is well. Below: needle, thread and oil logging.
5. **Today's total:** stitched, approved, returned and net in one strip; zero figures show in a quieter grey, and a line explains that figures appear after the first hour. Rates per piece sit underneath.
6. **End shift**, sound on/off, and the demo controls at the end.

**My work**
1. **Needs your attention:** hours still to enter (with an **Enter pieces** button), pieces returned today, and pieces waiting for approval; or "Nothing pending".
2. **Job order:** the tailor's assigned order (bill, customer, due date, items with colours, rate for each stitch size), then "Also active" with the other active orders. Not yet assigned: a note to choose the order when entering pieces.
3. **Today:** net pieces and hours, then each hour with a status tag (Missed, In progress, Waiting approval, Approved, N returned); tap for the read-only details.
3a. **Logging thread, oil and needle (20 Dec):** each row shows today's count under its name: "Today: 0.75 kg (2 times)" for thread, "Today: 45 ml (2 times)" for oil (in ml since 24 Dec; the admin's usual amount is filled in and can be changed), "Today: 1 change" for needles.
4. **Last month's earnings** (19 Dec, client's request): the last completed calendar month (on 19 Dec: November 2026), with total earnings in large type, days worked, approved and returned. Earnings = approved pieces × the rate on each entry.
5. **Last 7 days** (19 Dec): a total (days worked, approved, returned, earnings), then each of the 7 days before today with working hours, bill, stitched, approved, returned and earnings; a day not worked shows "Not worked". The figures are the same as the supervisor's Team tab for those days (sample data until the backend).

The **My work** tab shows an amber number when hours are waiting to be entered.

## Hour labels and shifts (20 Dec 2026)
Every hour label carries am/pm (client's request). The hour boxes show the range with the hour's own am/pm on a second line ("9–10 / am", "11–12 / am", "9–10 / pm"); chips and pop-ups read "9–10 am", "11 am–12 pm". A tailor on the Night shift sees 9–10 pm … 5–6 am, and the header names the shift. Overtime can be added until 2 hours before the same shift starts again; after that the screen says the next shift starts soon.

## Sounds
Each event has its own short tune (`src/shared/sounds.js`, no sound files). Notes ring on and fade slowly, in a high register that carries over machine noise:
hour finished (three rising notes) · hour saved (one clear note) · repair sent (falling twice) · needle alert (two quick high notes) ·
repair fixed (rising four notes) · pieces approved (quick sparkle) · approved with returns (falling three) · machine changed (back and forth) ·
6 PM (slow soft falling) · shift ended (four falling notes).
Supervisor mode: new repair alert (repeats three times), new needle alert (single ping), batch approved (one clear note).
**Locked sound set: Factory floor** (chosen by the client): an electric alarm buzzer when the hour is over, a short buzz when saved, the sewing-machine motor sputtering and winding down for a repair and spinning up when fixed, a needle dropping, ka-ching when approved, cloth stitching when pieces are returned for rework, a stool rolling and a machine starting on a machine change, the mill hooter at 6 PM, a light switch at shift end; the supervisor hears a jammed machine with spanners, and a needle snapping. A **Sound on / off** button is on each screen. The demo controls also have a "Hear each sound" row.

## Brand
The header shows the TOWEL PRO mark (a towel square with the amber stitched hem from the sign-in screen, "TP") and the wordmark. On phones under 600px it sits at the right of the second header line. The same mark is the browser tab icon (`public/towelpro-mark.svg`); the header version is `src/shared/Brand.jsx`.

The brand (logo, colours, fonts) is described in `docs/brand.md`. Since Dec 2026 the interface uses Manrope for English and Hind Madurai for Tamil, with colours from `src/shared/brand.css`.

## Files

| File | Purpose |
|---|---|
| `tailor.html` | Page entry for tailor mode (the old prototype stays at `index.html`, unchanged). |
| `src/tailor/rules.js` | Business rules as plain functions (clock slots, overtime, pauses, validation, totals, earnings, hours). Money is in paise to avoid rounding errors. Standard hours (9–6) are in `SCHEDULE`, later from Settings. |
| `src/tailor/state.js` | Every tailor action (start, pause, repair, save slot, add overtime, end shift) as one reducer, plus the demo clock. Each action becomes an API call later. |
| `src/tailor/sampleData.js` | Invented tailors, job order and history. Sample data only. |
| `src/tailor/i18n.js` | English and Tamil wording. **Tamil needs review by the client.** |
| `src/tailor/App.jsx` | Shell: compact header, tabs (with the missed-hours badge), clock tick, event sounds. |
| `src/tailor/Home.jsx` | Production panel, machine & alerts, today's total with rates, shift summary. |
| `src/tailor/SlotTimeline.jsx` | Today's hours strip with its six states and legend, and the read-only hour details. |
| `src/tailor/SlotSheet.jsx` | The entry form for a finished slot, with validation. |
| `src/tailor/MyWork.jsx` | Needs your attention, job order, today's hours with status tags, earlier days. |
| `src/tailor/tailor-mode.css` | Tailor-only layout (loaded only by `tailor.html`, every rule under `.tm`, so supervisor mode is unaffected). |
| `src/tailor/DemoPanel.jsx` | Demo-only: a demo day starting 9:38 AM where 1 hour = 1 minute, skip ahead 1 hour, simulate supervisor approval and repair fix. Remove once supervisor mode exists. |
| `src/tailor/rules.test.js` | 24 automated tests for the rules and the workflow (incl. the hour states). Run `npm test`. |

## How it was tested
- `npm test`: 22 tests pass (clock slots incl. late/early start, catch-up after sleep, 9-slot day, overtime, pauses across the hour, repair, every stitch on every item, stitch-to-rate mapping, balance warning, end shift, earnings, demo clock).
- Full demo day walked through in the browser: 9:38 start → slots on the clock → catch-up → 6 PM overtime prompt → overtime hour → end shift → summary. No console errors.
- `npm run build` succeeds.
- Walked through sign-in → start → hour end → entry → approval → repair → end shift → My work in a 390px-wide phone browser, in English and Tamil; no console errors.
- December 2026 refinement: `npm run build` succeeds; `npm test` 56 pass. Walked through at 320px Tamil, 360px English, 390px English, 412px Tamil, 844×390 landscape and 1280×800: start → timer counts down → pause (slate band, paused cell) → resume → repair (red band, red alert row) → supervisor marks fixed (cleared) → hour ends → entry sheet opens → closed it → hour shows **Missed** with the red repair strip and the My work badge → entered 42 pieces → approved 40 / returned 2 → My work shows the returned pieces and tags. Supervisor page in the same browser saw the live repair, marked it fixed, saw the entry and approved it; the tailor screen updated. No sideways overflow, header never covers content, the last panel always ends above the tab bar, no console errors.
- Responsive check (automated, no sideways overflow): 320px and 360px phones, phone landscape (844×390), tablet (768×1024), desktop (1280×800). Every screen also checked in Tamil at 320px, the hardest case.

## Responsive rules
- Mobile-first single column, max 560px wide and centred on larger screens; the header spans the full width.
- Below 400px the header's time and shift go on a second line; below 360px the Pause/Repair icons sit above their words and the hour cells narrow so all 9 still fit; at 360px and below the totals strip becomes 2 × 2.
- Phone landscape: header stops sticking and the tab bar shrinks, to free up height.
- Buttons wrap their labels instead of overflowing (Tamil labels are longer).
- Font: Hind Madurai (Tamil + Latin, full-height numbers), bundled with the app so it works without internet.

## Known limitations
- **No server:** data is kept only in this browser (localStorage) so the demo survives a refresh. Real records, real sign-in and PIN checks, and the supervisor's alerts need the backend.
- Approval and repair-fixed are simulated from the demo panel.
- Floor-wide "already entered" counts for the balance warning are sample numbers.
- Standard hours (9 AM–6 PM) are fixed in code for now; they will come from Settings & Masters.
- Times use the phone's own clock. In production the server's clock should decide slot times, so a phone set to the wrong time cannot shift them.
- If a tailor never presses End shift, the day stays open; auto-closing at a set time needs the backend.
- Sound needs the phone volume on. Phones allow sound only after the page has been tapped once; the app unlocks sound on the first tap.
- There is no mute switch yet; it can go in Settings.
- Bonus rules are not included (later phase).
- **Not built (by decision, Dec 2026):** messages from the supervisor to a tailor ("supervisor instructions"), and a rework flow in which the tailor marks returned pieces as reworked and sends them back for approval. Returned pieces are shown, with the note to rework them and hand them to the supervisor.

## Changes of 22–23 Dec 2026
Rates come from the chosen item, so they appear once the towel type and size are chosen. Needle thread is logged in kg or metres (picked for each entry) and bobbin thread in kg.
- **Entry after an order is finished (23 Dec):** the entry sheet for a waiting hour also offers orders whose stitching was finished after that hour began.
