# types
Shared types for entities and segments.

`types.ts` defines `EntityValue` (discriminated by `kind`), `Entity` with its source text and optional `roleOverride`, `ResolvedEntity` with derived role and reason, and `Segment`. Adding a kind here makes TypeScript flag every exhaustive switch in `presentation.ts`.
