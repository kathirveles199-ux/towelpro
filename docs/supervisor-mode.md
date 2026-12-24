# Supervisor mode – stages 1 and 2 (front end with sample data)

**Status:** working front end for client review. **Not** connected to a server or database yet.
Open `supervisor.html` (in development: `npm run dev`, then `/supervisor.html`).
Demo sign-in: `S01` / `567809` (sample account only).

**Stage 1:** Dashboard and Production Floor, with batch approval and alerts.
**Stage 2 (done):** Machine Management, Employee Development, Production Handover. All 5 supervisor tabs now exist.

## What it does (rule IDs from "TOWEL PRO – Requirements & Workflow" v1.2)

| Screen / behaviour | Rules |
|---|---|
| Sign in with employee ID + PIN | – |
| Dashboard cards: present, machines running (and how many under repair), submitted, to approve, approved, returned | S-01 |
| Alerts first: machine repair and needle change, with **Mark fixed** / **Mark done** | S-01, BR-05, T-18 |
| Machine map laid out like the factory floor: 3 columns, numbers running down each column (column 1 = M01–M07, column 2 = M08–M14, column 3 = M15–M20); coloured by status (working, break, repair, entry due, not started); tap to open. The layout lives in `src/shared/floorLayout.js` and will move to Settings & Masters | S-02 |
| Pieces by clock hour across the floor (9–10 … 5–6) | S-03 |
| Active job order: ordered, stitched so far, balance | S-01 |
| Production floor: filter by clock hour; per machine submitted, rework, approved | S-04, S-05, S-07 |
| **Count & approve**: tick the bundles counted, enter returns **per entry line**; approved = stitched − returned | S-06, BR-08, BR-09 |
| Tap a tailor to see their day slot by slot | S-04 |
| Tamil / English switch; built for tablets and phones | – |

## Changes of 22–23 Dec 2026
New **Attendance** tab (mark everyone, compared with Start), **Count and mark ready** in one step, delivery with sender and receiver, order summary PDF, custom dates, bobbin thread, and issuing oil bottles and other store items. Details: `docs/admin-mode.md`, "Client decisions (22–23 Dec 2026)".

## Stage 2 screens

### Machines tab – Machine Management (S-08 to S-10)
| Screen / behaviour | Rules |
|---|---|
| Period: Today, Last 7 days, Last 30 days. Totals: material cost, service cost, repairs, downtime | S-08 |
| One row per machine M01–M20: status, **assigned to** (who is on it now, after any machine change), material cost, service cost | S-08 |
| **Material cost** = thread (kg), needles and oil used on that machine × the price paid for that stock in Inventory (latest purchase on or before the day). The supervisor sees the total only; the thread/needle split is for the admin | S-08, A-06 |
| **Service cost** = parts fitted + mechanic's labour. Marking a repair fixed asks for the parts (from stock) and the labour charge; routine parts are recorded from the machine pop-up | S-08, BR-05 |
| Tap a machine: quantities used, history of consumables and repairs (downtime, cost, note) | S-08 |
| **Add consumable**: thread (kg, up to 2 decimals, max 5 kg at once), needles (whole numbers, max 20 at once) or oil (ml, max 1,000 at once) | S-09 |
| **Edit** any entry, including a tailor's. The correction shows who changed it, when, and the original figure | S-09, BR-12, BR-13 |
| A machine under repair shows **Change machine** and **Mark fixed** in its pop-up | S-10 |

### Team tab – Employee Development (S-11, S-12)
| Screen / behaviour | Rules |
|---|---|
| Filters: Today / Last 7 days / Last 15 days (changed 19 Dec: 15 days added, 3 days removed at the client's request), bill number, customer | S-11 |
| One row per tailor, **most approved pieces first** (client's choice). Shows approved, submitted, return % (quality), pieces per working hour (speed), days worked | S-12 |
| Return % of 3% or more is shown in red | S-12 |
| Tap a tailor: day-by-day table with bill number, submitted, approved, returned, and pieces still awaiting approval | S-12 |
| Pieces per hour = approved pieces ÷ hours in finished slots | S-12 |

### Handover tab – Production Handover (S-13 to S-15)
| Screen / behaviour | Rules |
|---|---|
| Choose the job order (bill). Flow: **Arrival** (pieces, date received) → **Stitching** (stitched, approved) → **To complete** (ordered − approved) → **Ready to dispatch** → **Dispatched** | S-13 |
| Item table: ordered, stitched, approved, to complete, ready, dispatched, per job order item | S-13 |
| **Mark ready to dispatch**, counted **per item** (client's choice), after finishing and packing. Cannot exceed approved pieces not yet marked ready | S-14, BR-10 |
| **Record dispatch**: date (not in the future), **received by** (name, required), pieces per item. Partial dispatch allowed; cannot exceed pieces ready and not yet sent | S-15, BR-11 |
| When every piece is dispatched the job order shows **complete** | BR-11 |
| Dispatch and "marked ready" history with who recorded it | S-15, BR-13 |

## Link with tailor mode (demo only)
On the **same device and browser**, tailor mode and supervisor mode talk to each other:
- A tailor's entries, status and alerts appear live on the supervisor's screens (marked **Live**).
- The supervisor's approvals and repair fixes reach the tailor's phone screen; a fixed repair resumes their working time.
- Both modes share the demo clock, so "Demo day" in tailor mode moves the supervisor's time too.

To demo: open `tailor.html` and `supervisor.html` in two tabs of the same browser.
Across **different** phones and tablets this needs the backend (each mode will read and write through the API).


## Link with admin mode (demo only)
- Job orders and which are active come from the admin; consumable prices come from Inventory. Several orders can be active at once (20 Dec 2026): the dashboard has a progress card per active order, and **Make active** or **Stitching finished** on the owner's side shows here without a reload.
- **Shifts (20 Dec):** with more than one shift, the floor and the pieces-by-hour chart have shift chips (Day / Night …). They show the running shift unless another is chosen; the hour chips and bars follow that shift (a night shift 9–10 pm … 5–6 am). The header names the running shift.
- **Assigning tailors to orders (20 Dec):** tap a tailor on the floor → **Job order** → choose an active order. It applies from now and is pre-selected on that tailor's entry screen. Floor cards show each tailor's bill; chips filter the floor by order (only that order's pieces are counted).
- The handover list shows each order as Active, Queued, Stitching done or Complete.
- The owner can do everything the supervisor can. Both pages write to the same floor record and take in each other's changes live; the history shows who did what (S01 or A01).
- Cancelled orders are not listed. Material cost uses the Inventory price in force on each entry's day.
- **Parts (owner's notes):** Mark fixed asks for the parts replaced (part, quantity, cost) and the labour charge; service cost = labour + parts. The machine pop-up lists the machine's parts and has **Record parts changed** for routine maintenance.
- **Parts from stock (19 Dec):** the part list shows how many are in stock and fills in the cost from the stock price (editable). A part cannot be saved if stock is short; **Received now** records a part bought on the spot (quantity, price, shop) into Inventory, then it can be fitted.
- **Handover:** **Count on arrival** (pieces received vs the bill, who checked) and **Record damaged pieces** (item, pieces, reason, checked by). Damaged pieces are not good pieces and cannot be dispatched.
- **Start your shift (client's decision, 21 Dec 2026):** after signing in, the supervisor sees a clock screen with the date, their shift and a **Start** button. Nothing else opens until they press Start: that is their in time. **End shift** (top of the Dashboard, with a confirmation) is their out time. **Start again** after ending keeps the first in time. If they never press End, the out time becomes the end of the shift once overtime can no longer run (marked "auto").
- **Own attendance:** a supervisor cannot mark or correct their own attendance ("Your own: the owner corrects it"). They still mark helpers and the other supervisor.
- **Attendance (S-16, S-17):** tap **Attendance** on the Present card. Today and the last 7 days: mark helpers and supervisors present or absent, correct a forgotten sign-out. Each change shows who made it and keeps the earlier version. The Present card counts everyone.
- The floor map, hours and sign-in follow the owner's Settings (shift timings, layout, who is on which machine, PINs). A machine with no tailor shows as an empty tile.
- On earlier sample days, the sample breakdowns (T04, T15) now count as fixed after 40 minutes. Before, those two tailors lost the rest of every earlier day, so their Team history was too low.

## Machine change during a repair (BR-05a)
When a machine breaks, the supervisor can move the tailor to another machine so they keep stitching.
- Where: the **Change machine** button on a repair alert, or in the tailor's pop-up while their machine is under repair.
- The supervisor taps the machine to move to. The two tailors **swap**: the other tailor moves to the broken machine and waits for the repair. There is one machine per tailor, so there are no spare machines.
- A machine that is itself under repair cannot be picked.
- The repair alert stays with the **broken machine**: it now shows the tailor on that machine and "Raised by …, who moved to another machine".
- Time lost to the repair is counted against whoever was sitting at the broken machine at the time.
- The moved tailor's phone shows the new machine number and a notice, plays a "machine changed" sound, and their repair pause ends.
- The tailor's pop-up lists today's machine changes.
- To confirm with the client: whether the tailor who moved onto the broken machine should be paused on their phone too (for now they are only shown as "Repair" on the supervisor's map).

## Date and shift
Both modes show today's date and the shift (9 AM – 6 PM) at the top. On phones they sit on a second line.

## Sound
The locked Factory floor set (see tailor-mode.md). A Sound on / off button is on the dashboard; the choice is kept on that device.

## Brand
The header starts with the TOWEL PRO mark and wordmark (`src/shared/Brand.jsx`); below 720px it moves to the right of the date line. On the smallest phones (360px and under) the language button shows only its icon, so the role name fits.

The brand (logo, colours, fonts) is described in `docs/brand.md`.

## Files

| File | Purpose |
|---|---|
| `supervisor.html` | Page entry for supervisor mode. |
| `src/supervisor/floor.js` | Supervisor rules as plain functions: 20-machine sample floor, live tailor view, dashboard figures, pieces by hour, alerts, batch approval and return validation. |
| `src/supervisor/floor.test.js` | 14 automated tests, including the two-way link with tailor mode. |
| `src/supervisor/App.jsx` | Shell, sign-in, side menu (`src/shared/SideMenu.jsx`), shared clock, toast. |
| `src/supervisor/Dashboard.jsx` | Alerts, cards, machine map, pieces by hour, job order. |
| `src/supervisor/Floor.jsx` | Hour filter and machine cards. |
| `src/supervisor/TailorSheet.jsx` | A tailor's day and the count-and-approve form. |
| `src/supervisor/stage2.js` | Stage 2 rules as plain functions: consumables, corrections, costs, repairs, team history, handover flow, ready and dispatch checks. Earlier sample figures live here; job orders now come from the admin (`src/shared/adminData.js`) and prices from Inventory (`src/shared/stock.js`). |
| `src/supervisor/stage2.test.js` | 10 automated tests for stage 2. |
| `src/supervisor/Machines.jsx` | Machines tab and the machine pop-up. |
| `src/supervisor/Team.jsx` | Team tab. |
| `src/supervisor/Handover.jsx` | Handover tab with the ready and dispatch forms. |
| `src/supervisor/FixSheet.jsx` | Mark fixed, with service cost and note. |
| `src/supervisor/Sheet.jsx` | Shared pop-up frame. |
| `src/supervisor/MachinePicker.jsx` | Machine change (swap). |
| `src/supervisor/i18n.js` | English and Tamil wording. **Tamil needs review by the client.** |
| `src/supervisor/supervisor.css` | Supervisor layout (builds on the tailor styles). |
| `src/shared/bus.js` | The demo link between the two modes (browser storage). Replaced by the API later. |

## How it was tested
- `npm test`: 107 tests pass (tailor, supervisor, admin, machine change, sounds, stage 2, inventory, history periods, last month, parallel orders). Re-run after the Inventory–Machines link and the 15-day Team period (19 Dec); the walkthroughs below pass again.
- 19 Dec, history periods at 390px English and 320px Tamil: Team shows Today / 7 / 15 days; Geetha (M07) 2,467 approved in 7 days and 5,734 in 15. Tailor T07's My work shows Last 7 days: 7 days worked, 2,869 approved, 82 returned, ₹2,052.10, each day matching Team; above it, November 2026 earnings ₹8,768.10 (30 days, 12,246 approved, 350 returned). No errors, no sideways scrolling.
- Stage 2 walkthrough at 390px English, 320px Tamil and 1280px laptop: marked a repair fixed with ₹450.50 and a note (a 3-decimal amount was refused); the cost showed on the machine row; added 2 needles (25 was refused); corrected it to 3 and the correction showed who, when and the original 2; filtered the team by bill 2476 and opened a tailor's day-by-day table; marked 300 pieces ready (empty and too-many were refused); recorded a dispatch of 500 to Ravi (missing name was refused); the earlier bill showed complete; everything stayed after a page reload. No console errors, no sideways scrolling of the page (the item table scrolls inside its box on phones).
- Two pages in one browser: the tailor entered pieces and raised a repair; the supervisor saw it live, approved 158 of 160 with 2 returned and marked the repair fixed; the tailor's screen updated and the repair pause ended. No console errors.
- Screen sizes: 320px and 390px phones (English and Tamil), 768px and 1024px tablets. No sideways scrolling (the hour filter scrolls within its own row by design).

## Known limitations
- 19 tailors are **sample data**, generated the same way every time for a given day and time. Before 9 AM nobody is present; after 6 PM everyone shows "Shift over".
- The link between modes works only on one device; real multi-device use needs the backend.
- Prices for thread, needles and oil come from **sample stock receipts** until the owner records real purchases in Inventory (see admin-mode.md).
- Earlier days (consumables, repairs, team history, earlier approvals, ready and dispatches, bill 2476) are **sample data**. Sample days include Sundays; real data will show only days worked.
- Corrections to ready-to-dispatch and dispatch records (undo, edit) are not built yet; they come with the backend audit log (BR-13).
- Machine costs over a period use today's machine assignment for "assigned to"; the backend will keep the full history.
- Approvals cannot be undone yet; a correction flow with a reason (BR-13) comes with the backend audit log.
- "To approve" counts can be large in the demo because sample tailors leave the last two hours uncounted.

**Menu (23 Dec 2026):** the sections are in a side menu, as in admin mode, instead of tabs at the bottom. Where this document says "tab", read "menu section".

**Who approved (24 Dec 2026):** each approved hour shows the approver's name and designation, to the tailor, supervisor and admin. Without a designation in Settings → People, their role is shown. It is the person's present designation, not the one on the day.
