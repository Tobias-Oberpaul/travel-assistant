import { useEffect, useRef, useState } from 'react';
import { Icon } from './Icons';
import { SIDEBAR_SHORTCUT } from '../store/sidebar';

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
  /** Folded in by the user: only a narrow rail with the toggle stays. */
  collapsed: boolean;
  onToggle(): void;
  onSelect(id: string): void;
  onRename(id: string, title: string): void;
  onDelete(id: string): void;
}

/**
 * The list of trips at the left. "Umbenennen" and "Löschen" appear on hover or keyboard focus,
 * directly on the list item (no menu). Deleting needs a second click on the same button.
 */
export function TripSidebar({ trips, activeId, open, collapsed, onToggle, onSelect, onRename, onDelete }: Props) {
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

  // One tooltip for names and buttons, fixed on the page: inside the list it would be cut off by the
  // clip that hides the list while the panel slides. It waits a little so moving through the list
  // does not flash; once one is shown, the next one follows at once.
  const [tip, setTip] = useState<{ text: string; left: number; top: number } | null>(null);
  const tipTimer = useRef(0);
  const tipShown = useRef(false);
  tipShown.current = !!tip;
  const showTip = (el: HTMLElement, text: string) => {
    window.clearTimeout(tipTimer.current);
    const r = el.getBoundingClientRect();
    const place = () => setTip({ text, left: Math.round(r.left), top: Math.round(r.bottom + 6) });
    if (tipShown.current) place();
    else tipTimer.current = window.setTimeout(place, 350);
  };
  const hideTip = () => {
    window.clearTimeout(tipTimer.current);
    setTip(null);
  };
  useEffect(() => () => window.clearTimeout(tipTimer.current), []);
  /** Hover, and keyboard focus (not a mouse click), show the tooltip. */
  const tipFor = (text: string) => ({
    onMouseEnter: (e: React.MouseEvent<HTMLElement>) => showTip(e.currentTarget, text),
    onMouseLeave: hideTip,
    onFocus: (e: React.FocusEvent<HTMLElement>) => e.currentTarget.matches(':focus-visible') && showTip(e.currentTarget, text),
  });

  const finishRename = (id: string, value: string | null) => {
    if (renamingRef.current !== id) return;
    renamingRef.current = null;
    setRenaming(null);
    if (value !== null) onRename(id, value);
  };

  return (
    <aside className={`sidebar${open ? ' sidebar--open' : ''}${collapsed ? ' sidebar--collapsed' : ''}`} aria-label="Reisen" inert={!open}>
      <button
        type="button"
        className="sidebar__toggle"
        onClick={onToggle}
        aria-expanded={!collapsed}
        aria-controls="trip-list"
        aria-label={collapsed ? 'Seitenleiste ausklappen' : 'Seitenleiste einklappen'}
        aria-keyshortcuts={SIDEBAR_SHORTCUT().startsWith('⇧⌘') ? 'Shift+Meta+S' : 'Control+Shift+S'}
      >
        <Icon name="panel-left" size={18} />
        <span className="tip tip--below" aria-hidden="true">
          Seitenleiste ein/aus <kbd>{SIDEBAR_SHORTCUT()}</kbd>
        </span>
      </button>
      {/* Clips the list while the panel slides; the toggle's tooltip stays outside the clip. */}
      <div className="sidebar__clip" inert={collapsed}>
      <nav className="sidebar__inner" id="trip-list" onScroll={hideTip}>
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
                  <button
                    type="button"
                    className="sidebar__open"
                    aria-current={t.id === activeId ? 'true' : undefined}
                    onClick={() => {
                      hideTip();
                      onSelect(t.id);
                    }}
                    onDoubleClick={() => {
                      hideTip();
                      startRename(t.id);
                    }}
                    onBlur={hideTip}
                    {...tipFor(t.title)}
                  >
                    <span className="sidebar__name">{t.title}</span>
                  </button>
                  <span className={`sidebar__actions${confirming === t.id ? ' sidebar__actions--confirm' : ''}`}>
                    {confirming !== t.id && (
                      <button
                        type="button"
                        className="sidebar__action"
                        aria-label={`${t.title} umbenennen`}
                        onClick={() => {
                          hideTip();
                          startRename(t.id);
                        }}
                        onBlur={hideTip}
                        {...tipFor('Umbenennen')}
                      >
                        <Icon name="pencil" size={15} />
                      </button>
                    )}
                    <button
                      type="button"
                      className={`sidebar__action sidebar__action--danger${confirming === t.id ? ' sidebar__action--confirm' : ''}`}
                      aria-label={confirming === t.id ? `${t.title} endgültig löschen` : `${t.title} löschen`}
                      onClick={(e) => {
                        if (confirming === t.id) {
                          hideTip();
                          onDelete(t.id);
                        } else {
                          setConfirming(t.id);
                          showTip(e.currentTarget, 'Zum Löschen noch einmal klicken');
                        }
                      }}
                      onBlur={() => {
                        hideTip();
                        setConfirming((c) => (c === t.id ? null : c));
                      }}
                      {...tipFor(confirming === t.id ? 'Endgültig löschen' : 'Löschen')}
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
      </div>
      {tip && (
        <span className="tip sidebar__tip" style={{ left: tip.left, top: tip.top }} aria-hidden="true">
          {tip.text}
        </span>
      )}
    </aside>
  );
}
