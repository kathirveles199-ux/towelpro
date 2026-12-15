# Tailor mode (Phase 1 web app) – front end with sample data

**Status:** working front end for client review. **Not** connected to a server or database yet.
Open `tailor.html` (in development: `npm run dev`, then `/tailor.html`).
Demo sign-in: `T07` / `1234` or `T12` / `4321` (sample accounts only).

## What it does (rule IDs from "TOWEL PRO – Requirements & Workflow" v1.0)

| Screen / behaviour | Rules |
|---|---|
| Sign in with employee ID + PIN | T-01 |
| Start begins an hourly timer; each hour is a bead on the "seam" timeline | T-04, T-05 |
| Hour ends → sound plays → entry sheet opens; next hour starts only after saving | T-06, BR-04 |
| Tap an hour bead to see its production and maintenance | T-07 |
| Pause for breaks (paused time not counted) | T-08, BR-15 |
| Repair alert pauses the timer until the supervisor marks it fixed | T-09, BR-05 |
| End shift → enter the part-hour → shift closes | T-10 |
| Several towel/stitch lines per hour; choices limited to the active job order's items | T-11, T-12, T-14 (proposed) |
| Rate per piece shown per stitch | T-13 |
| Today's total: stitched, approved, returned, net (= stitched − returned) | T-15 |
| Rupee earnings shown only at shift end, approved pieces only | T-16, T-17, BR-01, BR-03 |
| Needle change sends an alert; thread (kg) and oil (count) are logged | T-18, T-19 |
| Warning if pieces would exceed the item's remaining balance | BR-07 (proposed) |
| My work: today's hours and earlier days | – |
| Tamil / English switch | – |

## Files

| File | Purpose |
|---|---|
| `tailor.html` | Page entry for tailor mode (the old prototype stays at `index.html`, unchanged). |
| `src/tailor/rules.js` | Business rules as plain functions (timer, validation, totals, earnings, hours). Money is in paise to avoid rounding errors. |
| `src/tailor/state.js` | Every tailor action (start, pause, repair, save hour, end shift) as one reducer. Each action becomes an API call later. |
| `src/tailor/sampleData.js` | Invented tailors, job order and history. Sample data only. |
| `src/tailor/i18n.js` | English and Tamil wording. **Tamil needs review by the client.** |
| `src/tailor/App.jsx` | Shell: header, tabs, clock tick, hour-end sound. |
| `src/tailor/Home.jsx` | Hour block, totals, maintenance, rates, shift summary. |
| `src/tailor/HourTimeline.jsx` | The hour beads and hour details. |
| `src/tailor/HourSheet.jsx` | The hourly entry form with validation. |
| `src/tailor/MyWork.jsx` | Today's hours and earlier days (shown as a list so it fits small phones). |
| `src/tailor/DemoPanel.jsx` | Demo-only: 1 hour = 1 minute, simulate supervisor approval and repair fix. Remove once supervisor mode exists. |
| `src/tailor/rules.test.js` | 16 automated tests for the rules and the workflow. Run `npm test`. |

## How it was tested
- `npm test`: 16 tests pass (timer and pauses, must-enter-before-next-hour, validation, balance warning, net/earnings, hours, repair pause/resume, end shift, approval).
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
- The 8-bead timeline assumes an 8-hour shift; real shift length will come from Settings.
- Sound needs the phone volume on; some phones block sound until the page has been tapped once.
- Bonus rules are not included (later phase).
