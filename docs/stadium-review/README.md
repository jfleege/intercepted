# Stadium artwork review

The 32 current home teams share 30 grounds. The hero loads 29 new home bowls and the original full-field Superdome image. Eight scheduled international grounds and two historical layouts bring the site catalog to 39 generated WebPs plus the original benchmark. The separate Superdome study reconstructs the field, suite decks, roof lights and atriums. The repository contains only a raster of the original.

[First four stadiums](first-four.webp) · [Ship, oval screen, warehouse and historic stands](special-venues.webp) · [Home catalog 1](home-1.webp) · [Home catalog 2](home-2.webp) · [International grounds](international.webp) · [Superdome study](superdome-study.webp)

[Production desktop previews](hero-desktop.webp) · [Reduced-motion mobile previews](hero-mobile.webp)

## Reproduce the scenes

Run from the repository root with Blender 4.3.2 on PATH and Python 3 with Pillow installed. Each venue writes its own Blender scene, lossless PNG and log to the output directory. The encoder replaces its site asset only after a successful render and encode. The benchmark study stays in the output directory. Omit venue slugs to build the complete catalog.

```sh
python3 scripts/build_stadium_art.py /tmp/intercepted-stadiums metlife allegiant paycor --threads 4
blender -b --python-exit-code 1 -P scripts/render_stadium_bowls.py -- /tmp/proofs sofi raymond-james --proof
python3 scripts/build_stadium_art.py /tmp/intercepted-stadiums
blender -b --python-exit-code 1 -P scripts/stadium_sightlines.py -- /tmp/intercepted-stadiums frontend/src/stadiumBoardSightlines.json
blender -b --python-exit-code 1 -P scripts/audit_stadium_scenes.py -- /tmp/intercepted-stadiums
```

Each [scene manifest entry](../../scripts/stadium-scenes.json) supplies reference material, three deck sections sampled at eight stations, and illustrative tread and rise. Each ground also has a named architecture builder. These build the landmark mesh independently of the seat mesh. Seats, concrete, glazing, structural steel and sign supports use common materials and construction utilities. The camera-side structure is cut away and upper elevations are compressed for the web composition. Row counts, materials, orientation, unmeasured dimensions and lights are interpretations.

The original 25-degree projection and 180-unit horizontal overscan determine the field corners in every scene. The frontend still paints team markings, players, routes and posts over the decoded image. Modeled cabinet surfaces and play-synced text share [one world-space mount catalog](../../frontend/src/stadiumBoardMounts.json). SVG cabinets are used only in vector fallbacks. The original Superdome image is kept intact and does not receive a synthetic scoreboard overlay. Listed measurements describe source displays; model units are scaled to keep the field visible. Curved displays use a text region on their modeled LED face.

For browser verification, start the production frontend with `npm run build` and `npm run preview` in `frontend`, then run the following from the repository root with Python Playwright and Chromium installed. The fixtures change only the browser's local prediction response.

```sh
python3 scripts/preview_stadium_art.py http://localhost:4173/intercepted/ /tmp/stadium-previews
```

## Scoreboard and roof follow-up

- Allegiant uses the [installation vendor's layout](https://insights.samsung.com/2024/02/09/allegiant-stadium-takes-fan-experiences-to-the-next-level-with-samsung-display-technology/): a matching 122 × 49 ft pair on either side of the north lanai and torch, a single 255 × 49 ft board in the south end, and far-side fascia at the 200 and 300 levels. The second north board is modeled but off-camera. The position in the cutaway is illustrative, not a survey.
- Paycor uses the [county facility assessment's two matching 130 × 36 ft end boards](https://cms2.revize.com/revize/hamiltoncountyoh/Documents/Government/Departments/Stadia%20and%20Parking/Paycor%20Stadium/2022-04-25%20Gensler%20Facility%20Assessment%20Report.pdf#page=121), not the replacement announced for 2027. U.S. Bank follows [Daktronics' distinct east and west main boards and wing displays](https://investor.daktronics.com/news-releases/news-release-details/photo-release-msfa-and-vikings-preparing-sail-daktronics-led).
- Trim the roof together with visible braces where the skin fills too much of the hero view. Keep the structural rim and the actual suspended screens, including SoFi's Infinity Screen. In the Atlanta hero only, omit the Halo because it hides much of the far bowl. The full-Halo version is preserved in the prior Blender review. U.S. Bank omits the narrow roof strip from the hero while retaining the west glazing and all end-zone displays. The turf, camera, and play paths are unchanged.
- The [sightline export](../../scripts/stadium_sightlines.py) samples the rendered geometry from the hero camera. Each SVG label stays inside the exact projected polygon of a visible screen area and uses the same fades as the baked artwork. If the interior is obscured, use a smaller verified area or omit the label. This checks alignment throughout the catalog, not real-world mounting measurements for every venue.

## Coverage

Shared sites select branding from the home team. Neutral-site art carries no home logo. The international renders are scoped to 2026. Jacksonville and Nashville use their current home images only for 2026. Separately modeled historical Buffalo and Jacksonville layouts cover the documented post-2014 scoreboard era through 2025. Earlier seasons, unknown venues, and later unmodeled Jacksonville or Nashville layouts use the existing fallback.

| Ground | Team or schedule | Architecture visible in the cutaway | WebP bytes | References |
|---|---|---|---:|---|
| State Farm Stadium | ARI | Twin roof tracks and arched retractable roof panel sections | 141,732 | [Venue](https://www.statefarmstadium.com/state-farm-stadium-media-page) · [Display](https://www.daktronics.com/news/arizona-cardinals-unveiled-new-daktronics-displays-at-state-farm-stadium-ahead-of-2022-football-season) |
| Mercedes-Benz Stadium | ATL | Faceted pinwheel roof edges, halo display and window to the city | 135,986 | [Venue](https://www.daktronics.com/en-us/markets/sports/major-league-sports-installation/mercedes-benz-stadium) |
| M&T Bank Stadium | BAL | Corner suite pavilions inset into a continuous upper horseshoe | 119,392 | [Venue](https://www.mandtbankstadium.com/about-mt-bank-stadium) · [Display](https://www.baltimoreravens.com/news/ravens-announce-m-t-bank-stadium-enhancements-18520304) |
| Highmark Stadium | BUF | Deep canopy wrapping stacked, steep seating and a slatted wind screen | 130,390 | [Venue](https://www.buffalobills.com/news/new-highmark-stadium-renders-showcase-new-details-of-lower-bowl-and-concourse-area) |
| Bank of America Stadium | CAR | Continuous blue upper saucer with paired end displays and corner entrance portals | 138,348 | [Venue](https://www.panthers.com/stadium_old/facts) |
| Soldier Field | CHI | Historic colonnade with entablature behind offset modern stands | 99,150 | [Venue](https://www.soldierfield.com/private-events/event-spaces) · [Display](https://www.chicagobears.com/game-day/az-guide) |
| Paycor Stadium | CIN | Two cantilevered sideline wings above split stands and open river corners | 100,080 | [Venue](https://www.bengals.com/news/2026-paycor-stadium-renovations-first-look) |
| Huntington Bank Field | CLE | Dawg Pound end terrace with straight risers and sideline club levels | 123,408 | [Venue](https://www.clevelandbrowns.com/news/cleveland-browns-to-celebrate-the-40th-anniversary-of-the-dawg-pound-with-dawg-pound-xl) |
| AT&T Stadium | DAL | Paired long-span arches, giant center-hung cabinet and glass ends | 145,154 | [Venue](https://attstadium.com/stadium-info/) · [Display](https://www.dallascowboys.com/news/dallas-opera-returning-for-free-simulcast-at-at-t-stadium-346376) |
| Empower Field at Mile High | DEN | Undulating upper rim and elevated south stand scoreboard | 130,886 | [Venue](https://www.mfsd.com/broncos-announce-more-than-100-million-in-upgrades-to-empower-field-at-mile-high) · [Display](https://www.mfsd.com/broncos-announce-more-than-100-million-in-upgrades-to-empower-field-at-mile-high) |
| Ford Field | DET | Hudson warehouse sideline wall with stratified brick and suite glazing | 123,134 | [Venue](https://www.fordfield.com/stadium-info/about-ford-field) · [Display](https://www.daktronics.com/en-us/photos?media=WP-20977&project=136046) |
| Lambeau Field | GB | Bleacher saucer with tall south end addition and enclosed club facade | 99,372 | [Venue](https://www.packers.com/lambeau-field/seating-chart) · [Display](https://investor.daktronics.com/news-releases/news-release-details/green-bay-packers-select-daktronics-deliver-high-resolution) |
| NRG Stadium | HOU | Linear roof transport rails and exposed triangulated supertrusses | 129,118 | [Venue](https://www.nrgpark.com/nrg-stadium/) · [Display](https://www.houstontexans.com/news/texans-unveil-new-video-boards-10818609) |
| Lucas Oil Stadium | IND | Operable end window in a peaked brick fieldhouse, diagonal corner boards | 136,150 | [Venue](https://www.lucasoilstadium.com/wp-content/uploads/2026/01/ICCLOS_FacilityGuide_01_2026.pdf) · [Display](https://www.lucasoilstadium.com/attending-an-event/a-z-guide/) |
| EverBank Stadium | JAX | 2026 construction cutaway with closed upper areas and exposed framing | 87,142 | [Venue](https://www.jaguars.com/news/jaguars-provide-2026-stadium-and-ticketing-updates) · [Display](https://www.jaguars.com/news/jaguars-introduce-new-technologies-fan-friendly-offerings-at-everbank-f-13403872) |
| GEHA Field at Arrowhead Stadium | KC | Swept bowl with tapered sideline crescents and oval end panels | 142,076 | [Venue](https://www.chiefs.com/stadium/) · [Display](https://www.daktronics.com/news/daktronics-upgrades-arrowhead-stadium-for-kansas-city-chiefs) |
| SoFi Stadium | LA/LAC | Double-sided suspended Infinity Screen, high perforated canopy edge and end plazas | 136,656 | [Venue](https://news.samsung.com/us/game-on-how-infinity-screen-samsung-will-bring-sundays-big-game-life/) |
| Allegiant Stadium | LV | Cable-net ETFE roof cutaway, lanai glazing and fluted memorial torch | 118,712 | [Venue](https://www.allegiantstadium.com/news/detail/construction-of-allegiant-stadium-achieves-certificate-of-occupancy-1) · [Display](https://insights.samsung.com/2024/02/09/allegiant-stadium-takes-fan-experiences-to-the-next-level-with-samsung-display-technology/) |
| Hard Rock Stadium | MIA | Rectangular shade canopy suspended from four spires and corner boards | 144,488 | [Venue](https://www.daktronics.com/news/Footballs-Biggest-Game-Features-Daktronics-Products-at-Hard-Rock-Stadium) · [Display](https://www.daktronics.com/news/Footballs-Biggest-Game-Features-Daktronics-Products-at-Hard-Rock-Stadium) |
| U.S. Bank Stadium | MIN | Asymmetric ridge truss, tilted clear roof and pivoting glazed doors | 113,428 | [Venue](https://www.usbankstadium.com/assets/doc/USBS-Media-Guide-for-NCAA-Final-Four-f4b6f9f4c6.pdf) · [Display](https://www.vikings.com/news/new-vikings-stadium-news-notes-march-28-2015-15084709) |
| Gillette Stadium | NE | Lighthouse observation platform and curved north end plaza | 123,528 | [Venue](https://www.gillettestadium.com/overview/) |
| MetLife Stadium | NYG/NYJ | Four corner screen galleries, stacked suite bands and a continuous louvered rim | 140,732 | [Venue](https://www.anc.com/news-articles/anc-moves-the-chains-on-nfl-stadium-innovation) · [Display](https://www.commercialintegrator.com/news/daktronics_embraces_global_stage_during_super_bowl/33244/) |
| Lincoln Financial Field | PHI | Separated sideline roof wings and open headhouse corners | 119,520 | [Venue](https://www.lincolnfinancialfield.com/seating-bowl-diagram/) · [Display](https://www.philadelphiaeagles.com/news/eagles-and-panasonic-announce-expansive-partnership-12538243) |
| Acrisure Stadium | PIT | River end opening and yellow horseshoe stands with steel-framed scoreboard | 149,344 | [Venue](https://acrisurestadium.com/stadium/seating-charts/) · [Display](https://www.post-gazette.com/business/development/2023/08/20/pittsburgh-steelers-acrisure-stadium-scoreboard/stories/202308200163/) |
| Lumen Field | SEA | Hawks Nest bleacher wedge and twin arch-supported roof shells | 123,102 | [Venue](https://www.lumenfield.com/venue-info/stadium-history-facts) · [Display](https://www.seahawks.com/news/lumen-field-celebrates-20-years-with-new-stadium-enhancements) |
| Levi’s Stadium | SF | Long west suite tower and planted roof opposite a broad raked grandstand | 101,612 | [Venue](https://levisstadium.com/sustainability/) · [Display](https://levisstadium.com/2025/09/whats-new-at-levis-stadium/) |
| Raymond James Stadium | TB | Buccaneer Cove ship and waterfront village behind the end-zone terraces | 108,756 | [Venue](https://www.buccaneers.com/stadium/gameday/fan-activities) · [Display](https://www.daktronics.com/en-us/photos?project=122036) |
| Nissan Stadium | TEN | 2026 open-air ground, two detached upper sideline stands with low end zones | 105,204 | [Venue](https://www.tennesseetitans.com/tickets/seating-guide) · [Display](https://www.tennesseetitans.com/news/titans-going-big-to-keep-fans-from-staying-at-home-7459049) |
| Northwest Stadium | WAS | Cut-back end-zone upper decks and contrasting club-level ring | 129,072 | [Venue](https://www.anc.com/project/washington-commanders) |
| Melbourne Cricket Ground | 2026 international | Six light towers around a cricket oval with deep southern and northern stands | 136,856 | [Venue](https://www.mcg.org.au/about/stadium-operations/light-towers) · [Display](https://www.afl.com.au/news/452950/massive-upgrade-for-mcg-scoreboards) |
| Maracanã | 2026 international | Radial cable membrane above an oval seating bowl with a continuous upper seating sweep | 145,814 | [Venue](https://www.sbp.de/en/project/stadium-maracana-estadio-jornalista-mario-filho/) · [Display](https://www.rj.gov.br/radioroquettepinto/index.php/node/16256) |
| Tottenham Hotspur Stadium | 2026 international | Single-tier south stand below branching structural trees | 115,962 | [Venue](https://www.tottenhamhotspurstadium.com/) · [Display](https://www.daktronics.com/news/Tottenham-Hotspur-Selects-Daktronics-For-New-Stadium) |
| Wembley Stadium | 2026 international | Arch and cable stays over the north stand and sliding roof edge | 145,800 | [Venue](https://help.wembleystadium.com/support/solutions/articles/7000028145-stats-and-facts) |
| Stade de France | 2026 international | Elliptical roof disc hung clear of the stands on perimeter masts | 139,036 | [Venue](https://www.stadefrance.com/en/stadium/our-history) · [Display](https://www.stadefrance.com/en/le-stade/paris-2024-olympic-and-paralympic-games-stade-de-france) |
| Bernabéu Stadium | 2026 international | Retractable roof carrier and rectangular wraparound display above steep stacked tiers | 139,572 | [Venue](https://bernabeu.realmadrid.com/en-US/corporate-events/terreno-de-juego) |
| Allianz Arena | 2026 international | Inflated membrane pillows on a rhomboidal steel grid above three slopes | 141,680 | [Venue](https://allianz-arena.com/en/arena/facts/general-information) |
| Estadio Banorte | 2026 international | Deep upper ring over suites and a rebuilt lower tier under a projecting roof | 147,984 | [Venue](https://www.estadiobanorte.com.mx/noticias/conoce-todos-las-novedades-que-ofrece-el-estadio-banorte) · [Display](https://avwire.org/nota/leyard-suministro-mas-de-2-200-m-de-pantallas-led-al-estadio-banorte) |
| Highmark Stadium (1973) | BUF 2014–25 | Low open Buffalo bowl, east tunnel with flanking clubs and west scoreboard | 95,414 | [Venue](https://www.buffalobills.com/news/upgraded-ralph-wilson-stadium-will-have-different-feel-in-2014-11437064) · [Display](https://www.buffalobills.com/news/8-ways-ralph-wilson-stadium-already-looks-different-13051015) |
| EverBank Stadium | JAX 2014–25 | North end two-level pool terrace, striped cabanas and intact upper sideline stands | 125,998 | [Venue](https://www.jaguars.com/news/clevelander-deck-dials-up-fun-13805531) · [Display](https://www.jaguars.com/news/jaguars-to-unveil-world-s-largest-video-boards-13274142) |
| Caesars Superdome | NO | Original full-field image with separate reconstruction for review | 241,452 | [Saints](https://www.neworleanssaints.com/news/caesars-superdome-renovations-update-2023-part-1-envision-the-future) |

## Initial catalog verification

Blender reopened all 40 saved scenes. The geometry audit checked distinct vertex coordinates for all 40 seating meshes and all 40 landmark meshes and checked each flat screen corner against its web mount. Curved screen text anchors were checked against their LED surfaces. Every generated site WebP decodes as 1800 × 636 RGBA. Individual files range from 87,142 to 149,344 bytes against the previous catalog peak of 149,572 bytes. The 39 WebPs total 4,929,788 bytes on disk. The hero uses its existing per-game decode cache. Chromium exercised 43 configurations across 40 venue/era combinations, including alternate tenants and reduced motion at widths of 320, 375 and 390 pixels. All 116 frontend tests and the production build passed.

### Follow-up verification

11 updated Blender/WebP pairs: Allegiant, Paycor, Mercedes-Benz, SoFi, State Farm, U.S. Bank, Hard Rock, Stade de France, Wembley, Tottenham and Maracanã. The 40-scene geometry and scoreboard sightline audit, 44 browser configurations, 117 frontend tests and production build passed. The older catalog previews above show the initial render pass.

The final open-cutaway follow-up removes the Halo and the remaining roof strip from Atlanta's web hero and the isolated roof strip from U.S. Bank. It leaves SoFi, Dallas, and the other artwork unchanged.
