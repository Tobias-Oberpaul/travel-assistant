# resource-bound-finish
One-step documentation finish for the end of a prompt with changes.

`resource-bound-finish.mjs` runs as `docs:finish` and calls `docs:index`, then `docs:check`, printing one short line on success and a bounded diagnostic on failure. It depends on the script names in `package.json`.
