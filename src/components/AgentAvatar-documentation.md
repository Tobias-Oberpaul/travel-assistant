# AgentAvatar
The assistant's avatar: one endlessly moving mesh-gradient orb that glides from message to message.

`AgentAvatar.tsx` renders a single `MeshGradient` shader of [Paper Shaders](https://shaders.paper.design/mesh-gradient) (`@paper-design/shaders-react`, Apache-2.0, no dependencies of its own) in a 28 px circle (`.agent-orb` in [`styles.css`](../styles.css)), with the colors `COLORS` (blue, light blue, violet, mint). [`App.tsx`](../App.tsx) renders it as the last child of `.chat__inner` (which is `position: relative`) and passes the container ref, `busy` (the latest assistant message is typing or pending) and a `watch` value that changes with the messages.

- Each assistant message only renders an empty `.msg__avatar` slot (in [ChatMessage](ChatMessage-documentation.md)) that keeps the text aligned. The orb measures the last slot with `offsetLeft`/`offsetTop` (they ignore the entry animation of the message) and moves there with a springy CSS transition (`.agent-orb--glide`). A `ResizeObserver` on the container re-measures when earlier messages change height. The first placement has no transition; with `prefers-reduced-motion` the orb jumps without transition and the shader stops (`speed` 0). Otherwise it moves slowly and faster while `busy`.
- There is one shader on purpose. Every shader holds a WebGL context and browsers allow about 16, and a per-message shader that stops on older messages looked frozen. The static CSS gradient of `.agent-orb` has the same colors and shows if WebGL is unavailable. Observation (scripted run, 2026-12-19): after three messages there was exactly one canvas and the orb sat on the last slot (within 1 px) after each message.
- Change implications: new colors must be changed in `COLORS` and in the gradient of `.agent-orb`; the library is pinned to an exact version because it is pre-1.0 (0.0.84) and its props may change.
- Cost: about 26 kB (9 kB gzipped) on the main bundle.

## Relevant product requirements

- [REQ-TRIP-21](../../requirements.md#req-trip-21-agent-avatar).
