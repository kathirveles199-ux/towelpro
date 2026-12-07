# TOWEL PRO – React prototype

A React + Vite frontend prototype for the towel manufacturing workflow.

## Included now
- Responsive application shell and role-neutral navigation
- Dashboard
- Production Floor with 20 sample machines, status filters, machine selection, detail tabs and local assignment/target editing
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

## Deploy to GitHub Pages
1. Create a GitHub repository and upload/push the contents of this folder to the `main` branch.
2. In the repository, open **Settings → Pages**.
3. Under **Build and deployment**, select **GitHub Actions**.
4. Push to `main`; the workflow in `.github/workflows/deploy.yml` builds and deploys the app.
5. Your site will be available at `https://<username>.github.io/<repository>/`.

Vite is configured with a relative base path so it works under a repository subpath.

## Important prototype limitations
- Data is held in browser memory only. Refreshing the page resets sample data and changes.
- No authentication, API, database, server-side validation, audit log or real-time synchronization is connected.
- All numbers and people are illustrative.
- Job order material quantities are entered manually; inventory is not verified or reserved, and workflow, quality and dispatch views use sample data.
- GitHub Pages hosts static frontend files only. It cannot run the FastAPI backend or PostgreSQL database.
- Do not enter real employee/customer information or sensitive factory data yet.

## Planned next architecture
React web frontend (this project) + React Native mobile apps + FastAPI backend + PostgreSQL database. Connect the frontend to an API after the server and hosting setup are inspected.
