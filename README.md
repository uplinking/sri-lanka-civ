# Sri Lanka Civ

**Live: [civ.developing-country.org](https://civ.developing-country.org)** (also at [sri-lanka-civ.uplinking.workers.dev](https://sri-lanka-civ.uplinking.workers.dev))

Sri Lanka drawn as a turn-based strategy map: hex terrain, cities with yields, wonders, resources, ports, trade
routes and lenses. It is a visualizer, not a game, and every number on it comes from one free API: the
[developing-country.org data API](https://explore.developing-country.org/developers).

![The whole island as a strategy map: hex terrain, province borders, city banners and sea routes](docs/images/hero.jpg)

<table>
  <tr>
    <td><img src="docs/images/highlands.jpg" alt="The hill country and the east at mid zoom: forest, cropland and hill hexes, district names, city banners, national parks and heritage wonders"></td>
    <td><img src="docs/images/kandy.jpg" alt="Kandy up close: forest and hill hexes, cities with population banners, and the Kandy city panel with Census 2024 figures"></td>
  </tr>
  <tr>
    <td><img src="docs/images/lens-density.jpg" alt="The population-density lens: every hex coloured by people per km² of its nearest GN division"></td>
    <td><img src="docs/images/lens-poverty.jpg" alt="The poverty lens: districts coloured by the 2019 poverty headcount ratio"></td>
  </tr>
</table>

<table>
  <tr>
    <td><img src="docs/images/ledger-realm.jpg" alt="The Ledger: population, GDP, the World Bank growth outlook, inflation, unemployment and the rupee, each with its history"></td>
    <td><img src="docs/images/ledger-trade.jpg" alt="The Ledger's trade tab: exports, imports, top exports and who the government owes, by creditor"></td>
  </tr>
</table>

<p align="center"><img src="docs/images/phone.jpg" width="300" alt="The map on a phone: the whole island with province names and city banners"></p>

It is inspired by Andrej Karpathy’s [The United States as a strategy-game map](https://karpathy.ai/usaciv)
(usaciv). See [Credit](#credit).

## What is on the map

- **Terrain.** 2,600 land hexes of about 27 km² each. The ground is the dominant ESA WorldCover 2021 class
  (forest, cropland, grassland, shrub, built-up, wetland, mangrove, water). Hills and mountains come from SRTM
  elevation. The sea is shaded by its real depth.
- **Cities.** 77 Divisional Secretariat Divisions (DSDs) chosen by a published rule, each with a population
  banner. Click one for Census 2024 population, change since 2012, density, households, water, electricity,
  cooking fuel, toilets, age structure, and hospitals and schools mapped nearby.
- **Yields.** Each district has five yields, totalled in the top bar. Click a yield for a district
  leaderboard.
- **Wonders.** 17 national parks and 26 historic sites.
- **Resources.** Rice, waterfalls and BOI industrial zones.
- **Great works.** 36 planned and ongoing developments, such as Colombo Port City, each with its status, cost
  and stages.
- **Company headquarters.** 553 companies from the API’s company dataset, placed by their recorded HQ city
  in 71 clusters (Colombo has 314). Each cluster shows the largest companies by reported revenue, the
  sector mix and how many are listed on the CSE. There is a Commerce chip in the top bar.
- **Region names.** Province names when zoomed out and district names closer in, placed clear of the city
  banners.
- **District history.** Each district panel charts its paddy harvest every year since 1979.
- **Infrastructure.** Expressways (open and planned), the five ports with their cargo, Colombo’s trunk and
  feeder sea routes to the world, and the ferries.
- **Lenses.** Provinces, population density, population change 2012–2024, aged 60+, poverty, bank branches,
  informal work, unemployment, computer literacy, piped water, firewood cooking and elevation. Each legend
  says which level the figure exists at (hex, DSD, district or province) and cites its dataset.
- **Ledger.** What a strategy save file would hold, from 28 national tables: the realm (population, GDP,
  World Bank growth outlook, inflation, unemployment, the rupee), the treasury (revenue, spending, deficit, debt
  since 1990, tax mix), the economy (output and jobs by sector), trade and relations (exports, imports, top
  exports, who the government owes by creditor, remittances, work abroad, tourism), the stockpile (national tea,
  rubber, coconut, paddy, fish, milk, eggs, herds), power (generation by source), people (births, deaths, health,
  schools, mobile broadband, vehicles) and a chronicle of natural disasters. Every card has its history line and
  dataset.
- **Almanac.** Every dataset, with publisher, vintage, licence, what it is used for and the exact API call
  that fetched it.
- **How this was made.** The API calls, the rules and the gaps.
- Works on phones: pinch to zoom, and lenses sit in a bottom sheet.

## Dataset → game mapping

| On the map | Dataset (API id) | Publisher | Year | Rule |
|---|---|---|---|---|
| Land and sea, district and province borders | `demographics` (districts layer) | Dept. of Census & Statistics; geometries via gig-data | 2024 | A hex is land if 3 of 7 sample points fall in a district, or if a GN division’s centre falls in it |
| People on every hex, density and growth lenses | GN divisions (`demographics`; see gaps) | Dept. of Census & Statistics | 2012, 2024 | Each of 14,021 GN divisions counts in the hex holding its centre; the lenses show the GN division nearest each hex centre |
| Hex ground (forest, cropland, …) | `land-cover-grid` | ESA WorldCover | 2021 | Most common class among 7 points in the hex |
| Hills, mountains, sea depth, elevation lens | `hillshade` (SRTM terrain tiles) | NASA SRTM via AWS | 2000 | Mean of 19 samples ≥ 1,500 m is mountains; ≥ 500 m, or ≥ 350 m of relief, is hills |
| Cities, city panels, age, water and firewood lenses | `census-age-sex-dsd`, `census-households-dsd` | Dept. of Census & Statistics | 2024 | A DSD with ≥ 1,000 people/km² is a city, plus each district’s densest DSD |
| Food yield, rice resources | `paddy-production-history` | Dept. of Census & Statistics | 2025 | Maha + Yala paddy, thousand tonnes. One sheaf per 50,000 t, on the district’s cropland and then its lowest hexes |
| Production yield | `building-construction-district` | Dept. of Census & Statistics | 2024 | New buildings completed |
| Gold yield, banking lens | `bank-branches-density` | Central Bank of Sri Lanka | 2025 | Branches of all licensed banks; branches per 100,000 people |
| Science yield, literacy lens | `computer-digital-literacy` | Dept. of Census & Statistics | 2024 | Computer literacy, % of people aged 5+ |
| Culture yield | `attractions` | OpenStreetMap | 2026 | Historic sites and museums in the district |
| Wonders | `parks`, `attractions` | OpenStreetMap | 2026 | Every national park; every historic site (archaeological site, ruins, monument, fort, castle) with a Wikipedia link |
| Protected land hatch | `parks` | OpenStreetMap | 2026 | Hex centre inside a park or reserve |
| Great works | `developments` | Government and project sources, compiled by developing-country.org | 2026 | At their announced location; amber while planned or under way, green once operational |
| Company HQ clusters, Commerce chip, city panel | `lk-companies` | Annual reports and web research, compiled by developing-country.org (CC BY 4.0) | FY to Mar 2025–26 | A Sri Lankan company is placed when its `hq_city` matches a DSD or GN division name; 553 of the 648 with an HQ city are placed |
| District paddy history | `paddy-production-history` | Dept. of Census & Statistics | 1979–2025 | Maha + Yala for each year both seasons are reported |
| Waterfalls, industry | `waterfalls`, `boi-zones` | OpenStreetMap; Board of Investment | 2026 | At their mapped location |
| Ports | `port-traffic-cargo`, `sea-routes` | Dept. of Census & Statistics; searoute | 2024 | Cargo in the latest year each port reports |
| Sea routes and ferries | `sea-routes` | Eurostat searoute / OSM | 2026 | Drawn as given |
| Expressways | `expressways` | OpenStreetMap | 2026 | Open lines solid, planned dashed |
| Hospitals, schools per city | `hospitals`, `schools` | OpenStreetMap | 2026 | Counted per DSD by nearest GN centre |
| Ledger: the realm | `vital-statistics`, `gdp-by-industry`, `worldbank-economic-outlook`, `ncpi-monthly`, `labour-force`, `exchange-rates-monthly` | DCS, Central Bank, World Bank | latest each | Latest value plus its history; World Bank forecasts drawn dashed |
| Ledger: treasury | `government-fiscal-operations-annual`, `central-government-debt-annual`, `government-revenue-annual` | Central Bank | 1990–2025 | As published; provisional years marked |
| Ledger: economy | `gdp-by-industry`, `employment-by-industry` | DCS | 2024 | Value added and jobs by sector |
| Ledger: trade and relations | `merchandise-trade-category-annual`, `treasury-external-creditors`, `workers-remittances-monthly`, `foreign-employment-departures`, `tourism-activity`, `tourism-earnings-monthly` | Central Bank, Treasury, SLTDA via DCS | 2025 / 2026 Q2 | Full years only; creditor groups and totals kept apart from named creditors |
| Ledger: stockpile | `crop-area-production`, `fisheries-production-capacity`, `livestock-production` | DCS | 2025 | National totals; not placed on the map |
| Ledger: power | `energy-supply-consumption` | DCS | 2025 | Net generation by source |
| Ledger: people | `vital-statistics`, `government-health-services`, `school-resources`, `school-examination-results`, `telecom-services`, `registered-motor-vehicles-annual` | DCS, Ministry sources | 2021–2025 | Latest year each table reports |
| Chronicle | `natural-disaster-impacts` | DCS | 2022–2025 | People affected and deaths by hazard and year |
| Poverty lens | `poverty-headcount-district` | Dept. of Census & Statistics | 2019 | HIES headcount ratio |
| Informal work lens | `informal-sector-employment-district` | Dept. of Census & Statistics | 2025 | % of non-farm jobs |
| Unemployment lens | `unemployment-by-province` | Dept. of Census & Statistics | 2025 | Province, both sexes |

The same rules are written into `public/data/world.json` (`rules`) and shown in the app.

## Gaps in the API

Where the API lacks something, the map leaves it out rather than pulling it from elsewhere:

- **Tea, rubber, coconut, fisheries, livestock and minerals by district.** Those tables are national totals
  only. They appear in the Ledger’s Stockpile, but there are no plantation, fishing or gem resources on the map.
- **Output, income or GDP below national level.** Gold is bank branches, not money.
- **Airports, railways, power stations and named reservoirs or dams.** None is a dataset yet.
- **Where companies are.** `lk-companies` has a free-text `hq_city` for only 648 of its 2,536 Sri Lankan
  companies, mostly in greater Colombo. There are no coordinates and no business registrations or enterprise
  counts by district. So the map shows recorded headquarters, not a business lens or a commerce yield per
  district. A district-level enterprise count (for example from the DCS economic census) or HQ coordinates on
  `lk-companies` would close this.
- **GN divisions in `/v1`.** `/v1/datasets/demographics` serves only a `district` layer. The 14,021 GN
  divisions (Census 2024 counts, areas and centres) come from the public `gnd-index.json` file that the
  explorer itself loads. This is the one call in the build that is not `/v1`.
- **Elevation values.** The `hillshade` dataset points at the public SRTM terrain tiles, and the build reads
  those tiles directly. An elevation endpoint (a value per point or per cell) would close this.
- **Tourism by district**, and a district poverty series newer than 2019.
- **English names for some heritage sites.** OpenStreetMap carries some of them only in Sinhala. Those are
  shown as tagged.

Data notes seen while building (worth checking at source):

- Kurunegala’s Maha-season paddy is 25–39 thousand tonnes in 2023–2025 against 200–300 for its Yala season.
  The Maha figure looks low for the district.
- Galle port reports 1 thousand tonnes of cargo (2023), and Hambantota has no cargo figure after 2022.

## Live API or baked data?

**Baked.** The keyed `/v1` API answers `401 missing_api_key` on every data route; only the index, OpenAPI,
`llms.txt`, changelog and Atom feed are keyless. A web page cannot hold a key safely, and browser use of a key
is opt-in per website, so the map does not call the API from the browser.

Instead, `scripts/build-data.mjs` calls the API at build time and writes one file, `public/data/world.json`
(about 460 KB). The page loads only that file and holds no secret. It also loads fast and puts no load on the
API.

The build script reads `DC_API_KEY` from the environment or from a git-ignored `.env`:

- **With a key**, every call goes to `https://api.developing-country.org/v1`: `/datasets/{id}/rows` for
  tables, `/datasets/{id}/features` for spatial layers and `/datasets/{id}` for metadata.
- **Without a key**, it uses the platform’s keyless routes, which serve the same rows: the table export
  `/api/tables/{id}.csv` and the public files that `/v1` lists as each spatial dataset’s distributions.

The route used is recorded in `world.json`: `route`, plus `calls`, which lists every request. The app says
which route built the copy you are looking at. **The deployed copy was built through the keyed `/v1` API**
with a development key kept in the git-ignored `.env`: 49 calls to `/v1` and one to the GN index file (see
gaps). The key exists only on the build machine. It is not in the repository, in `world.json` or in the
page.

## How to run it

Needs Node 20+ and nothing else: there are no dependencies.

```bash
cp .env.example .env               # optional: paste a key from the developer portal
node scripts/build-data.mjs        # → public/data/world.json (about a minute; cached in .cache/)
python3 -m http.server 8787 -d public   # → http://localhost:8787
```

`OFFLINE=1 node scripts/build-data.mjs` rebuilds from `.cache/` without touching the network.

Deploy (Uplinking Cloudflare account):

```bash
env -u CLOUDFLARE_ACCOUNT_ID -u CLOUDFLARE_API_TOKEN bunx wrangler deploy --profile uplinking
```

It is a Worker with static assets only (`wrangler.jsonc`): no code runs on the server and no secrets are
bound. It costs nothing on the Workers free tier at announcement-scale traffic; static asset requests are not
billed as Worker invocations.

### Files

```
scripts/api.mjs         the API client: /v1 with a key, the keyless routes without; logs every call
scripts/build-data.mjs  data → hexes, cities, yields, wonders, resources, lenses; writes public/data/world.json
public/index.html       the page
public/js/main.js       camera, input and the Canvas renderer
public/js/art.js        all the map art, drawn in code
public/js/lenses.js     lens definitions and colour ramps
public/js/ui.js         panels, legend, Almanac, "How this was made"
public/js/hex.js        hex grid (adapted from usaciv, MIT)
public/js/camera.js     camera with eased zoom and fly-to (adapted from usaciv, MIT)
```

## The trailer

The launch trailer is drawn by the map itself. `index.html?trailer` turns the app into a scripted camera
(`public/js/trailer.js`), and every caption number is read from `world.json` when it is drawn. It opens silent: the
dc mark flashes alone, then "Sri Lanka's open data platform" fills the screen over a dusk sky with gulls
(their cries and the surf are synthesised by `scripts/trailer-sfx.mjs`); the music comes in on its drop with the Sri Lanka
Civ logo, followed by about 17 seconds of quick cuts, one line of text per shot and a hard cut on every kick
(`public/js/trailer-timeline.js` holds the cut list), and it closes on a card naming it a technical demo built on the
developing-country.org API. `scripts/trailer-render.mjs` drives headless Chrome over the
DevTools protocol, seeks to each frame, screenshots it, and muxes the frames with the music into a 1080p MP4 with
ffmpeg.

```bash
python3 -m http.server 8788 -d public &
node scripts/trailer-render.mjs        # → trailer/sri-lanka-civ-trailer.mp4 (git-ignored)
node scripts/trailer-render.mjs --stills 10,30   # → trailer/stills/t10.jpg, t30.jpg for checking a frame
```

The music is “Retro Game” by the_mountain, from Pixabay (Pixabay Content License). It is not in this
repository; the script reads it from `~/Downloads/the_mountain-retro-game-593063.mp3` or `--music <path>`. The trailer
files are kept out of the deployed site (`public/.assetsignore`).

## Decisions

- **Name:** Sri Lanka Civ. Repository `uplinking/sri-lanka-civ`, Worker `sri-lanka-civ`.
- **Baked data, no key in the browser** (above).
- **Hex size 3.2 km radius (≈27 km²).** That is close to the 0.05° land-cover cells, gives about 2,600 land
  hexes and stays smooth on phones.
- **Cities are DSDs.** The API has no list of towns. The DSD is the finest unit with Census 2024 tables, so a
  city carries its DSD’s name. That means names like *Nuwaragam Palatha East* (the DSD around Anuradhapura)
  rather than a familiar town name.
- **Yields are named honestly in the UI.** Food is paddy, Production is new buildings, Gold is bank branches,
  Science is computer literacy, and Culture is mapped historic sites. Each is a real figure with a game label.
- **Positions of rice sheaves are schematic.** The count per district is real; where they sit inside the
  district is not.
- **Density and growth lenses use the GN division nearest each hex centre**, so every hex has a value. People
  counts still use the GN centres that fall in each hex.
- **No ethnicity or religion lenses**, although the API has them by district. A strategy-game frame suits them
  badly.
- **Reuse of usaciv:** only the hex grid and camera, under its MIT licence. All rendering, art, UI and the data
  pipeline are new.
- **Fonts:** Fraunces and IBM Plex Sans from Google Fonts.

## Licence and terms

The code is MIT-licensed ([LICENSE](LICENSE)); [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) has the usaciv
notice. The licence covers the code, not the data.

- Most official tables come from the Department of Census and Statistics and the Central Bank of Sri Lanka.
  The API records them as *all rights reserved* or *no licence stated*. The map shows derived figures with a
  citation to each publisher and does not republish their tables.
- OpenStreetMap data © OpenStreetMap contributors (ODbL).
- Land cover © ESA WorldCover project 2021 / contains modified Copernicus Sentinel data (CC BY 4.0).
- Elevation: NASA SRTM via AWS Terrain Tiles (public domain).

## Credit

The idea, and the hex grid and camera code, come from Andrej Karpathy’s
**[The United States as a strategy-game map](https://karpathy.ai/usaciv)** (usaciv, MIT licence). Thank you.

The strategy-game look is a genre convention. Every glyph, icon and texture here is original and drawn in
code. This project is not affiliated with or endorsed by any game publisher.

Built on the [developing-country.org API](https://explore.developing-country.org/developers).
