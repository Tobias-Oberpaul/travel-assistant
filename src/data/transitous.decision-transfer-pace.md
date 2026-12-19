# transitous.decision-transfer-pace
How the time to change trains is derived and how users influence it.

Status: accepted

Scope: the `transferTimeFactor` request parameter in [`transitous.ts`](transitous.ts) and the pace option offered in [`assistant.ts`](../engine/assistant.ts). The pace choice was requested by the user; the factor values were chosen by the agent from observations and accepted under the owner's delegation on 2026-12-19.

## Question

How much time should connections leave for changing trains, so that results match bahn.de and users can choose between a relaxed and an efficient journey?

## Decision

- Transitous scales the walking time between platforms (from the station data) with `transferTimeFactor`: `effizient` 1.0, `normal` 1.5 (default), `entspannt` 2.0.
- The pace is not asked in the conversation. It is offered as answer chips on the result and recognised in free text ("entspannt umsteigen", "knappe Umstiege").

## Alternatives considered

- A flat extra buffer (`additionalTransferTime=4`). It was introduced after an S-Bahn feeder connection looked too tight compared with bahn.de, and replaced because it ignores how far apart the platforms are, which the user pointed out (REQ-TRIP-16).
- Ask for the pace in every conversation. Rejected: it adds a question for a rarely needed choice; the default already matches bahn.de in the tested case.

## Consequences

- Observation (München → Berlin, see the comment at the request in `transitous.ts`): factor 1.0 left 6 minutes to the ICE, 1.5 matched the S8 + ICE 722 shown by bahn.de, 2.0 chose the S-Bahn one run earlier with 11 to 13 minutes.
- Hypothesis: 1.5 is a good default for other routes too. It was checked on one route.
- Changing a factor changes the results of cached requests: bump `CACHE_PREFIX` in `transitous.ts`.
- Journey plans label a transfer below 6 minutes as "knapp" ([`ChatMessage.tsx`](../components/ChatMessage.tsx)); this threshold is independent of the factor.
