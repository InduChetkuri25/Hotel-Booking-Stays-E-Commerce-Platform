# India hotel directory

The directory includes 1,000 public records across 28 states and 8 union territories. It is a travel research tool. Names, open status and coordinates may be outdated or wrong. A directory record has no StayNest inventory, price, rating or checkout. Contact the hotel to confirm the location and current terms.

## Data and attribution

- 784 records come from [GeoNames](https://www.geonames.org/), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The October 2026 India snapshot includes older records. Each entry links to its original identifier. StayNest filters hotel features, removes ambiguous records and repeated names or locations, groups by state and adds a nearby town or district. Some metro labels use familiar city names. Geographic balance takes priority over ranking. Property coordinates are approximate.
- Nine names and localities come from the October 2016 [Wikivoyage listings export](https://github.com/wikivoyage/wikivoyage.github.io/blob/ca7beff6d520938861a4a2c1373c6cb62ba00ea2/wikivoyage-listings-en.csv). Credit goes to the contributors to [Itanagar](https://en.wikivoyage.org/wiki/Itanagar), [Leh](https://en.wikivoyage.org/wiki/Leh), [Lakshadweep](https://en.wikivoyage.org/wiki/Lakshadweep) and [Daman](https://en.wikivoyage.org/wiki/Daman_(India)). These extracts and adaptations are shared under [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/).
- Another 200 records in [the curated supplement](scripts/india-wikivoyage.json) adapt names, places and selected facts in the same October 2016 export. Each record links to the corresponding Wikivoyage article and its contributors. Those adaptations are shared under [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/). We reviewed the listing descriptions and categorised reported facilities, views and meals. A view may be from shared areas or specific room types. A meal may require advance booking. Wi-Fi may be restricted to common areas. These 2016 reports are historical, with no guarantee of current status. Missing fields are unknown. No user score was imported. The directory and simulator have different identifiers.
- Seven entries use factual names, towns and hotel website references in Manipur, Mizoram and Nagaland. [Public reference lists](https://github.com/tanejaashish5-collab/india-travel-planner/tree/main/data/research/stays-audit) helped locate these links. Hotel websites and operating status have not been independently verified. Website descriptions, rates and photographs are excluded.
- Meet halfway uses the haversine formula and sorts by the larger of the two approximate straight-line distances. The 216 entries without property coordinates are excluded from this mode. Planning links store the selected cities, search and filters in the URL. They include no account or booking information.
- The opt-in photo lookup sends the current page's hotel article names to Wikipedia, then matching filenames to Wikimedia Commons. It checks article coordinates, requests free page images and requires a supported license, artist and file URL. Captions link to the original and license. A matching article can contain a related image. No photo is guaranteed. The browser contacts Wikimedia only on request. Each external site handles its own traffic.

## Gallery artwork and reviews

Hotel cards use original AI illustrations from four collections. They are included offline and labelled on the displayed image. Each Android and laptop detail page carries an ordered selection of three images. The 36 shared illustrations are representative artwork. Do not cite them as primary sources for particular properties. Review and photo attachments made in the Android and laptop apps are private to that device. Google Maps is linked separately by property and locality. Google reviews are neither copied nor aggregated.

## Reproduce the snapshot

From this repository with Python 3.10 or later, run the following commands. The original data file stays outside version control.

```sh
mkdir -p data
curl --fail --location https://raw.githubusercontent.com/MSuhail2007/axiom/63c91f3154934149b54c5844f2aef621afeaee20/data/IN/IN.txt --output data/IN.txt
python3 scripts/import-india.py data/IN.txt
node --test tests/directory.test.js
```

Review new source files and licensing, update the checksum and snapshot date, review aliases and coordinates, and run tests before publishing a newer directory. No vendor inventory is imported.
