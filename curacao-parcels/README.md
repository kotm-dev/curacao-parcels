# Curacao parcels — Phase 1 MVP starter

A starter codebase for the Curaçao parcel platform: interactive map,
parcel database with search/filters, property detail pages, notes and
attachments, acquisition status tracking, and team auth — with parcel
submissions gated behind admin review before they appear on the shared
map.

## Structure

```
backend/    FastAPI + PostgreSQL/PostGIS API
frontend/   React + Vite + Mapbox GL client
```

See `backend/README.md` and `frontend/README.md` for setup.

## Quick start (local)

1. Start Postgres with PostGIS, run `backend/init.sql`.
2. `cd backend && pip install -r requirements.txt && uvicorn app.main:app --reload`
3. `cd frontend && npm install && npm run dev`
4. Open `http://localhost:5173`, register — the first account becomes admin.
5. Add a parcel (draw boundary or drop pin, manual indicative size, upload
   a document) → it lands in the admin Review queue, not the shared map.
6. As admin, open Review queue → approve or reject.

## What's built vs. what's next

**Built:** auth + roles, parcel CRUD, map rendering (GeoJSON), draw/pin
tool, manual size entry, document upload to S3-compatible storage, admin
review gate, notes, acquisition status, activity log.

**Not built yet (later phases):** bulk government data import, saved
searches, radius/polygon search, PDF export of detail pages, granular
per-parcel permissions, guest/client access, 2FA.

## Deployment

This is unhosted starter code — you'll need to deploy it yourself:
- Backend: any host that runs Python + Postgres (Render, Fly.io, Railway,
  AWS). Postgres must have the PostGIS extension available.
- Frontend: any static host (Vercel, Netlify, Cloudflare Pages) pointed
  at the deployed backend URL via `VITE_API_BASE`.
- File storage: AWS S3 or an S3-compatible provider (Cloudflare R2 is
  cheaper for this scale).
- You'll need a free Mapbox account for `VITE_MAPBOX_TOKEN`.
