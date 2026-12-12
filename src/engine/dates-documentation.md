# dates
Local-date helpers in German.

`dates.ts` works with ISO day strings (`YYYY-MM-DD`) in local time. Dates without a year that lie in the past roll over to next year; "nächsten <Wochentag>" never returns today, "diesen" may. `parseDateQuery` powers the date picker search.
