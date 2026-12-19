import { L } from '../i18n/lang';
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { STATION_ROLES, TIME_ROLES, labelFor, pickerOptions, sameValue, titleFor, toneFor } from '../engine/presentation';
import type { EntityValue, ResolvedEntity, StationRole, TimeRole } from '../engine/types';
import { Icon } from './Icons';

interface Props {
  entity: ResolvedEntity;
  anchor: HTMLElement;
  onSelect(value: EntityValue): void;
  onRole(role: StationRole | TimeRole): void;
  /**
   * Nothing chosen yet (empty trip-bar value): no check mark and no role switch;
   * `entity.value` only orders the options.
   */
  empty?: boolean;
  /** Omitted for values that are not a tag yet (empty trip-bar values). */
  onUnwrap?(): void;
  onRemove?(): void;
  onClose(): void;
}

const SEARCH_PLACEHOLDER: Partial<Record<EntityValue['kind'], () => string>> = {
  station: () => L('Stadt oder Bahnhof suchen', 'Search a city or station'),
  date: () => L('z. B. 24.12., Freitag, morgen', 'e.g. 24/12, Friday, tomorrow'),
  time: () => 'z. B. 14:30'.replace('z. B.', L('z. B.', 'e.g.')),
};

export function TagPicker({ entity, anchor, empty, onSelect, onRole, onUnwrap, onRemove, onClose }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const [pos, setPos] = useState<{ left: number; top?: number; bottom?: number; maxHeight: number } | null>(null);
  const listId = useId();

  const kind = entity.value.kind;
  const hasSearch = kind in SEARCH_PLACEHOLDER;
  const roles = empty ? null : kind === 'station' ? STATION_ROLES : kind === 'time' ? TIME_ROLES : null;
  const options = useMemo(() => pickerOptions(entity, query), [entity, query]);

  // Start on the current value.
  useEffect(() => {
    if (query) return setActive(0);
    const i = options.findIndex((o) => sameValue(o.value, entity.value));
    setActive(i >= 0 ? i : 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, entity.id]);

  useLayoutEffect(() => {
    const place = () => {
      const r = anchor.getBoundingClientRect();
      const width = 320;
      const left = Math.max(8, Math.min(r.left, window.innerWidth - width - 8));
      const below = window.innerHeight - r.bottom - 16;
      const above = r.top - 16;
      // The composer sits at the bottom of the window: open upwards when there is more room.
      if (below < 320 && above > below) {
        // Anchor the bottom edge, so the height of the option list does not matter.
        setPos({ left, bottom: window.innerHeight - r.top + 6, maxHeight: Math.min(440, above) });
      } else {
        setPos({ left, top: r.bottom + 6, maxHeight: Math.max(220, below) });
      }
    };
    place();
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [anchor]);

  useEffect(() => {
    (hasSearch ? searchRef.current : listRef.current)?.focus({ preventScroll: true });
    anchor.classList.add('tag--open');
    anchor.querySelector('button')?.setAttribute('aria-expanded', 'true');
    return () => {
      anchor.classList.remove('tag--open');
      anchor.querySelector('button')?.setAttribute('aria-expanded', 'false');
    };
  }, [anchor, hasSearch]);

  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!ref.current?.contains(t) && !anchor.contains(t)) onClose();
    };
    document.addEventListener('pointerdown', onDown, true);
    return () => document.removeEventListener('pointerdown', onDown, true);
  }, [anchor, onClose]);

  useEffect(() => {
    listRef.current?.querySelector<HTMLElement>(`[data-index="${active}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [active, options]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!options.length) return;
      setActive((a) => (a + (e.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length);
    } else if (e.key === 'Home' && !hasSearch) {
      e.preventDefault();
      setActive(0);
    } else if (e.key === 'End' && !hasSearch) {
      e.preventDefault();
      setActive(options.length - 1);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const o = options[active];
      if (o) onSelect(o.value);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    }
  };

  const title = titleFor(entity);
  const activeId = options[active] ? `${listId}-${options[active].key}` : undefined;

  return (
    <div
      ref={ref}
      className={`picker picker--${toneFor(kind)}`}
      role="dialog"
      aria-label={empty ? `${title} ${L('auswählen', 'choose')}` : `${title} ${L('ändern', 'change')}`}
      style={pos ? { left: pos.left, top: pos.top, bottom: pos.bottom, maxHeight: pos.maxHeight } : { visibility: 'hidden' }}
      onKeyDown={onKeyDown}
    >
      <div className="picker__head">
        <span className="picker__title">{title}</span>
        {entity.reason && <span className="picker__reason">{entity.reason}</span>}
      </div>

      {roles && (
        <div className="segmented" role="radiogroup" aria-label={L('Rolle', 'Role')}>
          {roles.map((r) => (
            <button
              key={r.id}
              type="button"
              role="radio"
              aria-checked={entity.role === r.id}
              className="segmented__item"
              onClick={() => onRole(r.id)}
            >
              {r.label}
            </button>
          ))}
        </div>
      )}

      {hasSearch && (
        <label className="picker__search">
          <Icon name="search" size={16} />
          <span className="sr-only">{title} suchen</span>
          <input
            ref={searchRef}
            type="text"
            role="combobox"
            aria-expanded="true"
            aria-controls={listId}
            aria-activedescendant={activeId}
            aria-autocomplete="list"
            placeholder={SEARCH_PLACEHOLDER[kind]?.()}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            autoComplete="off"
            spellCheck={false}
          />
        </label>
      )}

      <ul
        ref={listRef}
        id={listId}
        className="picker__list"
        role="listbox"
        aria-label={`${title} ${L('auswählen', 'choose')}`}
        tabIndex={hasSearch ? -1 : 0}
        aria-activedescendant={hasSearch ? undefined : activeId}
      >
        {options.map((o, i) => {
          const selected = !empty && sameValue(o.value, entity.value);
          return (
            <li
              key={o.key}
              id={`${listId}-${o.key}`}
              data-index={i}
              role="option"
              aria-selected={selected}
              className={`picker__option${i === active ? ' is-active' : ''}`}
              onMouseEnter={() => setActive(i)}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => onSelect(o.value)}
            >
              {o.icon && <Icon name={o.icon} size={16} />}
              <span className="picker__label">{o.label}</span>
              {o.meta && <span className="picker__meta">{o.meta}</span>}
              {selected && <Icon name="check" size={16} className="picker__check" />}
            </li>
          );
        })}
        {!options.length && (
          <li className="picker__empty" role="presentation">
            {L('Keine Treffer für', 'No results for')} {L(`„${query}“`, `"${query}"`)}
          </li>
        )}
      </ul>

      {(onUnwrap || onRemove) && (
        <div className="picker__foot">
          {onUnwrap && (
            <button type="button" className="link-button" onClick={onUnwrap}>
              <Icon name="text" size={14} /> {L('Als Text behalten', 'Keep as text')}
            </button>
          )}
          {onRemove && (
            <button type="button" className="link-button link-button--danger" onClick={onRemove} aria-label={`${title} ${labelFor(entity.value)} ${L('entfernen', 'remove')}`}>
              <Icon name="x" size={14} /> {L('Entfernen', 'Remove')}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
