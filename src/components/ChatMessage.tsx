import { L, useLang } from '../i18n/lang';
import { Fragment, useEffect, useRef, useState } from 'react';
import type { Chip, MessagePart, Reply } from '../engine/assistant';
import { formatDuration, transfersLabel } from '../engine/offers';
import { PLATFORMS, platformName, type PlatformId } from '../engine/platforms';
import type { BookingLink } from '../engine/booking';
import { formatMinutes, labelFor, titleFor, toneFor } from '../engine/presentation';
import type { ResolvedEntity, Segment } from '../engine/types';
import type { Leg } from '../data/transitous';
import { Icon } from './Icons';

const UPDATE_MS = 450;

function Parts({ parts }: { parts: MessagePart[] }) {
  return (
    <p>
      {parts.map((p, i) => (typeof p === 'string' ? <span key={i}>{p}</span> : <strong key={i}>{p.strong}</strong>))}
    </p>
  );
}

interface UserProps {
  /** New in this visit of the trip: flies in. History shown when a trip opens appears at once. */
  enter?: boolean;
  segments: Segment[];
  resolved: Map<string, ResolvedEntity>;
  /** The tag whose picker is open. */
  openId?: string;
  onOpenTag(entityId: string, anchor: HTMLElement): void;
}

/** Sent message. Tags stay editable: changing one updates every reply after it. */
export function UserMessage({ enter, segments, resolved, openId, onOpenTag }: UserProps) {
  return (
    <div className={`msg msg--user${enter ? ' msg--enter' : ''}`}>
      <div className="msg__bubble">
        {segments.map((s, i) => {
          if (s.type === 'text') return <span key={i}>{s.text}</span>;
          const e = resolved.get(s.id);
          if (!e) return null;
          const label = labelFor(e.value);
          return (
            <span key={s.id} className={`tag tag--${toneFor(e.value.kind)}${openId === s.id ? ' tag--open' : ''}`}>
              <button
                type="button"
                className="tag__button"
                aria-haspopup="dialog"
                aria-expanded={openId === s.id}
                aria-label={`${titleFor(e)}: ${label}, ${L('ändern', 'change')}`}
                onClick={(ev) => onOpenTag(s.id, ev.currentTarget.parentElement!)}
              >
                {e.value.kind === 'time' && (
                  <span className="tag__role" aria-hidden="true">
                    <Icon name={e.role === 'ankunft' ? 'arrive' : 'depart'} size={14} />
                  </span>
                )}
                <span className="tag__label">{label}</span>
                <Icon name="chevron" size={14} className="tag__chevron" />
              </button>
            </span>
          );
        })}
      </div>
    </div>
  );
}

interface AssistantProps {
  /** See `UserProps.enter`. */
  enter?: boolean;
  intro: MessagePart[] | null;
  reply: Reply;
  typing: boolean;
  /** Only the latest message offers answers; older suggestions are history. */
  active: boolean;
  /** A newer result exists: show only the text, not the connections again. */
  superseded?: boolean;
  /** `anchor` is the chip button, used to position a picker. */
  onChip(chip: Chip, anchor: HTMLElement): void;
  /** Move the focus to the preselected answer when it appears, so Enter confirms it. */
  focusPrimary?: boolean;
  /** Typing while an answer has the focus continues in the composer. */
  onFocusComposer?(): void;
}

/** Identifies the visible content, so a recomputed reply can be noticed. */
const signature = (intro: MessagePart[] | null, reply: Reply) =>
  JSON.stringify([intro, reply.paragraphs, reply.offers?.key]); // added connections are not a new answer

export function AssistantMessage({ enter, intro, reply: full, typing, active, superseded, onChip, focusPrimary, onFocusComposer }: AssistantProps) {
  const reply: Reply = superseded && full.offers ? { ...full, offers: undefined } : full;
  const sig = signature(intro, reply);
  // Expanded journey plans, by offer id.
  const [open, setOpen] = useState<Set<string>>(() => new Set());
  const toggle = (id: string) =>
    setOpen((cur) => {
      const next = new Set(cur);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  const shown = useRef(sig);
  const [updating, setUpdating] = useState(false);
  const chipsRef = useRef<HTMLUListElement>(null);
  const offersRef = useRef<HTMLUListElement>(null);
  const focusPrimaryRef = useRef(focusPrimary);
  focusPrimaryRef.current = focusPrimary;

  // A preselected answer ("Keine Ermäßigung", "Ja, ab München Hbf") gets the focus when it shows up,
  // so Enter confirms it. Not when something else has the focus (a picker, a dialog).
  const primaryKey = active && !typing && !updating && !reply.pending ? reply.chips.find((c) => c.primary)?.key : undefined;
  useEffect(() => {
    if (!primaryKey || !focusPrimaryRef.current) return;
    const current = document.activeElement;
    if (current && current !== document.body && !current.closest('.composer')) return;
    chipsRef.current?.querySelector<HTMLButtonElement>('.answer--primary')?.focus({ focusVisible: true } as FocusOptions);
  }, [primaryKey]);

  // The finished view: "Buchen" of the recommended connection takes the focus, so Enter books it.
  const bookKey = active && !typing && !updating && !reply.pending && reply.offers && !reply.offers.loading ? reply.offers.bestId : undefined;
  useEffect(() => {
    if (!bookKey || !focusPrimaryRef.current) return;
    const current = document.activeElement;
    if (current && current !== document.body && !current.closest('.composer')) return;
    offersRef.current?.querySelector<HTMLElement>('.offer--best .split__main')?.focus({ focusVisible: true } as FocusOptions);
  }, [bookKey]);

  /** Up and down move between the "Buchen" buttons; typing continues in the composer. */
  const onOffersKeyDown = (e: React.KeyboardEvent<HTMLUListElement>) => {
    const books = [...e.currentTarget.querySelectorAll<HTMLElement>('.split__main')];
    const i = books.indexOf(document.activeElement as HTMLElement);
    if (i < 0) return;
    if (e.key === 'ArrowDown') books[Math.min(i + 1, books.length - 1)].focus();
    else if (e.key === 'ArrowUp') books[Math.max(i - 1, 0)].focus();
    else if (e.key === 'Escape' || (e.key.length === 1 && e.key !== ' ' && !e.ctrlKey && !e.metaKey && !e.altKey)) {
      onFocusComposer?.();
      return;
    } else return;
    e.preventDefault();
  };

  const onChipsKeyDown = (e: React.KeyboardEvent<HTMLUListElement>) => {
    const buttons = [...e.currentTarget.querySelectorAll<HTMLButtonElement>('button')];
    const i = buttons.indexOf(document.activeElement as HTMLButtonElement);
    if (i < 0) return;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') buttons[(i + 1) % buttons.length].focus();
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') buttons[(i - 1 + buttons.length) % buttons.length].focus();
    else if (e.key === 'Escape' || (e.key.length === 1 && e.key !== ' ' && !e.ctrlKey && !e.metaKey && !e.altKey)) {
      // Typing is a free answer: continue in the composer; the character follows the focus.
      onFocusComposer?.();
      return;
    } else return;
    e.preventDefault();
  };

  // An edit in an earlier message changes this reply: think briefly, then show the new answer.
  // A language switch changes every reply's text but not its content: no thinking pause then.
  const lang = useLang();
  const shownLang = useRef(lang);
  useEffect(() => {
    if (typing || shown.current === sig) return;
    shown.current = sig;
    if (shownLang.current !== lang) {
      shownLang.current = lang;
      return;
    }
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    setUpdating(true);
    const t = window.setTimeout(() => setUpdating(false), UPDATE_MS);
    return () => window.clearTimeout(t);
  }, [sig, typing, lang]);

  return (
    <div className={`msg msg--assistant${enter ? ' msg--enter' : ''}`}>
      <span className="msg__avatar" aria-hidden="true" />
      <div className="msg__content">
        {typing || updating ? (
          <span className={`dots${typing ? ' dots--after-glide' : ''}`} role="status" aria-label={typing ? L('Assistent schreibt', 'Assistant is typing') : L('Antwort wird aktualisiert', 'Updating the answer')}>
            <i />
            <i />
            <i />
          </span>
        ) : (
          <div className="msg__body" key={sig}>
            {intro && <Parts parts={intro} />}
            {reply.paragraphs.map((p, i) => (
              <Parts key={i} parts={p} />
            ))}
            {reply.pending && (
              <span className="dots" aria-hidden="true">
                <i />
                <i />
                <i />
              </span>
            )}
            {reply.offers && (
              <p className="offers__note">
                {L('Preise und Buchung bei', 'Prices and booking with')} {platformName(reply.offers.platform)}
                {Object.values(reply.offers.links)[0]?.[reply.offers.platform].note && ` (${Object.values(reply.offers.links)[0][reply.offers.platform].note})`}
                {Object.values(reply.offers.links).some((l) => !l[reply.offers!.platform].routePrefilled)
                  ? L(', dort bitte Start, Ziel, Zeit, Reisende und Ermäßigungen eingeben', '; please enter start, destination, time, travellers and discounts there')
                  : Object.values(reply.offers.links).some((l) => !l[reply.offers!.platform].travellersPrefilled) && L(', dort bitte Reisende und Ermäßigungen prüfen', '; please check travellers and discounts there')}
                .
              </p>
            )}
            {reply.offers?.earlier && active && <MoreButton chip={reply.offers.earlier} dir="up" loading={reply.offers.loading === 'earlier'} onChip={onChip} />}
            {reply.offers && (
              <ul className="offers" ref={offersRef} onKeyDown={onOffersKeyDown}>
                {reply.offers.list.map((o) => {
                  const best = o.id === reply.offers!.bestId;
                  return (
                    <li
                      key={o.id}
                      className={`offer${best ? ' offer--best' : ''}${open.has(o.id) ? ' offer--open' : ''}${o.legs.length ? ' offer--expandable' : ''}`}
                      // Accordion: a click anywhere on the card toggles the plan. Links, buttons, the open
                      // plan itself and text selections are left alone. Keyboard users use the toggle button.
                      onClick={(e) => {
                        if (!o.legs.length) return;
                        const target = e.target as HTMLElement;
                        if (target.closest('a, button, .plan')) return;
                        if (window.getSelection()?.toString()) return;
                        toggle(o.id);
                      }}
                    >
                      <span className="offer__time">
                        {formatMinutes(o.dep)} – {formatMinutes(o.arr % 1440)}
                        {o.arr >= 1440 && <sup>+1</sup>}
                        {best && <span className="offer__badge">{L('Empfohlen', 'Recommended')}</span>}
                      </span>
                      <span className="offer__meta">
                        {formatDuration(o.duration)} · {transfersLabel(o.transfers)} · {o.train}
                        {o.realTime && <span className="offer__live"> · {L('Echtzeit', 'live')}</span>}
                      </span>
                      <BookButton links={reply.offers!.links[o.id]} platform={reply.offers!.platform} time={formatMinutes(o.dep)} />
                      {o.legs.length > 0 && (
                        <button
                          type="button"
                          className="offer__toggle"
                          aria-expanded={open.has(o.id)}
                          aria-controls={`plan-${o.id}`}
                          onClick={() => toggle(o.id)}
                        >
                          {open.has(o.id) ? L('Weniger', 'Less') : L('Reiseplan', 'Journey')}
                          <Icon name="chevron" size={14} className={open.has(o.id) ? 'offers__more-up' : undefined} />
                        </button>
                      )}
                      {open.has(o.id) && <JourneyPlan id={`plan-${o.id}`} legs={o.legs} />}
                    </li>
                  );
                })}
              </ul>
            )}
            {reply.offers?.later && active && <MoreButton chip={reply.offers.later} dir="down" loading={reply.offers.loading === 'later'} onChip={onChip} />}
            {active && reply.chips.length > 0 && (
              <ul className="answers" aria-label={L('Antwortvorschläge', 'Suggested answers')} ref={chipsRef} onKeyDown={onChipsKeyDown}>
                {reply.chips.map((chip, i) => (
                  <li key={chip.key} style={{ animationDelay: `${i * 45}ms` }}>
                    <button type="button" className={`answer${chip.primary ? ' answer--primary' : ''}`} onClick={(e) => onChip(chip, e.currentTarget)}>
                      {chip.icon && <Icon name={chip.icon} size={15} />}
                      <span>{chip.label}</span>
                      {chip.meta && <span className="answer__meta">{chip.meta}</span>}
                      {chip.primary && (
                        <kbd className="answer__enter" aria-hidden="true">
                          ↵
                        </kbd>
                      )}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * Split button: the main part books on the preselected platform (said by the user, or chosen by the
 * route: ÖBB inside Austria, SBB inside Switzerland, otherwise bahn.de); the arrow opens a menu with
 * every platform. A menu entry opens that platform's link once; it does not change the preselection.
 */
function BookButton({ links, platform, time }: { links: Record<PlatformId, BookingLink>; platform: PlatformId; time: string }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', onDown);
    return () => document.removeEventListener('pointerdown', onDown);
  }, [open]);

  return (
    <div
      className="split"
      ref={ref}
      onKeyDown={(e) => {
        if (e.key === 'Escape' && open) {
          e.stopPropagation();
          setOpen(false);
          toggleRef.current?.focus();
        }
      }}
    >
      <a
        className="split__main"
        href={links[platform].url}
        target="_blank"
        rel="noreferrer"
        aria-label={L(`Verbindung ${time} auf ${platformName(platform)} buchen (neuer Tab)`, `Book the ${time} connection on ${platformName(platform)} (new tab)`)}
      >
        {L('Buchen', 'Book')} <Icon name="arrow-right" size={14} />
      </a>
      <button
        ref={toggleRef}
        type="button"
        className="split__toggle"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={L(`Andere Plattform zum Buchen wählen, vorgewählt: ${platformName(platform)}`, `Choose another platform to book, selected: ${platformName(platform)}`)}
        onClick={() => setOpen((v) => !v)}
      >
        <Icon name="chevron" size={14} />
      </button>
      {open && (
        <ul className="split__menu" role="menu" aria-label={`Verbindung ${time} buchen bei`}>
          {PLATFORMS.map((p) => (
            <li key={p.id} role="none">
              <a role="menuitem" className="split__item" href={links[p.id].url} target="_blank" rel="noreferrer" onClick={() => setOpen(false)}>
                <span className="split__check">{p.id === platform && <Icon name="check" size={14} />}</span>
                <span>
                  {L('Buchen bei', 'Book with')} {p.name}
                  <span className="split__meta">{p.country}</span>
                </span>
              </a>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Full-width "Frühere / Spätere Verbindungen" above and below the offer list. */
function MoreButton({ chip, dir, loading, onChip }: { chip: Chip; dir: 'up' | 'down'; loading: boolean; onChip(chip: Chip, anchor: HTMLElement): void }) {
  return (
    <button type="button" className="offers__more" aria-busy={loading} disabled={loading} onClick={(e) => onChip(chip, e.currentTarget)}>
      <Icon name="chevron" size={16} className={dir === 'up' ? 'offers__more-up' : undefined} />
      {loading ? L('Verbindungen werden geladen …', 'Loading connections …') : chip.label}
      {!loading && chip.meta && <span className="answer__meta">{chip.meta}</span>}
    </button>
  );
}

const clock = (iso: string) => {
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};
const minutesBetween = (a: string, b: string) => Math.round((new Date(b).getTime() - new Date(a).getTime()) / 60_000);
const LOCAL = new Set(['SUBURBAN', 'SUBWAY', 'TRAM', 'BUS', 'FERRY']);

/** "Hauptbahnhof (U, Tram)" → "Hauptbahnhof": drop mode lists that local feeds append. */
const stationName = (name: string) => name.replace(/\s*\((?:U|S|S\+U|U\+S|Tram|Bus|Bf|Bhf)(?:,\s*(?:U|S|Tram|Bus))*\)\s*$/i, '');

/**
 * Journey plan like on bahn.de: a timeline with a dot per stop, a solid rail per ride and a dotted
 * rail for the transfer between rides.
 */
function JourneyPlan({ id, legs }: { id: string; legs: Leg[] }) {
  return (
    <ol className="plan" id={id}>
      {legs.map((l, i) => {
        const prev = legs[i - 1];
        const gap = prev ? minutesBetween(prev.endTime, l.startTime) : 0;
        const local = LOCAL.has(l.mode);
        return (
          <Fragment key={i}>
          {prev && (
            <li className={`plan__row plan__transfer${gap < 6 ? ' plan__transfer--tight' : ''}`}>
              <span className="plan__body">
                <Icon name="walk" size={14} /> {L('Umstieg', 'Change')} {gap} min
                {l.walkBefore?.minutes ? L(` · ca. ${l.walkBefore.minutes} min Fußweg`, ` · about ${l.walkBefore.minutes} min walk`) : ''}
                {l.walkBefore?.meters ? ` (${l.walkBefore.meters} m)` : ''}
                {gap < 6 && <strong> · {L('knapp', 'tight')}</strong>}
              </span>
            </li>
          )}
          <li className="plan__leg">
            <div className="plan__row plan__row--stop">
              <span className="plan__clock">{clock(l.startTime)}</span>
              <span className="plan__stop" aria-hidden="true" />
              <span className="plan__body plan__name">{stationName(l.from)}</span>
              {l.fromTrack && <span className="plan__track">{L('Gl.', 'Pl.')} {l.fromTrack}</span>}
            </div>
            <div className="plan__row plan__row--ride">
              <span className="plan__body">
                <span className={`plan__line${local ? ' plan__line--local' : ''}`} style={l.color && local ? { background: `#${l.color}` } : undefined}>
                  {l.name}
                </span>
                {l.headsign && <span className="plan__muted"> {L('nach', 'to')} {stationName(l.headsign)}</span>}
                <span className="plan__muted plan__facts">
                  {formatDuration(minutesBetween(l.startTime, l.endTime))}
                  {l.stops > 0 && ` · ${l.stops} ${l.stops === 1 ? L('Halt', 'stop') : L('Halte', 'stops')}`}
                </span>
              </span>
            </div>
            <div className="plan__row plan__row--stop">
              <span className="plan__clock">{clock(l.endTime)}</span>
              <span className="plan__stop" aria-hidden="true" />
              <span className="plan__body plan__name">{stationName(l.to)}</span>
              {l.toTrack && <span className="plan__track">{L('Gl.', 'Pl.')} {l.toTrack}</span>}
            </div>
          </li>
          </Fragment>
        );
      })}
    </ol>
  );
}
