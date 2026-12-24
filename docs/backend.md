# TOWEL PRO backend: running it

The server keeps all data in PostgreSQL on one PC and serves the app to phones on the factory Wi-Fi.
The full plan (architecture, security, build days) is in the backend plan doc. The tables are described in `docs/data-model.md`.

## What is built so far (23 Dec 2026)

- **Server foundation:** Node.js + Fastify, PostgreSQL, a settings file outside the code, table set-up scripts that run once each.
- **Tables:** company, shifts and their timings, machines, pick lists, people, PINs (scrambled), wrong-try counts, sessions, Forgot-PIN requests, the admin's recovery code, the audit log, handled request ids. The Day shift (9 am to 6 pm) is the only default.
- **Sign-in on the server:**
  - 6-digit PINs, stored only scrambled (scrypt, built into Node: nothing extra to install on Windows).
  - 5 wrong PINs lock that ID for 15 minutes. 30 wrong PINs from one phone, across any IDs, lock that phone for 15 minutes.
  - An unknown ID answers exactly like a wrong PIN, and just as slowly.
  - Tailors and supervisors sign in only from the factory Wi-Fi addresses. The admin may also sign in through the VPN addresses, if any are set.
  - Helpers do not sign in.
  - Sessions live in a secure cookie that page code cannot read; only a hash of it is stored. A session unused for 16 hours ends.
  - "Forgot PIN" requests and the admin's one-time recovery code work as in the demo. Recovery is from the factory Wi-Fi only, and ends the admin's other sessions.
  - Every sign-in, failed try, sign-out and request is in the audit log.
- **The app:** the factory build (`npm run build:factory`) signs in through the server. Sign-out also ends the server session. The public demo (`npm run build`) is unchanged: browser storage and sample data, with no server calls.
- **Job orders on the server (tables and API, `server/orders.js`):** items, tailor rates and customer prices per stitch size (every change kept), make active / move back / finish stitching, and assigning tailors to orders. The server uses the app's own job order rules. Customer prices are sent to the admin only; a tailor receives only the orders being stitched. Every save carries an `X-Request-Id`, so a retry or a double tap is saved once.
  - `GET /api/job-orders`, `POST /api/job-orders`, `PUT /api/job-orders/:billNo/prices`, `POST /api/job-orders/:billNo/events`, `POST /api/assignments`
  - The screens do not use these yet: they still save in the browser.
- **The tailor's day on the server (`server/tailorDay.js`):** start, hour slots, pieces, pause, needle and repair alerts, thread / bobbin / oil logs, overtime, end and close day. It runs the tailor screen's own rules on the saved day. The time comes from the server and the rate from the order; a phone sends neither. A tailor reaches only their own day.
  - `GET /api/my/day`; `POST /api/my/day/start|overtime|pause|resume|end|close`, `/api/my/alerts`, `/api/my/maint`, `/api/my/slots/:slotId/entry`
  - Not yet: the admin's choice of kg or metres.
- **The supervisor's floor on the server (`server/floor.js`):** every tailor's status, machine and order; pieces waiting for a count (from any day); approve with returns; close repair and needle alerts with a service cost and note; swap machines. The admin may do the same.
  - `GET /api/floor`; `POST /api/floor/approvals`, `/api/floor/alerts/:alertId/fix`, `/api/floor/moves` (assigning orders: `/api/assignments`)
  - A repair stays on its machine until someone closes it, also after the tailor closes the day.
  - Not yet: parts fitted during a repair (needs stock on the server), attendance, stock and delivery.
- Not yet on the server: the screens' connection to it, adding people, attendance, stock, delivery. See the build plan.

After updating the code on a PC that already has the database, run `npm run server:migrate` again.

## Run it on your laptop (development, sample data only)

You need PostgreSQL (already installed) and Node.js 22.

1. Create an empty database for development, for example `towelpro_dev`, in pgAdmin or `psql`.
2. Copy `server/.env.example` to `server/.env`, and set `DATABASE_URL` with your local PostgreSQL user and password. `server/.env` is git-ignored: never commit it, and keep the password in your password manager.
3. For the laptop, set `FACTORY_NETWORKS=127.0.0.1/32,::1/128` (your own PC) and `SECURE_COOKIES=false` (plain http on your laptop only).
4. `npm install`
5. `npm run server:migrate`: creates the tables.
6. `npm run server:dev-seed`: adds the SAMPLE people and machines with the demo PINs (A01 258036, S01 567809, T07 124680, T12 432197). It refuses on a database that already has people.
7. `npm run build:factory`, then `npm run server`, and open http://127.0.0.1:3000.

To work on the screens with live reload instead: `npm run server` in one window, `npm run dev:factory` in another. Vite sends `/api` to the server.

## Tests

`npm test` runs the app's tests. To also run the server's tests against a throwaway database, set `TOWELPRO_TEST_DB` to a PostgreSQL connection where you may create databases, for example:

`TOWELPRO_TEST_DB=postgres://postgres:YOUR_LOCAL_PASSWORD@localhost:5432/postgres npm test`

Each run creates a database named `towelpro_test_…`, fills it with sample data and drops it at the end.

## At the factory (install day)

Step-by-step guide and scripts: [install.md](install.md) and the `install/` folder.

The same steps, except:
- the settings file is `C:\TowelPro\config\.env`, named by the `TOWELPRO_CONFIG` setting of the Windows service
- `FACTORY_NETWORKS` is the factory Wi-Fi range
- `SECURE_COOKIES` stays `true`, behind Caddy's HTTPS
- **no dev-seed**: `npm run server:create-admin` asks the admin to type their own ID, name and PIN on the factory PC

The full install checklist is in the backend plan.

Cross-role checks with other AI models: see `docs/cross-model-testing.md`.

## Screens connected to the server (factory build)

Every screen of the demo saves to and reads from the server: sign-in and PINs, job orders, assignments, the tailor's day,
approvals, repairs, machine swaps, attendance, earnings, expenses, people, settings, stock and materials, parts,
counting and delivery, and earlier days (team history, floor history, cost, calculator, machines).

Limits:
- Earlier days go back 92 days. Stock is counted from the first receipt, with no limit.
- Entries on a machine from earlier days are shown under the tailor's own machine; if the machine given to a
  tailor is changed in Settings, their older entries follow them.
- The Reports tab is not built (neither in the demo), and payroll is a later module.

Screens re-read orders every 10 seconds. A save with no connection is refused with a message; nothing is queued.
