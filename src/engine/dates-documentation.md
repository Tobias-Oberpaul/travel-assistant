# dates
Local-date helpers and date formats in German and English.

`dates.ts` works with ISO day strings (`YYYY-MM-DD`) in local time. Dates without a year that lie in the past roll over to next year; "nächsten <Wochentag>" never returns today, "diesen" may. `parseDateQuery` powers the date picker search (German and English: "24.12", "24/12", "fr", "friday", "3 january", "tomorrow"). `formatShort`/`formatLong`/`formatDay` follow the current language: "Sa, 12.12." / "Sat, 12 Dec", day first in both.
