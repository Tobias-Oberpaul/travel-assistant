import { useEffect, useRef, useState, type RefObject } from 'react';
import { MeshGradient } from '@paper-design/shaders-react';

/** The palette of the orb; the static fallback in `styles.css` (`.agent-orb`) uses the same colors. */
const COLORS = ['#1455c0', '#7fb2ff', '#8b5cf6', '#4fd1c5'];

/**
 * Zoomed out (scale < 1), so several color spots are in the small circle at once and one spot never
 * fills it alone; with that the motion can stay calm. See AgentAvatar-documentation.md for the numbers.
 */
const SCALE = 0.6;
const SPEED = 0.8;

const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

type Spot = { x: number; y: number };

/**
 * The assistant's avatar: ONE round, endlessly moving mesh gradient that glides to the avatar slot
 * (`.msg__avatar`) of the latest assistant message, as if the agent jumped from message to message.
 * It must sit inside `container`, which has to be `position: relative`. It moves faster while the
 * assistant is writing (`busy`). `watch` changes whenever the messages change, so the orb re-measures.
 */
export function AgentAvatar({ container, busy, watch }: { container: RefObject<HTMLElement | null>; busy: boolean; watch: unknown }) {
  const [spot, setSpot] = useState<Spot | null>(null);
  const placed = useRef(false);

  // Not a layout effect: when the orb mounts together with its container (page load, opening a trip),
  // the container's ref is only set after the layout effects of its children have run.
  useEffect(() => {
    const box = container.current;
    if (!box) return;
    const measure = () => {
      const slots = box.querySelectorAll<HTMLElement>('.msg--assistant .msg__avatar');
      const slot = slots[slots.length - 1];
      // Layout offsets summed up to the container: they ignore transforms, so a message that is still
      // flying in (msg-in) does not move the target and the orb lands once, without a correction hop.
      // The chain is walked because a transformed message can itself be reported as offset parent.
      let next: Spot | null = null;
      if (slot) {
        let x = 0;
        let y = 0;
        let el: HTMLElement | null = slot;
        while (el && el !== box) {
          x += el.offsetLeft;
          y += el.offsetTop;
          el = el.offsetParent as HTMLElement | null;
        }
        if (el === box) next = { x, y };
      }
      // A missing slot keeps the last spot: the orb never vanishes between two measurements.
      setSpot((prev) => (!next || (prev && prev.x === next.x && prev.y === next.y) ? prev : next));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(box);
    // The entry animation of a message moves it by a few px; measure again when it has settled.
    box.addEventListener('animationend', measure);
    return () => {
      observer.disconnect();
      box.removeEventListener('animationend', measure);
    };
  }, [container, watch]);

  // The first placement must not slide in from the corner.
  const glide = placed.current && !reduced();
  if (spot) placed.current = true;

  return (
    <span
      className={`agent-orb${glide ? ' agent-orb--glide' : ''}`}
      style={{ transform: `translate(${spot?.x ?? 0}px, ${spot?.y ?? 0}px)`, opacity: spot ? 1 : 0 }}
      aria-hidden="true"
    >
      <MeshGradient className="agent-orb__canvas" width="100%" height="100%" colors={COLORS} distortion={0.9} swirl={0.35} scale={SCALE} speed={reduced() ? 0 : busy ? 2.4 : SPEED} frame={0} />
    </span>
  );
}
