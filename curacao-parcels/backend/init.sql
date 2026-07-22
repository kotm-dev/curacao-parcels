-- Run once against a fresh PostgreSQL database before starting the API.
-- The app itself creates tables on startup (see app/main.py); this just
-- enables the PostGIS extension the tables depend on.

CREATE EXTENSION IF NOT EXISTS postgis;
