# Curacao parcels — backend

FastAPI + PostgreSQL/PostGIS API. Handles auth, parcels, the pending-review
gate (submitted parcels stay hidden from the shared map until an admin
approves them), notes, and document attachments (S3-compatible storage).

## Setup

1. **Database** — create a Postgres database and enable PostGIS:
   ```bash
   createdb curacao_parcels
   psql curacao_parcels -f init.sql
   ```

2. **Environment** — copy `.env.example` to `.env` and fill in your values
   (database URL, JWT secret, S3/R2 credentials for document storage).

3. **Install & run:**
   ```bash
   python -m venv venv && source venv/bin/activate
   pip install -r requirements.txt
   uvicorn app.main:app --reload
   ```

   Tables are created automatically on startup for MVP purposes. Move to
   Alembic migrations before this goes to production.

4. API docs at `http://localhost:8000/docs`.

## How the review gate works

- `POST /parcels` always creates a parcel with `source=submitted` and
  `verification_status=pending`.
- `GET /parcels/map` only returns parcels where `visible_on_map` is true —
  i.e. `source=government` OR `verification_status=verified`. Pending
  submissions are excluded unless the caller is an admin passing
  `?include_pending=true`.
- `GET /parcels/pending` and `POST /parcels/{id}/verify` are admin-only
  (enforced by `require_admin` in `app/auth.py`) and drive the review queue.

## Seeding government parcels

For the demo, load a handful of digitized government parcel boundaries
directly via `POST /parcels` with `source` manually set to `government`
in the database (or add a small seed script) — there's no bulk-import
endpoint yet since the source (Kadaster Curaçao or equivalent) format is
still TBD.
