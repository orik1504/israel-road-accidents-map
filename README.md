# Road Accident Explorer

An interactive map, in Hebrew, of the 8,315 road accidents with casualties that Israeli police investigated in 2024. MapLibre draws the basemap, deck.gl the accidents, D3 the charts.

## Run it

- Quick look: open `dist/index.html` (or the supplied `road-accident-explorer.html`) in a browser. The basemap needs internet; without it a plain outline is shown.
- Development: `npm install`, then `npm run dev`. `npm run build` writes `dist/index.html`, one file holding code and data.
- Rebuild the data: `pip install pandas pyproj`, `npm run data`, `node scripts/prepare_land.mjs`.
- Publish: push to a GitHub repository, set Settings > Pages > Source to "GitHub Actions", and `.github/workflows/pages.yml` does the rest.

## Use it

- The map opens on numbered areas: districts, then sub-districts, natural regions, and finally single accidents as you zoom in. Clicking a number zooms in and splits it; Shift and click filters by it.
- Filter from the side panel (32 columns, each with live counts), pick a town at the top, or click bars, months, days, towns and hexagons. Drag over the week chart to pick a block of time, or draw a box on the map.
- All views are linked. Each chart applies every filter except its own, so the alternatives stay visible.
- **העתקת קישור** (copy link) stores filters, map position and settings in the address, so a finding can be reopened exactly.
- **נתונים > מבחן פי 10** (scale test) loads 83,150 records: the real ones plus nine copies of each, moved up to about 1 km and up to one hour (seeded, so always the same).

## Files

| Path | Role |
|---|---|
| `scripts/prepare_data.py` | CSV to JSON: coordinates, hour, merged road layout |
| `scripts/localities.csv` | Hebrew and English names of the 98 localities with 5 or more accidents |
| `src/dimensions.js` | Hebrew labels for the CBS codes |
| `src/store.js` | Filters, linked counting, measures, scale test |
| `src/map.js`, `src/charts.js`, `src/main.js` | Map, charts, controls and links |

## Sources

- Accidents, codebook and dictionary: Israel Central Bureau of Statistics (CBS), file H20241331. Locality names follow the CBS locality list, in common spelling.
- Outline: Natural Earth through `world-atlas`. Basemaps: OpenFreeMap (OpenMapTiles, OpenStreetMap contributors), no key needed.
- Layout inspired by the course's Map, Time and Scatterplot Vis Explorers (Peter Bak).
