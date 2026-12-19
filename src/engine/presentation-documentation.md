# presentation
Labels, titles, tones and picker options for every entity kind.

`presentation.ts` maps an `EntityValue` to its tag label, card value and title (in the current language; role labels are getters), and builds the searchable options for the [TagPicker](../components/TagPicker-documentation.md). Station options list the current city first when the search is empty; discount options list every card with its operator, platform options the three booking platforms; date and time options accept typed values ("24.12.", "14:30").
