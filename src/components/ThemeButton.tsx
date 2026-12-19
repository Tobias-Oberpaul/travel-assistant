import type { Theme } from '../store/theme';
import { Icon } from './Icons';

/**
 * Switches between the light and the dark design. `labelled` shows the text next to the icon (in the
 * phone menu); otherwise it is an icon button with a tooltip (in the header).
 */
export function ThemeButton({ theme, onToggle, labelled = false }: { theme: Theme; onToggle(): void; labelled?: boolean }) {
  const dark = theme === 'dark';
  const label = 'Dunkles Design';
  return (
    <button type="button" className={labelled ? 'setting' : 'icon-button'} aria-pressed={dark} aria-label={labelled ? undefined : label} onClick={onToggle}>
      <Icon name={dark ? 'moon' : 'sun'} size={18} />
      {labelled ? (
        <>
          <span className="setting__label">{label}</span>
          <span className="setting__state" aria-hidden="true">
            {dark ? 'An' : 'Aus'}
          </span>
        </>
      ) : (
        <span className="tip tip--below-end" aria-hidden="true">
          {dark ? 'Helles Design' : 'Dunkles Design'}
        </span>
      )}
    </button>
  );
}
