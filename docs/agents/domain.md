# Domain Docs

How the engineering skills should consume this repo's domain documentation when exploring the codebase.

## Before exploring, read these

- **`docs/GLOSSARY.md`**: the hub glossary. It links the feature glossary
  `docs/GLOSSARY-features.md` (chrome, sphere flight, photography, greeting);
  read it when the topic touches those areas.
- **`docs/adr/`**: read ADRs that touch the area you're about to work in.

This is a single-context repo; there is no `GLOSSARY-MAP.md` and no per-package ADRs.

If a term or decision you need is missing, **proceed silently**. The `/domain-modeling`
skill adds terms and ADRs lazily when they actually get resolved.

## Use the glossary's vocabulary

When your output names a domain concept (in an issue title, a refactor proposal, a hypothesis, a test name), use the term as defined in the glossary. Don't drift to synonyms the glossary explicitly avoids.

If the concept you need isn't in the glossary yet, that's a signal: either you're inventing language the project doesn't use (reconsider) or there's a real gap (note it for `/domain-modeling`).

## Flag ADR conflicts

If your output contradicts an existing ADR, surface it explicitly rather than silently overriding:

> _Contradicts ADR 037 (flag-gated routes are injected), but worth reopening because…_
