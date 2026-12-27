# EU Global Gateway infrastructure atlas

[Open the atlas](https://lamarque-mapping.github.io/EU-Global-Gateway/) · [Explore projects outside the 2026 list](https://lamarque-mapping.github.io/EU-Global-Gateway/#scope=Additional+project) · [Sources and method](https://lamarque-mapping.github.io/EU-Global-Gateway/#methods)

Independent research map by Hugh Lamarque. The 27 December 2026 edition covers physical infrastructure identified in official Global Gateway sources. It builds on the interface of [African Trade Corridors](https://lamarque-mapping.github.io/Transport-Corridors/) and has its own data and release history.

| Scope | Projects | Located projects | Works | Located works |
| --- | ---: | ---: | ---: | ---: |
| Council 2026 list | 189 | 161 | 2,054 | 1,906 |
| Other documented Global Gateway projects | 148 | 130 | 417 | 374 |
| **Global Gateway (default)** | **337** | **291** | **2,471** | **2,280** |
| Other EU support | 5 | 4 | 9 | 6 |
| Both layers | 342 | 295 | 2,480 | 2,286 |

The original screen covered all 256 entries in the Council’s consolidated 2026 annex. The 67 exclusions remain accessible in **Sources & method**. The Commission also uses “flagship” in some country profiles, so **Beyond 2026 list** refers specifically to the Council annex.

[Other EU support](https://lamarque-mapping.github.io/EU-Global-Gateway/#scope=EU+support+%C2%B7+GG+unconfirmed) retains associated investments with documented EU finance or backing whose Global Gateway status is uncertain. This is a small comparison layer. Use [Both layers](https://lamarque-mapping.github.io/EU-Global-Gateway/#scope=Both) to see them outlined in amber alongside Global Gateway projects.

## Using the map

- **Works** counts separate records. **Projects** counts distinct parent projects within each type or map group. One project can appear in multiple groups. The overall total counts it once.
- The **Location** filter works with every colour scheme. The timeline button separates dated actions from reported status, listings and research reviews.
- Select any of the 18 infrastructure types at the top of **Map filters**. Choose another icon to switch, or select the same one again to show all types. Counts reflect the other filters in effect. The **All infrastructure types** menu also appears above the timeline on a phone. The × beside the selected type removes just that filter.
- **Colour by** changes how the results are drawn. **Coverage** selects the project list, including the optional layer of wider EU support.
- **Clear filters & reset map** in the lower-right corner of the map returns to the Global Gateway world view, clears selections and restores the 2021–2026 timeline. On small screens the same button reads **Reset map**.
- **Country profiles** lets you [compare up to three countries](https://lamarque-mapping.github.io/EU-Global-Gateway/#compare=Angola%7CDR+Congo%7CZambia&filtered=0). Select a figure to see its records. Combined figures count each cross-border work once. **Analysis** follows your map selection and lets you count distinct projects per participant. **Data** exports the current selection as a Works CSV, a Projects CSV or a GeoJSON of mapped works. Search within the results to narrow the export.
- **Delivery** distinguishes a dated opening or completion from a work known to be complete by a year. A report, grant closure or flagship listing does not establish a delivery date.
- Under **Map layers**, regional borders show simplified Natural Earth first-order administrative boundaries when zoomed in. Base transport networks are references.
- The top-right **Contact** button opens a draft addressed to [Hugh Lamarque](mailto:hugh.lamarque@gmail.com?subject=EU%20Global%20Gateway%20Atlas). A project name or a shared map link helps identify the record.

## Changes on 27 December 2026

The [stage 31 edition](https://github.com/Lamarque-Mapping/EU-Global-Gateway/tree/3a72937b5abc506b3417f967e65e6241dff5a898) contained 329 Global Gateway projects and 2,397 works, of which 2,177 had a map reference.

32. Apply year and evidence filters to CSV histories. Export individual works or distinct projects and rank country charts by the selected unit.
33. Separate dated openings and completions from reported status. Show whether all, some or none of the recorded works are reported complete. Add verified dates and distinguish grant closure from delivery.
34. Compare up to three countries or territories. Inspect the records behind each figure and share the comparison with distinct combined totals.
35. Added 41 references for previously unplaced works, giving 7 projects their first map reference. Country profiles list unresolved works and Projects separates complete, partial and missing map coverage.
36. Revised 24 location records. Shared points list their works. The map identifies design locations, area references and schematic routes.
37. Added 8 projects beyond the 2026 Council list. Replaced 7 aggregates with documented components. The 81 new or replacement works give a net increase of 74.
38. Reviewed financing and contract evidence. References to the same instrument share an identifier in the new register. 108 Global Gateway works still lack confirmed financing. The contractor rankings now show coverage.
39. Added filtered GeoJSON, replacement IDs and decisions on 14 project candidates. 2,280 of 2,471 Global Gateway works have map references across 291 of 337 projects. 191 works remain unplaced. The separate layer has nine other EU-backed works.

Under **Sources & method**, open the release notes to download the change log, decisions on project candidates and the table linking old works to their replacements. Each old link opens the first component of a subdivided record.

The [Gambian energy programme](https://lamarque-mapping.github.io/EU-Global-Gateway/#profile=126) has 915 installation IDs with 851 location references. [WiFi4WB](https://lamarque-mapping.github.io/EU-Global-Gateway/#profile=160) has 424 works with 423 location references. Together these two programmes account for 1,274 of the 2,280 mapped works. Use Projects to compare portfolios where levels of detail differ.

## Reading the evidence

This is a research snapshot, with uneven coverage. Inclusion in the default layer requires official Global Gateway evidence and an identifiable physical asset or upgrade. Listing does not establish a funding amount or the start of construction. Individual works may predate programme designation. The timeline separates milestones, status reports, listings and research reviews in the record details. Missing dates and amounts indicate gaps in the evidence.

Locations range from site references to municipal seats and schematic route endpoints. Consult the location basis before using the coordinates. Project-wide finance may cover several assets. Avoid adding overlapping project costs, loans, grants, guarantees and contract figures. Participant bars count investments and can overlap.

## Running the site

Serve the dist folder with a static HTTP server. For local review, run `python3 -m http.server 8000 --directory dist` and open [localhost](http://localhost:8000/). The site loads its own scripts, data, font and map layers. External links are for source verification.

## Sources and credits

The source register covers the [Council annex](https://data.consilium.europa.eu/doc/document/ST-16415-2025-INIT/en/pdf), the [Commission directory](https://international-partnerships.ec.europa.eu/policies/global-gateway/global-gateway-projects_en), earlier lists and project, delegation and lender records. Source material remains subject to each provider’s terms.

The Line 2 design locations are adapted from Empresa Metro de Bogotá’s [station polygons](https://datosabiertos.bogota.gov.co/dataset/estaciones-segunda-linea-metro-bogota) and [alignment](https://datosabiertos.bogota.gov.co/dataset/trazado-segunda-linea-metro-bogota), published by Datos Abiertos Bogotá under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

[Underlying world data](https://www.naturalearthdata.com/) from Natural Earth are public domain. The base networks are simplified reference features. Location data include [GeoNames](https://www.geonames.org/) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), adapted for this map. Additional references include [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright) via Mapcarta and the Juru Western Chui survey (CC BY 4.0). The map expresses no position on boundaries. Leaflet and the renamed Source Sans font are distributed with their original licence notices in dist/vendor.
