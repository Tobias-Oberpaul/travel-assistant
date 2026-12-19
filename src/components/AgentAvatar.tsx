import { MeshGradient } from '@paper-design/shaders-react';

/** The palette of the avatar; the static fallback in `styles.css` (`.msg__avatar`) uses the same colors. */
const COLORS = ['#1455c0', '#7fb2ff', '#8b5cf6', '#4fd1c5'];

const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * The assistant's avatar: a round, slowly moving mesh gradient. Only the avatar of the latest message
 * runs the shader (`live`); every shader holds a WebGL context and browsers allow only about 16, so
 * older avatars keep the static CSS gradient of the same colors. It moves faster while the assistant
 * is writing.
 */
export function AgentAvatar({ live, busy }: { live: boolean; busy: boolean }) {
  return (
    <span className="msg__avatar" aria-hidden="true">
      {live && <MeshGradient className="msg__avatar-canvas" width="100%" height="100%" colors={COLORS} distortion={0.9} swirl={0.35} speed={reduced() ? 0 : busy ? 2.4 : 0.55} frame={0} />}
    </span>
  );
}
