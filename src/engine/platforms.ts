// Booking platforms (where a chosen connection is bought) and the discount cards each one knows.
// The timetable is the same for all of them; only the hand-over link and the cards differ.
import { L } from '../i18n/lang';

export type PlatformId = 'db' | 'sbb' | 'oebb';

/** `none` means "no discount"; every other id is a card of exactly one platform (see `CARDS`). */
export type Discount = 'none' | 'bc25' | 'bc50' | 'bc100' | 'halbtax' | 'ga' | 'vc' | 'vcjugend' | 'vcsenior' | 'vcfamily';

export type Card = Exclude<Discount, 'none'>;

export interface Platform {
  id: PlatformId;
  /** Name as shown to users: the operator's short name ("DB", "SBB", "ÖBB"). */
  name: string;
  /** Country of the operator, shown under the name in menus ("Deutschland"). */
  country: string;
}
const platform = (id: PlatformId, name: string, de: string, en: string): Platform => ({
  id,
  name,
  get country() {
    return L(de, en);
  },
});
export const PLATFORMS: Platform[] = [
  platform('db', 'DB', 'Deutschland', 'Germany'),
  platform('sbb', 'SBB', 'Schweiz', 'Switzerland'),
  platform('oebb', 'ÖBB', 'Österreich', 'Austria'),
];

/** Bookings go to DB (bahn.de) unless the user chooses another platform. */
export const DEFAULT_PLATFORM: PlatformId = 'db';

export const CARDS: { id: Card; label: string; platform: PlatformId }[] = [
  { id: 'bc25', label: 'BahnCard 25', platform: 'db' },
  { id: 'bc50', label: 'BahnCard 50', platform: 'db' },
  { id: 'bc100', label: 'BahnCard 100', platform: 'db' },
  { id: 'halbtax', label: 'Halbtax', platform: 'sbb' },
  { id: 'ga', label: 'GA', platform: 'sbb' },
  { id: 'vc', label: 'Vorteilscard Classic', platform: 'oebb' },
  {
    id: 'vcjugend',
    get label() {
      return L('Vorteilscard Jugend', 'Vorteilscard Youth');
    },
    platform: 'oebb',
  },
  { id: 'vcsenior', label: 'Vorteilscard Senior', platform: 'oebb' },
  { id: 'vcfamily', label: 'Vorteilscard Family', platform: 'oebb' },
];

export const noDiscountLabel = () => L('keine Ermäßigung', 'no discount');

export const platformName = (id: PlatformId) => PLATFORMS.find((p) => p.id === id)!.name;
export const platformCountry = (id: PlatformId) => PLATFORMS.find((p) => p.id === id)!.country;
export const cardLabel = (d: Discount) => (d === 'none' ? noDiscountLabel() : CARDS.find((c) => c.id === d)!.label);
export const platformOf = (d: Discount): PlatformId | undefined => CARDS.find((c) => c.id === d)?.platform;
export const cardsOf = (id: PlatformId) => CARDS.filter((c) => c.platform === id);

/**
 * Where a trip is booked unless the user says otherwise: ÖBB for a trip inside Austria, SBB inside
 * Switzerland, bahn.de for everything else (Germany and cross-border trips). `countries` are the
 * ISO codes of start, via stops and destination; Germany is the default of a station.
 */
export function platformForCountries(countries: string[]): PlatformId {
  if (countries.length && countries.every((c) => c === 'AT')) return 'oebb';
  if (countries.length && countries.every((c) => c === 'CH')) return 'sbb';
  return DEFAULT_PLATFORM;
}
