# LangSwitch
DE/EN toggle that switches the whole tool between German and English.
`LangSwitch.tsx` is one button showing "DE EN" with the active language filled (`lang-switch__on`); a click calls `setLang(other, true)` ([lang](../i18n/lang-documentation.md)). Its tooltip and the rest of its accessible name are in the language it switches to ("Switch to English", "Auf Deutsch umstellen"), so someone who cannot read the current language finds it; the visible "DE EN" stays part of the name (axe `label-content-name-mismatch`). In the header it sits before the theme button; with `labelled` it is a row in the phone menu ("Sprache"/"Language" with the current language).
## Relevant product requirements
- [REQ-TRIP-26](../../requirements.md#req-trip-26-german-and-english).
