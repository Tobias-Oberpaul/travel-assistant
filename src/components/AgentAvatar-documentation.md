# AgentAvatar
The assistant's round avatar: a slowly moving mesh gradient.

`AgentAvatar.tsx` renders the `MeshGradient` shader of [Paper Shaders](https://shaders.paper.design/mesh-gradient) (`@paper-design/shaders-react`, Apache-2.0, no dependencies of its own) in a circle, with the colors `COLORS` (blue, light blue, violet, mint). It moves slowly and faster while the assistant is writing or updating its answer (`busy`); with `prefers-reduced-motion` the shader stops (`speed` 0).

- Only the avatar of the latest message runs the shader (`live`, from `active` in [ChatMessage](ChatMessage-documentation.md)). Every shader holds a WebGL context, browsers allow about 16, and a chat can have more assistant messages than that. All other avatars show the static CSS gradient of `.msg__avatar` in [`styles.css`](../styles.css), which uses the same colors and is also what shows if WebGL is unavailable. Observation (scripted run, 2026-12-19): with five assistant messages there was exactly one canvas, and frames taken 400 ms apart all differed.
- Change implications: new colors must be changed in `COLORS` and in the gradient of `.msg__avatar`; the library is pinned to an exact version because it is pre-1.0 (0.0.84) and its props may change.
- Cost: about 26 kB (9 kB gzipped) on the main bundle.

## Relevant product requirements

- [REQ-TRIP-21](../../requirements.md#req-trip-21-agent-avatar).
