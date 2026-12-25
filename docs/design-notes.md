# Design notes, second version

The analytical episodes, sketches and the observed user session must come from your own work.

## What changed, and why

The first version had 32 filters beside the map, and a filter hid everything else. After the lecturer's feedback the map starts from questions, keeps every accident in view, and puts the controls on the map.

## Tasks

| Question | Abstract task | What to look at |
|---|---|---|
| Where do rain and wet roads stand out? | Compare a share across areas, locate outliers | Area circles, lens |
| Where do night accidents happen without lighting? | Locate clusters, compare outcome between groups | Lens, fatal line of the comparison list |
| Where and when are pedestrians hit more than usual? | Compare shares, discover a cyclic pattern | Town circles, hour ring |
| Where do head-on collisions stand out? | Locate outliers, compare areas | Area circles, lens |

## Choices

| Choice | Why | Cost, and alternatives to sketch |
|---|---|---|
| Orange-brown factor over light grey rest | Context stays; the two differ in lightness as well as hue, so they separate for colour-blind viewers too | Dots overlap in cities. Alternative: hide the rest (loses the comparison) |
| Three ordered classes, light to dark: below the country, no clear difference, above | Ordered classes suit a sequential scheme, and lightness carries the order. ColorBrewer YlOrBr, 3 classes, colour-blind safe | It does not show how far above or below; the number on the circle and the card do. Alternative: a diverging scheme (RdBu), which marks the country's share as a midpoint and was tried first |
| Lens with detail inside, summaries outside | Focus and context in one view | The ring covers what is right around the lens. Alternative: two maps side by side |
| Ring of hours or months | Time is cyclic, and the ring can be dragged to select | Length on a circle is harder to compare than aligned bars. Alternative: bar chart below the map |
| Aligned bars and intervals in the card | Precise comparison needs a common baseline | Takes the eye off the map |

## Colour check

Smallest CIEDE2000 distance between two of the three classes: 17.9 with full colour vision, 15.5 protanopia, 14.0 deuteranopia, 18.9 tritanopia (simulated, Machado model). Lightness falls at every step in all four. Highlighted dots against grey: 28 or more in all four. Black text on the circles has a contrast of at least 5.6. Fatal accidents are marked by size and a dark ring, not by colour. The controls use no hue, so colour always means data.

## Limits

- No traffic, population or rain-hour data. The map shows what is typical of a place's accidents, not how risky the place is.
- Weather is unknown for 20% of accidents: 42% of the serious ones, 4% of the fatal ones. Unknown values are left out of the comparison and shown in the legend.
- 423 accidents are placed at the centre of their town.

## Scale test

With 83,150 records, moving the lens one step took about 25 to 35 ms of computation in one automated run (drawing not measured). Generated copies make small gaps look certain, so only speed and readability should be judged from it.
