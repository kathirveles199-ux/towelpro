# Supervisor mode – stage 1 (front end with sample data)

**Status:** working front end for client review. **Not** connected to a server or database yet.
Open `supervisor.html` (in development: `npm run dev`, then `/supervisor.html`).
Demo sign-in: `S01` / `5678` (sample account only).

**Stage 1:** Dashboard and Production Floor, with batch approval and alerts.
**Stage 2 (next):** Machine Management, Employee Development, Production Handover.

## What it does (rule IDs from "TOWEL PRO – Requirements & Workflow" v1.1)

| Screen / behaviour | Rules |
|---|---|
| Sign in with employee ID + PIN | – |
| Dashboard cards: present, machines running (and how many under repair), submitted, to approve, approved, returned | S-01 |
| Alerts first: machine repair and needle change, with **Mark fixed** / **Mark done** | S-01, BR-05, T-18 |
| Machine map M01–M20 coloured by status (working, break, repair, entry due, not started); tap to open | S-02 |
| Pieces by clock hour across the floor (9–10 … 5–6) | S-03 |
| Active job order: ordered, stitched so far, balance | S-01 |
| Production floor: filter by clock hour; per machine submitted, rework, approved | S-04, S-05, S-07 |
| **Count & approve**: tick the bundles counted, enter returns **per entry line**; approved = stitched − returned | S-06, BR-08, BR-09 |
| Tap a tailor to see their day slot by slot | S-04 |
| Tamil / English switch; built for tablets and phones | – |

## Link with tailor mode (demo only)
On the **same device and browser**, tailor mode and supervisor mode talk to each other:
- A tailor's entries, status and alerts appear live on the supervisor's screens (marked **Live**).
- The supervisor's approvals and repair fixes reach the tailor's phone screen; a fixed repair resumes their working time.
- Both modes share the demo clock, so "Demo day" in tailor mode moves the supervisor's time too.

To demo: open `tailor.html` and `supervisor.html` in two tabs of the same browser.
Across **different** phones and tablets this needs the backend (each mode will read and write through the API).

## Files

| File | Purpose |
|---|---|
| `supervisor.html` | Page entry for supervisor mode. |
| `src/supervisor/floor.js` | Supervisor rules as plain functions: 20-machine sample floor, live tailor view, dashboard figures, pieces by hour, alerts, batch approval and return validation. |
| `src/supervisor/floor.test.js` | 14 automated tests, including the two-way link with tailor mode. |
| `src/supervisor/App.jsx` | Shell, sign-in, tabs, shared clock, toast. |
| `src/supervisor/Dashboard.jsx` | Alerts, cards, machine map, pieces by hour, job order. |
| `src/supervisor/Floor.jsx` | Hour filter and machine cards. |
| `src/supervisor/TailorSheet.jsx` | A tailor's day and the count-and-approve form. |
| `src/supervisor/i18n.js` | English and Tamil wording. **Tamil needs review by the client.** |
| `src/supervisor/supervisor.css` | Supervisor layout (builds on the tailor styles). |
| `src/shared/bus.js` | The demo link between the two modes (browser storage). Replaced by the API later. |

## How it was tested
- `npm test`: 36 tests pass (22 tailor + 14 supervisor).
- Two pages in one browser: the tailor entered pieces and raised a repair; the supervisor saw it live, approved 158 of 160 with 2 returned and marked the repair fixed; the tailor's screen updated and the repair pause ended. No console errors.
- Screen sizes: 320px and 390px phones (English and Tamil), 768px and 1024px tablets. No sideways scrolling (the hour filter scrolls within its own row by design).

## Known limitations
- 19 tailors are **sample data**, generated the same way every time for a given day and time. Before 9 AM nobody is present; after 6 PM everyone shows "Shift over".
- The link between modes works only on one device; real multi-device use needs the backend.
- Reassigning a tailor to a spare machine, machine costs and consumables come in stage 2 (Machine Management).
- Approvals cannot be undone yet; a correction flow with a reason (BR-13) comes with the backend audit log.
- "To approve" counts can be large in the demo because sample tailors leave the last two hours uncounted.
