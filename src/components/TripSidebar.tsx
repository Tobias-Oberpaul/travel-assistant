import { useEffect, useRef, useState } from 'react';
import { Icon } from './Icons';

export interface SidebarTrip {
  id: string;
  title: string;
}

interface Props {
  /** Already sorted, newest first. */
  trips: SidebarTrip[];
  activeId: string;
  /** The panel slides in while there is more than one started trip. */
  open: boolean;
  onSelect(id: string): void;
  onRename(id: string, title: string): void;
  onDelete(id: string): void;
}

/**
 * The list of trips at the left. "Umbenennen" and "Löschen" appear on hover or keyboard focus,
 * directly on the list item (no menu). Deleting needs a second click on the same button.
 */
export function TripSidebar({ trips, activeId, open, onSelect, onRename, onDelete }: Props) {
  const [renaming, setRenaming] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  // Enter or Escape unmounts the field, which may also fire a blur: finish only once.
  const renamingRef = useRef<string | null>(null);

  // A trip that is renamed or about to be deleted may disappear.
  useEffect(() => {
    if (renaming && !trips.some((t) => t.id === renaming)) setRenaming(null);
    if (confirming && !trips.some((t) => t.id === confirming)) setConfirming(null);
  }, [trips, renaming, confirming]);

  useEffect(() => {
    if (renaming) input.current?.select();
  }, [renaming]);

  const startRename = (id: string) => {
    renamingRef.current = id;
    setRenaming(id);
  };

  const finishRename = (id: string, value: string | null) => {
    if (renamingRef.current !== id) return;
    renamingRef.current = null;
    setRenaming(null);
    if (value !== null) onRename(id, value);
  };

  return (
    <aside className={`sidebar${open ? ' sidebar--open' : ''}`} aria-label="Reisen" inert={!open}>
      <nav className="sidebar__inner">
        <h2 className="sidebar__title">Reisen</h2>
        <ul className="sidebar__list">
          {trips.map((t) => (
            <li
              key={t.id}
              className={`sidebar__item${t.id === activeId ? ' sidebar__item--active' : ''}`}
              onMouseLeave={() => setConfirming((c) => (c === t.id ? null : c))}
            >
              {renaming === t.id ? (
                <input
                  ref={input}
                  className="sidebar__rename"
                  defaultValue={t.title}
                  aria-label="Name der Reise"
                  maxLength={80}
                  autoFocus
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') finishRename(t.id, e.currentTarget.value);
                    else if (e.key === 'Escape') finishRename(t.id, null);
                  }}
                  onBlur={(e) => finishRename(t.id, e.currentTarget.value)}
                />
              ) : (
                <>
                  <button type="button" className="sidebar__open" aria-current={t.id === activeId ? 'true' : undefined} onClick={() => onSelect(t.id)}>
                    <span className="sidebar__name">{t.title}</span>
                  </button>
                  <span className={`sidebar__actions${confirming === t.id ? ' sidebar__actions--confirm' : ''}`}>
                    {confirming !== t.id && (
                      <button type="button" className="sidebar__action" aria-label={`${t.title} umbenennen`} title="Umbenennen" onClick={() => startRename(t.id)}>
                        <Icon name="pencil" size={15} />
                      </button>
                    )}
                    <button
                      type="button"
                      className={`sidebar__action sidebar__action--danger${confirming === t.id ? ' sidebar__action--confirm' : ''}`}
                      aria-label={confirming === t.id ? `${t.title} endgültig löschen` : `${t.title} löschen`}
                      title={confirming === t.id ? 'Endgültig löschen' : 'Löschen'}
                      onClick={() => (confirming === t.id ? onDelete(t.id) : setConfirming(t.id))}
                      onBlur={() => setConfirming((c) => (c === t.id ? null : c))}
                    >
                      <Icon name="trash" size={15} />
                      {confirming === t.id && <span>Löschen?</span>}
                    </button>
                  </span>
                </>
              )}
            </li>
          ))}
        </ul>
      </nav>
    </aside>
  );
}
