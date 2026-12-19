import { useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { MeshGradient } from '@paper-design/shaders-react';

/** The palette of the orb; the static fallback in `styles.css` (`.agent-orb`) uses the same colors. */
const COLORS = ['#1455c0', '#7fb2ff', '#8b5cf6', '#4fd1c5'];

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

  useLayoutEffect(() => {
    const box = container.current;
    if (!box) return;
    const measure = () => {
      const slots = box.querySelectorAll<HTMLElement>('.msg--assistant .msg__avatar');
      const slot = slots[slots.length - 1];
      // offsetLeft/offsetTop ignore the entry animation (a transform) of the message.
      const next = slot && slot.offsetParent === box ? { x: slot.offsetLeft, y: slot.offsetTop } : null;
      setSpot((prev) => (prev && next && prev.x === next.x && prev.y === next.y ? prev : next));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(box);
    return () => observer.disconnect();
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
      <MeshGradient className="agent-orb__canvas" width="100%" height="100%" colors={COLORS} distortion={0.9} swirl={0.35} speed={reduced() ? 0 : busy ? 2.4 : 0.55} frame={0} />
    </span>
  );
}
