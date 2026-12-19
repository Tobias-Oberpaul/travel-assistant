# booking.decision-platforms
Which booking platforms the prototype hands over to and how discount cards are modelled for them.

Status: accepted

Scope: platform choice and discount model in [`platforms.ts`](platforms.ts), [`travellers.ts`](travellers.ts), [`booking.ts`](booking.ts) and [`assistant.ts`](assistant.ts). Platforms and the wish to record cards such as the ÖBB Vorteilscard were decided by the user on 2026-12-19 ("DB, SBB und ÖBB … dann würde ich DACH abdecken"). The model details were chosen by the agent.

## Question

How can a connection be handed over to bahn.de, SBB and ÖBB, and how are the discount cards of three operators recorded without asking irrelevant questions?

## Decision

- Platform is an option like transfers or class (`platform`): said in free text ("über ÖBB buchen"), chosen on the result or in the tag select; default bahn.de. It changes only the link and the discount question, not the timetable.
- A traveller group holds at most one card per platform. A card counts only for bookings on its own platform. The discount question is asked per platform; "keine Ermäßigung" and the travellers dialog answer for all of them.
- Cards: BahnCard 25/50/100 (bahn.de), Halbtax and GA (SBB), Vorteilscard Classic, Jugend, Senior and Family (ÖBB).
- bahn.de keeps its prefilled link. SBB and ÖBB open the ticket shop start page with nothing prefilled.

## Alternatives considered

- One discount per group, shared by all platforms. Rejected: someone can hold a BahnCard and a Vorteilscard, and a BahnCard says nothing about the ÖBB.
- Ask the discount once for all platforms. Rejected: after switching to ÖBB the assistant would book without knowing the Vorteilscard, which breaks "nothing essential stays open" (REQ-TRIP-09).
- Prefilled SBB and ÖBB links now. Not possible yet, see below.

## Evidence and limits

- Observation: ÖBB offers partners a shop link with preset stations, but the [partner page](https://www.oebb.at/en/kooperationen/online-kooperationen) does not list the parameters, and `shop.oebbtickets.at` answered an automated request with HTTP 403. For SBB no official description of a prefill link was found.
- Unknown: the URL parameters of both shops, and whether they accept times, travellers and cards. To add them, open a search in the shop and copy the address, as was done for bahn.de.
- Observation (ÖBB, [Vorteilscard FAQ](https://www.oebb.at/en/fragen-und-antworten/kundenkarten/vorteilscard/alle-vorteilscards)): the Vorteilscard gives 50 % on ÖBB standard tickets; Jugend is for people up to 25, Senior from 65; Family is valid only when travelling with at least one child, who then travels free (6 to 14 years, named on the ticket); children under 6 travel free in Austria.
- Age groups are shared and follow bahn.de's boundaries (0–5, 6–14, 15–26, 27–64, 65+). Hypothesis: the one-year differences (ÖBB under 26, SBB's child and youth limits) rarely matter for a first booking step; they are not modelled. SBB's Junior-Karte and Kinder-Mitfahrkarte, the ÖBB Disability Pass discount and the KlimaTicket are not included.
- The station catalogue holds the larger Austrian and Swiss cities, not every station of both countries ([`stations.ts`](../data/stations.ts) `FOREIGN`); journeys inside Austria or Switzerland to smaller places cannot be entered yet.

## Consequences

- A new platform needs the steps listed in [`platforms-documentation.md`](platforms-documentation.md).
- Booking on SBB or ÖBB makes the user retype start, destination, time, travellers and cards; the chat says so next to the connections.
