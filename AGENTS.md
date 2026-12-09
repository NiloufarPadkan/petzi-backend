# Petzi backend

NestJS API for Petzi (phone OTP auth, Google OAuth, domain endpoints for the mobile/admin clients).

**Language**: [`CONTEXT.md`](./CONTEXT.md) when present — use glossary terms; never invent synonyms the glossary avoids.

**Decisions**: [`docs/adr/`](./docs/adr/) — read ADRs that touch the area before changing it.

## Agent skills

Matt Pocock engineering/productivity skills live in [`.agents/skills/`](./.agents/skills/) (Cursor cloud agents load project skills from `.agents/skills/` and `.cursor/skills/`). Invoke with `/skill-name` in a cloud chat (e.g. `/grill-with-docs`, `/to-spec`, `/to-tickets`, `/implement`).

### Issue tracker

Issues live in GitHub Issues on `NiloufarPadkan/petzi-backend` (via `gh`). See `docs/agents/issue-tracker.md`.

### Triage labels

Canonical roles map 1:1: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: one `CONTEXT.md` + `docs/adr/` at the repo root. See `docs/agents/domain.md`.
