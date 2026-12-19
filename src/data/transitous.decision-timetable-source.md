# transitous.decision-timetable-source
Which source provides real train connections for the prototype.

Status: accepted

Scope: connection data in [`transitous.ts`](transitous.ts) and [`offers.ts`](../engine/offers.ts). Decided by the user on 2026-12-10: the project is private, only open data may be used.

## Question

Which source replaces the simulated connections, without an API key or server, within the terms of use?

## Decision

Transitous (community MOTIS 2 instance on open GTFS data such as DELFI) for stops and journeys, called directly from the browser (CORS allowed). Open data has no fares; prices were first estimated, then removed (2026-12-12) because they differed too much from bahn.de. The real fare is shown on bahn.de via the booking link.

## Alternatives considered

- transport.rest (`v6.db.transport.rest`): Observation: discontinued on 18 May 2026 according to freepublicapis.com and the db-rest repository.
- db-vendo-client (bahn.de "vendo" endpoints): DB-like results with fares, but unofficial interfaces bound to bahn.de terms and only usable from a server. Rejected: not open data.
- DB API Marketplace: official, but needs credentials and offers no freely available A-to-B journey planning with fares. Rejected for a private open-data prototype.
- Keep simulated data: no real timetable, rejected by the user's request.
- Read fares from bahn.de to show real prices. Observation: the site is not reachable from the browser (CORS), is an unofficial interface and blocks automated access (`errorCode=751`). Rejected; the booking link hands over instead.
- OpenTripPlanner (own server with DELFI and OpenStreetMap data). Hypothesis (from general knowledge, not tried here): equally capable as MOTIS, with no request limit, but it needs a server of several GB memory and a new client in `transitous.ts`; it adds no data that Transitous does not already offer. Not pursued. If the request limit becomes a problem, a self-hosted MOTIS server is the smaller step because the response format stays the same.

## Consequences

- Observation (2026-12-12): `requireBikeTransport` often returned no connections because open data rarely flags bike carriage; the bike option was removed for now.

- Booking is handed over by a plain link to bahn.de ([booking](../engine/booking.ts)); this uses no bahn.de interface and does not change the data source.

- Must stay open source, non-commercial and below about 720 routing requests per day; attribution is shown in the UI. A commercial or DB-internal use would require revisiting this decision.
- Answers arrive asynchronously: replies show a loading state, and a failed request offers a retry instead of falling back to invented connections.
- Unknown: availability and rate limits under heavier use; Transitous is provided on a best-effort basis.
