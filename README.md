# TOWEL PRO – React prototype

A React + Vite frontend prototype for the towel manufacturing workflow.

## Included now
- Responsive application shell and role-neutral navigation
- Dashboard
- Shared Admin/Supervisor job assignment records with stable assignment IDs, active-machine conflict handling, and assignment audit history
- Tailor Home assignment selection and assignment-linked production submissions visible to Supervisor monitoring and approval
- Production Floor with all 20 illustrative machines, status filters, card/table/list views, approval-aware hourly details, and audited local machine allocation
- Tailor stitching entry with assigned job/product defaults, editable validated production dimensions, 1/4-, 1/2-, 3/4- and 1-inch stitch values, and supervisor-authorised machines
- Submitted, Approved and Returned production status transitions, return reasons, same-record resubmission, and approved-only progressive rate estimates
- Machine Management with Repair & Maintenance as an in-page submenu, including sample service history and downtime
- Job Order register, six-step creation wizard, lifecycle controls and seven-tab details
- Material Receiving list and create form
- Employee Production Analysis (operational piece-rate reference only; no payroll/payment screens)
- Responsive layouts for desktop, tablet and mobile
- GitHub Pages deployment workflow

## Run locally
Requires Node.js `^20.19.0` or `>=22.12.0` (matching the Vite toolchain).

```bash
npm install
npm run dev
```

## Build
```bash
npm run build
npm run preview
```

## Languages
- Use the **Language** selector in the header to switch immediately between English and தமிழ்; the preference is independent for Admin, Tailor and Supervisor previews.
- Preferences are stored in this browser's `localStorage` under `towel-pro-language-preferences`. They survive page refreshes but are not shared with other browsers, devices or users. The selected role itself continues to follow the existing role-preview behavior.
- Add interface strings to the `entries` dictionary in [`src/i18n/translations.js`](./src/i18n/translations.js), using a stable key and an English/Tamil pair. Keep business identifiers and user-entered production records out of the dictionary. `translateText()` leaves unknown English text unchanged.
- Tamil uses a scoped system-font stack headed by Noto Sans Tamil, with Latha as a Windows-compatible fallback; no external font service is required.

## Deploy to GitHub Pages
1. Create a GitHub repository and upload/push the contents of this folder to the `main` branch.
2. In the repository, open **Settings → Pages**.
3. Under **Build and deployment**, select **GitHub Actions**.
4. Push to `main`; the workflow in `.github/workflows/deploy.yml` builds and deploys the app.
5. Your site will be available at `https://<username>.github.io/<repository>/`.

Vite is configured with a relative base path so it works under a repository subpath.

## Important prototype limitations
- Data is held in browser memory only. Refreshing the page resets sample data and changes.
- The language preference is the exception: it persists in this browser's `localStorage`; assignments, job orders, production entries, approvals and other business changes still reset on refresh.
- Admin, Tailor and Supervisor screens read and update the same central React state in the current browser session. Changes are visible across role previews in that session, but are not persisted across refreshes, independent browser sessions, devices or users.
- No authentication, API, database, server-side validation, persistent audit log or real-time synchronization is connected. Assignment and approval audit records exist only in the current browser session.
- All numbers and people are illustrative.
- Job order material quantities are entered manually; inventory is not verified or reserved, and workflow, quality and dispatch views use sample data.
- GitHub Pages hosts static frontend files only. It cannot run the FastAPI backend or PostgreSQL database.
- Do not enter real employee/customer information or sensitive factory data yet.

## Planned next architecture
React web frontend (this project) + React Native mobile apps + FastAPI backend + PostgreSQL database. Connect the frontend to an API after the server and hosting setup are inspected.
