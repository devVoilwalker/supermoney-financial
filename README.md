# Supermoney Financial — Updated Website

This project contains the updated Supermoney Financial React/Vite frontend and Express/PostgreSQL backend.

## Frontend

```bash
cd client
npm install
```

Create `client/.env` using `client/.env.example` and set the API URL:

```env
VITE_API_URL=http://localhost:5001/api
```

Start the frontend:

```bash
npm run dev
```

Create a production build:

```bash
npm run build
```

## Backend

```bash
cd server
npm install
```

Create `server/.env` using `server/.env.example` and provide the existing database connection and authentication secrets. Do not commit `.env` files or share secret values.

Start the API:

```bash
npm run dev
```

## Notes

- Existing application routes, customer authentication, admin routes, database logic, and application submission behavior have been preserved.
- The customer-facing brand copy and visual styling have been updated to Supermoney Financial.
- The calculator is an illustrative example only. It is not an APR quote, credit offer, approval, or guarantee of available terms.
- Loan availability, eligibility, rates, fees, and terms remain subject to applicable law, authorization, underwriting, and final disclosures.
- `node_modules` is intentionally excluded. Install dependencies separately in `client` and `server`.
