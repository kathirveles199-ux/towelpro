# TOWEL PRO data model

All data lives in one PostgreSQL database on the factory PC. The tables are created by the scripts in
`server/migrations` (001 to 007). Money is stored in paise (₹1 = 100 paise). Every record says who and when.

**Rule:** facts are added, not overwritten. A changed rate, price, count, mark or time is a new record, and the
latest one counts. Things are cancelled or removed with a date, not deleted. The exceptions, changed in place,
are the current details of a record, such as a person's wage or phone and a stock item's minimum level.

**Status (23 Dec 2026):** all tables exist. The server reads and writes the ones for sign-in, job orders, the
tailor's day and the supervisor's floor. Attendance, stock, expenses and delivery have tables but no server
functions yet. The screens are not connected yet.

## The main chain: order → work → approval → pay

```mermaid
erDiagram
  job_orders ||--|{ job_items : has
  job_items ||--|{ item_rates : "tailor rate per stitch size"
  job_items ||--o{ item_prices : "customer price (admin only)"
  job_orders ||--o{ order_events : "active, finished"
  people ||--o{ assignments : "tailor on an order"
  people ||--o{ tailor_shifts : works
  tailor_shifts ||--|{ hour_slots : has
  tailor_shifts ||--o{ work_pauses : has
  hour_slots ||--o{ piece_lines : "pieces, rate, approved"
  hour_slots ||--o{ maint_logs : "thread, oil, needle"
  tailor_shifts ||--o{ machine_alerts : raises
  job_items ||--o{ piece_lines : "stitched on"
```

A tailor's pay is the approved pieces × the rate saved on each piece line, so a later rate change does not
touch work already entered.

## Tables

### People, sign-in and settings
| Table | What one row is |
| --- | --- |
| `company` | The factory's name, GSTIN and address |
| `people` | A person: admin, supervisor, tailor or helper; shift, home machine, wage or salary |
| `credentials` | A person's PIN, scrambled; nobody can read it back |
| `sessions` | One sign-in on one phone |
| `signin_tries` | Wrong PIN count and lock |
| `pin_requests` | A "Forgot PIN" request and the admin's decision |
| `admin_recovery` | The admin's one-time recovery code, scrambled |
| `shifts`, `shift_timings` | A shift, and its hours from a date |
| `overtime_limits` | The latest overtime time the admin allows for a shift, from a date |
| `machines` | A machine and its place on the floor |
| `pick_lists` | Towel types, sizes, colours, companies, parts, expense kinds |
| `factory_settings` | A factory-wide value, such as the number of floor columns |
| `audit_log` | Every change: who, what, before and after |
| `request_ids` | A save already handled, so a retry is not saved twice |

### Orders
| Table | What one row is |
| --- | --- |
| `job_orders` | A bill: company, dates, deadline |
| `job_items` | One towel item on a bill: type, size, colours, quantity |
| `item_rates` | Tailor rate for an item and stitch size, from a time |
| `item_prices` | Customer price for an item and stitch size, from a time; sent to the admin only |
| `order_events` | Made active, moved back, or stitching finished |
| `assignments` | The order a tailor was put on |

### The tailor's day and the floor
| Table | What one row is |
| --- | --- |
| `tailor_shifts` | One tailor's shift on one date: start, end, overtime limit |
| `hour_slots` | One clock hour of that shift: running, waiting for entry, or entered |
| `piece_lines` | Pieces of one item, stitch and colour, with rate, approved and returned |
| `work_pauses` | A break or a repair wait |
| `maint_logs` | A tailor's thread, bobbin, oil or needle entry, with the machine it was made on |
| `machine_alerts` | A repair or needle alert; who closed it and the service cost |
| `machine_moves` | A machine swap between two tailors |

### Attendance
| Table | What one row is |
| --- | --- |
| `staff_shifts` | A supervisor's own Start and End |
| `register_marks` | The supervisor's present or absent mark |
| `attendance_fixes` | A correction of in and out times |

Tailors' attendance comes from `tailor_shifts`. Helpers' attendance is the mark in `register_marks`.

### Stock, parts and expenses
| Table | What one row is |
| --- | --- |
| `stock_items` | An item in the store, the factory's code for it, its unit and minimum level |
| `stock_receipts` | Stock bought, with the price paid |
| `stock_issues` | Stock issued, such as a finished oil bottle |
| `machine_material` | A supervisor's thread, oil or needle entry on a machine |
| `material_edits` | A correction of such an entry, keeping the old figure |
| `part_changes` | A part fitted to a machine, with its cost |
| `expenses` | EB bill, rent, tea, fuel, spread over the days covered |

Stock on hand is not stored. It is received minus used and issued, worked out when asked.

### Counting and delivery
| Table | What one row is |
| --- | --- |
| `arrival_counts` | Pieces counted on arrival, per item |
| `ready_batches`, `ready_lines` | Pieces packed and ready, per item |
| `dispatches`, `dispatch_lines` | A delivery: sender, receiver, phone, pieces per item |
| `damages` | Damaged pieces, the reason and who checked |

## Not stored

Cost per piece, net revenue, attendance totals and order progress are worked out from the records above each
time, so they cannot fall out of step with them.
