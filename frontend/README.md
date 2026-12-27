# Frontend (React + Vite)

## Purpose
This folder contains the new React SPA that consumes Laravel API from `../api`.

## Local setup
1. Copy `.env.example` to `.env`.
2. Set `VITE_API_BASE_URL` (example: `https://api.example.rs/api/v1`).
3. Install dependencies:
   - `npm install`
4. Start dev server:
   - `npm run dev`

## Build
- `npm run build`
- Upload `dist/` to your static web root.

## Notes
- React Router is configured with SPA fallback expectation (`index.html`).
- API requests are centralized in `src/lib/api.ts`.
- Unit cards read issued billing statements and assigned bank credits directly, plus manual ledger entries. Legacy ledger copies tagged `billing_statement` or `bank_transaction` are ignored, not deleted. Payments are never allocated to individual invoices. Cards are chronological (invoice date is the end of its billing month), with a running balance per unit.
- "Izdati racuni" shows one row per active unit across all periods, using the same account totals including manual adjustments. Individual PDF downloads and bank statement numbers/dates for assigned credit transactions are available in each row.
