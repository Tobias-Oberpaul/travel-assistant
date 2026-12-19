# requirements
Central product requirements for the travel-input exploration: what the prototype must do, independent of its implementation.

Default requirement status: active

## Purpose

- Problem: describing a train trip through many separate form fields is slow; free text is natural but usually needs an LLM to interpret.
- Audience: product and design stakeholders evaluating an input concept for journey planning.
- Expected benefit (Hypothesis:): a deterministic, rule-based input can feel as fluid and "intelligent" as an AI assistant, without model cost, latency or unpredictability.

Source: the user's exploration brief and the two reference mockups (summary cards with suggestion chips; inline entity highlighting with contextual completion) plus the inline-select reference.

## Requirements

### REQ-TRIP-01 Free-text trip description
Users describe a trip in one German free-text field, e.g. "Ich will von München nach Berlin am 22.10 und um 15:00 will ich ankommen".

### REQ-TRIP-02 Recognise travel information
The product recognises information fragments in the text: at least start, destination, travel day and time, including whether the time is a departure or an arrival. The example in REQ-TRIP-01 yields start München, destination Berlin, day 22.10. and arrival 15:00; "um 15:00 losfahren" or "Abreisezeit 9 Uhr" yields a departure time. The word may stand in a following clause: "gegen 14:00, soll ich dort ankommen" is an arrival, and each time takes the word of its own clause first. The recognised role is visible on the time tag.

### REQ-TRIP-03 Inline tags replace recognised words
Recognised words are replaced in the text by visually distinct tags while the user keeps typing. Tab confirms what was just typed (e.g. "18:00" becomes a tag) and keeps the cursor in the input behind the tag, so typing can continue; Tab only leaves the input when there is nothing to confirm. (Added on the user's request: Tab used to leave the input.)

### REQ-TRIP-04 Change a tag through a searchable select
Clicking a tag opens a select with an included search, so the user can choose another value, e.g. another city or station.

### REQ-TRIP-05 Contextual word completion
While typing, words are completed from the vocabulary, e.g. "Mün" suggests "München Hbf"; the suggestion is accepted with the keyboard. Completion and recognition cover every German passenger station (from open data), not only large cities, e.g. "Weilhe" suggests "Weilheim (Oberbay)".

### REQ-TRIP-06 No AI for understanding
Recognition, completion and the conversation use no AI model or LLM; they are rule-based and run locally. Exception: speech-to-text for dictation (REQ-TRIP-14) uses Whisper, running locally in the browser; the transcribed text is then interpreted by the same rules as typed text. (Revised on the user's request to add dictation.)

### REQ-TRIP-07 Real timetable from open data only
Connections come from open timetable data (no proprietary or unofficial DB interfaces), because the project is private and non-commercial. Each ride is listed once, even if the timetable data repeats it (the same train twice, or split into two parts at a stop). Fares are not part of open data, so the prototype shows no prices; the real fare is shown on bahn.de (REQ-TRIP-13). (Revised: estimated prices were removed because they differed too much from bahn.de.) The data sources are credited in a popup that opens from an "Open Source" button in the corner of every screen, together with the link to the source repository. (Revised on the user's request: the credit used to be a permanent line under the input.) When the source is unreachable, the assistant says so and offers a retry instead of inventing connections. (Revised: previously only simulated connections were allowed; changed on the user's request.)

### REQ-TRIP-08 Summary of the trip
The current state of the trip (start, destination, day, time and options) stays visible throughout the conversation. It shows only what the user has said; values not given yet have an empty state and are not prefilled with assumptions. Its values mirror the tags in the chat: they look the same, open the same searchable select, and a change there changes the corresponding tag in the message and the replies after it. Choosing a value for an empty slot says it in the chat. A reset action starts a new trip. (Revised: the original summary cards below the input were replaced by the chat layout of REQ-TRIP-09.)

### REQ-TRIP-09 Real chat with visible history
The experience is a real chat: the input is sent with Enter, sent messages and replies stay visible as a history (towards the header and the input the history fades out softly instead of being cut off), and each message adds to or corrects what was said before (e.g. a later "nach Köln" replaces Hamburg). Nothing essential stays open or is silently assumed: the assistant asks, one question at a time and in this order, for destination, start, travel day, time, travellers, discount and class (each only if not yet said), with suggested answers that are sent as a message with one click. The preselected answer (the dark one) takes the keyboard focus when it appears, so Enter confirms it; arrow keys move between the answers, and typing continues in the input as a free answer. On the finished view the "Buchen" button of the recommended connection takes the focus, so Enter books it; up and down move between the connections' buttons. This applies on devices with a mouse or keyboard and while the input is empty. Answers that are not among the suggestions (another time, station or day) are chosen in the same searchable select as a tag, without typing. A short answer such as only a place name answers the current question. When no connection is found, the assistant names the search it ran (start, day and a wish such as "ohne Umstieg") and offers the likely ways out as one-click answers: also with transfers, the main station of the start's city, another day. "mehr" ("keine Verbindung mehr") is said only for today. Before the first message a centred start screen shows only the title, the question "Wohin möchtest du reisen?" and the input, without suggestion buttons. It also shows a few example sentences as stacked cards under the input, on every visit; hovering fans them out, and choosing one types it into the input as a demonstration without sending it. (Changed on the user's request: they first appeared only for first-time visitors.) Tags in sent messages stay editable; changing one updates the replies after that message. Every adjustment (options, travellers, another time or day) appears as a message of its own, followed by the updated answer; earlier results then collapse to their text so connection lists are not repeated. "Frühere / Spätere Verbindungen" page through the day in the same reply: the list is replaced by the next earlier or later connections (same number as shown), it does not grow; they send no message and leave the said time unchanged. (Revised on the user's request: they used to send a new time, then added to the list.)

### REQ-TRIP-10 Start from the nearest station
Without a start in the text, the assistant proposes the nearest station to the user's location (GPS) for confirmation; until confirmed it is not shown as a given value. If no location is available, the assistant proposes München Hbf and says that the location is unavailable. (Revised on the user's request: it used to propose the stop nearest to a simulated point at Marienplatz.)

### REQ-TRIP-11 Time from the best offer
Without a time in the text, the departure time of the best offer for the day is assumed and proposed, with the connections around it as alternatives.

### REQ-TRIP-12 Travellers, ages and discounts
Users can state the number of travellers, their age groups (0–5, 6–14, 15–26, 27–64, 65+) and discount cards, both in free text ("mit meiner Tochter (8)", "mit der Frau und dem Kind", "2 Erwachsene und 2 Kinder, BahnCard 50") and in a dialog modelled on the DB booking dialog. The result is visible in the trip state and in the reply, and it is passed to the bahn.de booking link. Only what was said is shown: "allein" states the travellers but not the discount. A group of unknown size ("mit meiner Familie", "mit Freunden") is not guessed: the assistant asks who exactly travels (with common compositions as one-click answers and the dialog). If the same message already names who travels ("mit meiner Familie, das heißt mit meiner Frau und 2 Kindern"), the group word stays plain text and is not shown as an open question. A negated "allein" ("nicht allein") is no statement about the travellers and stays plain text. If no discount was stated, the assistant asks for it (with one-click answers such as "Keine Ermäßigung" or "BahnCard 50") before showing the result. The cards of three booking platforms are known: BahnCard 25/50/100 (bahn.de), Halbtax and GA (SBB), Vorteilscard Classic/Jugend/Senior/Family (ÖBB). A traveller can hold one card per platform; the dialog offers one selection per platform, and free text names them ("mit Vorteilscard Jugend"). A card counts only for bookings on its own platform, so the discount question is asked for the platform of the booking: a BahnCard does not answer it for ÖBB, while "keine Ermäßigung" and the dialog answer it for all platforms. (Extended on the user's request to cover Germany, Switzerland and Austria.)

### REQ-TRIP-13 Hand-over to the booking platform
Every listed connection offers a link to a booking platform, so the real fare can be seen and booked there. The platform is preselected: the one the user said ("über ÖBB buchen"), otherwise ÖBB for a trip inside Austria, SBB for a trip inside Switzerland and bahn.de for everything else (Germany and cross-border trips). The chat says when the route chose the platform. The "Buchen" button is a split button: its main part books on the preselected platform, a menu next to it offers every platform for this connection. bahn.de opens the matching connection search (start, destination, departure time and class, and travellers and discounts where possible). The platform does not change the timetable. SBB opens its connection search with start, destination, day and time filled in; ÖBB opens its timetable with the same data, from which a connection leads to the ticket shop (the shop itself cannot be filled from outside). Travellers and discount cards are not passed to SBB and ÖBB; the chat says what to check there. The prototype itself books nothing and shows no prices. (Extended on the user's request to cover Germany, Switzerland and Austria; originally bahn.de only.)

### REQ-TRIP-14 Dictation
Users can dictate their message: a microphone button in the composer (shortcut Ctrl+Shift+D) records speech, Whisper transcribes it locally on the device, and ending the recording sends the message right away (together with anything already typed), like a voice message; the sent message shows the recognised tags, which stay editable. Escape discards the recording. Audio does not leave the device. The speech model is downloaded only when someone dictates for the first time (it is large and comes from a third party), never just by visiting the page; after that the browser keeps it, and later visits prepare it in advance from there, so dictating starts without waiting and without contacting the third party again.

### REQ-TRIP-15 Journey details
Each listed connection can be expanded into its journey plan: every ride with departure and arrival times, stations, tracks, line and direction, and the transfer time and walking time between rides. Clicking anywhere on the connection's card expands or collapses it (accordion); buttons and links inside the card keep their own action, and a button remains for keyboard use.

### REQ-TRIP-16 Transfer pace
Transfer time depends on the distance between platforms, as on bahn.de. Users can choose a relaxed journey with more time to change or an efficient one with tighter transfers (faster, more risk), in free text ("entspannt umsteigen", "knappe Umstiege") or with one click on the result; the default is a normal pace.

### REQ-TRIP-17 Connections around the said time
With a departure time, the list also contains connections that leave shortly before it, as on bahn.de: "gegen 18:00" includes a train at 17:55. The recommended connection may leave up to 15 minutes before the said time. With an arrival time, the list shows the last connections that still arrive in time. (Added on the user's request: a connection shown by bahn.de was missing.)

### REQ-TRIP-18 Consistent focus ring
Every control shows the same focus ring (colour, width and distance), the one of the buttons. Controls made of several parts, such as the input with its buttons or the search in a select, show it once around the whole control.

### REQ-TRIP-19 Flat surfaces
Only floating elements (popups, suggestion list, tooltips, dialogs) have a shadow, and all of them the same: a few pixels, soft and even on all sides. Cards, fields, buttons and other fixed elements are flat.

### REQ-TRIP-20 Logo as activity indicator
The top left of the header, in front of the title, shows the app's logo as a small 3D icon. The logo is a small, simple, thin line icon in one flat color (black); its size, line thickness and color are set in one settings file; at rest it looks like a plain 2D icon, and its lines are round, so they keep their thickness when it turns in space and stay visible when it is seen from the side. It spins while the pointer is over it or over the title next to it, can be grabbed and turned freely (afterwards it eases back to its pose), and spins fast while the app waits for data (timetable request, dictation model or transcription), so it doubles as a loading indicator. It is decorative; with reduced motion preference it does not move by itself, but can still be turned by hand. The same logo, flat, is the browser tab icon (favicon). A click on the title next to the logo goes to the start screen of a new trip (the same as "Neue Reise"). (Added on the user's request.)

### REQ-TRIP-21 Agent avatar
The assistant is shown by one small round avatar with a softly moving color gradient (a mesh gradient) that never stops moving and is always clearly visible, but calm (several colors are always in the circle). It sits next to the latest assistant message and glides to the next one when a message arrives, as if the agent jumped from message to message; earlier messages show no avatar but keep the space. It glides next to the new message first, and only then the assistant starts writing (the three dots appear); it is never gone in between and moves faster while writing. With reduced motion preference it does not move and jumps instead of gliding. (Added on the user's request, using the Paper Shaders mesh gradient.)

### REQ-TRIP-22 Several trips, saved in the browser
"Neue Reise" starts another trip without losing the current one: like in ChatGPT, several trips exist side by side, each with its own conversation. All trips are saved in the browser (local storage) and are there again after a reload; nothing is sent to a server. A trip that was never started (only the start screen) is not saved and disappears when another trip is opened. A trip is named automatically after its stations ("München Hbf → Berlin Hbf") until the user renames it. (Added on the user's request.)
### REQ-TRIP-23 Trips panel
As soon as a trip has been started, a panel at the left slides in and moves the content aside, so even a single trip can be reopened and deleted; before the first trip it is not there. A new trip that is still the start screen does not count and is not listed. (Changed on the user's request: first it appeared only with two or more trips.) The panel lists the trips, newest first, and marks the open one. Opening an entry shows that trip. Renaming (also by a double click on the name, which turns the entry itself into an input field) and deleting appear directly on the entry, without a background of their own; the name makes room and ends with "…". The name shows its full title in a tooltip when it is cut off; both buttons have a tooltip. while the pointer is over it or it has the keyboard focus, not in a menu; deleting asks for a second click on the same button. Deleting the open trip opens the newest remaining one. Like in ChatGPT, the panel can be folded in to a narrow rail and out again with a button at its top (tooltip "Seitenleiste ein/aus" with the shortcut Ctrl+Shift+S, shown as ⌃⇧S on a Mac; folding in, the list fades out before the panel edge reaches it); the choice is kept in the browser. On a phone (narrow screens) the panel is not beside the content: a menu button next to the logo opens it as a drawer over the content, which closes again by choosing a trip, tapping beside it or the close button. (Added on the user's request.)
### REQ-TRIP-24 Legal notice and privacy policy
The website has an imprint ("Impressum") and a privacy policy ("Datenschutz"), each one click away from every screen (next to "Open Source"). The privacy policy describes exactly which data leave the browser and to whom. (Added for the public release.)
### REQ-TRIP-25 Light and dark design
The tool has a light and a dark design. It follows the system setting until the user switches with a button in the header (on a phone in the menu); the choice is kept in the browser and applies before the page is first drawn. Both designs meet the contrast requirements; the logo and the favicon change with them. (Added on the user's request.)
## Constraints

- The prototype is built with React (user request).
