# Cross-model testing: checking the tailor, supervisor and admin pipeline

**Why:** the three modes are one chain. A piece count entered by a tailor must reach the supervisor, become pay, and become cost in the admin's screens. This frame asks a *different* AI model (not the one that wrote the code) to test that chain from the documents alone. It finds what the builder's own tests miss, because the builder tests what it already believes.

**Rules for using it**
- Sample data only. Never paste real factory data, real names, real PINs or real prices to any AI service.
- The sample PINs (A01 258036, S01 567809, T07 124680, T12 432197) are demo values and are fine.
- The tester model must not guess a business rule. If the documents do not say, it answers UNCLEAR and the owner decides.
- Run it after every backend step (tailor's day, supervisor floor, attendance, stock, delivery) and again before go-live.

## How to run it

1. **Pass A (test design, no app needed).** Give the model the three mode documents (`docs/tailor-mode.md`, `docs/supervisor-mode.md`, `docs/admin-mode.md`) and the prompt below. It returns test cases with expected results and the document line each comes from. Use a second, different model for the same job and compare: a case only one model wrote, or an expected result the two disagree on, is a gap in the documents or in the app.
2. **Pass B (run against the app).** Give a model that can use a browser (or a person following the cases) the demo link or `http://<factory-pc>` with sample data. It runs each case in three windows (tailor, supervisor, admin) and reports PASS, FAIL or UNCLEAR with evidence.
3. **Pass C (server, after the backend tables exist).** Same cases through the API on a throwaway database. The server's own tests (`npm test` with `TOWELPRO_TEST_DB`) stay the first gate; this pass checks the whole chain across roles.

## The prompt (copy everything in the box)

```
You are an independent QA engineer for TOWEL PRO, a stitching-production web app for a towel
factory. You did not build it. Your job is to find where the connections between its three
modes break, not to confirm that it works.

THE THREE MODES
- Tailor: starts a shift, enters pieces hour by hour, logs thread/bobbin/oil/needle, raises
  repair alerts, sees only their own work and the tailor rates for their order.
- Supervisor: assigns tailors to job orders, approves or returns pieces, handles repair and
  needle alerts, takes attendance, records deliveries. Never sees customer prices.
- Admin: creates job orders (items, tailor rate and optional customer price per stitch size),
  sees cost per piece, inventory, expenses, attendance, settings (shifts, people).

GROUND TRUTH
The only source of business rules is the attached documents (tailor-mode, supervisor-mode,
admin-mode). Quote the sentence you rely on for every expected result. If the documents do
not decide something, write UNCLEAR and the exact question for the owner. Never invent a
rule, a figure, a price or a rate. Money is in rupees; the app stores paise.

TASK 1: design test cases
Cover every hand-off between modes in this list, and for each write: ID, steps in each mode,
expected result in each mode, the document sentence, and whether it needs a server.
  H1  Admin creates or edits a job order -> supervisor and tailor see it (no customer price)
  H2  Supervisor assigns a tailor to an order -> the tailor's first tab shows that bill and rates
  H3  Tailor enters an hour's pieces -> supervisor sees them waiting -> approves or returns
      -> tailor sees approved/returned -> earnings = approved pieces x rate saved with the line
  H4  Admin changes a rate after pieces were entered -> earlier lines keep their old rate
  H5  Tailor raises repair / needle alert -> supervisor sees and clears it -> tailor resumes;
      the hour is marked as a repair hour
  H6  Tailor logs thread, bobbin, oil -> admin stock and cost change correctly; oil leaves
      stock only when a bottle is finished; thread counts in kg OR metres, never both
  H7  Overtime: hours after the shift end are shown on the tailor's first tab; adding overtime
      works until 2 hours before the next shift starts; admin changes to timings or added
      shifts apply from the next day and never cut a running shift short
  H8  Supervisor takes attendance (tailor, supervisor, helper) -> admin calendar and wage
  H9  Supervisor records a delivery -> admin sees it with sender, receiver and phone
  H10 Several job orders active at once: tailor can switch, one hour can mix orders
  H11 Cost per piece in the admin's calculator equals the dashboard for the same inputs
  H12 Access: a tailor cannot open supervisor or admin pages; a supervisor cannot open admin
      pages; customer prices appear in no supervisor or tailor screen or response
  H13 Two phones act at once (two supervisors approve the same hour; a double tap on Save):
      the result is applied once
  H14 A phone loses Wi-Fi during an entry and reconnects: nothing is lost or duplicated

For each hand-off also write at least two NEGATIVE cases (wrong role, missing data, a value
at the edge: 0 pieces, 2000 pieces, a stitch size with no rate).

TASK 2: run the cases (only if you can operate the app)
Open three windows: tailor T07, supervisor S01, admin A01 (sample PINs). For every case
report:  ID | PASS / FAIL / UNCLEAR | what you did | what you saw | screenshot or text evidence.
On FAIL add the smallest steps that reproduce it. Do not fix anything. Do not mark PASS
from reading the screen once: change something and confirm it moved through all three modes.

TASK 3: summary
List FAILs first, ordered by risk to money (pay, cost, prices) then to data loss, then
UNCLEAR questions for the owner, then cases you could not run and why.

STYLE: short, plain, no praise. Never write "looks good" without evidence.
```

## Comparing two models (Pass A)

| Check | Meaning if it differs |
| --- | --- |
| A case only one model wrote | A rule the documents state in only one place, or hide |
| Different expected results for the same steps | The document is ambiguous: ask the owner, then write the answer into the document |
| Both models say UNCLEAR | A real open business rule: ask the owner before building it |
| A case that fails in Pass B | A real defect: add it as an automated test before fixing |

Every FAIL becomes an automated test in the repository (`src/**/*.test.js` for rules, `server/server.test.js` for the API) so it can never return unseen.

## Automated hand-off tests already in the repository

`src/pipeline.test.js` runs the real tailor, supervisor and admin rules together on sample data: H3 (entry, approval, pay, and a double tap), H4 (rate change after entry), H5 (repair alert and fix), H7 (overtime and its limit) and H12 (customer prices removed from supervisor and tailor data). Each was checked by breaking the rule on purpose and seeing the test fail. `server/server.test.js` covers the job order side of H1, H2, H10, H12 and H13 through the API, the tailor's side of H4 and H7, and H3 and H5 across both roles. H6, H8, H9, H11 and H14 still need tests; add them as the matching server tables are built.

## Results log

Keep one row per run in this file (sample data only):

| Date | Pass | Model(s) used | Cases | PASS | FAIL | UNCLEAR | Notes / link to issue |
| --- | --- | --- | --- | --- | --- | --- | --- |
| | | | | | | | |

## Limits

- A model's PASS is evidence, not proof. The owner's trial on Monday 28 Dec with real tailors is still the real test.
- Models can misread a screen or miss a hidden state. Treat FAIL reports as leads to reproduce, and PASS as unproven until reproduced once by a person on one hand-off per mode pair.
- H13 and H14 need the server (retry and duplicate protection); on the demo they will show as not yet built.
