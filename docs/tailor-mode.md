# Tailor mode (Phase 1 web app) – front end with sample data

**Status:** working front end for client review. **Not** connected to a server or database yet.
Open `tailor.html` (in development: `npm run dev`, then `/tailor.html`).
Demo sign-in: `T07` / `1234` or `T12` / `4321` (sample accounts only).

## What it does (rule IDs from "TOWEL PRO – Requirements & Workflow" v1.0)

| Screen / behaviour | Rules |
|---|---|
| Sign in with employee ID + PIN | T-01 |
| Hours follow the clock: 9–10, 10–11 … 5–6 (9 slots). Starting at 9:40 gives a short 9:40–10:00 slot, then 10–11. Each slot is a bead on the "seam" timeline | T-04, T-05 |
| When a slot ends: sound plays, entry sheet opens. The next slot starts on the clock anyway; finished slots stay "due" and the app keeps asking until they are entered. A phone that slept catches up and lists every due slot | T-06, BR-04 |
| Tap any past hour to open a read-only pop-up of its production and maintenance (also from My work). Saved entries cannot be edited by the tailor. Hours not worked show "No work recorded" instead of being greyed out | T-07 |
| Pause for breaks: the slot still ends on the clock; paused time only reduces working hours | T-08, BR-15 |
| Repair alert pauses working time until the supervisor marks it fixed | T-09, BR-05 |
| End shift early → the current slot closes now as a part slot → enter it → shift closes | T-10 |
| After 6 PM: "Add overtime hour" (runs to the next clock hour, repeatable) or "End shift" | T-20 |
| Several lines per slot. Towel type and size come from the job order's items; any item can be stitched at ¼, ½ or ¾ inch | T-11, T-12, T-14 (proposed) |
| Rate per stitch size comes from the job order (sample: ¼ = 30 paise, ½ = 80 paise, ¾ = ₹1) and is saved on each line | T-13, BR-02 |
| Today's total: stitched, approved, returned, net (= stitched − returned) | T-15 |
| Rupee earnings shown only at shift end, approved pieces only | T-16, T-17, BR-01, BR-03 |
| Needle change sends an alert; thread (kg) and oil (count) are logged | T-18, T-19 |
| Warning if pieces would exceed the item's remaining balance | BR-07 (proposed) |
| My work: today's hours and earlier days | – |
| Tamil / English switch | – |

## Sounds
Each event has its own short tune (`src/shared/sounds.js`, no sound files). Notes ring on and fade slowly, in a high register that carries over machine noise:
hour finished (three rising notes) · hour saved (one clear note) · repair sent (falling twice) · needle alert (two quick high notes) ·
repair fixed (rising four notes) · pieces approved (quick sparkle) · approved with returns (falling three) · machine changed (back and forth) ·
6 PM (slow soft falling) · shift ended (four falling notes).
Supervisor mode: new repair alert (repeats three times), new needle alert (single ping), batch approved (one clear note).
**Sound style**, chosen on the device. Three designed packs: **Factory floor** (default; each event sounds like its object: wall clock and chime for the hour, pen and stamp when saved, a de-chained, de-geared sound for a repair (gear teeth skip and grind, the chain falls off rattling, the motor spins free), a geared-up sound when fixed (chain catches, ka-chunk, motor shifts up through two gears), a needle dropping, ka-ching when approved, a bundle dropped back when returned, the mill hooter at 6 PM, a light switch at shift end; supervisor hears a jammed machine with spanners, and a needle snapping), **Modern** ( glides, swells, chord blooms, whooshes; **Nature**: wind chimes, water drops, birdsong, crickets, breeze), eight note-tune instruments, or Off. The demo controls also have a "Hear each sound" row.

## Files

| File | Purpose |
|---|---|
| `tailor.html` | Page entry for tailor mode (the old prototype stays at `index.html`, unchanged). |
| `src/tailor/rules.js` | Business rules as plain functions (clock slots, overtime, pauses, validation, totals, earnings, hours). Money is in paise to avoid rounding errors. Standard hours (9–6) are in `SCHEDULE`, later from Settings. |
| `src/tailor/state.js` | Every tailor action (start, pause, repair, save slot, add overtime, end shift) as one reducer, plus the demo clock. Each action becomes an API call later. |
| `src/tailor/sampleData.js` | Invented tailors, job order and history. Sample data only. |
| `src/tailor/i18n.js` | English and Tamil wording. **Tamil needs review by the client.** |
| `src/tailor/App.jsx` | Shell: header, tabs, clock tick, hour-end sound. |
| `src/tailor/Home.jsx` | Hour block, totals, maintenance, rates, shift summary. |
| `src/tailor/SlotTimeline.jsx` | The slot beads (9 standard + overtime) and slot details. |
| `src/tailor/SlotSheet.jsx` | The entry form for a finished slot, with validation. |
| `src/tailor/MyWork.jsx` | Today's hours and earlier days (shown as a list so it fits small phones). |
| `src/tailor/DemoPanel.jsx` | Demo-only: a demo day starting 9:38 AM where 1 hour = 1 minute, skip ahead 1 hour, simulate supervisor approval and repair fix. Remove once supervisor mode exists. |
| `src/tailor/rules.test.js` | 22 automated tests for the rules and the workflow. Run `npm test`. |

## How it was tested
- `npm test`: 22 tests pass (clock slots incl. late/early start, catch-up after sleep, 9-slot day, overtime, pauses across the hour, repair, every stitch on every item, stitch-to-rate mapping, balance warning, end shift, earnings, demo clock).
- Full demo day walked through in the browser: 9:38 start → slots on the clock → catch-up → 6 PM overtime prompt → overtime hour → end shift → summary. No console errors.
- `npm run build` succeeds.
- Walked through sign-in → start → hour end → entry → approval → repair → end shift → My work in a 390px-wide phone browser, in English and Tamil; no console errors.
- Responsive check (automated, no sideways overflow): 320px and 360px phones, phone landscape (844×390), tablet (768×1024), desktop (1280×800). Every screen also checked in Tamil at 320px, the hardest case.

## Layout
- Mobile-first single column, max 560px wide and centred on larger screens; the header spans the full width.
- Below 380px: totals become 2 × 2 and the entry form stacks one field per row.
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
