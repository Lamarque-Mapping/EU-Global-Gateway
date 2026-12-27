# EU Global Gateway infrastructure atlas

[Open the atlas](https://lamarque-mapping.github.io/EU-Global-Gateway/) · [Explore projects outside the 2026 list](https://lamarque-mapping.github.io/EU-Global-Gateway/#scope=Additional+project) · [Sources and method](https://lamarque-mapping.github.io/EU-Global-Gateway/#methods)

Independent research map by Hugh Lamarque. The 27 December 2026 edition covers physical infrastructure identified in official Global Gateway sources. It builds on the interface of [African Trade Corridors](https://lamarque-mapping.github.io/Transport-Corridors/) and has its own data and release history.

| Scope | Projects | Located projects | Works | Located works |
| --- | ---: | ---: | ---: | ---: |
| Council 2026 list | 189 | 149 | 1,971 | 1,652 |
| Other documented Global Gateway projects | 132 | 105 | 321 | 268 |
| **Global Gateway (default)** | **321** | **254** | **2,292** | **1,920** |
| Other EU support | 5 | 4 | 9 | 6 |
| Both layers | 326 | 258 | 2,301 | 1,926 |

The original screen covered all 256 entries in the Council’s consolidated 2026 annex. The 67 exclusions remain accessible in **Sources & method**. The Commission also uses “flagship” in some country profiles, so **Beyond 2026 list** refers specifically to the Council annex.

[Other EU support](https://lamarque-mapping.github.io/EU-Global-Gateway/#scope=EU+support+%C2%B7+GG+unconfirmed) retains associated investments with documented EU finance or backing whose Global Gateway status is uncertain. This is a small comparison layer. Use [Both layers](https://lamarque-mapping.github.io/EU-Global-Gateway/#scope=Both) to see them outlined in amber alongside Global Gateway projects.

## Using the map

- Select any of the 18 infrastructure types at the top of **Map filters**. Choose another icon to switch, or select the same one again to show all types. Counts reflect the other filters in effect. The **All infrastructure types** menu also appears above the timeline on a phone. The × beside the selected type removes just that filter.
- **Colour by** changes how the results are drawn. **Coverage** selects the project list, including the optional layer of wider EU support.
- **Clear filters & reset map** in the lower-right corner of the map returns to the Global Gateway world view, clears selections and restores the 2021–2026 timeline. On small screens the same button reads **Reset map**.
- **Country profiles** compares projects and works. Select a bar to see its records. **Analysis** follows your map selection and lets you count distinct projects per participant. **Data** exports the current selection as CSV.
- Under **Map layers**, regional borders show simplified Natural Earth first-order administrative boundaries when zoomed in. Base transport networks are references.
- The top-right **Contact** button opens a draft addressed to [Hugh Lamarque](mailto:hugh.lamarque@gmail.com?subject=EU%20Global%20Gateway%20Atlas). A project name or a shared map link helps identify the record.

## Why the totals changed

The earlier edition had 363 mapped works. This edition replaces many aggregate entries with operator records and documented components. [The Gambia energy programme](https://lamarque-mapping.github.io/EU-Global-Gateway/#profile=126) includes 915 school and clinic installation IDs, of which 786 have a map reference. [WiFi4WB](https://lamarque-mapping.github.io/EU-Global-Gateway/#profile=160) includes 424 public locations, of which 399 have a map reference. Together they account for 1,185 of 1,920 mapped records. Some share coordinates. A site count does not measure capital spending. The most useful unit for comparison across programmes is often the project.

## Reading the evidence

This is a research snapshot, with uneven coverage. Inclusion in the default layer requires official Global Gateway evidence and an identifiable physical asset or upgrade. Listing does not establish a funding amount or the start of construction. Individual works may predate programme designation. The timeline separates reported milestones, listings and review observations in the record details. Missing dates and amounts indicate gaps in the evidence.

Locations range from site references to municipal seats and schematic route endpoints. Consult the location basis before using the coordinates. Project-wide finance may cover several assets. Avoid adding overlapping project costs, loans, grants, guarantees and contract figures. Participant bars count investments and can overlap.

## Running the site

Serve the dist folder with a static HTTP server. For local review, run `python3 -m http.server 8000 --directory dist` and open [localhost](http://localhost:8000/). The site loads its own scripts, data, font and map layers. External links are for source verification.

## Sources and credits

The source register covers the [Council annex](https://data.consilium.europa.eu/doc/document/ST-16415-2025-INIT/en/pdf), the [Commission directory](https://international-partnerships.ec.europa.eu/policies/global-gateway/global-gateway-projects_en), earlier lists and project, delegation and lender records. Source material remains subject to each provider’s terms.

[Underlying world data](https://www.naturalearthdata.com/) from Natural Earth are public domain. The base networks are simplified reference features. Location data include [GeoNames](https://www.geonames.org/) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), adapted for this map. The map expresses no position on boundaries. Leaflet and the renamed Source Sans font are distributed with their original licence notices in dist/vendor.
