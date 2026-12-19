import { L } from '../i18n/lang';
import type { CSSProperties } from 'react';
import { Icon } from './Icons';
import koeln from '../assets/examples/koeln.jpg';
import muenchen from '../assets/examples/muenchen.jpg';
import wien from '../assets/examples/wien.jpg';

export interface Example {
  /** What the example shows. */
  label: string;
  text: string;
  /** A small photo of the destination (decorative). */
  image: string;
}

/** The examples in the current language; the same three trips in both, each with its destination's photo. */
export const examplesFor = (): Example[] => [
  { label: L('Strecke und Zeit', 'Route and time'), text: L('Morgen um 9 von Berlin nach München', 'Tomorrow at 9 from Berlin to Munich'), image: muenchen },
  {
    label: L('Mit Ankunftszeit', 'With arrival time'),
    text: L('Am Freitag von Hamburg nach Wien, ankommen bis 18 Uhr', 'On Friday from Hamburg to Vienna, arriving by 6 pm'),
    image: wien,
  },
  {
    label: L('Mit Reisenden und Wunsch', 'With travellers and a wish'),
    text: L('Zu zweit mit meiner Tochter (8) nach Köln, ohne Umstieg', 'Two of us with my daughter (8) to Cologne, no changes'),
    image: koeln,
  },
];

interface Props {
  examples?: Example[];
  /** Types the example into the composer. */
  onPick(text: string): void;
}

/**
 * Example sentences, stacked like cards: the first one is in front, the
 * others peek out below; hovering or focusing the stack fans them out downwards. On devices
 * without hover they are always fanned out. A card types its sentence into the input.
 */
export function ExampleStack({ examples = examplesFor(), onPick }: Props) {
  return (
    <div className="stack" role="group" aria-label={L('Beispiele zum Ausprobieren', 'Examples to try')} style={{ '--n': examples.length } as CSSProperties}>
      {examples.map((e, i) => (
        <button key={e.text} type="button" className="stack__card" style={{ '--i': i } as CSSProperties} onClick={() => onPick(e.text)}>
          <img className="stack__image" src={e.image} alt="" width={38} height={38} decoding="async" />
          <span className="stack__label">
            <Icon name="play" size={11} /> {e.label}
          </span>
          <span className="stack__text">{e.text}</span>
        </button>
      ))}
    </div>
  );
}
