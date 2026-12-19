# stations-de
All German passenger stations from open data: `[name, lat, lon, EVA]`.

`stations-de.json` (rows `[name, lat, lon, EVA, UIC]`, UIC empty where Trainline has none: about 6 000 of 6 600 rows have one) was generated once from the [Trainline station database](https://github.com/trainline-eu/stations) (ODbL 1.0, attribution required): stations in Germany with a DB number (`db_id` starting with 80) that are marked suggestable, without DB city meta-stations (numbers 8096…, e.g. "Berlin" at the city centre), which would otherwise capture bare city names; about 6 600 entries. It is read by [`stations.ts`](stations.ts). There is no generator script in the repository; regenerate it the same way when updating.
