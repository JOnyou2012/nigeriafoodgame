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

