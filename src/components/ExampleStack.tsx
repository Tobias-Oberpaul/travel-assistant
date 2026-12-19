import type { CSSProperties } from 'react';
import { Icon } from './Icons';

export interface Example {
  /** What the example shows. */
  label: string;
  text: string;
}

export const EXAMPLES: Example[] = [
  { label: 'Strecke und Zeit', text: 'Morgen um 9 von München nach Berlin' },
  { label: 'Mit Ankunftszeit', text: 'Am Freitag von Hamburg nach Wien, ankommen bis 18 Uhr' },
  { label: 'Mit Reisenden und Wunsch', text: 'Zu zweit mit meiner Tochter (8) nach Köln, ohne Umstieg' },
];

interface Props {
  examples?: Example[];
  disabled?: boolean;
  /** Types the example into the composer. */
  onPick(text: string): void;
}

/**
 * Example sentences for first-time visitors, stacked like cards: the first one is in front, the
 * others peek out below; hovering or focusing the stack fans them out downwards. On devices
 * without hover they are always fanned out. A card types its sentence into the input.
 */
export function ExampleStack({ examples = EXAMPLES, disabled, onPick }: Props) {
  return (
    <div className="stack" role="group" aria-label="Beispiele zum Ausprobieren" style={{ '--n': examples.length } as CSSProperties}>
      {examples.map((e, i) => (
        <button key={e.text} type="button" className="stack__card" style={{ '--i': i } as CSSProperties} disabled={disabled} onClick={() => onPick(e.text)}>
          <span className="stack__label">
            <Icon name="play" size={11} /> {e.label}
          </span>
          <span className="stack__text">{e.text}</span>
        </button>
      ))}
    </div>
  );
}
