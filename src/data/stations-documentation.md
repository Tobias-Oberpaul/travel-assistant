# stations
Station catalogue: curated large cities plus all German stations from open data, and their spellings.

`stations.ts` builds `STATIONS` from two sources:

- `CITY_SEEDS`: large cities with a main station (`hbf`), extra stations and an "Alle Bahnhöfe" city entry. Recognised anywhere in the text when capitalised.
- `stations-de.json`: about 6 600 German passenger stations from open data (name, position, EVA). Stations that are not one of the curated ones are marked `minor` and only recognised next to a direction word ("von Weilheim", "Weilheim aus"); completion still offers them. `FOREIGN` adds a few destinations abroad, `ALIASES` short names ("Prien", "Sylt").

`AMBIGUOUS_CITIES` (Essen, Halle, Hof, …) are also common nouns and need "von/nach/ab/aus/bis/über/via/richtung/in" right before them; "zum Essen" stays text. Curated stations get their real EVA and position from the open data. `STATION_SPELLINGS` maps names and aliases (about 13 000) to a station, longest first; when stations share a spelling ("Hof"), the exact name wins, then large cities, then the main station ("Hof Hbf" before "Hof (Münstertal)").

Stations outside Germany carry `country` (ISO code; missing means Germany): `CitySeed.country` for the curated cities, the fifth field of `FOREIGN` for the others. [trip](../engine/trip.ts) uses it to preselect the booking platform (ÖBB inside Austria, SBB inside Switzerland), so every Austrian or Swiss entry needs it.
Stations carry `uic` where known (UIC number, used by the SBB links; for German stations it differs from the EVA): from the fifth column of `stations-de.json`, `CitySeed.uic` for curated cities abroad and the sixth field of `FOREIGN`. Missing numbers (Bern, Linz) make the SBB link fall back to the start page.
Change implications: ids are slugs without diacritics (`munchen-hbf`) and are referenced literally by `POPULAR_IDS`. Coordinates feed [`geo.ts`](../engine/geo.ts) and the journey requests in [`transitous.ts`](transitous.ts), which route from these positions. [`recognize.ts`](../engine/recognize.ts) looks spellings up in a table (`scanStations`), not one regex; the station picker caps its list at 50.
