# conversation
What the user has said across all chat messages.

`conversation.ts` holds `Facts` (start, destination, via, date, time with role, simple options, and `travellers` built by [`travellers.ts`](travellers.ts)). `discountSaid` is set by a BahnCard entity, "keine Ermäßigung" or dialog entities; acknowledgements mention only the parts a message actually said. `mergeFacts` applies one message's resolved entities: later values override earlier ones, a new via list replaces the old one, and a start equal to the destination drops the older of the two. It returns `FactChange`s for the acknowledgement ("Geändert: nach Köln Hbf"). `parseMessage` recognises a complete string (used for answer chips) with the same rules as the composer.
