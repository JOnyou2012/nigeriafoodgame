# Nigerian Food GeoPin Quiz

Single-player GeoGuessr-style quiz where each round shows a Nigerian food image and the player drops a pin on a map. The backend judges the guess against externally configured regions and returns both correctness and distance-based points.

## Stack

- FastAPI backend
- Static HTML/CSS/JS frontend served by FastAPI
- GeoJSON region configuration loaded from disk
- Shapely for point-in-polygon checks

## Run

```bash
./run_app.sh
```

Open http://127.0.0.1:8000.

## Run Tests

```bash
./run_tests.sh
```

Both scripts use `/opt/anaconda3` by default and can be pointed to another conda prefix by setting `CONDA_PREFIX_PATH`.

## Configure Quiz Content

- Edit `data/foods.json` to add or remove rounds.
- Edit `data/states.geojson` to change accepted regions.
- Add images under `app/static/images/` and reference them from `foods.json`.

The current demo data uses simplified state polygons so the implementation can be exercised end to end. Replacing them with official state boundaries only requires swapping the GeoJSON.

## Image Attribution

Real photo sources and licenses are listed in `ASSET_ATTRIBUTION.md`.


## Cloudflare / Polqrized edition

Live: https://tasteofplace.polqrized.com

The field-guide UI retains all eight dishes, map interactions, region highlights and scoring. The final round now offers **See your results**, and **Start a fresh game** restarts without reloading.

The original FastAPI app remains runnable. The Cloudflare deployment ports the same four API routes to `cloudflare/worker.mjs`, storing each quiz in a SQLite-backed Durable Object. Per-session requests are serialized so duplicate submissions cannot score twice. `cloudflare/scoring.mjs` supports Polygon/MultiPolygon regions with holes, boundary-inclusive containment, area-weighted centroids and Python-compatible integer rounding.

Build with `python cloudflare/build.py`; deploy with `npx wrangler deploy` using the tracked `wrangler.json`. Build regenerates the catalog from `data/foods.json` and `data/states.geojson`, so both runtimes share the source dataset. It publishes only the static directory, index and photo attribution. No credentials are included.

Validation: `.venv/bin/python -m pytest -q` for the original backend; `node tests/worker.test.mjs` for 244 original-Python scoring fixtures, geometry cases, full-game API flow, durable reloads, concurrent duplicate protection and session isolation. The demo polygons are deliberately simplified; they are not official state boundaries.
