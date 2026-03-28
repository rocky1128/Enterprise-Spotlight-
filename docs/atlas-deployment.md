# Atlas Deployment Guide

This project now uses Atlas as the primary maps foundation for:

- address search
- reverse geocoding
- route-based delivery fee calculation
- map display in the delivery pin picker

The app talks to Atlas through `src/app/api/atlas/[...path]/route.js`, so the browser never needs direct Atlas credentials.

## 1. What You Need

- A running Atlas server
- Ghana map data and indices loaded into that Atlas server
- Exact restaurant coordinates in this app's environment

Without exact restaurant coordinates, delivery fees will still work, but they will depend on geocoding the store address first.

## 2. App Environment

Copy [`../.env.example`](../.env.example) to `.env.local` and set:

```env
ATLAS_URL=https://your-atlas-server.example.com
ATLAS_API_KEY=
NEXT_PUBLIC_ATLAS_TILESET=ghana
NEXT_PUBLIC_RESTAURANT_LATITUDE=5.6037
NEXT_PUBLIC_RESTAURANT_LONGITUDE=-0.1870
```

Important variables:

- `ATLAS_URL`: the server-side base URL for your Atlas deployment
- `ATLAS_API_KEY`: optional, only if your Atlas server enforces auth
- `NEXT_PUBLIC_ATLAS_TILESET`: the tileset name served by Atlas
- `NEXT_PUBLIC_RESTAURANT_LATITUDE` and `NEXT_PUBLIC_RESTAURANT_LONGITUDE`: required for the most accurate fee calculation

## 3. Local Atlas Run

The easiest local path is now:

```powershell
.\scripts\run-atlas-local.ps1
```

That helper script writes a local `.env` file for Atlas and then:

- runs Atlas directly with `cargo` if Rust is installed locally
- otherwise falls back to Docker automatically
- builds `atlas-server` and `atlas-ingest` if the binaries are missing
- generates geocode/search data if the indices are missing
- starts a Docker container named `atlas-local` on port `3001`

Before you run it the first time, make sure these files already exist inside `atlas-reference`:

- `data/osm/ghana-latest.osm.pbf`
- `test-data/accra.pmtiles`

If you prefer to do the Atlas preparation by hand, the manual flow is still:

1. Build Atlas:

```powershell
cd .\atlas-reference
cargo build --release -p atlas-server -p atlas-ingest
```

2. Build the geocoding and search indices:

```powershell
cd .\atlas-reference
.\target\release\atlas-ingest --osm-dir ./data/osm --output-dir ./test-data
.\target\release\atlas-ingest --osm-dir ./data/osm --output-dir ./test-data --build-search-index
```

3. Start Atlas:

```powershell
.\scripts\run-atlas-local.ps1
```

If Atlas's own `download-test-data.sh` points at an expired Protomaps build and returns `404`, use any current PMTiles extract for Accra instead and place it at `atlas-reference/test-data/accra.pmtiles`.

## 4. How This App Uses Atlas

These files are the main integration points:

- `src/lib/geocoding.js`: Atlas-first geocoding and reverse geocoding
- `src/app/api/delivery-quote/route.js`: Atlas route lookup for fee calculation
- `src/components/LocationMapPicker.jsx`: Atlas-backed map and route preview
- `src/lib/atlas.js`: shared Atlas request helpers

## 5. Production Recommendation

For production, do not rely on the public demo endpoint long-term. Host your own Atlas server and put it behind a reverse proxy such as Caddy or Nginx.

Recommended production split:

- `atlas.yourdomain.com` for Atlas
- `www.yourdomain.com` for this ordering site

Set:

```env
ATLAS_URL=https://atlas.yourdomain.com
```

## 6. Address Validation Before Launch

Before trusting fees fully, test at least 30 to 50 real addresses across your service areas:

- East Legon
- Airport
- Osu
- Madina
- Adenta
- Spintex
- Teshie
- Nungua

For each address, verify:

- search result quality
- reverse geocode quality from a dropped pin
- route distance
- fee band
- ETA realism

## 7. Rider Tracking Next

Atlas gives us the map and route foundation, but live rider tracking still needs application logic.

To support customer-facing tracking later, we should add:

1. A rider app or rider web page that captures GPS coordinates every few seconds.
2. A backend table for active rider sessions and delivery locations.
3. A realtime channel so the customer tracking page receives rider updates.
4. A customer tracking map that draws:
   - restaurant
   - customer destination
   - rider current position
   - active route geometry

The current code already stores Atlas route information during delivery quote resolution, so we have the right base to build on.

## 8. What Atlas Still Does Not Solve Alone

Atlas helps with:

- map tiles
- geocoding
- routing
- route geometry

Atlas does not automatically provide:

- live traffic like Google Maps
- automatic rider tracking without our own rider app
- perfect ETAs on day one

Treat Atlas as owned infrastructure and a strong base layer, not a finished logistics platform by itself.
