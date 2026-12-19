# recognize
Regex rules that turn German phrases into entities, and the role resolver.

`recognize.ts` holds `RULES` (stations, numeric and named dates, relative days, weekdays, times, day periods, traveller groups and companions with optional age, transfers, class products, discount cards of the three platforms and the booking platform ("über ÖBB buchen"). Traveller rules map nouns to age groups (`GROUP_NOUN_AGES`, `COMPANIONS`) and wait for a following age ("(8)", ", 12 Jahre alt") via `AGE_PENDING`. Overlapping matches are resolved longest first. `recognize` replaces only finished matches with entity segments; see the commit rules in the [editor decision](../components/Editor.decision-inline-tags.md).

Stations are found by `scanStations`, a table lookup of the longest spelling at each word start (fast with about 13 000 spellings); `hasLongerSpelling` decides whether a match may still grow. Station matches respect the catalogue flags: `minor` and lower-case spellings need a direction word (`DIRECTION_BEFORE`) or a following "aus", `ambiguous` names need the stricter `STRICT_DIRECTION_BEFORE` (no "zum/zur"). See [stations](../data/stations-documentation.md).

Two context rules keep tags from saying the wrong thing. `allein` is not a tag after a negation (`NEGATION_BEFORE`: "nicht allein"). A group word of unknown size ("Familie", style `group`) is turned back into text when the same document contains a tag that names travellers (any passenger tag that is not a group): `recognize` sees existing tags through its `existing` argument, reports tags it reverted in `unwrapped` so the editor re-renders, and drops reverted new tags from `created`. This mirrors `mergeFacts` in [conversation.ts](conversation.ts), where named people clear the open "who travels" question; change both together.

`resolveRoles` runs on every change: a station's role comes from the preposition before it ("von", "nach", "über", …) or "aus" after it; stations without one fill free start/destination slots in reading order. A time's role comes from `ARRIVAL_WORDS` ("ankommen", "Ankunft", "spätestens", "bis") and `DEPARTURE_WORDS` ("losfahren", "Abfahrt", "Abreisezeit", "fahre … los", "ab", …) within its clause; if both appear, the word closer to the time wins; without either it is a departure. `roleOverride` from the picker always wins.

Change implications: word boundaries use Unicode lookarounds (`\b` is ASCII-only and breaks on umlauts). A new rule may need an `extendable` check if a longer phrase can start with the same text; times wait for a possible "Uhr".

## Relevant product requirements

- [REQ-TRIP-02](../../requirements.md#req-trip-02-recognise-travel-information) and [REQ-TRIP-12](../../requirements.md#req-trip-12-travellers-ages-and-discounts) (negated "allein", "Familie" next to named travellers).
