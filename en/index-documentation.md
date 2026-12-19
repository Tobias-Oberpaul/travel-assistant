# index
English page of the app (`…/en/`), the main language.
`index.html` provides the `#root` element, sets `lang="en"`, the English title and description, `canonical` to itself and `hreflang` links to [the German page](../de/index-documentation.md) (`x-default` is this page), and loads [`src/main.tsx`](../src/main.tsx). The address folder makes the app English ([lang](../src/i18n/lang-documentation.md)). The German page is the same except for these texts; keep both in step.
## Relevant product requirements
- [REQ-TRIP-26](../requirements.md#req-trip-26-german-and-english).
