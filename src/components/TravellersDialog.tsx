import { L } from '../i18n/lang';
import { useEffect, useId, useRef, useState } from 'react';
import { PLATFORMS, cardsOf, platformOf, type Discount, type PlatformId } from '../engine/platforms';
import { AGE_GROUPS, DEFAULT_TRAVELLERS, cardFor, travellersSummary, type AgeGroup, type TravellerGroup } from '../engine/travellers';
import { Icon } from './Icons';

interface Props {
  /** Current travellers, or undefined when nothing was said (starts with one adult). */
  initial?: TravellerGroup[];
  onApply(groups: TravellerGroup[]): void;
  onClose(): void;
}

const isChild = (age: AgeGroup) => age === 'baby' || age === 'kid';

/**
 * Modal editor for travellers, modelled on the DB booking dialog: one row per group with
 * count, age group and one discount card per platform (bahn.de, SBB, ÖBB). Applying sends the result
 * as a chat message.
 */
export function TravellersDialog({ initial, onApply, onClose }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [rows, setRows] = useState<TravellerGroup[]>(() => (initial ?? DEFAULT_TRAVELLERS).map((g) => ({ ...g })));

  useEffect(() => {
    const d = ref.current!;
    if (!d.open) d.showModal();
    const onCancel = (e: Event) => {
      e.preventDefault();
      onClose();
    };
    d.addEventListener('cancel', onCancel);
    return () => d.removeEventListener('cancel', onCancel);
  }, [onClose]);

  const update = (i: number, patch: Partial<TravellerGroup>) =>
    setRows((list) =>
      list.map((g, j) => {
        if (j !== i) return g;
        const next = { ...g, ...patch, who: undefined, speaker: undefined };
        if (isChild(next.age)) next.discounts = [];
        return next;
      }),
    );

  /** Sets the card of one platform ("none" removes it); cards of other platforms stay. */
  const setCard = (i: number, platform: PlatformId, card: Discount) =>
    setRows((list) =>
      list.map((g, j) => {
        if (j !== i) return g;
        const others = g.discounts.filter((d) => platformOf(d) !== platform);
        return { ...g, who: undefined, speaker: undefined, discounts: card === 'none' ? others : [...others, card] };
      }),
    );

  const total = rows.reduce((n, g) => n + g.count, 0);

  return (
    <dialog ref={ref} className="dialog" aria-labelledby={titleId} onClick={(e) => e.target === ref.current && onClose()}>
      <div className="dialog__box">
        <header className="dialog__head">
          <h2 id={titleId}>{L('Reisende & Ermäßigungen', 'Travellers & discounts')}</h2>
          <button type="button" className="icon-button" onClick={onClose} aria-label={L('Schließen', 'Close')}>
            <Icon name="x" size={20} />
          </button>
        </header>

        <ul className="trows">
          {rows.map((g, i) => (
            <li key={i} className="trow">
              <label className="field field--count">
                <span className="sr-only">{L('Anzahl, Gruppe', 'Number, group')} {i + 1}</span>
                <select value={g.count} onChange={(e) => update(i, { count: Number(e.target.value) })}>
                  {Array.from({ length: 9 }, (_, n) => n + 1).map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span className="sr-only">{L('Alter, Gruppe', 'Age, group')} {i + 1}</span>
                <select value={g.age} onChange={(e) => update(i, { age: e.target.value as AgeGroup })}>
                  {AGE_GROUPS.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.label}
                    </option>
                  ))}
                </select>
              </label>
              <div className="trow__cards">
                {isChild(g.age) ? (
                  <label className="field field--wide">
                    <span className="sr-only">{L('Ermäßigung, Gruppe', 'Discount, group')} {i + 1}</span>
                    <select disabled value="none">
                      <option value="none">{L('fährt kostenlos mit', 'travels free')}</option>
                    </select>
                  </label>
                ) : (
                  PLATFORMS.map((p) => (
                    <label key={p.id} className="field field--card">
                      <span className="field__label">{p.name}</span>
                      <select aria-label={L(`Ermäßigung bei ${p.name}, Gruppe ${i + 1}`, `Discount with ${p.name}, group ${i + 1}`)} value={cardFor(g, p.id) ?? 'none'} onChange={(e) => setCard(i, p.id, e.target.value as Discount)}>
                        <option value="none">{L('keine Ermäßigung', 'no discount')}</option>
                        {cardsOf(p.id).map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.label}
                          </option>
                        ))}
                      </select>
                    </label>
                  ))
                )}
              </div>
              <button
                type="button"
                className="icon-button"
                onClick={() => setRows((list) => list.filter((_, j) => j !== i))}
                disabled={rows.length === 1}
                aria-label={L(`Gruppe ${i + 1} entfernen`, `Remove group ${i + 1}`)}
              >
                <Icon name="x" size={16} />
              </button>
            </li>
          ))}
        </ul>

        <button
          type="button"
          className="add-row"
          onClick={() => setRows((list) => [...list, { count: 1, age: 'adult', discounts: [] }])}
          disabled={total >= 9}
        >
          <Icon name="plus" size={18} /> {L('Reisende hinzufügen', 'Add travellers')}
        </button>

        <footer className="dialog__foot">
          <span className="dialog__summary">{travellersSummary(rows)}</span>
          <button type="button" className="answer answer--primary" onClick={() => onApply(rows)}>
            <Icon name="check" size={15} /> {L('Übernehmen', 'Apply')}
          </button>
        </footer>
      </div>
    </dialog>
  );
}
