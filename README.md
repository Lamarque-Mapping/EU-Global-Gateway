# EU Global Gateway infrastructure atlas

[Open the atlas](https://lamarque-mapping.github.io/EU-Global-Gateway/) · [Explore projects outside the 2026 list](https://lamarque-mapping.github.io/EU-Global-Gateway/#scope=Additional+project) · [Sources and method](https://lamarque-mapping.github.io/EU-Global-Gateway/#methods)

Independent research map by Hugh Lamarque. The 27 December 2026 edition covers physical infrastructure identified in official Global Gateway sources. It builds on the interface of [African Trade Corridors](https://lamarque-mapping.github.io/Transport-Corridors/) and has its own data and release history.

| Coverage | Records |
| --- | ---: |
| Screened initiatives | 366 |
| Included projects | 297 |
| Of which outside the Council’s 2026 list | 110 |
| Component investments | 477 |
| Investments with a geographic reference | 363 |
| Investments retained without geometry | 114 |

Use **All lists → Beyond 2026 list** to isolate the additional projects. Select **Map by → Location quality** to inspect unplaced investments. **Dataset** exports the current selection as CSV. **Sources & method** includes the screening register. Each project profile links to the evidence.

## Reading the evidence

This is a research snapshot, with uneven coverage. Inclusion requires official Global Gateway evidence and an identifiable physical asset or upgrade. Listing does not establish a funding amount or the start of construction. Individual works may predate programme designation. The timeline separates reported milestones, listings and review observations in the record details. Missing dates and amounts indicate gaps in the evidence.

Locations range from site references to municipal seats and schematic route endpoints. Consult the location basis before using the coordinates. Project-wide finance may cover several assets. Avoid adding overlapping project costs, loans, grants, guarantees and contract figures. Participant bars count investments and can overlap.

## Running the site

Serve the dist folder with a static HTTP server. For local review, run `python3 -m http.server 8000 --directory dist` and open [localhost](http://localhost:8000/). The site loads its own scripts, data, font and map layers. External links are for source verification.

## Sources and credits

The source register covers the [Council annex](https://data.consilium.europa.eu/doc/document/ST-16415-2025-INIT/en/pdf), the [Commission directory](https://international-partnerships.ec.europa.eu/policies/global-gateway/global-gateway-projects_en), earlier lists and project, delegation and lender records. Source material remains subject to each provider’s terms.

[Underlying world data](https://www.naturalearthdata.com/) from Natural Earth are public domain. The base networks are simplified reference features. Location data include [GeoNames](https://www.geonames.org/) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), adapted for this map. The map expresses no position on boundaries. Leaflet and the renamed Source Sans font are distributed with their original licence notices in dist/vendor.
