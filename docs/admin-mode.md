# Admin (owner) mode – stage 1 (front end with sample data)

**Status:** working front end for client review. **Not** connected to a server or database yet.
Open `admin.html` (in development: `npm run dev`, then `/admin.html`).
Demo sign-in: `A01` / `2580` (sample account only).

**Stage 1 (this release):** Dashboard, Production floor, Job orders, Machines, Employees.
**Stage 2 (next):** Attendance & Hours, Reports & Analytics (with Download for Excel, CSV), Settings & Masters.
**Waiting for the owner's details:** Inventory & Consumables (tab 5) and Delivery & Dispatch (tab 6). They appear in the menu marked "Waiting" and explain that they need the owner's input first.

All 10 tabs agreed in the requirements are in the menu. Stage 2 tabs are marked "Stage 2" and show what is coming.

## What it does (rule IDs from "TOWEL PRO – Requirements & Workflow" v1.2)

### Dashboard (A-01)
| Screen / behaviour | Rules |
|---|---|
| Everything on the supervisor dashboard: alerts, cards, machine map, pieces by hour, active job order | A-01, S-01 to S-03 |
| **Cost today**: tailor wages for approved pieces, material cost (thread, needles, oil at the admin's prices), service cost (repairs), total, and **cost per approved piece** | A-01, BR-01 |
| A bar shows how the day's cost splits between wages, material and service | A-01 |
| Alerts are shown, but **Mark fixed** and **Change machine** are not: that work stays with the supervisor (see "To confirm") | T-18, BR-05 |

### Production floor (A-02)
| Screen / behaviour | Rules |
|---|---|
| The supervisor's floor: hour filter, per machine submitted, rework, approved | A-02, S-04, S-05 |
| **Full history**: step back day by day or pick a date (up to 30 days in the demo). Earlier days are read-only | A-02 |
| Tap a tailor to see their day slot by slot, for today or an earlier day | A-02 |
| Pieces waiting for approval show "n waiting for the supervisor" instead of the Approve button | BR-08 |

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
| **Details**: the production flow arrival → stitched → completed (approved) → remaining → ready for delivery → dispatched, overall and per item, plus the rates | A-05, S-13 |

### Machines (A-06)
| Screen / behaviour | Rules |
|---|---|
| One row per machine with status, who is on it, and **every cost column**: thread, needles, oil, material, service, cost per machine; totals for all machines | A-06 |
| Period: Today, Last 7 days, Last 30 days | A-06 |
| **Consumable prices**: thread per kg, needle each, oil per top-up. Saving records who changed what and when (price changes list) | A-06, BR-13 |
| Tap a machine: its quantities, consumable and repair history, and the cost split. Adding or correcting consumables stays with the supervisor | A-06, S-09 |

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
- The admin sees the supervisor's approvals, fixes and handover records live.

In this demo the link works between tabs of the **same browser on one device**. Across devices it needs the backend.

To demo: open `admin.html`, `supervisor.html` and `tailor.html` in three tabs of the same browser.

## Files

| File | Purpose |
|---|---|
| `admin.html` | Page entry for admin mode. |
| `src/admin/rules.js` | Admin rules as plain functions: rupees to paise, job order checks, create, edit while queued, make active, status, prices with change history, staff list, next free ID, employee checks, the 9-item employee card, dashboard cost. |
| `src/admin/rules.test.js` | 15 automated tests for the admin rules. |
| `src/admin/App.jsx` | Shell: sign-in, header, 10-section menu, shared data, tabs. |
| `src/admin/CostStrip.jsx` | Dashboard cost figures (A-01). |
| `src/admin/FloorHistory.jsx` | Production floor with the day picker (A-02). |
| `src/admin/JobOrders.jsx` | Job order list, create/edit form, details, make active (A-03 to A-05). |
| `src/admin/AdminMachines.jsx` | Machine cost table and price entry (A-06). |
| `src/admin/Employees.jsx` | Employee cards, list, details and create form (A-09, A-10). |
| `src/admin/i18n.js` | English and Tamil wording; anything missing falls back to the supervisor's. **Tamil needs review by the client.** |
| `src/admin/admin.css` | Admin layout: side menu on wide screens, scrolling strip on phones. |
| `src/shared/adminData.js` | The shared admin data that all three modes read: sample job orders, active order, prices. |

Changes to shared files:
- `src/supervisor/Dashboard.jsx`, `Floor.jsx`, `Machines.jsx` and `TailorSheet.jsx` gained a read-only switch for the admin. The supervisor's screens are unchanged.
- The supervisor and tailor screens now take the job orders and prices from `src/shared/adminData.js` instead of fixed sample values.
- `src/supervisor/floor.js`: earlier sample days now count their sample breakdowns as fixed (after 40 minutes; a needle change after 10). Before this, the two sample tailors with a breakdown (T04, T15) lost the rest of every earlier day, which under-counted their history in the supervisor's Team tab too.

## How it was tested
- `npm test`: 72 tests pass (tailor, supervisor, admin, machine change, sounds, floor layout).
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
- Supervisor and tailor walkthroughs re-run after the changes (390px English, 320px Tamil): all steps pass, no errors.

## Known limitations
- Admin, supervisor and tailor share data only on **one device and browser**; the backend makes this work across devices.
- Job orders 2481, 2476 and 2490, earlier days, helpers, supervisors and prices are **sample data**.
- **New employees** are saved as admin records only. They cannot sign in to tailor or supervisor mode yet, and new tailors have no machine; both come with the backend and Settings (machines and floor layout).
- In the demo the PIN is kept in the browser. In the finished app the server will store it scrambled (hashed) so nobody, including the admin, can read it.
- After **Make active**, the sample tailors show the new order's items for the whole day, including hours before the switch. Real entries keep the order they were made on.
- New **prices** apply to every period shown, including earlier days. The backend will price each entry at the price on its date, as it already does for tailor rates.
- Helpers' and supervisors' present days are sample figures until the supervisor's attendance marking (S-16) and the Attendance tab (stage 2) exist.
- Employees cannot be edited or deactivated yet, and job orders cannot be deleted or edited once active. These come with Settings & Masters and the audit log (BR-13).
- The employee period filter is Today, 7 or 30 days. A full calendar picker comes with the Attendance tab (A-11).

## To confirm with the client
1. Should the owner also be able to **approve pieces** and **mark repairs fixed**, or only watch? For now admin is view-only for these (section 3 gives them to the supervisor).
2. When a new **price** is saved, should it apply only from that day on (recommended, needs the backend) or to everything?
3. Can a job order be **put back in the queue** or **cancelled** after it was made active by mistake?
4. Should new **tailors** get a machine when they are created, or through the floor layout in Settings?
