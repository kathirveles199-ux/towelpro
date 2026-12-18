# Admin (owner) mode – stage 1 (front end with sample data)

**Status:** working front end for client review. **Not** connected to a server or database yet.
Open `admin.html` (in development: `npm run dev`, then `/admin.html`).
Demo sign-in: `A01` / `2580` (sample account only).

**Stage 1 (this release):** Dashboard, Production floor, Job orders, Machines, Employees.
**Stage 2 (next):** Attendance & Hours, Reports & Analytics (with Download for Excel, CSV), Settings & Masters.
**Waiting for the owner's details:** Inventory & Consumables (tab 5) appears in the menu marked "Waiting". Delivery & Dispatch (tab 6) shows the supervisor's handover for now (see below); the owner's own details for it will be added later.

**The owner can do everything the supervisor can** (client's decision, 18 Dec 2026): approve and return pieces, mark repairs fixed with the service cost, change machines, add and correct consumables, mark pieces ready to dispatch and record dispatches. Every action records who did it (A01 or S01).

All 10 tabs agreed in the requirements are in the menu. Stage 2 tabs are marked "Stage 2" and show what is coming.

## What it does (rule IDs from "TOWEL PRO – Requirements & Workflow" v1.2)

### Dashboard (A-01)
| Screen / behaviour | Rules |
|---|---|
| Everything on the supervisor dashboard: alerts, cards, machine map, pieces by hour, active job order | A-01, S-01 to S-03 |
| **Cost today**: tailor wages for approved pieces, material cost (thread, needles, oil at the admin's prices), service cost (repairs), total, and **cost per approved piece** | A-01, BR-01 |
| A bar shows how the day's cost splits between wages, material and service | A-01 |
| Alerts with **Mark fixed** (service cost and note), **Mark done** and **Change machine**, as for the supervisor. New alerts play the same sounds | T-18, BR-05, S-10 |

### Production floor (A-02)
| Screen / behaviour | Rules |
|---|---|
| The supervisor's floor: hour filter, per machine submitted, rework, approved | A-02, S-04, S-05 |
| **Full history**: step back day by day or pick a date (up to 30 days in the demo). Earlier days are read-only | A-02 |
| Tap a tailor to see their day slot by slot, for today or an earlier day | A-02 |
| **Count & approve** with returns per entry line, as for the supervisor (today only; earlier days are read-only) | S-06, BR-08, BR-09 |

### Job orders (A-03 to A-05)
| Screen / behaviour | Rules |
|---|---|
| List of all job orders with status: **Active** (the floor is on it), **Queued** (waiting), **Stitching done** (was active; packing and dispatch carry on), **Complete** (all dispatched). Filter by status | A-05, BR-06, BR-11 |
| **Create job order**: bill number, company, date received, time received (optional), received by, deadline | A-03 |
| **Rate per stitch size** (¼, ½, ¾ inch) on the order, in rupees with up to 2 decimals; used for every item in the order | A-04, BR-02, T-13 |
| One or more **items**: item name or number (optional), towel type, dimensions, colours (comma separated), quantity | A-04 |
| Checks: bill number required, unique (whatever the letter case), letters, numbers, `/` and `-` only; deadline on or after the date received; rates above zero and at most ₹10 a piece; quantities whole numbers; at least one item. Every problem is shown next to its field and the cursor goes to the first one | A-03, A-04 |
| A new order **waits in the queue** (client's choice). It can still be edited while queued; the bill number stays fixed | BR-06 |
| **Make active** (client's choice) asks for confirmation, then the whole floor switches to that order. The previous order becomes "Stitching done" | BR-06 |
| **Move back to queue** (client's decision, for an order made active by mistake): the order returns to the queue and the order it replaced becomes active again. Pieces already entered on it stay recorded at their rates. The card shows when it was active. Its existing items cannot be removed when it is edited later, and their IDs never change, so entries still point to the right item | BR-06, BR-02 |
| **Cancel order** (queued orders only), with an optional reason. It stays in the list marked **Cancelled**, so the record is kept; it cannot be made active and does not appear in the supervisor's lists. **Restore to queue** undoes a cancellation | BR-13 |
| **Details**: the production flow arrival → stitched → completed (approved) → remaining → ready for delivery → dispatched, overall and per item, plus the rates | A-05, S-13 |

### Machines (A-06)
| Screen / behaviour | Rules |
|---|---|
| One row per machine with status, who is on it, and **every cost column**: thread, needles, oil, material, service, cost per machine; totals for all machines | A-06 |
| Period: Today, Last 7 days, Last 30 days | A-06 |
| **Consumable prices**: thread per kg, needle each, oil per top-up. Saving records who changed what and when (price changes list) | A-06, BR-13 |
| A new price applies **from the start of the day it is saved** (client's decision). Each consumable entry is costed at the price in force on its day, so past costs never change | A-06 |
| Tap a machine: its quantities, consumable and repair history, the cost split, and the supervisor's **Add consumable**, **Edit**, **Mark fixed** and **Change machine** | A-06, S-09, S-10 |

### Delivery & Dispatch (tab 6, interim)
| Screen / behaviour | Rules |
|---|---|
| For now, the supervisor's Production Handover: flow per job order, **Mark ready to dispatch** per item, **Record dispatch** with date, receiver and pieces per item. Cancelled orders are not listed | A-08, S-13 to S-15 |
| The owner's own requirements for this tab are still to come; they will be added on top | A-08 |

### Employees (A-09, A-10)
| Screen / behaviour | Rules |
|---|---|
| Top bar: **grid or list** view, period (Today, Last 7 days, Last 30 days), search by name or ID, filter by role, **Create employee** | A-09 |
| One card per person with the **9 items**: name, present days, pieces stitched (submitted and approved, with Details), rates (grouped by stitch size, with details by date), bonus ("Later phase"), helper salary, total earnings, machine numbers worked, machine repairs with cost (information only) | A-10 |
| **Details**: a day-by-day table with submitted, approved, returned, rates × pieces and earnings, plus the repair list | A-10 |
| **Create employee**: role (tailor, helper, supervisor), name, employee ID (the next free number is suggested: T21, H05, S03), **phone number** (client's choice; 10-digit Indian mobile, +91 accepted), 4-digit PIN, and monthly salary for helpers | A-09 |
| Earnings = approved pieces × the rate saved on each entry, so a later rate change never alters past earnings | BR-01, BR-02 |

## How "Make active" reaches the other screens
The admin's data (job orders, active order, prices, new employees) is saved in one place that the tailor and supervisor screens read.
- When the admin makes an order active, the supervisor's header, dashboard and handover switch to it straight away, and a tailor's entry form offers the new order's items and rates.
- When the admin saves new prices, the supervisor's material cost uses them.
- The admin's approvals, fixes, machine changes, consumables and dispatches go into the same floor record as the supervisor's. Each page takes in the other's changes live, so neither overwrites the other.

In this demo the link works between tabs of the **same browser on one device**. Across devices it needs the backend.

To demo: open `admin.html`, `supervisor.html` and `tailor.html` in three tabs of the same browser.

## Files

| File | Purpose |
|---|---|
| `admin.html` | Page entry for admin mode. |
| `src/admin/rules.js` | Admin rules as plain functions: rupees to paise, job order checks, create, edit while queued, make active, move back to queue, cancel and restore, status, prices with change history, staff list, next free ID, employee checks, the 9-item employee card, dashboard cost. |
| `src/supervisor/actions.js` | The floor actions shared by supervisor and admin (approve, fix, change machine, consumables, ready, dispatch), each signed with who did it. |
| `src/admin/rules.test.js` | 19 automated tests for the admin rules. |
| `src/admin/App.jsx` | Shell: sign-in, header, 10-section menu, shared data, tabs. |
| `src/admin/CostStrip.jsx` | Dashboard cost figures (A-01). |
| `src/admin/FloorHistory.jsx` | Production floor with the day picker (A-02). |
| `src/admin/JobOrders.jsx` | Job order list, create/edit form, details, make active (A-03 to A-05). |
| `src/admin/AdminMachines.jsx` | Machine cost table and price entry (A-06). |
| `src/admin/Employees.jsx` | Employee cards, list, details and create form (A-09, A-10). |
| `src/admin/i18n.js` | English and Tamil wording; anything missing falls back to the supervisor's. **Tamil needs review by the client.** |
| `src/admin/admin.css` | Admin layout: side menu on wide screens, scrolling strip on phones. |
| `src/shared/adminData.js` | The shared admin data that all three modes read: sample job orders, active order, prices, and the price in force on any day. |

Changes to shared files:
- `src/supervisor/App.jsx` now uses the shared actions and takes in changes the owner makes in another tab (before, a supervisor page open at the same time could overwrite them).
- `src/supervisor/Floor.jsx` and `TailorSheet.jsx` gained a read-only switch, used only for earlier days in the admin's floor history.
- The supervisor and tailor screens now take the job orders and prices from `src/shared/adminData.js` instead of fixed sample values.
- `src/supervisor/floor.js`: earlier sample days now count their sample breakdowns as fixed (after 40 minutes; a needle change after 10). Before this, the two sample tailors with a breakdown (T04, T15) lost the rest of every earlier day, which under-counted their history in the supervisor's Team tab too.

## How it was tested
- `npm test`: 76 tests pass (tailor, supervisor, admin, machine change, sounds, floor layout).
- Admin walkthrough at 1366px and 1920px laptop, 1024px tablet (Tamil), 1280px (Tamil), 390px and 360px phone, 320px phone (Tamil):
  - a wrong PIN was refused;
  - the dashboard showed cost today and no fix buttons;
  - a tailor's pop-up had no approve option;
  - the floor stepped back to yesterday and opened a tailor's earlier day;
  - an empty job order showed 11 field errors with the cursor on the first;
  - a reused bill number, a deadline before receipt, a ₹12 rate and a 3-decimal rate were each refused;
  - bill 2501 was created with two items and waited in the queue.
- "Make active" in a second scenario: on bill 2501, with the supervisor and tailor pages open in other tabs:
  - the supervisor's header and job card switched to 2501 without a reload;
  - tailor T07 saw 2501;
  - 2481 became "Stitching done".
- Prices: thread ₹0 was refused. Setting thread at ₹640 doubled the thread cost column (₹480 → ₹960) and was listed under price changes.
- Employees: 26 people (20 sample tailors, 2 supervisors, 4 helpers). T04's 7-day card showed 2,387 submitted and 2,296 approved, ₹1,642.05, M04 and 2 repairs. Creating a helper:
  - an empty form, a bad phone number and a bad PIN were refused;
  - H05 was suggested and saved with ₹12,000 a month;
  - the list view and search worked;
  - everything stayed after a page reload.
- No console errors, no sideways scrolling of the page at any size (wide tables scroll inside their own box on phones).
- Owner actions, with the supervisor page open in another tab (1366px, 390px, 320px Tamil):
  - the owner marked M04 fixed with ₹300 and the supervisor's alert cleared;
  - the owner swapped machines and approved 100 pieces; the earlier day showed no approve buttons;
  - the machine pop-up offered Add consumable; the Delivery tab showed the handover.
- Order undo: bill 2490 was made active (the supervisor switched to it), then moved back (2481 active again on both screens). It was then cancelled with a reason (gone from the supervisor's handover list) and restored to the queue.
- Prices by date: setting thread to ₹640 raised the 7-day thread cost only by today's share (₹6,720 → ₹7,200). Without dated prices it would have doubled.
- Supervisor and tailor walkthroughs re-run after the changes (390px English, 320px Tamil), plus the tailor–supervisor link: all steps pass, no errors.

## Known limitations
- Admin, supervisor and tailor share data only on **one device and browser**; the backend makes this work across devices.
- Job orders 2481, 2476 and 2490, earlier days, helpers, supervisors and prices are **sample data**.
- **New employees** are saved as admin records only. They cannot sign in to tailor or supervisor mode yet. A new tailor's machine is assigned later by the supervisor or admin (client's decision); that comes with machine assignment in Settings & Masters.
- In the demo the PIN is kept in the browser. In the finished app the server will store it scrambled (hashed) so nobody, including the admin, can read it.
- After **Make active**, the sample tailors show the new order's items for the whole day, including hours before the switch. Real entries keep the order they were made on.
- Helpers' and supervisors' present days are sample figures until the supervisor's attendance marking (S-16) and the Attendance tab (stage 2) exist.
- Employees cannot be edited or deactivated yet. An active order cannot be edited directly; move it back to the queue first. Job orders are never deleted, only cancelled, so the record is kept.
- In the demo, sample tailors' pieces follow whichever order is active, so moving an order back also moves the sample pieces. Real entries keep the order they were made on.
- The employee period filter is Today, 7 or 30 days. A full calendar picker comes with the Attendance tab (A-11).

## Client decisions (18 Dec 2026)
1. The owner can do everything the supervisor can.
2. A new price applies only from the day it is saved.
3. An order made active by mistake can be moved back to the queue, and a queued order can be cancelled.
4. A new tailor's machine is assigned later, by the supervisor or the admin.
