import { useEffect, useId, useRef, useState } from 'react';
import { AGE_GROUPS, DEFAULT_TRAVELLERS, DISCOUNTS, travellersSummary, type AgeGroup, type Discount, type TravellerGroup } from '../engine/travellers';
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
 * count, age group and discount. Applying sends the result as a chat message.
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
        if (isChild(next.age)) next.discount = 'none';
        return next;
      }),
    );

  const total = rows.reduce((n, g) => n + g.count, 0);

  return (
    <dialog ref={ref} className="dialog" aria-labelledby={titleId} onClick={(e) => e.target === ref.current && onClose()}>
      <div className="dialog__box">
        <header className="dialog__head">
          <h2 id={titleId}>Reisende & Ermäßigungen</h2>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Schließen">
            <Icon name="x" size={20} />
          </button>
        </header>

        <ul className="trows">
          {rows.map((g, i) => (
            <li key={i} className="trow">
              <label className="field field--count">
                <span className="sr-only">Anzahl, Gruppe {i + 1}</span>
                <select value={g.count} onChange={(e) => update(i, { count: Number(e.target.value) })}>
                  {Array.from({ length: 9 }, (_, n) => n + 1).map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span className="sr-only">Alter, Gruppe {i + 1}</span>
                <select value={g.age} onChange={(e) => update(i, { age: e.target.value as AgeGroup })}>
                  {AGE_GROUPS.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span className="sr-only">Ermäßigung, Gruppe {i + 1}</span>
                {isChild(g.age) ? (
                  <select disabled value="none">
                    <option value="none">fährt kostenlos mit</option>
                  </select>
                ) : (
                  <select value={g.discount} onChange={(e) => update(i, { discount: e.target.value as Discount })}>
                    {DISCOUNTS.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.label}
                      </option>
                    ))}
                  </select>
                )}
              </label>
              <button
                type="button"
                className="icon-button"
                onClick={() => setRows((list) => list.filter((_, j) => j !== i))}
                disabled={rows.length === 1}
                aria-label={`Gruppe ${i + 1} entfernen`}
              >
                <Icon name="x" size={16} />
              </button>
            </li>
          ))}
        </ul>

        <button
          type="button"
          className="add-row"
          onClick={() => setRows((list) => [...list, { count: 1, age: 'adult', discount: 'none' }])}
          disabled={total >= 9}
        >
          <Icon name="plus" size={18} /> Reisende hinzufügen
        </button>

        <footer className="dialog__foot">
          <span className="dialog__summary">{travellersSummary(rows)}</span>
          <button type="button" className="answer answer--primary" onClick={() => onApply(rows)}>
            <Icon name="check" size={15} /> Übernehmen
          </button>
        </footer>
      </div>
    </dialog>
  );
}
