# Admin (owner) mode – stages 1 and 2a (front end with sample data)

**Status:** working front end for client review. **Not** connected to a server or database yet.
Open `admin.html` (in development: `npm run dev`, then `/admin.html`).
Demo sign-in: `A01` / `258036` (sample account only).

**Stage 1:** Dashboard, Production floor, Job orders, Machines, Employees.
**Stage 2a:** Attendance & Hours, Settings & Masters.
**From the owner's first notes (this release):** machine parts, Inventory & Consumables (tab 5), arrival count and damaged pieces, job order design / 4-side or 2-side / GST, employee photo, designation and joining date, overtime in attendance.
**Stage 2b (next):** Reports & Analytics with Download for Excel (CSV): tailor productivity, stitching potential, returns, machine and costs, order value, expenditure, gross and net revenue.
**Linked on 19 Dec:** Inventory and Machines work as one: parts fitted on a machine come out of stock at the stock price, and Inventory is the only source of prices.
**Waiting for the owner's details:** Delivery & Dispatch (tab 6) shows the supervisor's handover for now (see below); the owner's own details for it will be added later.

**The owner can do everything the supervisor can** (client's decision, 18 Dec 2026): approve and return pieces, mark repairs fixed with the service cost, change machines, add and correct consumables, mark pieces ready to dispatch and record dispatches. Every action records who did it (A01 or S01).

All 10 tabs agreed in the requirements are in the menu. Stage 2 tabs are marked "Stage 2" and show what is coming.

## What it does (rule IDs from "TOWEL PRO – Requirements & Workflow" v1.3)

### Dashboard (A-01)
| Screen / behaviour | Rules |
|---|---|
| Everything on the supervisor dashboard: alerts, cards, machine map, pieces by hour, active job order | A-01, S-01 to S-03 |
| **Cost today**: tailor wages for approved pieces, material cost (thread, needles, oil at the prices paid in Inventory), service cost (parts fitted + mechanic's labour), total, and **cost per approved piece** | A-01, BR-01 |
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
| List of all job orders with status: **Active** (being stitched; several can be active at once since 20 Dec), **Queued** (waiting), **Stitching done** (was active; packing and dispatch carry on), **Complete** (all dispatched). Filter by status | A-05, BR-06, BR-11 |
| **Create job order**: bill number, company, date received, time received (optional), received by, deadline | A-03 |
| **Rate per stitch size** (¼, ½, ¾ inch) on each item, in rupees with up to 2 decimals | A-04, BR-02, T-13 |
| One or more **items**: item name or number (optional), towel type, dimensions, colours (comma separated), quantity | A-04 |
| Checks: bill number required, unique (whatever the letter case), letters, numbers, `/` and `-` only; deadline on or after the date received; rates above zero and at most ₹10 a piece; quantities whole numbers; at least one item. Every problem is shown next to its field and the cursor goes to the first one | A-03, A-04 |
| A new order **waits in the queue** (client's choice). It can still be edited while queued; the bill number stays fixed | BR-06 |
| **Make active** asks for confirmation, then the order joins the floor **alongside** the orders already active (client's decision 20 Dec: orders run in parallel, no limit). Nobody moves by itself: the supervisor assigns tailors to it | Replaces BR-06's one order at a time |
| **Stitching finished** (new, 20 Dec): an active order leaves the floor; tailors can no longer enter pieces on it and its tailors go back to their usual order until the supervisor assigns them. Packing and dispatch carry on. **Reopen stitching** brings it back if needed. Each active order shows how many tailors are on it now | Needed now that a new order no longer replaces the old one |
| **Move back to queue** (client's decision, for an order made active by mistake): the order returns to the queue; the other active orders carry on. Pieces already entered on it stay recorded at their rates. The card shows when it was active. Its existing items cannot be removed when it is edited later, and their IDs never change, so entries still point to the right item | BR-06, BR-02 |
| **Cancel order** (queued orders only), with an optional reason. It stays in the list marked **Cancelled**, so the record is kept; it cannot be made active and does not appear in the supervisor's lists. **Restore to queue** undoes a cancellation | BR-13 |
| **Details**: the production flow arrival → stitched → completed (approved) → remaining → ready for delivery → dispatched, overall and per item, plus the rates | A-05, S-13 |

### Machines (A-06)
| Screen / behaviour | Rules |
|---|---|
| One row per machine with status, who is on it, and **every cost column**: thread, needles, oil, material, **parts**, **labour**, cost per machine; totals for all machines | A-06; parts and labour split added 19 Dec |
| Period: Today, Last 7 days, Last 30 days | A-06 |
| **Prices in use (from Inventory)**: thread per kg, needle each, oil per top-up, with the date and supplier of the stock they come from. There is no separate price table any more (client's decision 19 Dec) | A-06 |
| Each consumable entry is costed at the price of the **latest stock received on or before its day**, so recording a new purchase changes costs from that day and past costs never change | A-06 |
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

### Machine parts (owner's notes, page 4)
| Screen / behaviour | Notes |
|---|---|
| The owner's 18 parts (bobbin, bobbin case, presser foot, feed dogs, needle plate, thread tension spring set, needle clamp screw, thread guide, drive belt, rotary hook assembly, oil filter, needle bar, take-up lever, needle brush bar, electrical switch and cables, motor bearings, main shaft bearings, pedal and connection parts) are a list in Settings → Lists, editable by the owner | Needle, thread and oil stay consumables, tracked as before |
| **Mark fixed** asks for the parts replaced or repaired (part, quantity, cost), plus the mechanic's labour charge. Service cost = labour + parts | Supervisor and owner |
| The machine pop-up has **Parts changed**: the machine's part history, and **Record parts changed** for routine maintenance without a breakdown. Its cost adds to the machine's parts cost | Supervisor and owner |
| The part list shows how many of each are **in stock**. Choosing a part fills in its cost from the latest stock price × quantity; changing the quantity updates it. The cost can be changed if this purchase cost differently (shown as "cost changed by you") | Client's decision 19 Dec: inventory price, editable |
| A part **cannot be saved as fitted if stock does not have enough** (lines for the same part are added up). The message says how many are left and how many are needed | Client's decision 19 Dec: block |
| **Received now**: for a part bought on the spot (e.g. a nearby shop). Quantity, price per piece, shop and bill no. (optional). It goes into Inventory as today's stock received, with who entered it and "bought for M06"; then the part can be fitted | So a breakdown is not held up until the owner enters the receipt |
| Prices are never shown in the tailor app | Owner's note |

### Inventory & Consumables (tab 5)
| Screen / behaviour | Notes |
|---|---|
| Stock of thread (kg), needles, oil (top-ups) and every part on the list: balance, minimum, received, used, last price; filters for low stock, consumables and parts | Client's choice: stock in and out |
| **Receive stock**: item, quantity, price per unit, supplier and bill no. (optional), date received | No future dates |
| Out: consumables as tailors and supervisors log them; parts as they are fitted to machines (repair or maintenance) | Balance = received − used since the item's first receipt |
| A **minimum** per item gives a **low stock** warning, also as a red count on the menu | |
| Tap an item for every movement in and out (machine, person, date). A purchase entered at a machine shows "bought for M06" | |

### Arrival count and damaged pieces (owner's notes: shortage, counting mistakes, damage)
| Screen / behaviour | Notes |
|---|---|
| **Count on arrival** (handover screen, supervisor and owner): pieces actually received per item vs the bill, and who checked. Shows "50 short" or "extra". A recount keeps the earlier count | The order is then worked against what arrived: "to complete" and "complete" use the counted quantity |
| **Record damaged pieces**: item, pieces, reason (cloth defect, stitching, cutting / finishing, other), checked by, tailor (optional), note | Damaged pieces are not good pieces: "to complete" goes up, and they cannot be marked ready or dispatched |
| The tailor's earnings for pieces already approved do not change | A deduction rule would need the owner's decision |
| Counts and damage are listed on the handover screen and in the owner's job order details (Counted and Damaged columns) | |

### Job order extras (from the bill)
- **Company GST no.** (optional; 15 characters, e.g. 33ABCDE1234F1Z5).
- Per item: **4-side / 2-side** stitching and **design** (optional).

### Employee details
- **Photo** (camera or file, shrunk to a small thumbnail), **designation** and **joining date** in Create employee and Settings → People; shown on the employee card and in the people list.
- Attendance has an **Overtime** column: time after the end of the shift (not counted when the out time was set automatically).

### Attendance & Hours (A-11 to A-13, S-16, S-17)
| Screen / behaviour | Rules |
|---|---|
| **Month calendar** with a month selector and date picker; each day shows how many were present out of everyone (amber when someone is not marked yet) | A-11 |
| The chosen day: summary (present, not marked, forgot to sign out, working hours), filter by role, and per person **status, in time, out time, total hours, working hours, machine** | A-12, BR-15 |
| **Any sign-in or mark counts as a present day** (client's decision) | A-13 |
| Tailors: in time = Start in tailor mode. Out time = End shift, or the end of the shift if they forget, marked **"auto: end of shift"** | BR-14 |
| Working hours leave out pauses and repair time; a lunch break during a repair is counted once | BR-15, T-09 |
| Helpers and supervisors: **Mark** present (in and out time), or absent | S-16, A-13 |
| **Correct** anyone's record (for example a forgotten sign-out), with an optional note. The row shows "Corrected by A01 at 3:30 pm"; earlier versions are listed in the correction pop-up | S-17, BR-13 |
| The supervisor and the owner both can mark and correct (client's decision). The supervisor opens it from the **Present** card on the dashboard, for today and the last 7 days | S-16, S-17 |
| The dashboard's **Present** card now counts everyone (tailors, helpers, supervisors) and links to attendance | S-01 |

### Settings & Masters (A-15)
| Part | What the owner can do |
|---|---|
| **Shift timings** | Set when the shift starts and ends (whole hours; 4 to 14 hours). Applies **from the next day**, so a running shift is never cut short. Tailor slots, the supervisor's hours, attendance and every header follow it |
| **Floor & machines** | Add columns, add machines (next free number, e.g. M21), move machines up, down or between columns, remove a machine from the floor (only once no tailor is on it; its number is not reused). Pick the tailor who normally works on each machine; picking a taken machine swaps the two tailors. Tailors without a machine are listed |
| **People** | Edit name, phone and monthly salary (helpers and supervisors), **reset a PIN**, **deactivate** someone who leaves (their history stays; a tailor's machine becomes free) and reactivate later |
| **Lists** | Towel types, sizes, colours and companies. Job order items are now picked from these lists (colours as tap-to-select chips). Removing a value does not change orders that already use it |

Effects in the other modes (demo, same browser):
- The supervisor's floor map follows the layout and shows a machine with no tailor as an empty dashed tile.
- Tailor and supervisor sign-in use the owner's people list, so a new or re-PINned person can sign in.
- A new tailor cannot sign in until they have a machine ("No machine is assigned to you yet. Ask your supervisor.").
- Supervisors now have a monthly salary like helpers; Create employee asks for it.

## How "Make active" reaches the other screens
The admin's data (job orders, which orders are active, new employees) is saved in one place that the tailor and supervisor screens read.
- When the admin makes an order active, it appears straight away on the supervisor's header, dashboard (a progress card per active order) and handover, and in the tailor's entry form as one more order to choose.
- When the supervisor assigns a tailor to an order, that tailor's header, rates and entry form switch to it.
- When the owner records stock received, the supervisor's and owner's material cost use the new price from that day.
- A part bought on the spot and entered at a machine (Received now) appears in the owner's Inventory straight away.
- The admin's approvals, fixes, machine changes, consumables and dispatches go into the same floor record as the supervisor's. Each page takes in the other's changes live, so neither overwrites the other.

In this demo the link works between tabs of the **same browser on one device**. Across devices it needs the backend.

To demo: open `admin.html`, `supervisor.html` and `tailor.html` in three tabs of the same browser.

## Files

| File | Purpose |
|---|---|
| `admin.html` | Page entry for admin mode. |
| `src/admin/rules.js` | Admin rules as plain functions: rupees to paise, job order checks, create, edit while queued, make active, move back to queue, cancel and restore, status, staff list, next free ID, employee checks, the 9-item employee card, dashboard cost. |
| `src/shared/parts.js` | Machine parts: the list, part changes per machine (repair or maintenance), sample history. |
| `src/shared/stock.js` | Inventory: receipts (including Received now at a machine), usage, balances, minimums and low stock; the prices in use for material cost; stock of each part and the not-enough-stock check. |
| `src/shared/stock.test.js` | 10 automated tests for parts, stock, inventory prices, the stock check, Received now, the parts/labour split, arrival count and damage. |
| `src/supervisor/PartLines.jsx` | The parts editor used when marking a repair fixed and for maintenance: stock shown, cost filled from stock, not-enough-stock message and Received now. |
| `src/admin/AdminInventory.jsx` | Inventory tab. |
| `src/admin/PhotoPicker.jsx` | Employee photo and initials avatar. |
| `src/shared/settings.js` | The owner's settings every mode follows: shift timings by date, floor layout, who works on which machine, people (with edits, PINs, active), pick lists; demo sign-in check. |
| `src/shared/attendance.js` | Attendance rules: each person's day (in, out, auto out, total and working hours, machines), corrections with history. |
| `src/admin/settingsRules.js` | Settings rules as plain functions: lists, machines and columns, assignments, people, PINs, active, shift timings. |
| `src/admin/settings.test.js` | 12 automated tests for settings and attendance. |
| `src/admin/AdminAttendance.jsx` | Attendance tab: month calendar and the chosen day (A-11 to A-13). |
| `src/admin/AdminSettings.jsx` | Settings tab: shift, floor & machines, people, lists (A-15). |
| `src/supervisor/Attendance.jsx` | The attendance day list and correction pop-up, shared by supervisor and admin. |
| `src/shared/tables.css` | Table and form styles shared by supervisor and admin. |
| `src/supervisor/actions.js` | The floor actions shared by supervisor and admin (approve, fix, change machine, consumables, ready, dispatch), each signed with who did it. |
| `src/admin/rules.test.js` | 19 automated tests for the admin rules. |
| `src/admin/App.jsx` | Shell: sign-in, header, 10-section menu, shared data, tabs. |
| `src/admin/CostStrip.jsx` | Dashboard cost figures (A-01). |
| `src/admin/FloorHistory.jsx` | Production floor with the day picker (A-02). |
| `src/admin/JobOrders.jsx` | Job order list, create/edit form, details, make active (A-03 to A-05). |
| `src/admin/AdminMachines.jsx` | Machine cost table (A-06) with parts and labour columns, and the prices in use from Inventory. |
| `src/admin/Employees.jsx` | Employee cards, list, details and create form (A-09, A-10). |
| `src/admin/i18n.js` | English and Tamil wording; anything missing falls back to the supervisor's. **Tamil needs review by the client.** |
| `src/admin/admin.css` | Admin layout: side menu on wide screens, scrolling strip on phones. |
| `src/shared/adminData.js` | The shared admin data that all three modes read: sample job orders and the active order. |

Changes to shared files:
- `src/supervisor/App.jsx` now uses the shared actions and takes in changes the owner makes in another tab (before, a supervisor page open at the same time could overwrite them).
- `src/supervisor/Floor.jsx` and `TailorSheet.jsx` gained a read-only switch, used only for earlier days in the admin's floor history.
- The supervisor and tailor screens now take the job orders and prices from `src/shared/adminData.js` instead of fixed sample values.
- `src/supervisor/floor.js`: earlier sample days now count their sample breakdowns as fixed (after 40 minutes; a needle change after 10). Before this, the two sample tailors with a breakdown (T04, T15) lost the rest of every earlier day, which under-counted their history in the supervisor's Team tab too.

## Supervisors' Start, helpers' daily wage (client's decisions, 21 Dec 2026)
- **Supervisors start and end their own shift.** After signing in they see a clock screen with **Start**; Start is their in time and **End shift** their out time, like tailors. Their attendance now comes from this, not from marking.
- **Nobody corrects their own attendance.** Only the owner corrects a supervisor's record; a supervisor still marks helpers and the other supervisor. *This rule was proposed by the developer; tell us if the client wants supervisors to correct each other too, or not.*
- **Helpers are paid a daily wage, attendance only.** Create employee and Settings → People ask helpers for a **Daily wage (₹)** (up to ₹5,000) and supervisors for a **Monthly salary (₹)**. The Employees card shows "₹500 / day" and **Earnings = present days × daily wage** (for example "₹2,000 for 4 days"). The supervisor or owner still marks helpers present.
- **No payroll module in this release** (21 Dec 2026). The card's helper figure is only present days × daily wage, labelled "Overtime and payroll come later".
- **Helpers are paid for overtime** (client's answer, 21 Dec 2026). The overtime hours are already recorded in Attendance (Overtime column, from the out time the supervisor or owner marks); paying them belongs to the later payroll module.
- Half days and late arrival: to be decided after the first release. Today a present day counts as one full day.
- Tested: 7 automatic tests (Start once, End, Start again; attendance in, out and overtime; automatic out time; own attendance refused, owner allowed; wage per role, a month's pay typed as a day's wage refused; earnings = days × wage). Walked through at 1366px, 390px (Tamil) and 320px: Start screen with no tabs, Start, End with confirmation, Start again; the supervisor's own row locked; the owner sees and can correct it; Pavithra's card shows ₹500 / day and ₹2,000 for 4 days.

## PINs and "Forgot PIN" (client's decisions, 21 Dec 2026)
- **Everyone signs in with a 6-digit PIN**: owner, supervisor and tailors. PINs that are easy to guess (like 111111, 123456 or 654321) are refused.
- **Only the owner sets or resets PINs**, in Employees (new person) or Settings → People → Reset PIN.
- **Forgot PIN:** on the sign-in page, "Forgot PIN?" lets the person send a request to the owner with their employee ID. The owner sees it at the top of the Dashboard and in the bell count, and decides: **Reset PIN** (give the new PIN in person) or **Not now**. Each decision is kept with the time and who decided.
  - The page answers "Request sent" for any ID, so a stranger cannot find out which IDs are real. Only requests for real, active people reach the owner.
  - The owner's own PIN is not a request (nobody is above the owner): the owner uses the **recovery code** below.
- **Owner recovery code** (client's decision, 21 Dec 2026). Settings → Owner recovery code → Create recovery code. The code (12 letters and digits, like `3F72-5XUH-MDJB`) is shown **once**: print it and keep the sheet in the office safe.
  - If the owner forgets the PIN: sign-in page → Forgot PIN? → enter the owner ID → type the code and a new 6-digit PIN twice. The code then stops working; print a new one.
  - Making a new code stops the old one. Only a scrambled form (hash) of the code is kept, never the code itself.
  - 5 wrong codes lock recovery for 15 minutes.
  - Until a working code is in the safe, the owner's Dashboard shows a reminder with a "Set it up" button.
  - At go-live (31 Dec) the owner creates and prints the first code with you present.
  - Tested: 4 automatic tests (code format, only the hash is kept, works once, a new code replaces the old, owner PIN changes, 5 wrong codes lock). Walked through at 1366px, 390px (Tamil) and 320px: reminder → Settings, create, print preview, wrong code refused, right code (typed in small letters with spaces) sets the new PIN, old PIN refused, reminder back.
- **5 wrong PINs lock that ID for 15 minutes**, so nobody can guess a PIN by trying many. A reset by the owner lifts the lock at once. Other IDs are not affected.
- Demo only: the PINs, wrong tries and requests are kept in this browser. With the backend the server keeps them and stores PINs scrambled (hashed); nobody, including the owner, can read a PIN back.
- Tested: 8 new automatic tests (6 digits, easy PINs refused, lock after 5 tries and after 15 minutes, request once per person, owner's decision recorded, reset lifts the lock). Walked through at 1366px, 390px (Tamil) and 320px: 5 wrong tries lock T07, "Forgot PIN?" sends the request, A01 is told to contact support, the owner sees both requests, 123456 is refused, a new PIN works for T07, and "Not now" closes T12's request.

## Side menu on every screen size (client's request, 21 Dec 2026)
The owner's 10 sections are always in a side menu. On a PC (1024px wide and up) it stays open on the left. On tablets and phones a **Menu** button (☰) at the top left slides it in from the left; choosing a section, tapping outside, the ✕ or Esc closes it. Before, smaller screens had a strip of sections under the header that had to be scrolled sideways.
- Tested at 1366px, 1023px, 768px (Tamil), 390px and 320px (Tamil): the menu opens with the current section focused, Esc returns focus to the Menu button, choosing Inventory opens it and closes the menu, no sideways scrolling.

## One link, one sign-in (client's request, 21 Dec 2026)
Everyone uses the same address (the site's start page). Enter the Employee ID and PIN, and the app opens the right screens: A01 → owner, S… → supervisor, T… → tailor. Helpers do not sign in.
- Opening a mode's page directly without signing in (e.g. an old tailor link) goes back to the sign-in page, so there are no separate links to hand out and no "page not found".
- Anyone already signed in on this device is listed at the top ("Continue as Selvam · Supervisor"), so switching between modes on the owner's PC needs no PIN again.
- Signing out of any mode returns to the sign-in page. A second tailor signing in on the same phone starts clean.
- The language chosen on the sign-in page carries into the mode.
- The original prototype is still available as prototype.html.
- Tested 21 Dec: `npm test` 114 passed (new: which mode an ID + PIN opens, where the session is recorded, a second tailor on one phone). Walkthrough at 390px, 320px and 1366px: tailor.html without a session went to the sign-in page; wrong PIN refused; Tamil sign-in opened the tailor screen in Tamil; sign-out returned to sign-in; S01 opened supervisor, A01 opened owner; "Continue as Selvam" reopened supervisor without a PIN. No errors, no sideways scrolling.

## No night shift: overtime after 6 pm (client's decision, 21 Dec 2026)
The factory does not run a night shift. Work after the shift is **overtime**, any time until the next morning.
- There is one shift, **Day 9 am – 6 pm**. "Night" is removed everywhere. The owner can still edit the Day timings (from tomorrow), and could add a second shift later; the shift buttons only appear when there is more than one.
- Tailors add overtime hour by hour after 6 pm, until 7 am (2 hours before the next 9 am start). On the tailor's screen, overtime hours sit on their own **Overtime** row below the 9–10 am … 5–6 pm boxes, the same box size.
- Supervisor and owner floor: after the 9–10 am … 5–6 pm buttons, an **Overtime** row lists the hours someone worked (6–7 pm, 7–8 pm, … even past midnight); choosing one shows only that hour's pieces. The first button reads **All hours** (all standard and overtime hours).
- Pieces-by-hour chart: overtime hours appear after 5–6 pm as **amber bars**.
- Tested 21 Dec: `npm test` 112 passed (new: overtime hours on the chart and filter, also past midnight; Day-only default). Walkthrough at 1366px, 390px and 320px Tamil: Geetha worked 6–7 pm (20) and 7–8 pm (35) as overtime; the chart showed two amber bars, the floor's Overtime row 6–7 pm and 7–8 pm, and 7–8 pm alone showed 35 submitted. No errors, no sideways scrolling.

## Shifts and night work (client's decisions, 20 Dec 2026, revised 21 Dec: no night shift)
Work may run at night or as long overtime, so the day is no longer fixed at 9 am – 6 pm.
- **Named shifts.** Settings → Shift timings lists **Day (9 am – 6 pm)** and **Night (9 pm – 6 am)** to start with. For each shift the owner can change the name, start and end (any hour; 4 to 14 hours long), and new timings apply **from tomorrow** so a running shift is never cut short. **Add shift** creates another (e.g. Evening 2 pm – 10 pm); a shift nobody works on can be removed (at least one stays).
- **Each tailor works one shift**, chosen in Settings → People (Edit → Shift). It applies from their next start.
- **A shift can cross midnight.** Its pieces, attendance and earnings belong to **the date it started**: a 9 pm Monday – 6 am Tuesday shift is Monday's.
- **Overtime** is added hour by hour after the shift, as before, and is possible until **2 hours before the same shift starts again** (about 22 hours after the start). A tailor may also start up to 2 hours early; they join the first hour.
- **Hour labels** read "9–10 am", "11–12 am", "9–10 pm", "11–12 pm" (the hour's own am/pm) in the tailor's hour boxes and under the chart; chips read "11 am–12 pm".
- **Owner's Production floor** (today and earlier days) has the same shift chips; on an earlier day it opens on the first shift (Day) with every hour selectable, and Night shows the night that started on that date. The first hour chip reads "Whole shift".
- **Supervisor:** the floor and the pieces-by-hour chart get **shift chips** (Day / Night …), showing the running shift unless another is chosen; the hour chips follow that shift (9–10 pm … 5–6 am). The header names the running shift.
- **Attendance:** each person's in/out, total and overtime follow their own shift; a correction for a night shift accepts an out time the next morning (e.g. in 21:00, out 06:00).

## How shifts were tested (20 Dec)
- `npm test`: 111 tests pass. New: shift list, edit from tomorrow, add and remove; a tailor moved to Night works past midnight and belongs to the start date; tailor hours 9–10 pm … 5–6 am; overtime capped 2 hours before the next start; hour labels.
- Walkthrough at 1366px and 390px English and 320px Tamil, demo clock 10:30 pm:
  - Settings: Day 9 am – 6 pm (20 tailors), Night 9 pm – 6 am (next day); Night changed to 8 pm – 5 am showed "From tomorrow: 8 pm – 5 am"; 8 pm – 4 pm was refused (4 to 14 hours); Evening added and removed; Day cannot be removed while tailors are on it; T07 and T08 moved to Night;
  - supervisor at 10:30 pm: header "Night · Shift 9 pm – 6 am"; chart chips Day / Night with Night selected, bars 9–10 pm … 5–6 am; floor showed M07 and M08 on Night and 18 tailors on Day;
  - tailor T07 at 10:30 pm: hour boxes 9–10 pm … 5–6 am; at 2:30 am the current box was 2–3 am; at 7:30 am "Add an overtime hour" offered; at 7:30 pm "Your next shift starts soon, so no more overtime";
  - no errors, no sideways scrolling.

## Parallel job orders (client's decisions, 20 Dec 2026)
The owner is taking more customers, so stitching is no longer one order at a time.
- **Several orders active at once, no limit.** Make active adds an order; Stitching finished takes one off the floor; Move back to queue undoes a mistaken Make active. Other active orders are never affected.
- **The supervisor (or owner) assigns each tailor to an order**, from the tailor's pop-up on the floor ("Job order"). It applies from that moment: earlier hours keep their order. The assigned order is pre-selected on the tailor's entry screen, and the tailor can pick another active order if told to.
- **One hour can mix orders.** Every entry line carries its bill number, its item and the rate of its own order.
- **Tailor rates stay per job order**, saved on each line as before (BR-02).
- **Where it shows:** the supervisor's dashboard has a progress card per active order (ordered, stitched so far, balance, tailors on it); the floor cards show each tailor's bill, with a filter by order; the Team tab's bill filter counts only that order's pieces; handover counts each order's pieces separately; the tailor's header, rates and My work show their order, with the other active orders listed.
- **Sample data:** 2481 and 2490 are active (M01–M10 on 2481, M11–M20 on 2490); 2493 waits in the queue. Making 2493 active moves nobody: Tailors on it: 0 until the supervisor assigns someone.

## How parallel orders were tested (20 Dec)
- `npm test`: 107 tests pass. New: parallel orders (6 tests: active list, default split, assignments from the time they are made, the floor and progress per order, handover and team per order, lines saved before 20 Dec), Finish stitching and reopen, Make active alongside, Move back without touching the others. The old "Make active switches the floor" test was replaced.
- Walkthrough at 1366px and 390px English and 320px Tamil, owner, supervisor and tailor pages open together, demo clock at 3:30 pm:
  - owner: 2481 and 2490 active with 10 tailors each; 2493 made active ("joins the floor alongside … (2490, 2481)"); the dashboard showed three order cards, 2493 with 0 tailors;
  - supervisor: header "3 orders active"; floor chips All orders / 2481 / 2490; Geetha (M07) assigned to 2493 from her pop-up ("Geetha is now on bill 2493"), her card then showed Bill 2493; filtering on 2490 showed its 10 tailors and only their pieces;
  - tailor T07: header and rates showed Bill 2493; the hour sheet offered the three orders with 2493 pre-selected ("your order"); one hour saved with 30 pieces on 2493 and 12 on 2481; the hour pop-up listed both lines with their bills; My work showed 2493 and "Also active: 2481, 2490";
  - supervisor: Count & approve listed "Bill 2493 · …" and "Bill 2481 · …"; Team filtered to 2493 showed Geetha with 30; the 2493 card showed 1 tailor and 30 stitched;
  - owner: Stitching finished on 2493 → "Reopen stitching" offered; Geetha went back to 2481;
  - no errors, no sideways scrolling at any size.

## How the Inventory–Machines link was tested (19 Dec)
- `npm test`: 97 tests pass. The two tests for the old price table were removed with it; four new ones cover inventory prices by day, the stock check (including two lines of the same part and a part never received), Received now, and the parts/labour split.
- Walkthrough at 1366px, 390px and 320px Tamil, owner and supervisor pages open together:
  - admin Machines shows the Parts and Labour columns and "Prices in use (from Inventory)": thread ₹320, needle ₹8, oil ₹15;
  - on M06, Drive belt filled ₹180 (2 in stock); quantity 2 changed it to ₹360; typing ₹200 showed "cost changed by you";
  - 4 needle plates with 2 in stock: "Not enough in stock: 2 left, 4 needed", and Save did nothing; Received now with an empty price showed "Required"; 2 at ₹310 from Velu Machine Stores cleared the message, and the parts saved: M06 parts ₹1,440;
  - Inventory: needle plate balance 0, movements "+2 … Velu Machine Stores · bought for M06" then "−4 · M06";
  - receiving thread at ₹340 changed the price in use to ₹340 from today;
  - supervisor: fixing M04 with 3 feed dogs (2 in stock) was blocked; Received now 1 at ₹260, then ₹780 parts + ₹150 labour = ₹930; the owner's table showed M04 parts ₹780, labour ₹150;
  - no errors, no sideways scrolling.

## How the owner's-notes features were tested
- `npm test`: 95 tests pass.
- Walkthrough at 1366px, 390px and 320px Tamil, with the supervisor page open:
  - M04 was marked fixed with Feed dogs (₹260 suggested from stock) and ₹150 labour: service ₹410; the part showed in M04's history and stock went down by one;
  - two bobbins were recorded as maintenance on M06: its service cost rose by ₹40;
  - Inventory showed thread as low stock with a red count on the menu; receiving 25 kg cleared it; an empty receipt showed three errors;
  - on bill 2481 the supervisor counted 11,950 of 12,000 (50 short) and recorded 6 damaged pieces; the owner's job details showed Arrived 26,950, Counted and Damaged;
  - a wrong GST number was refused; a new employee was saved with a photo, designation and joining date;
  - the attendance table has the Overtime column; Settings → Lists has the 18 parts.
- Supervisor, tailor, link, attendance and settings walkthroughs re-run: all pass, no errors, no sideways scrolling.

## How stage 2a was tested
- `npm test`: 88 tests pass (12 new for settings and attendance, including that a setting changes what the floor shows).
- Attendance walkthrough (1366px, 390px, 320px Tamil), with the supervisor page open:
  - the calendar showed each day's count; today read 20/26 with 6 helpers and supervisors not marked;
  - the owner marked helper H01 present (an out time before the in time was refused), and the supervisor's sheet showed "Corrected by A01";
  - yesterday showed one tailor with "auto: end of shift"; correcting it showed the explanation;
  - the supervisor marked H02 and the owner's Present card went from 21 to 22.
- Settings walkthrough (same sizes), across all three modes:
  - the shift was changed to 8–5 and showed "From tomorrow"; today stayed 9–6;
  - Peach and Kaveri Mills were added to the lists (a duplicate "white" was refused); both appeared in the job order form;
  - M21 was added and moved left; M01 and M02 swapped tailors; removing M05 was blocked while it had a tailor; the supervisor's map updated live, with M21 as an empty tile;
  - new tailor Priya (T21) was listed as having no machine, was assigned M21, then signed in on tailor mode;
  - Bhuvana's salary was edited; T05 was deactivated, left the Employees cards and showed "No tailor" on M05 in supervisor mode.
- Supervisor, tailor and tailor–supervisor link walkthroughs re-run: all steps pass, no errors, no sideways scrolling.

## How stage 1 was tested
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
- New employees, PIN resets and settings live in this browser only (demo). With the backend they apply on every device.
- Machine assignment is in the owner's Settings; the supervisor's own screen for it is not built (the supervisor can still swap machines during a repair).
- A tailor cannot yet be moved to an empty machine during a repair (the swap needs a tailor on both machines).
- A sample tailor's day does not include sample pauses for production; their lunch break is shown only in attendance hours.
- Sample helpers and supervisors are marked present on earlier days; today they start as "Not marked".
- Shift changes: a change saved later the same day replaces an earlier change for the same start date.
- Stock: thread, needle and oil usage is counted from the last 30 days of logs; older usage needs the backend. Stock receipts, including Received now, cannot be edited or deleted yet.
- The stock check applies to parts only. Thread, needles and oil are logged by tailors during work and are not blocked; a negative balance shows in Inventory.
- A part's cost and the material prices use the **latest** purchase price, not an average of older and newer stock.
- In the demo, a Received now entry is kept in the floor record of this browser; with the backend it is one stock record on the server.
- A damaged piece does not change the tailor's earnings; a deduction rule is the owner's decision.
- Photos are kept in the browser in the demo; on the server they will be stored with the employee record.
- In the demo the PIN is kept in the browser. In the finished app the server will store it scrambled (hashed) so nobody, including the admin, can read it.
- Sample history: earlier days use a fixed pattern (2476 until 5 days ago, then 2481, with 2490 alongside for the last 2 days), not the real activation dates. Real entries keep the order they were made on.
- Assignments are kept in the shared floor record of this browser; with the backend they are server records with who and when.
- A tailor's order changes from the moment of the assignment; an hour already running keeps the order the tailor chooses on entry.
- Helpers' and supervisors' present days are sample figures until the supervisor's attendance marking (S-16) and the Attendance tab (stage 2) exist.
- Employees cannot be edited or deactivated yet. An active order cannot be edited directly; move it back to the queue first. Job orders are never deleted, only cancelled, so the record is kept.
- In the demo, sample tailors' pieces follow whichever order is active, so moving an order back also moves the sample pieces. Real entries keep the order they were made on.
- The employee period filter is Today, 7 or 30 days. A full calendar picker comes with the Attendance tab (A-11).

## Client decisions (20 Dec 2026, shifts)
1. Several named shifts (Day and Night to start with); the owner can edit each shift's timings, including the night shift.
2. A shift that crosses midnight belongs to the date it started.
3. Overtime is possible up to about a day from the shift's start, never into the same shift's next start.
4. Hour labels show ranges with am/pm ("9–10 am"), not just "9 am".

## Client decisions (22–23 Dec 2026, owner's list)
1. **Tailor rates per item:** every item of a job order has its own rate for ¼, ½ and ¾ inch. Entries keep the rate they were saved with. Orders saved earlier keep their one set of rates. If two items share a towel type and size, the tailor picks the item.
2. **Full cost of a piece** (Dashboard): tailor wages (approved) + helper wages (days present × daily wage) + supervisor salaries + materials + parts and labour + expenses, divided by approved pieces. Overtime pay is not included until payroll.
3. **Expenses** (new tab): EB bill, rent, tea, fuel and other kinds from Settings → Lists. Each entry has the days it covers and is spread evenly over them. An entry is cancelled, never deleted. If a regular bill has not come yet, the screen says the cost is too low.
4. **Monthly salaries** are spread evenly over the days of the month (confirmed 23 Dec). Helpers cost their daily wage for each day present.
5. **Two threads:** needle thread measured in kg or metres, each with its own stock in Inventory and Settings → Stock items (changed 24 Dec; earlier it was one unit chosen in Settings); the tailor or supervisor picks the unit for each entry; bobbin thread in kg. Nothing is converted.
6. **Oil** is stocked in ½ L and 1 L bottles. When a bottle is empty it is recorded with **Oil bottle finished** (supervisor: Machines; admin: Machines or Inventory), for a machine or for general use. Only then does it leave the stock and count as cost. Oil top-ups stay in the machine history and carry no price (confirmed 23 Dec). Since 24 Dec, each top-up is logged in ml. **Settings → Stock items → 1 oil top-up** holds the usual ml; it is empty until the admin sets it. Inventory shows the oil left in litres: bottles in stock less the ml topped up since the last finished bottle (an estimate if several bottles are open). Finishing a bottle takes the whole bottle out, so nothing is counted twice, and the cost is still counted then. Older top-ups have no ml and are not taken off.
7. **Stock items** the owner adds: counted by number, weight or length; priced per piece or per dozen; with a low-stock level.
8. **Custom dates** (up to 92 days) on Dashboard cost, Expenses, Machines, Employees and the supervisor's Machines and Team.
9. **Attendance register:** the supervisor marks everyone present or absent. For helpers the mark is their attendance. For tailors and supervisors, Start still counts, and a mark that differs is flagged until the times are corrected. Nobody marks themselves: the admin marks supervisors.
10. **Calendar** shows T (tailors), S (supervisors) and H (helpers) present; an amber dot = marks that do not match.
11. **Counting in one step:** counted on arrival and ready for delivery, beside the approved pieces of each item.
12. **Delivery** records who sent it (employee ID), the receiver's name and phone. **Order summary** downloads as a PDF with no rates or prices.
13. **Calculator** (new tab, admin only): fills in approved pieces and costs for any dates, or the admin types everything. Prices come from the job orders (see 16) and can be changed for a trial; no net revenue until every row has a price. Shows cost per piece, net revenue or loss, pieces needed to cover all costs, and the price for a wanted share. It changes no records. Formulas: `src/admin/calc.js`.
14. **Later (Android app):** blocking screenshots, performance of newcomers.
15. **Tamil wording** from the client's words sheet: தைப்பவர் (tailor), ஷிப்ட் (shift), மணி நேரம் (hour), நிர்வாகி (admin), டெலிவரி (delivery), கூலி (tailor rate). `src/shared/words.test.js` stops the old words coming back.
16. **Customer price per piece** for each stitch size (¼, ½, ¾ inch) of each item, without GST, optional, set or changed at any time (each change is logged). Only the admin sees it: supervisor and tailor screens never receive it and the order summary leaves it out. The bill does not say how many pieces are stitched at each size, so the order value is shown as the lowest and highest it can be.
17. **Charged separately, not in this release:** the admin chooses the basis, per item or per stitch size, for the customer price and for the tailor's pay (client, 23 Dec).
18. **Entry after stitching is finished** (client, 23 Dec): a tailor can still enter pieces for an hour that began before the order was marked finished, so work done is not lost from pay. Hours that begin afterwards cannot be entered on it.

## Client decisions (20 Dec 2026, parallel job orders)
1. Several job orders can be active at the same time; no limit.
2. The supervisor assigns each tailor to an order; the tailor can switch to another active order when entering pieces.
3. One hour slot can mix orders; each line carries its order.
4. Tailor rates stay per job order. (Replaced on 22 Dec: per item.)

## Client decisions (19 Dec 2026, Inventory and Machines)
1. A part fitted to a machine is costed from the Inventory price; it can be changed if that purchase cost differently.
2. A part cannot be recorded as fitted if stock does not have enough. A part bought on the spot is entered at the machine as stock received first.
3. Inventory is the one source of prices. The separate consumable price table in Machines is removed; this replaces decision 2 of 18 Dec for consumable prices (a new purchase price applies from the day it is received).
4. Inventory = the store (what was bought, what is left, what to reorder). Machines = each machine's service book (what it used, repairs, cost per machine). One record at the machine updates both.

## Client decisions (18 Dec 2026, stage 2)
5. Any sign-in counts as a present day.
6. Attendance can be marked and corrected by the supervisor and the owner, with who changed what recorded.
7. Settings in stage 2: towel types, sizes, colours, companies; machines and floor layout; users, PINs and shift timings.
8. Reports (stage 2b): tailor productivity; stitching potential (average pieces per hour by stitch size and dimensions, from the last week); returns, machine and costs; total order value (customer rate per piece per stitch size on each job order); total expenditure (wages, helper and supervisor salaries, material and service, other monthly expenses); gross revenue when dispatched; net revenue = gross − expenditure. How dispatched pieces are valued is chosen by the owner for each job order.

## Client decisions (18 Dec 2026)
1. The owner can do everything the supervisor can.
2. A new price applies only from the day it is saved. (For consumables, replaced on 19 Dec: prices now come from Inventory purchases.)
3. An order made active by mistake can be moved back to the queue, and a queued order can be cancelled.
4. A new tailor's machine is assigned later, by the supervisor or the admin.
