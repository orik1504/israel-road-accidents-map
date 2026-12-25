# Road accidents 2020 to 2024: what stands out, and where?

An interactive map, in Hebrew, of the road accidents with casualties that Israeli police investigated from 2020 to 2024 (49,941 in all). It opens on 2024; the top bar switches to another year or to all of them, and the lens card and the chart show the same place in every year, so a pattern that repeats can be told from one that does not. It answers one kind of question: where does a factor stand out compared with the rest of the accidents? MapLibre draws the streets, deck.gl the accidents, D3 the ring around the lens.

## Run it

- Quick look: open `dist/index.html` in a browser. The streets need internet; without it a plain outline is shown.
- Development: `npm install`, then `npm run dev`. `npm run build` writes `dist/index.html`, one file holding code and data.
- Rebuild the data: `pip install pandas pyproj`, `npm run data`, `node scripts/prepare_land.mjs`.
- Publish: push to `main` on GitHub with Settings > Pages > Source set to "GitHub Actions".

## Use it

The same instructions, in Hebrew, are in the map under **איך משתמשים?**.

- Pick a question: rain, darkness, pedestrians or head-on collisions. The factor is drawn in orange-brown over all the other accidents, which stay on the map in grey.
- Drag the **lens** over the map. It shows the accidents under it one by one, and the card compares that place with the country. The handle resizes it. Arrow keys move it too.
- Drag along the **ring** to choose the months or hours that are compared. Press the only chosen part again to clear it.
- Press lines in the **legend** to add or remove categories from the highlight.
- **נעיצה להשוואה** pins the lens's place, so another place can be compared with it.
- Press an **area circle** to zoom to it. The other areas fade but stay visible, and the choice stays when the question changes.
- **השוואת כל האזורים** opens a sorted chart of all areas, linked to the map. Inside a chosen sub-district it compares its towns.
- **העתקת קישור** copies a link that reopens the exact view. Under **גורם אחר ונתונים**: try any other attribute, or load the ten-times scale test.

## How the numbers are made

- *Share* = highlighted accidents / accidents where the attribute is known, within the chosen months or hours.
- An area counts as above or below the country only when its share differs from the country's by more than chance gives 95% of the time (z test of one share, |z| ≥ 1.96) and it has at least 20 accidents. With many areas, about one in 20 can be marked by chance.
- The thin line on a bar is a 95% Wilson interval.
- "What else stands out" lists the clearest gap of each attribute, only when z > 3.
- Derived attributes (`src/data.js`): *wet* = rain reported, or wet road; *dark* = night accidents with known lighting, split by whether lights worked; *ped* and *headon* split those accident types by crossing place and road layout.

## Files

| Path | Role |
|---|---|
| `scripts/prepare_data.py` | CSV to JSON: coordinates, hour, merged road layout |
| `src/questions.js` | The four questions and their settings |
| `src/data.js`, `src/state.js` | Columns, derived attributes, scale test; highlight, comparison and statistics |
| `src/compare.js` | Sorted chart of all areas |
| `src/map.js`, `src/lens.js`, `src/main.js` | Map with dots and areas; lens and ring; panels, links |
| `src/dimensions.js` | Hebrew labels for the CBS codes |

The first version, with filters beside the map, is commit `83c7a42`.

## Sources

- Accidents, codebook and dictionary: Israel Central Bureau of Statistics (CBS), files H20201332, H20211332, H20221331, H20231331 and H20241331 (same columns, codes and grid). Locality names follow the CBS locality list, in common spelling.
- Outline: Natural Earth through `world-atlas`. Streets: OpenFreeMap (OpenMapTiles, OpenStreetMap contributors), no key needed.
- Font: Heebo (SIL Open Font License), through Fontsource.
- Colours: ColorBrewer YlOrBr, three classes, unchanged.
