# booking.decision-platforms
Which booking platforms the prototype hands over to and how discount cards are modelled for them.

Status: accepted

Scope: platform choice, split button, discount model and hand-over links in [`platforms.ts`](platforms.ts), [`travellers.ts`](travellers.ts), [`booking.ts`](booking.ts) and [`assistant.ts`](assistant.ts). Platforms and the wish to record cards such as the ÖBB Vorteilscard were decided by the user on 2026-12-19 ("DB, SBB und ÖBB … dann würde ich DACH abdecken"). The automatic choice by route and the split button were suggested by the user on 2026-12-19 ("Ja, das wäre eine sinnvolle Automatik … einen Split-Button machen"); the model details were chosen by the agent.

## Question

How can a connection be handed over to bahn.de, SBB and ÖBB, and how are the discount cards of three operators recorded without asking irrelevant questions?

## Decision

- Platform is an option like transfers or class (`platform`), said in free text ("über ÖBB buchen") or in the tag select. Without it the route decides (`platformForCountries`): all stops in Austria → ÖBB, all in Switzerland → SBB, otherwise bahn.de, which also books cross-border trips. The platform changes only the links and the discount question, not the timetable.
- The "Buchen" button is a split button: the main part books on the preselected platform, the menu lists all three for that connection. A menu entry opens that platform once and does not change the preselection or the discount question.
- A traveller group holds at most one card per platform. A card counts only for bookings on its own platform. The discount question is asked per platform; "keine Ermäßigung" and the travellers dialog answer for all of them.
- Cards: BahnCard 25/50/100 (bahn.de), Halbtax and GA (SBB), Vorteilscard Classic, Jugend, Senior and Family (ÖBB).
- bahn.de keeps its prefilled link. SBB opens its search with start, destination, day and time prefilled (stations by UIC number; a station without one opens the start page). ÖBB opens its timetable (Scotty) with the same data, because the ticket shop cannot be filled by a link; the connections there lead to the shop ("Ticket und Preise").

## Alternatives considered

- One discount per group, shared by all platforms. Rejected: someone can hold a BahnCard and a Vorteilscard, and a BahnCard says nothing about the ÖBB.
- Ask the discount once for all platforms. Rejected: after switching to ÖBB the assistant would book without knowing the Vorteilscard, which breaks "nothing essential stays open" (REQ-TRIP-09).
- Open the ÖBB ticket shop start page. Replaced by the timetable link, which at least carries the search.
- Chips on the result that switch the platform for the whole result. Replaced by the split button's menu, which switches per connection.
- Remember the last menu choice as the new preselection. Not done: the preselection stays explainable (said or route); a user who wants another default says it once in the text.

## Evidence and limits

- Observation (2026-12-19, address copied by the user): the ÖBB ticket shop shows `shop.oebbtickets.at/de/ticket/timetable` without any search parameter after a search, so it keeps the search internally. ÖBB offers partners a parameterised shop link, but the [partner page](https://www.oebb.at/en/kooperationen/online-kooperationen) does not publish it.
- Observation (2026-12-19, test request): the ÖBB timetable `fahrplan.oebb.at/bin/query.exe/dn?S=…&Z=…&date=dd.mm.yyyy&time=hh:mm&timesel=depart&start=1` returns the connections of that day with a "Ticket und Preise" link each, also for German start stations ("Frankfurt (Main) Hbf" resolved to "Frankfurt(Main)Hbf").
- Observation (2026-12-19, address copied by the user): SBB search links look like `sbb.ch/de?stops=Zürich+HB_I8503000~München+Hbf_I8020347&day=2026-12-19&time=13_44&moment=dep&reduction=none`. The numbers are UIC numbers, which differ from the DB EVA for German stations (München Hbf: UIC 8020347, EVA 8000261). The UIC numbers of the catalogue come from the same Trainline data as the EVA numbers.
- Unknown: the SBB `reduction` values for Halbtax and GA, `moment` for arrival, travellers and via stops; whether the ÖBB ticket link keeps travellers or cards. Travellers and cards are therefore not passed to SBB and ÖBB. The UIC number of Bern and of Linz is missing (no supported source), so those trips open the SBB start page.
- Observation (ÖBB, [Vorteilscard FAQ](https://www.oebb.at/en/fragen-und-antworten/kundenkarten/vorteilscard/alle-vorteilscards)): the Vorteilscard gives 50 % on ÖBB standard tickets; Jugend is for people up to 25, Senior from 65; Family is valid only when travelling with at least one child, who then travels free (6 to 14 years, named on the ticket); children under 6 travel free in Austria.
- Age groups are shared and follow bahn.de's boundaries (0–5, 6–14, 15–26, 27–64, 65+). Hypothesis: the one-year differences (ÖBB under 26, SBB's child and youth limits) rarely matter for a first booking step; they are not modelled. SBB's Junior-Karte and Kinder-Mitfahrkarte, the ÖBB Disability Pass discount and the KlimaTicket are not included.
- The station catalogue holds the larger Austrian and Swiss cities, not every station of both countries ([`stations.ts`](../data/stations.ts) `FOREIGN`); journeys inside Austria or Switzerland to smaller places cannot be entered yet.

## Consequences

- Station countries come from `Station.country` (missing means Germany); only catalogue stations have one, so trips to places outside the catalogue cannot be classified and fall back to bahn.de. Hypothesis: Austrian and Swiss trips between the larger cities are the common case for the automatic choice.
- Menu links for platforms without a stated discount do not prefill travellers (bahn.de would otherwise book "keine Ermäßigung" for someone who never said so).
- A new platform needs the steps listed in [`platforms-documentation.md`](platforms-documentation.md).
- On SBB and ÖBB the user still enters travellers and cards; the chat says so next to the connections (and, for ÖBB, to pick "Ticket und Preise").
