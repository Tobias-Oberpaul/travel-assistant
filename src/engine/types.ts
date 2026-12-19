import type { Discount, PlatformId } from './platforms';
import type { AgeGroup } from './travellers';

export type Pace = 'effizient' | 'normal' | 'entspannt';

export type StationRole = 'start' | 'ziel' | 'via';
export type TimeRole = 'abfahrt' | 'ankunft';

export type EntityValue =
  | { kind: 'station'; stationId: string }
  | { kind: 'date'; iso: string }
  | { kind: 'time'; minutes: number }
  /**
   * A group of travellers. `zu`: "zu zweit" (includes the writer), `count`: "2 Erwachsene",
   * `companion`: "meine Tochter" (the writer travels too). `who` keeps the companion noun.
   */
  | {
      kind: 'passengers';
      count: number;
      age: AgeGroup;
      /** `group`: "meine Familie" – people travel along, but how many is unknown (count 0). */
      style: 'zu' | 'count' | 'companion' | 'group';
      who?: string;
      /** From the travellers dialog: the groups are complete, the writer is not added. */
      complete?: boolean;
    }
  | { kind: 'transfers'; max: number | null }
  | { kind: 'class'; n: 1 | 2 }
  | { kind: 'product'; mode: 'fern' | 'nah' | 'alle' }
  /** How much time to plan for transfers (scales the walking times between platforms). */
  | { kind: 'pace'; mode: Pace }
  /** A discount card (BahnCard, Halbtax, Vorteilscard …) or `none` for "keine Ermäßigung". */
  | { kind: 'discount'; type: Discount }
  /** Where the connection is booked ("über ÖBB buchen"). */
  | { kind: 'platform'; id: PlatformId };

export type EntityKind = EntityValue['kind'];

export interface Entity {
  id: string;
  value: EntityValue;
  /** Text the entity was recognised from (used when turning a tag back into text). */
  source: string;
  /** Role chosen explicitly by the user. Otherwise it is derived from the sentence. */
  roleOverride?: StationRole | TimeRole;
}

export type Segment = { type: 'text'; text: string } | { type: 'entity'; id: string };

export interface ResolvedEntity extends Entity {
  role?: StationRole | TimeRole;
  /** Why the role was chosen, shown in the tooltip. */
  reason?: string;
}
