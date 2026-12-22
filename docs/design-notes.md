# Design notes

Working notes for the report, in its What / Why / How order. The analytical episodes, sketches and the observed user session must come from your own work.

## What

- **Items:** 8,315 accidents, one row each, 2024 only. Only month, weekday and quarter-hour are given, not the date.
- **Attributes:** position (quantitative, spatial); hour, weekday, month (ordered, the first two cyclic); severity, speed limit, road width (ordinal); accident type, lighting, district, town (categorical).
- **Derived:** WGS84 position from the Israeli grid (EPSG:2039); hour from the 1 to 96 time code; one road-layout column from two; share fatal, and share fatal or serious.
- **Missing or weak values**
  - 22 accidents have no location. They count in the charts but not on the map, and the legend says so.
  - 423 are placed at a town centre, 1,426 at a road centre and 3 at a kilometre centre. Use the "Location quality" filter before reading fine map detail.
  - Speed limit is unknown for 1,263. Of these 76% are serious or fatal, against 27% of the rest, but only 0.5% are fatal. Missing detail is therefore tied to severity, and "share fatal or serious" can mislead.
- **Limits:** no traffic or population figures, so counts show burden, not risk. Shares are hidden below 20 accidents, and are still noisy just above that.

## Why

User, from the group's brainstorming: a safety analyst in a local authority who decides where and when to invest in enforcement, lighting and infrastructure.

| Question | Abstract task | View |
|---|---|---|
| Where do the severe accidents concentrate? | Locate clusters, compare areas | Numbered areas, hexagon map |
| When do they happen? | Discover and compare a cyclic pattern | Weekday by hour matrix |
| Under what circumstances are they more severe? | Compare a share across categories | Breakdown bars |

## How

| Choice | Why | Alternatives in the tool, and their cost |
|---|---|---|
| Numbered areas, shown first | Exact counts per familiar area, splitting on zoom (overview first, then detail) | Administrative areas differ in size and population, and a town total hides a hotspot inside it, so the hexagon map is needed too |
| Hexagon map | Equal-sized cells make density comparable | Points overlap, and dark fatal dots on top look more common than their 4.9%. The heatmap gives no readable values. Town circles leave out accidents outside towns |
| Quantile classes | Counts are very skewed (1 to 343 per 3 km hexagon) | Equal steps put 485 of the 509 cells in the lightest class |
| One orange-red hue, light to dark | Severity and counts are ordered. The severity steps passed a contrast and lightness check | Separate hues would suggest unordered groups |
| Two aligned panels: count and share | Length on a common baseline is the most accurate channel | One panel with two scales would be hard to read |
| Weekday by hour matrix | Shows both cycles at once | Two separate bar charts hide their interaction |

## Leads worth investigating

Checked against the CSV. These are starting points for your own episodes, not conclusions.

1. Share fatal rises with every step of the speed limit: 3.2% (up to 50 km/h), 9.7% (80), 11.1% (90), 24.7% (110, only 85 accidents).
2. At night it is 23.1% on roads without lighting (130 accidents), against 6.9% where lights were on and 4.5% in daylight. Unlit roads are often fast rural ones, so filter by speed limit too.
3. Friday and Saturday, 18:00 to 22:00: 7.5% fatal (385 accidents), against 4.9% overall.
4. Urban junctions: 2.4% fatal. Rural roads away from junctions: 12.7%.

## Scale test so far

With 83,150 records, recomputing the filters and charts took about 40 to 95 ms in one automated run, slowest when zoomed in to clusters. Drawing time was not measured. Points overlap heavily at country level; hexagons and the matrix stay readable.

## Still to do

Published site and repository tagged `final-submission`, sketches of the alternatives, annotated screenshots, at least one observed user session, and the PDF report.
