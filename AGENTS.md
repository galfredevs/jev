# jev: notes for agents

## Installing jev for someone

Follow "Installing jev for someone (notes for agents)" in [README.md](README.md). Ask the person before you install anything.

## Working on jev

- `hooks/policy.ts` holds the routing table, the method notes and every pure function. `hooks/jev.ts` holds the hooks. Keep `policy.ts` free of engine imports so it stays testable on its own.
- Notes and labels exist in Spanish and English (`method`, `LABELS`, `TEXT` in `policy.ts`, `COMMAND` in `jev.ts`). Change both.
- `claude plugin test .` and `claude plugin validate .` must pass. Each test names the contract it protects and fails when that contract breaks.
- `eval/run.sh` measures the real classifier with 46 Haiku requests. Run it after touching `CLASSIFIER_SYSTEM` and keep it at 80 % or more.
- Everything fails open: a classifier that errors or names no type leaves the turn as the session built it. Do not add a path that blocks a turn.
- Bump `version` in `.claude-plugin/plugin.json` with every published change to the mod, so `claude plugin update` picks it up.
