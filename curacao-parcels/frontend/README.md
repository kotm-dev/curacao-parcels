# Curacao parcels — frontend

React + Vite + Mapbox GL. Map view, Add Parcel (draw boundary + manual
indicative size + document upload), and the Admin Review queue.

## Setup

1. `npm install`
2. Create `.env.local`:
   ```
   VITE_API_BASE=http://localhost:8000
   VITE_MAPBOX_TOKEN=pk.your_mapbox_public_token
   ```
3. `npm run dev` — runs at `http://localhost:5173`

## Notes

- First registered user automatically becomes admin (see backend
  `routers/auth.py`); everyone after that registers as a regular member.
- The map only shows verified + government parcels by default. Admins see
  an extra "Review queue" tab and, on the map, pending submissions too
  (tinted the same coral as submitted parcels, but only visible to them).
- `size_m2_indicative` is a free-text field, not computed from the drawn
  polygon — deliberately, since submitted sizes are estimates only.
