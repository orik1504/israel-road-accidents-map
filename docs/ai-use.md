# AI use log

Tool: Claude (Anthropic). Add later prompts, and say in your own words what you accepted, changed or rejected and how you checked it.

| Date | Prompt | What the AI produced | Your decision and check |
|---|---|---|---|
| 22 Dec 2026 | "This should be a map where you can fillter some data and visualize on car incidents", followed by links to the lecturer's four explorers and "here some visualizations that my lecturer did, I am aiming for something like that, also use those libs if neccesary Maplibre, decjl, D3" | The code, data preparation, English labels and design notes in this repository | *to fill in* |
| 22 Dec 2026 | The two instruction PDFs: "I gave you more context of the project, what the lecturer asks and what we should do and focus on" | Scale test, reproducible links, design notes | *to fill in* |
| 22 Dec 2026 | "take the brainstorming and try to implement something as a POC make sure UI is in hebrew, make an interactive use the insturctions and stick to them, make and interactive map that shows all the data and I can filter however I want' also make sure zoom in is possible" | Hebrew interface, numbered areas that split on zoom, filters for 32 columns, town picker | *to fill in* |
| 25 Dec 2026 | After talking with the lecturer: focus on the why, choose better questions, controls on the map itself, and keep the context of all accidents, "for example whether rain or weather is a significant factor" (translated, shortened) | Four questions, the lens with its ring, comparison with the country, this rewrite of the code | *to fill in* |
| 25 Dec 2026 | Follow the colour lecture and use its colours, colour-blind safe (translated) | ColorBrewer RdBu instead of the darkened PuOr, lighter grey, simulated colour-vision check | *to fill in* |
| 25 Dec 2026 | Link to ColorBrewer, sequential YlOrBr with 3 classes: use the colours from there, they also suit colour-blind people (translated) | The three YlOrBr colours, and three ordered classes instead of a diverging scale | *to fill in* |
| 25 Dec 2026 | Make the map and the report match what the lecturer asked for (translated) | Instructions window, size legend, prototypes of alternatives, distribution charts, scale-test comparison, rewritten report draft | *to fill in* |
| 25 Dec 2026 | A link to Nir Smilga's election map as an example of a good site: the implementation, the look and the interactivity (translated, shortened) | Top bar, folding panel, choosing an area, linked chart of all areas, Heebo font | *to fill in* |
| 25 Dec 2026 | The 2023 file, and a request to check whether it fits the 2024 data and can go on the site (translated, shortened) | Comparison of the two files, a choice of year, and the other year's share in the lens card and the chart | *to fill in* |
| 25 Dec 2026 | The 2020, 2021 and 2022 files, and a request to check whether they suit the visualization (translated, shortened) | Comparison of the five files, a choice of any year or all, and every year's share in the lens card and the chart | *to fill in* |

Checks done by the AI: the number of accidents, fatal and serious, for every value of 31 columns was compared with a separate pandas count and matched, as did a combined filter.

Second version: the shares of the rain question by sub-district, the darkness question by sub-district, pedestrians in four towns, and one lens position were compared with a separate pandas count and matched.

Third version: the 2023 file was compared with the 2024 file (columns, codes, coordinates, missing values), and the shares of all four questions were counted per sub-district with pandas, first for these two years and then for 2020 to 2024.
