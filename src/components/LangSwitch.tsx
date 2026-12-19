import { setLang, type Lang } from '../i18n/lang';
import { Icon } from './Icons';

/**
 * Switches the tool between German and English (input, replies and interface). One toggle button
 * that shows both languages with the active one highlighted; `labelled` is the row in the phone menu.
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
  return (
    // The visible "DE EN" is part of the accessible name (voice control: "click DE EN"), the rest is said.
    <button type="button" className="lang-switch" onClick={toggle}>
      <span className={lang === 'de' ? 'lang-switch__on' : undefined}>DE</span>
      <span className={lang === 'en' ? 'lang-switch__on' : undefined}>EN</span>
      <span className="sr-only">, {label}</span>
      <span className="tip tip--below-end" aria-hidden="true">
        {label}
      </span>
    </button>
  );
}
