import { setLang, type Lang } from '../i18n/lang';
import { Icon } from './Icons';

/**
 * Switches the tool between German and English (input, replies and interface). One toggle button
 * that shows the other language; `labelled` is the row in the phone menu.
 */
export function LangSwitch({ lang, labelled = false }: { lang: Lang; labelled?: boolean }) {
  const other: Lang = lang === 'de' ? 'en' : 'de';
  // Named in the language it switches to, so someone who does not read the current one finds it.
  const label = other === 'en' ? 'Switch to English' : 'Auf Deutsch umstellen';
  const toggle = () => setLang(other, true);
  if (labelled) {
    return (
      <button type="button" className="setting" onClick={toggle} aria-label={label}>
        <Icon name="globe" size={18} />
        <span className="setting__label">{lang === 'de' ? 'Sprache' : 'Language'}</span>
        <span className="setting__state" aria-hidden="true">
          {lang === 'de' ? 'Deutsch' : 'English'}
        </span>
      </button>
    );
  }
  const tip = other === 'en' ? 'Read in English' : 'Auf Deutsch lesen';
  return (
    // An icon button like the theme button: it shows the language it switches to ("EN" while German is
    // on). The visible code is part of the accessible name (voice control: "click EN"), the rest is said.
    <button type="button" className="icon-button lang-switch" onClick={toggle} lang={other}>
      <span>{other.toUpperCase()}</span>
      <span className="sr-only">, {tip}</span>
      <span className="tip tip--below-end" aria-hidden="true">
        {tip}
      </span>
    </button>
  );
}
