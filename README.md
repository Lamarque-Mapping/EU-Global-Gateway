# EU Global Gateway infrastructure atlas

[Open the atlas](https://lamarque-mapping.github.io/EU-Global-Gateway/) · [Explore projects outside the 2026 list](https://lamarque-mapping.github.io/EU-Global-Gateway/#scope=Additional+project) · [Sources and method](https://lamarque-mapping.github.io/EU-Global-Gateway/#methods)

Independent research map by Hugh Lamarque. The 27 December 2026 edition covers physical infrastructure identified in official Global Gateway sources. It builds on the interface of [African Trade Corridors](https://lamarque-mapping.github.io/Transport-Corridors/) and has its own data and release history.

| Scope | Projects | Located projects | Works | Located works |
| --- | ---: | ---: | ---: | ---: |
| Council 2026 list | 189 | 159 | 2,021 | 1,845 |
| Other documented Global Gateway projects | 140 | 117 | 376 | 332 |
| **Global Gateway (default)** | **329** | **276** | **2,397** | **2,177** |
| Other EU support | 5 | 4 | 9 | 6 |
| Both layers | 334 | 280 | 2,406 | 2,183 |

The original screen covered all 256 entries in the Council’s consolidated 2026 annex. The 67 exclusions remain accessible in **Sources & method**. The Commission also uses “flagship” in some country profiles, so **Beyond 2026 list** refers specifically to the Council annex.

[Other EU support](https://lamarque-mapping.github.io/EU-Global-Gateway/#scope=EU+support+%C2%B7+GG+unconfirmed) retains associated investments with documented EU finance or backing whose Global Gateway status is uncertain. This is a small comparison layer. Use [Both layers](https://lamarque-mapping.github.io/EU-Global-Gateway/#scope=Both) to see them outlined in amber alongside Global Gateway projects.

## Using the map

- **Works** counts separate records. **Projects** counts distinct parent projects within each type or map group. One project can appear in multiple groups. The overall total counts it once.
- The **Location** filter works with every colour scheme. The timeline button separates dated actions from reported status, listings and research reviews.
- Select any of the 18 infrastructure types at the top of **Map filters**. Choose another icon to switch, or select the same one again to show all types. Counts reflect the other filters in effect. The **All infrastructure types** menu also appears above the timeline on a phone. The × beside the selected type removes just that filter.
- **Colour by** changes how the results are drawn. **Coverage** selects the project list, including the optional layer of wider EU support.
- **Clear filters & reset map** in the lower-right corner of the map returns to the Global Gateway world view, clears selections and restores the 2021–2026 timeline. On small screens the same button reads **Reset map**.
- **Country profiles** compares projects and works. Select a bar to see its records. **Analysis** follows your map selection and lets you count distinct projects per participant. **Data** exports the current selection as CSV.
- Under **Map layers**, regional borders show simplified Natural Earth first-order administrative boundaries when zoomed in. Base transport networks are references.
- The top-right **Contact** button opens a draft addressed to [Hugh Lamarque](mailto:hugh.lamarque@gmail.com?subject=EU%20Global%20Gateway%20Atlas). A project name or a shared map link helps identify the record.

## Changes on 27 December 2026

The previous default layer contained 321 projects and 2,292 works with 1,920 mapped. [Previous edition](https://github.com/Lamarque-Mapping/EU-Global-Gateway/tree/f32b483961f42359adfcb4a1c9edbe54224c81b5)

24. Switch between works and distinct parent projects. Each map group and infrastructure type counts a project once.
25. Carry a selection between map, project profiles, country comparisons and data. Reset restores the worldwide Global Gateway view.
26. Filter independently by site, area, route or unresolved location. Short dashes mark schematic connections.
27. Separate dated actions, status reports, listings and research reviews. Only recorded milestones are dated actions.
28. Added location references to 158 previously unplaced works, giving 13 projects their first mapped work.
29. Added 8 projects beyond the 2026 Council list. Replaced 31 aggregate works with named components and expanded the Trans-Caspian record. 136 additions and 31 removals give a net increase of 105 works.
30. Separated programme evidence from work-specific finance and indexed 296 reported financial statements across both layers. Financing remains unconfirmed for 130 Global Gateway works.
31. 2,177 of 2,397 Global Gateway works have location references. 53 projects have no mapped work and 40 have partial coverage. 220 works remain unplaced. The separate layer retains nine other EU-backed works.

The [Gambia energy programme](https://lamarque-mapping.github.io/EU-Global-Gateway/#profile=126) has 915 installation IDs, 835 with a location reference. [WiFi4WB](https://lamarque-mapping.github.io/EU-Global-Gateway/#profile=160) has 424 public locations, 423 with a map reference. These programmes account for 1,258 of the 2,177 mapped Global Gateway works. Several installations can share coordinates. Use Projects for comparisons that give each programme equal weight.

See **Sources & method** for the downloadable change log, screening register and financial statements.

## Reading the evidence

This is a research snapshot, with uneven coverage. Inclusion in the default layer requires official Global Gateway evidence and an identifiable physical asset or upgrade. Listing does not establish a funding amount or the start of construction. Individual works may predate programme designation. The timeline separates milestones, status reports, listings and research reviews in the record details. Missing dates and amounts indicate gaps in the evidence.

Locations range from site references to municipal seats and schematic route endpoints. Consult the location basis before using the coordinates. Project-wide finance may cover several assets. Avoid adding overlapping project costs, loans, grants, guarantees and contract figures. Participant bars count investments and can overlap.

## Running the site

Serve the dist folder with a static HTTP server. For local review, run `python3 -m http.server 8000 --directory dist` and open [localhost](http://localhost:8000/). The site loads its own scripts, data, font and map layers. External links are for source verification.

## Sources and credits

The source register covers the [Council annex](https://data.consilium.europa.eu/doc/document/ST-16415-2025-INIT/en/pdf), the [Commission directory](https://international-partnerships.ec.europa.eu/policies/global-gateway/global-gateway-projects_en), earlier lists and project, delegation and lender records. Source material remains subject to each provider’s terms.

[Underlying world data](https://www.naturalearthdata.com/) from Natural Earth are public domain. The base networks are simplified reference features. Location data include [GeoNames](https://www.geonames.org/) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), adapted for this map. Additional references include [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright) via Mapcarta and the Juru Western Chui survey (CC BY 4.0). The map expresses no position on boundaries. Leaflet and the renamed Source Sans font are distributed with their original licence notices in dist/vendor.
